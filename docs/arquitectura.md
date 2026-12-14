# Arquitectura de FormacionPro (AWS Serverless)

## 1. Diagrama de Arquitectura

```mermaid
flowchart LR
  User["Usuario (Web / Mobile)"] --> CF["Amazon CloudFront + TLS + Security Headers + (WAFv2 opcional)"]
  CF -- "/* (OAC + SPA Function)" --> S3Web["S3 Frontend Privado"]
  CF -- "/api/*" --> APIGW["Amazon API Gateway REST (Stage /api)"]

  User -- "SRP Login / JWT" --> Cognito["Amazon Cognito User Pool (admin / student)"]
  APIGW -- "JWT Authorizer" --> Cognito

  APIGW --> Lambdas["AWS Lambda (Node.js 22 ARM64 + Aliases + CodeDeploy)"]
  Lambdas --> DDB["Amazon DynamoDB (Single Table + GSI1 + GSI2)"]
  Lambdas --> S3Assets["S3 Assets Privado (Presigned URLs)"]
  Lambdas --> EB["Amazon EventBridge Custom Bus"]

  EB -- "Regla dominio + Retries" --> NotifFn["Lambda Notificaciones"]
  NotifFn --> SNS["Amazon SNS (Email)"]
  EB -. "Fallos" .-> DLQ["Amazon SQS DLQ"]

  Sched["EventBridge Scheduler (cada 1h)"] --> RemFn["Lambda Recordatorios 24h"]
  RemFn --> DDB
  RemFn --> SNS
  Sched -. "Fallos" .-> DLQ

  Lambdas -. "Logs + Trazas" .-> CW["CloudWatch Logs / Alarms / Dashboard + X-Ray"]
  APIGW -. "Access Logs + Trazas" .-> CW
  Budgets["AWS Budgets ($1 dev / $10 prod)"] -. "Alerta correo" .-> User
```

## 2. Decisiones Tecnicas Clave

1. **Un solo punto de entrada HTTPS con CloudFront:**
   - Origen 1 (`/*`): Bucket S3 privado con **Origin Access Control (OAC)** y static website hosting desactivado.
   - Origen 2 (`/api/*`): API Gateway REST stage `/api` con `OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER` y `CachePolicy.CACHING_DISABLED` para no perder headers `Authorization` ni provocar `403 Forbidden` por header `Host`.
   - **Prevencion de bug SPA vs API:** En lugar de mapear errores globales 403/404 de CloudFront a `/index.html` (lo cual sobreescribiria los 403/404 JSON de la API), se usa una **CloudFront Function** asociada exclusivamente al comportamiento por defecto (`/*`) que reescribe rutas sin extension a `/index.html`.
2. **Modelo de Datos Single-Table en DynamoDB (`formacionpro-workshops-{stage}`):**
   - Taller: `PK = WORKSHOP#<id>`, `SK = META`, `GSI1PK = WORKSHOP#ALL`, `GSI1SK = startAt`, `GSI2PK = CATEGORY#<CAT>`, `GSI2SK = startAt`.
   - Inscripcion: `PK = WORKSHOP#<id>`, `SK = REG#USER#<userId>`.
   - Espejo de usuario: `PK = USER#<userId>`, `SK = REG#WORKSHOP#<id>` y `SK = META`.
   - Transaccion atomica (`TransactWriteCommand`) al registrar un estudiante para garantizar **idempotencia** y control estricto de cupos sin sobreventa por condiciones de carrera.
3. **Infraestructura Modular en AWS CDK (TypeScript):**
   - 6 stacks separados por dominio (`Data`, `Auth`, `Events`, `Api`, `Frontend`, `Observability`) desplegables en `dev` y `prod`.
   - Politicas IAM generadas por principio de **minimo privilegio** usando `grant*()` sin comodines `*`.
4. **Blue/Green y Canary en Lambdas:**
   - Aliases `live` con **AWS CodeDeploy** (`CANARY_10PERCENT_5MINUTES` en `prod`, `ALL_AT_ONCE` en `dev`) y alarma de rollback automatico si se detectan errores Lambda.

## 3. Modelo de Seguridad

- **Autenticacion y Autorizacion:** Amazon Cognito User Pool (cliente SPA publico sin secret, `sessionStorage`, token revocation habilitado) + `CognitoUserPoolsAuthorizer` en API Gateway + validacion de grupo `admin` en los handlers administrativos.
- **Perimetro Web:** Cabeceras de seguridad en CloudFront (`HSTS`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`) y **AWS WAFv2** configurable (`enableWaf=true|false`) con regla rate-based (500 req/5 min por IP), `AWSManagedRulesCommonRuleSet` (XSS) y `AWSManagedRulesSQLiRuleSet`.
- **Proteccion de datos y almacenamiento:** Buckets S3 100% privados (`BLOCK_ALL`, `enforceSSL: true`), acceso a brochures unicamente mediante **Presigned URLs** temporales (300s PUT / 900s GET), DynamoDB y SQS cifrados en reposo.
- **Confused Deputy Prevention:** El rol de EventBridge Scheduler restringe `aws:SourceAccount` a la cuenta propietaria.
