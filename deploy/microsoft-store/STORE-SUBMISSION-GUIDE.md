# Panduan Rilis Gratis Microsoft Store (`v1.2.0`) — Atsify

## 1. Akun Developer Gratis ($0 Individual Account)
Microsoft telah menggratiskan biaya pendaftaran **Individual Developer Account** di **Microsoft Partner Center** (`https://partner.microsoft.com/dashboard/registration`):
1. Masuk dengan akun Microsoft pribadi dan pilih tipe akun **Individual ($0 / Gratis)**, lalu selesaikan verifikasi identitas KTP/Paspor.
2. Buat produk baru bertipe **Windows / MSIX or PWA** dan reservasikan nama publik **Atsify**.

## 2. Dua Jalur Unggah Gratis ke Microsoft Store
### Opsi A — Unggah Paket Native `.msix` (`Atsify_1.2.0.0_x64.msix`)
1. Salin nilai **Package/Identity/Publisher** (`CN=...`) dari halaman *Product Identity* di Partner Center.
2. Jalankan skrip pembuat MSIX:
   ```powershell
   .\deploy\microsoft-store\build-msix.ps1 -PublisherCN "CN=<ID-PUBLISHER-PARTNER-CENTER>" -Version "1.2.0.0"
   ```
3. Unggah `Atsify_1.2.0.0_x64.msix` pada menu *Packages* di Partner Center (Microsoft menandatangani paket secara otomatis).

### Opsi B — Paket Hosted PWA Gratis via PWABuilder
1. Buka `https://www.pwabuilder.com` (layanan resmi gratis Microsoft).
2. Masukkan URL aplikasi web produksi Vercel Anda (`https://atsify-pink.vercel.app/app/`).
3. Klik **Package for Stores → Windows Store (MSIX)** dengan identitas Partner Center Anda, lalu unggah langsung ke Partner Center tanpa perlu sertifikat berbayar.

## 3. Metadata Pencarian Store (ASO)
- **Nama Aplikasi:** `Atsify — Tanda Tangan & Konversi PDF`
- **Kategori:** *Productivity* / *Business*
- **Search Terms (7 kata kunci):** `atsify`, `esign pdf`, `tanda tangan digital`, `file converter`, `ipynb to pdf`, `docx to pdf`, `signature`
- **Privacy Policy URL:** `https://atsify-pink.vercel.app/privacy.html`
- **Lisensi:** `Apache-2.0` (Gratis / Free)
