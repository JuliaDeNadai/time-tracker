import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsMongoId, IsOptional, IsString } from 'class-validator';

export class CloseTimeEntryDTO {

    @ApiProperty({ description: 'Ids dos serviços prestados nesta jornada', type: [String] })
    @IsArray()
    @ArrayMinSize(1, { message: 'Informe ao menos um serviço prestado' })
    @IsMongoId({ each: true, message: 'Cada serviço deve ser um id válido' })
    services: string[];

    @ApiPropertyOptional({ description: 'Descrição livre da jornada' })
    @IsOptional()
    @IsString()
    details?: string;
}
