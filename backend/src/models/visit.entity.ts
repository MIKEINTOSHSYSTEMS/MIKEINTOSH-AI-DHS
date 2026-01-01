import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  Index,
  BeforeInsert,
} from 'typeorm';
import { Household } from './household.entity';
import { Patient } from './patient.entity';
import { HEW } from './hew.entity';
import { IsEnum, IsJSON, IsOptional, IsString, IsDate, IsNumber, Min, Max } from 'class-validator';

@Entity('visits')
@Index(['visitDate', 'hewId'])
@Index(['householdId', 'visitDate'])
@Index(['patientId', 'visitDate'])
@Index(['visitType'])
@Index(['status'])
export class Visit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Household, (household) => household.visits, { nullable: true })
  household?: Household;

  @Column({ nullable: true })
  householdId?: string;

  @ManyToOne(() => Patient, (patient) => patient.visits, { nullable: true })
  patient?: Patient;

  @Column({ nullable: true })
  patientId?: string;

  @ManyToOne(() => HEW, (hew) => hew.visits, { nullable: false })
  hew: HEW;

  @Column()
  hewId: string;

  @Column({ type: 'date' })
  @IsDate()
  visitDate: Date;

  @Column({ type: 'time', nullable: true })
  visitTime?: string;

  @Column({ type: 'enum', enum: ['HEALTH_POST', 'HOUSEHOLD', 'COMMUNITY', 'OUTREACH', 'EMERGENCY'] })
  @IsEnum(['HEALTH_POST', 'HOUSEHOLD', 'COMMUNITY', 'OUTREACH', 'EMERGENCY'])
  visitType: string;

  @Column({ type: 'enum', enum: ['ROUTINE', 'FOLLOW_UP', 'REFERRAL', 'IMMUNIZATION', 'ANC', 'PNC', 'SICK_CHILD'] })
  @IsEnum(['ROUTINE', 'FOLLOW_UP', 'REFERRAL', 'IMMUNIZATION', 'ANC', 'PNC', 'SICK_CHILD'])
  visitPurpose: string;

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
  @Index({ spatial: true })
  location: any;

  @Column({ type: 'int', nullable: true })
  @IsNumber()
  @IsOptional()
  durationMinutes?: number;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  vitalSigns?: {
    temperature?: number;
    bloodPressureSystolic?: number;
    bloodPressureDiastolic?: number;
    heartRate?: number;
    respiratoryRate?: number;
    oxygenSaturation?: number;
    weight?: number;
    height?: number;
    muac?: number;
  };

  @Column({ type: 'simple-array', nullable: true })
  @IsString({ each: true })
  @IsOptional()
  servicesProvided?: string[];

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  clinicalFindings?: Record<string, any>;

  @Column({ type: 'simple-array', nullable: true })
  @IsString({ each: true })
  @IsOptional()
  diagnoses?: string[];

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  treatments?: {
    medications?: Array<{
      name: string;
      dosage: string;
      frequency: string;
      duration: string;
    }>;
    procedures?: string[];
    referrals?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  referrals?: Array<{
    facility: string;
    reason: string;
    urgency: 'ROUTINE' | 'URGENT' | 'EMERGENCY';
    notes?: string;
  }>;

  @Column({ type: 'boolean', default: false })
  followUpRequired: boolean;

  @Column({ type: 'date', nullable: true })
  nextVisitDate?: Date;

  @Column({ type: 'enum', enum: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'], default: 'SCHEDULED' })
  @IsEnum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])
  status: string;

  @Column({ type: 'enum', enum: ['PENDING', 'SYNCED', 'CONFLICT', 'ERROR'], default: 'PENDING' })
  @IsEnum(['PENDING', 'SYNCED', 'CONFLICT', 'ERROR'])
  syncStatus: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  @IsNumber()
  @Min(0)
  @Max(100)
  dataQualityScore: number;

  @Column({ type: 'text', nullable: true })
  @IsString()
  @IsOptional()
  notes?: string;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  formData?: Record<string, any>;

  @Column({ type: 'varchar', nullable: true })
  formId?: string;

  @Column({ type: 'varchar', nullable: true })
  formVersion?: string;

  @OneToMany(() => Task, (task) => task.relatedVisit)
  followUpTasks: Task[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  createdBy?: string;

  @Column({ nullable: true })
  updatedBy?: string;

  @BeforeInsert()
  updateLocation() {
    if (this.latitude && this.longitude) {
      this.location = {
        type: 'Point',
        coordinates: [this.longitude, this.latitude],
      };
    }
  }

  @BeforeInsert()
  setDefaultVisitTime() {
    if (!this.visitTime) {
      const now = new Date();
      this.visitTime = now.toTimeString().split(' ')[0];
    }
  }

  get isCompleted(): boolean {
    return this.status === 'COMPLETED';
  }

  get isOverdue(): boolean {
    if (this.status !== 'SCHEDULED') return false;
    const today = new Date();
    const visitDate = new Date(this.visitDate);
    return today > visitDate;
  }

  get hasCriticalFindings(): boolean {
    if (!this.clinicalFindings) return false;
    
    const criticalIndicators = [
      'severe_malnutrition',
      'high_fever',
      'respiratory_distress',
      'severe_dehydration',
      'emergency'
    ];
    
    return criticalIndicators.some(indicator => 
      this.clinicalFindings[indicator] === true || 
      this.clinicalFindings[indicator] === 'yes'
    );
  }

  get bmi(): number | null {
    if (!this.vitalSigns?.weight || !this.vitalSigns?.height) return null;
    const heightInMeters = this.vitalSigns.height / 100;
    return this.vitalSigns.weight / (heightInMeters * heightInMeters);
  }

  get bmiCategory(): string | null {
    const bmi = this.bmi;
    if (!bmi) return null;
    
    if (bmi < 18.5) return 'UNDERWEIGHT';
    if (bmi < 25) return 'NORMAL';
    if (bmi < 30) return 'OVERWEIGHT';
    return 'OBESE';
  }
}