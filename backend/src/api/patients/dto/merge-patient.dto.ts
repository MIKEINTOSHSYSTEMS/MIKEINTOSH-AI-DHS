import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID, IsArray, IsEnum, IsOptional } from 'class-validator';

export class MergePatientDto {
  @ApiProperty({ description: 'ID of primary patient (will be kept)' })
  @IsUUID()
  primaryId: string;

  @ApiProperty({ description: 'IDs of duplicate patients (will be merged into primary)' })
  @IsArray()
  @IsUUID('4', { each: true })
  duplicateIds: string[];

  @ApiPropertyOptional({
    enum: ['KEEP_PRIMARY', 'KEEP_RECENT', 'KEEP_COMPLETE'],
    description: 'Merge strategy',
    default: 'KEEP_PRIMARY',
  })
  @IsEnum(['KEEP_PRIMARY', 'KEEP_RECENT', 'KEEP_COMPLETE'])
  @IsOptional()
  mergeStrategy?: string;
}