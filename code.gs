/**
 * ============================================================================
 * BALE DURIAN — Backend Controller & API (code.gs)
 * ============================================================================
 * Standar Arsitektur:
 * - Pembacaan/penulisan kolom menggunakan indeks array konstan (COL_*).
 * - Pencarian, filter, dan pagination murni dieksekusi di backend.
 * - Penomoran ID sekuensial (MAX + 1) dilindungi LockService.
 * - Autentikasi Admin menggunakan ScriptProperties + token sesi di CacheService.
 * ============================================================================
 */

var COL_PRODUK = {
  ID: 0,
  NAMA: 1,
  KATEGORI: 2,
  DESKRIPSI: 3,
  HARGA: 4,
  SATUAN: 5,
  STOK: 6,
  STATUS: 7,
  URL_FOTO: 8,
  UPDATED_AT: 9
};

var COL_TEMPAT = {
  ID: 0,
  NAMA: 1,
  KAPASITAS: 2,
  FASILITAS: 3,
  STATUS: 4,
  URL_FOTO: 5,
  UPDATED_AT: 6
};

var COL_RESERVASI = {
  KODE: 0,
  NAMA_PEMBELI: 1,
  NO_WA: 2,
  ID_TEMPAT: 3,
  NAMA_TEMPAT: 4,
  TANGGAL: 5,
  JAM: 6,
  JUMLAH_ORANG: 7,
  PESANAN_DURIAN: 8,
  CATATAN: 9,
  STATUS: 10,
  CREATED_AT: 11,
  UPDATED_AT: 12
};

var COL_PENGATURAN = {
  KUNCI: 0,
  NILAI: 1,
  KETERANGAN: 2,
  UPDATED_AT: 3
};

var COL_GALERI = {
  ID: 0,
  JUDUL: 1,
  KETERANGAN: 2,
  KATEGORI: 3,
  URL_FOTO: 4,
  STATUS: 5,
  UPDATED_AT: 6
};

var COL_ULASAN = {
  ID: 0,
  ID_PRODUK: 1,
  NAMA_PRODUK: 2,
  NAMA_PENGULAS: 3,
  RATING: 4,
  KOMENTAR: 5,
  STATUS: 6,
  CREATED_AT: 7,
  UPDATED_AT: 8
};

/**
 * Router utama Google Apps Script Web App.
 * - Jika ada parameter ?action=... : melayani JSON API untuk frontend Vercel.
 * - Tanpa ?action : melayani antarmuka HTML bawaan Apps Script (index / ?page=admin).
 */
function doGet(e) {
  ensureInitialized_();
  var params = (e && e.parameter) ? e.parameter : {};
  var action = params.action ? String(params.action).trim() : '';

  if (action) {
    try {
      var data = dispatchGetAction_(action, params);
      return jsonOutput_({ ok: true, data: data });
    } catch (err) {
      return jsonOutput_({ ok: false, error: err && err.message ? err.message : 'Gagal memproses permintaan.' });
    }
  }

  var page = params.page ? String(params.page).toLowerCase().trim() : '';
  var templateName = (page === 'admin') ? 'admin' : 'index';
  var title = (page === 'admin') ? 'Admin Panel — Bale Durian' : 'Bale Durian — Ragam Durian & Reservasi Saung';

  var template = HtmlService.createTemplateFromFile(templateName);
  template.appUrl = getWebAppUrlSafe_();

  return template
    .evaluate()
    .setTitle(title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=5')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Endpoint JSON API POST untuk frontend Vercel (menggunakan payload text/plain agar bebas CORS preflight).
 */
function doPost(e) {
  ensureInitialized_();
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var req = JSON.parse(raw);
    var action = sanitizeText_(req.action);
    var data = dispatchPostAction_(action, req);
    return jsonOutput_({ ok: true, data: data });
  } catch (err) {
    return jsonOutput_({ ok: false, error: err && err.message ? err.message : 'Terjadi kesalahan pada server.' });
  }
}

function jsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function dispatchGetAction_(action, params) {
  if (action === 'publicBootstrap') return getPublicBootstrap();
  if (action === 'publicProducts') return getPublicProducts(params);
  if (action === 'publicAreas') return getPublicAreas(params);
  if (action === 'publicGallery') return getPublicGallery(params);
  if (action === 'publicProductReviews') return getPublicProductReviews(params);
  throw new Error('Action GET tidak dikenal: ' + action);
}

function dispatchPostAction_(action, req) {
  var token = req.token || '';
  var params = req.params || {};

  if (action === 'publicBootstrap') return getPublicBootstrap();
  if (action === 'publicProducts') return getPublicProducts(params);
  if (action === 'publicAreas') return getPublicAreas(params);
  if (action === 'publicGallery') return getPublicGallery(params);
  if (action === 'getPublicProductReviews') return getPublicProductReviews(params);
  if (action === 'createProductReview') return createProductReview(req.payload || {});
  if (action === 'createReservation') return createReservation(req.payload || {});

  if (action === 'verifyAdminLogin') return verifyAdminLogin(req.password);
  if (action === 'checkAdminSession') return checkAdminSession(token);
  if (action === 'logoutAdmin') return logoutAdmin(token);

  if (action === 'getAdminDashboardSummary') return getAdminDashboardSummary(token);
  if (action === 'getAdminNextId') return getAdminNextId(token, req.type);
  if (action === 'getAdminReservations') return getAdminReservations(token, params);
  if (action === 'updateAdminReservationStatus') return updateAdminReservationStatus(token, req.kode, req.newStatus);

  if (action === 'getAdminProducts') return getAdminProducts(token, params);
  if (action === 'saveAdminProduct') return saveAdminProduct(token, req.payload || {});
  if (action === 'deleteAdminProduct') return deleteAdminProduct(token, req.id);

  if (action === 'getAdminAreas') return getAdminAreas(token, params);
  if (action === 'saveAdminArea') return saveAdminArea(token, req.payload || {});
  if (action === 'deleteAdminArea') return deleteAdminArea(token, req.id);

  if (action === 'getAdminGallery') return getAdminGallery(token, params);
  if (action === 'saveAdminGallery') return saveAdminGallery(token, req.payload || {});
  if (action === 'deleteAdminGallery') return deleteAdminGallery(token, req.id);

  if (action === 'getAdminReviews') return getAdminReviews(token, params);
  if (action === 'updateAdminReviewStatus') return updateAdminReviewStatus(token, req.id, req.newStatus);
  if (action === 'deleteAdminReview') return deleteAdminReview(token, req.id);

  if (action === 'saveStoreSettings') return saveStoreSettings(token, req.payload || {});
  if (action === 'uploadImageToDrive') return uploadImageToDrive(token, req.fileData || {});

  throw new Error('Action POST tidak dikenal: ' + action);
}

/**
 * Include file partial HTML (styles, script frontend).
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Pastikan database sudah siap sebelum diakses pertama kali.
 */
function ensureInitialized_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;
  if (!ss.getSheetByName(SHEET_NAMES.PRODUK) || !ss.getSheetByName(SHEET_NAMES.PENGATURAN) || !ss.getSheetByName(SHEET_NAMES.GALERI) || !ss.getSheetByName(SHEET_NAMES.ULASAN)) {
    setupDatabase();
  }
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_PASSWORD')) {
    props.setProperty('ADMIN_PASSWORD', DEFAULT_ADMIN_PASSWORD);
  }
}

function getWebAppUrlSafe_() {
  try {
    return ScriptApp.getService().getUrl() || '';
  } catch (err) {
    return '';
  }
}

