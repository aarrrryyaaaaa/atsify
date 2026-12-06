# Tahap 1 — Konsep Aplikasi, Matriks Contek & Modifikasi GitHub, dan Arsitektur Rust Lintas Platform

---

## 1. Matriks Riset GitHub: Contek & Modifikasi

Berdasarkan penelusuran repositori *open-source* yang relevan, berikut referensi terbaik beserta bagian yang diadopsi secara arsitektural, modifikasi khas **Atsify**, serta batasan lisensinya:

| Referensi GitHub | Stack & Lisensi | Apa yang Dicontek (Ide / Pola) | Modifikasi Khas **Atsify** |
|---|---|---|---|
| **`McanKul/offpdf`** | Tauri v2 + React/TS + Rust (`MIT`) | Arsitektur Tauri v2 murni *offline* untuk alat PDF lokal dengan komunikasi IPC Rust yang cepat tanpa telemetri. | Memperluas target dari sekadar Desktop menjadi **3 platform sekaligus** (Windows MSIX, Android AAB, & Web PWA) memakai `atsify-core` bersama. |
| **`maxgfr/pdfvault`** | Rust → WASM + Web (`Open Source`) | Kompilasi engine PDF/gambar Rust ke WebAssembly + aturan *Content Security Policy* (CSP) ketat yang memblokir koneksi keluar. | Menggabungkan engine WASM dengan **Local Signature Vault** (menyimpan banyak variasi TTD/paraf/stempel milik pengguna di perangkat). |
| **`developer0hye/office2pdf`** | Pure Rust + WASM (`Open Source`) | Konversi `DOCX`, `XLSX`, dan `PPTX` ke PDF langsung di Rust/WASM tanpa butuh LibreOffice atau *headless browser*. | Memakai jalur konversi Office → PDF di dalam memori sehingga **dokumen Word/Excel/PPT bisa langsung masuk kanvas E-Sign** seperti uSign tanpa prakonversi manual! |
| **`gastongouron/ironpress`** | Pure Rust / WASM | Rendering HTML & Markdown ke PDF langsung di Rust tanpa memanggil Chromium. | Menjadikan file catatan `.md` dan `.html` bisa langsung diubah ke PDF lalu ditandatangani dalam satu alur. |
| **`storytold/pdfcraft`** | Pure Rust | Struktur manipulasi halaman PDF berkinerja tinggi (baca, atur ulang halaman, gabung, pisah, proteksi). | Dipadukan ke modul **Page Composer** sebelum proses *signing* (pengguna bisa menghapus/memutar halaman dulu sebelum menaruh TTD). |
| **`VERT-sh/VERT`** | Svelte/TS + WASM (`AGPL-3.0`) | Pengalaman pengguna (*UX*) konversi 250+ format langsung di perangkat dengan antrean batch, deteksi ekstensi otomatis, dan progres instan. | **Penting (Kepatuhan Lisensi):** `VERT` berlisensi `AGPL-3.0` (copyleft ketat). Kita **tidak menyalin kode VERT**, melainkan hanya mempelajari alur UX konversi lokalnya dan menulis seluruh kode **Rust + React** dari nol agar bebas dirilis secara tertutup/komersial di Store. |
| **`BentoPDF` & `Stirling-PDF`** | Client-side WASM / Self-hosted | Alur *visual form-filling*, menggambar/mengunggah TTD, dan opsi tanda tangan kriptografis X.509. | Dibandingkan *Stirling-PDF* yang butuh container server/Docker, **Atsify** menjalankan *visual signing* + opsional sertifikat PFX/PKCS#12 lokal **100% tanpa server/database**. |

---

## 2. Arsitektur Monorepo Shared Rust Core

Satu inti logika **Rust** menghidupi tiga platform secara konsisten tanpa duplikasi kode pemrosesan dokumen:

```text
atsify/
├── crates/
│   ├── atsify-core/          # Pure Rust: E-Sign placement, PDF flatten, SHA-256 audit,
│   │                         # local AES-256-GCM vault codec, office/image/text converters
│   └── atsify-wasm/          # Binding wasm-bindgen untuk PWA Browser Worker
├── apps/
│   ├── app/                  # Aplikasi Utama (React + TypeScript + Vite)
│   │   ├── src/              # UI Jajaran Genjang Terang Analog + Signature Pad + Canvas E-Sign
│   │   ├── src/platform/     # Adapter abstraksi: Tauri IPC vs WASM Worker + OPFS/IndexedDB
│   │   └── src-tauri/        # Shell Native Windows (WebView2 -> MSIX) & Android (NDK -> AAB)
│   ├── landing/              # Tahap 2: Website / Landing Page React brand Atsify
│   └── video/                # Tahap 3: Proyek Remotion iklan video produk Atsify
├── branding/                 # Tahap 0: Logo kit Atsify Nib & Panduan Brand
└── docs/                     # Roadmap, Arsitektur, & Design System
```

### Mengapa Pola `PlatformAdapter` Ini Penting (Best Practice 20 Tahun)
UI React tidak pernah memanggil API OS atau WASM secara langsung. Seluruh operasi melewati satu antarmuka `AtsifyEngine`:
- **Saat berjalan di Web PWA:** `WasmPlatformAdapter` memuat Web Worker berisi `atsify-wasm` (+ `ffmpeg.wasm` opsional untuk media berat) dan menyimpan data ke **IndexedDB + Origin Private File System (OPFS)**.
- **Saat berjalan di Windows & Android (Tauri v2):** `TauriPlatformAdapter` memanggil perintah IPC `#[tauri::command]` ke *native binary* `atsify-core` multi-thread (SIMD/Rayon penuh) serta mengakses sistem file asli OS.

