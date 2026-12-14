# PRD: Web App "Bale Durian" (Google Apps Script)

---
## ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)

### 1. Nama Projek & Problem Statement
- **Nama Aplikasi:** Bale Durian
- **Masalah yang Diselesaikan:**
  Pembeli kesulitan mengetahui ketersediaan jenis durian, variasi harga (per Kg/Buah/Box), serta kondisi tempat/saung sebelum berkunjung ke Bale Durian. Di sisi lain, pengelola (Admin) membutuhkan sistem terpusat berbasis Google Sheets yang mudah dipakai lewat HP maupun Laptop untuk memperbarui katalog durian, mengatur area saung, dan menindaklanjuti reservasi tamu secara cepat lewat WhatsApp.

### 2. Peran Pengguna (User Roles)
1. **Pembeli / Pengunjung (Publik):**
   - Mengakses halaman utama (*Homepage Showcase*) melalui URL utama Web App.
   - Melihat profil tempat, keunggulan, alur kunjungan, katalog jenis & harga durian, serta daftar area/saung yang tersedia.
   - Mencari & menyaring produk durian berdasarkan nama/kategori/ketersediaan.
   - Mengajukan reservasi tempat (memilih area/saung, tanggal, jam, jumlah orang, serta opsional memilih durian yang ingin dipesan).
2. **Admin Bale Durian:**
   - Mengakses halaman khusus melalui URL parameter `?page=admin` dengan autentikasi Password.
   - Mengelola data **Produk Durian** (Tambah, Lihat, Ubah, Hapus / CRUD) termasuk upload foto langsung ke Google Drive atau tempel link URL.
   - Mengelola data **Area/Saung Tempat** (CRUD) beserta kapasitas, fasilitas, dan fotonya.
   - Mengelola daftar **Reservasi Tamu** (ubah status & kirim konfirmasi cepat ke WhatsApp pembeli).
   - Mengelola pengaturan dasar toko (Nomor WhatsApp Admin, Info Hero/Alamat, dan ganti Password Admin).

### 3. Arsitektur & Lingkungan Kerja
- **Platform Hosting & Backend:** Google Apps Script (Web App).
- **Database:** Google Sheets (aktif terikat / *bound script* atau via Spreadsheet ID).
- **Penyimpanan Foto:** Google Drive (folder khusus otomatis `BaleDurianMedia`, dengan kompresi gambar otomatis di sisi browser sebelum diunggah).
- **Keamanan Kredensial:** Password Admin disimpan pada `PropertiesService.getScriptProperties()` (bukan *hardcode* di sisi frontend HTML/JS).
- **Arsitektur Berkas (Modular Rapi):**
  - `code.gs` — Router (`doGet` untuk rute publik & `?page=admin`), autentikasi Admin, endpoint API CRUD, Search/Filter/Pagination backend, generator ID otomatis + `LockService`, dan upload gambar ke Google Drive.
  - `setup.gs` — Inisialisasi database (*Safe Migration* idempoten & non-destruktif) untuk membuat tab sheet, header kolom baku, folder Drive, serta pengisian sampel data awal hanya jika sheet masih kosong.
  - `styles.html` — Desain CSS responsif bergaya *Human-Crafted Anti-AI* mengikuti referensi visual (palet Hijau Zamrud Gelap & Krem Hangat, lekukan organik, tipografi serif + sans-serif, tabel responsif, grid metrik 2–3 kolom).
  - `index.html` — Halaman Utama Pembeli (*Homepage Showcase* produk durian, tempat/saung, alur kunjungan, & modal/form reservasi).
  - `app_public.html` — Logika JavaScript sisi Pembeli (*Client-side In-Memory Caching*, Lazy Loading/Pagination, pencarian ke backend, kompresi/tampil data dinamis, dan alur reservasi).
  - `admin.html` — Halaman Khusus Admin (Layar Login Password, Dashboard Ringkasan, Tab CRUD Produk Durian, Tab CRUD Area/Saung, Tab Daftar Reservasi + Tombol WhatsApp, Tab Pengaturan).
  - `app_admin.html` — Logika JavaScript sisi Admin (manajemen state/cache, kompresi foto sebelum upload ke Drive, CRUD produk/tempat/reservasi, tanpa *nested template literals*).

