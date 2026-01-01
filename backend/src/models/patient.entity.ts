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
  BeforeUpdate,
} from 'typeorm';
import { Household } from './household.entity';
import { Visit } from './visit.entity';
import { Exclude, Transform } from 'class-transformer';
import { EncryptionTransformer } from 'typeorm-encrypted';
import { IsEmail, IsDate, IsEnum, IsOptional, IsString, MinLength, MaxLength } from 'class-validator';

@Entity('patients')
export class Patient {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  @Index()
  patientCode: string;

  @ManyToOne(() => Household, (household) => household.patients, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  household: Household;

  @Column()
  householdId: string;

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

  @Column({ type: 'date', nullable: true })
  @IsDate()
  @IsOptional()
  @Transform(({ value }) => (value ? new Date(value) : null))
  dateOfBirth?: Date;

  @Column({ default: false })
  estimatedDob: boolean;

  @Column({ type: 'enum', enum: ['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'] })
  @IsEnum(['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'])
  gender: string;

  @Column({
    type: 'varchar',
    nullable: true,
    transformer: new EncryptionTransformer({
      key: process.env.ENCRYPTION_KEY || 'default_key_32_bytes_long_here',
      algorithm: 'aes-256-cbc',
      ivLength: 16,
    }),
  })
  @IsEmail()
  @IsOptional()
  @Exclude()
  email?: string;

  @Column({
    type: 'varchar',
    nullable: true,
    transformer: new EncryptionTransformer({
      key: process.env.ENCRYPTION_KEY || 'default_key_32_bytes_long_here',
      algorithm: 'aes-256-cbc',
      ivLength: 16,
    }),
  })
  @IsString()
  @IsOptional()
  @Exclude()
  phoneNumber?: string;

  @Column({ type: 'enum', enum: ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'], nullable: true })
  @IsEnum(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'])
  @IsOptional()
  maritalStatus?: string;

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  occupation?: string;

  @Column({ type: 'enum', enum: ['NONE', 'PRIMARY', 'SECONDARY', 'HIGHER'], nullable: true })
  @IsEnum(['NONE', 'PRIMARY', 'SECONDARY', 'HIGHER'])
  @IsOptional()
  educationLevel?: string;

  @Column({ type: 'simple-array', nullable: true })
  @IsString({ each: true })
  @IsOptional()
  knownAllergies?: string[];

  @Column({ type: 'simple-array', nullable: true })
  @IsString({ each: true })
  @IsOptional()
  chronicConditions?: string[];

  @Column({ type: 'simple-array', nullable: true })
  @IsString({ each: true })
  @IsOptional()
  medications?: string[];

  @Column({ nullable: true })
  @IsString()
  @IsOptional()
  bloodType?: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'jsonb', nullable: true })
  additionalInfo?: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 8, nullable: true })
  latitude?: number;

  @Column({ type: 'decimal', precision: 11, scale: 8, nullable: true })
  longitude?: number;

  @OneToMany(() => Visit, (visit) => visit.patient)
  visits: Visit[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  createdBy?: string;

  @Column({ nullable: true })
  updatedBy?: string;

  @Column({ type: 'varchar', nullable: true, unique: true })
  @Index()
  empiHash?: string;

  @BeforeInsert()
  @BeforeUpdate()
  generateEmpiHash() {
    // Generate EMPI hash for probabilistic matching
    const data = `${this.firstName.toLowerCase()}${this.lastName.toLowerCase()}${this.dateOfBirth?.toISOString().split('T')[0]}`;
    const crypto = require('crypto');
    this.empiHash = crypto.createHash('sha256').update(data).digest('hex');
  }

  @BeforeInsert()
  generatePatientCode() {
    if (!this.patientCode) {
      const timestamp = Date.now().toString().slice(-6);
      const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      this.patientCode = `PAT-${timestamp}${random}`;
    }
  }

  get age(): number {
    if (!this.dateOfBirth) return 0;
    const today = new Date();
    const birthDate = new Date(this.dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  }

  get fullName(): string {
    return `${this.firstName} ${this.lastName}`.trim();
  }

  get isChild(): boolean {
    return this.age < 5;
  }

  get isAdult(): boolean {
    return this.age >= 18;
  }

  get isElderly(): boolean {
    return this.age >= 60;
  }
}