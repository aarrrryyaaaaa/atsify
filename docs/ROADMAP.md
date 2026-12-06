# Atsify — Master Task List & Engineering Roadmap (Tahap 0 – Tahap 4)

> **Prinsip Utama:** 100% *Local-First* (tanpa database/server), mesin pemrosesan **Rust + WebAssembly (WASM)**, lintas platform (**Windows + Android + Web PWA**), serta identitas visual **Light-Only Analogous Warm Parallelogram** (bebas *AI slop*, tanpa warna gelap, tanpa warna berlawanan, dan `border-radius: 0` dengan bentuk **jajaran genjang panjang**).

---

## Status Toolchain Lingkungan Kerja Saat Ini
| Komponen | Status | Catatan |
|---|---|---|
| **Git** (`2.54.0`) | Siap | Sudah terpasang |
| **Node.js** (`v26.3.1`) & **npm** (`11.16.0`) | Siap | Siap untuk React Landing Page, PWA UI, & Remotion Video |
| **Python** (`3.12`) & **FFmpeg** | Siap | Sudah terpasang untuk utilitas & render media |
| **Rust** (`rustup`, `rustc 1.100.1`, `cargo 1.100.1`, `wasm-pack 0.15.1`) | Siap | Terpasang + target `wasm32-unknown-unknown` & MSVC Build Tools 2022 |
| **Android SDK / NDK + JDK 17** | Perlu diinstal | Dibutuhkan pada Tahap 1C/Tahap 4 untuk target Google Play (`.aab`) |
| **Windows MSIX / WinApp SDK** | Perlu diinstal | Dibutuhkan pada Tahap 4 untuk target Microsoft Store (`.msix`) |

> **Catatan Path Windows (`&`):** Karena folder kerja saat ini bernama `APP Esign & convert file`, skrip `npm`/`cmd.exe` dijalankan melalui drive virtual `subst A: "C:\Users\KRAVEN\Documents\ITSB\Project\APP Esign & convert file"`.

---

## Tahap 0 — Identitas & Logo Brand *(SELESAI)*
- [x] Penentuan nama brand dengan unsur inisial pemilik (**ATS** — Arya Toni Saputra): **Atsify**
- [x] Pembuatan konsep & *full logo kit* **Atsify Nib** (`Forge Vermilion #D94F2A` + `Obsidian Ink #14181F`)
- [x] Ekspor master vektor SVG, *favicon* (`16/32/48 px`, `.ico`, `site.webmanifest`), ikon aplikasi (`512/1024 px`), dan dokumen [BRAND-GUIDELINES.md](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/branding/final/BRAND-GUIDELINES.md)

---

## Tahap 1 — Riset GitHub, Konsep Arsitektur, Design System, & Fondasi Aplikasi Rust

### 1A. Riset, Contek & Modifikasi + Lock Arsitektur *(SELESAI DI DOKUMEN INI)*
- [x] Searching & audit proyek *open-source* GitHub relevan (`McanKul/offpdf`, `maxgfr/pdfvault`, `developer0hye/office2pdf`, `gastongouron/ironpress`, `storytold/pdfcraft`, `VERT-sh/VERT`, `BentoPDF`, `Stirling-PDF`)
- [x] Menyusun matriks **Contek & Modifikasi** beserta pagar kepatuhan lisensi (`MIT`/`Apache-2.0` vs *study-only* untuk `AGPL-3.0`) → lihat [TAHAP-1-CONCEPT-AND-ARCHITECTURE.md](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/docs/TAHAP-1-CONCEPT-AND-ARCHITECTURE.md)
- [x] Merancang arsitektur monorepo *shared core* **Rust** (`atsify-core` → `atsify-wasm` untuk PWA & `src-tauri` untuk Windows/Android) + penyimpanan **100% lokal tanpa database**
- [x] Mengunci **Design System Anti-AI-Slop**: Light-only, Analogous Warm Harmony, `border-radius: 0`, dan geometri **Jajaran Genjang Panjang** → lihat [DESIGN-SYSTEM.md](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/docs/DESIGN-SYSTEM.md)

### 1B. Setup Toolchain & Implementasi Core MVP Aplikasi Atsify *(SELESAI)*
- [x] Instalasi `rustup`, target `wasm32-unknown-unknown`, `wasm-pack`, MSVC Build Tools 2022, dan `tauri-cli` (`v2`)
- [x] Inisialisasi monorepo (`crates/atsify-core`, `crates/atsify-wasm`, `apps/app`, `apps/app/src-tauri`)
- [x] Implementasi **Local Signature Vault** (kanvas TTD kuadratik halus, upload gambar + `knockout_background` otomatis, generator paraf, simpan lokal di IndexedDB + ekspor/impor `.atsify-vault` terenkripsi Argon2id + AES-256-GCM)
- [x] Implementasi **E-Sign Canvas MVP** (impor PDF/PNG/JPG/WEBP + dokumen contoh → drag, resize, rotasi, terapkan ke semua halaman → flatten ke PDF + stempel SHA-256 lokal)
- [x] Implementasi **Universal File Converter MVP** berbasis Rust/WASM (Gambar `PNG/JPG/WEBP/BMP/TIFF/ICO/GIF/SVG`, Dokumen/Data `CSV/JSON/YAML/MD/HTML/TXT/PDF`, & Arsip `ZIP` dengan batch queue)
- [x] Konfigurasi PWA (`vite-plugin-pwa`, offline precache, CSP ketat tanpa outbound request, manifest & ikon dari `branding/final/exports/symbol/`) dan shell Tauri v2 Windows (`.exe` NSIS / `.msi`)

