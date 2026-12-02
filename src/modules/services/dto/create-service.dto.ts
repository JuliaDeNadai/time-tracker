import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId, IsNotEmpty } from 'class-validator';

export class CreateServiceDTO {

    @IsNotEmpty({ message: 'Nome do serviço é obrigatório'})
    @ApiProperty({ description: 'Nome do serviço prestado' })
    name: string;

    @IsNotEmpty({ message: 'Id da empresa é obrigatório' })
    @IsMongoId({ message: 'company deve ser um id válido' })
    @ApiProperty({ description: 'Id da empresa à qual o serviço pertence' })
    company: string;

}