function nowFormatted_() {
  var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
}

function sanitizeText_(val) {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function toNumberSafe_(val, fallback) {
  var num = Number(val);
  return isNaN(num) ? (fallback || 0) : num;
}

/**
 * Mengambil seluruh baris data (tanpa header) dari sheet.
 */
function readSheetRows_(sheetName) {
  ensureInitialized_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];
  return sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
}

/**
 * Generator ID Sekuensial Anti-Tabrakan (MAX + 1 pada periode berjalan).
 */
function generateNextId_(sheet, colIndex, prefix, periodStr, padLength) {
  var lastRow = sheet.getLastRow();
  var maxSeq = 0;
  var pattern = new RegExp('^' + prefix + '-' + periodStr + '-(\\d+)$');

  if (lastRow > 1) {
    var ids = sheet.getRange(2, colIndex + 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      var val = String(ids[i][0] || '').trim();
      var match = val.match(pattern);
      if (match) {
        var seq = parseInt(match[1], 10);
        if (!isNaN(seq) && seq > maxSeq) {
          maxSeq = seq;
        }
      }
    }
  }

  var nextSeq = maxSeq + 1;
  var strSeq = String(nextSeq);
  while (strSeq.length < (padLength || 3)) {
    strSeq = '0' + strSeq;
  }
  return prefix + '-' + periodStr + '-' + strSeq;
}

/* ==========================================================================
   AUTENTIKASI ADMIN
   ========================================================================== */

function verifyAdminLogin(password) {
  ensureInitialized_();
  var inputPass = sanitizeText_(password);
  var storedPass = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD') || DEFAULT_ADMIN_PASSWORD;

  if (!inputPass || inputPass !== storedPass) {
    return { success: false, message: 'Password admin tidak sesuai.' };
  }

  var token = Utilities.getUuid();
  var cache = CacheService.getScriptCache();
  cache.put('ADMIN_TOKEN_' + token, 'VALID', 21600); // 6 jam

  return {
    success: true,
    token: token,
    message: 'Login berhasil.'
  };
}

function checkAdminSession(token) {
  if (!token) return { valid: false };
  var cache = CacheService.getScriptCache();
  var state = cache.get('ADMIN_TOKEN_' + String(token));
  return { valid: state === 'VALID' };
}

function logoutAdmin(token) {
  if (token) {
    CacheService.getScriptCache().remove('ADMIN_TOKEN_' + String(token));
  }
  return { success: true };
}

function requireAdminAuth_(token) {
  var check = checkAdminSession(token);
  if (!check.valid) {
    throw new Error('Sesi admin habis atau tidak valid. Silakan login ulang.');
  }
}

/* ==========================================================================
   PENGATURAN TOKO (PUBLIC & ADMIN)
   ========================================================================== */

function getStoreSettingsMap_() {
  var rows = readSheetRows_(SHEET_NAMES.PENGATURAN);
  var map = {
    NAMA_TOKO: 'Bale Durian',
    TAGLINE: 'Kebun & Saung Durian Pilihan',
    WHATSAPP_ADMIN: '6281234567890',
    ALAMAT_TOKO: 'Jl. Raya Kebun Durian No. 18, Sejuk Asri',
    JAM_BUKA: 'Setiap Hari, 10.00 - 21.00 WIB',
    HERO_IMAGE_URL: '',
    TEMPAT_IMAGE_URL: '',
    MAPS_URL: 'https://maps.app.goo.gl/y7rCPHQgNmJtpYLN9'
  };
  for (var i = 0; i < rows.length; i++) {
    var k = sanitizeText_(rows[i][COL_PENGATURAN.KUNCI]);
    var v = sanitizeText_(rows[i][COL_PENGATURAN.NILAI]);
    if (k) {
      map[k] = v;
    }
  }
  map.HERO_IMAGE_URL = normalizeImageUrl_(map.HERO_IMAGE_URL);
  map.TEMPAT_IMAGE_URL = normalizeImageUrl_(map.TEMPAT_IMAGE_URL);
  return map;
}

function getStoreSettingsList_() {
  var rows = readSheetRows_(SHEET_NAMES.PENGATURAN);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var k = sanitizeText_(rows[i][COL_PENGATURAN.KUNCI]);
    if (!k) continue;
    list.push({
      kunci: k,
      nilai: sanitizeText_(rows[i][COL_PENGATURAN.NILAI]),
      keterangan: sanitizeText_(rows[i][COL_PENGATURAN.KETERANGAN]),
      updatedAt: formatCellDateTime_(rows[i][COL_PENGATURAN.UPDATED_AT])
    });
  }
  return list;
}

function saveStoreSettings(token, payload) {
  requireAdminAuth_(token);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
    var rows = readSheetRows_(SHEET_NAMES.PENGATURAN);
    var nowStr = nowFormatted_();

    var updates = {
      NAMA_TOKO: sanitizeText_(payload.namaToko) || 'Bale Durian',
      TAGLINE: sanitizeText_(payload.tagline) || 'Kebun & Saung Durian Pilihan',
      WHATSAPP_ADMIN: normalizePhoneWA_(payload.whatsappAdmin) || '6281234567890',
      ALAMAT_TOKO: sanitizeText_(payload.alamatToko),
      JAM_BUKA: sanitizeText_(payload.jamBuka),
      HERO_IMAGE_URL: normalizeImageUrl_(payload.heroImageUrl),
      TEMPAT_IMAGE_URL: normalizeImageUrl_(payload.tempatImageUrl),
      MAPS_URL: sanitizeText_(payload.mapsUrl) || 'https://maps.app.goo.gl/y7rCPHQgNmJtpYLN9'
    };

    var keyToRowIndex = {};
    for (var i = 0; i < rows.length; i++) {
      var k = sanitizeText_(rows[i][COL_PENGATURAN.KUNCI]);
      if (k) keyToRowIndex[k] = i + 2;
    }

    var keys = Object.keys(updates);
    for (var j = 0; j < keys.length; j++) {
      var key = keys[j];
      if (keyToRowIndex[key]) {
        sheet.getRange(keyToRowIndex[key], COL_PENGATURAN.NILAI + 1).setValue(updates[key]);
        sheet.getRange(keyToRowIndex[key], COL_PENGATURAN.UPDATED_AT + 1).setValue(nowStr);
      } else {
        sheet.appendRow([key, updates[key], 'Pengaturan sistem', nowStr]);
      }
    }

    if (payload.newAdminPassword && sanitizeText_(payload.newAdminPassword).length >= 4) {
      PropertiesService.getScriptProperties().setProperty('ADMIN_PASSWORD', sanitizeText_(payload.newAdminPassword));
    }

    return {
      success: true,
      settings: getStoreSettingsMap_(),
      settingsList: getStoreSettingsList_(),
      message: 'Pengaturan berhasil disimpan.'
    };
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   ENDPOINT PUBLIK (HOMEPAGE SHOWCASE & RESERVASI)
   ========================================================================== */

function getPublicBootstrap() {
  var settings = getStoreSettingsMap_();
  var productsRes = getPublicProducts({ limit: 8, offset: 0, search: '', category: 'Semua' });
  var areasRes = getPublicAreas({ limit: 20, offset: 0, search: '' });
  var galleryRes = getPublicGallery({ limit: 8, offset: 0, search: '', category: 'Semua' });
  var availableProducts = getAvailableDurianQuickList_();

  return {
    settings: settings,
    products: productsRes,
    areas: areasRes,
    gallery: galleryRes,
    availableProducts: availableProducts,
    webAppUrl: getWebAppUrlSafe_()
  };
}

function getAvailableDurianQuickList_() {
  var rows = readSheetRows_(SHEET_NAMES.PRODUK);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var status = sanitizeText_(rows[i][COL_PRODUK.STATUS]);
    var stok = toNumberSafe_(rows[i][COL_PRODUK.STOK], 0);
    if (status === 'Tersedia' && stok > 0) {
      list.push({
        id: sanitizeText_(rows[i][COL_PRODUK.ID]),
        nama: sanitizeText_(rows[i][COL_PRODUK.NAMA]),
        harga: toNumberSafe_(rows[i][COL_PRODUK.HARGA], 0),
        satuan: sanitizeText_(rows[i][COL_PRODUK.SATUAN]) || 'Kg',
        stok: stok
      });
    }
  }
  return list;
}

