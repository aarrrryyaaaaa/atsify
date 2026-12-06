# Panduan Rilis Android & Pencarian Google Play Store (`v1.2.0`) — Atsify

## 1. Otomatisasi Build `.aab` & `.apk` 100% Gratis (GitHub Actions)
Karena repositori publik `aarrrryyaaaaa/atsify` berlisensi terbuka **Apache-2.0**, workflow [`.github/workflows/store-packages.yml`](../../.github/workflows/store-packages.yml) membangun paket Android (`.apk` dan `.aab` siap Play Store) serta `.msix` Windows secara **100% gratis** di server GitHub tanpa perlu menginstal Android Studio 15 GB di laptop Anda:
- Buka tab **Actions → Build Android (APK/AAB) & Windows MSIX → Run workflow** di GitHub, atau dorong tag rilis `v*`.
- Selain paket native Tauri Android, Anda juga dapat membungkus URL Vercel (`https://atsify-pink.vercel.app/app/`) menjadi **Trusted Web Activity (`.aab`)** gratis melalui `https://www.pwabuilder.com` menggunakan berkas verifikasi `/.well-known/assetlinks.json`.

## 2. Catatan Penting Biaya Resmi Google Play vs Distribusi Android Gratis ($0)
- **Google Play Console Resmi (`https://play.google.com/console`):** Google memberlakukan biaya registrasi akun developer satu kali sebesar **\$25 USD** secara global (tidak ada kupon/jalur resmi \$0 dari Google untuk akun Play Console baru, kecuali Anda sudah memiliki akun Play Console aktif).
- **Alternatif Toko Aplikasi Android 100% Gratis (\$0):**
  1. **F-Droid / IzzyOnDroid:** Karena Atsify kini berlisensi resmi **Apache-2.0**, aplikasi memenuhi syarat masuk direktori F-Droid / IzzyOnDroid secara **100% gratis**.
  2. **Instalasi PWA Langsung dari Chrome Android (`Add to Home Screen / Install App`)** pada URL Vercel `https://atsify-pink.vercel.app/app/`.
  3. **Unduhan `.apk` Langsung di GitHub Releases.**

## 3. Optimasi Pencarian Play Store (ASO) Agar Mudah Dicari
Saat mengunggah `.aab` ke Google Play Console, gunakan metadata teroptimasi berikut agar muncul di pencarian kata kunci populer Indonesia & global:
- **App Name (maks 30 karakter):** `Atsify: E-Sign & Konversi PDF`
- **Short Description (maks 80 karakter):** `Tanda tangan dokumen PDF, hapus latar TTD otomatis, & konversi berkas/IPYNB.`
- **Full Description (kata kunci terindeks alami):**
  > Atsify adalah aplikasi tanda tangan digital (E-Sign) dan konversi berkas serbaguna untuk produktivitas harian.
  >
  > Fitur Utama Atsify:
  > - Tanda Tangan Dokumen Multi-Berkas: Buka PDF, DOCX, XLSX, PPTX, IPYNB, dan gambar sekaligus dalam daftar Menunggu dan Selesai.
  > - Hapus Background Tanda Tangan Otomatis: Impor foto tanda tangan kertas atau PDF dan ubah otomatis menjadi PNG transparan.
  > - Konversi Berkas & Jupyter Notebook: Ubah format bolak-balik IPYNB ke HTML/PDF, DOCX ke PDF, XLSX ke CSV, gambar PNG/JPG/WEBP/SVG, dan arsip ZIP.
  > - Kirim Cepat ke Aplikasi Pesan: Bagikan dokumen tertandatangani dengan template judul otomatis ke Email, Telegram, dan aplikasi berbagi lainnya.
  > - Riwayat Tersimpan di Perangkat: Seluruh dokumen dan brankas tanda tangan tersimpan di perangkat Anda tanpa biaya langganan.
- **App Category:** `Productivity`
- **Tags:** `Productivity`, `PDF`, `Document Scanner`, `Office`, `File Manager`
- **Data Safety:** Pilih **No, my app does not collect or share any of the required user data types** (seluruh pemrosesan dokumen berlangsung di perangkat pengguna).
- **Privacy Policy URL:** `https://atsify-pink.vercel.app/privacy.html`
