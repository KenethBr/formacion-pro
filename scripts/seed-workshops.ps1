<#
.SYNOPSIS
  Inserta talleres de demostracion iniciales en la tabla Single-Table de Amazon DynamoDB.
.DESCRIPTION
  Genera 6 talleres con fechas relativas al instante actual (UTC) y construye las claves
  compuestas (`PK`, `SK`, `GSI1PK/SK` para orden por fecha y `GSI2PK/SK` para filtro por
  categoria) compatibles con los handlers de FormacionPro.
.PARAMETER TableName
  Nombre de la tabla DynamoDB destino. Por defecto `formacionpro-workshops-dev`.
#>
param(
  [string]$TableName = "formacionpro-workshops-dev"
)

$ErrorActionPreference = "Stop"

$now = (Get-Date).ToUniversalTime()
$workshops = @(
  @{
    id = "fp-cloud-01"
    name = "Arquitectura Serverless con AWS CDK"
    description = "Disena y despliega aplicaciones serverless completas con API Gateway, Lambda, DynamoDB tabla unica y EventBridge usando TypeScript."
    category = "Cloud"
    location = "Online (Sala Virtual 1)"
    daysAhead = 3
    durationHours = 2
    capacity = 30
  },
  @{
    id = "fp-devops-02"
    name = "CI/CD Profesional con GitHub Actions y OIDC"
    description = "Automatiza pruebas unitarias, validacion de contratos OpenAPI, despliegues Blue/Green con CodeDeploy y aprobaciones manuales sin llaves estaticas."
    category = "DevOps"
    location = "Online (Sala Virtual 2)"
    daysAhead = 5
    durationHours = 3
    capacity = 25
  },
  @{
    id = "fp-sec-03"
    name = "Seguridad Cloud: Cognito, IAM Least-Privilege y WAF"
    description = "Protege tus APIs con autorizadores JWT de Cognito, politicas IAM sin comodines, encabezados CSP/HSTS y reglas administradas en AWS WAFv2."
    category = "Seguridad"
    location = "Auditorio Tecnologico + Streaming"
    daysAhead = 7
    durationHours = 2
    capacity = 20
  },
  @{
    id = "fp-front-04"
    name = "Interfaces Minimalistas 8-Bit con React y TypeScript"
    description = "Crea aplicaciones web rapidas, accesibles y responsive con temas claro/oscuro, arquitectura de componentes limpia y despliegue global en CloudFront."
    category = "Frontend"
    location = "Online (Sala Virtual 3)"
    daysAhead = 10
    durationHours = 2
    capacity = 35
  },
  @{
    id = "fp-data-05"
    name = "Modelado Single-Table en Amazon DynamoDB"
    description = "Domina claves compuestas PK/SK, indices GSI1/GSI2, paginacion con LastEvaluatedKey y transacciones idempotentes de alto rendimiento."
    category = "Datos"
    location = "Laboratorio Cloud B"
    daysAhead = 12
    durationHours = 3
    capacity = 20
  },
  @{
    id = "fp-ia-06"
    name = "Observabilidad Serverless: CloudWatch y AWS X-Ray"
    description = "Instrumenta trazas distribuidas de extremo a extremo, define alarmas P95, tableros operativos y runbooks con SQS DLQ."
    category = "Backend"
    location = "Online (Sala Virtual 1)"
    daysAhead = 15
    durationHours = 2
    capacity = 40
  }
)

foreach ($w in $workshops) {
  $start = $now.AddDays($w.daysAhead).ToString("yyyy-MM-ddTHH:00:00.000Z")
  $end = $now.AddDays($w.daysAhead).AddHours($w.durationHours).ToString("yyyy-MM-ddTHH:00:00.000Z")
  $created = $now.ToString("yyyy-MM-ddTHH:mm:ss.000Z")
  $catUpper = $w.category.ToUpper()

  $item = @{
    PK = @{ S = "WORKSHOP#$($w.id)" }
    SK = @{ S = "META" }
    GSI1PK = @{ S = "WORKSHOP#ALL" }
    GSI1SK = @{ S = $start }
    GSI2PK = @{ S = "CATEGORY#$catUpper" }
    GSI2SK = @{ S = $start }
    entityType = @{ S = "WORKSHOP" }
    id = @{ S = $w.id }
    name = @{ S = $w.name }
    description = @{ S = $w.description }
    category = @{ S = $w.category }
    location = @{ S = $w.location }
    startAt = @{ S = $start }
    endAt = @{ S = $end }
    status = @{ S = "scheduled" }
    capacity = @{ N = "$($w.capacity)" }
    registeredCount = @{ N = "0" }
    createdAt = @{ S = $created }
    updatedAt = @{ S = $created }
    createdBy = @{ S = "seed@formacionpro.dev" }
  } | ConvertTo-Json -Depth 4 -Compress

  $tmpFile = Join-Path $env:TEMP "ws-$($w.id).json"
  [System.IO.File]::WriteAllText($tmpFile, $item, (New-Object System.Text.UTF8Encoding $false))
  aws dynamodb put-item --table-name $TableName --item "file://$tmpFile" | Out-Null
  Remove-Item -Path $tmpFile -Force
  Write-Host "Seeded: $($w.id) - $($w.name)"
}

Write-Host "Talleres iniciales cargados en $TableName."
