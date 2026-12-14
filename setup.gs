/**
 * ============================================================================
 * BALE DURIAN — Database Setup & Safe Migration (setup.gs)
 * ============================================================================
 * Aturan Safe Migration:
 * 1. Nama tab sheet TIDAK BOLEH mengandung karakter underscore (_).
 * 2. Idempoten & Non-Destruktif: jika tab sudah ada, JANGAN hapus/clear isi data.
 * 3. Penambahan kolom baru disisipkan di posisi paling kanan.
 * 4. Data sampel awal HANYA diisi ketika sheet baru dibuat atau masih kosong.
 * ============================================================================
 */

var SHEET_NAMES = {
  PRODUK: 'ProdukDurian',
  TEMPAT: 'AreaTempat',
  RESERVASI: 'Reservasi',
  PENGATURAN: 'Pengaturan',
  GALERI: 'GaleriDurian',
  ULASAN: 'UlasanDurian'
};

var DRIVE_FOLDER_NAME = 'BaleDurianMedia';
var DEFAULT_ADMIN_PASSWORD = 'baledurian123';

/**
 * Jalankan fungsi ini sekali dari editor Google Apps Script untuk menyiapkan
 * seluruh tab sheet, header kolom, pengaturan awal, dan data sampel.
 * Aman dijalankan ulang saat ada pembaruan sistem (Safe Migration).
 */
