import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID, IsString, IsOptional } from 'class-validator';

export class ReassignTaskDto {
  @ApiProperty({ description: 'ID of new assignee HEW' })
  @IsUUID()
  newAssigneeId: string;

  @ApiPropertyOptional({ description: 'Reason for reassignment' })
  @IsString()
  @IsOptional()
  reason?: string;
}