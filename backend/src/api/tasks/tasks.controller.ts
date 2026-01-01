import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Query, Put, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TasksService } from './tasks.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { User } from '../auth/decorators/user.decorator';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { CompleteTaskDto } from './dto/complete-task.dto';
import { ReassignTaskDto } from './dto/reassign-task.dto';

@ApiTags('tasks')
@Controller('tasks')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @ApiOperation({ summary: 'Create a new task' })
  @ApiResponse({ status: 201, description: 'Task created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  async create(@Body() createTaskDto: CreateTaskDto, @User() user: any) {
    return this.tasksService.create(createTaskDto, user.id);
  }

  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all tasks' })
  @ApiResponse({ status: 200, description: 'Tasks retrieved successfully' })
  async findAll(
    @User() user: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('type') type?: string,
    @Query('date') date?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
    @Query('assignedTo') assignedTo?: string,
  ) {
    const filters = {
      status,
      priority,
      type,
      date,
      page: Number(page),
      limit: Number(limit),
      assignedTo,
      userId: user.id,
      isSupervisor: user.isSupervisor,
    };
    return this.tasksService.findAll(filters);
  }

  @Get('my-tasks')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user tasks' })
  @ApiResponse({ status: 200, description: 'Tasks retrieved successfully' })
  async getMyTasks(
    @User() user: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
  ) {
    return this.tasksService.getUserTasks(user.id, { status, priority });
  }

  @Get('urgent')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get urgent tasks' })
  @ApiResponse({ status: 200, description: 'Urgent tasks retrieved' })
  async getUrgentTasks(@User() user: any) {
    return this.tasksService.getUrgentTasks(user.id, user.isSupervisor);
  }

  @Get('overdue')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get overdue tasks' })
  @ApiResponse({ status: 200, description: 'Overdue tasks retrieved' })
  async getOverdueTasks(@User() user: any) {
    return this.tasksService.getOverdueTasks(user.id, user.isSupervisor);
  }

  @Get('today')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get today\'s tasks' })
  @ApiResponse({ status: 200, description: 'Today\'s tasks retrieved' })
  async getTodayTasks(@User() user: any) {
    return this.tasksService.getTodayTasks(user.id);
  }

  @Get('optimized-route')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get optimized route for tasks' })
  @ApiResponse({ status: 200, description: 'Optimized route generated' })
  async getOptimizedRoute(@User() user: any, @Query('taskIds') taskIds: string) {
    const ids = taskIds ? taskIds.split(',') : [];
    return this.tasksService.getOptimizedRoute(user.id, ids);
  }

  @Get(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get task by ID' })
  @ApiResponse({ status: 200, description: 'Task retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async findOne(@Param('id') id: string, @User() user: any) {
    return this.tasksService.findOne(id, user.id, user.isSupervisor);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update task' })
  @ApiResponse({ status: 200, description: 'Task updated successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async update(
    @Param('id') id: string,
    @Body() updateTaskDto: UpdateTaskDto,
    @User() user: any,
  ) {
    return this.tasksService.update(id, updateTaskDto, user.id, user.isSupervisor);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @ApiOperation({ summary: 'Delete task' })
  @ApiResponse({ status: 200, description: 'Task deleted successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async remove(@Param('id') id: string, @User() user: any) {
    return this.tasksService.remove(id, user.id);
  }

  @Post(':id/start')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Start working on a task' })
  @ApiResponse({ status: 200, description: 'Task started successfully' })
  async startTask(@Param('id') id: string, @User() user: any) {
    return this.tasksService.startTask(id, user.id);
  }

  @Post(':id/complete')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Complete a task' })
  @ApiResponse({ status: 200, description: 'Task completed successfully' })
  async completeTask(
    @Param('id') id: string,
    @Body() completeTaskDto: CompleteTaskDto,
    @User() user: any,
  ) {
    return this.tasksService.completeTask(id, completeTaskDto, user.id);
  }

  @Post(':id/reassign')
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @ApiOperation({ summary: 'Reassign task to another HEW' })
  @ApiResponse({ status: 200, description: 'Task reassigned successfully' })
  async reassignTask(
    @Param('id') id: string,
    @Body() reassignTaskDto: ReassignTaskDto,
    @User() user: any,
  ) {
    return this.tasksService.reassignTask(id, reassignTaskDto, user.id);
  }

  @Post(':id/escalate')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Escalate task priority' })
  @ApiResponse({ status: 200, description: 'Task escalated successfully' })
  async escalateTask(@Param('id') id: string, @User() user: any) {
    return this.tasksService.escalateTask(id, user.id);
  }

  @Get(':id/history')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get task history' })
  @ApiResponse({ status: 200, description: 'Task history retrieved' })
  async getTaskHistory(@Param('id') id: string, @User() user: any) {
    return this.tasksService.getTaskHistory(id, user.id, user.isSupervisor);
  }

  @Post('generate-from-data')
  @ApiBearerAuth()
  @Roles('SUPERVISOR', 'ADMIN')
  @ApiOperation({ summary: 'Generate tasks from data analysis' })
  @ApiResponse({ status: 201, description: 'Tasks generated successfully' })
  async generateTasksFromData(@Body() data: any, @User() user: any) {
    return this.tasksService.generateTasksFromData(data, user.id);
  }

  @Get('statistics/overview')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get task statistics overview' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved' })
  async getTaskStatistics(@User() user: any) {
    return this.tasksService.getTaskStatistics(user.id, user.isSupervisor);
  }

  @Post('batch-complete')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Complete multiple tasks' })
  @ApiResponse({ status: 200, description: 'Tasks completed successfully' })
  async batchComplete(@Body() body: { taskIds: string[] }, @User() user: any) {
    return this.tasksService.batchComplete(body.taskIds, user.id);
  }

  @Post('sync')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sync tasks from mobile' })
  @ApiResponse({ status: 200, description: 'Tasks synced successfully' })
  async syncTasks(@Body() syncData: any[], @User() user: any) {
    return this.tasksService.syncTasks(syncData, user.id);
  }
}