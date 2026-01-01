import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsNumber, Min, Max } from 'class-validator';

export class SearchPatientDto {
  @ApiPropertyOptional({ description: 'Search query' })
  @IsString()
  @IsOptional()
  query?: string;

  @ApiPropertyOptional({ description: 'Household ID' })
  @IsString()
  @IsOptional()
  householdId?: string;

  @ApiPropertyOptional({ description: 'Gender' })
  @IsString()
  @IsOptional()
  gender?: string;

  @ApiPropertyOptional({ description: 'Minimum age' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  ageMin?: number;

  @ApiPropertyOptional({ description: 'Maximum age' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  ageMax?: number;
}