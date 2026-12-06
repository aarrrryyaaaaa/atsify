# Atsify — Design System Specification (Anti-AI-Slop · Light-Only · Analogous · Jajaran Genjang Panjang)

> **Aturan Mutlak Antarmuka (Aplikasi Utama, Landing Page React, & Video Produk):**
> 1. **Anti-AI-Slop:** Tidak boleh ada gradien ungu-biru generik, *glassmorphism*, *neon glow*, gelembung latar mengambang, atau kartu 3-kolom ikon bulat template SaaS. Gaya visual mengacu pada **Swiss-Constructivist Kinetic Drafting**: presisi arsitektural, tipografi tegas, garis struktur tipis, dan hierarki fungsional.
> 2. **Dilarang Warna Gelap (*Strictly Light-Only*):** Seluruh latar halaman, kartu, sidebar, modal, footer, hingga slide video wajib bernuansa terang (*sunlit paper / alabaster*). Dilarang total tema gelap (*dark mode*), blok hitam pekat, atau *footer* arang/gelap.
> 3. **Dilarang Warna Berlawanan (*Strictly Analogous Warm Spectrum*):** Seluruh warna berada pada spektrum analog yang bersebelahan (`10°–42°` di roda warna: *Terracotta → Forge Vermilion → Burnt Apricot → Warm Ochre → Alabaster Paper*). **DILARANG KERAS:** warna biru, cyan, teal, hijau, ungu, abu-abu dingin kebiruan (*slate*), atau hitam netral pekat (`#000000`).
> 4. **Dilarang Sudut Melengkung (`border-radius: 0` Mutlak) & Wajib Jajaran Genjang Panjang:** Tidak ada `border-radius`, kapsul (*pill*), atau lingkaran pada komponen UI. Setiap elemen pembentuk aksi, tab, badge, kartu strip, antrean file, dan penanda visual menggunakan bentuk **jajaran genjang panjang** (*elongated parallelogram*) dengan sudut miring seragam `14°`.

---

## 1. Palet Warna Resmi (Analogous Warm Daylight)

Semua warna diturunkan secara harmonis dari merah-oranye ikonik **Atsify Nib (`#D94F2A`)** tanpa warna pelengkap/komplementer yang bertabrakan:

| Token CSS | Nilai HEX | Fungsi | Kontras WCAG |
|---|---|---|---|
| `--bg-canvas` | `#FBF7F0` | Latar kanvas utama (kertas hangat cerah) | Basis terang |
| `--bg-surface` | `#FFFFFF` | Permukaan area kerja & panel kartu | Basis putih |
| `--bg-tint` | `#F5EADB` | Latar pita navigasi, strip daftar, panel sekunder | Lembut & hangat |
| `--bg-highlight` | `#FCE8DD` | Kondisi hover / item aktif beraksen halus | Hangat ringan |
| `--border-hairline` | `#E4CDBA` | Garis pemisah tipis grid drafting (`1px`) | Halus & rapi |
| `--border-strong` | `#D98A5F` | Garis bingkai komponen jajaran genjang aktif | Tegas |
| `--accent-primary` | `#D94F2A` | **Forge Vermilion** — CTA utama, penanda aktif, ikon logo | Kontras ≥ 4.6:1 dgn `#FFFDF9` |
| `--accent-hover` | `#BC3E1C` | **Deep Terracotta** — status hover/tekan CTA | Kontras ≥ 5.8:1 dgn `#FFFDF9` |
| `--accent-secondary` | `#E6833A` | **Burnt Apricot** — status proses konversi, tab sekunder | Analogous hangat |
| `--accent-warm` | `#F2A949` | **Warm Ochre** — penanda format/tag ringan & progress bar | Analogous cerah |
| `--text-primary` | `#3D2117` | **Warm Umber** — judul & teks utama (pengganti hitam gelap agar 100% harmonis!) | Kontras > 12:1 di `#FBF7F0` |
| `--text-secondary` | `#7A5342` | **Roasted Sienna** — label sekunder, metadata ukuran file | Kontras > 5.7:1 di `#FBF7F0` |
| `--text-on-accent` | `#FFFDF9` | Teks di atas tombol/strip `--accent-primary` | Kontras tinggi |

