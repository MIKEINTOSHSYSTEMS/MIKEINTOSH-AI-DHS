@echo off
echo ========================================
echo MERQ AI DHS - Development Setup
echo ========================================

REM Check for prerequisites
echo Checking prerequisites...

REM Check Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo Node.js is not installed. Please install Node.js 18+ from https://nodejs.org/
    pause
    exit /b 1
)

REM Check Python
where python >nul 2>nul
if %errorlevel% neq 0 (
    echo Python is not installed. Please install Python 3.9+ from https://python.org/
    pause
    exit /b 1
)

REM Check Docker
where docker >nul 2>nul
if %errorlevel% neq 0 (
    echo Docker is not installed. Please install Docker Desktop from https://docker.com/
    pause
    exit /b 1
)

REM Check Git
where git >nul 2>nul
if %errorlevel% neq 0 (
    echo Git is not installed. Please install Git from https://git-scm.com/
    pause
    exit /b 1
)

echo All prerequisites found!
echo.

REM Create environment file
echo Creating environment file...
if not exist .env copy .env.example .env
echo Please edit .env file with your configuration
echo.

REM Install dependencies
echo Installing dependencies...
call npm run install:all
if %errorlevel% neq 0 (
    echo Failed to install dependencies
    pause
    exit /b 1
)

REM Setup Docker
echo Setting up Docker containers...
echo This may take several minutes...
docker-compose build
if %errorlevel% neq 0 (
    echo Failed to build Docker images
    pause
    exit /b 1
)

REM Start services
echo Starting services...
docker-compose up -d
if %errorlevel% neq 0 (
    echo Failed to start services
    pause
    exit /b 1
)

REM Wait for services to be ready
echo Waiting for services to be ready...
timeout /t 30 /nobreak >nul

REM Run database migrations
echo Running database migrations...
cd backend
call npm run db:migrate
if %errorlevel% neq 0 (
    echo Failed to run database migrations
    pause
    exit /b 1
)

REM Seed database
echo Seeding database...
call npm run db:seed
if %errorlevel% neq 0 (
    echo Failed to seed database
    pause
    exit /b 1
)
cd ..

echo.
echo ========================================
echo Setup Complete!
echo ========================================
echo.
echo Services are now running:
echo.
echo Backend API:      http://localhost:3000
echo Web Dashboard:    http://localhost:3001
echo API Docs:         http://localhost:3000/api/docs
echo FHIR Server:      http://localhost:8080/fhir
echo Grafana:          http://localhost:3002
echo RabbitMQ:         http://localhost:15672
echo.
echo To run mobile app:
echo   1. Install Expo Go on your phone
echo   2. cd mobile
echo   3. npm start
echo   4. Scan QR code with Expo Go
echo.
echo To stop all services:
echo   docker-compose down
echo.
pause