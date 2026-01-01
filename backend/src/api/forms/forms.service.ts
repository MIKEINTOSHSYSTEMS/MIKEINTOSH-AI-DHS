import {
  Injectable,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import * as QRCode from 'qrcode';
import * as crypto from 'crypto';
import { Form } from '../../models/form.entity';
import { FormSubmission } from '../../models/form-submission.entity';
import { HEW } from '../../models/hew.entity';
import { Household } from '../../models/household.entity';
import { Patient } from '../../models/patient.entity';
import { CreateFormDto } from './dto/create-form.dto';
import { UpdateFormDto } from './dto/update-form.dto';
import { SubmitFormDto } from './dto/submit-form.dto';
import { FormResponseDto } from './dto/form-response.dto';
import { S3Service } from '../../services/s3.service';
import { ValidationService } from '../../services/validation.service';
import { CalculationService } from '../../services/calculation.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class FormsService {
  constructor(
    @InjectRepository(Form)
    private formRepository: Repository<Form>,
    @InjectRepository(FormSubmission)
    private submissionRepository: Repository<FormSubmission>,
    @InjectRepository(HEW)
    private hewRepository: Repository<HEW>,
    @InjectRepository(Household)
    private householdRepository: Repository<Household>,
    @InjectRepository(Patient)
    private patientRepository: Repository<Patient>,
    private s3Service: S3Service,
    private validationService: ValidationService,
    private calculationService: CalculationService,
    private eventEmitter: EventEmitter2,
  ) {}

  async create(createFormDto: CreateFormDto, userId: string): Promise<Form> {
    try {
      // Validate schema
      this.validateFormSchema(createFormDto.schema);

      const form = this.formRepository.create({
        ...createFormDto,
        createdBy: userId,
        updatedBy: userId,
      });

      const savedForm = await this.formRepository.save(form);

      // Generate QR code
      await this.generateFormQRCode(savedForm.id);

      // Emit form created event
      this.eventEmitter.emit('form.created', {
        formId: savedForm.id,
        userId,
        timestamp: new Date(),
      });

      return savedForm;
    } catch (error) {
      throw new BadRequestException(`Failed to create form: ${error.message}`);
    }
  }

  async findAll(filters: {
    category?: string;
    status?: string;
    isActive?: boolean;
    page: number;
    limit: number;
  }): Promise<{ data: Form[]; total: number; page: number; limit: number }> {
    const { category, status, isActive, page, limit } = filters;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (category) where.category = category;
    if (status) where.status = status;
    if (isActive !== undefined) where.isActive = isActive;

    const [data, total] = await this.formRepository.findAndCount({
      where,
      order: { updatedAt: 'DESC' },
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

  async findOne(id: string): Promise<Form> {
    const form = await this.formRepository.findOne({
      where: { id },
      relations: ['submissions'],
    });

    if (!form) {
      throw new NotFoundException(`Form with ID ${id} not found`);
    }

    return form;
  }

  async findByCode(code: string): Promise<Form> {
    const form = await this.formRepository.findOne({
      where: { code },
    });

    if (!form) {
      throw new NotFoundException(`Form with code ${code} not found`);
    }

    return form;
  }

  async update(id: string, updateFormDto: UpdateFormDto, userId: string): Promise<Form> {
    const form = await this.findOne(id);

    // If updating schema, validate it
    if (updateFormDto.schema) {
      this.validateFormSchema(updateFormDto.schema);
    }

    // Create new version if schema changed significantly
    const isMajorUpdate = this.isMajorUpdate(form.schema, updateFormDto.schema);
    if (isMajorUpdate) {
      const newVersion = this.incrementVersion(form.version, 'major');
      updateFormDto.version = newVersion;
    }

    const updatedForm = await this.formRepository.save({
      ...form,
      ...updateFormDto,
      updatedBy: userId,
      updatedAt: new Date(),
    });

    // Regenerate QR code if form name or code changed
    if (updateFormDto.name || updateFormDto.code) {
      await this.generateFormQRCode(updatedForm.id);
    }

    this.eventEmitter.emit('form.updated', {
      formId: updatedForm.id,
      userId,
      timestamp: new Date(),
    });

    return updatedForm;
  }

  async remove(id: string, userId: string): Promise<void> {
    const form = await this.findOne(id);

    // Check if form has submissions
    const submissionCount = await this.submissionRepository.count({
      where: { formId: id },
    });

    if (submissionCount > 0) {
      throw new BadRequestException(
        'Cannot delete form with existing submissions. Archive it instead.',
      );
    }

    form.status = 'ARCHIVED';
    form.isActive = false;
    form.updatedBy = userId;

    await this.formRepository.save(form);

    this.eventEmitter.emit('form.archived', {
      formId: form.id,
      userId,
      timestamp: new Date(),
    });
  }

  async publish(id: string, userId: string): Promise<Form> {
    const form = await this.findOne(id);

    if (form.status === 'PUBLISHED') {
      throw new BadRequestException('Form is already published');
    }

    form.status = 'PUBLISHED';
    form.isActive = true;
    form.updatedBy = userId;

    const publishedForm = await this.formRepository.save(form);

    this.eventEmitter.emit('form.published', {
      formId: publishedForm.id,
      userId,
      timestamp: new Date(),
    });

    return publishedForm;
  }

  async unpublish(id: string, userId: string): Promise<Form> {
    const form = await this.findOne(id);

    form.status = 'DRAFT';
    form.updatedBy = userId;

    const unpublishedForm = await this.formRepository.save(form);

    this.eventEmitter.emit('form.unpublished', {
      formId: unpublishedForm.id,
      userId,
      timestamp: new Date(),
    });

    return unpublishedForm;
  }

  async duplicate(id: string, userId: string): Promise<Form> {
    const originalForm = await this.findOne(id);

    // Create duplicate with new code and version
    const duplicate = this.formRepository.create({
      ...originalForm,
      id: undefined,
      code: undefined,
      name: `${originalForm.name} (Copy)`,
      version: '1.0.0',
      status: 'DRAFT',
      submissionCount: 0,
      completionRate: 0,
      averageCompletionTime: 0,
      createdBy: userId,
      updatedBy: userId,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const savedDuplicate = await this.formRepository.save(duplicate);

    // Generate QR code for duplicate
    await this.generateFormQRCode(savedDuplicate.id);

    this.eventEmitter.emit('form.duplicated', {
      originalFormId: originalForm.id,
      newFormId: savedDuplicate.id,
      userId,
      timestamp: new Date(),
    });

    return savedDuplicate;
  }

  async submit(id: string, submitFormDto: SubmitFormDto, userId: string): Promise<FormSubmission> {
    const form = await this.findOne(id);

    if (!form.isPublished) {
      throw new BadRequestException('Form is not published');
    }

    // Get HEW
    const hew = await this.hewRepository.findOne({ where: { id: userId } });
    if (!hew) {
      throw new NotFoundException('HEW not found');
    }

    // Get related entities if provided
    let household: Household = null;
    let patient: Patient = null;

    if (submitFormDto.householdId) {
      household = await this.householdRepository.findOne({
        where: { id: submitFormDto.householdId },
      });
    }

    if (submitFormDto.patientId) {
      patient = await this.patientRepository.findOne({
        where: { id: submitFormDto.patientId },
      });
    }

    // Validate form data
    const validationResult = form.validateSubmission(submitFormDto.data);
    if (!validationResult.isValid) {
      throw new BadRequestException({
        message: 'Form validation failed',
        errors: validationResult.errors,
      });
    }

    // Calculate values
    const calculatedData = form.calculateValues(submitFormDto.data);

    // Create submission
    const submission = this.submissionRepository.create({
      form,
      formVersion: form.version,
      hew,
      household,
      patient,
      data: submitFormDto.data,
      calculatedData,
      validationResults: validationResult,
      latitude: submitFormDto.latitude,
      longitude: submitFormDto.longitude,
      status: 'SUBMITTED',
      submittedAt: new Date(),
      completionTimeSeconds: submitFormDto.completionTimeSeconds,
      dataQualityScore: this.calculateDataQualityScore(form, submitFormDto.data),
      metadata: submitFormDto.metadata,
      isTest: submitFormDto.isTest || false,
    });

    const savedSubmission = await this.submissionRepository.save(submission);

    // Update form statistics
    await this.updateFormStatistics(form.id);

    // Process submission for triggers
    await this.processSubmissionTriggers(savedSubmission);

    // Emit submission event
    this.eventEmitter.emit('form.submitted', {
      formId: form.id,
      submissionId: savedSubmission.id,
      userId,
      timestamp: new Date(),
    });

    return savedSubmission;
  }

  async getSubmissions(
    formId: string,
    filters: {
      page: number;
      limit: number;
      status?: string;
      startDate?: string;
      endDate?: string;
    },
  ): Promise<{ data: FormSubmission[]; total: number; page: number; limit: number }> {
    const { page, limit, status, startDate, endDate } = filters;
    const skip = (page - 1) * limit;

    const where: any = { formId };

    if (status) where.status = status;

    if (startDate || endDate) {
      const start = startDate ? new Date(startDate) : new Date(0);
      const end = endDate ? new Date(endDate) : new Date();
      where.submittedAt = Between(start, end);
    }

    const [data, total] = await this.submissionRepository.findAndCount({
      where,
      relations: ['hew', 'household', 'patient'],
      order: { submittedAt: 'DESC' },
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

  async getSubmission(submissionId: string): Promise<FormSubmission> {
    const submission = await this.submissionRepository.findOne({
      where: { id: submissionId },
      relations: ['form', 'hew', 'household', 'patient'],
    });

    if (!submission) {
      throw new NotFoundException(`Submission with ID ${submissionId} not found`);
    }

    return submission;
  }

  async validate(formResponseDto: FormResponseDto): Promise<any> {
    // This would typically validate against a form schema
    // For now, we'll do basic validation
    const { formId, data } = formResponseDto;

    const form = await this.findOne(formId);
    return form.validateSubmission(data);
  }

  async calculate(formResponseDto: FormResponseDto): Promise<any> {
    const { formId, data } = formResponseDto;

    const form = await this.findOne(formId);
    return form.calculateValues(data);
  }

  async uploadTemplate(
    file: Express.Multer.File,
    category: string,
    userId: string,
  ): Promise<Form> {
    try {
      // Parse JSON file
      const templateData = JSON.parse(file.buffer.toString());

      // Validate template structure
      if (!templateData.schema || !templateData.name) {
        throw new BadRequestException('Invalid template format');
      }

      // Create form from template
      const createFormDto: CreateFormDto = {
        ...templateData,
        category: category || templateData.category || 'OTHER',
      };

      return this.create(createFormDto, userId);
    } catch (error) {
      throw new BadRequestException(`Failed to upload template: ${error.message}`);
    }
  }

  async generateQRCode(formId: string): Promise<string> {
    const form = await this.findOne(formId);

    // Generate URL for form
    const formUrl = `${process.env.APP_URL}/forms/${form.code}`;
    const qrCodeData = JSON.stringify({
      formId: form.id,
      formCode: form.code,
      version: form.version,
      url: formUrl,
      timestamp: new Date().toISOString(),
    });

    try {
      // Generate QR code image
      const qrCodeBuffer = await QRCode.toBuffer(qrCodeData, {
        width: 300,
        margin: 2,
      });

      // Upload to S3
      const key = `forms/qr-codes/${form.id}.png`;
      const qrCodeUrl = await this.s3Service.uploadFile(qrCodeBuffer, key, 'image/png');

      // Update form with QR code URL
      form.qrCodeUrl = qrCodeUrl;
      await this.formRepository.save(form);

      return qrCodeUrl;
    } catch (error) {
      throw new InternalServerErrorException('Failed to generate QR code');
    }
  }

  async getStatistics(formId: string): Promise<any> {
    const form = await this.findOne(formId);

    // Get submission stats
    const submissionStats = await this.submissionRepository
      .createQueryBuilder('submission')
      .select([
        'COUNT(*) as total',
        'AVG(completion_time_seconds) as avg_completion_time',
        'AVG(data_quality_score) as avg_quality_score',
        'SUM(CASE WHEN status = :validated THEN 1 ELSE 0 END) as validated_count',
        'SUM(CASE WHEN status = :rejected THEN 1 ELSE 0 END) as rejected_count',
      ])
      .where('form_id = :formId', { formId })
      .setParameters({
        validated: 'VALIDATED',
        rejected: 'REJECTED',
      })
      .getRawOne();

    // Get daily submission counts for last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const dailySubmissions = await this.submissionRepository
      .createQueryBuilder('submission')
      .select([
        'DATE(submitted_at) as date',
        'COUNT(*) as count',
      ])
      .where('form_id = :formId', { formId })
      .andWhere('submitted_at >= :thirtyDaysAgo', { thirtyDaysAgo })
      .groupBy('DATE(submitted_at)')
      .orderBy('date', 'ASC')
      .getRawMany();

    // Get HEW submission counts
    const hewSubmissions = await this.submissionRepository
      .createQueryBuilder('submission')
      .leftJoin('submission.hew', 'hew')
      .select([
        'hew.id as hew_id',
        'hew.first_name || \' \' || hew.last_name as hew_name',
        'COUNT(*) as submission_count',
        'AVG(data_quality_score) as avg_quality_score',
      ])
      .where('form_id = :formId', { formId })
      .groupBy('hew.id, hew.first_name, hew.last_name')
      .orderBy('submission_count', 'DESC')
      .limit(10)
      .getRawMany();

    return {
      form: {
        id: form.id,
        name: form.name,
        version: form.version,
        status: form.status,
        submissionCount: form.submissionCount,
      },
      statistics: {
        totalSubmissions: submissionStats.total || 0,
        averageCompletionTime: submissionStats.avg_completion_time || 0,
        averageQualityScore: submissionStats.avg_quality_score || 0,
        validatedCount: submissionStats.validated_count || 0,
        rejectedCount: submissionStats.rejected_count || 0,
      },
      trends: {
        dailySubmissions,
      },
      topHEWs: hewSubmissions,
    };
  }

  async previewForm(createFormDto: CreateFormDto): Promise<any> {
    // Validate schema
    this.validateFormSchema(createFormDto.schema);

    // Generate preview data
    const previewData = this.generatePreviewData(createFormDto.schema);

    return {
      schema: createFormDto.schema,
      previewData,
      validation: this.validateFormSchema(createFormDto.schema, true),
    };
  }

  async getTemplates(category?: string): Promise<Form[]> {
    const where: any = { status: 'PUBLISHED', isActive: true };
    if (category) where.category = category;

    return this.formRepository.find({
      where,
      order: { name: 'ASC' },
      take: 50, // Limit templates
    });
  }

  async exportData(
    formId: string,
    format: string,
    startDate?: string,
    endDate?: string,
  ): Promise<any> {
    const form = await this.findOne(formId);

    const where: any = { formId };
    if (startDate || endDate) {
      const start = startDate ? new Date(startDate) : new Date(0);
      const end = endDate ? new Date(endDate) : new Date();
      where.submittedAt = Between(start, end);
    }

    const submissions = await this.submissionRepository.find({
      where,
      relations: ['hew', 'household', 'patient'],
      order: { submittedAt: 'DESC' },
    });

    // Convert to requested format
    switch (format.toLowerCase()) {
      case 'csv':
        return this.convertToCSV(submissions, form);
      case 'json':
        return this.convertToJSON(submissions);
      case 'excel':
        return this.convertToExcel(submissions, form);
      default:
        throw new BadRequestException(`Unsupported format: ${format}`);
    }
  }

  private validateFormSchema(schema: any, returnErrors = false): boolean | string[] {
    const errors: string[] = [];

    if (!schema || typeof schema !== 'object') {
      errors.push('Schema must be an object');
    }

    if (!schema.pages || !Array.isArray(schema.pages)) {
      errors.push('Schema must contain pages array');
    } else if (schema.pages.length === 0) {
      errors.push('Schema must contain at least one page');
    }

    schema.pages?.forEach((page: any, pageIndex: number) => {
      if (!page.elements || !Array.isArray(page.elements)) {
        errors.push(`Page ${pageIndex + 1} must contain elements array`);
      } else if (page.elements.length === 0) {
        errors.push(`Page ${pageIndex + 1} must contain at least one element`);
      }

      page.elements?.forEach((element: any, elementIndex: number) => {
        if (!element.type) {
          errors.push(`Element ${elementIndex + 1} on page ${pageIndex + 1} must have a type`);
        }
        if (!element.name) {
          errors.push(`Element ${elementIndex + 1} on page ${pageIndex + 1} must have a name`);
        }
        if (!element.title) {
          errors.push(`Element ${elementIndex + 1} on page ${pageIndex + 1} must have a title`);
        }
      });
    });

    if (returnErrors) {
      return errors;
    }

    if (errors.length > 0) {
      throw new BadRequestException(`Invalid form schema: ${errors.join('; ')}`);
    }

    return true;
  }

  private isMajorUpdate(oldSchema: any, newSchema: any): boolean {
    if (!newSchema) return false;

    // Check if structure changed significantly
    const oldFields = this.extractFieldNames(oldSchema);
    const newFields = this.extractFieldNames(newSchema);

    // If more than 30% of fields changed, consider it major
    const changedFields = this.getFieldChanges(oldFields, newFields);
    const changePercentage = (changedFields.length / Math.max(oldFields.length, 1)) * 100;

    return changePercentage > 30;
  }

  private extractFieldNames(schema: any): string[] {
    const fields: string[] = [];
    schema.pages?.forEach((page: any) => {
      page.elements?.forEach((element: any) => {
        if (element.name) {
          fields.push(element.name);
        }
      });
    });
    return fields;
  }

  private getFieldChanges(oldFields: string[], newFields: string[]): string[] {
    const added = newFields.filter(f => !oldFields.includes(f));
    const removed = oldFields.filter(f => !newFields.includes(f));
    return [...added, ...removed];
  }

  private incrementVersion(version: string, type: 'major' | 'minor' | 'patch'): string {
    const [major, minor, patch] = version.split('.').map(Number);

    switch (type) {
      case 'major':
        return `${major + 1}.0.0`;
      case 'minor':
        return `${major}.${minor + 1}.0`;
      case 'patch':
        return `${major}.${minor}.${patch + 1}`;
      default:
        return version;
    }
  }

  private calculateDataQualityScore(form: Form, data: any): number {
    let score = 0;
    const totalWeight = 100;
    let earnedWeight = 0;

    // Completeness (40%)
    const completionRate = this.calculateCompletionRate(form, data);
    earnedWeight += (completionRate / 100) * 40;

    // Data type validation (30%)
    const typeValidationScore = this.calculateTypeValidationScore(form, data);
    earnedWeight += typeValidationScore * 30;

    // Business rule validation (30%)
    const businessRuleScore = this.calculateBusinessRuleScore(form, data);
    earnedWeight += businessRuleScore * 30;

    return Math.round((earnedWeight / totalWeight) * 100);
  }

  private calculateCompletionRate(form: Form, data: any): number {
    const totalRequired = form.requiredFieldCount;
    const completedRequired = this.countCompletedRequiredFields(form, data);
    return totalRequired > 0 ? (completedRequired / totalRequired) * 100 : 100;
  }

  private countCompletedRequiredFields(form: Form, data: any): number {
    let count = 0;
    form.schema.pages.forEach(page => {
      page.elements?.forEach(element => {
        if (element.isRequired) {
          const value = data[element.name];
          if (value !== undefined && value !== null && value !== '') {
            count++;
          }
        }
      });
    });
    return count;
  }

  private calculateTypeValidationScore(form: Form, data: any): number {
    let validCount = 0;
    let totalChecked = 0;

    form.schema.pages.forEach(page => {
      page.elements?.forEach(element => {
        const value = data[element.name];
        if (value !== undefined && value !== null) {
          totalChecked++;
          if (this.isValidType(element.type, value)) {
            validCount++;
          }
        }
      });
    });

    return totalChecked > 0 ? validCount / totalChecked : 1;
  }

  private isValidType(type: string, value: any): boolean {
    switch (type) {
      case 'number':
        return !isNaN(Number(value));
      case 'date':
        return !isNaN(new Date(value).getTime());
      case 'email':
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(value);
      default:
        return true;
    }
  }

  private calculateBusinessRuleScore(form: Form, data: any): number {
    // This would implement business rule validation
    // For now, return a perfect score
    return 1;
  }

  private async updateFormStatistics(formId: string): Promise<void> {
    const form = await this.findOne(formId);

    // Calculate statistics
    const stats = await this.submissionRepository
      .createQueryBuilder('submission')
      .select([
        'COUNT(*) as total',
        'AVG(completion_time_seconds) as avg_time',
        'AVG(data_quality_score) as avg_quality',
      ])
      .where('form_id = :formId', { formId })
      .andWhere('status IN (:...statuses)', { statuses: ['VALIDATED', 'PROCESSED'] })
      .getRawOne();

    form.submissionCount = parseInt(stats.total) || 0;
    form.averageCompletionTime = parseFloat(stats.avg_time) || 0;
    form.completionRate = parseFloat(stats.avg_quality) || 0;

    await this.formRepository.save(form);
  }

  private async processSubmissionTriggers(submission: FormSubmission): Promise<void> {
    const triggers = submission.generateTaskTriggers();

    for (const trigger of triggers) {
      this.eventEmitter.emit(`form.trigger.${trigger.type}`, {
        submissionId: submission.id,
        data: trigger.data,
        timestamp: new Date(),
      });
    }

    // Validate and move to validated status if no errors
    if (!submission.hasErrors) {
      submission.status = 'VALIDATED';
      await this.submissionRepository.save(submission);

      // Process for analytics and reporting
      this.eventEmitter.emit('form.submission.validated', {
        submissionId: submission.id,
        timestamp: new Date(),
      });
    }
  }

  private generatePreviewData(schema: any): any {
    const previewData: any = {};

    schema.pages?.forEach((page: any) => {
      page.elements?.forEach((element: any) => {
        switch (element.type) {
          case 'text':
            previewData[element.name] = `Sample ${element.title}`;
            break;
          case 'number':
            previewData[element.name] = 42;
            break;
          case 'date':
            previewData[element.name] = new Date().toISOString().split('T')[0];
            break;
          case 'boolean':
            previewData[element.name] = true;
            break;
          case 'dropdown':
          case 'radiogroup':
            if (element.choices && element.choices.length > 0) {
              previewData[element.name] = element.choices[0].value;
            }
            break;
          case 'checkbox':
            if (element.choices && element.choices.length > 0) {
              previewData[element.name] = [element.choices[0].value];
            }
            break;
          default:
            previewData[element.name] = `Sample value for ${element.title}`;
        }
      });
    });

    return previewData;
  }

  private convertToCSV(submissions: FormSubmission[], form: Form): string {
    const headers: string[] = [];
    const rows: string[] = [];

    // Extract all possible field names
    const fieldSet = new Set<string>();
    submissions.forEach(submission => {
      Object.keys(submission.data).forEach(key => fieldSet.add(key));
    });

    const fields = Array.from(fieldSet);

    // Add metadata headers
    const metaHeaders = [
      'submission_id',
      'hew_name',
      'household_code',
      'patient_name',
      'submitted_at',
      'status',
      'data_quality_score',
    ];

    headers.push(...metaHeaders, ...fields);

    // Build rows
    submissions.forEach(submission => {
      const row: string[] = [];

      // Add metadata
      row.push(submission.id);
      row.push(submission.hew?.fullName || '');
      row.push(submission.household?.householdCode || '');
      row.push(submission.patient?.fullName || '');
      row.push(submission.submittedAt.toISOString());
      row.push(submission.status);
      row.push(submission.dataQualityScore.toString());

      // Add data fields
      fields.forEach(field => {
        const value = submission.data[field];
        // Escape commas and quotes for CSV
        const escapedValue = value !== undefined && value !== null 
          ? `"${String(value).replace(/"/g, '""')}"`
          : '';
        row.push(escapedValue);
      });

      rows.push(row.join(','));
    });

    return [headers.join(','), ...rows].join('\n');
  }

  private convertToJSON(submissions: FormSubmission[]): any {
    return submissions.map(submission => ({
      id: submission.id,
      formId: submission.formId,
      hew: submission.hew ? {
        id: submission.hew.id,
        name: submission.hew.fullName,
      } : null,
      household: submission.household ? {
        id: submission.household.id,
        code: submission.household.householdCode,
      } : null,
      patient: submission.patient ? {
        id: submission.patient.id,
        name: submission.patient.fullName,
      } : null,
      submittedAt: submission.submittedAt,
      status: submission.status,
      dataQualityScore: submission.dataQualityScore,
      data: submission.data,
      calculatedData: submission.calculatedData,
    }));
  }

  private convertToExcel(submissions: FormSubmission[], form: Form): any {
    // This would use a library like exceljs
    // For now, return CSV as fallback
    return this.convertToCSV(submissions, form);
  }
}