function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Spreadsheet aktif tidak ditemukan. Pastikan script terikat dengan Google Sheets.');
  }

  var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');
  var periodYm = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyyMM');

  // 1. ProdukDurian (Indeks 0..9)
  var produkHeaders = [
    'ID Produk',
    'Nama Durian',
    'Kategori',
    'Asal / Karakter Rasa',
    'Harga',
    'Satuan',
    'Stok',
    'Status',
    'URL Foto',
    'Diperbarui'
  ];
  var produkSamples = [
    [
      'DUR-' + periodYm + '-001',
      'Durian Musang King',
      'Premium',
      'Kuning keemasan, daging sangat tebal, manis legit dengan sedikit sentuhan pahit khas.',
      280000,
      'Kg',
      30,
      'Tersedia',
      '',
      nowStr
    ],
    [
      'DUR-' + periodYm + '-002',
      'Durian Black Thorn (Duri Hitam)',
      'Premium',
      'Tekstur creamy lembut, warna oranye pekat, aroma harum kuat dan rasa manis kompleks.',
      340000,
      'Kg',
      18,
      'Tersedia',
      '',
      nowStr
    ],
    [
      'DUR-' + periodYm + '-003',
      'Durian Bawor Banyumas',
      'Lokal Pilihan',
      'Buah besar, daging tebal berwarna kuning cerah, rasa manis legit gurih.',
      135000,
      'Kg',
      45,
      'Tersedia',
      '',
      nowStr
    ],
    [
      'DUR-' + periodYm + '-004',
      'Paket Kupas Keluarga (500gr)',
      'Paket Box',
      'Durian kupas segar pilihan langsung siap santap dalam box higienis.',
      165000,
      'Box',
      20,
      'Tersedia',
      '',
      nowStr
    ]
  ];
  ensureSheetSafe_(ss, SHEET_NAMES.PRODUK, produkHeaders, produkSamples, '#0B3B36');

  // 2. AreaTempat (Indeks 0..6)
  var tempatHeaders = [
    'ID Tempat',
    'Nama Area / Saung',
    'Kapasitas',
    'Fasilitas',
    'Status',
    'URL Foto',
    'Diperbarui'
  ];
  var tempatSamples = [
    [
      'TMP-' + periodYm + '-001',
      'Saung Bambu Utama',
      '6 - 10 Orang',
      'Lesehan nyaman, kipas angin, pencahayaan hangat, cocok untuk keluarga.',
      'Aktif',
      '',
      nowStr
    ],
    [
      'TMP-' + periodYm + '-002',
      'Gazebo Taman Kebun',
      '4 - 6 Orang',
      'Area semi-terbuka di tepi taman hijau, sejuk dan tenang.',
      'Aktif',
      '',
      nowStr
    ],
    [
      'TMP-' + periodYm + '-003',
      'Pendopo Bale Besar',
      '12 - 20 Orang',
      'Meja kayu panjang, colokan listrik, cocok untuk rombongan atau acara kantor.',
      'Aktif',
      '',
      nowStr
    ],
    [
      'TMP-' + periodYm + '-004',
      'Teras Santai Depan',
      '2 - 4 Orang',
      'Meja santai dekat area pilih durian langsung, cepat dan praktis.',
      'Aktif',
      '',
      nowStr
    ]
  ];
  ensureSheetSafe_(ss, SHEET_NAMES.TEMPAT, tempatHeaders, tempatSamples, '#0B3B36');

  // 3. Reservasi (Indeks 0..12)
  var reservasiHeaders = [
    'Kode Reservasi',
    'Nama Pembeli',
    'No WhatsApp',
    'ID Tempat',
    'Nama Area / Saung',
    'Tanggal Kunjungan',
    'Jam Kunjungan',
    'Jumlah Orang',
    'Pesanan Durian Opsional',
    'Catatan',
    'Status',
    'Waktu Dibuat',
    'Diperbarui'
  ];
  ensureSheetSafe_(ss, SHEET_NAMES.RESERVASI, reservasiHeaders, [], '#0B3B36');

  // 4. Pengaturan (Indeks 0..3)
  var pengaturanHeaders = [
    'Kunci',
    'Nilai',
    'Keterangan',
    'Diperbarui'
  ];
  var pengaturanSamples = [
    ['NAMA_TOKO', 'Bale Durian', 'Nama brand yang tampil di website', nowStr],
    ['TAGLINE', 'Kebun & Saung Durian Pilihan', 'Subjudul brand pada header dan footer', nowStr],
    ['WHATSAPP_ADMIN', '6281234567890', 'Nomor WhatsApp resmi penerima konfirmasi reservasi (format 62...)', nowStr],
    ['ALAMAT_TOKO', 'Jl. Raya Kebun Durian No. 18, Sejuk Asri', 'Alamat lokasi Bale Durian', nowStr],
    ['JAM_BUKA', 'Setiap Hari, 10.00 - 21.00 WIB', 'Jam operasional Bale Durian', nowStr],
    ['HERO_IMAGE_URL', '', 'URL foto utama bagian Hero (opsional, upload lewat Admin)', nowStr],
    ['TEMPAT_IMAGE_URL', '', 'URL foto suasana Bale Durian pada bagian Showcase Tempat', nowStr],
    ['MAPS_URL', 'https://maps.app.goo.gl/y7rCPHQgNmJtpYLN9', 'Tautan Google Maps lokasi Bale Durian untuk QR Code & tombol rute', nowStr]
  ];
  ensureSheetSafe_(ss, SHEET_NAMES.PENGATURAN, pengaturanHeaders, pengaturanSamples, '#0B3B36');
  ensureSettingKeySafe_(ss, 'MAPS_URL', 'https://maps.app.goo.gl/y7rCPHQgNmJtpYLN9', 'Tautan Google Maps lokasi Bale Durian untuk QR Code & tombol rute');

  // 5. GaleriDurian (Indeks 0..6)
  var galeriHeaders = [
    'ID Galeri',
    'Judul Foto',
    'Keterangan',
    'Kategori',
    'URL Foto',
    'Status',
    'Diperbarui'
  ];
  var galeriSamples = [
    [
      'GAL-' + periodYm + '-001',
      'Panen Musang King Segar',
      'Buah durian matang pohon pilihan yang baru dipetik dan siap dinikmati di saung.',
      'Panen Segar',
      '',
      'Tampil',
      nowStr
    ],
    [
      'GAL-' + periodYm + '-002',
      'Daging Tebal Kuning Keemasan',
      'Tekstur lembut creamy dan manis legit yang menggugah selera.',
      'Kupasan & Daging',
      '',
      'Tampil',
      nowStr
    ],
    [
      'GAL-' + periodYm + '-003',
      'Suasana Saung Asri Bale Durian',
      'Area santai bersama keluarga di tengah kebun sejuk dan nyaman.',
      'Suasana Kebun',
      '',
      'Tampil',
      nowStr
    ]
  ];
  ensureSheetSafe_(ss, SHEET_NAMES.GALERI, galeriHeaders, galeriSamples, '#0B3B36');

  // 6. UlasanDurian (Indeks 0..8)
  var ulasanHeaders = [
    'ID Ulasan',
    'ID Produk',
    'Nama Produk',
    'Nama Pengulas',
    'Rating',
    'Komentar',
    'Status',
    'Waktu Dibuat',
    'Diperbarui'
  ];
  var ulasanSamples = [
    [
      'ULN-' + periodYm + '-001',
      'DUR-' + periodYm + '-001',
      'Durian Musang King',
      'Raka Pratama',
      5,
      'Dagingnya tebal sekali, kuning legit dan ada pahit manis khas Musang King. Saungnya juga sejuk!',
      'Tampil',
      nowStr,
      nowStr
    ],
    [
      'ULN-' + periodYm + '-002',
      'DUR-' + periodYm + '-002',
      'Durian Black Thorn (Duri Hitam)',
      'Sari Dewi',
      5,
      'Teksturnya super creamy dan aromanya harum banget. Pasti pesan lagi kalau ke Bale Durian.',
      'Tampil',
      nowStr,
      nowStr
    ]
  ];
  ensureSheetSafe_(ss, SHEET_NAMES.ULASAN, ulasanHeaders, ulasanSamples, '#0B3B36');

  // Pastikan Password Admin terinisialisasi di Script Properties jika belum ada
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_PASSWORD')) {
    props.setProperty('ADMIN_PASSWORD', DEFAULT_ADMIN_PASSWORD);
  }

  // Pastikan folder media di Google Drive siap
  ensureDriveFolder_();

  return 'Setup & Safe Migration Bale Durian berhasil dijalankan.';
}

