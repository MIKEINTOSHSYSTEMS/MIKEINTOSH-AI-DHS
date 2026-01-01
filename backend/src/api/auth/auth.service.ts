import { Injectable, UnauthorizedException, ConflictException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { HEW } from '../../models/hew.entity';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { RedisService } from '../../services/redis.service';
import { SmsService } from '../../services/sms.service';
import { EmailService } from '../../services/email.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(HEW)
    private hewRepository: Repository<HEW>,
    private jwtService: JwtService,
    private redisService: RedisService,
    private smsService: SmsService,
    private emailService: EmailService,
  ) {}

  async register(createUserDto: CreateUserDto): Promise<{ user: any; token: string }> {
    // Check if user already exists
    const existingUser = await this.hewRepository.findOne({
      where: [{ phoneNumber: createUserDto.phoneNumber }, { email: createUserDto.email }],
    });

    if (existingUser) {
      throw new ConflictException('User with this phone number or email already exists');
    }

    // Create new user
    const hew = this.hewRepository.create(createUserDto);
    await this.hewRepository.save(hew);

    // Generate JWT token
    const token = this.generateToken(hew);

    // Remove sensitive data
    const { password, ...userWithoutPassword } = hew;

    return {
      user: userWithoutPassword,
      token,
    };
  }

  async login(loginDto: LoginDto): Promise<{ user: any; token: string; refreshToken: string }> {
    const { phoneNumber, password } = loginDto;

    // Find user
    const hew = await this.hewRepository.findOne({
      where: { phoneNumber },
      select: ['id', 'phoneNumber', 'password', 'status', 'isSupervisor', 'firstName', 'lastName'],
    });

    if (!hew || !(await hew.validatePassword(password))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (hew.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active');
    }

    // Generate tokens
    const token = this.generateToken(hew);
    const refreshToken = this.generateRefreshToken(hew);

    // Store refresh token in Redis
    await this.redisService.set(`refresh_token:${hew.id}`, refreshToken, 7 * 24 * 60 * 60); // 7 days

    // Update last login
    await this.hewRepository.update(hew.id, { lastSyncAt: new Date(), isOnline: true });

    // Remove sensitive data
    const { password: _, ...userWithoutPassword } = hew;

    return {
      user: userWithoutPassword,
      token,
      refreshToken,
    };
  }

  async logout(userId: string): Promise<void> {
    // Remove refresh token
    await this.redisService.del(`refresh_token:${userId}`);
    
    // Update online status
    await this.hewRepository.update(userId, { isOnline: false });
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto): Promise<void> {
    const { oldPassword, newPassword } = changePasswordDto;

    const hew = await this.hewRepository.findOne({
      where: { id: userId },
      select: ['id', 'password'],
    });

    if (!hew || !(await hew.validatePassword(oldPassword))) {
      throw new UnauthorizedException('Old password is incorrect');
    }

    // Update password
    const salt = await bcrypt.genSalt(10);
    hew.password = await bcrypt.hash(newPassword, salt);
    await this.hewRepository.save(hew);

    // Invalidate all existing sessions
    await this.redisService.del(`refresh_token:${userId}`);
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto): Promise<{ message: string }> {
    const { phoneNumber } = forgotPasswordDto;

    const hew = await this.hewRepository.findOne({ where: { phoneNumber } });
    if (!hew) {
      // Don't reveal that user doesn't exist
      return { message: 'If an account exists, an OTP has been sent' };
    }

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpKey = `password_reset:${phoneNumber}`;

    // Store OTP in Redis with 10-minute expiry
    await this.redisService.set(otpKey, otp, 600);

    // Send OTP via SMS
    await this.smsService.sendSms(
      phoneNumber,
      `Your MERQ DHS password reset code is: ${otp}. Valid for 10 minutes.`
    );

    return { message: 'OTP sent successfully' };
  }

  async verifyOtp(verifyOtpDto: VerifyOtpDto): Promise<{ token: string }> {
    const { phoneNumber, otp } = verifyOtpDto;
    const otpKey = `password_reset:${phoneNumber}`;

    const storedOtp = await this.redisService.get(otpKey);
    if (!storedOtp || storedOtp !== otp) {
      throw new BadRequestException('Invalid or expired OTP');
    }

    // Generate temporary token for password reset
    const hew = await this.hewRepository.findOne({ where: { phoneNumber } });
    const resetToken = this.jwtService.sign(
      { sub: hew.id, type: 'password_reset' },
      { expiresIn: '15m' }
    );

    // Store reset token
    await this.redisService.set(`reset_token:${resetToken}`, hew.id, 900);

    // Remove OTP after successful verification
    await this.redisService.del(otpKey);

    return { token: resetToken };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto): Promise<{ message: string }> {
    const { token, newPassword } = resetPasswordDto;

    // Verify reset token
    const userId = await this.redisService.get(`reset_token:${token}`);
    if (!userId) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // Update password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    await this.hewRepository.update(userId, { password: hashedPassword });

    // Clean up
    await this.redisService.del(`reset_token:${token}`);
    await this.redisService.del(`refresh_token:${userId}`);

    // Send confirmation
    const hew = await this.hewRepository.findOne({ where: { id: userId } });
    if (hew.phoneNumber) {
      await this.smsService.sendSms(
        hew.phoneNumber,
        'Your MERQ DHS password has been successfully reset.'
      );
    }

    return { message: 'Password reset successful' };
  }

  async refreshToken(refreshToken: string): Promise<{ token: string }> {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
      });

      const storedToken = await this.redisService.get(`refresh_token:${payload.sub}`);
      if (!storedToken || storedToken !== refreshToken) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const hew = await this.hewRepository.findOne({ where: { id: payload.sub } });
      if (!hew) {
        throw new UnauthorizedException('User not found');
      }

      const newToken = this.generateToken(hew);
      return { token: newToken };
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async getProfile(userId: string): Promise<any> {
    const hew = await this.hewRepository.findOne({
      where: { id: userId },
      relations: ['assignedHouseholds', 'supervisor', 'supervisedHEWs'],
    });

    if (!hew) {
      throw new UnauthorizedException('User not found');
    }

    // Calculate performance metrics
    const stats = await this.calculateHEWStats(userId);

    return {
      ...hew,
      stats,
    };
  }

  async getSyncData(userId: string, lastSync?: Date): Promise<any> {
    const syncDate = lastSync || new Date(0);
    
    // Get updated data since last sync
    const [households, patients, tasks, forms] = await Promise.all([
      this.getUpdatedHouseholds(userId, syncDate),
      this.getUpdatedPatients(userId, syncDate),
      this.getUpdatedTasks(userId, syncDate),
      this.getUpdatedForms(syncDate),
    ]);

    // Get configuration data
    const config = await this.getSyncConfig();

    return {
      timestamp: new Date().toISOString(),
      households,
      patients,
      tasks,
      forms,
      config,
    };
  }

  async processSyncData(userId: string, syncData: any): Promise<any> {
    const results = {
      created: 0,
      updated: 0,
      conflicts: 0,
      errors: 0,
    };

    // Process visits
    if (syncData.visits) {
      for (const visit of syncData.visits) {
        try {
          const result = await this.processVisitSync(visit, userId);
          if (result.status === 'created') results.created++;
          else if (result.status === 'updated') results.updated++;
          else if (result.status === 'conflict') results.conflicts++;
        } catch (error) {
          results.errors++;
        }
      }
    }

    // Process form submissions
    if (syncData.formSubmissions) {
      for (const submission of syncData.formSubmissions) {
        try {
          const result = await this.processFormSubmissionSync(submission, userId);
          if (result.status === 'created') results.created++;
          else if (result.status === 'updated') results.updated++;
          else if (result.status === 'conflict') results.conflicts++;
        } catch (error) {
          results.errors++;
        }
      }
    }

    // Process tasks
    if (syncData.tasks) {
      for (const task of syncData.tasks) {
        try {
          const result = await this.processTaskSync(task, userId);
          if (result.status === 'created') results.created++;
          else if (result.status === 'updated') results.updated++;
        } catch (error) {
          results.errors++;
        }
      }
    }

    return {
      message: 'Sync data processed',
      results,
      timestamp: new Date().toISOString(),
    };
  }

  private generateToken(hew: HEW): string {
    const payload = {
      sub: hew.id,
      phoneNumber: hew.phoneNumber,
      isSupervisor: hew.isSupervisor,
      firstName: hew.firstName,
      lastName: hew.lastName,
    };

    return this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET,
      expiresIn: process.env.JWT_EXPIRY || '24h',
    });
  }

  private generateRefreshToken(hew: HEW): string {
    const payload = {
      sub: hew.id,
      type: 'refresh',
    };

    return this.jwtService.sign(payload, {
      secret: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
      expiresIn: '7d',
    });
  }

  private async calculateHEWStats(userId: string): Promise<any> {
    // Implementation for calculating HEW statistics
    return {
      totalVisits: 0,
      completedTasks: 0,
      pendingTasks: 0,
      performanceScore: 0,
      householdCoverage: 0,
      dataQualityScore: 0,
    };
  }

  private async getUpdatedHouseholds(userId: string, since: Date): Promise<any[]> {
    // Implementation for getting updated households
    return [];
  }

  private async getUpdatedPatients(userId: string, since: Date): Promise<any[]> {
    // Implementation for getting updated patients
    return [];
  }

  private async getUpdatedTasks(userId: string, since: Date): Promise<any[]> {
    // Implementation for getting updated tasks
    return [];
  }

  private async getUpdatedForms(since: Date): Promise<any[]> {
    // Implementation for getting updated forms
    return [];
  }

  private async getSyncConfig(): Promise<any> {
    return {
      appVersion: process.env.APP_VERSION,
      minAppVersion: '1.0.0',
      features: {
        offlineMaps: true,
        voiceInput: true,
        barcodeScanning: true,
      },
      settings: {
        maxOfflineDays: 14,
        syncInterval: 3600,
        dataRetentionDays: 90,
      },
    };
  }

  private async processVisitSync(visitData: any, userId: string): Promise<any> {
    // Implementation for processing visit sync
    return { status: 'created' };
  }

  private async processFormSubmissionSync(submissionData: any, userId: string): Promise<any> {
    // Implementation for processing form submission sync
    return { status: 'created' };
  }

  private async processTaskSync(taskData: any, userId: string): Promise<any> {
    // Implementation for processing task sync
    return { status: 'created' };
  }
}