### 1C. Ekspansi Engine & Optimasi *(Berikutnya sebelum/bersamaan Store Release)*
- [ ] Dukungan konversi & pratinjau Office → PDF (`office2pdf` untuk `DOCX/XLSX/PPTX`) langsung masuk kanvas E-Sign
- [ ] Dukungan konversi Audio & Video (FFmpeg native di Windows/Android + *lazy-loaded* `ffmpeg.wasm` di PWA)
- [ ] Penanganan metadata `/Rotate` pada halaman PDF berotasi saat penandatanganan
- [ ] Penandatanganan kriptografis PKCS#12 (`.p12`/`.pfx`) lokal opsional
- [ ] Code-splitting chunk utama JS (`698 KB`) untuk mempercepat initial load
- [ ] Inisialisasi target Android (`cargo tauri android init`) & konfigurasi Adaptive Icon

---

## Tahap 2 — Landing Page Brand `Atsify` (React Stack + `oso95/scroll-world`) *(SELESAI BUILD)*
- [x] Clone skill `oso95/scroll-world` ke `.agents/skills/scroll-world` & buat generator video kamera 3D *all-intra* (`apps/landing/scripts/generate_scroll_videos.py`) → `flight-01..03.mp4` + `still-01..03.png`
- [x] Setup proyek `apps/landing` dengan **React + TypeScript + Vite**
- [x] Terapkan 100% token warna & komponen **Jajaran Genjang Panjang** dari [DESIGN-SYSTEM.md](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/docs/DESIGN-SYSTEM.md) (nol warna gelap, nol warna kontras/berlawanan, nol `border-radius`) termasuk unlayered override terhadap default `@layer sw`
- [x] Bangun halaman utama berstruktur editorial Swiss-Constructivist:
  - Header & rute navigasi jajaran genjang + scroll-scrubbed 3D drafting flight (`ScrollWorldHero.tsx`)
  - Demo interaktif mini kanvas TTD & Matriks Konverter Rust + WASM (`InteractiveShowcase.tsx`)
  - Seksi jaminan **100% Local-First / Zero Database**, seksi unduhan multi-platform, serta [privacy.html](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/apps/landing/public/privacy.html)
- [ ] Audit Lighthouse & uji interaktif browser desktop/mobile di Chrome dengan *remote debugging* aktif

---

## Tahap 3 — Iklan Video Produk `Atsify` (GitHub Product Video Skill + Remotion) *(SELESAI)*
- [x] Clone skill video produk dari GitHub (`remotion-dev/skills` & `memex-lab/product-launch-video-skill`) ke `.agents/skills/`
- [x] Susun storyboard 30 detik di [VIDEO-STORYBOARD.md](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/docs/VIDEO-STORYBOARD.md) & setup proyek `apps/video` berbasis **Remotion**
- [x] Terapkan 100% palet Terang Analog & geometri jajaran genjang pada seluruh 5 adegan (`AtsifyPromo.tsx`)
- [x] Render & verifikasi visual master **16:9 (`1920x1080` MP4)** (`atsify-promo-16x9.mp4`) dan **9:16 (`1080x1920` MP4)** (`atsify-promo-9x16.mp4`) di `apps/video/out/`

---

## Tahap 4 — Packaging, Certification & Release Deployment (Store + Web) *(KIT SIAP / LOKAL BUILT)*

### 4A. Web PWA (`apps/app`) & Landing (`apps/landing`)
- [x] Build produksi Vite + `atsify-wasm` dilengkapi `_headers` & `vercel.json` (CSP ketat `connect-src 'self'`, `COOP/COEP`, MIME `application/wasm`, cache aset)
- [ ] Unggah `apps/app/dist/` & `apps/landing/dist/` ke Cloudflare Pages / Vercel

### 4B. Windows — Microsoft Store (`.msix`)
- [x] Build installer NSIS (`Atsify_0.1.0_x64-setup.exe`), MSI (`Atsify_0.1.0_x64_en-US.msi`), & paket **MSIX** (`deploy/microsoft-store/Atsify_0.1.0.0_x64.msix`) via Windows SDK `makeappx.exe`
- [x] Siapkan `AppxManifest.template.xml`, skrip otomatis `build-msix.ps1`, dan [STORE-SUBMISSION-GUIDE.md](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/deploy/microsoft-store/STORE-SUBMISSION-GUIDE.md)
- [ ] Jalankan Windows App Certification Kit (WACK), ganti `Publisher` dengan CN Partner Center Anda, lalu ajukan ke Microsoft Partner Center

### 4C. Android — Google Play Store (`.aab`)
- [x] Hasilkan aset ikon adaptif Android (`apps/app/src-tauri/icons/mipmap-*`), skrip otomasi [setup-and-build-aab.ps1](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/deploy/google-play/setup-and-build-aab.ps1), dan panduan [PLAY-STORE-LISTING-AND-DATA-SAFETY.md](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/deploy/google-play/PLAY-STORE-LISTING-AND-DATA-SAFETY.md)
- [ ] Pasang JDK 17 + Android Studio (SDK 34 & NDK), jalankan `setup-and-build-aab.ps1` untuk menghasilkan `.aab` tertandatangani, dan rilis ke Google Play Console