/**
 * Helper idempoten untuk memastikan sheet ada, header sinkron di kanan,
 * dan data sampel hanya diisi saat sheet kosong.
 */
function ensureSheetSafe_(ss, sheetName, headers, sampleRows, headerColor) {
  var sheet = ss.getSheetByName(sheetName);
  var isNew = false;

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    isNew = true;
  }

  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();

  if (lastRow === 0 || lastCol === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    styleHeaderRow_(sheet, headers.length, headerColor);
    sheet.setFrozenRows(1);
    lastRow = 1;
    lastCol = headers.length;
  } else if (lastCol < headers.length) {
    // Safe Migration: tambahkan kolom baru di sebelah paling kanan tanpa merusak data lama
    var newHeaders = headers.slice(lastCol);
    sheet.getRange(1, lastCol + 1, 1, newHeaders.length).setValues([newHeaders]);
    styleHeaderRow_(sheet, headers.length, headerColor);
  }

  // Isi data contoh hanya jika sheet benar-benar kosong (belum ada baris data)
  if ((isNew || sheet.getLastRow() <= 1) && sampleRows && sampleRows.length > 0) {
    sheet.getRange(2, 1, sampleRows.length, headers.length).setValues(sampleRows);
  }

  return sheet;
}

/**
 * Memberi tampilan rapi pada baris header spreadsheet.
 */
function styleHeaderRow_(sheet, totalCols, bgHex) {
  var range = sheet.getRange(1, 1, 1, totalCols);
  range.setBackground(bgHex || '#0B3B36');
  range.setFontColor('#F3E7D8');
  range.setFontWeight('bold');
  range.setVerticalAlignment('middle');
}

/**
 * Memastikan kunci pengaturan baru ditambahkan secara aman jika belum ada di sheet Pengaturan.
 */
function ensureSettingKeySafe_(ss, key, defaultValue, description) {
  var sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet || sheet.getLastRow() <= 1) return;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim() === key) {
      return;
    }
  }
  var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');
  sheet.appendRow([key, defaultValue, description || 'Pengaturan sistem', nowStr]);
}

/**
 * Mengambil atau membuat folder penyimpanan media di Google Drive.
 */
function ensureDriveFolder_() {
  var folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(DRIVE_FOLDER_NAME);
}