---

## 3. Penyimpanan 100% Lokal Tanpa Database Server (`Zero-Database Vault`)

Setiap pengguna memiliki **Signature Vault** yang tersimpan eksklusif di perangkatnya sendiri:

1. **Jenis Aset Tanda Tangan yang Disimpan:**
   - **Goresan Pena (*Vector Stroke*):** Disimpan sebagai koordinat kurva Bézier (SVG path) sehingga tajam di pembesaran apa pun + versi *raster* transparan.
   - **Upload Gambar / Stempel:** PNG/WEBP/SVG dengan fitur pembersihan latar belakang otomatis (*background threshold knockout*) di Rust agar foto tanda tangan di kertas putih langsung menjadi transparan!
   - **Paraf / Inisial & Stempel Tanggal/Nama:** Template teks dinamis yang siap ditempel sekali klik.
2. **Mekanisme Penyimpanan Per-Platform:**
   - **PWA Web:** `IndexedDB` (metadata & daftar TTD) + `OPFS` (file besar & cache kerja).
   - **Windows:** `%LOCALAPPDATA%\Atsify\vault\` (terenkripsi lokal).
   - **Android:** `Context.getFilesDir()/vault/` (terisolasi dalam sandbox privat aplikasi Android).
3. **Keamanan & Portabilitas Antar-Perangkat (Tetap Tanpa Server):**
   - Pengguna dapat mengunci brankas TTD dengan **PIN / Passphrase lokal** (key derivation `Argon2id` + enkripsi `AES-256-GCM` di `atsify-core`).
   - Tersedia fitur **Ekspor / Impor `.atsify-vault`**: satu file terenkripsi yang bisa dipindahkan sendiri oleh pengguna (misalnya dari HP Android ke laptop Windows lewat kabel/AirDrop/email pribadi) tanpa membutuhkan akun atau database cloud.

---

## 4. Alur Fitur Inti 1 — Universal E-Sign (Ala uSign, Lebih Luas)

Tidak terbatas hanya pada PDF — pengguna bisa memasukkan **segala macam file** ke kanvas penandatanganan:

1. **Auto-Normalize Pipeline:**
   - `PDF` → render halaman beresolusi tinggi (`pdfium` / pure-Rust renderer + PDF.js fallback terisolasi di worker).
   - `DOCX / XLSX / PPTX` → otomatis dikonversi lokal menjadi halaman PDF siap tanda tangan melalui `office2pdf` (Rust/WASM).
   - `MD / HTML / TXT` → dikonversi otomatis menjadi PDF berlayout rapi melalui `ironpress` / layout engine.
   - `PNG / JPG / WEBP / TIFF` → langsung masuk sebagai kanvas halaman gambar.
2. **Kanvas Tata Letak Tanda Tangan:**
   - Drag, resize proporsional, putar (*rotate*), duplikasi ke semua halaman (*Apply to all pages*), dan garis bantu presisi (*snap guides*).
   - Panel kanan menampilkan koleksi TTD milik pengguna; tinggal klik atau tarik ke posisi dokumen.
3. **Finalisasi & Integritas Dokumen:**
   - Mode standar: *Flatten* vektor/gambar tanda tangan ke dalam struktur PDF/PNG baru (tidak bisa digeser penerima).
   - Mode verifikasi opsional: menyematkan **stempel waktu lokal + SHA-256 checksum** atau **tanda tangan kriptografis PKCS#12 (`.p12`/`.pfx`)** lokal milik pengguna.

---

## 5. Alur Fitur Inti 2 — Universal File Converter (Rust + WASM)

Pengelompokan mesin konversi berdasarkan kebutuhan ukuran paket dan kecepatan perangkat:

| Kategori Format | Jalur Konversi | Mesin Eksekusi | Target Dukungan |
|---|---|---|---|
| **Dokumen** | `DOCX, XLSX, PPTX, MD, HTML, TXT, CSV, JSON, YAML, XML ↔ PDF / DOCX / HTML / MD / TXT / CSV / JSON` | 100% Pure Rust (`atsify-core` & WASM) | Windows, Android, PWA |
| **Gambar** | `PNG, JPG, WEBP, AVIF, BMP, TIFF, ICO, SVG ↔ PNG, JPG, WEBP, PDF, ICO` | Rust `image` + `resvg` crate (WASM & Native) | Windows, Android, PWA |
| **Audio & Video** | `MP4, WEBM, MKV, MOV, GIF, MP3, WAV, OGG, FLAC, AAC` | Windows/Android: bundled/system FFmpeg CLI & native codec; PWA: lazy-loaded `ffmpeg.wasm` (hanya diunduh ke cache saat fitur media dipakai) | Windows, Android, PWA |
| **Arsip** | `ZIP, TAR, GZ ↔ ekstrak / kemas ulang / konversi` | Pure Rust `zip` + `flate2` + `tar` crate | Windows, Android, PWA |

> **Keputusan Rekayasa Senior:** Di Android dan PWA, mesin media berat (`ffmpeg.wasm`) **tidak dimuat di awal** (*on-demand worker loading*) agar ukuran awal aplikasi tetap ramping (< 15 MB untuk shell Tauri / < 3 MB initial load untuk PWA) dan hemat baterai.
