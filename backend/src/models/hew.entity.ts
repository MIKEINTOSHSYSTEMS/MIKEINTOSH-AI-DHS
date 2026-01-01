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
} from 'typeorm';
import { Household } from './household.entity';
import { Visit } from './visit.entity';
import { Task } from './task.entity';
import { Activity } from './activity.entity';
import { Exclude } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength, MaxLength, IsPhoneNumber } from 'class-validator';
import * as bcrypt from 'bcrypt';

@Entity('hews')
@Index(['phoneNumber'], { unique: true })
@Index(['email'], { unique: true, where: "email IS NOT NULL AND email != ''" })
export class HEW {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  @Index()
  hewCode: string;

  @Column()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  firstName: string;

  @Column()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  lastName: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  middleName?: string;

  @Column({ unique: true })
  @IsPhoneNumber('ET')
  phoneNumber: string;

  @Column({ nullable: true, unique: true })
  @IsEmail()
  @IsOptional()
  email?: string;

  @Column({ select: false })
  @Exclude()
  password: string;

  @Column({ type: 'enum', enum: ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'ON_LEAVE'], default: 'ACTIVE' })
  @IsEnum(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'ON_LEAVE'])
  status: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  qualification?: string;

  @Column({ type: 'date', nullable: true })
  employmentDate?: Date;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  healthPost?: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  catchmentArea?: string;

  @Column({ type: 'decimal', precision: 10, scale: 8, nullable: true })
  latitude?: number;

  @Column({ type: 'decimal', precision: 11, scale: 8, nullable: true })
  longitude?: number;

  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326, nullable: true })
  @Index({ spatial: true })
  location: any;

  @ManyToOne(() => HEW, (hew) => hew.supervisedHEWs, { nullable: true })
  supervisor?: HEW;

  @Column({ nullable: true })
  supervisorId?: string;

  @Column({ type: 'boolean', default: false })
  isSupervisor: boolean;

  @Column({ type: 'int', default: 0 })
  supervisedHEWCount: number;

  @Column({ type: 'varchar', nullable: true })
  deviceId?: string;

  @Column({ type: 'varchar', nullable: true })
  appVersion?: string;

  @Column({ type: 'timestamp', nullable: true })
  lastSyncAt?: Date;

  @Column({ type: 'boolean', default: false })
  isOnline: boolean;

  @Column({ type: 'jsonb', nullable: true })
  settings?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  preferences?: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  performanceScore: number;

  @Column({ type: 'int', default: 0 })
  totalVisits: number;

  @Column({ type: 'int', default: 0 })
  completedTasks: number;

  @Column({ type: 'int', default: 0 })
  activeTasks: number;

  @Column({ type: 'varchar', nullable: true })
  profilePicture?: string;

  @OneToMany(() => Household, (household) => household.assignedHEW)
  assignedHouseholds: Household[];

  @OneToMany(() => Visit, (visit) => visit.hew)
  visits: Visit[];

  @OneToMany(() => Task, (task) => task.assignedTo)
  tasks: Task[];

  @OneToMany(() => Activity, (activity) => activity.hew)
  activities: Activity[];

  @OneToMany(() => HEW, (hew) => hew.supervisor)
  supervisedHEWs: HEW[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @BeforeInsert()
  async hashPassword() {
    if (this.password) {
      const salt = await bcrypt.genSalt(10);
      this.password = await bcrypt.hash(this.password, salt);
    }
  }

  @BeforeInsert()
  generateHewCode() {
    if (!this.hewCode) {
      const timestamp = Date.now().toString().slice(-6);
      const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      this.hewCode = `HEW-${timestamp}${random}`;
    }
  }

  @BeforeInsert()
  @BeforeInsert()
  updateLocation() {
    if (this.latitude && this.longitude) {
      this.location = {
        type: 'Point',
        coordinates: [this.longitude, this.latitude],
      };
    }
  }

  async validatePassword(password: string): Promise<boolean> {
    return bcrypt.compare(password, this.password);
  }

  get fullName(): string {
    return `${this.firstName} ${this.lastName}`.trim();
  }

  get isActive(): boolean {
    return this.status === 'ACTIVE';
  }

  get experienceYears(): number {
    if (!this.employmentDate) return 0;
    const today = new Date();
    const employment = new Date(this.employmentDate);
    return Math.floor((today.getTime() - employment.getTime()) / (1000 * 60 * 60 * 24 * 365.25));
  }

  get assignedHouseholdCount(): number {
    return this.assignedHouseholds ? this.assignedHouseholds.length : 0;
  }

  get taskCompletionRate(): number {
    if (this.totalVisits === 0) return 0;
    return (this.completedTasks / this.totalVisits) * 100;
  }
}