import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { 
  IsString, 
  IsEnum, 
  IsDate, 
  IsOptional, 
  IsArray, 
  IsUUID,
  IsEmail,
  IsBoolean,
  MinLength,
  MaxLength,
  IsPhoneNumber,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePatientDto {
  @ApiProperty({ description: 'ID of household' })
  @IsUUID()
  householdId: string;

  @ApiProperty({ description: 'First name' })
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  firstName: string;

  @ApiProperty({ description: 'Last name' })
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  lastName: string;

  @ApiPropertyOptional({ description: 'Middle name' })
  @IsString()
  @IsOptional()
  middleName?: string;

  @ApiPropertyOptional({ description: 'Date of birth' })
  @IsDate()
  @Type(() => Date)
  @IsOptional()
  dateOfBirth?: Date;

  @ApiPropertyOptional({ description: 'Whether DOB is estimated' })
  @IsBoolean()
  @IsOptional()
  estimatedDob?: boolean;

  @ApiProperty({ 
    enum: ['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'],
    description: 'Gender',
  })
  @IsEnum(['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'])
  gender: string;

  @ApiPropertyOptional({ description: 'Email address' })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ description: 'Phone number' })
  @IsPhoneNumber()
  @IsOptional()
  phoneNumber?: string;

  @ApiPropertyOptional({ 
    enum: ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'],
    description: 'Marital status',
  })
  @IsEnum(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'])
  @IsOptional()
  maritalStatus?: string;

  @ApiPropertyOptional({ description: 'Occupation' })
  @IsString()
  @IsOptional()
  occupation?: string;

  @ApiPropertyOptional({ 
    enum: ['NONE', 'PRIMARY', 'SECONDARY', 'HIGHER'],
    description: 'Education level',
  })
  @IsEnum(['NONE', 'PRIMARY', 'SECONDARY', 'HIGHER'])
  @IsOptional()
  educationLevel?: string;

  @ApiPropertyOptional({ description: 'Known allergies' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  knownAllergies?: string[];

  @ApiPropertyOptional({ description: 'Chronic conditions' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  chronicConditions?: string[];

  @ApiPropertyOptional({ description: 'Current medications' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  medications?: string[];

  @ApiPropertyOptional({ description: 'Blood type' })
  @IsString()
  @IsOptional()
  bloodType?: string;

  @ApiPropertyOptional({ description: 'Additional information' })
  @IsOptional()
  additionalInfo?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Latitude' })
  @IsOptional()
  latitude?: number;

  @ApiPropertyOptional({ description: 'Longitude' })
  @IsOptional()
  longitude?: number;
}