import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { Document } from 'mongoose';
import { User } from '../users/users.schema';
import { Company } from '../companies/companies.schema';

@Schema()
export class Service extends Document {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true })
  user: User;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Companies', required: true })
  company: Company;

  @Prop()
  name: string;
}

export const ServiceSchema = SchemaFactory.createForClass(Service);

ServiceSchema.index(
  { user: 1, company: 1, name: 1 },
  { unique: true },
);
