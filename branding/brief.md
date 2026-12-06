# Design brief — Atsify

**Summary**: Atsify adalah aplikasi lintas platform (Android, Windows, dan Web PWA) berbasis Rust yang menggabungkan penandatanganan digital (E-Sign, penataan tata letak tanda tangan pribadi pada beragam file) dan konversi universal segala format file secara 100% lokal di perangkat tanpa database server.

**Audience**:
- Primer: Pengguna produktivitas, profesional, mahasiswa, freelancer, dan pekerja kantor di Indonesia maupun global yang sering menandatangani dokumen dan mengonversi format file dari HP/laptop tanpa ingin mengunggah file sensitif ke cloud.
- Sekunder: Pengguna sadar privasi dan pengembang/power user yang menghargai aplikasi ringan, cepat, dan offline-ready.
- Titik temu pertama: Ikon aplikasi Android, ikon desktop Windows, favicon PWA, dan header antarmuka aplikasi.

**Brand adjectives**: Cepat, Presisi, Pribadi (Local-First), Serbaguna, Modern.
**Avoid feeling**: Birokratis kaku (seperti cap pos lama), rumit/ramai seperti utilitas Windows jadul, atau terlalu korporat-generik biru pucat.

**Promise / big idea**: Kendali penuh atas dokumen dan tanda tangan Anda—ubah bentuk dan sahkan secara instan, sepenuhnya di perangkat sendiri.

**Competitive landscape**:
- Kategori produktivitas/dokumen (uSign, DocuSign, Adobe Sign, Smallpdf, iLovePDF) didominasi oleh warna biru/merah standar, gambar kertas dengan sudut terlipat, pena bulu literal, atau tanda centang di dalam kotak.
- Territory terbuka: Bentuk geometris tegas yang memadukan huruf/identitas **Ats** (inisial pemilik **ATS** — Arya Toni Saputra) dengan metafora **ujung pena/goresan tanda tangan** dan **transformasi bentuk (morph)** atau **segel pribadi** tanpa mengulang klise kertas + pena bulu.

**Mark type hypothesis**:
Kombinasi **Symbol + Wordmark** (dengan tiga eksplorasi simbol yang berbeda jenis: (A) Letterform `A` berbentuk ujung pena/nib + potongan negatif space, (B) Abstract/Dynamic morph ribbon yang menggabungkan goresan tanda tangan dan transformasi bidang, serta (C) Monogram/Containment `ATS` dalam segel geometris presisi).

**Must work on**:
- Android Adaptive Icon (foreground/background safe zone)
- Windows desktop icon (`.ico`, 16px–256px)
- PWA Favicon (`16x16`, `32x32`, `192x192`, `512x512`)
- Header aplikasi mode terang dan mode gelap (horizontal lockup)

**Constraints**:
- Harus terbaca jelas hingga ukuran 16 px.
- Harus berfungsi dalam satu warna solid (hitam di atas putih dan putih di atas gelap) sebelum pewarnaan.
- Tanpa `<text>` live pada master SVG akhir (huruf dikonstruksi sebagai path geometris pada konsep/master).
- Tidak ada raster, blur, drop-shadow, atau detail lebih tipis dari ~1/48 kanvas.

**Success criteria**:
- Terlihat setara dengan ikon aplikasi modern (selevel Linear, Raycast, Notion, uSign) dan menonjol di samping kompetitor.
- Membawa unsur **ATS** / **Atsify** secara elegan tanpa terasa seperti inisial font biasa.
- Memenuhi audit teknis `svg_audit.py` tanpa status FAIL dan lolos uji skala 64 / 32 / 16 px.

**Decision-maker**: Arya Toni Saputra (pemilik & pembuat aplikasi)
**Deliverables (Tahap 1 — Checkpoint)**: Brief, 3 konsep SVG + lockup, hasil audit, dan satu lembar `concepts.png` dalam skala abu-abu (greyscale) untuk pemilihan arah sebelum pembuatan kit warna & aset lengkap.

**Assumptions I made**:
- Nama resmi ditulis **Atsify** (Title Case, huruf pertama kapital).
- Karena pengguna memilih nama *Atsify* dan meminta logo dibuatkan langsung setelah memilih nama, fase discovery dilakukan melalui *fast-track* dengan asumsi karakter modern, bersih, dan local-first yang selaras dengan teknologi Rust.
- Warna akan dipilih setelah arah bentuk disetujui pada Checkpoint (Tahap 1 menggunakan hitam/abu-abu sesuai aturan skill agar bentuk dinilai objektif terlebih dahulu).

---

## Word Map & Ideation (Phase 2–3)

- **Atsify (ATS + -ify)**: Inisial `A`, `T`, `S`; huruf `A` berstruktur segitiga/puncak simetris; `-ify` = mengubah wujud / memproses.
- **E-Sign / TTD**: Ujung pena (fountain nib), goresan kontinu (stroke/loop), segel/meterai, garis dasar tanda tangan, titik tekan tinta.
- **Convert segala file**: Lipatan/pertukaran bidang (morph), dua bentuk berbeda bertransformasi, prisma, gerbang pertukaran.
- **Local / Tanpa Database / Rust**: Brankas tertutup presisi, perisai mikro, geometri mekanis bersih, sudut terukur (30°/45°/60°).

### Shortlist Konsep (Narrowed from 9 one-liners to 3 distinct directions)
1. **Concept A — `Atsify Nib` (Letterform + Negative Space):** Huruf `A` konstruksi geometris yang bagian atas & ruang negatif tengahnya membentuk mata pena kaligrafi/fountain pen dengan garis belah tinta (`slit` + titik napas tengah) — memadukan inisial **A** (Atsify/ATS) dan esensi tanda tangan dalam satu siluet ikonik.
2. **Concept B — `Morph Stroke` (Abstract / Pictorial Gesture):** Dua bidang geometris berlawanan (persegi dokumen kaku yang bertransisi di sudut menjadi pita melengkung/goresan tanda tangan menyambung membentuk alur `S/A`) — menangkap dua fungsi sekaligus: transformasi file & goresan TTD.
3. **Concept C — `ATS Seal` (Monogram / Containment):** Monogram abstrak `A·T·S` yang saling mengunci di dalam segel segi enam/squircle terpotong (open seal) dengan sudut 45° — menonjolkan kepemilikan pribadi (**ATS**), privasi *local-first* tanpa database, dan presisi mesin Rust.
