import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsJSON, IsNumber, IsBoolean, Min, Max } from 'class-validator';

export class SubmitFormDto {
  @ApiProperty({ description: 'Form data in JSON format' })
  @IsJSON()
  data: any;

  @ApiPropertyOptional({ description: 'Household ID' })
  @IsString()
  @IsOptional()
  householdId?: string;

  @ApiPropertyOptional({ description: 'Patient ID' })
  @IsString()
  @IsOptional()
  patientId?: string;

  @ApiPropertyOptional({ description: 'Latitude' })
  @IsNumber()
  @IsOptional()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ description: 'Longitude' })
  @IsNumber()
  @IsOptional()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ description: 'Completion time in seconds' })
  @IsNumber()
  @IsOptional()
  @Min(0)
  completionTimeSeconds?: number;

  @ApiPropertyOptional({ description: 'Submission metadata' })
  @IsJSON()
  @IsOptional()
  metadata?: any;

  @ApiPropertyOptional({ description: 'Whether this is a test submission', default: false })
  @IsBoolean()
  @IsOptional()
  isTest?: boolean;
}