import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PatientsController } from './patients.controller';
import { PatientsService } from './patients.service';
import { Patient } from '../../models/patient.entity';
import { Household } from '../../models/household.entity';
import { Visit } from '../../models/visit.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Patient, Household, Visit]),
  ],
  controllers: [PatientsController],
  providers: [PatientsService],
  exports: [PatientsService],
})
export class PatientsModule {}