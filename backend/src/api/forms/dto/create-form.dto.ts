import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsEnum, IsBoolean, IsOptional, IsJSON, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateFormDto {
  @ApiProperty({ description: 'Form name' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ description: 'Form description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    enum: ['HEALTH', 'NUTRITION', 'IMMUNIZATION', 'ANC', 'PNC', 'SURVEILLANCE', 'ADMINISTRATIVE', 'OTHER'],
    description: 'Form category',
  })
  @IsEnum(['HEALTH', 'NUTRITION', 'IMMUNIZATION', 'ANC', 'PNC', 'SURVEILLANCE', 'ADMINISTRATIVE', 'OTHER'])
  category: string;

  @ApiProperty({ description: 'Form schema in JSON format' })
  @IsJSON()
  schema: any;

  @ApiPropertyOptional({ description: 'Form logic (skip logic, validation, calculations)' })
  @IsJSON()
  @IsOptional()
  logic?: any;

  @ApiPropertyOptional({ description: 'Form settings' })
  @IsJSON()
  @IsOptional()
  settings?: any;

  @ApiPropertyOptional({ description: 'Form translations' })
  @IsJSON()
  @IsOptional()
  translations?: Record<string, Record<string, string>>;

  @ApiPropertyOptional({ description: 'Access control settings' })
  @IsJSON()
  @IsOptional()
  accessControl?: any;

  @ApiPropertyOptional({ description: 'Form metadata' })
  @IsJSON()
  @IsOptional()
  metadata?: any;

  @ApiPropertyOptional({ description: 'Whether form is active', default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}