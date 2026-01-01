import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, Like, ILike, Not, IsNull } from 'typeorm';
import { Patient } from '../../models/patient.entity';
import { Household } from '../../models/household.entity';
import { Visit } from '../../models/visit.entity';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { SearchPatientDto } from './dto/search-patient.dto';
import { MergePatientDto } from './dto/merge-patient.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import { format, subYears, subMonths } from 'date-fns';

@Injectable()
export class PatientsService {
  constructor(
    @InjectRepository(Patient)
    private patientRepository: Repository<Patient>,
    @InjectRepository(Household)
    private householdRepository: Repository<Household>,
    @InjectRepository(Visit)
    private visitRepository: Repository<Visit>,
    private eventEmitter: EventEmitter2,
  ) {}

  async create(createPatientDto: CreatePatientDto, userId: string): Promise<Patient> {
    // Validate household
    const household = await this.householdRepository.findOne({
      where: { id: createPatientDto.householdId },
    });
    if (!household) {
      throw new BadRequestException('Household not found');
    }

    // Check for potential duplicates
    const potentialDuplicates = await this.findPotentialDuplicates(createPatientDto);
    if (potentialDuplicates.length > 0) {
      throw new ConflictException({
        message: 'Potential duplicate patients found',
        duplicates: potentialDuplicates,
      });
    }

    const patient = this.patientRepository.create({
      ...createPatientDto,
      household,
      createdBy: userId,
      updatedBy: userId,
    });

    const savedPatient = await this.patientRepository.save(patient);

    // Update household demographics
    await this.updateHouseholdDemographics(household.id);

    // Emit event
    this.eventEmitter.emit('patient.created', {
      patientId: savedPatient.id,
      householdId: savedPatient.householdId,
      createdById: userId,
    });

    return savedPatient;
  }

  async findAll(filters: {
    householdId?: string;
    gender?: string;
    status?: string;
    search?: string;
    page: number;
    limit: number;
  }): Promise<{ data: Patient[]; total: number; page: number; limit: number }> {
    const { householdId, gender, status, search, page, limit } = filters;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (householdId) where.householdId = householdId;
    if (gender) where.gender = gender;
    if (status) where.isActive = status === 'active';

    // Search across multiple fields
    if (search) {
      where.$or = [
        { firstName: ILike(`%${search}%`) },
        { lastName: ILike(`%${search}%`) },
        { patientCode: ILike(`%${search}%`) },
        { phoneNumber: ILike(`%${search}%`) },
      ];
    }

    const [data, total] = await this.patientRepository.findAndCount({
      where,
      relations: ['household'],
      order: { lastName: 'ASC', firstName: 'ASC' },
      skip,
      take: limit,
    });

    return {
      data,
      total,
      page,
      limit,
    };
  }

  async findOne(id: string): Promise<Patient> {
    const patient = await this.patientRepository.findOne({
      where: { id },
      relations: ['household', 'visits', 'visits.hew'],
    });

    if (!patient) {
      throw new NotFoundException(`Patient with ID ${id} not found`);
    }

    return patient;
  }

  async update(id: string, updatePatientDto: UpdatePatientDto, userId: string): Promise<Patient> {
    const patient = await this.findOne(id);

    // Check for duplicates if name or DOB changed
    if (updatePatientDto.firstName || updatePatientDto.lastName || updatePatientDto.dateOfBirth) {
      const checkData = {
        firstName: updatePatientDto.firstName || patient.firstName,
        lastName: updatePatientDto.lastName || patient.lastName,
        dateOfBirth: updatePatientDto.dateOfBirth || patient.dateOfBirth,
      };
      const duplicates = await this.findPotentialDuplicates(checkData, id);
      if (duplicates.length > 0) {
        throw new ConflictException({
          message: 'Update would create duplicate patient',
          duplicates,
        });
      }
    }

    // Update household if changed
    if (updatePatientDto.householdId && updatePatientDto.householdId !== patient.householdId) {
      const newHousehold = await this.householdRepository.findOne({
        where: { id: updatePatientDto.householdId },
      });
      if (!newHousehold) {
        throw new BadRequestException('New household not found');
      }
      patient.household = newHousehold;
    }

    Object.assign(patient, updatePatientDto);
    patient.updatedBy = userId;
    patient.updatedAt = new Date();

    const updatedPatient = await this.patientRepository.save(patient);

    // Update demographics for both old and new households if household changed
    if (updatePatientDto.householdId && updatePatientDto.householdId !== patient.householdId) {
      await this.updateHouseholdDemographics(patient.householdId);
      await this.updateHouseholdDemographics(updatePatientDto.householdId);
    } else {
      await this.updateHouseholdDemographics(patient.householdId);
    }

    this.eventEmitter.emit('patient.updated', {
      patientId: updatedPatient.id,
      updatedById: userId,
      changes: updatePatientDto,
    });

    return updatedPatient;
  }