/**
 * Search, Filter & Pagination Murni di Backend untuk Produk Publik.
 */
function getPublicProducts(params) {
  params = params || {};
  var search = sanitizeText_(params.search).toLowerCase();
  var category = sanitizeText_(params.category) || 'Semua';
  var limit = Math.max(1, Math.min(50, toNumberSafe_(params.limit, 8)));
  var offset = Math.max(0, toNumberSafe_(params.offset, 0));

  var rows = readSheetRows_(SHEET_NAMES.PRODUK);
  var ratingMap = getProductRatingSummaryMap_();
  var categoriesMap = { 'Semua': true };
  var filtered = [];

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var id = sanitizeText_(row[COL_PRODUK.ID]);
    if (!id) continue;

    var nama = sanitizeText_(row[COL_PRODUK.NAMA]);
    var kat = sanitizeText_(row[COL_PRODUK.KATEGORI]) || 'Umum';
    var deskripsi = sanitizeText_(row[COL_PRODUK.DESKRIPSI]);
    var harga = toNumberSafe_(row[COL_PRODUK.HARGA], 0);
    var satuan = sanitizeText_(row[COL_PRODUK.SATUAN]) || 'Kg';
    var stok = toNumberSafe_(row[COL_PRODUK.STOK], 0);
    var status = sanitizeText_(row[COL_PRODUK.STATUS]) || 'Tersedia';
    var urlFoto = normalizeImageUrl_(row[COL_PRODUK.URL_FOTO]);
    var ratingInfo = ratingMap[id] || { avgRating: 0, reviewCount: 0 };

    categoriesMap[kat] = true;

    if (category !== 'Semua' && kat.toLowerCase() !== category.toLowerCase()) {
      continue;
    }
    if (search) {
      var hay = (nama + ' ' + kat + ' ' + deskripsi + ' ' + id).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }

    filtered.push({
      id: id,
      nama: nama,
      kategori: kat,
      deskripsi: deskripsi,
      harga: harga,
      satuan: satuan,
      stok: stok,
      status: status,
      urlFoto: urlFoto,
      avgRating: ratingInfo.avgRating,
      reviewCount: ratingInfo.reviewCount,
      updatedAt: formatCellDateTime_(row[COL_PRODUK.UPDATED_AT])
    });
  }

  var total = filtered.length;
  var items = filtered.slice(offset, offset + limit);

  return {
    items: items,
    total: total,
    limit: limit,
    offset: offset,
    hasMore: (offset + items.length) < total,
    categories: Object.keys(categoriesMap)
  };
}

/**
 * Search & Pagination Backend untuk Area / Saung Publik.
 */
function getPublicAreas(params) {
  params = params || {};
  var search = sanitizeText_(params.search).toLowerCase();
  var limit = Math.max(1, Math.min(50, toNumberSafe_(params.limit, 20)));
  var offset = Math.max(0, toNumberSafe_(params.offset, 0));

  var rows = readSheetRows_(SHEET_NAMES.TEMPAT);
  var filtered = [];

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var id = sanitizeText_(row[COL_TEMPAT.ID]);
    if (!id) continue;

    var status = sanitizeText_(row[COL_TEMPAT.STATUS]) || 'Aktif';
    if (status === 'Nonaktif') continue;

    var nama = sanitizeText_(row[COL_TEMPAT.NAMA]);
    var kapasitas = sanitizeText_(row[COL_TEMPAT.KAPASITAS]);
    var fasilitas = sanitizeText_(row[COL_TEMPAT.FASILITAS]);

    if (search) {
      var hay = (nama + ' ' + kapasitas + ' ' + fasilitas).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }

    filtered.push({
      id: id,
      nama: nama,
      kapasitas: kapasitas,
      fasilitas: fasilitas,
      status: status,
      urlFoto: normalizeImageUrl_(row[COL_TEMPAT.URL_FOTO]),
      updatedAt: formatCellDateTime_(row[COL_TEMPAT.UPDATED_AT])
    });
  }

  var total = filtered.length;
  var items = filtered.slice(offset, offset + limit);

  return {
    items: items,
    total: total,
    limit: limit,
    offset: offset,
    hasMore: (offset + items.length) < total
  };
}

/**
 * Menyimpan reservasi baru dari Pembeli dengan ID sekuensial & LockService.
 */
