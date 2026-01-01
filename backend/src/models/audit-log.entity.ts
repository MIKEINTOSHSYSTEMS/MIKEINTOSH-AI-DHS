import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';
import { IsEnum, IsOptional, IsString, IsJSON, IsUUID } from 'class-validator';

@Entity('audit_logs')
@Index(['userId', 'createdAt'])
@Index(['entityType', 'entityId'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @IsUUID()
  @IsOptional()
  userId?: string;

  @Column({ type: 'varchar', nullable: true })
  @IsString()
  @IsOptional()
  userName?: string;

  @Column({ type: 'varchar', length: 50 })
  @IsString()
  action: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @IsString()
  @IsOptional()
  entityType?: string;

  @Column({ type: 'uuid', nullable: true })
  @IsUUID()
  @IsOptional()
  entityId?: string;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  oldValues?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  newValues?: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  @IsString()
  @IsOptional()
  changes?: string;

  @Column({ type: 'varchar', length: 50 })
  @IsString()
  ipAddress: string;

  @Column({ type: 'varchar', nullable: true })
  @IsString()
  @IsOptional()
  userAgent?: string;

  @Column({ type: 'varchar', nullable: true })
  @IsString()
  @IsOptional()
  deviceId?: string;

  @CreateDateColumn()
  createdAt: Date;
}