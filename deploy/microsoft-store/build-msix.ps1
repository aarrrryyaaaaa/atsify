param(
  [string]$PublisherCN = "CN=AryaToniSaputra",
  [string]$Version = "0.1.0.0",
  [string]$PfxPath = "",
  [string]$PfxPassword = ""
)

$ErrorActionPreference = "Stop"

$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$ExePath = Join-Path $Root "target\release\app.exe"
$IconsDir = Join-Path $Root "apps\app\src-tauri\icons"
$StageDir = Join-Path $PSScriptRoot "stage"
$OutMsix = Join-Path $PSScriptRoot ("Atsify_{0}_x64.msix" -f $Version)

if (-not (Test-Path $ExePath)) {
  throw "Binary tidak ditemukan: $ExePath. Jalankan 'npx tauri build' terlebih dahulu."
}

# Temukan Windows SDK makeappx.exe & signtool.exe
$SdkBinRoot = "${env:ProgramFiles(x86)}\Windows Kits\10\bin"
$MakeAppx = Get-ChildItem -Path $SdkBinRoot -Filter "makeappx.exe" -Recurse -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -match "\\x64\\" } |
  Sort-Object FullName -Descending |
  Select-Object -First 1 -ExpandProperty FullName

if (-not $MakeAppx) {
  throw "makeappx.exe tidak ditemukan di $SdkBinRoot. Pastikan Windows 10/11 SDK terpasang."
}

if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
$AssetsDir = Join-Path $StageDir "Assets"
New-Item -ItemType Directory -Force $AssetsDir | Out-Null

Copy-Item $ExePath (Join-Path $StageDir "Atsify.exe") -Force
Copy-Item (Join-Path $IconsDir "StoreLogo.png") $AssetsDir -Force
Copy-Item (Join-Path $IconsDir "Square44x44Logo.png") $AssetsDir -Force
Copy-Item (Join-Path $IconsDir "Square71x71Logo.png") $AssetsDir -Force
Copy-Item (Join-Path $IconsDir "Square150x150Logo.png") $AssetsDir -Force
Copy-Item (Join-Path $IconsDir "Square310x310Logo.png") $AssetsDir -Force
# Buat Square310x150Logo.png jika belum tersedia (salin dari Square150x150Logo)
$WideSrc = Join-Path $IconsDir "Square310x150Logo.png"
if (Test-Path $WideSrc) {
  Copy-Item $WideSrc (Join-Path $AssetsDir "Square310x150Logo.png") -Force
} else {
  Copy-Item (Join-Path $IconsDir "Square150x150Logo.png") (Join-Path $AssetsDir "Square310x150Logo.png") -Force
}

$ManifestText = Get-Content (Join-Path $PSScriptRoot "AppxManifest.template.xml") -Raw
$ManifestText = $ManifestText.Replace('Publisher="CN=AryaToniSaputra"', "Publisher=`"$PublisherCN`"")
$ManifestText = $ManifestText.Replace('Version="0.1.0.0"', "Version=`"$Version`"")
Set-Content -Path (Join-Path $StageDir "AppxManifest.xml") -Value $ManifestText -Encoding UTF8

& $MakeAppx pack /o /d $StageDir /p $OutMsix
if ($LASTEXITCODE -ne 0) { throw "makeappx pack gagal ($LASTEXITCODE)." }

if ($PfxPath) {
  $SignTool = Get-ChildItem -Path $SdkBinRoot -Filter "signtool.exe" -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -match "\\x64\\" } |
    Sort-Object FullName -Descending |
    Select-Object -First 1 -ExpandProperty FullName
  if (-not $SignTool) { throw "signtool.exe tidak ditemukan." }
  if ($PfxPassword) {
    & $SignTool sign /fd SHA256 /f $PfxPath /p $PfxPassword $OutMsix
  } else {
    & $SignTool sign /fd SHA256 /f $PfxPath $OutMsix
  }
  if ($LASTEXITCODE -ne 0) { throw "signtool gagal ($LASTEXITCODE)." }
}

Write-Host "MSIX berhasil dibuat: $OutMsix"
