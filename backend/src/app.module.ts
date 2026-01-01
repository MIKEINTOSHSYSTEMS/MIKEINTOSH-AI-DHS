import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bull';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { RedisModule } from '@nestjs-modules/ioredis';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './api/auth/auth.module';
import { PatientsModule } from './api/patients/patients.module';
import { HouseholdsModule } from './api/households/households.module';
import { VisitsModule } from './api/visits/visits.module';
import { TasksModule } from './api/tasks/tasks.module';
import { FormsModule } from './api/forms/forms.module';
import { AnalyticsModule } from './api/analytics/analytics.module';
import { IntegrationModule } from './api/integration/integration.module';
import { UsersModule } from './api/users/users.module';
import { SpatialModule } from './api/spatial/spatial.module';
import { FeedbackModule } from './api/feedback/feedback.module';

import configuration from './config/configuration';
import { DatabaseConfig } from './config/database.config';
import { RedisConfig } from './config/redis.config';
import { BullConfig } from './config/bull.config';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),

    // Database
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useClass: DatabaseConfig,
    }),

    // Redis
    RedisModule.forRootAsync({
      imports: [ConfigModule],
      useClass: RedisConfig,
    }),

    // Rate limiting
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ttl: config.get('THROTTLE_TTL', 60),
        limit: config.get('THROTTLE_LIMIT', 100),
      }),
    }),

    // Task scheduling
    ScheduleModule.forRoot(),

    // Queue processing
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useClass: BullConfig,
    }),

    // Event emitter
    EventEmitterModule.forRoot(),

    // Feature modules
    AuthModule,
    UsersModule,
    PatientsModule,
    HouseholdsModule,
    VisitsModule,
    TasksModule,
    FormsModule,
    AnalyticsModule,
    IntegrationModule,
    SpatialModule,
    FeedbackModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}