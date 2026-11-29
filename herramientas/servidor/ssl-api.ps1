<#
.SYNOPSIS
  Pone HTTPS en el sitio de IIS de la API de OdontoClinic (por defecto, puerto 5300).

.DESCRIPTION
  Ejecutar en el servidor, en PowerShell como administrador.

  Con -Dominio (recomendado): saca un certificado VÁLIDO de Let's Encrypt con win-acme
  (gratis, se renueva solo). El dominio debe apuntar a la IP del servidor y el puerto 80
  debe estar abierto para la validación.

  Sin -Dominio: crea un certificado propio para la IP. Cifra igual, pero el navegador
  muestra una advertencia y cada usuario debe aceptarla una vez abriendo https://IP:PUERTO/salud.

  En ambos casos: quita el enlace http del puerto, crea el enlace https sin nombre de host,
  le asigna el certificado, abre el puerto en el firewall de Windows y prueba /salud.

.EXAMPLE
  .\ssl-api.ps1 -Sitio "OdontoClinicApi" -Dominio "odontoclinic.duckdns.org" -Correo "tu@correo.com"

.EXAMPLE
  .\ssl-api.ps1 -Sitio "OdontoClinicApi" -Ip "34.194.124.176"
#>
param(
  [Parameter(Mandatory)] [string] $Sitio,
  [int] $Puerto = 5300,
  [string] $Dominio,
  [string] $Correo,
  [string] $Ip = "34.194.124.176",
  # Opcional: carpeta con la API compilada (la del zip de publicación).
  [string] $Carpeta
)

$ErrorActionPreference = "Stop"
Import-Module WebAdministration

if (-not (Get-Website -Name $Sitio -ErrorAction SilentlyContinue)) {
  Write-Host "No existe el sitio '$Sitio'. Sitios en IIS:" -ForegroundColor Red
  Get-Website | Format-Table Name, Id, State, @{ n = "Enlaces"; e = { ($_.bindings.Collection | ForEach-Object { "$($_.protocol) $($_.bindingInformation)" }) -join "; " } }
  exit 1
}
$idSitio = (Get-Website -Name $Sitio).Id

# Seguridad: no tocar el puerto si OTRO sitio usa el mismo puerto con el mismo nombre de host
# (se rompería esa otra aplicación). Con -Dominio se puede compartir el 443 con otros dominios (SNI).
$miHost = if ($Dominio) { $Dominio } else { "" }
$otros = Get-Website | Where-Object { $_.Name -ne $Sitio } | ForEach-Object {
  $n = $_.Name
  $_.bindings.Collection | Where-Object {
    $p = $_.bindingInformation.Split(":")
    $p[1] -eq "$Puerto" -and $p[2] -eq $miHost
  } | ForEach-Object { "$n -> $($_.protocol) $($_.bindingInformation)" }
}
if ($otros) {
  Write-Host "El puerto $Puerto ya lo usa otro sitio. No se cambió nada:" -ForegroundColor Red
  $otros | ForEach-Object { Write-Host "  $_" }
  Write-Host "Quita ese enlace del otro sitio (si es seguro) o usa otro -Puerto." -ForegroundColor Yellow
  exit 1
}

if ($Carpeta) {
  if (-not (Test-Path "$Carpeta\OdontoClinic.Api.dll")) { throw "No está OdontoClinic.Api.dll en $Carpeta." }
  Set-ItemProperty "IIS:\Sites\$Sitio" -Name physicalPath -Value $Carpeta
}

# 1. Quitar enlaces del puerto (el http que da ERR_SSL_PROTOCOL_ERROR y cualquiera con nombre de host).
Get-WebBinding -Name $Sitio | Where-Object { $_.bindingInformation -like "*:$($Puerto):*" } | ForEach-Object {
  Write-Host "Quitando enlace $($_.protocol) $($_.bindingInformation)"
  Remove-WebBinding -Name $Sitio -BindingInformation $_.bindingInformation -Protocol $_.protocol
}

