# Panduan Rilis Google Play Store (`.aab`) — Atsify

## 1. Status Saat Ini & Langkah Build `.aab`
Shell Tauri v2 (`apps/app/src-tauri`) dan seluruh ukuran mipmap Android (`ic_launcher.png` & `ic_launcher_foreground.png`) sudah dihasilkan.
Untuk membangun file `.aab` siap unggah ke Google Play Console, jalankan skrip otomatis [setup-and-build-aab.ps1](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/deploy/google-play/setup-and-build-aab.ps1) setelah **Android Studio (SDK 34 + NDK)** terpasang.

## 2. Pengisian Data Safety Google Play Console
Karena Atsify berjalan **100% lokal tanpa server/database**, isi formulir *Data Safety* sebagai berikut:
- **Does your app collect or share any of the required user data types?** → **No**
- **Is all of the user data collected by your app encrypted in transit?** → *(Tidak berlaku / tidak ada transmisi data)*
- **Do you provide a way for users to request that their data is deleted?** → *(Tidak berlaku; seluruh data & tanda tangan berada di perangkat pengguna dan terhapus saat uninstall atau tombol Hapus)*

## 3. Store Listing Assets
- **App Name:** `Atsify — E-Sign & File Converter`
- **Short Description (≤ 80 char):** `TTD digital & konversi berbagai file 100% lokal di perangkat tanpa database.`
- **App Icon (512×512):** `branding/final/exports/symbol/atsify-symbol-app-icon-512.png`
- **Promo Video:** Unggah `apps/video/out/atsify-promo-16x9.mp4` ke YouTube (unlisted/public) dan tempelkan link-nya ke kolom *Video* Play Console (atau pakai `atsify-promo-9x16.mp4` untuk materi Reels/Shorts).
- **Privacy Policy URL:** `https://<domain-anda>/privacy.html` (file sumber tersedia di `apps/landing/public/privacy.html`).