  async remove(id: string, userId: string): Promise<void> {
    const patient = await this.findOne(id);

    // Check if patient has visits
    const visitCount = await this.visitRepository.count({
      where: { patientId: id },
    });

    if (visitCount > 0) {
      throw new BadRequestException('Cannot delete patient with visit history');
    }

    await this.patientRepository.remove(patient);

    // Update household demographics
    await this.updateHouseholdDemographics(patient.householdId);

    this.eventEmitter.emit('patient.deleted', {
      patientId: id,
      deletedById: userId,
      householdId: patient.householdId,
    });
  }

  async deactivate(id: string, userId: string): Promise<Patient> {
    const patient = await this.findOne(id);
    patient.isActive = false;
    patient.updatedBy = userId;
    
    const deactivatedPatient = await this.patientRepository.save(patient);
    
    this.eventEmitter.emit('patient.deactivated', {
      patientId: id,
      deactivatedById: userId,
    });
    
    return deactivatedPatient;
  }

  async reactivate(id: string, userId: string): Promise<Patient> {
    const patient = await this.findOne(id);
    patient.isActive = true;
    patient.updatedBy = userId;
    
    const reactivatedPatient = await this.patientRepository.save(patient);
    
    this.eventEmitter.emit('patient.reactivated', {
      patientId: id,
      reactivatedById: userId,
    });
    
    return reactivatedPatient;
  }

  async search(searchDto: SearchPatientDto): Promise<Patient[]> {
    const { query, householdId, gender, ageMin, ageMax } = searchDto;
    
    const qb = this.patientRepository.createQueryBuilder('patient')
      .leftJoinAndSelect('patient.household', 'household')
      .where('patient.isActive = :isActive', { isActive: true });

    if (query) {
      qb.andWhere(
        '(patient.firstName ILIKE :query OR ' +
        'patient.lastName ILIKE :query OR ' +
        'patient.patientCode ILIKE :query OR ' +
        'patient.phoneNumber ILIKE :query)',
        { query: `%${query}%` }
      );
    }

    if (householdId) {
      qb.andWhere('patient.householdId = :householdId', { householdId });
    }

    if (gender) {
      qb.andWhere('patient.gender = :gender', { gender });
    }

    if (ageMin !== undefined) {
      const maxBirthDate = subYears(new Date(), ageMin);
      qb.andWhere('patient.dateOfBirth <= :maxBirthDate', { maxBirthDate });
    }

    if (ageMax !== undefined) {
      const minBirthDate = subYears(new Date(), ageMax + 1);
      qb.andWhere('patient.dateOfBirth >= :minBirthDate', { minBirthDate });
    }

    return qb.orderBy('patient.lastName', 'ASC').addOrderBy('patient.firstName', 'ASC').getMany();
  }

  async findByHousehold(householdId: string, filters: { page: number; limit: number }): Promise<{ data: Patient[]; total: number }> {
    const [data, total] = await this.patientRepository.findAndCount({
      where: { householdId, isActive: true },
      relations: ['visits'],
      order: { 
        dateOfBirth: 'ASC',
        lastName: 'ASC',
      },
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    });

    return { data, total };
  }

