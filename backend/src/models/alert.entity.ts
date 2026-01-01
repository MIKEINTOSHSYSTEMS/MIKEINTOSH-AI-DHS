import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, Index } from 'typeorm';
import { HEW } from './hew.entity';
import { Household } from './household.entity';
import { Patient } from './patient.entity';
import { IsEnum, IsOptional, IsString, IsJSON, IsBoolean } from 'class-validator';

@Entity('alerts')
@Index(['hewId', 'createdAt'])
@Index(['severity', 'status'])
export class Alert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => HEW, { nullable: true })
  hew?: HEW;

  @Column({ nullable: true })
  hewId?: string;

  @ManyToOne(() => Household, { nullable: true })
  household?: Household;

  @Column({ nullable: true })
  householdId?: string;

  @ManyToOne(() => Patient, { nullable: true })
  patient?: Patient;

  @Column({ nullable: true })
  patientId?: string;

  @Column({ type: 'enum', enum: ['INFO', 'WARNING', 'CRITICAL', 'EMERGENCY'] })
  @IsEnum(['INFO', 'WARNING', 'CRITICAL', 'EMERGENCY'])
  severity: string;

  @Column({ type: 'enum', enum: ['PENDING', 'ACKNOWLEDGED', 'RESOLVED', 'DISMISSED'] })
  @IsEnum(['PENDING', 'ACKNOWLEDGED', 'RESOLVED', 'DISMISSED'])
  status: string;

  @Column({ type: 'varchar', length: 255 })
  @IsString()
  title: string;

  @Column({ type: 'text' })
  @IsString()
  message: string;

  @Column({ type: 'enum', enum: [
    'SYSTEM', 'TASK', 'VISIT', 'PATIENT', 'HOUSEHOLD', 'PERFORMANCE',
    'DATA_QUALITY', 'SYNC', 'SECURITY', 'MAINTENANCE'
  ]})
  @IsEnum([
    'SYSTEM', 'TASK', 'VISIT', 'PATIENT', 'HOUSEHOLD', 'PERFORMANCE',
    'DATA_QUALITY', 'SYNC', 'SECURITY', 'MAINTENANCE'
  ])
  category: string;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  data?: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt?: Date;

  @Column({ nullable: true })
  acknowledgedBy?: string;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt?: Date;

  @Column({ nullable: true })
  resolvedBy?: string;

  @Column({ type: 'boolean', default: false })
  @IsBoolean()
  requiresAction: boolean;

  @Column({ type: 'varchar', nullable: true })
  actionUrl?: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt?: Date;
}