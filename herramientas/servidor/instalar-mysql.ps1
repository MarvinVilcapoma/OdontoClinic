<#
.SYNOPSIS
  Instala MySQL 8.4 (gratis, edición Community) en el servidor Windows, crea la base de OdontoClinic
  y programa un respaldo diario.

.DESCRIPTION
  Ejecutar en el servidor, en PowerShell como administrador, en la carpeta donde estén este script
  y esquema.sql.

  - Configurado para gastar poca memoria (la instancia tiene 2 GB y varios sitios en IIS).
  - Solo escucha en 127.0.0.1: no se abre ningún puerto hacia internet.
  - Crea el usuario "odontoclinic" (solo con permisos sobre su base) con una contraseña aleatoria
    y muestra la cadena de conexión para la API.
  - Respaldo diario a las 2:00 a. m. en C:\respaldos\odontoclinic (se guardan 14 días).
  - Se puede volver a ejecutar: si MySQL ya está instalado, solo aplica el esquema que falte.

.EXAMPLE
  .\instalar-mysql.ps1
#>
param(
  [string] $Version = "8.4.13",
  [string] $Carpeta = "C:\mysql",
  [string] $Datos = "C:\mysql-datos",
  [string] $Respaldos = "C:\respaldos\odontoclinic",
  [int] $Puerto = 3306,
  [string] $Servicio = "MySQL84"
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$esquema = Join-Path $PSScriptRoot "esquema.sql"
if (-not (Test-Path $esquema)) { throw "No encuentro esquema.sql junto a este script ($esquema)." }

function Nueva-Clave([int] $n = 24) {
  $c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"
  $b = New-Object byte[] $n
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  -join ($b | ForEach-Object { $c[$_ % $c.Length] })
}

# Archivo de opciones con la clave de root: solo lo leen Administradores y SYSTEM.
function Guardar-Privado([string] $ruta, [string] $contenido) {
  Set-Content -Path $ruta -Value $contenido -Encoding ascii
  icacls $ruta /inheritance:r /grant:r "Administrators:F" "SYSTEM:F" | Out-Null
}

$bin = Join-Path $Carpeta "bin"
$rootCnf = Join-Path $Carpeta "root.cnf"

# ───── 1. Visual C++ (MySQL lo necesita) ─────
if (-not (Test-Path "$env:windir\System32\vcruntime140_1.dll")) {
  Write-Host "Instalando Visual C++ Redistributable..." -ForegroundColor Cyan
  $vc = "$env:TEMP\vc_redist.x64.exe"
  Invoke-WebRequest "https://aka.ms/vs/17/release/vc_redist.x64.exe" -OutFile $vc
  Start-Process $vc -ArgumentList "/install", "/quiet", "/norestart" -Wait
}

# ───── 2. Descargar e instalar MySQL ─────
if (-not (Test-Path "$bin\mysqld.exe")) {
  Write-Host "Descargando MySQL $Version (unos 280 MB)..." -ForegroundColor Cyan
  $zip = "$env:TEMP\mysql-$Version.zip"
  $url = "https://cdn.mysql.com/Downloads/MySQL-8.4/mysql-$Version-winx64.zip"
  Invoke-WebRequest $url -OutFile $zip
  $md5 = (Invoke-WebRequest "$url.md5" -UseBasicParsing).Content.Split(" ")[0].Trim()
  if ((Get-FileHash $zip -Algorithm MD5).Hash -ne $md5.ToUpper()) { throw "La descarga de MySQL está dañada (MD5 no coincide). Vuelve a ejecutar." }
  $tmp = "$env:TEMP\mysql-extraer"
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  & "$env:windir\System32\tar.exe" -xf $zip -C (New-Item -ItemType Directory -Force $tmp).FullName
  Move-Item (Get-ChildItem $tmp -Directory | Select-Object -First 1).FullName $Carpeta
}

# ───── 3. Configuración de bajo consumo ─────
$ini = Join-Path $Carpeta "my.ini"
@"
[mysqld]
basedir=$($Carpeta -replace '\\','/')
datadir=$($Datos -replace '\\','/')
port=$Puerto
bind-address=127.0.0.1
mysqlx=OFF
character-set-server=utf8mb4
collation-server=utf8mb4_0900_ai_ci
default-time-zone='+00:00'
max_allowed_packet=64M
# Poca memoria: la instancia comparte 2 GB con IIS y otros sitios.
innodb_buffer_pool_size=128M
innodb_log_buffer_size=8M
performance_schema=OFF
max_connections=40
table_open_cache=400
tmp_table_size=16M
max_heap_table_size=16M
key_buffer_size=8M
skip-name-resolve
"@ | Set-Content -Path $ini -Encoding ascii

# ───── 4. Inicializar datos y servicio de Windows ─────
if (-not (Test-Path (Join-Path $Datos "mysql"))) {
  Write-Host "Inicializando la base de datos..." -ForegroundColor Cyan
  & "$bin\mysqld.exe" --defaults-file="$ini" --initialize-insecure --console 2>&1 | Out-Null
}
if (-not (Get-Service $Servicio -ErrorAction SilentlyContinue)) {
  & "$bin\mysqld.exe" --install $Servicio --defaults-file="$ini" | Out-Null
  Set-Service $Servicio -StartupType Automatic
}
Start-Service $Servicio
Start-Sleep -Seconds 5

# Clave de root: se genera la primera vez y queda en root.cnf (solo administradores).
if (-not (Test-Path $rootCnf)) {
  $claveRoot = Nueva-Clave
  & "$bin\mysql.exe" -u root --port=$Puerto -e "ALTER USER 'root'@'localhost' IDENTIFIED BY '$claveRoot';"
  Guardar-Privado $rootCnf "[client]`r`nuser=root`r`npassword=$claveRoot`r`nhost=127.0.0.1`r`nport=$Puerto`r`n"
}
$mysql = { param([string] $sql) & "$bin\mysql.exe" --defaults-extra-file="$rootCnf" -e $sql }

# ───── 5. Esquema y usuario de la aplicación ─────
# "source" lee el archivo directo en UTF-8 (pasarlo por la tubería de PowerShell 5.1 dañaría las tildes).
& "$bin\mysql.exe" --defaults-extra-file="$rootCnf" --default-character-set=utf8mb4 -e "source $($esquema -replace '\\', '/')"
if ($LASTEXITCODE -ne 0) { throw "No se pudo aplicar esquema.sql." }
$appCnf = Join-Path $Carpeta "app.txt"
if (-not (Test-Path $appCnf)) {
  $claveApp = Nueva-Clave
  & $mysql "CREATE USER IF NOT EXISTS 'odontoclinic'@'localhost' IDENTIFIED BY '$claveApp'; ALTER USER 'odontoclinic'@'localhost' IDENTIFIED BY '$claveApp'; GRANT SELECT, INSERT, UPDATE, DELETE ON odontoclinic.* TO 'odontoclinic'@'localhost'; CREATE USER IF NOT EXISTS 'odontoclinic'@'127.0.0.1' IDENTIFIED BY '$claveApp'; ALTER USER 'odontoclinic'@'127.0.0.1' IDENTIFIED BY '$claveApp'; GRANT SELECT, INSERT, UPDATE, DELETE ON odontoclinic.* TO 'odontoclinic'@'127.0.0.1'; FLUSH PRIVILEGES;"
  Guardar-Privado $appCnf "Server=127.0.0.1;Port=$Puerto;Database=odontoclinic;User=odontoclinic;Password=$claveApp;SslMode=Disabled;CharSet=utf8mb4"
}

# ───── 6. Respaldo diario ─────
New-Item -ItemType Directory -Force $Respaldos | Out-Null
$script = Join-Path $Carpeta "respaldo.ps1"
@"
`$archivo = Join-Path '$Respaldos' ("odontoclinic-" + (Get-Date -Format 'yyyyMMdd-HHmm') + ".sql")
& '$bin\mysqldump.exe' --defaults-extra-file='$rootCnf' --single-transaction --routines --hex-blob --default-character-set=utf8mb4 --databases odontoclinic --result-file=`"`$archivo`"
Compress-Archive -Path `$archivo -DestinationPath "`$archivo.zip" -Force
Remove-Item `$archivo
Get-ChildItem '$Respaldos' -Filter *.zip | Where-Object { `$_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item
"@ | Set-Content -Path $script -Encoding UTF8
$accion = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$script`""
$cuando = New-ScheduledTaskTrigger -Daily -At 2am
Register-ScheduledTask -TaskName "OdontoClinic respaldo MySQL" -Action $accion -Trigger $cuando -User "SYSTEM" -RunLevel Highest -Force | Out-Null

# ───── Resumen ─────
$memoria = (Get-Process mysqld -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum / 1MB
Write-Host ""
Write-Host "MySQL listo (servicio $Servicio, puerto $Puerto, solo local). Usa unos $([int]$memoria) MB de RAM." -ForegroundColor Green
Write-Host "Respaldo diario a las 2:00 en $Respaldos (14 días). Para uno ahora: & '$script'" -ForegroundColor Green
Write-Host ""
Write-Host "Cadena de conexión para la API (ConnectionStrings:MySql en appsettings.Production.json):" -ForegroundColor Yellow
Get-Content $appCnf
Write-Host "(Queda guardada en $appCnf, solo visible para administradores.)" -ForegroundColor Yellow