  async getHighRiskPatients(filters: { page: number; limit: number }): Promise<Patient[]> {
    // Get patients with certain conditions or demographics
    const highRiskConditions = [
      'SEVERE_MALNUTRITION',
      'HIGH_FEVER',
      'PREGNANCY_HIGH_RISK',
      'CHRONIC_DISEASE',
      'IMMUNOCOMPROMISED',
    ];

    return this.patientRepository
      .createQueryBuilder('patient')
      .leftJoinAndSelect('patient.household', 'household')
      .where('patient.isActive = :isActive', { isActive: true })
      .andWhere(
        '(patient.chronicConditions && ARRAY[:...conditions] OR ' +
        'patient.age < :childAge OR ' +
        'patient.age > :elderlyAge OR ' +
        'household.riskCategory IN (:...riskCategories))',
        {
          conditions: highRiskConditions,
          childAge: 5,
          elderlyAge: 60,
          riskCategories: ['HIGH', 'CRITICAL'],
        }
      )
      .orderBy('household.riskCategory', 'DESC')
      .addOrderBy('patient.age', 'ASC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getMany();
  }

  async findDuplicates(threshold: number): Promise<any[]> {
    // Find potential duplicate patients using EMPI hash and similarity
    const patients = await this.patientRepository.find({
      where: { isActive: true },
      select: ['id', 'firstName', 'lastName', 'dateOfBirth', 'gender', 'empiHash'],
    });

    const duplicates = [];
    const processed = new Set();

    for (let i = 0; i < patients.length; i++) {
      if (processed.has(patients[i].id)) continue;

      const group = [patients[i]];
      
      for (let j = i + 1; j < patients.length; j++) {
        if (processed.has(patients[j].id)) continue;

        const similarity = this.calculatePatientSimilarity(patients[i], patients[j]);
        if (similarity >= threshold) {
          group.push(patients[j]);
          processed.add(patients[j].id);
        }
      }

      if (group.length > 1) {
        duplicates.push({
          patients: group,
          confidence: this.calculateGroupConfidence(group),
          reasons: this.getDuplicateReasons(group),
        });
        processed.add(patients[i].id);
      }
    }

    return duplicates;
  }

  async merge(mergePatientDto: MergePatientDto, userId: string): Promise<Patient> {
    const { primaryId, duplicateIds, mergeStrategy } = mergePatientDto;

    const primaryPatient = await this.findOne(primaryId);
    const duplicatePatients = await this.patientRepository.findByIds(duplicateIds);

    if (duplicatePatients.length === 0) {
      throw new BadRequestException('No duplicate patients specified');
    }

    // Merge data based on strategy
    const mergedData = this.mergePatientData(primaryPatient, duplicatePatients, mergeStrategy);

    // Update primary patient with merged data
    Object.assign(primaryPatient, mergedData);
    primaryPatient.updatedBy = userId;

    // Transfer visits from duplicates to primary
    for (const duplicate of duplicatePatients) {
      await this.visitRepository.update(
        { patientId: duplicate.id },
        { patientId: primaryPatient.id }
      );
    }

    // Deactivate duplicate patients
    await this.patientRepository.update(
      { id: In(duplicateIds) },
      { 
        isActive: false,
        updatedBy: userId,
        mergeNote: `Merged into patient ${primaryPatient.patientCode}`,
      }
    );

    const mergedPatient = await this.patientRepository.save(primaryPatient);

    // Update household demographics
    await this.updateHouseholdDemographics(primaryPatient.householdId);

    this.eventEmitter.emit('patient.merged', {
      primaryPatientId: primaryPatient.id,
      duplicatePatientIds: duplicateIds,
      mergedById: userId,
    });

    return mergedPatient;
  }

  async getVisitHistory(patientId: string, filters: { page: number; limit: number }): Promise<any> {
    const [visits, total] = await this.visitRepository.findAndCount({
      where: { patientId },
      relations: ['hew', 'household'],
      order: { visitDate: 'DESC' },
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    });

    return {
      visits,
      total,
      page: filters.page,
      limit: filters.limit,
    };
  }

  async getTimeline(patientId: string): Promise<any[]> {
    const visits = await this.visitRepository.find({
      where: { patientId },
      relations: ['hew'],
      order: { visitDate: 'ASC' },
    });

    const timeline = [];

    // Add patient creation event
    const patient = await this.findOne(patientId);
    timeline.push({
      date: patient.createdAt,
      type: 'PATIENT_CREATED',
      title: 'Patient Registered',
      description: `Patient ${patient.fullName} was registered`,
      data: { patientId: patient.id },
    });

    // Add visits to timeline
    for (const visit of visits) {
      timeline.push({
        date: visit.visitDate,
        type: 'VISIT',
        title: `Visit by ${visit.hew?.fullName || 'HEW'}`,
        description: `${visit.visitPurpose} visit`,
        data: {
          visitId: visit.id,
          visitType: visit.visitType,
          diagnoses: visit.diagnoses,
          services: visit.servicesProvided,
        },
      });

      // Add follow-up tasks if any
      if (visit.nextVisitDate) {
        timeline.push({
          date: visit.nextVisitDate,
          type: 'FOLLOW_UP_SCHEDULED',
          title: 'Follow-up Scheduled',
          description: 'Follow-up visit scheduled',
          data: { visitId: visit.id },
        });
      }
    }

    // Sort by date
    return timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  async getClinicalSummary(patientId: string): Promise<any> {
    const patient = await this.findOne(patientId);
    const visits = await this.visitRepository.find({
      where: { patientId },
      order: { visitDate: 'DESC' },
      take: 10,
    });

    // Calculate health metrics
    const metrics = {
      totalVisits: visits.length,
      lastVisitDate: visits.length > 0 ? visits[0].visitDate : null,
      commonDiagnoses: this.getCommonDiagnoses(visits),
      vitalTrends: this.getVitalTrends(visits),
      medicationHistory: this.getMedicationHistory(visits),
      riskFactors: this.assessRiskFactors(patient, visits),
    };

    return {
      patient: {
        id: patient.id,
        name: patient.fullName,
        age: patient.age,
        gender: patient.gender,
        bloodType: patient.bloodType,
        allergies: patient.knownAllergies,
        chronicConditions: patient.chronicConditions,
      },
      metrics,
      recentVisits: visits.slice(0, 5),
      recommendations: this.generateRecommendations(patient, visits),
    };
  }

  async import(importData: any[], userId: string): Promise<any> {
    const results = {
      created: 0,
      updated: 0,
      skipped: 0,
      errors: [],
    };

    for (const [index, row] of importData.entries()) {
      try {
        // Validate required fields
        if (!row.firstName || !row.lastName || !row.householdId) {
          results.skipped++;
          results.errors.push({
            row: index + 1,
            error: 'Missing required fields',
            data: row,
          });
          continue;
        }

        // Check for existing patient
        const existing = await this.patientRepository.findOne({
          where: {
            firstName: row.firstName,
            lastName: row.lastName,
            householdId: row.householdId,
          },
        });

        if (existing) {
          // Update existing
          Object.assign(existing, row);
          existing.updatedBy = userId;
          await this.patientRepository.save(existing);
          results.updated++;
        } else {
          // Create new
          const patient = this.patientRepository.create({
            ...row,
            createdBy: userId,
            updatedBy: userId,
          });
          await this.patientRepository.save(patient);
          results.created++;
        }
      } catch (error) {
        results.skipped++;
        results.errors.push({
          row: index + 1,
          error: error.message,
          data: row,
        });
      }
    }

    return results;
  }

  async exportToCSV(householdId?: string): Promise<string> {
    const where: any = { isActive: true };
    if (householdId) where.householdId = householdId;

    const patients = await this.patientRepository.find({
      where,
      relations: ['household'],
      order: { lastName: 'ASC', firstName: 'ASC' },
    });

    // Convert to CSV
    const headers = [
      'Patient Code',
      'First Name',
      'Last Name',
      'Date of Birth',
      'Gender',
      'Phone Number',
      'Blood Type',
      'Allergies',
      'Chronic Conditions',
      'Household Code',
      'Status',
    ];

    const rows = patients.map(patient => [
      patient.patientCode,
      patient.firstName,
      patient.lastName,
      patient.dateOfBirth ? format(patient.dateOfBirth, 'yyyy-MM-dd') : '',
      patient.gender,
      patient.phoneNumber || '',
      patient.bloodType || '',
      patient.knownAllergies?.join('; ') || '',
      patient.chronicConditions?.join('; ') || '',
      patient.household?.householdCode || '',
      patient.isActive ? 'Active' : 'Inactive',
    ]);

    return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
  }

  async sync(syncData: any[], userId: string): Promise<any> {
    const results = {
      created: 0,
      updated: 0,
      conflicts: 0,
      errors: 0,
    };

    for (const patientData of syncData) {
      try {
        if (patientData.id) {
          // Update existing
          const existing = await this.patientRepository.findOne({
            where: { id: patientData.id },
          });

          if (existing) {
            // Check for conflicts
            const isConflict = this.checkPatientConflict(existing, patientData);
            if (isConflict) {
              results.conflicts++;
              continue;
            }

            Object.assign(existing, patientData);
            existing.updatedBy = userId;
            await this.patientRepository.save(existing);
            results.updated++;
          } else {
            // Create new with ID
            const patient = this.patientRepository.create({
              ...patientData,
              createdBy: userId,
              updatedBy: userId,
            });
            await this.patientRepository.save(patient);
            results.created++;
          }
        } else {
          // Create new without ID
          const patient = this.patientRepository.create({
            ...patientData,
            createdBy: userId,
            updatedBy: userId,
          });
          await this.patientRepository.save(patient);
          results.created++;
        }
      } catch (error) {
        results.errors++;
        console.error('Sync error:', error);
      }
    }

    return results;
  }

  private async findPotentialDuplicates(patientData: any, excludeId?: string): Promise<Patient[]> {
    const where: any = { isActive: true };
    
    if (excludeId) {
      where.id = Not(excludeId);
    }

    const patients = await this.patientRepository.find({ where });

    return patients.filter(patient => {
      const similarity = this.calculatePatientSimilarity(patientData, patient);
      return similarity >= 0.8; // 80% similarity threshold
    });
  }

  private calculatePatientSimilarity(patient1: any, patient2: any): number {
    let score = 0;
    let totalWeight = 0;

    // Name similarity (40% weight)
    if (patient1.firstName && patient2.firstName) {
      const firstNameSim = this.stringSimilarity(patient1.firstName.toLowerCase(), patient2.firstName.toLowerCase());
      score += firstNameSim * 20;
      totalWeight += 20;
    }

    if (patient1.lastName && patient2.lastName) {
      const lastNameSim = this.stringSimilarity(patient1.lastName.toLowerCase(), patient2.lastName.toLowerCase());
      score += lastNameSim * 20;
      totalWeight += 20;
    }

    // Date of birth similarity (30% weight)
    if (patient1.dateOfBirth && patient2.dateOfBirth) {
      const dob1 = new Date(patient1.dateOfBirth);
      const dob2 = new Date(patient2.dateOfBirth);
      if (dob1.toDateString() === dob2.toDateString()) {
        score += 30;
      }
      totalWeight += 30;
    }

    // Gender similarity (10% weight)
    if (patient1.gender && patient2.gender) {
      if (patient1.gender === patient2.gender) {
        score += 10;
      }
      totalWeight += 10;
    }

    // Phone number similarity (20% weight)
    if (patient1.phoneNumber && patient2.phoneNumber) {
      if (patient1.phoneNumber === patient2.phoneNumber) {
        score += 20;
      }
      totalWeight += 20;
    }

    return totalWeight > 0 ? score / totalWeight : 0;
  }

  private stringSimilarity(str1: string, str2: string): number {
    // Simple Levenshtein distance based similarity
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;
    
    if (longer.length === 0) return 1.0;
    
    const distance = this.levenshteinDistance(longer, shorter);
    return (longer.length - distance) / longer.length;
  }

  private levenshteinDistance(a: string, b: string): number {
    const matrix = Array(b.length + 1).fill(null).map(() => Array(a.length + 1).fill(null));

    for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= b.length; j++) matrix[j][0] = j;

    for (let j = 1; j <= b.length; j++) {
      for (let i = 1; i <= a.length; i++) {
        const indicator = a[i - 1] === b[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1,
          matrix[j - 1][i] + 1,
          matrix[j - 1][i - 1] + indicator
        );
      }
    }

    return matrix[b.length][a.length];
  }

  private calculateGroupConfidence(patients: Patient[]): number {
    // Calculate confidence that these are duplicates
    let totalSimilarity = 0;
    let comparisons = 0;

    for (let i = 0; i < patients.length; i++) {
      for (let j = i + 1; j < patients.length; j++) {
        totalSimilarity += this.calculatePatientSimilarity(patients[i], patients[j]);
        comparisons++;
      }
    }

    return comparisons > 0 ? totalSimilarity / comparisons : 0;
  }

  private getDuplicateReasons(patients: Patient[]): string[] {
    const reasons = [];
    
    // Check for same name
    const firstNames = patients.map(p => p.firstName?.toLowerCase());
    const lastNames = patients.map(p => p.lastName?.toLowerCase());
    
    if (new Set(firstNames).size === 1 && new Set(lastNames).size === 1) {
      reasons.push('Same name');
    }

    // Check for same DOB
    const dobs = patients.map(p => p.dateOfBirth?.toISOString().split('T')[0]);
    if (new Set(dobs.filter(Boolean)).size === 1) {
      reasons.push('Same date of birth');
    }

    // Check for same phone
    const phones = patients.map(p => p.phoneNumber);
    const uniquePhones = new Set(phones.filter(Boolean));
    if (uniquePhones.size === 1) {
      reasons.push('Same phone number');
    }

    return reasons;
  }

  private mergePatientData(primary: Patient, duplicates: Patient[], strategy: string): any {
    const merged: any = {};

    // Always keep primary patient's ID and basic info
    merged.id = primary.id;
    merged.patientCode = primary.patientCode;
    merged.firstName = primary.firstName;
    merged.lastName = primary.lastName;

    // Merge other fields based on strategy
    const allPatients = [primary, ...duplicates];

    switch (strategy) {
      case 'KEEP_RECENT':
        // Keep most recent values
        merged.dateOfBirth = this.getMostRecentValue(allPatients, 'dateOfBirth');
        merged.gender = this.getMostRecentValue(allPatients, 'gender');
        merged.phoneNumber = this.getMostRecentValue(allPatients, 'phoneNumber');
        merged.email = this.getMostRecentValue(allPatients, 'email');
        merged.bloodType = this.getMostRecentValue(allPatients, 'bloodType');
        merged.knownAllergies = this.mergeArrays(allPatients, 'knownAllergies');
        merged.chronicConditions = this.mergeArrays(allPatients, 'chronicConditions');
        merged.medications = this.mergeArrays(allPatients, 'medications');
        break;

      case 'KEEP_COMPLETE':
        // Keep most complete values (non-empty)
        merged.dateOfBirth = this.getMostCompleteValue(allPatients, 'dateOfBirth');
        merged.gender = this.getMostCompleteValue(allPatients, 'gender');
        merged.phoneNumber = this.getMostCompleteValue(allPatients, 'phoneNumber');
        merged.email = this.getMostCompleteValue(allPatients, 'email');
        merged.bloodType = this.getMostCompleteValue(allPatients, 'bloodType');
        merged.knownAllergies = this.mergeArraysUnique(allPatients, 'knownAllergies');
        merged.chronicConditions = this.mergeArraysUnique(allPatients, 'chronicConditions');
        merged.medications = this.mergeArraysUnique(allPatients, 'medications');
        break;

      default: // 'KEEP_PRIMARY'
        // Keep primary patient's values
        merged.dateOfBirth = primary.dateOfBirth;
        merged.gender = primary.gender;
        merged.phoneNumber = primary.phoneNumber;
        merged.email = primary.email;
        merged.bloodType = primary.bloodType;
        merged.knownAllergies = primary.knownAllergies;
        merged.chronicConditions = primary.chronicConditions;
        merged.medications = primary.medications;
    }

    return merged;
  }

  private getMostRecentValue(patients: Patient[], field: string): any {
    return patients.reduce((recent, patient) => {
      if (!patient[field]) return recent;
      if (!recent) return patient[field];
      
      // Compare update timestamps
      const patientUpdated = patient.updatedAt || patient.createdAt;
      const recentUpdated = recent.updatedAt || recent.createdAt;
      
      return patientUpdated > recentUpdated ? patient[field] : recent[field];
    }, null);
  }

  private getMostCompleteValue(patients: Patient[], field: string): any {
    return patients.reduce((complete, patient) => {
      if (!patient[field]) return complete;
      if (!complete) return patient[field];
      
      // Prefer non-empty values
      if (Array.isArray(patient[field]) && patient[field].length > 0) {
        return patient[field];
      }
      if (typeof patient[field] === 'string' && patient[field].trim().length > 0) {
        return patient[field];
      }
      
      return complete;
    }, null);
  }

  private mergeArrays(patients: Patient[], field: string): string[] {
    const allValues = patients.reduce((acc, patient) => {
      if (patient[field] && Array.isArray(patient[field])) {
        return [...acc, ...patient[field]];
      }
      return acc;
    }, []);

    return [...new Set(allValues)];
  }

  private mergeArraysUnique(patients: Patient[], field: string): string[] {
    const allValues = this.mergeArrays(patients, field);
    return Array.from(new Set(allValues));
  }

  private async updateHouseholdDemographics(householdId: string): Promise<void> {
    const patients = await this.patientRepository.find({
      where: { householdId, isActive: true },
    });

    const demographics = {
      memberCount: patients.length,
      childrenUnder5: patients.filter(p => p.age < 5).length,
      pregnantWomen: patients.filter(p => 
        p.gender === 'FEMALE' && p.age >= 15 && p.age <= 49
        // In production, would check pregnancy status
      ).length,
      elderlyCount: patients.filter(p => p.age >= 60).length,
    };

    await this.householdRepository.update(householdId, demographics);
  }

  private getCommonDiagnoses(visits: Visit[]): string[] {
    const diagnosisCount: Record<string, number> = {};
    
    visits.forEach(visit => {
      if (visit.diagnoses) {
        visit.diagnoses.forEach(diagnosis => {
          diagnosisCount[diagnosis] = (diagnosisCount[diagnosis] || 0) + 1;
        });
      }
    });

    return Object.entries(diagnosisCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([diagnosis]) => diagnosis);
  }

  private getVitalTrends(visits: Visit[]): any {
    const trends = {
      temperature: [],
      bloodPressure: [],
      heartRate: [],
      weight: [],
    };

    visits.forEach(visit => {
      if (visit.vitalSigns) {
        const date = visit.visitDate;
        
        if (visit.vitalSigns.temperature) {
          trends.temperature.push({ date, value: visit.vitalSigns.temperature });
        }
        
        if (visit.vitalSigns.bloodPressureSystolic && visit.vitalSigns.bloodPressureDiastolic) {
          trends.bloodPressure.push({
            date,
            systolic: visit.vitalSigns.bloodPressureSystolic,
            diastolic: visit.vitalSigns.bloodPressureDiastolic,
          });
        }
        
        if (visit.vitalSigns.heartRate) {
          trends.heartRate.push({ date, value: visit.vitalSigns.heartRate });
        }
        
        if (visit.vitalSigns.weight) {
          trends.weight.push({ date, value: visit.vitalSigns.weight });
        }
      }
    });

    return trends;
  }

  private getMedicationHistory(visits: Visit[]): any[] {
    const medications: any[] = [];
    
    visits.forEach(visit => {
      if (visit.treatments?.medications) {
        visit.treatments.medications.forEach(med => {
          medications.push({
            date: visit.visitDate,
            name: med.name,
            dosage: med.dosage,
            frequency: med.frequency,
            duration: med.duration,
          });
        });
      }
    });

    return medications;
  }

  private assessRiskFactors(patient: Patient, visits: Visit[]): string[] {
    const riskFactors: string[] = [];

    // Age-based risks
    if (patient.age < 5) riskFactors.push('UNDER_5');
    if (patient.age >= 60) riskFactors.push('ELDERLY');
    
    // Gender-based risks
    if (patient.gender === 'FEMALE' && patient.age >= 15 && patient.age <= 49) {
      riskFactors.push('REPRODUCTIVE_AGE');
    }

    // Condition-based risks
    if (patient.chronicConditions?.length > 0) {
      riskFactors.push('CHRONIC_CONDITION');
    }

    if (patient.knownAllergies?.length > 0) {
      riskFactors.push('ALLERGIES');
    }

    // Visit-based risks
    const recentVisits = visits.filter(v => 
      new Date(v.visitDate) > subMonths(new Date(), 6)
    );

    if (recentVisits.some(v => v.diagnoses?.includes('MALARIA'))) {
      riskFactors.push('RECENT_MALARIA');
    }

    if (recentVisits.some(v => v.diagnoses?.includes('TB'))) {
      riskFactors.push('RECENT_TB');
    }

    // Vital sign risks
    const lastVisit = visits[0];
    if (lastVisit?.vitalSigns) {
      if (lastVisit.vitalSigns.temperature > 38) {
        riskFactors.push('FEVER');
      }
      
      if (lastVisit.vitalSigns.muac && lastVisit.vitalSigns.muac < 11.5) {
        riskFactors.push('MALNUTRITION');
      }
    }

    return riskFactors;
  }

  private generateRecommendations(patient: Patient, visits: Visit[]): string[] {
    const recommendations: string[] = [];
    const lastVisit = visits[0];

    // Age-based recommendations
    if (patient.age < 5) {
      recommendations.push('Schedule regular growth monitoring');
      recommendations.push('Ensure immunization schedule is up to date');
    }

    if (patient.age >= 60) {
      recommendations.push('Schedule regular blood pressure checks');
      recommendations.push('Monitor for chronic disease symptoms');
    }

    // Condition-based recommendations
    if (patient.chronicConditions?.includes('DIABETES')) {
      recommendations.push('Regular blood glucose monitoring needed');
      recommendations.push('Foot care education required');
    }

    if (patient.chronicConditions?.includes('HYPERTENSION')) {
      recommendations.push('Weekly blood pressure monitoring');
    }

    // Visit-based recommendations
    if (lastVisit) {
      if (lastVisit.diagnoses?.includes('MALARIA')) {
        recommendations.push('Follow-up malaria test in 2 weeks');
      }

      if (lastVisit.vitalSigns?.muac && lastVisit.vitalSigns.muac < 12.5) {
        recommendations.push('Nutritional supplementation needed');
      }
    }

    // Time-based recommendations
    if (!lastVisit || new Date(lastVisit.visitDate) < subMonths(new Date(), 6)) {
      recommendations.push('Schedule routine check-up');
    }

    return recommendations.slice(0, 5); // Return top 5 recommendations
  }

  private checkPatientConflict(existing: Patient, newData: any): boolean {
    // Check if critical fields have changed
    const criticalFields = ['firstName', 'lastName', 'dateOfBirth', 'gender'];
    
    for (const field of criticalFields) {
      if (existing[field] !== newData[field] && existing[field] != null) {
        return true;
      }
    }
    
    return false;
  }
}