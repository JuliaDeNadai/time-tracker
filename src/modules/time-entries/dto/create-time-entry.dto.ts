import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty } from 'class-validator';

export class CreateTimeEntryDTO {

    @IsNotEmpty({ message: 'Id da contratante é obrigatório'})
    @ApiProperty({ description: 'Id correspondente da empresa contratante', required: true })
    company: string;
}
