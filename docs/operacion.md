# Operacion, Observabilidad y Runbooks - FormacionPro

## 1. Observabilidad Implementada

- **CloudWatch Logs:** un Log Group dedicado por cada funcion Lambda y para los Access Logs JSON de API Gateway con retencion automatica de **30 dias** (`dev`) y **90 dias** (`prod`).
- **AWS X-Ray:** trazabilidad activa de extremo a extremo (`tracingEnabled: true` en API Gateway, `Tracing.ACTIVE` en todas las Lambdas e instrumentacion de clientes AWS SDK v3 con `aws-xray-sdk-core`).
- **Dashboard (`formacionpro-dashboard-{stage}`):**
  - Trafico (Requests), errores 4XX/5XX y latencia Average/P95 de API Gateway.
  - Errores y duracion P95 de Lambdas.
  - Consumo RCU/WCU de DynamoDB y mensajes visibles en la SQS DLQ.
- **Alarmas conectadas a SNS:**
  1. `formacionpro-api-5xx-{stage}`: >= 1 error 5XX en 5 min.
  2. `formacionpro-api-latency-p95-{stage}`: latencia P95 > 3000 ms durante 2 periodos.
  3. `formacionpro-lambda-throttles-{stage}`: >= 1 throttle en Lambdas.
  4. `formacionpro-dlq-messages-{stage}`: >= 1 mensaje fallido en SQS DLQ.
  5. Alarmas de rollback automatico de CodeDeploy en aliases `live`.

---

## 2. Runbook: Errores 5XX en API Gateway

1. Abrir **CloudWatch → Log groups → `/aws/apigateway/formacionpro-api-{stage}`** y filtrar por `status = 500`.
2. Abrir **CloudWatch → X-Ray traces** filtrando por `fault = true` para identificar la Lambda exacta y la llamada fallida (DynamoDB / S3 / EventBridge).
3. Revisar el Log Group de la Lambda afectada (`/aws/lambda/formacionpro-<fn>-{stage}`).
4. Si ocurrio inmediatamente despues de un despliegue, **CodeDeploy** revierte automaticamente el alias `live` a la version anterior; validar estado en **CodeDeploy → Deployments**.

---

## 3. Runbook: Mensajes en SQS Dead-Letter Queue (DLQ)

1. Verificar la alarma `formacionpro-dlq-messages-{stage}` e inspeccionar mensajes:
   ```powershell
   aws sqs receive-message --queue-url <DLQ_URL> --max-number-of-messages 5
   ```
2. Revisar el motivo del fallo en `/aws/lambda/formacionpro-notifications-{stage}` o `/aws/lambda/formacionpro-reminders-{stage}` (por ejemplo, permiso SNS faltante o asunto invalido).
3. Corregir la causa raiz, desplegar la solucion y reinyectar o purgar los mensajes procesados manualmente.

---

## 4. Runbook: Backup y Restauracion en DynamoDB (On-Demand Backups)

Para mantener el entorno `dev` dentro de la capa gratuita ($0), se utilizan **respaldos bajo demanda (On-Demand Backups)** antes de cambios criticos (en `prod` tambien se activa **Point-in-Time Recovery (PITR)**).

### Crear backup manual
```powershell
aws dynamodb create-backup \
  --table-name formacionpro-workshops-dev \
  --backup-name "pre-release-$(Get-Date -Format yyyyMMdd-HHmm)"
```

### Listar backups
```powershell
aws dynamodb list-backups --table-name formacionpro-workshops-dev
```

### Restaurar en una tabla nueva
```powershell
aws dynamodb restore-table-from-backup \
  --target-table-name formacionpro-workshops-dev-restored \
  --backup-arn <BACKUP_ARN>
```

---

## 5. Runbook: Verificacion de Recordatorios 24h

Para probar manualmente la Lambda de recordatorios sin esperar al ciclo horario de EventBridge Scheduler:

```powershell
aws lambda invoke \
  --function-name formacionpro-reminders-dev \
  --payload '{}' \
  reminder-output.json
Get-Content reminder-output.json
```
