import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { Task } from '../../models/task.entity';
import { HEW } from '../../models/hew.entity';
import { Household } from '../../models/household.entity';
import { Patient } from '../../models/patient.entity';
import { Visit } from '../../models/visit.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { CompleteTaskDto } from './dto/complete-task.dto';
import { ReassignTaskDto } from './dto/reassign-task.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { format, addDays, startOfDay, endOfDay, isBefore, isToday } from 'date-fns';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private taskRepository: Repository<Task>,
    @InjectRepository(HEW)
    private hewRepository: Repository<HEW>,
    @InjectRepository(Household)
    private householdRepository: Repository<Household>,
    @InjectRepository(Patient)
    private patientRepository: Repository<Patient>,
    @InjectRepository(Visit)
    private visitRepository: Repository<Visit>,
    private eventEmitter: EventEmitter2,
  ) {}

  async create(createTaskDto: CreateTaskDto, userId: string): Promise<Task> {
    // Validate assigned HEW
    const assignedTo = await this.hewRepository.findOne({
      where: { id: createTaskDto.assignedToId },
    });
    if (!assignedTo) {
      throw new BadRequestException('Assigned HEW not found');
    }

    // Validate household if provided
    let household: Household = null;
    if (createTaskDto.householdId) {
      household = await this.householdRepository.findOne({
        where: { id: createTaskDto.householdId },
      });
      if (!household) {
        throw new BadRequestException('Household not found');
      }
    }

    // Validate patient if provided
    let patient: Patient = null;
    if (createTaskDto.patientId) {
      patient = await this.patientRepository.findOne({
        where: { id: createTaskDto.patientId },
      });
      if (!patient) {
        throw new BadRequestException('Patient not found');
      }
    }

    // Validate visit if provided
    let relatedVisit: Visit = null;
    if (createTaskDto.relatedVisitId) {
      relatedVisit = await this.visitRepository.findOne({
        where: { id: createTaskDto.relatedVisitId },
      });
      if (!relatedVisit) {
        throw new BadRequestException('Visit not found');
      }
    }

    // Get assigned by user
    const assignedBy = await this.hewRepository.findOne({
      where: { id: userId },
    });

    const task = this.taskRepository.create({
      ...createTaskDto,
      assignedTo,
      assignedBy,
      household,
      patient,
      relatedVisit,
      createdBy: userId,
      updatedBy: userId,
    });

    const savedTask = await this.taskRepository.save(task);

    // Emit events
    this.eventEmitter.emit('task.created', {
      taskId: savedTask.id,
      assignedToId: savedTask.assignedToId,
      createdById: userId,
      priority: savedTask.priority,
      dueDate: savedTask.dueDate,
    });

    // Send notification to assigned HEW
    if (savedTask.priority === 'CRITICAL' || savedTask.priority === 'HIGH') {
      this.eventEmitter.emit('notification.send', {
        userId: savedTask.assignedToId,
        type: 'TASK_ASSIGNED',
        title: 'New Task Assigned',
        message: `You have been assigned a ${savedTask.priority.toLowerCase()} priority task: ${savedTask.title}`,
        data: { taskId: savedTask.id },
      });
    }

    return savedTask;
  }

  async findAll(filters: {
    status?: string;
    priority?: string;
    type?: string;
    date?: string;
    page: number;
    limit: number;
    assignedTo?: string;
    userId: string;
    isSupervisor: boolean;
  }): Promise<{ data: Task[]; total: number; page: number; limit: number }> {
    const {
      status,
      priority,
      type,
      date,
      page,
      limit,
      assignedTo,
      userId,
      isSupervisor,
    } = filters;

    const skip = (page - 1) * limit;
    const where: any = {};

    // Apply filters
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (type) where.taskType = type;
    if (assignedTo) where.assignedToId = assignedTo;

    // Date filter
    if (date) {
      const filterDate = new Date(date);
      where.dueDate = Between(startOfDay(filterDate), endOfDay(filterDate));
    }

    // Access control: Non-supervisors can only see their own tasks
    if (!isSupervisor && !assignedTo) {
      where.assignedToId = userId;
    }

    const [data, total] = await this.taskRepository.findAndCount({
      where,
      relations: ['assignedTo', 'household', 'patient', 'relatedVisit', 'assignedBy'],
      order: {
        dueDate: 'ASC',
        priority: 'DESC',
        createdAt: 'DESC',
      },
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

  async findOne(id: string, userId: string, isSupervisor: boolean): Promise<Task> {
    const task = await this.taskRepository.findOne({
      where: { id },
      relations: [
        'assignedTo',
        'assignedBy',
        'household',
        'patient',
        'relatedVisit',
        'relatedVisit.hew',
        'relatedVisit.patient',
      ],
    });

    if (!task) {
      throw new NotFoundException(`Task with ID ${id} not found`);
    }

    // Access control
    if (!isSupervisor && task.assignedToId !== userId) {
      throw new ForbiddenException('You do not have permission to view this task');
    }

    return task;
  }

  async update(
    id: string,
    updateTaskDto: UpdateTaskDto,
    userId: string,
    isSupervisor: boolean,
  ): Promise<Task> {
    const task = await this.findOne(id, userId, isSupervisor);

    // Check permissions
    if (!isSupervisor && task.assignedToId !== userId) {
      throw new ForbiddenException('You can only update your own tasks');
    }

    // Validate reassignment if changing assignedTo
    if (updateTaskDto.assignedToId && updateTaskDto.assignedToId !== task.assignedToId) {
      if (!isSupervisor) {
        throw new ForbiddenException('Only supervisors can reassign tasks');
      }
      const newAssignee = await this.hewRepository.findOne({
        where: { id: updateTaskDto.assignedToId },
      });
      if (!newAssignee) {
        throw new BadRequestException('New assignee not found');
      }
    }

    const updatedTask = await this.taskRepository.save({
      ...task,
      ...updateTaskDto,
      updatedBy: userId,
      updatedAt: new Date(),
    });

    // Emit update event
    this.eventEmitter.emit('task.updated', {
      taskId: updatedTask.id,
      updatedById: userId,
      changes: updateTaskDto,
    });

    return updatedTask;
  }

  async remove(id: string, userId: string): Promise<void> {
    const task = await this.taskRepository.findOne({ where: { id } });

    if (!task) {
      throw new NotFoundException(`Task with ID ${id} not found`);
    }

    // Only allow deletion if task is not started or completed
    if (task.status === 'IN_PROGRESS' || task.status === 'COMPLETED') {
      throw new BadRequestException('Cannot delete task that is in progress or completed');
    }

    task.status = 'CANCELLED';
    task.updatedBy = userId;
    await this.taskRepository.save(task);

    this.eventEmitter.emit('task.cancelled', {
      taskId: task.id,
      cancelledById: userId,
    });
  }

  async startTask(id: string, userId: string): Promise<Task> {
    const task = await this.taskRepository.findOne({
      where: { id, assignedToId: userId },
    });

    if (!task) {
      throw new NotFoundException('Task not found or not assigned to you');
    }

    if (task.status !== 'PENDING') {
      throw new BadRequestException('Task cannot be started from current status');
    }

    if (task.isOverdue) {
      throw new BadRequestException('Cannot start an overdue task');
    }

    task.status = 'IN_PROGRESS';
    task.startedAt = new Date();
    task.updatedBy = userId;

    const updatedTask = await this.taskRepository.save(task);

    this.eventEmitter.emit('task.started', {
      taskId: updatedTask.id,
      startedById: userId,
      startTime: updatedTask.startedAt,
    });

    return updatedTask;
  }

  async completeTask(id: string, completeTaskDto: CompleteTaskDto, userId: string): Promise<Task> {
    const task = await this.taskRepository.findOne({
      where: { id, assignedToId: userId },
      relations: ['household', 'patient'],
    });

    if (!task) {
      throw new NotFoundException('Task not found or not assigned to you');
    }

    if (task.status === 'COMPLETED') {
      throw new BadRequestException('Task is already completed');
    }

    // Calculate completion score
    const completionScore = this.calculateCompletionScore(task, completeTaskDto);

    task.status = 'COMPLETED';
    task.completedAt = new Date();
    task.completionScore = completionScore;
    task.outcome = {
      status: 'COMPLETED',
      notes: completeTaskDto.notes,
      data: completeTaskDto.data,
      attachments: completeTaskDto.attachments,
    };
    task.actualDurationMinutes = completeTaskDto.actualDurationMinutes;
    task.updatedBy = userId;

    const updatedTask = await this.taskRepository.save(task);

    // Update HEW statistics
    await this.updateHEWStatistics(userId);

    // Update household last visit if applicable
    if (task.household) {
      task.household.lastVisitDate = new Date();
      await this.householdRepository.save(task.household);
    }

    // Emit completion event
    this.eventEmitter.emit('task.completed', {
      taskId: updatedTask.id,
      completedById: userId,
      completionScore,
      householdId: task.householdId,
      patientId: task.patientId,
    });

    // Check for follow-up tasks
    if (completeTaskDto.followUpRequired) {
      await this.createFollowUpTask(task, completeTaskDto, userId);
    }

    return updatedTask;
  }

  async reassignTask(id: string, reassignTaskDto: ReassignTaskDto, userId: string): Promise<Task> {
    const task = await this.taskRepository.findOne({ where: { id } });
    if (!task) {
      throw new NotFoundException('Task not found');
    }

    const newAssignee = await this.hewRepository.findOne({
      where: { id: reassignTaskDto.newAssigneeId },
    });
    if (!newAssignee) {
      throw new BadRequestException('New assignee not found');
    }

    const oldAssigneeId = task.assignedToId;
    task.assignedTo = newAssignee;
    task.assignedToId = newAssignee.id;
    task.updatedBy = userId;
    task.metadata = {
      ...task.metadata,
      reassignedBy: userId,
      reassignedAt: new Date().toISOString(),
      reassignmentReason: reassignTaskDto.reason,
    };

    const updatedTask = await this.taskRepository.save(task);

    // Emit reassignment events
    this.eventEmitter.emit('task.reassigned', {
      taskId: updatedTask.id,
      oldAssigneeId,
      newAssigneeId: newAssignee.id,
      reassignedById: userId,
      reason: reassignTaskDto.reason,
    });

    // Notify both HEWs
    this.eventEmitter.emit('notification.send', {
      userId: oldAssigneeId,
      type: 'TASK_REASSIGNED_FROM',
      title: 'Task Reassigned',
      message: `Task "${task.title}" has been reassigned to another HEW`,
      data: { taskId: task.id },
    });

    this.eventEmitter.emit('notification.send', {
      userId: newAssignee.id,
      type: 'TASK_REASSIGNED_TO',
      title: 'New Task Assigned',
      message: `You have been assigned a task: ${task.title}`,
      data: { taskId: task.id },
    });

    return updatedTask;
  }

  async escalateTask(id: string, userId: string): Promise<Task> {
    const task = await this.taskRepository.findOne({ where: { id } });
    if (!task) {
      throw new NotFoundException('Task not found');
    }

    // Increase priority
    const priorityOrder = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    const currentIndex = priorityOrder.indexOf(task.priority);
    if (currentIndex < priorityOrder.length - 1) {
      task.priority = priorityOrder[currentIndex + 1] as any;
      task.updatedBy = userId;
      task.metadata = {
        ...task.metadata,
        escalatedBy: userId,
        escalatedAt: new Date().toISOString(),
        previousPriority: priorityOrder[currentIndex],
      };

      const updatedTask = await this.taskRepository.save(task);

      this.eventEmitter.emit('task.escalated', {
        taskId: updatedTask.id,
        escalatedById: userId,
        newPriority: updatedTask.priority,
      });

      return updatedTask;
    }

    return task;
  }

  async getUserTasks(userId: string, filters: { status?: string; priority?: string }): Promise<Task[]> {
    const where: any = { assignedToId: userId };
    if (filters.status) where.status = filters.status;
    if (filters.priority) where.priority = filters.priority;

    return this.taskRepository.find({
      where,
      relations: ['household', 'patient'],
      order: {
        dueDate: 'ASC',
        priority: 'DESC',
      },
      take: 50, // Limit for mobile app
    });
  }

  async getUrgentTasks(userId: string, isSupervisor: boolean): Promise<Task[]> {
    const where: any = {
      priority: In(['HIGH', 'CRITICAL']),
      status: In(['PENDING', 'IN_PROGRESS']),
      dueDate: LessThanOrEqual(addDays(new Date(), 1)), // Due today or tomorrow
    };

    if (!isSupervisor) {
      where.assignedToId = userId;
    }

    return this.taskRepository.find({
      where,
      relations: ['assignedTo', 'household'],
      order: {
        priority: 'DESC',
        dueDate: 'ASC',
      },
      take: 20,
    });
  }

  async getOverdueTasks(userId: string, isSupervisor: boolean): Promise<Task[]> {
    const where: any = {
      status: In(['PENDING', 'IN_PROGRESS']),
      dueDate: LessThanOrEqual(new Date()),
    };

    if (!isSupervisor) {
      where.assignedToId = userId;
    }

    return this.taskRepository.find({
      where,
      relations: ['assignedTo', 'household'],
      order: {
        dueDate: 'ASC',
      },
      take: 20,
    });
  }

  async getTodayTasks(userId: string): Promise<Task[]> {
    const today = new Date();
    const todayStart = startOfDay(today);
    const todayEnd = endOfDay(today);

    return this.taskRepository.find({
      where: {
        assignedToId: userId,
        dueDate: Between(todayStart, todayEnd),
        status: In(['PENDING', 'IN_PROGRESS']),
      },
      relations: ['household', 'patient'],
      order: {
        priority: 'DESC',
        dueDate: 'ASC',
      },
    });
  }

  async getOptimizedRoute(userId: string, taskIds: string[]): Promise<any> {
    const tasks = await this.taskRepository.find({
      where: {
        id: In(taskIds),
        assignedToId: userId,
        status: In(['PENDING', 'IN_PROGRESS']),
      },
      relations: ['household'],
    });

    if (tasks.length === 0) {
      return { route: [], totalDistance: 0, estimatedTime: 0 };
    }

    // Get HEW location
    const hew = await this.hewRepository.findOne({ where: { id: userId } });
    if (!hew || !hew.latitude || !hew.longitude) {
      throw new BadRequestException('HEW location not available');
    }

    // Sort tasks by location (simplified nearest neighbor algorithm)
    const sortedTasks = this.optimizeRoute(hew, tasks);

    // Calculate total distance and time
    const routeInfo = this.calculateRouteInfo(hew, sortedTasks);

    return {
      route: sortedTasks.map(task => ({
        taskId: task.id,
        title: task.title,
        location: task.household?.location || task.location,
        latitude: task.latitude || task.household?.latitude,
        longitude: task.longitude || task.household?.longitude,
        estimatedDuration: task.estimatedDurationMinutes,
      })),
      ...routeInfo,
    };
  }

  async getTaskStatistics(userId: string, isSupervisor: boolean): Promise<any> {
    const where: any = {};
    if (!isSupervisor) {
      where.assignedToId = userId;
    }

    const stats = await this.taskRepository
      .createQueryBuilder('task')
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN status = :completed THEN 1 ELSE 0 END) as completed',
        'SUM(CASE WHEN status = :inProgress THEN 1 ELSE 0 END) as in_progress',
        'SUM(CASE WHEN status = :pending AND due_date < NOW() THEN 1 ELSE 0 END) as overdue',
        'AVG(CASE WHEN status = :completed THEN completion_score END) as avg_completion_score',
        'SUM(CASE WHEN priority = :critical THEN 1 ELSE 0 END) as critical',
        'SUM(CASE WHEN priority = :high THEN 1 ELSE 0 END) as high',
        'SUM(CASE WHEN priority = :medium THEN 1 ELSE 0 END) as medium',
        'SUM(CASE WHEN priority = :low THEN 1 ELSE 0 END) as low',
      ])
      .where(where)
      .setParameters({
        completed: 'COMPLETED',
        inProgress: 'IN_PROGRESS',
        pending: 'PENDING',
        critical: 'CRITICAL',
        high: 'HIGH',
        medium: 'MEDIUM',
        low: 'LOW',
      })
      .getRawOne();

    // Weekly completion trend
    const weeklyTrend = await this.taskRepository
      .createQueryBuilder('task')
      .select([
        "DATE_TRUNC('week', completed_at) as week",
        'COUNT(*) as completed_tasks',
        'AVG(completion_score) as avg_score',
      ])
      .where('status = :completed', { completed: 'COMPLETED' })
      .andWhere('completed_at >= :sixWeeksAgo', {
        sixWeeksAgo: format(addDays(new Date(), -42), 'yyyy-MM-dd'),
      })
      .groupBy("DATE_TRUNC('week', completed_at)")
      .orderBy('week', 'ASC')
      .getRawMany();

    // Task type distribution
    const typeDistribution = await this.taskRepository
      .createQueryBuilder('task')
      .select(['task_type as type', 'COUNT(*) as count'])
      .where(where)
      .groupBy('task_type')
      .getRawMany();

    return {
      overview: {
        total: parseInt(stats.total) || 0,
        completed: parseInt(stats.completed) || 0,
        inProgress: parseInt(stats.in_progress) || 0,
        overdue: parseInt(stats.overdue) || 0,
        completionRate: stats.total > 0 ? (parseInt(stats.completed) / parseInt(stats.total)) * 100 : 0,
        avgCompletionScore: parseFloat(stats.avg_completion_score) || 0,
      },
      priorityDistribution: {
        critical: parseInt(stats.critical) || 0,
        high: parseInt(stats.high) || 0,
        medium: parseInt(stats.medium) || 0,
        low: parseInt(stats.low) || 0,
      },
      weeklyTrend,
      typeDistribution,
    };
  }

  async generateTasksFromData(data: any, userId: string): Promise<Task[]> {
    // This would integrate with ML engine to generate tasks
    // For now, implement basic rule-based generation
    
    const generatedTasks: Task[] = [];
    
    // Example: Generate follow-up tasks for high-risk patients
    if (data.highRiskPatients && Array.isArray(data.highRiskPatients)) {
      for (const patient of data.highRiskPatients) {
        const task = this.taskRepository.create({
          taskType: 'FOLLOW_UP',
          title: `Follow-up visit for high-risk patient: ${patient.name}`,
          description: `Patient has ${patient.riskFactors.join(', ')}`,
          assignedToId: patient.assignedHEWId,
          assignedById: userId,
          patientId: patient.id,
          householdId: patient.householdId,
          dueDate: addDays(new Date(), 3),
          priority: 'HIGH',
          status: 'PENDING',
          metadata: {
            aiGenerated: true,
            confidenceScore: 0.85,
            riskFactors: patient.riskFactors,
          },
          createdBy: userId,
          updatedBy: userId,
        });
        
        generatedTasks.push(await this.taskRepository.save(task));
      }
    }
    
    return generatedTasks;
  }

  async batchComplete(taskIds: string[], userId: string): Promise<any> {
    const results = {
      completed: 0,
      failed: 0,
      errors: [],
    };

    for (const taskId of taskIds) {
      try {
        const task = await this.taskRepository.findOne({
          where: { id: taskId, assignedToId: userId },
        });

        if (task && task.status !== 'COMPLETED') {
          task.status = 'COMPLETED';
          task.completedAt = new Date();
          task.updatedBy = userId;
          await this.taskRepository.save(task);
          results.completed++;
        }
      } catch (error) {
        results.failed++;
        results.errors.push({ taskId, error: error.message });
      }
    }

    return results;
  }

  async syncTasks(syncData: any[], userId: string): Promise<any> {
    const results = {
      created: 0,
      updated: 0,
      conflicts: 0,
      errors: 0,
    };

    for (const taskData of syncData) {
      try {
        if (taskData.id) {
          // Update existing task
          const existing = await this.taskRepository.findOne({
            where: { id: taskData.id, assignedToId: userId },
          });

          if (existing) {
            // Check for conflicts
            const isConflict = this.checkTaskConflict(existing, taskData);
            if (isConflict) {
              results.conflicts++;
              continue;
            }

            Object.assign(existing, taskData);
            existing.updatedBy = userId;
            await this.taskRepository.save(existing);
            results.updated++;
          } else {
            // Create new task
            const task = this.taskRepository.create({
              ...taskData,
              assignedToId: userId,
              syncStatus: 'SYNCED',
              createdBy: userId,
              updatedBy: userId,
            });
            await this.taskRepository.save(task);
            results.created++;
          }
        } else {
          // Create new task without ID
          const task = this.taskRepository.create({
            ...taskData,
            assignedToId: userId,
            syncStatus: 'SYNCED',
            createdBy: userId,
            updatedBy: userId,
          });
          await this.taskRepository.save(task);
          results.created++;
        }
      } catch (error) {
        results.errors++;
        console.error('Sync error:', error);
      }
    }

    return results;
  }

  async getTaskHistory(id: string, userId: string, isSupervisor: boolean): Promise<any[]> {
    const task = await this.findOne(id, userId, isSupervisor);
    
    // In production, this would query an audit log table
    // For now, return mock history
    return [
      {
        timestamp: task.createdAt,
        action: 'CREATED',
        user: task.assignedBy?.fullName || 'System',
        details: `Task created and assigned to ${task.assignedTo?.fullName}`,
      },
      ...(task.startedAt ? [{
        timestamp: task.startedAt,
        action: 'STARTED',
        user: task.assignedTo?.fullName,
        details: 'Task started',
      }] : []),
      ...(task.completedAt ? [{
        timestamp: task.completedAt,
        action: 'COMPLETED',
        user: task.assignedTo?.fullName,
        details: `Task completed with score: ${task.completionScore}`,
      }] : []),
      {
        timestamp: task.updatedAt,
        action: 'UPDATED',
        user: 'System',
        details: 'Last updated',
      },
    ];
  }

  private calculateCompletionScore(task: Task, completionData: CompleteTaskDto): number {
    let score = 0;
    const totalWeight = 100;

    // Timeliness (40%)
    const dueDate = new Date(task.dueDate);
    const completionDate = new Date();
    const daysLate = Math.max(0, Math.floor((completionDate.getTime() - dueDate.getTime()) / (1000 * 3600 * 24)));
    
    if (daysLate === 0) score += 40; // On time
    else if (daysLate === 1) score += 30; // 1 day late
    else if (daysLate === 2) score += 20; // 2 days late
    else if (daysLate <= 7) score += 10; // Up to a week late
    // > 1 week gets 0

    // Data completeness (30%)
    if (completionData.data && Object.keys(completionData.data).length > 0) {
      score += 20;
    }
    if (completionData.notes && completionData.notes.trim().length > 10) {
      score += 10;
    }

    // Task requirements met (30%)
    if (completionData.attachments && completionData.attachments.length > 0) {
      score += 15;
    }
    if (completionData.actualDurationMinutes && completionData.actualDurationMinutes > 0) {
      score += 15;
    }

    return Math.round(score);
  }

  private async updateHEWStatistics(userId: string): Promise<void> {
    const stats = await this.taskRepository
      .createQueryBuilder('task')
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN status = :completed THEN 1 ELSE 0 END) as completed',
        'AVG(CASE WHEN status = :completed THEN completion_score END) as avg_score',
      ])
      .where('assigned_to_id = :userId', { userId })
      .setParameters({ completed: 'COMPLETED' })
      .getRawOne();

    await this.hewRepository.update(userId, {
      totalVisits: parseInt(stats.total) || 0,
      completedTasks: parseInt(stats.completed) || 0,
      performanceScore: parseFloat(stats.avg_score) || 0,
    });
  }

  private async createFollowUpTask(
    originalTask: Task,
    completionData: CompleteTaskDto,
    userId: string,
  ): Promise<Task> {
    const followUpDate = addDays(new Date(), completionData.followUpDays || 7);

    const followUpTask = this.taskRepository.create({
      taskType: 'FOLLOW_UP',
      title: `Follow-up: ${originalTask.title}`,
      description: `Follow-up task from completed task: ${originalTask.id}\n\nNotes: ${completionData.notes}`,
      assignedToId: originalTask.assignedToId,
      assignedById: originalTask.assignedById,
      householdId: originalTask.householdId,
      patientId: originalTask.patientId,
      relatedVisitId: originalTask.relatedVisitId,
      dueDate: followUpDate,
      priority: completionData.followUpPriority || 'MEDIUM',
      status: 'PENDING',
      parentTaskId: originalTask.id,
      metadata: {
        followUpOf: originalTask.id,
        originalCompletion: originalTask.completedAt,
      },
      createdBy: userId,
      updatedBy: userId,
    });

    return this.taskRepository.save(followUpTask);
  }

  private optimizeRoute(hew: HEW, tasks: Task[]): Task[] {
    if (tasks.length <= 1) return tasks;

    // Simple nearest neighbor algorithm
    const sortedTasks: Task[] = [];
    const remainingTasks = [...tasks];
    let currentLocation = { lat: hew.latitude, lng: hew.longitude };

    while (remainingTasks.length > 0) {
      let nearestIndex = 0;
      let nearestDistance = Infinity;

      for (let i = 0; i < remainingTasks.length; i++) {
        const task = remainingTasks[i];
        const taskLocation = {
          lat: task.latitude || task.household?.latitude,
          lng: task.longitude || task.household?.longitude,
        };

        if (taskLocation.lat && taskLocation.lng) {
          const distance = this.calculateDistance(currentLocation, taskLocation);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearestIndex = i;
          }
        }
      }

      const nearestTask = remainingTasks.splice(nearestIndex, 1)[0];
      sortedTasks.push(nearestTask);
      
      // Update current location
      currentLocation = {
        lat: nearestTask.latitude || nearestTask.household?.latitude,
        lng: nearestTask.longitude || nearestTask.household?.longitude,
      };
    }

    return sortedTasks;
  }

  private calculateRouteInfo(hew: HEW, tasks: Task[]): { totalDistance: number; estimatedTime: number } {
    let totalDistance = 0;
    let estimatedTime = 0;
    let currentLocation = { lat: hew.latitude, lng: hew.longitude };

    for (const task of tasks) {
      const taskLocation = {
        lat: task.latitude || task.household?.latitude,
        lng: task.longitude || task.household?.longitude,
      };

      if (taskLocation.lat && taskLocation.lng) {
        const distance = this.calculateDistance(currentLocation, taskLocation);
        totalDistance += distance;
        estimatedTime += (distance / 5) * 60; // Assuming 5 km/h walking speed
        estimatedTime += task.estimatedDurationMinutes || 30;
        
        currentLocation = taskLocation;
      }
    }

    return { totalDistance, estimatedTime };
  }

  private calculateDistance(point1: { lat: number; lng: number }, point2: { lat: number; lng: number }): number {
    // Haversine formula
    const R = 6371; // Earth's radius in km
    const dLat = (point2.lat - point1.lat) * Math.PI / 180;
    const dLng = (point2.lng - point1.lng) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(point1.lat * Math.PI / 180) * Math.cos(point2.lat * Math.PI / 180) * 
      Math.sin(dLng/2) * Math.sin(dLng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  private checkTaskConflict(existing: Task, newData: any): boolean {
    // Check if critical fields have changed
    const criticalFields = ['status', 'priority', 'dueDate', 'assignedToId'];
    
    for (const field of criticalFields) {
      if (existing[field] !== newData[field] && existing[field] != null) {
        return true;
      }
    }
    
    return false;
  }
}