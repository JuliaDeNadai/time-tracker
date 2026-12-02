import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { TimeEntry } from './time-entries.schema';
import { CreateTimeEntryDTO } from './dto/create-time-entry.dto';
import { CloseTimeEntryDTO } from './dto/close-time-entry.dto';
import { UpdateTimeEntryDTO } from './dto/update-time-entry.dto';
import { startOfMonth, endOfMonth } from 'date-fns';
import { ServicesService } from '../services/services.service';

interface FilterOptions {
  userId: string;
  year?: number;
  month?: number;
  companyId?: string;
}

@Injectable()
export class TimeEntriesService {
  constructor(
    @InjectModel('TimeEntry') private readonly serviceModel: Model<TimeEntry>,
    private readonly servicesService: ServicesService,
  ) {}
    
  /* async findOne(name: string): Promise<TimeEntry | null> {
    const user = await this.serviceModel.findOne({ name }).exec()
    return user
  } */

  getQueryByFilters(filters: FilterOptions){
    const query: any = { user: new Types.ObjectId(filters.userId) }

    if(filters.year && filters.month){
      const start = startOfMonth(new Date(filters.year, filters.month - 1, 1));
      const end = endOfMonth(new Date(filters.year, filters.month - 1, 1));

      query.clock_in = { $gte: start, $lte: end };
      query.clock_out = { $gte: start, $lte: end };
    }

    if (filters.companyId) {
      query.company = new Types.ObjectId(filters.companyId);
    }

    return query
  }

  async findAll(filters: FilterOptions, includeValues: boolean): Promise<TimeEntry[]> {

    const query = this.getQueryByFilters(filters)

    return await this.serviceModel
      .find(query, includeValues ? undefined : { total_amount: 0 })
      .populate('user', includeValues ? 'name email value_hour' : 'name email')
      .populate('services', 'name')
      .populate('company', 'name')
      .sort({ company: 1, 'clock_in': 1 })
      .exec()
  }

  async recalculateMissingAmounts(userId: string, valueHour: number) {
    await this.serviceModel.updateMany(
      {
        user: new Types.ObjectId(userId),
        active: false,
        total_hours: { $ne: null },
        total_amount: { $in: [null, '0', 0] },
      },
      [{ $set: { total_amount: { $toString: { $multiply: [{ $toDouble: '$total_hours' }, valueHour] } } } }],
    )
  }

  hideValues(entry: TimeEntry, includeValues: boolean) {
    if (includeValues) return entry
    const { total_amount, ...rest } = entry.toJSON()
    return rest
  }

  async create(timeEntry: CreateTimeEntryDTO & { user: string }, includeValues: boolean){
    let newTimeEntry = new this.serviceModel(timeEntry)
    const saved = await newTimeEntry.save()
    return this.hideValues(saved, includeValues)
  }

  calculateTotals(clockIn: Date, clockOut: Date, valueHour: number | null) {
    const diffMs = clockOut.getTime() - clockIn.getTime();

    // Converte para horas (1 hora = 1000 * 60 * 60 ms)
    const totalHours = diffMs / (1000 * 60 * 60);
    const roundedTotalHours = parseFloat(totalHours.toFixed(2));

    return {
      total_hours: roundedTotalHours,
      total_amount: (Number(valueHour) || 0) * roundedTotalHours,
    };
  }

  async findEntryOrFail(timeEntryId: string) {
    if (!Types.ObjectId.isValid(timeEntryId)) {
      throw new BadRequestException('Id da jornada de trabalho inválido.');
    }

    const existingEntry = await this.serviceModel.findById(timeEntryId).populate('user');

    if (!existingEntry) {
      throw new NotFoundException('Prestação de serviço não encontrada.');
    }

    return existingEntry;
  }

  async findOne(timeEntryId: string, actorId: string, isAdmin: boolean, includeValues: boolean) {
    const existingEntry = await this.findEntryOrFail(timeEntryId);
    this.assertCanChange(existingEntry, actorId, isAdmin);

    const entry = await this.serviceModel
      .findById(timeEntryId, includeValues ? undefined : { total_amount: 0 })
      .populate('user', includeValues ? 'name email value_hour' : 'name email')
      .populate('services', 'name')
      .populate('company', 'name')
      .exec();

    return entry;
  }

