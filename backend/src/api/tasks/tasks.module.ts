import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { Task } from '../../models/task.entity';
import { HEW } from '../../models/hew.entity';
import { Household } from '../../models/household.entity';
import { Patient } from '../../models/patient.entity';
import { Visit } from '../../models/visit.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Task, HEW, Household, Patient, Visit]),
  ],
  controllers: [TasksController],
  providers: [TasksService],
  exports: [TasksService],
})
export class TasksModule {}