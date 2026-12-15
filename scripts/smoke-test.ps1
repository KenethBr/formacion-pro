<#
.SYNOPSIS
  Ejecuta pruebas de humo (smoke tests) post-despliegue contra CloudFront y la API REST.
.DESCRIPTION
  Verifica cuatro puntos criticos del despliegue en vivo:
  1) Disponibilidad del frontend (`GET /` -> HTTP 200).
  2) Estado saludable del backend (`GET /api/healthz` -> `status=ok`).
  3) Consulta publica del catalogo (`GET /api/workshops`).
  4) Proteccion Cognito en rutas de escritura (`POST /api/workshops` sin JWT -> HTTP 401).
.PARAMETER BaseUrl
  URL base publica de CloudFront. Si se omite, se lee de `infra/cdk-outputs-<Stage>.json`.
.PARAMETER Stage
  Entorno cuyos outputs CDK se consultan cuando no se pasa `-BaseUrl`. Por defecto `dev`.
#>
param(
  [string]$BaseUrl = "",
  [string]$Stage = "dev"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

if (-not $BaseUrl) {
  $outputsPath = "$root\infra\cdk-outputs-$Stage.json"
  if (-not (Test-Path $outputsPath)) {
    throw "Pasa -BaseUrl o despliega primero para generar $outputsPath."
  }
  $outputs = Get-Content -Raw $outputsPath | ConvertFrom-Json
  $BaseUrl = $outputs."FormacionPro-$Stage-Frontend".PublicAppUrl
}

$BaseUrl = $BaseUrl.TrimEnd("/")

Write-Host "1/4 - Probando Frontend ($BaseUrl/)..."
$front = Invoke-WebRequest -Uri "$BaseUrl/" -UseBasicParsing
if ($front.StatusCode -ne 200) { throw "Frontend devolvio $($front.StatusCode)" }
Write-Host "  OK (HTTP 200)"

Write-Host "2/4 - Probando Health Check ($BaseUrl/api/healthz)..."
$health = Invoke-RestMethod -Uri "$BaseUrl/api/healthz"
if ($health.status -ne "ok") { throw "Health check fallo" }
Write-Host "  OK (status=$($health.status), stage=$($health.stage))"

Write-Host "3/4 - Probando Listado Publico ($BaseUrl/api/workshops)..."
$list = Invoke-RestMethod -Uri "$BaseUrl/api/workshops?limit=5"
Write-Host "  OK (count=$($list.count))"

Write-Host "4/4 - Verificando proteccion Cognito (POST /api/workshops sin token debe devolver 401)..."
try {
  Invoke-WebRequest -Uri "$BaseUrl/api/workshops" -Method Post -ContentType "application/json" -Body "{}" -UseBasicParsing | Out-Null
  throw "ERROR: /api/workshops permitio POST sin autenticacion!"
} catch {
  $statusCode = [int]$_.Exception.Response.StatusCode
  if ($statusCode -ne 401) {
    throw "Se esperaba HTTP 401, pero devolvio HTTP $statusCode"
  }
  Write-Host "  OK (HTTP 401 Unauthorized confirmado)"
}

Write-Host "Todos los smoke tests pasaron correctamente contra $BaseUrl"