### 4. Alur Kerja Aplikasi (User Flow)
#### A. Alur Pembeli (Publik)
1. Pembeli membuka URL Web App Bale Durian di HP atau Laptop.
2. Sistem memuat data awal (pengaturan toko, katalog durian halaman pertama, daftar area/saung) dari backend dan menyimpannya ke *in-memory cache* browser.
3. Pembeli melihat **Hero Showcase**, **Strip Keunggulan**, **Alur Kunjungan**, **Showcase Produk Durian** (bisa cari/filter kategori & muat lebih banyak), dan **Showcase Area & Saung**.
4. Pembeli menekan tombol **"Reservasi Tempat"** (atau langsung memilih salah satu Area/Saung atau Produk Durian).
5. Pembeli mengisi form: Nama, Nomor WhatsApp, Pilihan Area/Saung, Tanggal & Jam Kunjungan, Jumlah Orang, serta opsional memilih jenis & jumlah durian yang ingin disiapkan.
6. Sistem memvalidasi input, membuatkan kode reservasi unik otomatis (`RSV-YYYYMMDD-XXX`) dengan `LockService`, menyimpan ke sheet `Reservasi`, dan menampilkan **Kartu Konfirmasi Reservasi** (dilengkapi tombol kirim detail ke WhatsApp Bale Durian).

#### B. Alur Admin (`?page=admin`)
1. Admin membuka URL Web App dengan akhiran `?page=admin`.
2. Sistem menampilkan layar **Login Admin** (input Password). Backend memverifikasi terhadap nilai di `ScriptProperties` (saat pertama kali dipasang, default awal `baledurian123` otomatis di-seed ke `ScriptProperties` dan dapat diganti langsung di menu Pengaturan Admin).
3. Setelah masuk, Admin melihat **Dashboard Ringkasan** (kartu metrik 2–3 kolom sejajar: Total Produk, Stok Aktif, Reservasi Menunggu, Total Area).
4. Admin mengelola **Produk Durian** (Tambah/Edit dengan ID otomatis `DUR-YYYYMM-XXX`, upload foto langsung ke Drive atau input URL, atur harga & satuan `Kg`/`Buah`/`Box`, stok, dan status).
5. Admin mengelola **Area & Saung** (Tambah/Edit dengan ID otomatis `TMP-YYYYMM-XXX`, kapasitas, fasilitas, foto).
6. Admin membuka tab **Reservasi**, memantau tamu yang masuk, mengubah status (`Menunggu` → `Dikonfirmasi` / `Selesai` / `Dibatalkan`), dan menekan tombol **Konfirmasi WhatsApp** untuk langsung membuka chat WA ke nomor pembeli dengan pesan template resmi.

### 5. Desain Basis Data (Google Sheets — Tanpa Karakter `_`)
Seluruh akses kolom di backend wajib menggunakan **konstanta pemetaan indeks kolom (0-based array index `COL`)**, bukan pencocokan string nama header.

#### Sheet 1: `ProdukDurian`
| Indeks | Kolom | Nama Header | Tipe Data | Contoh Isi |
| :---: | :---: | :--- | :--- | :--- |
| 0 | A | ID Produk | String (Auto) | `DUR-202612-001` |
| 1 | B | Nama Durian | String | `Durian Musang King` |
| 2 | C | Kategori | String | `Premium` |
| 3 | D | Asal / Karakter Rasa | String | `Manis legit, sedikit pahit, daging tebal` |
| 4 | E | Harga | Number | `280000` |
| 5 | F | Satuan | String | `Kg` (opsi: `Kg`, `Buah`, `Box`) |
| 6 | G | Stok | Number | `25` |
| 7 | H | Status | String | `Tersedia` (opsi: `Tersedia`, `Habis`) |
| 8 | I | URL Foto | String | `https://lh3.googleusercontent.com/d/...` |
| 9 | J | Diperbarui | String (ISO/Timestamp) | `2026-12-01 10:15:00` |

#### Sheet 2: `AreaTempat`
| Indeks | Kolom | Nama Header | Tipe Data | Contoh Isi |
| :---: | :---: | :--- | :--- | :--- |
| 0 | A | ID Tempat | String (Auto) | `TMP-202612-001` |
| 1 | B | Nama Area / Saung | String | `Saung Bambu Utama` |
| 2 | C | Kapasitas | String | `6 - 10 Orang` |
| 3 | D | Fasilitas | String | `Lesehan, kipas angin, pemandangan kebun` |
| 4 | E | Status | String | `Aktif` (opsi: `Aktif`, `Penuh`, `Nonaktif`) |
| 5 | F | URL Foto | String | `https://lh3.googleusercontent.com/d/...` |
| 6 | G | Diperbarui | String | `2026-12-01 10:15:00` |