  assertCanChange(existingEntry: TimeEntry, actorId: string, isAdmin: boolean) {
    if (!isAdmin && existingEntry.user?._id?.toString() !== actorId) {
      throw new ForbiddenException('Você só pode alterar as suas próprias jornadas de trabalho.');
    }
  }

  private resolveRefId(value: unknown): string {
    if (!value) return ''
    if (typeof value === 'string') return value
    if (value instanceof Types.ObjectId) return value.toString()
    if (typeof value === 'object' && '_id' in (value as object)) {
      return String((value as { _id: unknown })._id)
    }
    return String(value)
  }

  async closeJourney(timeEntryId: string, userId: string, data: CloseTimeEntryDTO, includeValues: boolean){
    const existingEntry = await this.findEntryOrFail(timeEntryId);

    if (existingEntry.user?._id?.toString() !== userId) {
      throw new ForbiddenException('Você só pode encerrar as suas próprias jornadas de trabalho.');
    }

    if (!existingEntry.active) {
      throw new ConflictException('Esta jornada de trabalho já foi encerrada.');
    }

    const companyId = this.resolveRefId(existingEntry.company)
    await this.servicesService.assertBelongToCompany(data.services, companyId, userId)

    const now = new Date();

    const updatedEntry = await this.serviceModel.findByIdAndUpdate(
      timeEntryId,
      {
        clock_out: now,
        services: data.services.map(id => new Types.ObjectId(id)),
        details: data.details?.trim() || null,
        ...this.calculateTotals(existingEntry.clock_in, now, existingEntry.user.value_hour),
        active: false
      },
      { new: true, projection: includeValues ? undefined : { total_amount: 0 } },
    )
      .populate('services', 'name')
      .populate('company', 'name');

    return updatedEntry;
  }

  async update(timeEntryId: string, data: UpdateTimeEntryDTO, actorId: string, isAdmin: boolean, includeValues: boolean){
    const existingEntry = await this.findEntryOrFail(timeEntryId);
    this.assertCanChange(existingEntry, actorId, isAdmin);

    const ownerId = this.resolveRefId(existingEntry.user)
    const companyId = data.company ?? this.resolveRefId(existingEntry.company)
    const serviceIds = data.services ?? (existingEntry.services || []).map(service => this.resolveRefId(service))

    if ((data.company || data.services) && serviceIds.length) {
      await this.servicesService.assertBelongToCompany(serviceIds, companyId, ownerId)
    }

    const update: any = {};

    if (data.company) update.company = new Types.ObjectId(data.company);
    if (data.services) update.services = data.services.map(id => new Types.ObjectId(id));
    if (data.details !== undefined) update.details = data.details;

    if (data.clock_in || data.clock_out) {
      const clockIn = data.clock_in ? new Date(data.clock_in) : existingEntry.clock_in;
      const clockOut = data.clock_out ? new Date(data.clock_out) : existingEntry.clock_out;

      if (data.clock_out && existingEntry.active) {
        throw new BadRequestException('Jornada em aberto: encerre a jornada antes de alterar o horário de término.');
      }

      if (clockOut && clockOut.getTime() < clockIn.getTime()) {
        throw new BadRequestException('O horário de término não pode ser anterior ao de início.');
      }

      update.clock_in = clockIn;

      if (clockOut) {
        update.clock_out = clockOut;
        Object.assign(update, this.calculateTotals(clockIn, clockOut, existingEntry.user.value_hour));
      }
    }

    return await this.serviceModel
      .findByIdAndUpdate(
        timeEntryId,
        update,
        { new: true, projection: includeValues ? undefined : { total_amount: 0 } },
      )
      .populate('user', includeValues ? 'name email value_hour' : 'name email')
      .populate('services', 'name')
      .populate('company', 'name')
      .exec();
  }
    
    
}