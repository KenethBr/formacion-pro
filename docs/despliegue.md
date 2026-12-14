# Guia de Despliegue - FormacionPro

## Requisitos Previos

- Node.js >= 20 y npm
- AWS CLI v2 configurado (`aws sts get-caller-identity`)
- AWS CDK v2 (`cdk --version`)
- Git y GitHub CLI (`gh`) opcional

## 1. Instalacion de Dependencias

```powershell
cd backend; npm install
cd ..\infra; npm install
cd ..\frontend; npm install
```

## 2. Bootstrap de AWS CDK (una sola vez por cuenta/region)

```powershell
cd infra
cdk bootstrap aws://<ACCOUNT_ID>/us-east-1
```

## 3. Despliegue del Entorno `dev` (Capa Gratuita, WAF apagado)

```powershell
cd infra
cdk synth --strict -c stage=dev -c enableWaf=false -c alertEmail=tu-correo@ejemplo.com
cdk deploy --all -c stage=dev -c enableWaf=false -c alertEmail=tu-correo@ejemplo.com --outputs-file cdk-outputs-dev.json
```

O usando el script automatizado en PowerShell:

```powershell
.\scripts\deploy-dev.ps1 -AlertEmail "tu-correo@ejemplo.com"
```

## 4. Activar AWS WAF Temporalmente (para capturas / pruebas o produccion)

```powershell
cd infra
cdk deploy FormacionPro-dev-Frontend -c stage=dev -c enableWaf=true -c alertEmail=tu-correo@ejemplo.com
```

Para apagarlo de nuevo y evitar el cobro mensual (~$5-8 USD/mes):

```powershell
cdk deploy FormacionPro-dev-Frontend -c stage=dev -c enableWaf=false -c alertEmail=tu-correo@ejemplo.com
```

## 5. Despliegue de Produccion (`prod` con WAF + Canary 10%/5min + PITR)

```powershell
cd infra
cdk deploy --all -c stage=prod -c enableWaf=true -c alertEmail=tu-correo@ejemplo.com --outputs-file cdk-outputs-prod.json
```

## 6. Crear Usuario Administrador y Cargar Talleres Iniciales

```powershell
.\scripts\create-admin.ps1 -Email "admin@formacionpro.dev" -Password "Admin2026!Pro"
.\scripts\seed-workshops.ps1
.\scripts\smoke-test.ps1
```

## 7. Pipeline CI/CD en GitHub Actions

El workflow esta en `.github/workflows/ci-cd.yml`:
- **PR / Push:** ejecuta `typecheck`, pruebas unitarias + contrato OpenAPI, `npm run build` del frontend y `cdk synth --strict`.
- **Push a `dev`:** despliega automaticamente al entorno `dev` usando OIDC (sin llaves estaticas) y corre smoke tests contra `/api/healthz` y `/api/workshops`.
- **Tag `v*` (ej. `v1.0.0`):** despliega a `prod` previa **aprobacion manual** en el Environment `production` de GitHub.

### Secretos requeridos en GitHub Repository Settings
- `AWS_DEPLOY_ROLE_ARN_DEV`: ARN del rol IAM OIDC para `dev`
- `AWS_DEPLOY_ROLE_ARN_PROD`: ARN del rol IAM OIDC para `prod`
- `ALERT_EMAIL`: correo para alertas SNS y AWS Budgets

## 8. Destruir Entorno `dev` (limpieza total)

```powershell
cd infra
cdk destroy --all -c stage=dev --force
```
