#!/bin/bash

echo "========================================"
echo "MERQ AI DHS - Development Setup"
echo "========================================"

# Check for prerequisites
echo "Checking prerequisites..."

check_command() {
    if ! command -v $1 &> /dev/null; then
        echo "$1 is not installed. Please install $1 and try again."
        exit 1
    fi
}

check_command node
check_command python3
check_command docker
check_command docker-compose
check_command git

echo "All prerequisites found!"
echo ""

# Create environment file
echo "Creating environment file..."
if [ ! -f .env ]; then
    cp .env.example .env
    echo "Please edit .env file with your configuration"
fi
echo ""

# Install dependencies
echo "Installing dependencies..."
npm run install:all
if [ $? -ne 0 ]; then
    echo "Failed to install dependencies"
    exit 1
fi

# Setup Docker
echo "Setting up Docker containers..."
echo "This may take several minutes..."
docker-compose build
if [ $? -ne 0 ]; then
    echo "Failed to build Docker images"
    exit 1
fi

# Start services
echo "Starting services..."
docker-compose up -d
if [ $? -ne 0 ]; then
    echo "Failed to start services"
    exit 1
fi

# Wait for services to be ready
echo "Waiting for services to be ready..."
sleep 30

# Run database migrations
echo "Running database migrations..."
cd backend
npm run db:migrate
if [ $? -ne 0 ]; then
    echo "Failed to run database migrations"
    exit 1
fi

# Seed database
echo "Seeding database..."
npm run db:seed
if [ $? -ne 0 ]; then
    echo "Failed to seed database"
    exit 1
fi
cd ..

echo ""
echo "========================================"
echo "Setup Complete!"
echo "========================================"
echo ""
echo "Services are now running:"
echo ""
echo "Backend API:      http://localhost:3000"
echo "Web Dashboard:    http://localhost:3001"
echo "API Docs:         http://localhost:3000/api/docs"
echo "FHIR Server:      http://localhost:8080/fhir"
echo "Grafana:          http://localhost:3002"
echo "RabbitMQ:         http://localhost:15672"
echo ""
echo "To run mobile app:"
echo "  1. Install Expo Go on your phone"
echo "  2. cd mobile"
echo "  3. npm start"
echo "  4. Scan QR code with Expo Go"
echo ""
echo "To stop all services:"
echo "  docker-compose down"
echo ""