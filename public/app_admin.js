(function () {
  'use strict';

  var TOKEN_KEY = 'bale_durian_admin_token';
  var adminCache = {
    token: sessionStorage.getItem(TOKEN_KEY) || '',
    activeTab: 'ringkasan',
    summary: null,
    reservasi: {},
    produk: {},
    tempat: {},
    galeri: {},
    ulasan: {},
    rsvOffset: 0,
    prodOffset: 0,
    areaOffset: 0,
    galOffset: 0,
    revOffset: 0,
    pageSize: 10,
    lastRsvItems: [],
    lastProdItems: [],
    lastAreaItems: [],
    lastGalItems: []
  };

  var timerRsv = null;
  var timerProd = null;
  var timerArea = null;
  var timerGal = null;
  var timerRev = null;

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRupiah(num) {
    return 'Rp ' + (Number(num) || 0).toLocaleString('id-ID');
  }

  function showToast(msg) {
    var el = document.getElementById('adminToast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(function () {
      el.classList.remove('show');
    }, 3400);
  }

  function handleAuthError(err) {
    var msg = err && err.message ? err.message : 'Terjadi kesalahan.';
    showToast(msg);
    if (msg.toLowerCase().indexOf('sesi admin') !== -1) {
      sessionStorage.removeItem(TOKEN_KEY);
      adminCache.token = '';
      showLoginView();
    }
  }

  function showLoginView() {
    document.getElementById('adminLoginView').style.display = 'flex';
    document.getElementById('adminAppView').style.display = 'none';
  }

  function showAppView() {
    document.getElementById('adminLoginView').style.display = 'none';
    document.getElementById('adminAppView').style.display = 'block';
    switchTab('ringkasan');
    loadSummary(false);
  }

  /* ========================================================================
     KOMPRESI GAMBAR CLIENT-SIDE + UPLOAD KE GOOGLE DRIVE
     ======================================================================== */
  function compressAndUploadImage(file, onStart, onDone) {
    if (!file) return;
    onStart();

    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var maxW = 1080;
        var w = img.width;
        var h = img.height;
        if (w > maxW) {
          h = Math.round(h * (maxW / w));
          w = maxW;
        }
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        var dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        window.baleApiCall('uploadImageToDrive', {
          token: adminCache.token,
          fileData: {
            base64Data: dataUrl,
            mimeType: 'image/jpeg',
            fileName: file.name || 'gambar.jpg'
          }
        }, 'POST')
          .then(function (res) {
            onDone(res);
          })
          .catch(function (err) {
            onDone({ success: false, message: err && err.message ? err.message : 'Upload gagal.' });
          });
      };
      img.onerror = function () {
        onDone({ success: false, message: 'File gambar tidak dapat dibaca.' });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function extractDriveFileId(url) {
    var raw = String(url || '').trim();
    if (!raw) return '';
    var m = raw.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    if (m) return m[1];
    m = raw.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);
    if (m) return m[1];
    m = raw.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    if (m) return m[1];
    return '';
  }

  function normalizeDisplayImageUrl(url) {
    var raw = String(url || '').trim();
    if (!raw) return '';
    var fileId = extractDriveFileId(raw);
    if (fileId) {
      return 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200';
    }
    return raw;
  }

  function renderAdminImageTag(url, styleAttr, altText) {
    var cleanUrl = normalizeDisplayImageUrl(url);
    var driveId = extractDriveFileId(url);
    var altUrl = driveId ? ('https://lh3.googleusercontent.com/d/' + driveId + '=w1200') : '';
    return '<img src="' + escapeHtml(cleanUrl) + '" alt="' + escapeHtml(altText || 'Foto') + '" referrerpolicy="no-referrer" data-fb-alt="' + escapeHtml(altUrl) + '" style="' + escapeHtml(styleAttr || '') + '" onerror="window.__baleAdminImgErr(this)">';
  }

  window.__baleAdminImgErr = function (imgEl) {
    if (!imgEl || !imgEl.parentNode) return;
    var altSrc = imgEl.getAttribute('data-fb-alt') || '';
    if (altSrc && imgEl.getAttribute('data-fb-tried') !== '1') {
      imgEl.setAttribute('data-fb-tried', '1');
      imgEl.src = altSrc;
      return;
    }
    imgEl.parentNode.innerHTML = '<span style="font-size:0.74rem; color:var(--ink-muted);">Gagal muat foto</span>';
  };

  function renderPreviewBox(boxId, url) {
    var box = document.getElementById(boxId);
    if (url && url.trim() !== '') {
      box.innerHTML = renderAdminImageTag(url, '', 'Preview');
    } else {
      box.innerHTML = '<span style="font-size:0.82rem; color:var(--ink-muted);">Belum ada foto dipilih</span>';
    }
  }

  /* ========================================================================
     SUMMARY & PENGATURAN
     ======================================================================== */
  function loadSummary(force) {
    if (!force && adminCache.summary) {
      applySummaryUI(adminCache.summary);
      return;
    }
    window.baleApiCall('getAdminDashboardSummary', { token: adminCache.token }, 'POST')
      .then(function (res) {
        adminCache.summary = res;
        applySummaryUI(res);
      })
      .catch(handleAuthError);
  }

  function applySummaryUI(res) {
    if (!res || !res.metrics) return;
    var m = res.metrics;

    var monthsId = ['JAN','FEB','MAR','APR','MEI','JUN','JUL','AGU','SEP','OKT','NOV','DES'];
    var nowDate = new Date();
    var monthEl = document.getElementById('hlTodayMonth');
    var dateEl = document.getElementById('hlTodayDate');
    if (monthEl) monthEl.textContent = monthsId[nowDate.getMonth()];
    if (dateEl) dateEl.textContent = String(nowDate.getDate());

    var prodPct = m.totalProduk > 0 ? Math.round((m.produkTersediaCount / m.totalProduk) * 100) : 0;
    var rsvPct = m.rsvTotal > 0 ? Math.round((m.rsvDikonfirmasi / m.rsvTotal) * 100) : 100;
    var areaPct = m.totalArea > 0 ? Math.round((m.areaAktif / m.totalArea) * 100) : 0;
    var ratingPct = m.avgRating > 0 ? Math.round((m.avgRating / 5) * 100) : 0;
    var overallPct = Math.round((prodPct + rsvPct + areaPct) / 3);

    document.getElementById('hlProdCount').textContent = m.produkTersediaCount + '/' + m.totalProduk;
    document.getElementById('hlStokCount').textContent = m.totalStokTersedia;
    document.getElementById('hlProdPct').textContent = prodPct + '%';

    document.getElementById('hlRsvTotalBadge').textContent = m.rsvTotal || 0;
    document.getElementById('hlRsvWait').textContent = m.rsvMenunggu;
    document.getElementById('hlRsvDone').textContent = m.rsvDikonfirmasi || 0;
    document.getElementById('hlRsvPct').textContent = rsvPct + '%';

    document.getElementById('hlAreaBadge').textContent = m.areaAktif;
    document.getElementById('hlAreaCount').textContent = m.areaAktif + '/' + (m.totalArea || m.areaAktif);
    document.getElementById('hlUlasanCount').textContent = m.totalUlasan || 0;
    document.getElementById('hlRatingBadge').textContent = (m.avgRating ? Number(m.avgRating).toFixed(1) : '0.0') + ' / 5';

    var ringEl = document.getElementById('donutRingProgress');
    if (ringEl) {
      var offsetVal = Math.round(289 - (289 * Math.max(0, Math.min(100, overallPct)) / 100));
      ringEl.setAttribute('stroke-dashoffset', String(offsetVal));
    }
    document.getElementById('donutPctText').textContent = overallPct + '%';
    document.getElementById('donutSubText').textContent = 'Kesiapan';

    document.getElementById('progStokPct').textContent = prodPct + '%';
    document.getElementById('progStokBar').style.width = prodPct + '%';
    document.getElementById('progRsvPct').textContent = rsvPct + '%';
    document.getElementById('progRsvBar').style.width = rsvPct + '%';
    document.getElementById('progRatingPct').textContent = (m.avgRating ? Number(m.avgRating).toFixed(1) : '0') + '/5';
    document.getElementById('progRatingBar').style.width = ratingPct + '%';

    renderOverviewTimeline(res.upcomingReservations || []);
    renderOverviewActivities(res.upcomingReservations || [], res.recentReviews || []);

    if (res.settings) {
      var s = res.settings;
      document.getElementById('setNamaToko').value = s.NAMA_TOKO || '';
      document.getElementById('setTagline').value = s.TAGLINE || '';
      document.getElementById('setWaAdmin').value = s.WHATSAPP_ADMIN || '';
      document.getElementById('setAlamat').value = s.ALAMAT_TOKO || '';
      document.getElementById('setJamBuka').value = s.JAM_BUKA || '';
      document.getElementById('setHeroUrl').value = s.HERO_IMAGE_URL || '';
      document.getElementById('setTempatUrl').value = s.TEMPAT_IMAGE_URL || '';
      document.getElementById('setMapsUrl').value = s.MAPS_URL || '';

      var storeName = s.NAMA_TOKO || 'Bale Durian';
      document.getElementById('rightPanelAdminTitle').textContent = 'Admin ' + storeName;
      document.getElementById('rightPanelTagline').textContent = s.TAGLINE || 'Pengelola Kebun & Saung';
      document.getElementById('rightJamBukaBox').textContent = s.JAM_BUKA || '10.00 - 21.00 WIB';
      document.getElementById('rightStoreName').textContent = storeName;
      document.getElementById('rightStoreAddress').textContent = s.ALAMAT_TOKO || '-';
    }

    renderSettingsTimestampTable(res.settingsList || []);
  }

  function renderOverviewTimeline(rsvList) {
    var wrap = document.getElementById('overviewTimelineList');
    if (!wrap) return;
    if (!rsvList || rsvList.length === 0) {
      wrap.innerHTML = '<div style="font-size:0.86rem; color:#718884; padding:12px 0;">Belum ada jadwal reservasi aktif.</div>';
      return;
    }
    var tones = ['tone-lime', 'tone-mint', 'tone-teal', 'tone-soft'];
    var html = '';
    for (var i = 0; i < rsvList.length; i++) {
      var r = rsvList[i];
      var tone = tones[i % tones.length];
      html += '<div class="timeline-row">' +
        '<span class="timeline-time">' + escapeHtml(r.jam || '-') + '</span>' +
        '<div class="timeline-pill ' + tone + '">' +
          '<span>' + escapeHtml(r.namaTempat) + ' &bull; ' + escapeHtml(r.namaPembeli) + '</span>' +
          '<small>' + escapeHtml(r.tanggal) + '</small>' +
        '</div>' +
      '</div>';
    }
    wrap.innerHTML = html;
  }

  function renderOverviewActivities(rsvList, revList) {
    var wrap = document.getElementById('overviewActivityList');
    if (!wrap) return;
    var html = '';
    for (var i = 0; i < Math.min(2, rsvList.length); i++) {
      var r = rsvList[i];
      html += '<div class="activity-row">' +
        '<span class="activity-ico"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="3" y1="10" x2="21" y2="10"></line></svg></span>' +
        '<div style="flex:1; min-width:0;">' +
          '<div style="font-weight:700; font-size:0.85rem; color:#0D2D2B;">' + escapeHtml(r.namaPembeli) + ' (' + r.jumlahOrang + ' org)</div>' +
          '<div style="font-size:0.75rem; color:#718884;">' + escapeHtml(r.namaTempat) + ' &bull; ' + escapeHtml(r.status) + '</div>' +
        '</div>' +
        '<small style="font-size:0.74rem; color:#718884;">' + escapeHtml(r.jam || '') + '</small>' +
      '</div>';
    }
    for (var j = 0; j < Math.min(2, revList.length); j++) {
      var rv = revList[j];
      html += '<div class="activity-row">' +
        '<span class="activity-ico"><svg width="17" height="17" viewBox="0 0 24 24" fill="#C99A3B" stroke="#C99A3B" stroke-width="1.8"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg></span>' +
        '<div style="flex:1; min-width:0;">' +
          '<div style="font-weight:700; font-size:0.85rem; color:#0D2D2B;">Ulasan ' + escapeHtml(rv.namaProduk) + '</div>' +
          '<div style="font-size:0.75rem; color:#718884;">' + escapeHtml(rv.namaPengulas) + ': ' + escapeHtml(rv.komentar) + '</div>' +
        '</div>' +
        '<small style="font-size:0.74rem; font-weight:700; color:#0B4A46;">' + rv.rating + '/5</small>' +
      '</div>';
    }
    if (!html) {
      html = '<div style="font-size:0.86rem; color:#718884; padding:12px 0;">Belum ada aktivitas terbaru.</div>';
    }
    wrap.innerHTML = html;
  }

  function renderSettingsTimestampTable(list) {
    var tbody = document.getElementById('adminSettingsTableBody');
    if (!tbody) return;
    if (!list || list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding:16px; color:var(--ink-muted);">Belum ada data pengaturan.</td></tr>';
      return;
    }
    var html = '';
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      html += '<tr>' +
        '<td><strong>' + escapeHtml(item.kunci) + '</strong><br><small style="color:var(--ink-muted);">' + escapeHtml(item.keterangan) + '</small></td>' +
        '<td>' + escapeHtml(item.nilai || '-') + '</td>' +
        '<td><small style="color:var(--ink-muted);">' + escapeHtml(item.updatedAt || '-') + '</small></td>' +
      '</tr>';
    }
    tbody.innerHTML = html;
  }

  /* ========================================================================
     TAB NAVIGASI + CLIENT-SIDE IN-MEMORY CACHING
     ======================================================================== */
  function switchTab(tabName) {
    adminCache.activeTab = tabName;
    var tabs = document.querySelectorAll('#adminTabs .admin-tab, .admin-rail-btn, .admin-dock-tab');
    for (var i = 0; i < tabs.length; i++) {
      if (tabs[i].getAttribute('data-tab') === tabName) {
        tabs[i].classList.add('active');
      } else {
        tabs[i].classList.remove('active');
      }
    }
    var dockMoreBtn = document.getElementById('btnAdminDockMenu');
    if (dockMoreBtn) {
      var isMoreTab = (tabName === 'galeri' || tabName === 'ulasan' || tabName === 'pengaturan');
      dockMoreBtn.classList.toggle('active', isMoreTab);
    }

    document.getElementById('tabPanelRingkasan').style.display = (tabName === 'ringkasan') ? 'block' : 'none';
    document.getElementById('tabPanelReservasi').style.display = (tabName === 'reservasi') ? 'block' : 'none';
    document.getElementById('tabPanelProduk').style.display = (tabName === 'produk') ? 'block' : 'none';
    document.getElementById('tabPanelTempat').style.display = (tabName === 'tempat') ? 'block' : 'none';
    document.getElementById('tabPanelGaleri').style.display = (tabName === 'galeri') ? 'block' : 'none';
    document.getElementById('tabPanelUlasan').style.display = (tabName === 'ulasan') ? 'block' : 'none';
    document.getElementById('tabPanelPengaturan').style.display = (tabName === 'pengaturan') ? 'block' : 'none';

    if (tabName === 'ringkasan') loadSummary(false);
    if (tabName === 'reservasi') loadReservations(false);
    if (tabName === 'produk') loadProducts(false);
    if (tabName === 'tempat') loadAreas(false);
    if (tabName === 'galeri') loadGallery(false);
    if (tabName === 'ulasan') loadReviews(false);
    if (tabName === 'pengaturan') loadSummary(false);
  }

  function renderPagination(containerId, res, onPrev, onNext) {
    var wrap = document.getElementById(containerId);
    if (!res || res.total === 0) {
      wrap.innerHTML = '';
      return;
    }
    var start = res.offset + 1;
    var end = Math.min(res.offset + res.items.length, res.total);
    wrap.innerHTML =
      '<span style="font-size:0.84rem; color:var(--ink-muted);">Menampilkan ' + start + ' - ' + end + ' dari ' + res.total + ' data</span>' +
      '<div style="display:flex; gap:8px;">' +
        '<button type="button" class="btn btn-outline-dark btn-sm" id="' + containerId + 'Prev" ' + (res.offset <= 0 ? 'disabled' : '') + '>&larr; Sebelumnya</button>' +
        '<button type="button" class="btn btn-outline-dark btn-sm" id="' + containerId + 'Next" ' + (!res.hasMore ? 'disabled' : '') + '>Berikutnya &rarr;</button>' +
      '</div>';

    var prevBtn = document.getElementById(containerId + 'Prev');
    var nextBtn = document.getElementById(containerId + 'Next');
    if (prevBtn) prevBtn.addEventListener('click', onPrev);
    if (nextBtn) nextBtn.addEventListener('click', onNext);
  }

  /* ========================================================================
     RESERVASI (ADMIN)
     ======================================================================== */
  function loadReservations(force) {
    var search = document.getElementById('rsvSearchInput').value.trim();
    var status = document.getElementById('rsvStatusFilter').value;
    var offset = adminCache.rsvOffset;
    var key = search + '||' + status + '||' + offset;

    if (!force && adminCache.reservasi[key]) {
      renderReservationsTable(adminCache.reservasi[key]);
      return;
    }

    document.getElementById('adminRsvTableBody').innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px;">Memuat data reservasi...</td></tr>';
    window.baleApiCall('getAdminReservations', {
      token: adminCache.token,
      params: {
        search: search,
        status: status,
        limit: adminCache.pageSize,
        offset: offset
      }
    }, 'POST')
      .then(function (res) {
        adminCache.reservasi[key] = res;
        renderReservationsTable(res);
      })
      .catch(handleAuthError);
  }

  function renderReservationsTable(res) {
    var tbody = document.getElementById('adminRsvTableBody');
    var items = res.items || [];
    adminCache.lastRsvItems = items;

    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--ink-muted);">Belum ada data reservasi yang cocok.</td></tr>';
      renderPagination('rsvPaginationWrap', res);
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var r = items[i];
      var badgeCls = 'badge-warn';
      if (r.status === 'Dikonfirmasi') badgeCls = 'badge-ok';
      if (r.status === 'Selesai') badgeCls = 'badge-muted';
      if (r.status === 'Dibatalkan') badgeCls = 'badge-danger';

      var waText = 'Halo Kak ' + r.namaPembeli + ', reservasi Anda di Bale Durian (' + r.kode + ') untuk ' + r.namaTempat + ' pada ' + r.tanggal + ' pukul ' + r.jam + ' (' + r.jumlahOrang + ' orang) sudah kami terima dan KONFIRMASI. Kami tunggu kedatangannya ya!';
      var waHref = 'https://wa.me/' + encodeURIComponent(r.waNormalized) + '?text=' + encodeURIComponent(waText);

      html += '<tr>' +
        '<td><strong>' + escapeHtml(r.kode) + '</strong><br><small style="color:var(--ink-muted);">Dibuat: ' + escapeHtml(r.createdAt || '-') + '</small><br><small style="color:var(--emerald-soft);">Diperbarui: ' + escapeHtml(r.updatedAt || r.createdAt || '-') + '</small></td>' +
        '<td><strong>' + escapeHtml(r.namaPembeli) + '</strong><br><small>' + escapeHtml(r.noWa) + '</small></td>' +
        '<td><strong>' + escapeHtml(r.namaTempat) + '</strong> (' + r.jumlahOrang + ' org)<br><small>' + escapeHtml(r.tanggal) + ' &bull; ' + escapeHtml(r.jam) + '</small></td>' +
        '<td>' + escapeHtml(r.pesananDurian || '-') + '<br><small style="color:var(--ink-muted);">Catatan: ' + escapeHtml(r.catatan || '-') + '</small></td>' +
        '<td>' +
          '<span class="badge-pill ' + badgeCls + '" style="margin-bottom:6px;">' + escapeHtml(r.status) + '</span><br>' +
          '<select class="form-control rsv-status-sel" data-kode="' + escapeHtml(r.kode) + '" style="padding:4px 8px; font-size:0.78rem; min-width:118px;">' +
            '<option value="Menunggu"' + (r.status === 'Menunggu' ? ' selected' : '') + '>Menunggu</option>' +
            '<option value="Dikonfirmasi"' + (r.status === 'Dikonfirmasi' ? ' selected' : '') + '>Dikonfirmasi</option>' +
            '<option value="Selesai"' + (r.status === 'Selesai' ? ' selected' : '') + '>Selesai</option>' +
            '<option value="Dibatalkan"' + (r.status === 'Dibatalkan' ? ' selected' : '') + '>Dibatalkan</option>' +
          '</select>' +
        '</td>' +
        '<td>' +
          '<a href="' + waHref + '" target="_blank" rel="noopener" class="btn btn-emerald btn-sm">Konfirmasi WA</a>' +
        '</td>' +
      '</tr>';
    }
    tbody.innerHTML = html;

    var sels = tbody.querySelectorAll('.rsv-status-sel');
    for (var j = 0; j < sels.length; j++) {
      sels[j].addEventListener('change', function () {
        var kode = this.getAttribute('data-kode');
        var newStatus = this.value;
        window.baleApiCall('updateAdminReservationStatus', {
          token: adminCache.token,
          kode: kode,
          newStatus: newStatus
        }, 'POST')
          .then(function (resp) {
            showToast(resp.message);
            adminCache.reservasi = {};
            adminCache.summary = null;
            loadSummary(true);
            loadReservations(true);
          })
          .catch(handleAuthError);
      });
    }

    renderPagination('rsvPaginationWrap', res,
      function () { adminCache.rsvOffset = Math.max(0, adminCache.rsvOffset - adminCache.pageSize); loadReservations(false); },
      function () { adminCache.rsvOffset += adminCache.pageSize; loadReservations(false); }
    );
  }

  /* ========================================================================
     CRUD PRODUK DURIAN (ADMIN)
     ======================================================================== */
  function loadProducts(force) {
    var search = document.getElementById('prodSearchInput').value.trim();
    var status = document.getElementById('prodStatusFilter').value;
    var offset = adminCache.prodOffset;
    var key = search + '||' + status + '||' + offset;

    if (!force && adminCache.produk[key]) {
      renderProductsTable(adminCache.produk[key]);
      return;
    }

    document.getElementById('adminProdTableBody').innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px;">Memuat data produk...</td></tr>';
    window.baleApiCall('getAdminProducts', {
      token: adminCache.token,
      params: {
        search: search,
        status: status,
        limit: adminCache.pageSize,
        offset: offset
      }
    }, 'POST')
      .then(function (res) {
        adminCache.produk[key] = res;
        renderProductsTable(res);
      })
      .catch(handleAuthError);
  }

  function renderProductsTable(res) {
    var tbody = document.getElementById('adminProdTableBody');
    var items = res.items || [];
    adminCache.lastProdItems = items;

    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--ink-muted);">Belum ada data produk durian.</td></tr>';
      renderPagination('prodPaginationWrap', res);
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var p = items[i];
      var thumb = p.urlFoto
        ? '<div style="width:46px; height:46px; border-radius:10px; overflow:hidden; background:#0B3B36; display:flex; align-items:center; justify-content:center; flex-shrink:0;">' + renderAdminImageTag(p.urlFoto, 'width:46px; height:46px; object-fit:cover;', p.nama) + '</div>'
        : '<div style="width:46px; height:46px; border-radius:10px; background:#0B3B36; color:#F3E7D8; display:flex; align-items:center; justify-content:center; font-size:0.7rem; flex-shrink:0;">Foto</div>';
      var stBadge = (p.status === 'Tersedia' && p.stok > 0) ? 'badge-ok' : 'badge-danger';

      var ratingText = (Number(p.reviewCount) > 0)
        ? ('Rating: ' + Number(p.avgRating).toFixed(1) + ' (' + p.reviewCount + ' ulasan)')
        : 'Belum ada ulasan';

      html += '<tr>' +
        '<td><div style="display:flex; align-items:center; gap:8px;">' + thumb + '<div><strong>' + escapeHtml(p.id) + '</strong></div></div></td>' +
        '<td><strong>' + escapeHtml(p.nama) + '</strong><br><small style="color:var(--emerald-soft);">' + escapeHtml(p.kategori) + ' &bull; ' + escapeHtml(ratingText) + '</small><br><small style="color:var(--ink-muted);">' + escapeHtml(p.deskripsi) + '</small></td>' +
        '<td><strong>' + formatRupiah(p.harga) + '</strong><br><small>per ' + escapeHtml(p.satuan) + '</small></td>' +
        '<td><span class="badge-pill ' + stBadge + '">' + escapeHtml(p.status) + '</span><br><small>Stok: ' + p.stok + ' ' + escapeHtml(p.satuan) + '</small></td>' +
        '<td><small style="color:var(--ink-muted);">' + escapeHtml(p.updatedAt || '-') + '</small></td>' +
        '<td>' +
          '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline-dark btn-sm btn-edit-prod" data-idx="' + i + '">Edit</button>' +
            '<button type="button" class="btn btn-danger btn-sm btn-del-prod" data-id="' + escapeHtml(p.id) + '" data-nama="' + escapeHtml(p.nama) + '">Hapus</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }
    tbody.innerHTML = html;

    var editBtns = tbody.querySelectorAll('.btn-edit-prod');
    for (var j = 0; j < editBtns.length; j++) {
      editBtns[j].addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-idx'), 10);
        openProductModal(adminCache.lastProdItems[idx]);
      });
    }

    var delBtns = tbody.querySelectorAll('.btn-del-prod');
    for (var k = 0; k < delBtns.length; k++) {
      delBtns[k].addEventListener('click', function () {
        var id = this.getAttribute('data-id');
        var nama = this.getAttribute('data-nama');
        if (!confirm('Hapus produk "' + nama + '" (' + id + ')?')) return;
        window.baleApiCall('deleteAdminProduct', { token: adminCache.token, id: id }, 'POST')
          .then(function (resp) {
            showToast(resp.message);
            adminCache.produk = {};
            adminCache.summary = null;
            loadSummary(true);
            loadProducts(true);
          })
          .catch(handleAuthError);
      });
    }

    renderPagination('prodPaginationWrap', res,
      function () { adminCache.prodOffset = Math.max(0, adminCache.prodOffset - adminCache.pageSize); loadProducts(false); },
      function () { adminCache.prodOffset += adminCache.pageSize; loadProducts(false); }
    );
  }

  function openProductModal(item) {
    var modal = document.getElementById('productFormModal');
    document.getElementById('productCrudForm').reset();
    document.getElementById('prodFotoFile').value = '';

    if (item) {
      document.getElementById('prodModalTitle').textContent = 'Edit Produk Durian';
      document.getElementById('prodIsEdit').value = '1';
      document.getElementById('prodId').value = item.id;
      document.getElementById('prodNama').value = item.nama;
      document.getElementById('prodKategori').value = item.kategori;
      document.getElementById('prodDeskripsi').value = item.deskripsi;
      document.getElementById('prodHarga').value = item.harga;
      document.getElementById('prodSatuan').value = item.satuan;
      document.getElementById('prodStok').value = item.stok;
      document.getElementById('prodStatus').value = item.status;
      document.getElementById('prodFotoUrl').value = item.urlFoto || '';
      renderPreviewBox('prodFotoPreview', item.urlFoto || '');
    } else {
      document.getElementById('prodModalTitle').textContent = 'Tambah Produk Durian';
      document.getElementById('prodIsEdit').value = '0';
      document.getElementById('prodId').value = 'Membuat kode...';
      renderPreviewBox('prodFotoPreview', '');
      window.baleApiCall('getAdminNextId', { token: adminCache.token, type: 'produk' }, 'POST')
        .then(function (res) {
          document.getElementById('prodId').value = res.nextId || '';
        })
        .catch(handleAuthError);
    }
    modal.classList.add('open');
  }

  /* ========================================================================
     CRUD AREA / SAUNG (ADMIN)
     ======================================================================== */
  function loadAreas(force) {
    var search = document.getElementById('areaSearchInput').value.trim();
    var status = document.getElementById('areaStatusFilter').value;
    var offset = adminCache.areaOffset;
    var key = search + '||' + status + '||' + offset;

    if (!force && adminCache.tempat[key]) {
      renderAreasTable(adminCache.tempat[key]);
      return;
    }

    document.getElementById('adminAreaTableBody').innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px;">Memuat data area saung...</td></tr>';
    window.baleApiCall('getAdminAreas', {
      token: adminCache.token,
      params: {
        search: search,
        status: status,
        limit: adminCache.pageSize,
        offset: offset
      }
    }, 'POST')
      .then(function (res) {
        adminCache.tempat[key] = res;
        renderAreasTable(res);
      })
      .catch(handleAuthError);
  }

  function renderAreasTable(res) {
    var tbody = document.getElementById('adminAreaTableBody');
    var items = res.items || [];
    adminCache.lastAreaItems = items;

    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--ink-muted);">Belum ada data area/saung.</td></tr>';
      renderPagination('areaPaginationWrap', res);
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var a = items[i];
      var thumb = a.urlFoto
        ? '<div style="width:46px; height:46px; border-radius:10px; overflow:hidden; background:#0B3B36; display:flex; align-items:center; justify-content:center; flex-shrink:0;">' + renderAdminImageTag(a.urlFoto, 'width:46px; height:46px; object-fit:cover;', a.nama) + '</div>'
        : '<div style="width:46px; height:46px; border-radius:10px; background:#0B3B36; color:#F3E7D8; display:flex; align-items:center; justify-content:center; font-size:0.7rem; flex-shrink:0;">Foto</div>';
      var stBadge = a.status === 'Aktif' ? 'badge-ok' : (a.status === 'Penuh' ? 'badge-warn' : 'badge-muted');

      html += '<tr>' +
        '<td><div style="display:flex; align-items:center; gap:8px;">' + thumb + '<strong>' + escapeHtml(a.id) + '</strong></div></td>' +
        '<td><strong>' + escapeHtml(a.nama) + '</strong></td>' +
        '<td><strong>' + escapeHtml(a.kapasitas) + '</strong><br><small style="color:var(--ink-muted);">' + escapeHtml(a.fasilitas) + '</small></td>' +
        '<td><span class="badge-pill ' + stBadge + '">' + escapeHtml(a.status) + '</span></td>' +
        '<td><small style="color:var(--ink-muted);">' + escapeHtml(a.updatedAt || '-') + '</small></td>' +
        '<td>' +
          '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline-dark btn-sm btn-edit-area" data-idx="' + i + '">Edit</button>' +
            '<button type="button" class="btn btn-danger btn-sm btn-del-area" data-id="' + escapeHtml(a.id) + '" data-nama="' + escapeHtml(a.nama) + '">Hapus</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }
    tbody.innerHTML = html;

    var editBtns = tbody.querySelectorAll('.btn-edit-area');
    for (var j = 0; j < editBtns.length; j++) {
      editBtns[j].addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-idx'), 10);
        openAreaModal(adminCache.lastAreaItems[idx]);
      });
    }

    var delBtns = tbody.querySelectorAll('.btn-del-area');
    for (var k = 0; k < delBtns.length; k++) {
      delBtns[k].addEventListener('click', function () {
        var id = this.getAttribute('data-id');
        var nama = this.getAttribute('data-nama');
        if (!confirm('Hapus area "' + nama + '" (' + id + ')?')) return;
        window.baleApiCall('deleteAdminArea', { token: adminCache.token, id: id }, 'POST')
          .then(function (resp) {
            showToast(resp.message);
            adminCache.tempat = {};
            adminCache.summary = null;
            loadSummary(true);
            loadAreas(true);
          })
          .catch(handleAuthError);
      });
    }

    renderPagination('areaPaginationWrap', res,
      function () { adminCache.areaOffset = Math.max(0, adminCache.areaOffset - adminCache.pageSize); loadAreas(false); },
      function () { adminCache.areaOffset += adminCache.pageSize; loadAreas(false); }
    );
  }

  function openAreaModal(item) {
    var modal = document.getElementById('areaFormModal');
    document.getElementById('areaCrudForm').reset();
    document.getElementById('areaFotoFile').value = '';

    if (item) {
      document.getElementById('areaModalTitle').textContent = 'Edit Area / Saung';
      document.getElementById('areaIsEdit').value = '1';
      document.getElementById('areaId').value = item.id;
      document.getElementById('areaNama').value = item.nama;
      document.getElementById('areaKapasitas').value = item.kapasitas;
      document.getElementById('areaFasilitas').value = item.fasilitas;
      document.getElementById('areaStatus').value = item.status;
      document.getElementById('areaFotoUrl').value = item.urlFoto || '';
      renderPreviewBox('areaFotoPreview', item.urlFoto || '');
    } else {
      document.getElementById('areaModalTitle').textContent = 'Tambah Area / Saung';
      document.getElementById('areaIsEdit').value = '0';
      document.getElementById('areaId').value = 'Membuat kode...';
      renderPreviewBox('areaFotoPreview', '');
      window.baleApiCall('getAdminNextId', { token: adminCache.token, type: 'tempat' }, 'POST')
        .then(function (res) {
          document.getElementById('areaId').value = res.nextId || '';
        })
        .catch(handleAuthError);
    }
    modal.classList.add('open');
  }

  /* ========================================================================
     CRUD GALERI FOTO DURIAN (ADMIN)
     ======================================================================== */
  function loadGallery(force) {
    var search = document.getElementById('galSearchInput').value.trim();
    var status = document.getElementById('galStatusFilter').value;
    var offset = adminCache.galOffset;
    var key = search + '||' + status + '||' + offset;

    if (!force && adminCache.galeri[key]) {
      renderGalleryTable(adminCache.galeri[key]);
      return;
    }

    document.getElementById('adminGalTableBody').innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px;">Memuat foto galeri...</td></tr>';
    window.baleApiCall('getAdminGallery', {
      token: adminCache.token,
      params: {
        search: search,
        status: status,
        limit: adminCache.pageSize,
        offset: offset
      }
    }, 'POST')
      .then(function (res) {
        adminCache.galeri[key] = res;
        renderGalleryTable(res);
      })
      .catch(handleAuthError);
  }

  function renderGalleryTable(res) {
    var tbody = document.getElementById('adminGalTableBody');
    var items = res.items || [];
    adminCache.lastGalItems = items;

    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--ink-muted);">Belum ada foto di galeri durian.</td></tr>';
      renderPagination('galPaginationWrap', res);
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var g = items[i];
      var thumb = g.urlFoto
        ? '<div style="width:52px; height:46px; border-radius:10px; overflow:hidden; background:#0B3B36; display:flex; align-items:center; justify-content:center; flex-shrink:0;">' + renderAdminImageTag(g.urlFoto, 'width:52px; height:46px; object-fit:cover;', g.judul) + '</div>'
        : '<div style="width:52px; height:46px; border-radius:10px; background:#0B3B36; color:#F3E7D8; display:flex; align-items:center; justify-content:center; font-size:0.7rem; flex-shrink:0;">Foto</div>';
      var stBadge = g.status === 'Tampil' ? 'badge-ok' : 'badge-muted';

      html += '<tr>' +
        '<td><div style="display:flex; align-items:center; gap:8px;">' + thumb + '<strong>' + escapeHtml(g.id) + '</strong></div></td>' +
        '<td><strong>' + escapeHtml(g.judul) + '</strong><br><small style="color:var(--ink-muted);">' + escapeHtml(g.keterangan) + '</small></td>' +
        '<td>' + escapeHtml(g.kategori) + '</td>' +
        '<td><span class="badge-pill ' + stBadge + '">' + escapeHtml(g.status) + '</span></td>' +
        '<td><small style="color:var(--ink-muted);">' + escapeHtml(g.updatedAt || '-') + '</small></td>' +
        '<td>' +
          '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline-dark btn-sm btn-edit-gal" data-idx="' + i + '">Edit</button>' +
            '<button type="button" class="btn btn-danger btn-sm btn-del-gal" data-id="' + escapeHtml(g.id) + '" data-judul="' + escapeHtml(g.judul) + '">Hapus</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }
    tbody.innerHTML = html;

    var editBtns = tbody.querySelectorAll('.btn-edit-gal');
    for (var j = 0; j < editBtns.length; j++) {
      editBtns[j].addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-idx'), 10);
        openGalleryModal(adminCache.lastGalItems[idx]);
      });
    }

    var delBtns = tbody.querySelectorAll('.btn-del-gal');
    for (var k = 0; k < delBtns.length; k++) {
      delBtns[k].addEventListener('click', function () {
        var id = this.getAttribute('data-id');
        var judul = this.getAttribute('data-judul');
        if (!confirm('Hapus foto "' + judul + '" (' + id + ')?')) return;
        window.baleApiCall('deleteAdminGallery', { token: adminCache.token, id: id }, 'POST')
          .then(function (resp) {
            showToast(resp.message);
            adminCache.galeri = {};
            loadGallery(true);
          })
          .catch(handleAuthError);
      });
    }

    renderPagination('galPaginationWrap', res,
      function () { adminCache.galOffset = Math.max(0, adminCache.galOffset - adminCache.pageSize); loadGallery(false); },
      function () { adminCache.galOffset += adminCache.pageSize; loadGallery(false); }
    );
  }

  function openGalleryModal(item) {
    var modal = document.getElementById('galleryFormModal');
    document.getElementById('galleryCrudForm').reset();
    document.getElementById('galFotoFile').value = '';

    if (item) {
      document.getElementById('galModalTitle').textContent = 'Edit Foto Galeri Durian';
      document.getElementById('galIsEdit').value = '1';
      document.getElementById('galId').value = item.id;
      document.getElementById('galJudul').value = item.judul;
      document.getElementById('galKategori').value = item.kategori;
      document.getElementById('galKeterangan').value = item.keterangan;
      document.getElementById('galStatus').value = item.status;
      document.getElementById('galFotoUrl').value = item.urlFoto || '';
      renderPreviewBox('galFotoPreview', item.urlFoto || '');
    } else {
      document.getElementById('galModalTitle').textContent = 'Upload Foto Galeri Durian';
      document.getElementById('galIsEdit').value = '0';
      document.getElementById('galId').value = 'Membuat kode...';
      document.getElementById('galKategori').value = 'Panen Segar';
      renderPreviewBox('galFotoPreview', '');
      window.baleApiCall('getAdminNextId', { token: adminCache.token, type: 'galeri' }, 'POST')
        .then(function (res) {
          document.getElementById('galId').value = res.nextId || '';
        })
        .catch(handleAuthError);
    }
    modal.classList.add('open');
  }

  /* ========================================================================
     MODERASI ULASAN & RATING PRODUK (ADMIN)
     ======================================================================== */
  function renderAdminStarsSvg(rating) {
    var count = Math.max(1, Math.min(5, Number(rating) || 5));
    var html = '<span class="rating-stars">';
    for (var s = 1; s <= 5; s++) {
      var fillCol = (s <= count) ? '#C99A3B' : 'none';
      var strokeCol = (s <= count) ? '#C99A3B' : '#C9BDAE';
      html += '<svg width="13" height="13" viewBox="0 0 24 24" fill="' + fillCol + '" stroke="' + strokeCol + '" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
    }
    html += '</span>';
    return html;
  }

  function loadReviews(force) {
    var search = document.getElementById('revSearchInput').value.trim();
    var status = document.getElementById('revStatusFilter').value;
    var offset = adminCache.revOffset;
    var key = search + '||' + status + '||' + offset;

    if (!force && adminCache.ulasan[key]) {
      renderReviewsTable(adminCache.ulasan[key]);
      return;
    }

    document.getElementById('adminRevTableBody').innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px;">Memuat ulasan &amp; rating...</td></tr>';
    window.baleApiCall('getAdminReviews', {
      token: adminCache.token,
      params: {
        search: search,
        status: status,
        limit: adminCache.pageSize,
        offset: offset
      }
    }, 'POST')
      .then(function (res) {
        adminCache.ulasan[key] = res;
        renderReviewsTable(res);
      })
      .catch(handleAuthError);
  }

  function renderReviewsTable(res) {
    var tbody = document.getElementById('adminRevTableBody');
    var items = res.items || [];

    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--ink-muted);">Belum ada ulasan atau komentar yang cocok.</td></tr>';
      renderPagination('revPaginationWrap', res);
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var rv = items[i];
      var stBadge = rv.status === 'Tampil' ? 'badge-ok' : 'badge-muted';

      html += '<tr>' +
        '<td><strong>' + escapeHtml(rv.id) + '</strong><br><small style="color:var(--emerald-soft);">' + escapeHtml(rv.namaProduk) + ' (' + escapeHtml(rv.idProduk) + ')</small></td>' +
        '<td><strong>' + escapeHtml(rv.namaPengulas) + '</strong><br>' + renderAdminStarsSvg(rv.rating) + ' <small>(' + rv.rating + '/5)</small></td>' +
        '<td>' + escapeHtml(rv.komentar) + '</td>' +
        '<td>' +
          '<span class="badge-pill ' + stBadge + '" style="margin-bottom:6px;">' + escapeHtml(rv.status) + '</span><br>' +
          '<select class="form-control rev-status-sel" data-id="' + escapeHtml(rv.id) + '" style="padding:4px 8px; font-size:0.78rem; min-width:110px;">' +
            '<option value="Tampil"' + (rv.status === 'Tampil' ? ' selected' : '') + '>Tampil</option>' +
            '<option value="Sembunyi"' + (rv.status === 'Sembunyi' ? ' selected' : '') + '>Sembunyi</option>' +
          '</select>' +
        '</td>' +
        '<td><small style="color:var(--ink-muted);">Dibuat: ' + escapeHtml(rv.createdAt || '-') + '</small><br><small style="color:var(--emerald-soft);">Diperbarui: ' + escapeHtml(rv.updatedAt || '-') + '</small></td>' +
        '<td><button type="button" class="btn btn-danger btn-sm btn-del-rev" data-id="' + escapeHtml(rv.id) + '">Hapus</button></td>' +
      '</tr>';
    }
    tbody.innerHTML = html;

    var sels = tbody.querySelectorAll('.rev-status-sel');
    for (var j = 0; j < sels.length; j++) {
      sels[j].addEventListener('change', function () {
        var id = this.getAttribute('data-id');
        var newStatus = this.value;
        window.baleApiCall('updateAdminReviewStatus', {
          token: adminCache.token,
          id: id,
          newStatus: newStatus
        }, 'POST')
          .then(function (resp) {
            showToast(resp.message);
            adminCache.ulasan = {};
            adminCache.produk = {};
            loadReviews(true);
          })
          .catch(handleAuthError);
      });
    }

    var delBtns = tbody.querySelectorAll('.btn-del-rev');
    for (var k = 0; k < delBtns.length; k++) {
      delBtns[k].addEventListener('click', function () {
        var id = this.getAttribute('data-id');
        if (!confirm('Hapus ulasan ' + id + ' secara permanen?')) return;
        window.baleApiCall('deleteAdminReview', { token: adminCache.token, id: id }, 'POST')
          .then(function (resp) {
            showToast(resp.message);
            adminCache.ulasan = {};
            adminCache.produk = {};
            loadReviews(true);
          })
          .catch(handleAuthError);
      });
    }

    renderPagination('revPaginationWrap', res,
      function () { adminCache.revOffset = Math.max(0, adminCache.revOffset - adminCache.pageSize); loadReviews(false); },
      function () { adminCache.revOffset += adminCache.pageSize; loadReviews(false); }
    );
  }

  /* ========================================================================
     EVENT LISTENERS
     ======================================================================== */
  function setupAdminEvents() {
    document.getElementById('adminLoginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var pass = document.getElementById('adminPasswordInput').value;
      var errEl = document.getElementById('adminLoginError');
      var btn = document.getElementById('btnAdminLogin');
      errEl.style.display = 'none';
      btn.disabled = true;
      btn.textContent = 'Memeriksa...';

      window.baleApiCall('verifyAdminLogin', { password: pass }, 'POST')
        .then(function (res) {
          btn.disabled = false;
          btn.textContent = 'Masuk ke Dashboard Admin';
          if (res && res.success) {
            adminCache.token = res.token;
            sessionStorage.setItem(TOKEN_KEY, res.token);
            showAppView();
          } else {
            errEl.textContent = res ? res.message : 'Login gagal.';
            errEl.style.display = 'block';
          }
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'Masuk ke Dashboard Admin';
          errEl.textContent = err && err.message ? err.message : 'Gagal menghubungi server.';
          errEl.style.display = 'block';
        });
    });

    function doLogout() {
      if (adminCache.token) {
        window.baleApiCall('logoutAdmin', { token: adminCache.token }, 'POST').catch(function () {});
      }
      sessionStorage.removeItem(TOKEN_KEY);
      adminCache.token = '';
      adminCache.summary = null;
      adminCache.reservasi = {};
      adminCache.produk = {};
      adminCache.tempat = {};
      adminCache.galeri = {};
      adminCache.ulasan = {};
      document.getElementById('adminMobileDrawer').classList.remove('open');
      showLoginView();
    }

    document.getElementById('btnAdminLogoutDesktop').addEventListener('click', doLogout);
    document.getElementById('btnAdminLogoutMobile').addEventListener('click', doLogout);

    document.getElementById('btnAdminMobileMenu').addEventListener('click', function () {
      document.getElementById('adminMobileDrawer').classList.toggle('open');
    });

    var dockMore = document.getElementById('btnAdminDockMenu');
    if (dockMore) {
      dockMore.addEventListener('click', function () {
        document.getElementById('adminMobileDrawer').classList.toggle('open');
      });
    }

    var tabs = document.querySelectorAll('#adminTabs .admin-tab, .admin-rail-btn, .admin-dock-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        document.getElementById('adminMobileDrawer').classList.remove('open');
        switchTab(this.getAttribute('data-tab'));
        if (this.classList.contains('admin-dock-tab')) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }

    var jumpCards = document.querySelectorAll('.highlight-card[data-jump-tab]');
    for (var jc = 0; jc < jumpCards.length; jc++) {
      jumpCards[jc].addEventListener('click', function () {
        switchTab(this.getAttribute('data-jump-tab'));
      });
    }

    var btnSeeAllRsv = document.getElementById('btnOverviewSeeAllRsv');
    if (btnSeeAllRsv) {
      btnSeeAllRsv.addEventListener('click', function () { switchTab('reservasi'); });
    }

    var btnEditProf = document.getElementById('btnRightEditProfile');
    if (btnEditProf) {
      btnEditProf.addEventListener('click', function () { switchTab('pengaturan'); });
    }

    var globalSearchEl = document.getElementById('adminGlobalSearch');
    if (globalSearchEl) {
      globalSearchEl.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          var q = this.value.trim();
          var targetTab = adminCache.activeTab;
          if (targetTab === 'ringkasan' || targetTab === 'pengaturan') targetTab = 'reservasi';
          if (targetTab === 'reservasi') document.getElementById('rsvSearchInput').value = q;
          if (targetTab === 'produk') document.getElementById('prodSearchInput').value = q;
          if (targetTab === 'tempat') document.getElementById('areaSearchInput').value = q;
          if (targetTab === 'galeri') document.getElementById('galSearchInput').value = q;
          if (targetTab === 'ulasan') document.getElementById('revSearchInput').value = q;
          switchTab(targetTab);
        }
      });
    }

    var drawerTabs = document.querySelectorAll('.admin-drawer-tab');
    for (var j = 0; j < drawerTabs.length; j++) {
      drawerTabs[j].addEventListener('click', function () {
        document.getElementById('adminMobileDrawer').classList.remove('open');
        switchTab(this.getAttribute('data-tab'));
      });
    }

    function refreshAllAdminData() {
      adminCache.summary = null;
      adminCache.reservasi = {};
      adminCache.produk = {};
      adminCache.tempat = {};
      adminCache.galeri = {};
      adminCache.ulasan = {};
      showToast('Menyegarkan data dari Google Sheets...');
      loadSummary(true);
      if (adminCache.activeTab === 'reservasi') loadReservations(true);
      if (adminCache.activeTab === 'produk') loadProducts(true);
      if (adminCache.activeTab === 'tempat') loadAreas(true);
      if (adminCache.activeTab === 'galeri') loadGallery(true);
      if (adminCache.activeTab === 'ulasan') loadReviews(true);
    }

    document.getElementById('btnAdminRefresh').addEventListener('click', refreshAllAdminData);
    var btnMobRef = document.getElementById('btnAdminRefreshMobile');
    if (btnMobRef) btnMobRef.addEventListener('click', refreshAllAdminData);

    // Search & filter listeners
    document.getElementById('rsvSearchInput').addEventListener('input', function () {
      clearTimeout(timerRsv);
      timerRsv = setTimeout(function () { adminCache.rsvOffset = 0; loadReservations(false); }, 350);
    });
    document.getElementById('rsvStatusFilter').addEventListener('change', function () {
      adminCache.rsvOffset = 0; loadReservations(false);
    });

    document.getElementById('prodSearchInput').addEventListener('input', function () {
      clearTimeout(timerProd);
      timerProd = setTimeout(function () { adminCache.prodOffset = 0; loadProducts(false); }, 350);
    });
    document.getElementById('prodStatusFilter').addEventListener('change', function () {
      adminCache.prodOffset = 0; loadProducts(false);
    });

    document.getElementById('areaSearchInput').addEventListener('input', function () {
      clearTimeout(timerArea);
      timerArea = setTimeout(function () { adminCache.areaOffset = 0; loadAreas(false); }, 350);
    });
    document.getElementById('areaStatusFilter').addEventListener('change', function () {
      adminCache.areaOffset = 0; loadAreas(false);
    });

    document.getElementById('galSearchInput').addEventListener('input', function () {
      clearTimeout(timerGal);
      timerGal = setTimeout(function () { adminCache.galOffset = 0; loadGallery(false); }, 350);
    });
    document.getElementById('galStatusFilter').addEventListener('change', function () {
      adminCache.galOffset = 0; loadGallery(false);
    });

    document.getElementById('revSearchInput').addEventListener('input', function () {
      clearTimeout(timerRev);
      timerRev = setTimeout(function () { adminCache.revOffset = 0; loadReviews(false); }, 350);
    });
    document.getElementById('revStatusFilter').addEventListener('change', function () {
      adminCache.revOffset = 0; loadReviews(false);
    });

    // Modal Galeri events
    document.getElementById('btnAddGallery').addEventListener('click', function () { openGalleryModal(null); });
    document.getElementById('btnCloseGalModal').addEventListener('click', function () { document.getElementById('galleryFormModal').classList.remove('open'); });
    document.getElementById('btnCancelGalModal').addEventListener('click', function () { document.getElementById('galleryFormModal').classList.remove('open'); });
    document.getElementById('galFotoUrl').addEventListener('input', function () { renderPreviewBox('galFotoPreview', this.value); });

    document.getElementById('galFotoFile').addEventListener('change', function () {
      var file = this.files[0];
      if (!file) return;
      var saveBtn = document.getElementById('btnSaveGallery');
      compressAndUploadImage(file, function () {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Mengunggah Foto...';
      }, function (res) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Simpan ke Galeri';
        if (res && res.success) {
          document.getElementById('galFotoUrl').value = res.url;
          renderPreviewBox('galFotoPreview', res.url);
          showToast('Foto galeri diunggah ke Google Drive!');
        } else {
          showToast(res ? res.message : 'Gagal unggah foto.');
        }
      });
    });

    document.getElementById('galleryCrudForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = document.getElementById('btnSaveGallery');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';

      var payload = {
        isEdit: document.getElementById('galIsEdit').value === '1',
        id: document.getElementById('galId').value,
        judul: document.getElementById('galJudul').value,
        kategori: document.getElementById('galKategori').value,
        keterangan: document.getElementById('galKeterangan').value,
        status: document.getElementById('galStatus').value,
        urlFoto: document.getElementById('galFotoUrl').value
      };

      window.baleApiCall('saveAdminGallery', { token: adminCache.token, payload: payload }, 'POST')
        .then(function (res) {
          btn.disabled = false;
          btn.textContent = 'Simpan ke Galeri';
          if (res && res.success) {
            document.getElementById('galleryFormModal').classList.remove('open');
            showToast(res.message);
            adminCache.galeri = {};
            loadGallery(true);
          } else {
            showToast(res ? res.message : 'Gagal menyimpan foto galeri.');
          }
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'Simpan ke Galeri';
          handleAuthError(err);
        });
    });

    // Modal Produk events
    document.getElementById('btnAddProduct').addEventListener('click', function () { openProductModal(null); });
    document.getElementById('btnCloseProdModal').addEventListener('click', function () { document.getElementById('productFormModal').classList.remove('open'); });
    document.getElementById('btnCancelProdModal').addEventListener('click', function () { document.getElementById('productFormModal').classList.remove('open'); });
    document.getElementById('prodFotoUrl').addEventListener('input', function () { renderPreviewBox('prodFotoPreview', this.value); });

    document.getElementById('prodFotoFile').addEventListener('change', function () {
      var file = this.files[0];
      if (!file) return;
      var saveBtn = document.getElementById('btnSaveProduct');
      compressAndUploadImage(file, function () {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Mengunggah Foto...';
      }, function (res) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Simpan Produk';
        if (res && res.success) {
          document.getElementById('prodFotoUrl').value = res.url;
          renderPreviewBox('prodFotoPreview', res.url);
          showToast('Foto produk diunggah ke Google Drive!');
        } else {
          showToast(res ? res.message : 'Gagal unggah foto.');
        }
      });
    });

    document.getElementById('productCrudForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = document.getElementById('btnSaveProduct');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';

      var payload = {
        isEdit: document.getElementById('prodIsEdit').value === '1',
        id: document.getElementById('prodId').value,
        nama: document.getElementById('prodNama').value,
        kategori: document.getElementById('prodKategori').value,
        deskripsi: document.getElementById('prodDeskripsi').value,
        harga: document.getElementById('prodHarga').value,
        satuan: document.getElementById('prodSatuan').value,
        stok: document.getElementById('prodStok').value,
        status: document.getElementById('prodStatus').value,
        urlFoto: document.getElementById('prodFotoUrl').value
      };

      window.baleApiCall('saveAdminProduct', { token: adminCache.token, payload: payload }, 'POST')
        .then(function (res) {
          btn.disabled = false;
          btn.textContent = 'Simpan Produk';
          if (res && res.success) {
            document.getElementById('productFormModal').classList.remove('open');
            showToast(res.message);
            adminCache.produk = {};
            adminCache.summary = null;
            loadSummary(true);
            loadProducts(true);
          } else {
            showToast(res ? res.message : 'Gagal menyimpan produk.');
          }
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'Simpan Produk';
          handleAuthError(err);
        });
    });

    // Modal Area events
    document.getElementById('btnAddArea').addEventListener('click', function () { openAreaModal(null); });
    document.getElementById('btnCloseAreaModal').addEventListener('click', function () { document.getElementById('areaFormModal').classList.remove('open'); });
    document.getElementById('btnCancelAreaModal').addEventListener('click', function () { document.getElementById('areaFormModal').classList.remove('open'); });
    document.getElementById('areaFotoUrl').addEventListener('input', function () { renderPreviewBox('areaFotoPreview', this.value); });

    document.getElementById('areaFotoFile').addEventListener('change', function () {
      var file = this.files[0];
      if (!file) return;
      var saveBtn = document.getElementById('btnSaveArea');
      compressAndUploadImage(file, function () {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Mengunggah Foto...';
      }, function (res) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Simpan Area';
        if (res && res.success) {
          document.getElementById('areaFotoUrl').value = res.url;
          renderPreviewBox('areaFotoPreview', res.url);
          showToast('Foto area diunggah ke Google Drive!');
        } else {
          showToast(res ? res.message : 'Gagal unggah foto.');
        }
      });
    });

    document.getElementById('areaCrudForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = document.getElementById('btnSaveArea');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';

      var payload = {
        isEdit: document.getElementById('areaIsEdit').value === '1',
        id: document.getElementById('areaId').value,
        nama: document.getElementById('areaNama').value,
        kapasitas: document.getElementById('areaKapasitas').value,
        fasilitas: document.getElementById('areaFasilitas').value,
        status: document.getElementById('areaStatus').value,
        urlFoto: document.getElementById('areaFotoUrl').value
      };

      window.baleApiCall('saveAdminArea', { token: adminCache.token, payload: payload }, 'POST')
        .then(function (res) {
          btn.disabled = false;
          btn.textContent = 'Simpan Area';
          if (res && res.success) {
            document.getElementById('areaFormModal').classList.remove('open');
            showToast(res.message);
            adminCache.tempat = {};
            adminCache.summary = null;
            loadSummary(true);
            loadAreas(true);
          } else {
            showToast(res ? res.message : 'Gagal menyimpan area.');
          }
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'Simpan Area';
          handleAuthError(err);
        });
    });

    // Pengaturan Upload Hero & Tempat
    document.getElementById('setHeroFile').addEventListener('change', function () {
      var file = this.files[0];
      if (!file) return;
      var btn = document.getElementById('btnSaveSettings');
      compressAndUploadImage(file, function () {
        btn.disabled = true;
        btn.textContent = 'Mengunggah Hero...';
      }, function (res) {
        btn.disabled = false;
        btn.textContent = 'Simpan Pengaturan';
        if (res && res.success) {
          document.getElementById('setHeroUrl').value = res.url;
          showToast('Foto Hero berhasil diunggah. Klik Simpan Pengaturan.');
        } else {
          showToast(res ? res.message : 'Gagal unggah.');
        }
      });
    });

    document.getElementById('setTempatFile').addEventListener('change', function () {
      var file = this.files[0];
      if (!file) return;
      var btn = document.getElementById('btnSaveSettings');
      compressAndUploadImage(file, function () {
        btn.disabled = true;
        btn.textContent = 'Mengunggah Foto Tempat...';
      }, function (res) {
        btn.disabled = false;
        btn.textContent = 'Simpan Pengaturan';
        if (res && res.success) {
          document.getElementById('setTempatUrl').value = res.url;
          showToast('Foto Tempat berhasil diunggah. Klik Simpan Pengaturan.');
        } else {
          showToast(res ? res.message : 'Gagal unggah.');
        }
      });
    });

    document.getElementById('adminSettingsForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = document.getElementById('btnSaveSettings');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';

      var payload = {
        namaToko: document.getElementById('setNamaToko').value,
        tagline: document.getElementById('setTagline').value,
        whatsappAdmin: document.getElementById('setWaAdmin').value,
        alamatToko: document.getElementById('setAlamat').value,
        jamBuka: document.getElementById('setJamBuka').value,
        heroImageUrl: document.getElementById('setHeroUrl').value,
        tempatImageUrl: document.getElementById('setTempatUrl').value,
        mapsUrl: document.getElementById('setMapsUrl').value,
        newAdminPassword: document.getElementById('setNewPassword').value
      };

      window.baleApiCall('saveStoreSettings', { token: adminCache.token, payload: payload }, 'POST')
        .then(function (res) {
          btn.disabled = false;
          btn.textContent = 'Simpan Pengaturan';
          if (res && res.success) {
            document.getElementById('setNewPassword').value = '';
            adminCache.summary = null;
            loadSummary(true);
            showToast(res.message);
          } else {
            showToast(res ? res.message : 'Gagal simpan.');
          }
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'Simpan Pengaturan';
          handleAuthError(err);
        });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    setupAdminEvents();
    if (typeof window.initBalePwa === 'function') {
      window.initBalePwa({ onNotify: showToast });
    }
    if (adminCache.token) {
      window.baleApiCall('checkAdminSession', { token: adminCache.token }, 'POST')
        .then(function (res) {
          if (res && res.valid) {
            showAppView();
          } else {
            sessionStorage.removeItem(TOKEN_KEY);
            adminCache.token = '';
            showLoginView();
          }
        })
        .catch(function () {
          showLoginView();
        });
    } else {
      showLoginView();
    }
  });
})();