#### Sheet 3: `Reservasi`
| Indeks | Kolom | Nama Header | Tipe Data | Contoh Isi |
| :---: | :---: | :--- | :--- | :--- |
| 0 | A | Kode Reservasi | String (Auto) | `RSV-20261201-001` |
| 1 | B | Nama Pembeli | String | `Budi Santoso` |
| 2 | C | No WhatsApp | String | `081234567890` |
| 3 | D | ID Tempat | String | `TMP-202612-001` |
| 4 | E | Nama Area / Saung | String | `Saung Bambu Utama` |
| 5 | F | Tanggal Kunjungan | String (YYYY-MM-DD) | `2026-12-05` |
| 6 | G | Jam Kunjungan | String (HH:MM) | `15:00` |
| 7 | H | Jumlah Orang | Number | `4` |
| 8 | I | Pesanan Durian Opsional | String | `Durian Musang King (2 Kg)` |
| 9 | J | Catatan | String | `Minta yang matang manis` |
| 10 | K | Status | String | `Menunggu` (`Menunggu`, `Dikonfirmasi`, `Selesai`, `Dibatalkan`) |
| 11 | L | Waktu Dibuat | String | `2026-12-01 10:20:00` |

#### Sheet 4: `Pengaturan`
| Indeks | Kolom | Nama Header | Tipe Data | Contoh Isi |
| :---: | :---: | :--- | :--- | :--- |
| 0 | A | Kunci | String | `WHATSAPP_ADMIN` |
| 1 | B | Nilai | String | `6281234567890` |
| 2 | C | Keterangan | String | `Nomor WhatsApp resmi Bale Durian` |

### 6. Aturan Validasi & Logika Khusus
1. **Penomoran Kode Unik Otomatis & Anti-Tabrakan:**
   - Format: `DUR-YYYYMM-XXX`, `TMP-YYYYMM-XXX`, dan `RSV-YYYYMMDD-XXX`.
   - Dihitung di backend dengan memindai angka urut tertinggi (`MAX + 1`) pada periode berjalan, dilindungi `LockService.getScriptLock()` (`waitLock(10000)`).
   - Saat modal tambah data dibuka di Admin, form otomatis menampilkan preview/saran ID berikutnya.
2. **Search, Filter & Pagination Murni di Backend:**
   - Pengambilan daftar produk & daftar reservasi mendukung parameter `search`, `filterKategori`/`filterStatus`, `limit`, dan `offset`.
   - Frontend menggabungkan dengan *Lazy Loading* ("Muat Lebih Banyak" / paginasi) serta **Client-Side In-Memory Caching** antar-tab dan tombol **Refresh Data**.
3. **Upload Gambar ke Google Drive (Anti-Gagal Payload):**
   - Browser otomatis melakukan *resize* & kompresi gambar via `<canvas>` (lebar maksimal 1080px, kualitas JPEG 0.8) sebelum dikirim ke `google.script.run` agar ringan dan cepat di HP/Laptop.
   - Backend menyimpan file ke folder `BaleDurianMedia`, mengatur izin *Anyone with the link can view*, dan menghasilkan URL gambar langsung (`https://lh3.googleusercontent.com/d/<FILE_ID>`).
4. **Sanitasi Input & Anti-XSS / Anti-Nested Template Literal:**
   - Semua input teks dari pembeli dan admin disanitasi sebelum dirender ke DOM.
   - Kode frontend HTML/JS menggunakan penggabungan string klasik (`+` dan `'...'`) — **bebas *nested template literals*** agar 100% aman di engine HTMLService Google Apps Script.
5. **Safe Migration (`setup.gs`):**
   - Aman dijalankan berulang kali: tidak pernah menghapus/mengosongkan sheet eksisting, hanya menyisipkan header kolom baru di posisi paling kanan jika belum ada, dan hanya mengisi sampel data awal ketika baris data masih kosong.

