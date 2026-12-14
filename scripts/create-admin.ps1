param(
  [Parameter(Mandatory = $true)]
  [string]$Email,
  [Parameter(Mandatory = $true)]
  [string]$Password,
  [string]$FullName = "Administrador FormacionPro",
  [string]$Stage = "dev"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$outputsPath = "$root\infra\cdk-outputs-$Stage.json"

if (-not (Test-Path $outputsPath)) {
  throw "No se encontro $outputsPath. Despliega el entorno primero."
}

$outputs = Get-Content -Raw $outputsPath | ConvertFrom-Json
$poolId = $outputs."FormacionPro-$Stage-Auth".UserPoolId

Write-Host "Creando usuario administrador $Email en User Pool $poolId..."

aws cognito-idp admin-create-user `
  --user-pool-id $poolId `
  --username $Email `
  --user-attributes Name=email,Value=$Email Name=email_verified,Value=true Name=name,Value="$FullName" `
  --message-action SUPPRESS | Out-Null

aws cognito-idp admin-set-user-password `
  --user-pool-id $poolId `
  --username $Email `
  --password $Password `
  --permanent | Out-Null

aws cognito-idp admin-add-user-to-group `
  --user-pool-id $poolId `
  --username $Email `
  --group-name admin | Out-Null

Write-Host "Usuario administrador creado y asignado al grupo 'admin': $Email"
