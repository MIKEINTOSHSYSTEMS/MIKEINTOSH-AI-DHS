import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { 
  IsString, 
  IsEnum, 
  IsDate, 
  IsOptional, 
  IsNumber, 
  IsArray, 
  IsUUID,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateTaskDto {
  @ApiProperty({
    enum: ['VISIT', 'FOLLOW_UP', 'REFERRAL', 'ADMINISTRATIVE', 'TRAINING', 'MEETING', 'OTHER'],
    description: 'Type of task',
  })
  @IsEnum(['VISIT', 'FOLLOW_UP', 'REFERRAL', 'ADMINISTRATIVE', 'TRAINING', 'MEETING', 'OTHER'])
  taskType: string;

  @ApiProperty({ description: 'Task title' })
  @IsString()
  title: string;

  @ApiPropertyOptional({ description: 'Task description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ description: 'ID of HEW assigned to task' })
  @IsUUID()
  assignedToId: string;

  @ApiPropertyOptional({ description: 'ID of household related to task' })
  @IsUUID()
  @IsOptional()
  householdId?: string;

  @ApiPropertyOptional({ description: 'ID of patient related to task' })
  @IsUUID()
  @IsOptional()
  patientId?: string;

  @ApiPropertyOptional({ description: 'ID of visit related to task' })
  @IsUUID()
  @IsOptional()
  relatedVisitId?: string;

  @ApiProperty({ description: 'Due date for task' })
  @IsDate()
  @Type(() => Date)
  dueDate: Date;

  @ApiPropertyOptional({ description: 'Due time for task (HH:mm)' })
  @IsString()
  @IsOptional()
  dueTime?: string;

  @ApiPropertyOptional({ description: 'Latitude of task location' })
  @IsNumber()
  @IsOptional()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ description: 'Longitude of task location' })
  @IsNumber()
  @IsOptional()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiProperty({
    enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    description: 'Task priority',
    default: 'MEDIUM',
  })
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  @IsOptional()
  priority?: string;

  @ApiPropertyOptional({ description: 'Estimated duration in minutes' })
  @IsNumber()
  @IsOptional()
  @Min(1)
  estimatedDurationMinutes?: number;

  @ApiPropertyOptional({ description: 'Required skills for task' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  requiredSkills?: string[];

  @ApiPropertyOptional({ description: 'Required equipment for task' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  requiredEquipment?: string[];

  @ApiPropertyOptional({ description: 'Task dependencies' })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  dependencies?: string[];

  @ApiPropertyOptional({ description: 'Whether task is recurring' })
  @IsBoolean()
  @IsOptional()
  isRecurring?: boolean;

  @ApiPropertyOptional({ description: 'Recurrence pattern' })
  @IsString()
  @IsOptional()
  recurrencePattern?: string;

  @ApiPropertyOptional({ description: 'Recurrence interval' })
  @IsNumber()
  @IsOptional()
  recurrenceInterval?: number;

  @ApiPropertyOptional({ description: 'Recurrence end date' })
  @IsDate()
  @Type(() => Date)
  @IsOptional()
  recurrenceEndDate?: Date;

  @ApiPropertyOptional({ description: 'Task tags' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsOptional()
  metadata?: Record<string, any>;
}