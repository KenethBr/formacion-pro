# Estimacion y Optimizacion de Costos - FormacionPro

## 1. Estrategia de Costo $0 USD en `dev` (AWS Free Tier / Always Free)

| Servicio | Configuracion en `dev` | Limite Capa Gratuita | Costo Mensual Estimado (`dev`) |
|---|---|---|---|
| **CloudFront** | PriceClass 100 + OAC + CloudFront Function | 1 TB transferencia + 10M req/mes (Always Free) | **$0.00** |
| **Amazon S3** | 2 buckets privados (< 5 MB en pruebas) | 5 GB (12m Free Tier) / <$0.01 despues | **$0.00** |
| **AWS Lambda** | ARM64 (Graviton), 256 MB, 11 funciones | 1M req + 400k GB-s/mes (Always Free) | **$0.00** |
| **Amazon DynamoDB** | Provisioned: 2 RCU/2 WCU tabla + 2 GSIs = 6 RCU/6 WCU | 25 RCU / 25 WCU + 25 GB (Always Free) | **$0.00** |
| **Amazon Cognito** | Plan estandar (sin funciones avanzadas pagas) | 10,000 MAU (Always Free) | **$0.00** |
| **API Gateway REST** | Sin cache cluster (~$14/mes ahorrados) | 1M llamadas/mes (12m Free Tier) | **$0.00** |
| **EventBridge + Scheduler** | Bus custom + 1 schedule cada hora (~720/mes) | 14M invocaciones Scheduler/mes (Always Free) | **$0.00** |
| **Amazon SNS + SQS DLQ** | Notificaciones email + cola DLQ | 1,000 emails SNS + 1M req SQS (Always Free) | **$0.00** |
| **CloudWatch + X-Ray** | 6 alarmas (<=10), 1 dashboard (<=3), retencion 30d | 10 alarmas, 3 dashboards, 5 GB logs, 100k trazas | **$0.00** |
| **AWS CodeDeploy (Lambda)** | Blue/Green y Canary para Lambda | Gratis para AWS Lambda | **$0.00** |
| **AWS Budgets** | 1 presupuesto mensual ($1 USD alerta al 80% y 100%) | 2 presupuestos gratis por cuenta | **$0.00** |
| **AWS WAFv2** | Flag `enableWaf=false` en `dev` | Sin capa gratuita (~$5 WebACL + ~$1/regla) | **$0.00** (apagado) |
| **Secrets Manager** | Flag `enableSecretsManager=false` (se usa SSM gratis) | Sin Always Free ($0.40/secreto/mes) | **$0.00** (apagado) |
| **Total `dev`** | | | **~$0.00 USD / mes** |

---

## 2. Estimacion en `prod` (trafico bajo/medio, WAF y PITR activos)

| Servicio | Estimacion mensual aproximada |
|---|---|
| AWS WAFv2 (WebACL + 3 reglas gestionadas/rate) | ~$8.00 USD |
| Route 53 Hosted Zone (si se agrega dominio propio) | ~$0.50 USD |
| DynamoDB PITR (con < 1 GB) | ~$0.20 USD |
| API Gateway + Lambda + CloudFront + Cognito (< 50k req/mes) | ~$0.20 - $1.00 USD |
| **Total aproximado `prod` con WAF** | **~$9.00 - $10.00 USD / mes** |

## 3. Como Reducir Costos al Maximo

1. **Arquitectura ARM64 (Graviton)** en todas las Lambdas (~20% mas baratas y menor latencia).
2. **DynamoDB Provisioned <= 25 RCU/WCU** para aprovechar permanentemente la cuota Always Free.
3. **Sin API Gateway Cache Cluster** (se usa `Cache-Control` en respuestas publicas y CloudFront Edge sin costo fijo).
4. **Flags de IaC (`enableWaf`, `enableSecretsManager`)** para encender recursos de cobro fijo unicamente durante auditorias, capturas de evidencia o produccion.
5. **Etiquetado global (`Project=Workshops`, `Env=Dev|Prod`)** y **AWS Budget de $1 USD** con alertas por email.