# 2. Abrir el puerto en el firewall de Windows (en AWS, ábrelo también en el Security Group).
if (-not (Get-NetFirewallRule -DisplayName "OdontoClinic API $Puerto" -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName "OdontoClinic API $Puerto" -Direction Inbound -Protocol TCP -LocalPort $Puerto -Action Allow | Out-Null
}

if ($Dominio) {
  # 3a. Certificado válido de Let's Encrypt con win-acme (lo instala en IIS y programa la renovación).
  if (-not $Correo) { throw "Con -Dominio indica también -Correo (Let's Encrypt avisa ahí antes de que venza)." }
  $wacs = "C:\win-acme"
  if (-not (Test-Path "$wacs\wacs.exe")) {
    Write-Host "Descargando win-acme..."
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $rel = Invoke-RestMethod "https://api.github.com/repos/win-acme/win-acme/releases/latest" -Headers @{ "User-Agent" = "odontoclinic" }
    # El paquete principal se llamó "x64.trimmed" (v2.2) y luego "x64.pluggable" (v2.3+).
    $zip = $rel.assets | Where-Object { $_.name -like "win-acme.*.x64.pluggable.zip" -or $_.name -like "win-acme.*.x64.trimmed.zip" } | Select-Object -First 1
    if (-not $zip) { throw "No se encontró el paquete x64 de win-acme en $($rel.tag_name). Descárgalo de https://www.win-acme.com y descomprímelo en $wacs." }
    New-Item -ItemType Directory -Force $wacs | Out-Null
    Invoke-WebRequest $zip.browser_download_url -OutFile "$env:TEMP\win-acme.zip"
    Expand-Archive "$env:TEMP\win-acme.zip" -DestinationPath $wacs -Force
  }
  & "$wacs\wacs.exe" --source manual --host $Dominio `
    --validation selfhosting `
    --store certificatestore `
    --installation iis --installationsiteid $idSitio --sslport $Puerto `
    --accepttos --emailaddress $Correo
  if ($LASTEXITCODE -ne 0) { throw "win-acme no pudo emitir el certificado. Revisa que $Dominio apunte a este servidor y que el puerto 80 esté abierto." }
  $url = "https://$($Dominio):$Puerto"
}
else {
  # 3b. Certificado propio para la IP (2 años).
  $cert = New-SelfSignedCertificate -Subject "CN=$Ip" `
    -TextExtension @("2.5.29.17={text}IPAddress=$Ip") `
    -CertStoreLocation "Cert:\LocalMachine\My" -NotAfter (Get-Date).AddYears(2) `
    -KeyAlgorithm RSA -KeyLength 2048 -FriendlyName "OdontoClinic API"
  New-WebBinding -Name $Sitio -Protocol https -Port $Puerto -IPAddress "*" -HostHeader ""
  (Get-WebBinding -Name $Sitio -Protocol https -Port $Puerto).AddSslCertificate($cert.Thumbprint, "My")
  # Confiar en él en este servidor (para probar aquí sin advertencia).
  $raiz = New-Object System.Security.Cryptography.X509Certificates.X509Store("Root", "LocalMachine")
  $raiz.Open("ReadWrite"); $raiz.Add($cert); $raiz.Close()
  $url = "https://$($Ip):$Puerto"
}

# 4. Reiniciar el sitio y probar.
Stop-Website -Name $Sitio; Start-Website -Name $Sitio
Start-Sleep -Seconds 3
Write-Host ""
Write-Host "Enlaces del sitio:" -ForegroundColor Cyan
Get-WebBinding -Name $Sitio | Format-Table protocol, bindingInformation, certificateHash
Write-Host "Probando $url/salud ..." -ForegroundColor Cyan
& curl.exe -sk "$url/salud"
Write-Host ""
Write-Host "Listo. URL de la API para el frontend: $url/api" -ForegroundColor Green
if (-not $Dominio) {
  Write-Host "Certificado propio: cada navegador debe abrir $url/salud y aceptar la advertencia una vez." -ForegroundColor Yellow
}
