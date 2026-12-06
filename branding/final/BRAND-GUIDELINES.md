# Atsify — Panduan Penggunaan Logo

> Panduan ringkas penggunaan identitas visual **Atsify** untuk aplikasi Android, Windows desktop, Web PWA, dokumentasi, dan materi presentasi.

---

## 1. Konsep & Versi Logo
- **Ide utama**: Huruf **A** (*Atsify* / inisial **ATS — Arya Toni Saputra**) yang siluet dan ruang negatifnya sekaligus membentuk mata pena tanda tangan (*fountain nib*) — tegas, presisi, dan berkarakter *local-first*.
- **Versi utama**:
  - **Horizontal Lockup** (`atsify-horizontal-color.svg` / `atsify-horizontal-dark.svg`) — standar untuk header aplikasi, landing page, dan README.
  - **Stacked Lockup** (`atsify-stacked-color.svg`) — untuk layar splash, kartu profil, dan layout vertikal/kotak.
  - **Symbol Only** (`atsify-symbol-color.svg`) — untuk ikon aplikasi, avatar, watermark, dan *app launcher*.
  - **Wordmark Only** (`atsify-wordmark-color.svg`) — bila simbol sudah tampil berdekatan di area yang sama.
- **Khusus ukuran sangat kecil (16–32 px)**: Gunakan `atsify-symbol-small.svg` atau paket `favicon.ico` / `favicon-16.png` / `favicon-32.png` di folder `exports/symbol/`, karena celah pena dan lubang tengahnya sudah diperlebar agar tidak menggumpal.
- **Khusus latar gelap dalam 1 warna putih**: Gunakan `atsify-symbol-reversed.svg` (atau `*-white.svg`) yang sudah ditipiskan secara optis untuk mengompensasi efek pendar cahaya (*irradiation*).

---

## 2. Ruang Bebas (*Clear Space*)
Sisakan ruang kosong minimal sebesar **1× tinggi huruf kecil (`x-height`) wordmark** (atau **25% lebar simbol** bila simbol berdiri sendiri) di keempat sisi logo. Jangan menempelkan teks, tombol, atau tepi bingkai ke dalam zona ini.

---

## 3. Ukuran Minimum
| Versi | Layar (Screen) | Cetak (Print) | Catatan |
|---|---|---|---|
| **Horizontal Lockup** | Lebar min. **110 px** | Lebar min. **28 mm** | Pastikan jarak ikon dan teks tetap jelas |
| **Stacked Lockup** | Lebar min. **84 px** | Lebar min. **22 mm** | Cocok untuk splash screen / modal "About" |
| **Symbol Only** | **16 px** | **6 mm** | Wajib memakai `-small` / `favicon` untuk ≤ 32 px |

---

## 4. Palet Warna Resmi
| Nama Warna | HEX | RGB | CMYK | Pantone (Perkiraan) | Penggunaan |
|---|---|---|---|---|---|
| **Forge Vermilion** *(Primer)* | `#D94F2A` | `217, 79, 42` | `0, 76, 88, 10` | `7579 C` | Simbol utama, latar app icon, tombol aksi utama |
| **Obsidian Ink** *(Netral Gelap)* | `#14181F` | `20, 24, 31` | `82, 70, 56, 78` | `433 C` | Wordmark, teks judul, latar ikon mode gelap |
| **Ember Glow** *(Aksen Gelap)* | `#F06D49` | `240, 109, 73` | — | — | Simbol pada antarmuka mode gelap (*dark mode*) |
| **Warm Paper** *(Latar Terang)* | `#F7F5F0` | `247, 245, 240` | `2, 2, 4, 0` | — | Permukaan dokumen/kanvas terang |

*(Catatan: nilai Pantone merupakan padanan perkiraan untuk panduan awal; lakukan proofing cetak fisik sebelum produksi massal.)*

### Kombinasi Latar yang Disetujui
- **Full colour** (`#D94F2A` + `#14181F`) di atas latar putih (`#FFFFFF`) atau Warm Paper (`#F7F5F0`).
- **Dark mode lockup** (`#F06D49` + `#FFFFFF`) di atas latar Obsidian Ink (`#14181F`) atau abu-abu gelap.
- **Putih solid (`*-white.svg`)** di atas latar **Forge Vermilion** (`#D94F2A`) atau **Obsidian Ink** (`#14181F`).
- **Hitam solid (`*-black.svg`)** di atas dokumen cetak monokrom / formulir.

---

## 5. Tipografi Pendamping Aplikasi (UI & Dokumen)
- **Antarmuka & Judul**: `Plus Jakarta Sans` (SemiBold / Bold) atau `Inter` — *System fallback*: `system-ui, -apple-system, 'Segoe UI', sans-serif`.
- **Teks Isi**: `Inter` (Regular / Medium).
- **Metadata File & Hash/Ekstensi** (mis. `.pdf → .png`, SHA-256): `JetBrains Mono` (Regular / Medium).
- **Lisensi**: Ketiga keluarga font di atas berlisensi terbuka (**SIL Open Font License 1.1**), bebas dipakai untuk aplikasi komersial maupun non-komersial.
- **Penting**: Jangan pernah mengetik ulang *wordmark* `Atsify` dengan font biasa; selalu pakai file vektor SVG/PNG yang sudah di-*outline*.

---

## 6. Larangan (*Don'ts*)
- Jangan menarik, memanjangkan, atau memipihkan proporsi logo.
- Jangan mengganti warna di luar palet resmi atau menambahkan gradasi/bayangan (*drop shadow*) pada master vektor.
- Jangan memutar simbol ke sudut miring.
- Jangan mengubah ukuran atau jarak antara simbol dan *wordmark* pada file *lockup*.
- Jangan menaruh logo langsung di atas foto/pola ramai tanpa wadah *squircle* solid.

---

## 7. Struktur File & Catatan Hukum
- Master vektor bersih: `branding/final/masters/`
- Aset siap pakai (SVG, PNG, `favicon.ico`, `site.webmanifest`, `head-snippet.html`, App Icon): `branding/final/exports/`
- Papan presentasi mockup: `branding/final/presentation.html` dan `branding/final/slides/`

> [!NOTE]
> **Pemeriksaan Merek Dagang:** Pembuatan logo ini mencakup riset pustaka desain internal, namun **tidak menggantikan pencarian merek dagang hukum**. Disarankan melakukan pengecekan merek dagang (DJKI / WIPO) dan *reverse image search* sebelum merilis aplikasi ke publik/toko aplikasi.
