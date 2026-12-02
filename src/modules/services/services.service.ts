import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Service } from './services.schema';
import { Company } from '../companies/companies.schema';

interface FilterOptions {
  userId: string;
  companyId?: string;
}

@Injectable()
export class ServicesService {
  constructor(
    @InjectModel('Services') private readonly serviceModel: Model<Service>,
    @InjectModel('Companies') private readonly companyModel: Model<Company>,
  ) {}

  async findOne(name: string): Promise<Service | null> {
    return await this.serviceModel.findOne({ name }).exec()
  }

  async findAll(filters: FilterOptions): Promise<Service[]> {
    const query: Record<string, unknown> = { user: new Types.ObjectId(filters.userId) }
    if (filters.companyId) {
      if (!Types.ObjectId.isValid(filters.companyId)) {
        throw new BadRequestException('companyId inválido.')
      }
      query.company = new Types.ObjectId(filters.companyId)
    }

    return await this.serviceModel
      .find(query)
      .populate('user', 'name email')
      .populate('company', 'name')
      .exec()
  }

  async create(service: { name: string; user: string; company: string }) {
    if (!Types.ObjectId.isValid(service.company)) {
      throw new BadRequestException('company inválido.')
    }

    const company = await this.companyModel.findOne({
      _id: new Types.ObjectId(service.company),
      user: new Types.ObjectId(service.user),
    }).exec()

    if (!company) {
      throw new NotFoundException('Empresa não encontrada para este usuário.')
    }

    const newService = new this.serviceModel(service)
    return newService.save()
  }

  async assertBelongToCompany(serviceIds: string[], companyId: string, userId: string) {
    if (!serviceIds.length) return

    const uniqueIds = [...new Set(serviceIds)]
    if (uniqueIds.some(id => !Types.ObjectId.isValid(id))) {
      throw new BadRequestException('Um ou mais ids de serviço são inválidos.')
    }
    if (!Types.ObjectId.isValid(companyId)) {
      throw new BadRequestException('company inválido.')
    }

    const count = await this.serviceModel.countDocuments({
      _id: { $in: uniqueIds.map(id => new Types.ObjectId(id)) },
      company: new Types.ObjectId(companyId),
      user: new Types.ObjectId(userId),
    }).exec()

    if (count !== uniqueIds.length) {
      throw new BadRequestException('Um ou mais serviços não pertencem à empresa selecionada.')
    }
  }
}
