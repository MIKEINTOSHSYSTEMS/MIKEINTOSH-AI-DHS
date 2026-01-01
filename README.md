# AI-Enhanced Digital Health System (DHS)

## Overview

A comprehensive digital health platform for Health Extension Workers (HEWs) in Ethiopia, featuring AI-powered task management, offline-first mobile app, spatial intelligence, and comprehensive interoperability with national health systems.

## Architecture

- **Mobile App**: React Native with offline-first capabilities
- **Backend**: Node.js with NestJS, PostgreSQL with PostGIS
- **Web Dashboard**: React with TypeScript
- **ML Engine**: Python with FastAPI, TensorFlow
- **FHIR Server**: HAPI FHIR for healthcare interoperability
- **Infrastructure**: Docker, Kubernetes, Terraform

## Prerequisites

- Docker and Docker Compose
- Node.js 18+
- Python 3.9+
- PostgreSQL 14+ with PostGIS
- Redis 6+
- Android Studio (for mobile development)

## Quick Start

### 1. Clone and Setup

```bash
git clone <repository-url>
cd MERQAIDHS
cp .env.example .env
# Edit .env with your configuration
