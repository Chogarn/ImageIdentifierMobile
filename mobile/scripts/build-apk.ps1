# Arma el APK para compartir, conectado al servidor publicado (.env.production).
#   powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1
# Compila una copia en C:\pi: desde la carpeta del proyecto las rutas superan los 250
# caracteres que aceptan las herramientas de Android en Windows, y falla.
# Al final pide la contrasena de la firma, que no se guarda en ningun lado.
param(
  [string]$Abis = 'arm64-v8a,armeabi-v7a,x86_64',
  [string]$Keystore = "$HOME\plant-identifier-firma\plant-identifier.jks",
  [switch]$SkipSign,
  [switch]$SignOnly
)
$ErrorActionPreference = 'Stop'
$source = Split-Path $PSScriptRoot
$work = 'C:\pi'
$unsigned = "$work\android\app\build\outputs\apk\release\app-release.apk"

function Assert-Ok($step) { if ($LASTEXITCODE -ne 0) { throw "Fallo: $step" } }

$jdk = Get-ChildItem "$HOME\.jdks" -Directory -Filter 'jdk-17*' | Select-Object -Last 1
if (-not $jdk) { throw "Falta Java 17 en $HOME\.jdks" }
$env:JAVA_HOME = $jdk.FullName
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"

if (-not $SignOnly) {
  # solo se borra C:\pi si la creo este script.
  if ((Test-Path $work) -and -not (Test-Path "$work\.build-apk")) { throw "$work ya existe y no es de este script" }
  New-Item -ItemType Directory -Force $work | Out-Null
  New-Item -ItemType File -Force "$work\.build-apk" | Out-Null
  robocopy $source $work /MIR /XD node_modules android .expo /XF .build-apk '.env*.local' /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw 'Fallo: copiar el proyecto' }

  Push-Location $work
  try {
    npm ci --no-audit --no-fund; Assert-Ok 'npm ci'
    npx expo prebuild --platform android --no-install --clean; Assert-Ok 'expo prebuild'
    Set-Location android
    .\gradlew.bat app:assembleRelease "-PreactNativeArchitectures=$Abis" --console=plain; Assert-Ok 'gradle'
  } finally { Pop-Location }
}

if ($SkipSign) { Write-Host "APK de prueba (sin tu firma): $unsigned"; exit 0 }

if (-not (Test-Path $Keystore)) { throw "No encuentro la firma en $Keystore" }
$version = (Get-Content "$source\app.json" -Raw -Encoding UTF8 | ConvertFrom-Json).expo.version
$out = "$(Split-Path $Keystore)\plant-identifier-$version.apk"
$apksigner = "$env:ANDROID_HOME\build-tools\36.0.0\apksigner.bat"
& $apksigner sign --ks $Keystore --ks-key-alias plant-identifier --out $out $unsigned; Assert-Ok 'firmar'
& $apksigner verify --print-certs $out; Assert-Ok 'verificar la firma'
Write-Host "Listo: $out"
