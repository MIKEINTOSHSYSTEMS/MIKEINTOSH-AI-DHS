import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  Index,
  BeforeInsert,
} from 'typeorm';
import { HEW } from './hew.entity';
import { Household } from './household.entity';
import { Patient } from './patient.entity';
import { Visit } from './visit.entity';
import { IsEnum, IsDate, IsNumber, IsOptional, IsString, IsUUID, Min, Max } from 'class-validator';

@Entity('tasks')
@Index(['assignedToId', 'dueDate'])
@Index(['priority', 'status'])
@Index(['taskType', 'status'])
export class Task {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  taskCode: string;

  @Column({ type: 'enum', enum: ['VISIT', 'FOLLOW_UP', 'REFERRAL', 'ADMINISTRATIVE', 'TRAINING', 'MEETING', 'OTHER'] })
  @IsEnum(['VISIT', 'FOLLOW_UP', 'REFERRAL', 'ADMINISTRATIVE', 'TRAINING', 'MEETING', 'OTHER'])
  taskType: string;

  @Column()
  @IsString()
  title: string;

  @Column({ type: 'text', nullable: true })
  @IsString()
  @IsOptional()
  description?: string;

  @ManyToOne(() => HEW, (hew) => hew.tasks, { nullable: false })
  assignedTo: HEW;

  @Column()
  assignedToId: string;

  @ManyToOne(() => HEW, { nullable: true })
  assignedBy?: HEW;

  @Column({ nullable: true })
  assignedById?: string;

  @ManyToOne(() => Household, { nullable: true })
  household?: Household;

  @Column({ nullable: true })
  householdId?: string;

  @ManyToOne(() => Patient, { nullable: true })
  patient?: Patient;

  @Column({ nullable: true })
  patientId?: string;

  @ManyToOne(() => Visit, (visit) => visit.followUpTasks, { nullable: true })
  relatedVisit?: Visit;

  @Column({ nullable: true })
  relatedVisitId?: string;

  @Column({ type: 'date' })
  @IsDate()
  dueDate: Date;

  @Column({ type: 'time', nullable: true })
  dueTime?: string;

  @Column({ type: 'decimal', precision: 10, scale: 8, nullable: true })
  @IsNumber()
  @IsOptional()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @Column({ type: 'decimal', precision: 11, scale: 8, nullable: true })
  @IsNumber()
  @IsOptional()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326, nullable: true })
  location: any;

  @Column({ type: 'enum', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: 'MEDIUM' })
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  priority: string;

  @Column({ type: 'enum', enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'OVERDUE'], default: 'PENDING' })
  @IsEnum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'OVERDUE'])
  status: string;

  @Column({ type: 'int', nullable: true })
  @IsNumber()
  @IsOptional()
  @Min(0)
  estimatedDurationMinutes?: number;

  @Column({ type: 'int', nullable: true })
  @IsNumber()
  @IsOptional()
  @Min(0)
  actualDurationMinutes?: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt?: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(100)
  completionScore?: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: {
    aiGenerated?: boolean;
    confidenceScore?: number;
    travelDistance?: number;
    travelTime?: number;
    weatherConditions?: string;
    dependencies?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  requirements?: {
    forms?: string[];
    equipment?: string[];
    medications?: string[];
    training?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  outcome?: {
    status: string;
    notes?: string;
    data?: Record<string, any>;
    attachments?: string[];
  };

  @Column({ type: 'boolean', default: false })
  isRecurring: boolean;

  @Column({ type: 'varchar', nullable: true })
  recurrencePattern?: string; // e.g., "DAILY", "WEEKLY", "MONTHLY"

  @Column({ type: 'int', nullable: true })
  recurrenceInterval?: number;

  @Column({ type: 'date', nullable: true })
  recurrenceEndDate?: Date;

  @Column({ type: 'varchar', nullable: true })
  parentTaskId?: string;

  @Column({ type: 'simple-array', nullable: true })
  tags?: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  createdBy?: string;

  @Column({ nullable: true })
  updatedBy?: string;

  @BeforeInsert()
  generateTaskCode() {
    if (!this.taskCode) {
      const timestamp = Date.now().toString().slice(-6);
      const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      this.taskCode = `TASK-${timestamp}${random}`;
    }
  }

  @BeforeInsert()
  updateLocation() {
    if (this.latitude && this.longitude) {
      this.location = {
        type: 'Point',
        coordinates: [this.longitude, this.latitude],
      };
    }
  }

  get isOverdue(): boolean {
    if (this.status !== 'PENDING' && this.status !== 'IN_PROGRESS') return false;
    
    const today = new Date();
    const dueDate = new Date(this.dueDate);
    
    if (this.dueTime) {
      const [hours, minutes] = this.dueTime.split(':').map(Number);
      dueDate.setHours(hours, minutes, 0, 0);
    }
    
    return today > dueDate;
  }

  get daysUntilDue(): number {
    const today = new Date();
    const dueDate = new Date(this.dueDate);
    const diffTime = dueDate.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  get isHighPriority(): boolean {
    return this.priority === 'HIGH' || this.priority === 'CRITICAL';
  }

  get isAssignedToCurrentUser(userId: string): boolean {
    return this.assignedToId === userId;
  }

  get canBeStarted(): boolean {
    return this.status === 'PENDING' && !this.isOverdue;
  }

  get canBeCompleted(): boolean {
    return this.status === 'IN_PROGRESS' || this.status === 'PENDING';
  }

  calculatePriorityScore(): number {
    let score = 0;
    
    // Priority level
    switch (this.priority) {
      case 'CRITICAL': score += 100; break;
      case 'HIGH': score += 75; break;
      case 'MEDIUM': score += 50; break;
      case 'LOW': score += 25; break;
    }
    
    // Due date proximity
    const daysUntilDue = this.daysUntilDue;
    if (daysUntilDue < 0) score += 50; // Overdue
    else if (daysUntilDue === 0) score += 40; // Due today
    else if (daysUntilDue === 1) score += 30; // Due tomorrow
    else if (daysUntilDue <= 3) score += 20; // Due in 3 days
    else if (daysUntilDue <= 7) score += 10; // Due in a week
    
    // AI confidence score
    if (this.metadata?.confidenceScore) {
      score += this.metadata.confidenceScore;
    }
    
    return score;
  }
}