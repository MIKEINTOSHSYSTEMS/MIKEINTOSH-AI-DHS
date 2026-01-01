# Detect project root
$projectName = "MERQAIDHS"
$currentDirName = Split-Path -Leaf (Get-Location)

if ($currentDirName -ne $projectName) {
    if (-not (Test-Path $projectName)) {
        New-Item $projectName -ItemType Directory | Out-Null
    }
    Set-Location $projectName
}

# Directories to create
$dirs=@(
"backend/src/config","backend/src/models","backend/src/api/auth/guards","backend/src/api/auth/dto","backend/src/api/forms/dto","backend/src/api/tasks/dto","backend/src/api/patients","backend/src/api/households","backend/src/api/visits","backend/src/api/analytics","backend/src/services","backend/src/utils","backend/src/database/migrations",
"mobile/src/navigation","mobile/src/screens","mobile/src/components/forms","mobile/src/components/tasks","mobile/src/components/dashboard","mobile/src/store/slices","mobile/src/store/sagas","mobile/src/services","mobile/src/database","mobile/src/utils",
"web-dashboard/src/store/slices","web-dashboard/src/pages","web-dashboard/src/components/forms","web-dashboard/src/components/dashboard","web-dashboard/src/components/common","web-dashboard/src/services","web-dashboard/src/utils",
"ml-engine/src/models","ml-engine/src/services","ml-engine/src/utils","ml-engine/src/workers",
"infrastructure/terraform","infrastructure/kubernetes","infrastructure/monitoring/grafana/dashboards","infrastructure/monitoring/grafana/datasources",
"documentation/api-docs","documentation/user-manuals"
)

# Files to create
$files=@(
".env.example",".gitignore","docker-compose.yml","docker-compose.prod.yml","package.json","README.md","setup.bat","setup.sh",
"backend/package.json","backend/tsconfig.json","backend/Dockerfile","backend/.env",
"backend/src/server.ts","backend/src/app.module.ts","backend/src/app.controller.ts","backend/src/app.service.ts",
"backend/src/config/configuration.ts","backend/src/config/database.config.ts","backend/src/config/redis.config.ts","backend/src/config/bull.config.ts",
"backend/src/models/patient.entity.ts","backend/src/models/household.entity.ts","backend/src/models/hew.entity.ts","backend/src/models/visit.entity.ts","backend/src/models/task.entity.ts","backend/src/models/form.entity.ts","backend/src/models/form-submission.entity.ts",
"backend/src/api/auth/auth.controller.ts","backend/src/api/auth/auth.service.ts","backend/src/api/auth/guards/jwt-auth.guard.ts","backend/src/api/auth/guards/local-auth.guard.ts","backend/src/api/auth/guards/roles.guard.ts",
"backend/src/api/auth/dto/login.dto.ts","backend/src/api/auth/dto/register.dto.ts","backend/src/api/auth/dto/change-password.dto.ts",
"backend/src/api/forms/forms.controller.ts","backend/src/api/forms/forms.service.ts","backend/src/api/forms/dto/create-form.dto.ts","backend/src/api/forms/dto/update-form.dto.ts","backend/src/api/forms/dto/submit-form.dto.ts",
"backend/src/api/tasks/tasks.controller.ts","backend/src/api/tasks/tasks.service.ts",
"backend/src/services/redis.service.ts","backend/src/services/sms.service.ts","backend/src/services/email.service.ts","backend/src/services/s3.service.ts","backend/src/services/validation.service.ts","backend/src/services/calculation.service.ts",
"backend/src/utils/logger.ts","backend/src/utils/encryption.ts","backend/src/utils/validators.ts","backend/src/database/seed.ts",
"mobile/package.json","mobile/app.json","mobile/App.tsx","mobile/eas.json","mobile/metro.config.js",
"mobile/src/App.tsx",
"web-dashboard/package.json","web-dashboard/tsconfig.json","web-dashboard/Dockerfile","web-dashboard/.env",
"web-dashboard/src/App.tsx","web-dashboard/src/index.tsx","web-dashboard/src/react-app-env.d.ts",
"ml-engine/Dockerfile","ml-engine/requirements.txt","ml-engine/main.py",
"ml-engine/src/api.py","ml-engine/src/models/__init__.py","ml-engine/src/models/task_optimization.py","ml-engine/src/models/anomaly_detection.py","ml-engine/src/models/clinical_decision.py","ml-engine/src/models/predictive_analytics.py",
"ml-engine/src/services/data_service.py","ml-engine/src/services/model_service.py","ml-engine/src/services/prediction_service.py",
"ml-engine/src/utils/config.py","ml-engine/src/utils/logger.py","ml-engine/src/utils/database.py",
"ml-engine/src/workers/training_worker.py","ml-engine/src/workers/prediction_worker.py",
"infrastructure/terraform/main.tf","infrastructure/terraform/variables.tf","infrastructure/terraform/outputs.tf",
"infrastructure/kubernetes/namespace.yaml","infrastructure/kubernetes/deployment.yaml","infrastructure/kubernetes/service.yaml","infrastructure/kubernetes/ingress.yaml",
"infrastructure/monitoring/prometheus.yml",
"documentation/deployment-guide.md"
)

# Create directories and files
$dirs  | ForEach-Object { New-Item $_ -ItemType Directory -Force | Out-Null }
$files | ForEach-Object { New-Item $_ -ItemType File -Force | Out-Null }

Write-Host "✅ MERQAIDHS project structure created successfully."