function createReservation(payload) {
  ensureInitialized_();
  payload = payload || {};

  var namaPembeli = sanitizeText_(payload.namaPembeli);
  var noWa = sanitizeText_(payload.noWa);
  var idTempat = sanitizeText_(payload.idTempat);
  var tanggal = sanitizeText_(payload.tanggal);
  var jam = sanitizeText_(payload.jam);
  var jumlahOrang = toNumberSafe_(payload.jumlahOrang, 1);
  var pesananDurian = sanitizeText_(payload.pesananDurian);
  var catatan = sanitizeText_(payload.catatan);

  if (!namaPembeli || !noWa || !idTempat || !tanggal || !jam) {
    return { success: false, message: 'Mohon lengkapi nama, nomor WhatsApp, pilihan area/saung, tanggal, dan jam kunjungan.' };
  }
  if (jumlahOrang < 1) {
    return { success: false, message: 'Jumlah orang minimal 1.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheetTempat = ss.getSheetByName(SHEET_NAMES.TEMPAT);
    var tempatRows = readSheetRows_(SHEET_NAMES.TEMPAT);
    var namaTempat = '';
    var tempatStatus = '';

    for (var i = 0; i < tempatRows.length; i++) {
      if (sanitizeText_(tempatRows[i][COL_TEMPAT.ID]) === idTempat) {
        namaTempat = sanitizeText_(tempatRows[i][COL_TEMPAT.NAMA]);
        tempatStatus = sanitizeText_(tempatRows[i][COL_TEMPAT.STATUS]);
        break;
      }
    }

    if (!namaTempat) {
      return { success: false, message: 'Area/Saung yang dipilih tidak ditemukan.' };
    }
    if (tempatStatus === 'Nonaktif') {
      return { success: false, message: 'Area/Saung tersebut sedang tidak aktif.' };
    }

    var sheetRsv = ss.getSheetByName(SHEET_NAMES.RESERVASI);
    var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
    var periodYmd = Utilities.formatDate(new Date(), tz, 'yyyyMMdd');
    var kodeRsv = generateNextId_(sheetRsv, COL_RESERVASI.KODE, 'RSV', periodYmd, 3);
    var createdAt = nowFormatted_();

    var rowData = [
      kodeRsv,
      namaPembeli,
      noWa,
      idTempat,
      namaTempat,
      tanggal,
      jam,
      jumlahOrang,
      pesananDurian || '-',
      catatan || '-',
      'Menunggu',
      createdAt,
      createdAt
    ];
    sheetRsv.appendRow(rowData);

    var settings = getStoreSettingsMap_();

    return {
      success: true,
      message: 'Reservasi berhasil dikirim!',
      reservation: {
        kode: kodeRsv,
        namaPembeli: namaPembeli,
        noWa: noWa,
        idTempat: idTempat,
        namaTempat: namaTempat,
        tanggal: tanggal,
        jam: jam,
        jumlahOrang: jumlahOrang,
        pesananDurian: pesananDurian || '-',
        catatan: catatan || '-',
        status: 'Menunggu',
        createdAt: createdAt,
        updatedAt: createdAt
      },
      whatsappAdmin: settings.WHATSAPP_ADMIN
    };
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   ENDPOINT ADMIN (DASHBOARD, CRUD PRODUK, CRUD TEMPAT, RESERVASI, DRIVE)
   ========================================================================== */

function getAdminDashboardSummary(token) {
  requireAdminAuth_(token);
  var produkRows = readSheetRows_(SHEET_NAMES.PRODUK);
  var tempatRows = readSheetRows_(SHEET_NAMES.TEMPAT);
  var rsvRows = readSheetRows_(SHEET_NAMES.RESERVASI);
  var ulasanRows = readSheetRows_(SHEET_NAMES.ULASAN);
  var settings = getStoreSettingsMap_();

  var totalProduk = 0;
  var produkTersediaCount = 0;
  var totalStokTersedia = 0;
  for (var i = 0; i < produkRows.length; i++) {
    if (sanitizeText_(produkRows[i][COL_PRODUK.ID])) {
      totalProduk++;
      var pStok = toNumberSafe_(produkRows[i][COL_PRODUK.STOK], 0);
      if (sanitizeText_(produkRows[i][COL_PRODUK.STATUS]) === 'Tersedia' && pStok > 0) {
        produkTersediaCount++;
        totalStokTersedia += pStok;
      }
    }
  }

  var totalArea = 0;
  var areaAktif = 0;
  for (var j = 0; j < tempatRows.length; j++) {
    if (sanitizeText_(tempatRows[j][COL_TEMPAT.ID])) {
      totalArea++;
      if (sanitizeText_(tempatRows[j][COL_TEMPAT.STATUS]) === 'Aktif') {
        areaAktif++;
      }
    }
  }

  var rsvTotal = 0;
  var rsvMenunggu = 0;
  var rsvDikonfirmasi = 0;
  var rsvList = [];
  for (var k = 0; k < rsvRows.length; k++) {
    var kodeRsv = sanitizeText_(rsvRows[k][COL_RESERVASI.KODE]);
    if (!kodeRsv) continue;
    rsvTotal++;
    var rStatus = sanitizeText_(rsvRows[k][COL_RESERVASI.STATUS]) || 'Menunggu';
    if (rStatus === 'Menunggu') rsvMenunggu++;
    if (rStatus === 'Dikonfirmasi' || rStatus === 'Selesai') rsvDikonfirmasi++;
    if (rStatus !== 'Dibatalkan') {
      rsvList.push({
        kode: kodeRsv,
        namaPembeli: sanitizeText_(rsvRows[k][COL_RESERVASI.NAMA_PEMBELI]),
        namaTempat: sanitizeText_(rsvRows[k][COL_RESERVASI.NAMA_TEMPAT]),
        tanggal: formatCellDate_(rsvRows[k][COL_RESERVASI.TANGGAL]),
        jam: formatCellTime_(rsvRows[k][COL_RESERVASI.JAM]),
        jumlahOrang: toNumberSafe_(rsvRows[k][COL_RESERVASI.JUMLAH_ORANG], 1),
        status: rStatus
      });
    }
  }
  rsvList.reverse();

  var totalUlasan = 0;
  var sumRating = 0;
  var reviewList = [];
  for (var u = 0; u < ulasanRows.length; u++) {
    var uId = sanitizeText_(ulasanRows[u][COL_ULASAN.ID]);
    if (!uId) continue;
    var uStatus = sanitizeText_(ulasanRows[u][COL_ULASAN.STATUS]) || 'Tampil';
    if (uStatus !== 'Tampil') continue;
    var uRating = Math.max(1, Math.min(5, toNumberSafe_(ulasanRows[u][COL_ULASAN.RATING], 5)));
    totalUlasan++;
    sumRating += uRating;
    reviewList.push({
      id: uId,
      namaProduk: sanitizeText_(ulasanRows[u][COL_ULASAN.NAMA_PRODUK]),
      namaPengulas: sanitizeText_(ulasanRows[u][COL_ULASAN.NAMA_PENGULAS]),
      rating: uRating,
      komentar: sanitizeText_(ulasanRows[u][COL_ULASAN.KOMENTAR]),
      createdAt: formatCellDateTime_(ulasanRows[u][COL_ULASAN.CREATED_AT])
    });
  }
  reviewList.reverse();
  var avgRating = totalUlasan > 0 ? Math.round((sumRating / totalUlasan) * 10) / 10 : 0;

  return {
    metrics: {
      totalProduk: totalProduk,
      produkTersediaCount: produkTersediaCount,
      totalStokTersedia: totalStokTersedia,
      rsvMenunggu: rsvMenunggu,
      rsvDikonfirmasi: rsvDikonfirmasi,
      rsvTotal: rsvTotal,
      areaAktif: areaAktif,
      totalArea: totalArea,
      totalUlasan: totalUlasan,
      avgRating: avgRating
    },
    upcomingReservations: rsvList.slice(0, 5),
    recentReviews: reviewList.slice(0, 3),
    settings: settings,
    settingsList: getStoreSettingsList_(),
    webAppUrl: getWebAppUrlSafe_()
  };
}

function getAdminNextId(token, type) {
  requireAdminAuth_(token);
  ensureInitialized_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  var periodYm = Utilities.formatDate(new Date(), tz, 'yyyyMM');

  if (type === 'produk') {
    var sheetP = ss.getSheetByName(SHEET_NAMES.PRODUK);
    return { nextId: generateNextId_(sheetP, COL_PRODUK.ID, 'DUR', periodYm, 3) };
  }
  if (type === 'tempat') {
    var sheetT = ss.getSheetByName(SHEET_NAMES.TEMPAT);
    return { nextId: generateNextId_(sheetT, COL_TEMPAT.ID, 'TMP', periodYm, 3) };
  }
  if (type === 'galeri') {
    var sheetG = ss.getSheetByName(SHEET_NAMES.GALERI);
    return { nextId: generateNextId_(sheetG, COL_GALERI.ID, 'GAL', periodYm, 3) };
  }
  return { nextId: '' };
}

/**
 * Search, Filter & Pagination Backend untuk Admin Produk.
 */
function getAdminProducts(token, params) {
  requireAdminAuth_(token);
  params = params || {};
  var search = sanitizeText_(params.search).toLowerCase();
  var statusFilter = sanitizeText_(params.status) || 'Semua';
  var limit = Math.max(1, Math.min(50, toNumberSafe_(params.limit, 10)));
  var offset = Math.max(0, toNumberSafe_(params.offset, 0));

  var rows = readSheetRows_(SHEET_NAMES.PRODUK);
  var ratingMap = getProductRatingSummaryMap_();
  var filtered = [];

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var id = sanitizeText_(row[COL_PRODUK.ID]);
    if (!id) continue;

    var status = sanitizeText_(row[COL_PRODUK.STATUS]) || 'Tersedia';
    if (statusFilter !== 'Semua' && status !== statusFilter) continue;

    var nama = sanitizeText_(row[COL_PRODUK.NAMA]);
    var kategori = sanitizeText_(row[COL_PRODUK.KATEGORI]);
    var deskripsi = sanitizeText_(row[COL_PRODUK.DESKRIPSI]);
    var ratingInfo = ratingMap[id] || { avgRating: 0, reviewCount: 0 };

    if (search) {
      var hay = (id + ' ' + nama + ' ' + kategori + ' ' + deskripsi).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }

    filtered.push({
      id: id,
      nama: nama,
      kategori: kategori,
      deskripsi: deskripsi,
      harga: toNumberSafe_(row[COL_PRODUK.HARGA], 0),
      satuan: sanitizeText_(row[COL_PRODUK.SATUAN]) || 'Kg',
      stok: toNumberSafe_(row[COL_PRODUK.STOK], 0),
      status: status,
      urlFoto: normalizeImageUrl_(row[COL_PRODUK.URL_FOTO]),
      avgRating: ratingInfo.avgRating,
      reviewCount: ratingInfo.reviewCount,
      updatedAt: formatCellDateTime_(row[COL_PRODUK.UPDATED_AT])
    });
  }

  filtered.reverse();
  var total = filtered.length;
  var items = filtered.slice(offset, offset + limit);

  return {
    items: items,
    total: total,
    limit: limit,
    offset: offset,
    hasMore: (offset + items.length) < total
  };
}

/**
 * Create atau Update Produk Durian (CRUD).
 */
function saveAdminProduct(token, payload) {
  requireAdminAuth_(token);
  payload = payload || {};

  var nama = sanitizeText_(payload.nama);
  var kategori = sanitizeText_(payload.kategori) || 'Lokal Pilihan';
  var deskripsi = sanitizeText_(payload.deskripsi);
  var harga = toNumberSafe_(payload.harga, -1);
  var satuan = sanitizeText_(payload.satuan) || 'Kg';
  var stok = Math.max(0, toNumberSafe_(payload.stok, 0));
  var status = sanitizeText_(payload.status) || 'Tersedia';
  var urlFoto = normalizeImageUrl_(payload.urlFoto);
  var isEdit = Boolean(payload.isEdit);
  var targetId = sanitizeText_(payload.id);

  if (!nama || harga < 0) {
    return { success: false, message: 'Nama durian dan harga valid wajib diisi.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.PRODUK);
    var nowStr = nowFormatted_();

    if (isEdit && targetId) {
      var rows = readSheetRows_(SHEET_NAMES.PRODUK);
      var rowNum = -1;
      for (var i = 0; i < rows.length; i++) {
        if (sanitizeText_(rows[i][COL_PRODUK.ID]) === targetId) {
          rowNum = i + 2;
          break;
        }
      }
      if (rowNum === -1) {
        return { success: false, message: 'Produk dengan ID ' + targetId + ' tidak ditemukan.' };
      }

      var updatedRow = [targetId, nama, kategori, deskripsi, harga, satuan, stok, status, urlFoto, nowStr];
      sheet.getRange(rowNum, 1, 1, updatedRow.length).setValues([updatedRow]);
      return { success: true, id: targetId, message: 'Produk durian berhasil diperbarui.' };
    } else {
      var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
      var periodYm = Utilities.formatDate(new Date(), tz, 'yyyyMM');
      var newId = generateNextId_(sheet, COL_PRODUK.ID, 'DUR', periodYm, 3);
      var newRow = [newId, nama, kategori, deskripsi, harga, satuan, stok, status, urlFoto, nowStr];
      sheet.appendRow(newRow);
      return { success: true, id: newId, message: 'Produk durian baru berhasil ditambahkan.' };
    }
  } finally {
    lock.releaseLock();
  }
}

function deleteAdminProduct(token, id) {
  requireAdminAuth_(token);
  var targetId = sanitizeText_(id);
  if (!targetId) return { success: false, message: 'ID produk tidak valid.' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.PRODUK);
    var rows = readSheetRows_(SHEET_NAMES.PRODUK);
    for (var i = 0; i < rows.length; i++) {
      if (sanitizeText_(rows[i][COL_PRODUK.ID]) === targetId) {
        sheet.deleteRow(i + 2);
        return { success: true, message: 'Produk durian berhasil dihapus.' };
      }
    }
    return { success: false, message: 'Produk tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   CRUD AREA / SAUNG TEMPAT (ADMIN)
   ========================================================================== */

function getAdminAreas(token, params) {
  requireAdminAuth_(token);
  params = params || {};
  var search = sanitizeText_(params.search).toLowerCase();
  var statusFilter = sanitizeText_(params.status) || 'Semua';
  var limit = Math.max(1, Math.min(50, toNumberSafe_(params.limit, 10)));
  var offset = Math.max(0, toNumberSafe_(params.offset, 0));

  var rows = readSheetRows_(SHEET_NAMES.TEMPAT);
  var filtered = [];

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var id = sanitizeText_(row[COL_TEMPAT.ID]);
    if (!id) continue;

    var status = sanitizeText_(row[COL_TEMPAT.STATUS]) || 'Aktif';
    if (statusFilter !== 'Semua' && status !== statusFilter) continue;

    var nama = sanitizeText_(row[COL_TEMPAT.NAMA]);
    var kapasitas = sanitizeText_(row[COL_TEMPAT.KAPASITAS]);
    var fasilitas = sanitizeText_(row[COL_TEMPAT.FASILITAS]);

    if (search) {
      var hay = (id + ' ' + nama + ' ' + kapasitas + ' ' + fasilitas).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }

    filtered.push({
      id: id,
      nama: nama,
      kapasitas: kapasitas,
      fasilitas: fasilitas,
      status: status,
      urlFoto: normalizeImageUrl_(row[COL_TEMPAT.URL_FOTO]),
      updatedAt: formatCellDateTime_(row[COL_TEMPAT.UPDATED_AT])
    });
  }

  filtered.reverse();
  var total = filtered.length;
  var items = filtered.slice(offset, offset + limit);

  return {
    items: items,
    total: total,
    limit: limit,
    offset: offset,
    hasMore: (offset + items.length) < total
  };
}

function saveAdminArea(token, payload) {
  requireAdminAuth_(token);
  payload = payload || {};

  var nama = sanitizeText_(payload.nama);
  var kapasitas = sanitizeText_(payload.kapasitas) || '4 - 6 Orang';
  var fasilitas = sanitizeText_(payload.fasilitas);
  var status = sanitizeText_(payload.status) || 'Aktif';
  var urlFoto = normalizeImageUrl_(payload.urlFoto);
  var isEdit = Boolean(payload.isEdit);
  var targetId = sanitizeText_(payload.id);

  if (!nama) {
    return { success: false, message: 'Nama area/saung wajib diisi.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.TEMPAT);
    var nowStr = nowFormatted_();

    if (isEdit && targetId) {
      var rows = readSheetRows_(SHEET_NAMES.TEMPAT);
      var rowNum = -1;
      for (var i = 0; i < rows.length; i++) {
        if (sanitizeText_(rows[i][COL_TEMPAT.ID]) === targetId) {
          rowNum = i + 2;
          break;
        }
      }
      if (rowNum === -1) {
        return { success: false, message: 'Area/Saung tidak ditemukan.' };
      }
      var updatedRow = [targetId, nama, kapasitas, fasilitas, status, urlFoto, nowStr];
      sheet.getRange(rowNum, 1, 1, updatedRow.length).setValues([updatedRow]);
      return { success: true, id: targetId, message: 'Data area/saung berhasil diperbarui.' };
    } else {
      var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
      var periodYm = Utilities.formatDate(new Date(), tz, 'yyyyMM');
      var newId = generateNextId_(sheet, COL_TEMPAT.ID, 'TMP', periodYm, 3);
      var newRow = [newId, nama, kapasitas, fasilitas, status, urlFoto, nowStr];
      sheet.appendRow(newRow);
      return { success: true, id: newId, message: 'Area/Saung baru berhasil ditambahkan.' };
    }
  } finally {
    lock.releaseLock();
  }
}

function deleteAdminArea(token, id) {
  requireAdminAuth_(token);
  var targetId = sanitizeText_(id);
  if (!targetId) return { success: false, message: 'ID tempat tidak valid.' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.TEMPAT);
    var rows = readSheetRows_(SHEET_NAMES.TEMPAT);
    for (var i = 0; i < rows.length; i++) {
      if (sanitizeText_(rows[i][COL_TEMPAT.ID]) === targetId) {
        sheet.deleteRow(i + 2);
        return { success: true, message: 'Area/Saung berhasil dihapus.' };
      }
    }
    return { success: false, message: 'Area/Saung tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   MANAJEMEN RESERVASI (ADMIN)
   ========================================================================== */

function getAdminReservations(token, params) {
  requireAdminAuth_(token);
  params = params || {};
  var search = sanitizeText_(params.search).toLowerCase();
  var statusFilter = sanitizeText_(params.status) || 'Semua';
  var limit = Math.max(1, Math.min(50, toNumberSafe_(params.limit, 10)));
  var offset = Math.max(0, toNumberSafe_(params.offset, 0));

  var rows = readSheetRows_(SHEET_NAMES.RESERVASI);
  var filtered = [];

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var kode = sanitizeText_(row[COL_RESERVASI.KODE]);
    if (!kode) continue;

    var status = sanitizeText_(row[COL_RESERVASI.STATUS]) || 'Menunggu';
    if (statusFilter !== 'Semua' && status !== statusFilter) continue;

    var namaPembeli = sanitizeText_(row[COL_RESERVASI.NAMA_PEMBELI]);
    var noWa = sanitizeText_(row[COL_RESERVASI.NO_WA]);
    var namaTempat = sanitizeText_(row[COL_RESERVASI.NAMA_TEMPAT]);
    var tanggal = formatCellDate_(row[COL_RESERVASI.TANGGAL]);
    var jam = formatCellTime_(row[COL_RESERVASI.JAM]);

    if (search) {
      var hay = (kode + ' ' + namaPembeli + ' ' + noWa + ' ' + namaTempat + ' ' + tanggal).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }

    filtered.push({
      kode: kode,
      namaPembeli: namaPembeli,
      noWa: noWa,
      waNormalized: normalizePhoneWA_(noWa),
      idTempat: sanitizeText_(row[COL_RESERVASI.ID_TEMPAT]),
      namaTempat: namaTempat,
      tanggal: tanggal,
      jam: jam,
      jumlahOrang: toNumberSafe_(row[COL_RESERVASI.JUMLAH_ORANG], 1),
      pesananDurian: sanitizeText_(row[COL_RESERVASI.PESANAN_DURIAN]),
      catatan: sanitizeText_(row[COL_RESERVASI.CATATAN]),
      status: status,
      createdAt: formatCellDateTime_(row[COL_RESERVASI.CREATED_AT]),
      updatedAt: formatCellDateTime_(row[COL_RESERVASI.UPDATED_AT]) || formatCellDateTime_(row[COL_RESERVASI.CREATED_AT])
    });
  }

  filtered.reverse();
  var total = filtered.length;
  var items = filtered.slice(offset, offset + limit);

  return {
    items: items,
    total: total,
    limit: limit,
    offset: offset,
    hasMore: (offset + items.length) < total
  };
}

function updateAdminReservationStatus(token, kode, newStatus) {
  requireAdminAuth_(token);
  var targetKode = sanitizeText_(kode);
  var validStatuses = { 'Menunggu': true, 'Dikonfirmasi': true, 'Selesai': true, 'Dibatalkan': true };
  if (!validStatuses[newStatus]) {
    return { success: false, message: 'Status reservasi tidak valid.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.RESERVASI);
    var rows = readSheetRows_(SHEET_NAMES.RESERVASI);

    for (var i = 0; i < rows.length; i++) {
      if (sanitizeText_(rows[i][COL_RESERVASI.KODE]) === targetKode) {
        sheet.getRange(i + 2, COL_RESERVASI.STATUS + 1).setValue(newStatus);
        sheet.getRange(i + 2, COL_RESERVASI.UPDATED_AT + 1).setValue(nowFormatted_());
        return { success: true, message: 'Status reservasi ' + targetKode + ' diubah ke ' + newStatus + '.' };
      }
    }
    return { success: false, message: 'Kode reservasi tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   UPLOAD FOTO KE GOOGLE DRIVE (ADMIN)
   ========================================================================== */

function uploadImageToDrive(token, fileData) {
  requireAdminAuth_(token);
  if (!fileData || !fileData.base64Data) {
    return { success: false, message: 'Data gambar tidak ditemukan.' };
  }

  var allowedTypes = {
    'image/jpeg': true,
    'image/jpg': true,
    'image/png': true,
    'image/webp': true
  };
  var mimeType = sanitizeText_(fileData.mimeType).toLowerCase();
  if (!allowedTypes[mimeType]) {
    return { success: false, message: 'Format gambar harus JPG, PNG, atau WebP.' };
  }

  var rawBase64 = String(fileData.base64Data);
  var commaIdx = rawBase64.indexOf(',');
  if (commaIdx !== -1) {
    rawBase64 = rawBase64.substring(commaIdx + 1);
  }

  var bytes = Utilities.base64Decode(rawBase64);
  if (bytes.length > 5 * 1024 * 1024) {
    return { success: false, message: 'Ukuran file setelah kompresi masih terlalu besar (maks 5 MB).' };
  }

  var safeName = (sanitizeText_(fileData.fileName) || 'foto-bale-durian.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
  var blob = Utilities.newBlob(bytes, mimeType, Date.now() + '_' + safeName);

  var folder = ensureDriveFolder_();
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var fileId = file.getId();
  var publicUrl = 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200';

  return {
    success: true,
    fileId: fileId,
    url: publicUrl,
    message: 'Foto berhasil diunggah ke Google Drive.'
  };
}

/* ==========================================================================
   GALERI FOTO DURIAN (PUBLIK & ADMIN CRUD)
   ========================================================================== */

function getPublicGallery(params) {
  params = params || {};
  var search = sanitizeText_(params.search).toLowerCase();
  var category = sanitizeText_(params.category) || 'Semua';
  var limit = Math.max(1, Math.min(50, toNumberSafe_(params.limit, 8)));
  var offset = Math.max(0, toNumberSafe_(params.offset, 0));

  var rows = readSheetRows_(SHEET_NAMES.GALERI);
  var categoriesMap = { 'Semua': true };
  var filtered = [];

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var id = sanitizeText_(row[COL_GALERI.ID]);
    if (!id) continue;

    var status = sanitizeText_(row[COL_GALERI.STATUS]) || 'Tampil';
    if (status !== 'Tampil') continue;

    var judul = sanitizeText_(row[COL_GALERI.JUDUL]);
    var keterangan = sanitizeText_(row[COL_GALERI.KETERANGAN]);
    var kat = sanitizeText_(row[COL_GALERI.KATEGORI]) || 'Panen Segar';
    var urlFoto = normalizeImageUrl_(row[COL_GALERI.URL_FOTO]);

    categoriesMap[kat] = true;

    if (category !== 'Semua' && kat.toLowerCase() !== category.toLowerCase()) {
      continue;
    }
    if (search) {
      var hay = (judul + ' ' + keterangan + ' ' + kat).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }

    filtered.push({
      id: id,
      judul: judul,
      keterangan: keterangan,
      kategori: kat,
      urlFoto: urlFoto,
      status: status,
      updatedAt: formatCellDateTime_(row[COL_GALERI.UPDATED_AT])
    });
  }

  filtered.reverse();
  var total = filtered.length;
  var items = filtered.slice(offset, offset + limit);

  return {
    items: items,
    total: total,
    limit: limit,
    offset: offset,
    hasMore: (offset + items.length) < total,
    categories: Object.keys(categoriesMap)
  };
}

function getAdminGallery(token, params) {
  requireAdminAuth_(token);
  params = params || {};
  var search = sanitizeText_(params.search).toLowerCase();
  var statusFilter = sanitizeText_(params.status) || 'Semua';
  var limit = Math.max(1, Math.min(50, toNumberSafe_(params.limit, 10)));
  var offset = Math.max(0, toNumberSafe_(params.offset, 0));

  var rows = readSheetRows_(SHEET_NAMES.GALERI);
  var filtered = [];

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var id = sanitizeText_(row[COL_GALERI.ID]);
    if (!id) continue;

    var status = sanitizeText_(row[COL_GALERI.STATUS]) || 'Tampil';
    if (statusFilter !== 'Semua' && status !== statusFilter) continue;

    var judul = sanitizeText_(row[COL_GALERI.JUDUL]);
    var keterangan = sanitizeText_(row[COL_GALERI.KETERANGAN]);
    var kategori = sanitizeText_(row[COL_GALERI.KATEGORI]) || 'Panen Segar';

    if (search) {
      var hay = (id + ' ' + judul + ' ' + keterangan + ' ' + kategori).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }

    filtered.push({
      id: id,
      judul: judul,
      keterangan: keterangan,
      kategori: kategori,
      urlFoto: normalizeImageUrl_(row[COL_GALERI.URL_FOTO]),
      status: status,
      updatedAt: formatCellDateTime_(row[COL_GALERI.UPDATED_AT])
    });
  }

  filtered.reverse();
  var total = filtered.length;
  var items = filtered.slice(offset, offset + limit);

  return {
    items: items,
    total: total,
    limit: limit,
    offset: offset,
    hasMore: (offset + items.length) < total
  };
}

function saveAdminGallery(token, payload) {
  requireAdminAuth_(token);
  payload = payload || {};

  var judul = sanitizeText_(payload.judul);
  var keterangan = sanitizeText_(payload.keterangan);
  var kategori = sanitizeText_(payload.kategori) || 'Panen Segar';
  var urlFoto = normalizeImageUrl_(payload.urlFoto);
  var status = sanitizeText_(payload.status) || 'Tampil';
  var isEdit = Boolean(payload.isEdit);
  var targetId = sanitizeText_(payload.id);

  if (!judul) {
    return { success: false, message: 'Judul foto galeri wajib diisi.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.GALERI);
    var nowStr = nowFormatted_();

    if (isEdit && targetId) {
      var rows = readSheetRows_(SHEET_NAMES.GALERI);
      var rowNum = -1;
      for (var i = 0; i < rows.length; i++) {
        if (sanitizeText_(rows[i][COL_GALERI.ID]) === targetId) {
          rowNum = i + 2;
          break;
        }
      }
      if (rowNum === -1) {
        return { success: false, message: 'Data foto galeri tidak ditemukan.' };
      }
      var updatedRow = [targetId, judul, keterangan, kategori, urlFoto, status, nowStr];
      sheet.getRange(rowNum, 1, 1, updatedRow.length).setValues([updatedRow]);
      return { success: true, id: targetId, message: 'Foto galeri berhasil diperbarui.' };
    } else {
      var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
      var periodYm = Utilities.formatDate(new Date(), tz, 'yyyyMM');
      var newId = generateNextId_(sheet, COL_GALERI.ID, 'GAL', periodYm, 3);
      var newRow = [newId, judul, keterangan, kategori, urlFoto, status, nowStr];
      sheet.appendRow(newRow);
      return { success: true, id: newId, message: 'Foto baru berhasil ditambahkan ke galeri.' };
    }
  } finally {
    lock.releaseLock();
  }
}

function deleteAdminGallery(token, id) {
  requireAdminAuth_(token);
  var targetId = sanitizeText_(id);
  if (!targetId) return { success: false, message: 'ID galeri tidak valid.' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.GALERI);
    var rows = readSheetRows_(SHEET_NAMES.GALERI);
    for (var i = 0; i < rows.length; i++) {
      if (sanitizeText_(rows[i][COL_GALERI.ID]) === targetId) {
        sheet.deleteRow(i + 2);
        return { success: true, message: 'Foto galeri berhasil dihapus.' };
      }
    }
    return { success: false, message: 'Foto galeri tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   ULASAN & RATING PRODUK DURIAN (PUBLIK & ADMIN MODERASI)
   ========================================================================== */

function getProductRatingSummaryMap_() {
  var rows = readSheetRows_(SHEET_NAMES.ULASAN);
  var acc = {};
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var idProd = sanitizeText_(row[COL_ULASAN.ID_PRODUK]);
    var status = sanitizeText_(row[COL_ULASAN.STATUS]) || 'Tampil';
    if (!idProd || status !== 'Tampil') continue;
    var rating = Math.max(1, Math.min(5, toNumberSafe_(row[COL_ULASAN.RATING], 5)));
    if (!acc[idProd]) {
      acc[idProd] = { sum: 0, count: 0 };
    }
    acc[idProd].sum += rating;
    acc[idProd].count += 1;
  }

  var result = {};
  var keys = Object.keys(acc);
  for (var j = 0; j < keys.length; j++) {
    var k = keys[j];
    var avg = Math.round((acc[k].sum / acc[k].count) * 10) / 10;
    result[k] = {
      avgRating: avg,
      reviewCount: acc[k].count
    };
  }
  return result;
}

function getPublicProductReviews(params) {
  params = params || {};
  var idProduk = sanitizeText_(params.idProduk);
  var limit = Math.max(1, Math.min(50, toNumberSafe_(params.limit, 5)));
  var offset = Math.max(0, toNumberSafe_(params.offset, 0));

  var rows = readSheetRows_(SHEET_NAMES.ULASAN);
  var filtered = [];
  var sumRating = 0;

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var id = sanitizeText_(row[COL_ULASAN.ID]);
    if (!id) continue;

    var prodId = sanitizeText_(row[COL_ULASAN.ID_PRODUK]);
    var status = sanitizeText_(row[COL_ULASAN.STATUS]) || 'Tampil';
    if (status !== 'Tampil') continue;
    if (idProduk && prodId !== idProduk) continue;

    var rating = Math.max(1, Math.min(5, toNumberSafe_(row[COL_ULASAN.RATING], 5)));
    sumRating += rating;

    filtered.push({
      id: id,
      idProduk: prodId,
      namaProduk: sanitizeText_(row[COL_ULASAN.NAMA_PRODUK]),
      namaPengulas: sanitizeText_(row[COL_ULASAN.NAMA_PENGULAS]) || 'Pembeli',
      rating: rating,
      komentar: sanitizeText_(row[COL_ULASAN.KOMENTAR]),
      createdAt: formatCellDateTime_(row[COL_ULASAN.CREATED_AT])
    });
  }

  filtered.reverse();
  var total = filtered.length;
  var avgRating = total > 0 ? Math.round((sumRating / total) * 10) / 10 : 0;
  var items = filtered.slice(offset, offset + limit);

  return {
    items: items,
    total: total,
    avgRating: avgRating,
    limit: limit,
    offset: offset,
    hasMore: (offset + items.length) < total
  };
}

function createProductReview(payload) {
  ensureInitialized_();
  payload = payload || {};

  var idProduk = sanitizeText_(payload.idProduk);
  var namaPengulas = sanitizeText_(payload.namaPengulas);
  var rating = Math.round(toNumberSafe_(payload.rating, 0));
  var komentar = sanitizeText_(payload.komentar);

  if (!idProduk) {
    return { success: false, message: 'Produk durian tidak valid.' };
  }
  if (!namaPengulas) {
    return { success: false, message: 'Mohon isi nama Anda terlebih dahulu.' };
  }
  if (rating < 1 || rating > 5) {
    return { success: false, message: 'Pilih rating bintang antara 1 sampai 5.' };
  }
  if (!komentar) {
    return { success: false, message: 'Mohon tulis komentar ulasan Anda.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var prodRows = readSheetRows_(SHEET_NAMES.PRODUK);
    var namaProduk = '';
    for (var i = 0; i < prodRows.length; i++) {
      if (sanitizeText_(prodRows[i][COL_PRODUK.ID]) === idProduk) {
        namaProduk = sanitizeText_(prodRows[i][COL_PRODUK.NAMA]);
        break;
      }
    }
    if (!namaProduk) {
      return { success: false, message: 'Jenis durian tidak ditemukan.' };
    }

    var sheet = ss.getSheetByName(SHEET_NAMES.ULASAN);
    var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
    var periodYm = Utilities.formatDate(new Date(), tz, 'yyyyMM');
    var newId = generateNextId_(sheet, COL_ULASAN.ID, 'ULN', periodYm, 3);
    var nowStr = nowFormatted_();

    sheet.appendRow([
      newId,
      idProduk,
      namaProduk,
      namaPengulas,
      rating,
      komentar,
      'Tampil',
      nowStr,
      nowStr
    ]);

    var summaryMap = getProductRatingSummaryMap_();
    var summary = summaryMap[idProduk] || { avgRating: rating, reviewCount: 1 };

    return {
      success: true,
      message: 'Terima kasih! Ulasan & rating Anda berhasil ditambahkan.',
      review: {
        id: newId,
        idProduk: idProduk,
        namaProduk: namaProduk,
        namaPengulas: namaPengulas,
        rating: rating,
        komentar: komentar,
        createdAt: nowStr
      },
      avgRating: summary.avgRating,
      reviewCount: summary.reviewCount
    };
  } finally {
    lock.releaseLock();
  }
}

function getAdminReviews(token, params) {
  requireAdminAuth_(token);
  params = params || {};
  var search = sanitizeText_(params.search).toLowerCase();
  var statusFilter = sanitizeText_(params.status) || 'Semua';
  var limit = Math.max(1, Math.min(50, toNumberSafe_(params.limit, 10)));
  var offset = Math.max(0, toNumberSafe_(params.offset, 0));

  var rows = readSheetRows_(SHEET_NAMES.ULASAN);
  var filtered = [];

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var id = sanitizeText_(row[COL_ULASAN.ID]);
    if (!id) continue;

    var status = sanitizeText_(row[COL_ULASAN.STATUS]) || 'Tampil';
    if (statusFilter !== 'Semua' && status !== statusFilter) continue;

    var idProduk = sanitizeText_(row[COL_ULASAN.ID_PRODUK]);
    var namaProduk = sanitizeText_(row[COL_ULASAN.NAMA_PRODUK]);
    var namaPengulas = sanitizeText_(row[COL_ULASAN.NAMA_PENGULAS]);
    var komentar = sanitizeText_(row[COL_ULASAN.KOMENTAR]);

    if (search) {
      var hay = (id + ' ' + idProduk + ' ' + namaProduk + ' ' + namaPengulas + ' ' + komentar).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }

    filtered.push({
      id: id,
      idProduk: idProduk,
      namaProduk: namaProduk,
      namaPengulas: namaPengulas,
      rating: Math.max(1, Math.min(5, toNumberSafe_(row[COL_ULASAN.RATING], 5))),
      komentar: komentar,
      status: status,
      createdAt: formatCellDateTime_(row[COL_ULASAN.CREATED_AT]),
      updatedAt: formatCellDateTime_(row[COL_ULASAN.UPDATED_AT])
    });
  }

  filtered.reverse();
  var total = filtered.length;
  var items = filtered.slice(offset, offset + limit);

  return {
    items: items,
    total: total,
    limit: limit,
    offset: offset,
    hasMore: (offset + items.length) < total
  };
}

function updateAdminReviewStatus(token, id, newStatus) {
  requireAdminAuth_(token);
  var targetId = sanitizeText_(id);
  if (newStatus !== 'Tampil' && newStatus !== 'Sembunyi') {
    return { success: false, message: 'Status ulasan tidak valid.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.ULASAN);
    var rows = readSheetRows_(SHEET_NAMES.ULASAN);
    for (var i = 0; i < rows.length; i++) {
      if (sanitizeText_(rows[i][COL_ULASAN.ID]) === targetId) {
        sheet.getRange(i + 2, COL_ULASAN.STATUS + 1).setValue(newStatus);
        sheet.getRange(i + 2, COL_ULASAN.UPDATED_AT + 1).setValue(nowFormatted_());
        return { success: true, message: 'Status ulasan ' + targetId + ' diubah ke ' + newStatus + '.' };
      }
    }
    return { success: false, message: 'Ulasan tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

function deleteAdminReview(token, id) {
  requireAdminAuth_(token);
  var targetId = sanitizeText_(id);
  if (!targetId) return { success: false, message: 'ID ulasan tidak valid.' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.ULASAN);
    var rows = readSheetRows_(SHEET_NAMES.ULASAN);
    for (var i = 0; i < rows.length; i++) {
      if (sanitizeText_(rows[i][COL_ULASAN.ID]) === targetId) {
        sheet.deleteRow(i + 2);
        return { success: true, message: 'Ulasan berhasil dihapus.' };
      }
    }
    return { success: false, message: 'Ulasan tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   HELPER FORMAT TANGGAL & NOMOR WHATSAPP
   ========================================================================== */

function normalizePhoneWA_(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.indexOf('0') === 0) {
    return '62' + digits.substring(1);
  }
  if (digits.indexOf('8') === 0) {
    return '62' + digits;
  }
  return digits;
}

function formatCellDate_(val) {
  if (val instanceof Date) {
    var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return sanitizeText_(val);
}

function formatCellTime_(val) {
  if (val instanceof Date) {
    var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
    return Utilities.formatDate(val, tz, 'HH:mm');
  }
  return sanitizeText_(val);
}

function formatCellDateTime_(val) {
  if (val instanceof Date) {
    var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd HH:mm:ss');
  }
  return sanitizeText_(val);
}

function extractDriveFileId_(url) {
  var raw = sanitizeText_(url);
  if (!raw) return '';
  var m = raw.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m) return m[1];
  m = raw.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m) return m[1];
  m = raw.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m) return m[1];
  return '';
}

function normalizeImageUrl_(url) {
  var raw = sanitizeText_(url);
  if (!raw) return '';
  var fileId = extractDriveFileId_(raw);
  if (fileId) {
    return 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200';
  }
  return raw;
}
