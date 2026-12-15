<#
.SYNOPSIS
  Crea un usuario administrador confirmado en Amazon Cognito y lo asigna al grupo "admin".
.DESCRIPTION
  Lee el UserPoolId desde `infra/cdk-outputs-<Stage>.json`, registra el usuario sin
  enviar correo de invitacion temporal, establece su contrasena permanente y lo agrega
  al grupo `admin` para habilitar las rutas protegidas de gestion de talleres.
.PARAMETER Email
  Correo electronico del administrador (usado tambien como username en Cognito).
.PARAMETER Password
  Contrasena permanente que cumple la politica de seguridad del User Pool.
.PARAMETER FullName
  Nombre visible almacenado en el atributo estandar `name`.
.PARAMETER Stage
  Entorno de despliegue (`dev` o `prod`). Por defecto `dev`.
#>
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
