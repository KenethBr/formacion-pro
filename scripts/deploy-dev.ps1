<#
.SYNOPSIS
  Ejecuta pruebas del backend, despliega todos los stacks CDK en `dev` y publica el frontend.
.DESCRIPTION
  Flujo completo de despliegue local para el entorno `dev`:
  1) Ejecuta pruebas unitarias y de contrato del backend (`npm test`).
  2) Despliega todos los stacks AWS CDK exportando outputs a `infra/cdk-outputs-dev.json`.
  3) Compila el frontend React/Vite inyectando IDs de Cognito y sincroniza `dist/` con S3.
  4) Invalida la cache de CloudFront (`/*`) para servir los nuevos activos de inmediato.
.PARAMETER AlertEmail
  Correo opcional para suscribir a alertas de CloudWatch/SNS y presupuestos AWS Budgets.
.PARAMETER EnableWaf
  Activa o desactiva AWS WAFv2 en CloudFront (`"true"` o `"false"`). Por defecto `"false"` para Capa Gratuita.
#>
param(
  [string]$AlertEmail = "",
  [string]$EnableWaf = "false"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

Write-Host "1/4 - Ejecutando pruebas del backend..."
Set-Location "$root\backend"
npm test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "2/4 - Desplegando stacks AWS CDK (stage=dev, enableWaf=$EnableWaf)..."
Set-Location "$root\infra"
$cdkArgs = @("deploy", "--all", "-c", "stage=dev", "-c", "enableWaf=$EnableWaf", "--require-approval", "never", "--outputs-file", "cdk-outputs-dev.json")
if ($AlertEmail) {
  $cdkArgs += @("-c", "alertEmail=$AlertEmail")
}
cdk @cdkArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$outputs = Get-Content -Raw "$root\infra\cdk-outputs-dev.json" | ConvertFrom-Json
$frontendOut = $outputs."FormacionPro-dev-Frontend"
$authOut = $outputs."FormacionPro-dev-Auth"

$bucket = $frontendOut.FrontendBucketName
$distId = $frontendOut.CloudFrontDistributionId
$publicUrl = $frontendOut.PublicAppUrl
$poolId = $authOut.UserPoolId
$clientId = $authOut.UserPoolClientId

Write-Host "3/4 - Compilando frontend con variables de Cognito y subiendo a S3 ($bucket)..."
Set-Location "$root\frontend"
$env:VITE_API_BASE_URL = "/api"
$env:VITE_AWS_REGION = "us-east-1"
$env:VITE_COGNITO_USER_POOL_ID = $poolId
$env:VITE_COGNITO_CLIENT_ID = $clientId
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

aws s3 sync dist/ "s3://$bucket/" --delete
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "4/4 - Invalidando cache de CloudFront ($distId)..."
aws cloudfront create-invalidation --distribution-id $distId --paths "/*" | Out-Null

Write-Host "Despliegue completado: $publicUrl"
