# FormacionPro - Plataforma Serverless de Talleres de Formacion Profesional

Aplicacion web full-stack serverless en AWS con estetica minimalista **8-bit** (modo claro/oscuro y responsive) para gestionar talleres de formacion profesional.

## Arquitectura General

- **Frontend:** React + Vite + TypeScript alojado en **S3 privado** y servido mediante **CloudFront (OAC + TLS + Security Headers + WAFv2 opcional)**.
- **Autenticacion:** **Amazon Cognito User Pool** con grupos `admin` y `student`, flujo SRP para SPA sin client secret y autorizador JWT en API Gateway.
- **Backend API:** **API Gateway REST** (`/api/*` via CloudFront) + **AWS Lambda** (Node.js 22 ARM64) con Aliases `live` y **CodeDeploy** (Blue/Green & Canary con rollback automatico).
- **Base de Datos y Archivos:** **DynamoDB** tabla unica (`PK`/`SK` + `GSI1` por fecha + `GSI2` por categoria) y **S3 privado** con **Presigned URLs** para brochures.
- **Eventos y Tareas Programadas:** **EventBridge Custom Bus** (`WORKSHOP_CREATED`, `STUDENT_REGISTERED`, etc.), **Amazon SNS**, **SQS DLQ** y **EventBridge Scheduler** para recordatorios 24h antes.
- **Observabilidad y Costos:** **CloudWatch Logs/Alarms/Dashboard**, **AWS X-Ray**, etiquetado `Project=Workshops` y **AWS Budgets** ($1 USD en `dev`).
- **IaC y CI/CD:** **AWS CDK (TypeScript)** con stacks separados (`Data`, `Auth`, `Events`, `Api`, `Frontend`, `Observability`) y pipeline en **GitHub Actions** (`.github/workflows/ci-cd.yml`).

## Estructura del Repositorio

```text
formacion-pro/
├── .github/workflows/ci-cd.yml   # Pipeline CI/CD (dev automatico, prod con aprobacion manual)
├── backend/                      # Handlers Lambda + validacion Zod + pruebas Vitest y contrato OpenAPI
├── infra/                        # Stacks AWS CDK (TypeScript) para dev y prod
├── frontend/                     # React + Vite + TypeScript (tema 8-bit claro/oscuro responsive)
├── docs/                         # Arquitectura, API OpenAPI, Swagger UI, Postman, despliegue, operacion y costos
└── scripts/                      # Scripts PowerShell para deploy, seed de talleres, crear admin y smoke tests
```

## Documentacion Completa

- [docs/arquitectura.md](docs/arquitectura.md)
- [docs/api.md](docs/api.md) | [docs/openapi.yaml](docs/openapi.yaml) | [docs/swagger.html](docs/swagger.html) | [docs/postman-collection.json](docs/postman-collection.json)
- [docs/despliegue.md](docs/despliegue.md)
- [docs/operacion.md](docs/operacion.md)
- [docs/costos.md](docs/costos.md)