### 7. Rencana Antarmuka & Estetika Visual (Mengacu Gambar Referensi)
- **Identitas Visual (Adaptasi TerraMoss ke Bale Durian):**
  - **Palet Warna:**
    - Hijau Zamrud Gelap (`#0B3B36`, `#072824`) sebagai latar *Hero*, *Showcase Produk*, dan *Footer*.
    - Krem Hangat (`#F3E7D8`, `#EFE3D3`) & Sage Lembut (`#E5ECE7`) untuk bagian *Feature Strip*, *Alur Kunjungan*, dan *Showcase Tempat/Saung*.
    - Aksen Emas Durian Hangat (`#C99A3B`) untuk highlight halus, teks aksen, dan lencana (*badge*).
  - **Tipografi:** Font serif elegan (`Cormorant Garamond` / `Playfair Display`) untuk judul utama dan sans-serif bersih (`Plus Jakarta Sans`) untuk UI, harga, dan tabel.
  - **Bentuk & Transisi:** Pembatas antar-bagian berupa lekukan SVG gelombang organik (*curved wave dividers*), kartu produk bersudut melengkung lembut (`rounded-2xl`), tombol berbentuk *pill* dengan animasi hover halus, serta ikon SVG vektor minimalis yang tajam (tanpa emoji berlebihan).
- **Responsif Laptop & HP (Mobile-First):**
  - Navbar atas: di laptop menampilkan menu lengkap; di HP menampilkan brand + tombol aksi cepat + 1 tombol hamburger/drawer di kanan untuk membuka menu lainnya.
  - Dashboard Admin: kartu metrik disusun dalam Grid 2–3 kolom kompak (tidak menumpuk vertikal).
  - Tabel Admin: menggunakan tipografi adaptif (*fluid table typography*) dan pembungkusan teks rapi (*anti-terpotong ellipsis*) agar data terbaca utuh di layar HP.

### 8. Kriteria Pengujian (Checklist Verifikasi)
- [ ] Menjalankan fungsi `setupDatabase()` di Apps Script Editor berhasil membuat 4 tab sheet (`ProdukDurian`, `AreaTempat`, `Reservasi`, `Pengaturan`) tanpa karakter `_` dan mengisi sampel awal.
- [ ] Halaman Pembeli (`URL Web App`) tampil rapi di Laptop dan HP dengan nuansa warna & lekukan organik sesuai gambar referensi, seluruh data berasal dari Google Sheets (bukan dummy statis).
- [ ] Fitur pencarian & filter kategori produk di Homepage bekerja dinamis mengambil data dari backend.
- [ ] Pembeli dapat mengisi Form Reservasi, memilih Saung/Area + opsional Durian, dan menerima Kode Reservasi `RSV-YYYYMMDD-XXX` beserta tombol kirim ke WhatsApp.
- [ ] Halaman Admin (`?page=admin`) meminta Password; gagal jika password salah, masuk ke dashboard jika benar.
- [ ] Admin dapat Tambah, Edit, Hapus Produk Durian (termasuk upload foto dari HP/Laptop ke Drive dan input URL) serta perubahan langsung tampil di Homepage Pembeli.
- [ ] Admin dapat Tambah, Edit, Hapus Area/Saung dan mengubah status Reservasi serta menekan tombol Konfirmasi WhatsApp pembeli.

---
## ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)

### 1. Status Arsitektur & Lingkungan Aktif
- **Status:** Implementasi Hybrid Vercel + Google Apps Script + Installable PWA Selesai (Siap redeploy ke Vercel).
- **Stack:**
  - **Vercel Frontend & PWA (`vercel.json` + `public/`):** `public/index.html`, `public/admin.html`, `public/styles.css`, `public/config.js`, `public/app_public.js`, `public/app_admin.js`, `public/manifest.webmanifest`, `public/sw.js`, serta ikon `public/icons/icon.svg`, `public/icons/icon-192.png`, `public/icons/icon-512.png`.
  - **Google Apps Script Backend & DB (`code.gs`, `setup.gs`):** Menyediakan JSON API (`doGet?action=...` dan `doPost` `text/plain` anti-CORS) serta tetap mendukung tampilan GAS standalone (`styles.html`, `index.html`, `app_public.html`, `admin.html`, `app_admin.html`).
  - **Penyimpanan:** Google Sheets + Google Drive (`BaleDurianMedia`).
- **Rute Aplikasi:**
  - **Vercel:** `/` (Pembeli) dan `/admin` (Admin via rewrite `vercel.json`).
  - **Apps Script Standalone:** `doGet(e)` default (Pembeli) dan `?page=admin` (Admin).