> **Catatan Konsistensi terhadap Panduan Logo:** File [BRAND-GUIDELINES.md](file:///c:/Users/KRAVEN/Documents/ITSB/Project/APP%20Esign%20&%20convert%20file/branding/final/BRAND-GUIDELINES.md) menyimpan opsi lockup gelap untuk kebutuhan eksternal umum, namun **seluruh UI Aplikasi Atsify, Landing Page React, dan Video Promo** wajib menggunakan variasi terang (`atsify-horizontal-color.svg` + palet *Warm Umber `#3D2117`* & *Forge Vermilion `#D94F2A`* di atas kanvas terang `#FBF7F0`/`#FFFFFF`).

---

## 2. Geometri Wajib: Jajaran Genjang Panjang (`0px` Radius)

### A. Prinsip Proporsi & Keterbacaan
- **Sudut Kemiringan Konsisten:** Gunakan offset geser horizontal (`--shear`) yang seragam di seluruh aplikasi agar semua tepi diagonal sejajar secara visual (tidak kacau seperti sudut acak):
  - `--shear-sm: 10px` → badge format (`.PDF`, `.DOCX`), chip status, tombol kecil.
  - `--shear-md: 18px` → tombol CTA, tab navigasi, kartu strip memanjang (*elongated cards*).
  - `--shear-lg: 28px` → pita hero, banner fitur, strip pemisah seksi.
- **Teks di Dalam Tetap Tegak (*Never Skew Text*):** Gunakan `clip-path: polygon(...)` pada pembungkusnya daripada `transform: skewX(-14deg)` pada elemen berisi teks, supaya tipografi tetap **tegak sempurna, tajam, dan nyaman dibaca**.
- **Aturan Praktis Kanvas Dokumen:** Konten pratinjau halaman dokumen nyata (A4/Letter/gambar) di tengah kanvas E-Sign tetap ditampilkan sebagai **persegi panjang bersudut tajam `0px`** agar isi surat/kontrak pengguna tidak terpotong miring saat menaruh tanda tangan. Semua elemen UI di sekelilingnya (toolbar, pemilih alat, slot TTD, progress konverter) berbentuk **jajaran genjang panjang**.

### B. Resep CSS Siap Pakai (Copy-Ready untuk React & Tauri UI)

```css
:root {
  --bg-canvas: #FBF7F0;
  --bg-surface: #FFFFFF;
  --bg-tint: #F5EADB;
  --bg-highlight: #FCE8DD;
  --border-hairline: #E4CDBA;
  --border-strong: #D98A5F;
  --accent-primary: #D94F2A;
  --accent-hover: #BC3E1C;
  --accent-secondary: #E6833A;
  --accent-warm: #F2A949;
  --text-primary: #3D2117;
  --text-secondary: #7A5342;
  --text-on-accent: #FFFDF9;

  --shear-sm: 10px;
  --shear-md: 18px;
  --shear-lg: 28px;
}

/* Global Zero-Radius Enforcement */
*, *::before, *::after {
  border-radius: 0 !important;
}

/* 1. Tombol / Strip Jajaran Genjang Panjang Solid */
.para-btn {
  --s: var(--shear-md);
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 12px 32px;
  background: var(--accent-primary);
  color: var(--text-on-accent);
  font-weight: 700;
  letter-spacing: 0.02em;
  border: none;
  cursor: pointer;
  clip-path: polygon(var(--s) 0%, 100% 0%, calc(100% - var(--s)) 100%, 0% 100%);
  transition: background-color 140ms ease, transform 140ms ease;
}

.para-btn:hover {
  background: var(--accent-hover);
  transform: translateX(3px);
}

/* 2. Kartu / Panel Jajaran Genjang Panjang dengan Garis Tepi Tajam (Dual-Shell) */
.para-card {
  --s: var(--shear-md);
  --bw: 1.5px;
  position: relative;
  display: block;
  padding: 20px 36px;
  background: var(--border-strong);
  clip-path: polygon(var(--s) 0%, 100% 0%, calc(100% - var(--s)) 100%, 0% 100%);
}

.para-card::before {
  content: "";
  position: absolute;
  inset: var(--bw);
  background: var(--bg-surface);
  clip-path: polygon(var(--s) 0%, 100% 0%, calc(100% - var(--s)) 100%, 0% 100%);
  z-index: 0;
}

.para-card > * {
  position: relative;
  z-index: 1;
}

/* 3. Progress Bar & Format Badge Memanjang */
.para-badge {
  --s: var(--shear-sm);
  display: inline-flex;
  align-items: center;
  padding: 4px 18px;
  background: var(--bg-highlight);
  color: var(--accent-primary);
  font-family: "JetBrains Mono", monospace;
  font-size: 12px;
  font-weight: 600;
  clip-path: polygon(var(--s) 0%, 100% 0%, calc(100% - var(--s)) 100%, 0% 100%);
}
```

---

## 3. Tipografi & Pola Tata Letak Anti-AI-Slop

- **Pasangan Font (SIL OFL, Terbuka):**
  - **Display / Judul:** `Space Grotesk` atau `Plus Jakarta Sans` (Weight 700, tracking rapat `-0.02em`).
  - **UI & Teks:** `Plus Jakarta Sans` atau `Inter` (Weight 400–600).
  - **Metadata Teknis / Ekstensi File / Hash SHA-256:** `JetBrains Mono` (Weight 500–600).
- **Aturan Anti-Slop Layout:**
  - Gunakan **grid drafting asimetris** dengan garis pemisah tipis `--border-hairline` (`1px solid #E4CDBA`) seperti meja gambar arsitek.
  - Susun daftar fitur dan kartu konversi sebagai **strip horizontal memanjang (*elongated strips*)** berbentuk jajaran genjang panjang, bukan kisi kotak 3-kolom dengan ikon bulat di atas judul.
  - Tidak ada *drop-shadow* buram mengambang; kedalaman visual dibangun lewat **offset lapisan jajaran genjang solid** (`2–4px` geseran `#F5EADB` atau `#D98A5F` di belakang kartu).

---

## 4. Daftar Larangan Keras (*Strict Negative Checklist*)
- [ ] **TIDAK ADA** latar gelap, tema malam (*dark mode*), atau footer/header hitam.
- [ ] **TIDAK ADA** warna kontras/berlawanan (biru, hijau, cyan, ungu, pink dingin).
- [ ] **TIDAK ADA** `border-radius` di atas `0px` (nol sudut tumpul, nol pil, nol lingkaran UI).
- [ ] **TIDAK ADA** gradien *mesh* neon, efek kaca buram (`backdrop-filter: blur`), atau dekorasi *blob* AI generik.
