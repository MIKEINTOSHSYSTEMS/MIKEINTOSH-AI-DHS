import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, Index } from 'typeorm';
import { HEW } from './hew.entity';
import { IsEnum, IsOptional, IsString, IsJSON } from 'class-validator';

@Entity('activities')
@Index(['hewId', 'createdAt'])
@Index(['type', 'createdAt'])
export class Activity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => HEW, (hew) => hew.activities, { nullable: false })
  hew: HEW;

  @Column()
  hewId: string;

  @Column({ type: 'enum', enum: [
    'LOGIN', 'LOGOUT', 'TASK_STARTED', 'TASK_COMPLETED', 'VISIT_COMPLETED',
    'FORM_SUBMITTED', 'SYNC_COMPLETED', 'LOCATION_UPDATE', 'ALERT_RECEIVED',
    'SETTINGS_CHANGED', 'PASSWORD_CHANGED', 'PROFILE_UPDATED'
  ]})
  @IsEnum([
    'LOGIN', 'LOGOUT', 'TASK_STARTED', 'TASK_COMPLETED', 'VISIT_COMPLETED',
    'FORM_SUBMITTED', 'SYNC_COMPLETED', 'LOCATION_UPDATE', 'ALERT_RECEIVED',
    'SETTINGS_CHANGED', 'PASSWORD_CHANGED', 'PROFILE_UPDATED'
  ])
  type: string;

  @Column({ type: 'varchar', length: 255 })
  @IsString()
  action: string;

  @Column({ type: 'text', nullable: true })
  @IsString()
  @IsOptional()
  description?: string;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  metadata?: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 8, nullable: true })
  latitude?: number;

  @Column({ type: 'decimal', precision: 11, scale: 8, nullable: true })
  longitude?: number;

  @Column({ type: 'varchar', nullable: true })
  deviceId?: string;

  @Column({ type: 'varchar', nullable: true })
  appVersion?: string;

  @CreateDateColumn()
  createdAt: Date;
}