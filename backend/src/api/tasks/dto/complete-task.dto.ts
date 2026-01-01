import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { 
  IsString, 
  IsOptional, 
  IsNumber, 
  IsArray, 
  IsBoolean,
  Min,
  Max,
  IsEnum,
} from 'class-validator';

export class CompleteTaskDto {
  @ApiPropertyOptional({ description: 'Completion notes' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ description: 'Completion data' })
  @IsOptional()
  data?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Attachments (URLs or paths)' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  attachments?: string[];

  @ApiPropertyOptional({ description: 'Actual duration in minutes' })
  @IsNumber()
  @IsOptional()
  @Min(1)
  actualDurationMinutes?: number;

  @ApiPropertyOptional({ description: 'Whether follow-up is required' })
  @IsBoolean()
  @IsOptional()
  followUpRequired?: boolean;

  @ApiPropertyOptional({ description: 'Days until follow-up' })
  @IsNumber()
  @IsOptional()
  @Min(1)
  followUpDays?: number;

  @ApiPropertyOptional({ 
    enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    description: 'Follow-up priority',
  })
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  @IsOptional()
  followUpPriority?: string;

  @ApiPropertyOptional({ description: 'Completion rating (1-5)' })
  @IsNumber()
  @IsOptional()
  @Min(1)
  @Max(5)
  rating?: number;
}