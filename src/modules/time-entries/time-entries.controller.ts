import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { TimeEntriesService } from './time-entries.service';
import { CreateTimeEntryDTO } from './dto/create-time-entry.dto';
import { CloseTimeEntryDTO } from './dto/close-time-entry.dto';
import { UpdateTimeEntryDTO } from './dto/update-time-entry.dto';
import { GetTimeEntryDTO } from './dto/get-time-entry.dto';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';

@Controller('time-entries/')
@ApiTags('Time Entries')
@ApiSecurity('x-access-token')
@ApiBearerAuth()
export class TimeEntriesController {
    constructor(
      private readonly timeEntriesService: TimeEntriesService,
      private readonly usersService: UsersService,
    ) {}

  @UseGuards(JwtAuthGuard)
  @Get('')
  @ApiOperation({
    summary: 'Jornadas de trabalho',
    description: 'Retorna todas as entradas de jornada de trabalho do usuário com base nos filtros aplicados. Usuários general veem somente as próprias entradas; admin pode informar userId de um usuário general. Valores em reais (valor/hora e valor total) só são retornados para admin.',
  })
  async getAll(
    @Query() filters: GetTimeEntryDTO,
    @Req() req: any
  ): Promise<any>{
    const { userId: requestedUserId, ...timeFilters } = filters
    const { target, isAdmin } = await this.usersService.resolveTarget(req?.decodedData?.userId, requestedUserId)
    return await this.timeEntriesService.findAll({ ...timeFilters, userId: String(target._id) }, isAdmin)
  }

  @UseGuards(JwtAuthGuard)
  @Post('')
  @ApiOperation({
    summary: 'Início de jornada de trabalho',
    description: 'Cadastra um novo registro de jornada de trabalho. Nesta rota é necessário fornecer o id da empresa contratante. Os serviços e a descrição são informados no encerramento.',
  })
  async create(@Body() timeEntry: CreateTimeEntryDTO, @Req() req: any): Promise<any>{
    const user = req?.decodedData?.userId
    const isAdmin = await this.usersService.isAdmin(user)
    return await this.timeEntriesService.create({...timeEntry, user}, isAdmin)
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id')
  @ApiOperation({
    summary: 'Encerramento da jornada de trabalho',
    description: 'Encerra uma jornada de trabalho em aberto, grava os serviços prestados e a descrição, e calcula horas e valor total. Somente o dono da jornada pode encerrá-la. O valor total só é retornado para admin.',
  })
  async closeJourney(@Param('id') id: string, @Body() data: CloseTimeEntryDTO, @Req() req: any) {
    const userId = req?.decodedData?.userId
    const isAdmin = await this.usersService.isAdmin(userId)
    return this.timeEntriesService.closeJourney(id, userId, data, isAdmin);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  @ApiOperation({
    summary: 'Detalhe da jornada',
    description: 'Retorna uma jornada. O dono e o admin podem consultá-la.',
  })
  async getOne(@Param('id') id: string, @Req() req: any) {
    const userId = req?.decodedData?.userId
    const isAdmin = await this.usersService.isAdmin(userId)
    return this.timeEntriesService.findOne(id, userId, isAdmin, isAdmin);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  @ApiOperation({
    summary: 'Alterar jornada de trabalho',
    description: 'Altera um registro de jornada de trabalho. O dono e o admin podem alterar. Ao alterar início ou fim de uma jornada encerrada, horas e valor total são recalculados com o valor/hora do dono do registro.',
  })
  async update(@Param('id') id: string, @Body() data: UpdateTimeEntryDTO, @Req() req: any) {
    const userId = req?.decodedData?.userId
    const isAdmin = await this.usersService.isAdmin(userId)
    return this.timeEntriesService.update(id, data, userId, isAdmin, isAdmin);
  }

}
