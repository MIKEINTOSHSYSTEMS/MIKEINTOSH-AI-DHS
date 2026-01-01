import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { FormSubmission } from './form-submission.entity';
import { IsEnum, IsJSON, IsOptional, IsString, IsNumber, Min, Max, IsBoolean } from 'class-validator';

@Entity('forms')
@Index(['category', 'status'])
@Index(['version', 'isActive'])
@Index(['code'], { unique: true })
export class Form {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  code: string;

  @Column()
  @IsString()
  name: string;

  @Column({ type: 'text', nullable: true })
  @IsString()
  @IsOptional()
  description?: string;

  @Column({ type: 'enum', enum: ['HEALTH', 'NUTRITION', 'IMMUNIZATION', 'ANC', 'PNC', 'SURVEILLANCE', 'ADMINISTRATIVE', 'OTHER'] })
  @IsEnum(['HEALTH', 'NUTRITION', 'IMMUNIZATION', 'ANC', 'PNC', 'SURVEILLANCE', 'ADMINISTRATIVE', 'OTHER'])
  category: string;

  @Column({ type: 'jsonb' })
  @IsJSON()
  schema: {
    version: string;
    title: string;
    pages: Array<{
      id: string;
      title: string;
      description?: string;
      elements: Array<{
        type: string;
        name: string;
        title: string;
        isRequired?: boolean;
        defaultValue?: any;
        choices?: Array<{ value: string; text: string }>;
        validators?: Array<{
          type: string;
          text?: string;
          expression?: string;
          minValue?: number;
          maxValue?: number;
          regex?: string;
        }>;
        visibleIf?: string;
        enableIf?: string;
        calculateValue?: string;
        inputType?: string;
        placeholder?: string;
        description?: string;
        startWithNewLine?: boolean;
        showOtherItem?: boolean;
        otherText?: string;
        otherErrorText?: string;
        storeOthersAsComment?: boolean;
        // For GPS field
        accuracy?: number;
        // For photo field
        maxSize?: number;
        imageWidth?: number;
        imageHeight?: number;
        // For signature field
        backgroundColor?: string;
        penColor?: string;
        // For calculated field
        expression?: string;
        displayStyle?: string;
        precision?: number;
      }>;
    }>;
    completedHtml?: string;
    completedBeforeHtml?: string;
    loadingHtml?: string;
    triggers?: Array<{
      type: string;
      expression: string;
      actions: Array<{
        type: string;
        target: string;
        value: string;
      }>;
    }>;
    calculatedValues?: Array<{
      name: string;
      expression: string;
      includeIntoResult: boolean;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  logic?: {
    skipLogic?: Array<{
      condition: string;
      action: 'skip' | 'show';
      target: string;
    }>;
    validationRules?: Array<{
      field: string;
      rule: string;
      message: string;
    }>;
    calculations?: Array<{
      name: string;
      formula: string;
      target: string;
    }>;
  };

  @Column({ type: 'varchar', default: '1.0.0' })
  version: string;

  @Column({ type: 'boolean', default: true })
  @IsBoolean()
  isActive: boolean;

  @Column({ type: 'enum', enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED', 'DEPRECATED'], default: 'DRAFT' })
  @IsEnum(['DRAFT', 'PUBLISHED', 'ARCHIVED', 'DEPRECATED'])
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  settings?: {
    allowAnonymous?: boolean;
    requireAuthentication?: boolean;
    allowMultipleSubmissions?: boolean;
    submissionLimit?: number;
    timeLimit?: number;
    showProgressBar?: boolean;
    showPageNumbers?: boolean;
    showQuestionNumbers?: boolean;
    goNextPageAutomatic?: boolean;
    checkErrorsMode?: string;
    clearInvisibleValues?: string;
    mode?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  translations?: Record<string, Record<string, string>>;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  accessControl?: {
    roles?: string[];
    hewLevels?: string[];
    regions?: string[];
    healthPosts?: string[];
  };

  @Column({ type: 'varchar', nullable: true })
  qrCodeUrl?: string;

  @Column({ type: 'varchar', nullable: true })
  downloadUrl?: string;

  @Column({ type: 'int', default: 0 })
  @IsNumber()
  @Min(0)
  submissionCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  @IsNumber()
  @Min(0)
  @Max(100)
  completionRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  @IsNumber()
  @Min(0)
  @Max(100)
  averageCompletionTime: number;

  @Column({ type: 'jsonb', nullable: true })
  @IsJSON()
  @IsOptional()
  metadata?: {
    createdBy?: string;
    reviewedBy?: string;
    approvedBy?: string;
    reviewDate?: string;
    effectiveDate?: string;
    expirationDate?: string;
    tags?: string[];
    relatedForms?: string[];
  };

  @OneToMany(() => FormSubmission, (submission) => submission.form)
  submissions: FormSubmission[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  createdBy?: string;

  @Column({ nullable: true })
  updatedBy?: string;

  @BeforeInsert()
  generateCode() {
    if (!this.code) {
      const timestamp = Date.now().toString().slice(-6);
      const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      const categoryPrefix = this.category.substring(0, 3).toUpperCase();
      this.code = `FORM-${categoryPrefix}-${timestamp}${random}`;
    }
  }

  @BeforeInsert()
  @BeforeUpdate()
  validateSchema() {
    // Basic schema validation
    if (!this.schema || !this.schema.pages || !Array.isArray(this.schema.pages)) {
      throw new Error('Invalid form schema: pages array is required');
    }

    // Validate each page
    this.schema.pages.forEach((page, pageIndex) => {
      if (!page.elements || !Array.isArray(page.elements)) {
        throw new Error(`Invalid form schema: page ${pageIndex + 1} missing elements array`);
      }

      // Validate each element
      page.elements.forEach((element, elementIndex) => {
        if (!element.type || !element.name || !element.title) {
          throw new Error(`Invalid form element at page ${pageIndex + 1}, element ${elementIndex + 1}: type, name, and title are required`);
        }

        // Validate field type
        const validTypes = [
          'text', 'comment', 'email', 'password', 'number', 'range',
          'checkbox', 'radiogroup', 'dropdown', 'boolean', 'rating',
          'imagepicker', 'image', 'html', 'expression', 'file',
          'signaturepad', 'date', 'time', 'datetime', 'photo',
          'gps', 'barcode', 'voice'
        ];

        if (!validTypes.includes(element.type)) {
          throw new Error(`Invalid field type "${element.type}" at page ${pageIndex + 1}, element ${elementIndex + 1}`);
        }

        // Validate choices if present
        if (element.choices && !Array.isArray(element.choices)) {
          throw new Error(`Invalid choices for element ${element.name}: must be an array`);
        }
      });
    });
  }

  get isPublished(): boolean {
    return this.status === 'PUBLISHED' && this.isActive;
  }

  get isDraft(): boolean {
    return this.status === 'DRAFT';
  }

  get fieldCount(): number {
    if (!this.schema?.pages) return 0;
    return this.schema.pages.reduce((count, page) => count + (page.elements?.length || 0), 0);
  }

  get pageCount(): number {
    return this.schema?.pages?.length || 0;
  }

  get requiredFieldCount(): number {
    if (!this.schema?.pages) return 0;
    let count = 0;
    this.schema.pages.forEach(page => {
      page.elements?.forEach(element => {
        if (element.isRequired) count++;
      });
    });
    return count;
  }

  get hasCalculations(): boolean {
    return !!(this.schema?.calculatedValues && this.schema.calculatedValues.length > 0);
  }

  get hasLogic(): boolean {
    return !!(this.logic?.skipLogic && this.logic.skipLogic.length > 0) ||
           !!(this.logic?.validationRules && this.logic.validationRules.length > 0) ||
           !!(this.logic?.calculations && this.logic.calculations.length > 0);
  }

  get supportedLanguages(): string[] {
    return this.translations ? Object.keys(this.translations) : ['en'];
  }

  validateSubmission(data: Record<string, any>): { isValid: boolean; errors: Array<{ field: string; message: string }> } {
    const errors: Array<{ field: string; message: string }> = [];

    // Validate required fields
    this.schema.pages.forEach(page => {
      page.elements?.forEach(element => {
        if (element.isRequired && (data[element.name] === undefined || data[element.name] === null || data[element.name] === '')) {
          errors.push({
            field: element.name,
            message: `${element.title} is required`
          });
        }

        // Type-specific validation
        if (data[element.name] !== undefined && data[element.name] !== null) {
          switch (element.type) {
            case 'email':
              const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
              if (!emailRegex.test(data[element.name])) {
                errors.push({
                  field: element.name,
                  message: `${element.title} must be a valid email address`
                });
              }
              break;

            case 'number':
              if (isNaN(Number(data[element.name]))) {
                errors.push({
                  field: element.name,
                  message: `${element.title} must be a number`
                });
              }
              if (element.validators) {
                element.validators.forEach(validator => {
                  if (validator.type === 'numeric' && validator.minValue !== undefined) {
                    if (Number(data[element.name]) < validator.minValue) {
                      errors.push({
                        field: element.name,
                        message: validator.text || `${element.title} must be at least ${validator.minValue}`
                      });
                    }
                  }
                  if (validator.type === 'numeric' && validator.maxValue !== undefined) {
                    if (Number(data[element.name]) > validator.maxValue) {
                      errors.push({
                        field: element.name,
                        message: validator.text || `${element.title} must be at most ${validator.maxValue}`
                      });
                    }
                  }
                });
              }
              break;

            case 'date':
              const date = new Date(data[element.name]);
              if (isNaN(date.getTime())) {
                errors.push({
                  field: element.name,
                  message: `${element.title} must be a valid date`
                });
              }
              break;
          }
        }
      });
    });

    // Apply custom validation rules
    if (this.logic?.validationRules) {
      this.logic.validationRules.forEach(rule => {
        // This would need a proper expression evaluator
        // For now, we'll just skip complex validation
      });
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  calculateValues(data: Record<string, any>): Record<string, any> {
    const result = { ...data };

    if (this.schema.calculatedValues) {
      this.schema.calculatedValues.forEach(calc => {
        try {
          // Simple expression evaluation
          // In production, use a proper expression evaluator like math.js
          const value = this.evaluateExpression(calc.expression, data);
          if (calc.includeIntoResult) {
            result[calc.name] = value;
          }
        } catch (error) {
          console.error(`Error calculating value for ${calc.name}:`, error);
        }
      });
    }

    // Apply element calculations
    this.schema.pages.forEach(page => {
      page.elements?.forEach(element => {
        if (element.calculateValue) {
          try {
            const value = this.evaluateExpression(element.calculateValue, data);
            result[element.name] = value;
          } catch (error) {
            console.error(`Error calculating value for ${element.name}:`, error);
          }
        }
      });
    });

    return result;
  }

  private evaluateExpression(expression: string, data: Record<string, any>): any {
    // Simple expression evaluator
    // In production, use math.js or a similar library
    const context = { ...data, Math };
    
    // Replace field names with their values
    let expr = expression;
    Object.keys(data).forEach(key => {
      const regex = new RegExp(`\\b${key}\\b`, 'g');
      expr = expr.replace(regex, `context['${key}']`);
    });

    // Evaluate the expression
    try {
      // eslint-disable-next-line no-eval
      return eval(`(${expr})`);
    } catch (error) {
      throw new Error(`Failed to evaluate expression: ${expression}. Error: ${error.message}`);
    }
  }
}