### 2. Skema Kolom Database Terkini (`COL` Mapping)
- `ProdukDurian`: `[0:ID, 1:Nama, 2:Kategori, 3:DeskripsiRasa, 4:Harga, 5:Satuan, 6:Stok, 7:Status, 8:UrlFoto, 9:UpdatedAt]`
- `AreaTempat`: `[0:ID, 1:NamaArea, 2:Kapasitas, 3:Fasilitas, 4:Status, 5:UrlFoto, 6:UpdatedAt]`
- `Reservasi`: `[0:Kode, 1:NamaPembeli, 2:NoWA, 3:IdTempat, 4:NamaTempat, 5:Tanggal, 6:Jam, 7:JumlahOrang, 8:PesananDurian, 9:Catatan, 10:Status, 11:CreatedAt, 12:UpdatedAt]`
- `Pengaturan`: `[0:Kunci, 1:Nilai, 2:Keterangan, 3:UpdatedAt]`
- `GaleriDurian`: `[0:ID, 1:JudulFoto, 2:Keterangan, 3:Kategori, 4:UrlFoto, 5:Status, 6:UpdatedAt]`
- `UlasanDurian`: `[0:ID, 1:IdProduk, 2:NamaProduk, 3:NamaPengulas, 4:Rating, 5:Komentar, 6:Status, 7:CreatedAt, 8:UpdatedAt]`

### 3. Logika Bisnis & Formula Hitung Berlaku
- ID Otomatis: `DUR-YYYYMM-XXX`, `TMP-YYYYMM-XXX`, `GAL-YYYYMM-XXX`, `ULN-YYYYMM-XXX`, `RSV-YYYYMMDD-XXX` menggunakan scan `MAX + 1` di kolom indeks `0` + `LockService.getScriptLock()`.
- Rating & Ulasan Produk: Setiap produk dihitung rata-rata rating (`avgRating`, 1 desimal) dan total ulasan berstatus `Tampil` (`reviewCount`) dari `UlasanDurian`. Pembeli dapat menulis rating 1–5 bintang SVG + komentar melalui modal Detail Durian (terhubung pagination backend + *in-memory cache*), dan Admin memoderasi melalui tab `Ulasan & Rating` (`Tampil`/`Sembunyi`/Hapus).
- Autentikasi Admin: Validasi password backend terhadap `PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD')` (default awal `baledurian123` saat setup pertama), lalu menerbitkan token sesi sementara di `CacheService` (6 jam).
- Upload Gambar: Kompresi otomatis `<canvas>` (max width 1080px, JPEG 0.82) di browser sebelum dikirim ke `uploadImageToDrive()`, tersimpan di folder Drive `BaleDurianMedia` dengan akses publik *Anyone with link* dan format URL `https://drive.google.com/thumbnail?id=<ID>&sz=w1200`. Seluruh pembacaan URL gambar di backend & renderer frontend (`Pembeli` & `Admin`) menormalisasi link Drive otomatis, memakai `referrerpolicy="no-referrer"`, serta memiliki *multi-stage fallback* (`drive.google.com/thumbnail` → `lh3.googleusercontent.com/d/<ID>=w1200` → ilustrasi SVG).
- Konfigurasi Vercel: `public/config.js` terhubung ke endpoint `/exec` Google Apps Script pengguna.
- Galeri Publik & Lightbox: Section `#galeri` di `index.html` menampilkan foto durian berstatus `Tampil` dengan filter kategori, pencarian backend, *in-memory cache*, dan modal *Lightbox* perbesar foto.
- QR Code Lokasi Google Maps: Kunci `MAPS_URL` di `Pengaturan` (default `https://maps.app.goo.gl/y7rCPHQgNmJtpYLN9`) dirender menjadi SVG QR Code interaktif pada Section `#tempat` + tautan langsung Google Maps di kartu lokasi & Footer, serta dapat diedit dari Pengaturan Admin.
- Cache & Pencarian: Search, filter, dan pagination dieksekusi di backend; frontend memakai *in-memory cache* + tombol *Refresh Data*.
- Installable PWA (Versi Vercel): `public/manifest.webmanifest` + `public/sw.js` terdaftar di root `/`, menggunakan strategi *Network-First with Cache Fallback* untuk App Shell statis dan *Network-Only* untuk request `POST`, `script.google.com`, dan `googleusercontent.com` agar data stok, ulasan, reservasi, dan sesi Admin selalu real-time. Dilengkapi `window.initBalePwa` di `public/config.js` untuk tombol/banner `Pasang Aplikasi` (`beforeinstallprompt` di Android/Laptop Chrome/Edge & panduan *Share -> Add to Home Screen* di iOS Safari). Banner `.pwa-install-banner` dibuat *auto-fit* di layar HP (`width: calc(100% - 20px)`, maksimal `420px`) dan melayang tepat di atas Bottom Dock Mobile. Catatan: URL Google Apps Script (`/exec`) berjalan di dalam *iframe* Google sehingga kemampuan install PWA hanya berlaku di origin Vercel.
- Bottom Dock Mobile Menu (Pembeli & Admin, versi Vercel & GAS): Navigasi bawah tetap khusus layar mobile (`#publicBottomDock` tampil `< 768px` berisi Beranda, Durian, Saung, Galeri, Reservasi dengan *scroll-spy* aktif; `#adminBottomDock` tampil `< 960px` di dalam `#adminAppView` berisi Ringkasan, Reservasi, Produk, Saung, dan tombol Menu untuk membuka drawer tab lainnya).

