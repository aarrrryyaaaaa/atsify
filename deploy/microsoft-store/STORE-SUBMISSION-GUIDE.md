# Panduan Rilis Microsoft Store (MSIX) — Atsify

## 1. Prasyarat Akun & Sertifikat
1. Daftarkan akun developer di **Microsoft Partner Center** dan reservasikan nama aplikasi **Atsify**.
2. Catat nilai **Package/Identity/Name** (mis. `ATS.Atsify`) dan **Package/Identity/Publisher** (`CN=...`) dari halaman *Product Identity* di Partner Center.

## 2. Build Paket `.msix`
Jalankan skrip [build-msix.ps1](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/deploy/microsoft-store/build-msix.ps1):
```powershell
.\deploy\microsoft-store\build-msix.ps1 -PublisherCN "CN=<PUBLISHER-ID-DARI-PARTNER-CENTER>" -Version "0.1.0.0"
```
*(Catatan: untuk upload langsung ke Microsoft Store, Microsoft menandatangani ulang paket MSIX secara otomatis. Untuk sideload lokal sebelum masuk Store, sertakan `-PfxPath` self-signed.)*

## 3. Verifikasi WACK (Windows App Certification Kit)
- Buka **Windows App Cert Kit** (dari Windows SDK), pilih *Validate Store App*, arahkan ke `Atsify_0.1.0.0_x64.msix`, dan pastikan status akhir **PASSED**.

## 4. Pengisian Partner Center Submission
- **App Type:** Windows 10/11 Desktop (`.msix`).
- **Restricted Capability (`runFullTrust`):** Berikan penjelasan sertifikasi berikut di kolom *Notes for certification*:
  > *"Atsify is a 100% local offline E-Sign and file conversion desktop application built with Rust + Tauri v2 (WebView2). `runFullTrust` is required only to invoke native OS file save/open dialogs and write user-signed PDFs or converted files to user-selected directories. Zero telemetry or network upload occurs."*
- **Privacy Policy URL:** Arahkan ke halaman `/privacy.html` yang di-host dari `apps/landing/dist/privacy.html`.
- **Aset Promosi:** Gunakan video trailer 16:9 (`apps/video/out/atsify-promo-16x9.mp4`) dan ikon dari `branding/final/exports/symbol/`.
