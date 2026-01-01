import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Query, Put } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PatientsService } from './patients.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { User } from '../auth/decorators/user.decorator';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { SearchPatientDto } from './dto/search-patient.dto';
import { MergePatientDto } from './dto/merge-patient.dto';

@ApiTags('patients')
@Controller('patients')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new patient' })
  @ApiResponse({ status: 201, description: 'Patient created successfully' })
  async create(@Body() createPatientDto: CreatePatientDto, @User() user: any) {
    return this.patientsService.create(createPatientDto, user.id);
  }

  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all patients' })
  @ApiResponse({ status: 200, description: 'Patients retrieved successfully' })
  async findAll(
    @Query('householdId') householdId?: string,
    @Query('gender') gender?: string,
    @Query('status') status?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
    @Query('search') search?: string,
  ) {
    const filters = {
      householdId,
      gender,
      status,
      search,
      page: Number(page),
      limit: Number(limit),
    };
    return this.patientsService.findAll(filters);
  }

  @Get('search')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Search patients' })
  @ApiResponse({ status: 200, description: 'Search results' })
  async search(@Query() searchDto: SearchPatientDto) {
    return this.patientsService.search(searchDto);
  }

  @Get('household/:householdId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get patients by household' })
  @ApiResponse({ status: 200, description: 'Patients retrieved' })
  async findByHousehold(
    @Param('householdId') householdId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 100,
  ) {
    return this.patientsService.findByHousehold(householdId, {
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('high-risk')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get high-risk patients' })
  @ApiResponse({ status: 200, description: 'High-risk patients retrieved' })
  async getHighRiskPatients(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.patientsService.getHighRiskPatients({
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('duplicates')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Find potential duplicate patients' })
  @ApiResponse({ status: 200, description: 'Potential duplicates found' })
  async findDuplicates(@Query('threshold') threshold = 0.8) {
    return this.patientsService.findDuplicates(threshold);
  }

  @Get(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get patient by ID' })
  @ApiResponse({ status: 200, description: 'Patient retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Patient not found' })
  async findOne(@Param('id') id: string) {
    return this.patientsService.findOne(id);
  }

  @Get(':id/visits')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get patient visit history' })
  @ApiResponse({ status: 200, description: 'Visit history retrieved' })
  async getVisitHistory(
    @Param('id') id: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.patientsService.getVisitHistory(id, {
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get(':id/timeline')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get patient timeline' })
  @ApiResponse({ status: 200, description: 'Timeline retrieved' })
  async getTimeline(@Param('id') id: string) {
    return this.patientsService.getTimeline(id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update patient' })
  @ApiResponse({ status: 200, description: 'Patient updated successfully' })
  @ApiResponse({ status: 404, description: 'Patient not found' })
  async update(
    @Param('id') id: string,
    @Body() updatePatientDto: UpdatePatientDto,
    @User() user: any,
  ) {
    return this.patientsService.update(id, updatePatientDto, user.id);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Delete patient' })
  @ApiResponse({ status: 200, description: 'Patient deleted successfully' })
  @ApiResponse({ status: 404, description: 'Patient not found' })
  async remove(@Param('id') id: string, @User() user: any) {
    return this.patientsService.remove(id, user.id);
  }

  @Post(':id/deactivate')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Deactivate patient' })
  @ApiResponse({ status: 200, description: 'Patient deactivated' })
  async deactivate(@Param('id') id: string, @User() user: any) {
    return this.patientsService.deactivate(id, user.id);
  }

  @Post(':id/reactivate')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reactivate patient' })
  @ApiResponse({ status: 200, description: 'Patient reactivated' })
  async reactivate(@Param('id') id: string, @User() user: any) {
    return this.patientsService.reactivate(id, user.id);
  }

  @Post('merge')
  @ApiBearerAuth()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Merge duplicate patients' })
  @ApiResponse({ status: 200, description: 'Patients merged successfully' })
  async merge(@Body() mergePatientDto: MergePatientDto, @User() user: any) {
    return this.patientsService.merge(mergePatientDto, user.id);
  }

  @Get(':id/clinical-summary')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get patient clinical summary' })
  @ApiResponse({ status: 200, description: 'Clinical summary retrieved' })
  async getClinicalSummary(@Param('id') id: string) {
    return this.patientsService.getClinicalSummary(id);
  }

  @Post('import')
  @ApiBearerAuth()
  @Roles('ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'Import patients from CSV/Excel' })
  @ApiResponse({ status: 201, description: 'Patients imported successfully' })
  async import(@Body() importData: any[], @User() user: any) {
    return this.patientsService.import(importData, user.id);
  }

  @Get('export/csv')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Export patients to CSV' })
  @ApiResponse({ status: 200, description: 'CSV exported' })
  async exportToCSV(@Query('householdId') householdId?: string) {
    return this.patientsService.exportToCSV(householdId);
  }

  @Post('sync')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sync patients from mobile' })
  @ApiResponse({ status: 200, description: 'Patients synced successfully' })
  async sync(@Body() syncData: any[], @User() user: any) {
    return this.patientsService.sync(syncData, user.id);
  }
}