### 4. Log Pembaruan Resmi
- `2026-12-01`: Inisialisasi blueprint awal PRD Bale Durian.
- `2026-12-01`: Implementasi seluruh berkas backend & frontend (`setup.gs`, `code.gs`, `styles.html`, `index.html`, `app_public.html`, `admin.html`, `app_admin.html`).
- `2026-12-01`: Penambahan Section Galeri Foto Durian (`#galeri` + *Lightbox* + pintasan menu) serta CRUD & Upload Foto Galeri di Halaman Admin (`GaleriDurian`).
- `2026-12-02`: Penambahan QR Code Lokasi Google Maps (`MAPS_URL`) pada Homepage (`#tempat` & Footer) beserta pengaturan edit tautan di Halaman Admin.
- `2026-12-03`: Penambahan kolom Timestamp (`Diperbarui`) pada seluruh 5 tab Google Sheets & seluruh tabel Halaman Admin (`Reservasi`, `ProdukDurian`, `AreaTempat`, `GaleriDurian`, `Pengaturan`) beserta normalisasi format `yyyy-MM-dd HH:mm:ss`.
- `2026-12-08`: Penambahan paket deploy Vercel (`vercel.json` + folder `public/` berisi `index.html`, `admin.html`, `styles.css`, `config.js`, `app_public.js`, `app_admin.js`) serta endpoint JSON API `doGet`/`doPost` anti-CORS di `code.gs`.
- `2026-12-14`: Penambahan normalisasi URL Google Drive (`drive.google.com/thumbnail?id=...&sz=w1200`), `referrerpolicy="no-referrer"`, dan *multi-stage fallback* gambar pada Halaman Pembeli & Admin (versi GAS & Vercel), serta pengisian `GAS_API_URL` di `public/config.js`.
- `2026-12-14`: Penambahan fitur Komentar & Rating Bintang (`UlasanDurian`) pada setiap jenis durian di Halaman Pembeli dan tab moderasi `Ulasan & Rating` di Halaman Admin (sinkron versi GAS & Vercel).
- `2026-12-14`: Desain ulang Homepage Admin menjadi tata letak 3-panel modern Mint-Teal & Lime (Left Icon Rail, Center Workspace `Ringkasan` berisi 3 kartu highlight, statistik Donut SVG, jadwal reservasi terdekat & aktivitas terbaru, serta Right Profile/Store Panel Teal Gelap dengan data riil dari `getAdminDashboardSummary()`).
- `2026-12-14`: Menjadikan paket Vercel (`public/` + `vercel.json`) sebagai Installable PWA (`manifest.webmanifest`, `sw.js` Network-First App Shell + Network-Only GAS API, ikon PNG `192x192` & `512x512` + SVG, header `Cache-Control: no-cache` & `Service-Worker-Allowed: /`, meta tag iOS/PWA, serta UI `Pasang Aplikasi` di halaman Pembeli & Admin).
- `2026-12-14`: Penyesuaian banner install PWA agar *auto-fit* di layar HP sempit & bebas tumpang tindih, serta penambahan **Bottom Dock Mobile Menu** (`#publicBottomDock` & `#adminBottomDock`) lengkap dengan *scroll-spy* dan sinkronisasi tab aktif di versi Vercel & GAS.
