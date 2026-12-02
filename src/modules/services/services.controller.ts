import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ServicesService } from './services.service';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CreateServiceDTO } from './dto/create-service.dto';

@Controller('services')
@ApiTags('Services')
@ApiSecurity('x-access-token')
@ApiBearerAuth()
export class ServicesController {
    constructor(
      private readonly serviceService: ServicesService,
    ) {}

  @UseGuards(JwtAuthGuard)
  @Get('')
  @ApiOperation({
    summary: 'Serviços oferecidos',
    description: 'Retorna os serviços do usuário. Informe companyId para listar somente os serviços daquela empresa.',
  })
  @ApiQuery({
    name: 'companyId',
    required: false,
    description: 'Filtra serviços pela empresa',
  })
  async getAll(
    @Req() req: any,
    @Query('companyId') companyId?: string,
  ): Promise<any>{
    const userId = req?.decodedData?.userId
    return await this.serviceService.findAll({ userId, companyId })
  }

  @UseGuards(JwtAuthGuard)
  @Post('')
  @ApiOperation({
    summary: 'Serviços oferecidos',
    description: 'Cadastra um novo serviço vinculado a uma empresa do usuário.',
  })
  async create(@Body() body: CreateServiceDTO, @Req() req: any): Promise<any>{
    const { name, company } = body
    const user = req?.decodedData?.userId
    return await this.serviceService.create({ name, user, company })
  }

}
