import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import * as compression from 'compression';
import * as morgan from 'morgan';
import { Logger } from './utils/logger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new Logger(),
  });

  const configService = app.get(ConfigService);
  const logger = new Logger();

  // Security middleware
  app.use(helmet());
  app.use(compression());
  
  // CORS configuration
  app.enableCors({
    origin: configService.get('CORS_ORIGIN', '*'),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    credentials: true,
  });

  // Request logging
  app.use(morgan('combined', { stream: logger.stream }));

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global prefix
  app.setGlobalPrefix('api/v1');

  // Swagger documentation
  const config = new DocumentBuilder()
    .setTitle('MERQ DHS API')
    .setDescription('AI-Enhanced Digital Health System API Documentation')
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('auth', 'Authentication endpoints')
    .addTag('patients', 'Patient management')
    .addTag('households', 'Household management')
    .addTag('visits', 'Visit tracking')
    .addTag('tasks', 'Task management')
    .addTag('forms', 'Form management')
    .addTag('analytics', 'Analytics and reporting')
    .addTag('integration', 'System integration')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  // WebSocket support
  const httpAdapter = app.getHttpAdapter();
  const io = require('socket.io')(httpAdapter.getHttpServer(), {
    cors: {
      origin: configService.get('CORS_ORIGIN', '*'),
      methods: ['GET', 'POST'],
    },
  });

  // Socket.IO middleware
  io.use((socket: any, next: any) => {
    const token = socket.handshake.auth.token;
    if (token) {
      // Validate token
      next();
    } else {
      next(new Error('Authentication error'));
    }
  });

  // Socket.IO events
  io.on('connection', (socket: any) => {
    logger.log(`Socket connected: ${socket.id}`);
    
    socket.on('join-room', (room: string) => {
      socket.join(room);
      logger.log(`Socket ${socket.id} joined room ${room}`);
    });
    
    socket.on('disconnect', () => {
      logger.log(`Socket disconnected: ${socket.id}`);
    });
  });

  // Store io instance in app for dependency injection
  app.set('io', io);

  const port = configService.get('PORT', 3000);
  await app.listen(port);
  
  logger.log(`Application is running on: http://localhost:${port}`);
  logger.log(`API Documentation: http://localhost:${port}/api/docs`);
  logger.log(`WebSocket server running on port ${port}`);
}

bootstrap().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});