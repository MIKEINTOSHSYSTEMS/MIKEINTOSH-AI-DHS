import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Query,
  UseInterceptors,
  UploadedFile,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { FormsService } from './forms.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateFormDto } from './dto/create-form.dto';
import { UpdateFormDto } from './dto/update-form.dto';
import { SubmitFormDto } from './dto/submit-form.dto';
import { FormResponseDto } from './dto/form-response.dto';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { User } from '../auth/decorators/user.decorator';

@ApiTags('forms')
@Controller('forms')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FormsController {
  constructor(private readonly formsService: FormsService) {}

  @Post()
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @ApiOperation({ summary: 'Create a new form' })
  @ApiResponse({ status: 201, description: 'Form created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async create(@Body() createFormDto: CreateFormDto, @User() user: any) {
    return this.formsService.create(createFormDto, user.id);
  }

  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all forms' })
  @ApiResponse({ status: 200, description: 'Forms retrieved successfully' })
  async findAll(
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('isActive') isActive?: boolean,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    return this.formsService.findAll({
      category,
      status,
      isActive,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('templates')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get form templates' })
  @ApiResponse({ status: 200, description: 'Templates retrieved successfully' })
  async getTemplates(@Query('category') category?: string) {
    return this.formsService.getTemplates(category);
  }

  @Get(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get form by ID' })
  @ApiResponse({ status: 200, description: 'Form retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Form not found' })
  async findOne(@Param('id') id: string) {
    return this.formsService.findOne(id);
  }

  @Get('code/:code')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get form by code' })
  @ApiResponse({ status: 200, description: 'Form retrieved successfully' })
  async findByCode(@Param('code') code: string) {
    return this.formsService.findByCode(code);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @ApiOperation({ summary: 'Update form' })
  @ApiResponse({ status: 200, description: 'Form updated successfully' })
  @ApiResponse({ status: 404, description: 'Form not found' })
  async update(@Param('id') id: string, @Body() updateFormDto: UpdateFormDto, @User() user: any) {
    return this.formsService.update(id, updateFormDto, user.id);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Delete form' })
  @ApiResponse({ status: 200, description: 'Form deleted successfully' })
  @ApiResponse({ status: 404, description: 'Form not found' })
  async remove(@Param('id') id: string, @User() user: any) {
    return this.formsService.remove(id, user.id);
  }

  @Post(':id/publish')
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @ApiOperation({ summary: 'Publish form' })
  @ApiResponse({ status: 200, description: 'Form published successfully' })
  async publish(@Param('id') id: string, @User() user: any) {
    return this.formsService.publish(id, user.id);
  }

  @Post(':id/unpublish')
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @ApiOperation({ summary: 'Unpublish form' })
  @ApiResponse({ status: 200, description: 'Form unpublished successfully' })
  async unpublish(@Param('id') id: string, @User() user: any) {
    return this.formsService.unpublish(id, user.id);
  }

  @Post(':id/duplicate')
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @ApiOperation({ summary: 'Duplicate form' })
  @ApiResponse({ status: 201, description: 'Form duplicated successfully' })
  async duplicate(@Param('id') id: string, @User() user: any) {
    return this.formsService.duplicate(id, user.id);
  }

  @Post(':id/export')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Export form data' })
  @ApiResponse({ status: 200, description: 'Form data exported successfully' })
  async exportData(
    @Param('id') id: string,
    @Query('format') format = 'csv',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.formsService.exportData(id, format, startDate, endDate);
  }

  @Post(':id/submit')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit form data' })
  @ApiResponse({ status: 201, description: 'Form submitted successfully' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async submit(
    @Param('id') id: string,
    @Body() submitFormDto: SubmitFormDto,
    @User() user: any,
  ) {
    return this.formsService.submit(id, submitFormDto, user.id);
  }

  @Get(':id/submissions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get form submissions' })
  @ApiResponse({ status: 200, description: 'Submissions retrieved successfully' })
  async getSubmissions(
    @Param('id') id: string,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.formsService.getSubmissions(id, {
      page: Number(page),
      limit: Number(limit),
      status,
      startDate,
      endDate,
    });
  }

  @Get('submissions/:submissionId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get form submission by ID' })
  @ApiResponse({ status: 200, description: 'Submission retrieved successfully' })
  async getSubmission(@Param('submissionId') submissionId: string) {
    return this.formsService.getSubmission(submissionId);
  }

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Validate form data' })
  @ApiResponse({ status: 200, description: 'Form data validated' })
  async validate(@Body() formResponseDto: FormResponseDto) {
    return this.formsService.validate(formResponseDto);
  }

  @Post('calculate')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Calculate form values' })
  @ApiResponse({ status: 200, description: 'Calculations completed' })
  async calculate(@Body() formResponseDto: FormResponseDto) {
    return this.formsService.calculate(formResponseDto);
  }

  @Post('upload-template')
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
        category: {
          type: 'string',
        },
      },
    },
  })
  @ApiOperation({ summary: 'Upload form template' })
  @ApiResponse({ status: 201, description: 'Template uploaded successfully' })
  async uploadTemplate(
    @UploadedFile() file: Express.Multer.File,
    @Body('category') category: string,
    @User() user: any,
  ) {
    return this.formsService.uploadTemplate(file, category, user.id);
  }

  @Get(':id/qr-code')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate QR code for form' })
  @ApiResponse({ status: 200, description: 'QR code generated' })
  async generateQRCode(@Param('id') id: string) {
    return this.formsService.generateQRCode(id);
  }

  @Get(':id/statistics')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get form statistics' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved' })
  async getStatistics(@Param('id') id: string) {
    return this.formsService.getStatistics(id);
  }

  @Post('builder/preview')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Preview form in builder' })
  @ApiResponse({ status: 200, description: 'Preview generated' })
  async previewForm(@Body() createFormDto: CreateFormDto) {
    return this.formsService.previewForm(createFormDto);
  }
}