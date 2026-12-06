# Atsify v1.0.0

Atsify adalah aplikasi penandatanganan dokumen digital dan konversi berkas yang bekerja langsung di perangkat pengguna.

## Fitur Utama

- **Penandatanganan Dokumen**: Muat dokumen PDF, DOCX, XLSX, PPTX, gambar, dan teks polos untuk ditinjau seluruh halamannya sebelum menempatkan tanda tangan dan mengunduh hasil akhir.
- **Ekstraksi Tanda Tangan Otomatis**: Impor foto tanda tangan kertas atau PDF; latar belakang kertas dibersihkan otomatis menjadi gambar transparan siap pakai.
- **Brankas Tanda Tangan**: Simpan tanda tangan kanvas, paraf, dan gambar hasil ekstraksi langsung di perangkat, lengkap dengan fitur ekspor dan impor berkas terenkripsi (`.atsify-vault`).
- **Konversi Berkas Serbaguna**: Konversi dokumen kantor, gambar, data terstruktur (`CSV`, `JSON`, `YAML`), Markdown, PDF, dan arsip ZIP.

## Unduhan Windows (v1.0.0)

Unduh installer desktop Windows terbaru pada halaman [GitHub Releases](https://github.com/aarrrryyaaaaa/atsify/releases/tag/v1.0.0).

## Pengembangan Lokal

```bash
# Aplikasi Utama (Web / Tauri)
cd apps/app
npm install
npm run dev

# Halaman Informasi Produk
cd apps/landing
npm install
npm run dev
```
