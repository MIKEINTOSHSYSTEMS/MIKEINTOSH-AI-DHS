import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToOne,
  Index,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { Patient } from './patient.entity';
import { Visit } from './visit.entity';
import { HEW } from './hew.entity';
import { IsEnum, IsNumber, IsOptional, IsString, Min, Max } from 'class-validator';

@Entity('households')
@Index(['latitude', 'longitude'])
@Index(['riskCategory'])
@Index(['assignedHEWId'])
export class Household {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  @Index()
  householdCode: string;

  @Column()
  @IsString()
  householdHeadName: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  phoneNumber?: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  alternativePhone?: string;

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

  @Column({ type: 'text', nullable: true })
  @IsString()
  @IsOptional()
  address?: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  kebele?: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  zone?: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  region?: string;

  @Column({ type: 'enum', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: 'LOW' })
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  riskCategory: string;

  @Column({ type: 'enum', enum: ['VERY_POOR', 'POOR', 'MODERATE', 'ABOVE_AVERAGE', 'WELL_OFF'], nullable: true })
  @IsEnum(['VERY_POOR', 'POOR', 'MODERATE', 'ABOVE_AVERAGE', 'WELL_OFF'])
  @IsOptional()
  povertyStatus?: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  waterSource?: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  sanitationFacility?: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  housingType?: string;

  @Column({ type: 'int', default: 0 })
  @IsNumber()
  memberCount: number;

  @Column({ type: 'int', default: 0 })
  @IsNumber()
  childrenUnder5: number;

  @Column({ type: 'int', default: 0 })
  @IsNumber()
  pregnantWomen: number;

  @Column({ type: 'int', default: 0 })
  @IsNumber()
  elderlyCount: number;

  @Column({ type: 'date', nullable: true })
  lastVisitDate?: Date;

  @Column({ type: 'date', nullable: true })
  nextScheduledVisit?: Date;

  @ManyToOne(() => HEW, (hew) => hew.assignedHouseholds, { nullable: true })
  assignedHEW?: HEW;

  @Column({ nullable: true })
  assignedHEWId?: string;

  @Column({ type: 'jsonb', nullable: true })
  additionalInfo?: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'varchar', nullable: true, unique: true })
  @Index()
  eCHISHouseholdId?: string;

  @OneToMany(() => Patient, (patient) => patient.household)
  patients: Patient[];

  @OneToMany(() => Visit, (visit) => visit.household)
  visits: Visit[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  createdBy?: string;

  @Column({ nullable: true })
  updatedBy?: string;

  @BeforeInsert()
  generateHouseholdCode() {
    if (!this.householdCode) {
      const timestamp = Date.now().toString().slice(-6);
      const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      this.householdCode = `HH-${timestamp}${random}`;
    }
  }

  @BeforeInsert()
  @BeforeUpdate()
  updateLocation() {
    if (this.latitude && this.longitude) {
      this.location = {
        type: 'Point',
        coordinates: [this.longitude, this.latitude],
      };
    }
  }

  @BeforeInsert()
  @BeforeUpdate()
  calculateDemographics() {
    // These would be calculated based on patient data
    // For now, they're set manually or through separate updates
  }

  get hasHighRiskMembers(): boolean {
    return this.riskCategory === 'HIGH' || this.riskCategory === 'CRITICAL';
  }

  get daysSinceLastVisit(): number {
    if (!this.lastVisitDate) return Infinity;
    const today = new Date();
    const lastVisit = new Date(this.lastVisitDate);
    const diffTime = Math.abs(today.getTime() - lastVisit.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  get isVisitOverdue(): boolean {
    if (!this.nextScheduledVisit) return false;
    const today = new Date();
    const scheduled = new Date(this.nextScheduledVisit);
    return today > scheduled;
  }

  get locationString(): string {
    if (this.latitude && this.longitude) {
      return `${this.latitude.toFixed(6)}, ${this.longitude.toFixed(6)}`;
    }
    return this.address || 'Location not set';
  }
}