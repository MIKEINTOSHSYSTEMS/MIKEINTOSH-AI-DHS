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
import { Form } from './form.entity';
import { HEW } from './hew.entity';
import { Household } from './household.entity';
import { Patient } from './patient.entity';
import { IsEnum, IsJSON, IsOptional, IsString, IsNumber, Min, Max } from 'class-validator';

@Entity('form_submissions')
@Index(['formId', 'submittedAt'])
@Index(['hewId', 'submittedAt'])
@Index(['householdId', 'submittedAt'])
@Index(['patientId', 'submittedAt'])
@Index(['status', 'syncStatus'])
export class FormSubmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  submissionCode: string;

  @ManyToOne(() => Form, (form) => form.submissions, { nullable: false })
  form: Form;

  @Column()
  formId: string;

  @Column()
  formVersion: string;

  @ManyToOne(() => HEW, { nullable: false })
  hew: HEW;

  @Column()
  hewId: string;

  @ManyToOne(() => Household, { nullable: true })
  household?: Household;

  @Column({ nullable: true })
  householdId?: string;

  @ManyToOne(() => Patient, { nullable: true })
  patient?: Patient;

  @Column({ nullable: true })
  patientId?: string;

  @Column({ type: 'jsonb' })
  @IsJSON()
  data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  calculatedData?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  validationResults?: {
    isValid: boolean;
    errors?: Array<{ field: string; message: string }>;
    warnings?: Array<{ field: string; message: string }>;
  };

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

  @Column({ type: 'enum', enum: ['DRAFT', 'SUBMITTED', 'VALIDATED', 'PROCESSED', 'REJECTED'], default: 'DRAFT' })
  @IsEnum(['DRAFT', 'SUBMITTED', 'VALIDATED', 'PROCESSED', 'REJECTED'])
  status: string;

  @Column({ type: 'enum', enum: ['PENDING', 'SYNCED', 'CONFLICT', 'ERROR'], default: 'PENDING' })
  @IsEnum(['PENDING', 'SYNCED', 'CONFLICT', 'ERROR'])
  syncStatus: string;

  @Column({ type: 'timestamp' })
  submittedAt: Date;

  @Column({ type: 'int', nullable: true })
  @IsNumber()
  @IsOptional()
  @Min(0)
  completionTimeSeconds?: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  @IsNumber()
  @Min(0)
  @Max(100)
  dataQualityScore: number;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  attachments?: Array<{
    id: string;
    type: string;
    url: string;
    filename: string;
    size: number;
    mimeType: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  metadata?: {
    deviceId?: string;
    appVersion?: string;
    platform?: string;
    networkType?: string;
    batteryLevel?: number;
    offline?: boolean;
    syncAttempts?: number;
    lastSyncAttempt?: Date;
  };

  @Column({ type: 'varchar', nullable: true })
  @IsString()
  @IsOptional()
  comments?: string;

  @Column({ type: 'boolean', default: false })
  isTest: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @BeforeInsert()
  generateSubmissionCode() {
    if (!this.submissionCode) {
      const timestamp = Date.now().toString().slice(-6);
      const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      this.submissionCode = `SUB-${timestamp}${random}`;
    }
  }

  @BeforeInsert()
  setSubmittedAt() {
    if (!this.submittedAt) {
      this.submittedAt = new Date();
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

  get isSynced(): boolean {
    return this.syncStatus === 'SYNCED';
  }

  get hasErrors(): boolean {
    return this.validationResults?.isValid === false;
  }

  get isComplete(): boolean {
    return this.status === 'VALIDATED' || this.status === 'PROCESSED';
  }

  get fieldCount(): number {
    return Object.keys(this.data || {}).length;
  }

  get completionRate(): number {
    const form = this.form;
    if (!form) return 0;
    
    const totalFields = form.fieldCount;
    const completedFields = this.fieldCount;
    
    return totalFields > 0 ? (completedFields / totalFields) * 100 : 0;
  }

  calculateDataQuality(): number {
    let score = 0;
    const totalWeight = 100;
    let earnedWeight = 0;

    // Completeness (40%)
    const completionRate = this.completionRate;
    earnedWeight += (completionRate / 100) * 40;

    // Timeliness (30%)
    const submissionDelay = this.calculateSubmissionDelay();
    if (submissionDelay <= 3600) earnedWeight += 30; // Within 1 hour
    else if (submissionDelay <= 86400) earnedWeight += 20; // Within 24 hours
    else if (submissionDelay <= 172800) earnedWeight += 10; // Within 48 hours

    // Accuracy (30%)
    if (this.validationResults?.isValid) {
      earnedWeight += 30;
    } else if (this.validationResults?.warnings && !this.validationResults.errors) {
      earnedWeight += 20;
    } else if (this.validationResults?.errors?.length <= 2) {
      earnedWeight += 10;
    }

    return Math.round((earnedWeight / totalWeight) * 100);
  }

  private calculateSubmissionDelay(): number {
    if (!this.submittedAt || !this.createdAt) return 0;
    const submitted = new Date(this.submittedAt).getTime();
    const created = new Date(this.createdAt).getTime();
    return Math.floor((submitted - created) / 1000); // in seconds
  }

  extractClinicalData(): Record<string, any> {
    const clinicalData: Record<string, any> = {};

    // Extract common clinical fields
    const clinicalFields = [
      'temperature', 'blood_pressure_systolic', 'blood_pressure_diastolic',
      'heart_rate', 'respiratory_rate', 'oxygen_saturation', 'weight',
      'height', 'muac', 'bmi', 'blood_glucose', 'hemoglobin', 'malaria_test',
      'hiv_test', 'tb_test', 'pregnancy_test', 'symptoms', 'diagnosis',
      'treatment', 'medications', 'allergies', 'chronic_conditions'
    ];

    clinicalFields.forEach(field => {
      if (this.data[field] !== undefined) {
        clinicalData[field] = this.data[field];
      }
    });

    return clinicalData;
  }

  generateTaskTriggers(): Array<{ type: string; data: any }> {
    const triggers: Array<{ type: string; data: any }> = [];

    // Check for critical values that require immediate attention
    if (this.data.temperature && this.data.temperature >= 39) {
      triggers.push({
        type: 'HIGH_FEVER',
        data: { temperature: this.data.temperature, patientId: this.patientId }
      });
    }

    if (this.data.muac && this.data.muac < 11.5) {
      triggers.push({
        type: 'SEVERE_MALNUTRITION',
        data: { muac: this.data.muac, patientId: this.patientId }
      });
    }

    if (this.data.blood_pressure_systolic && this.data.blood_pressure_systolic > 180) {
      triggers.push({
        type: 'HYPERTENSIVE_CRISIS',
        data: { 
          systolic: this.data.blood_pressure_systolic,
          diastolic: this.data.blood_pressure_diastolic,
          patientId: this.patientId 
        }
      });
    }

    // Check for positive test results
    if (this.data.malaria_test === 'POSITIVE') {
      triggers.push({
        type: 'MALARIA_POSITIVE',
        data: { patientId: this.patientId, testResult: this.data.malaria_test }
      });
    }

    // Check for pregnancy-related triggers
    if (this.data.pregnancy_test === 'POSITIVE') {
      triggers.push({
        type: 'PREGNANCY_CONFIRMED',
        data: { patientId: this.patientId }
      });
    }

    return triggers;
  }
}