param(
  [string]$KeystorePath = "",
  [string]$KeyAlias = "atsify-release"
)

$ErrorActionPreference = "Stop"

# 1. Cek prasyarat JDK 17 & Android SDK/NDK
$Java = Get-Command java -ErrorAction SilentlyContinue
if (-not $Java) {
  Write-Host "JDK 17 belum ditemukan. Menginstal Microsoft OpenJDK 17 via winget..."
  winget install --id Microsoft.OpenJDK.17 -e --accept-source-agreements --accept-package-agreements
}

if (-not $env:ANDROID_HOME -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) {
  $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
}
if (-not $env:ANDROID_HOME) {
  throw "ANDROID_HOME belum ditemukan. Pasang Android Studio + Android SDK Platform 34 & NDK (Side by Side) terlebih dahulu."
}

$env:Path = "$env:USERPROFILE\.cargo\bin;" + $env:Path
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
if (-not (Test-Path "A:\")) { subst A: $Root }

# 2. Tambah target Rust Android
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android

# 3. Inisialisasi proyek Android Tauri v2 jika belum ada
$AndroidDir = "A:\apps\app\src-tauri\gen\android"
Set-Location "A:\apps\app"
if (-not (Test-Path $AndroidDir)) {
  npx tauri android init
  if ($LASTEXITCODE -ne 0) { throw "tauri android init gagal." }
}

# 4. Build release Android App Bundle (.aab)
npx tauri android build --aab
if ($LASTEXITCODE -ne 0) { throw "tauri android build --aab gagal." }

Write-Host "Android App Bundle (.aab) selesai dibuat di apps/app/src-tauri/gen/android/app/build/outputs/bundle/"
if (-not $KeystorePath) {
  Write-Host "Catatan: Buat keystore rilis di luar repo Git dengan:"
  Write-Host "  keytool -genkey -v -keystore atsify-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias $KeyAlias"
}
