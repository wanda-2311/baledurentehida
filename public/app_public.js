(function () {
  'use strict';

  var publicCache = {
    settings: null,
    productsByKey: {},
    galleryByKey: {},
    reviewsByProd: {},
    areas: null,
    availableProducts: [],
    currentCategory: 'Semua',
    currentSearch: '',
    currentOffset: 0,
    pageSize: 8,
    loadedProducts: [],
    categories: ['Semua'],
    galleryCategory: 'Semua',
    gallerySearch: '',
    galleryOffset: 0,
    loadedGallery: [],
    galleryCategories: ['Semua']
  };

  var searchDebounceTimer = null;
  var galleryDebounceTimer = null;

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
    var val = Number(num) || 0;
    return 'Rp ' + val.toLocaleString('id-ID');
  }

  function showToast(msg) {
    var el = document.getElementById('publicToast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(function () {
      el.classList.remove('show');
    }, 3400);
  }

  function getSvgFallbackMarkup(type, labelText) {
    var label = escapeHtml(labelText || 'Bale Durian');
    if (type === 'hero' || type === 'story') {
      return '<svg viewBox="0 0 400 400" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<radialGradient id="gHero" cx="50%" cy="40%" r="65%">' +
            '<stop offset="0%" stop-color="#256D63"/>' +
            '<stop offset="100%" stop-color="#072824"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<rect width="400" height="400" fill="url(#gHero)"/>' +
        '<circle cx="200" cy="190" r="115" fill="rgba(243,231,216,0.08)" stroke="rgba(223,183,97,0.45)" stroke-width="2"/>' +
        '<path d="M200 105 C255 110 288 158 282 212 C276 266 238 296 200 298 C162 296 124 266 118 212 C112 158 145 110 200 105 Z" fill="#C99A3B" opacity="0.9"/>' +
        '<path d="M200 105 C215 145 215 240 200 298 M152 135 C175 170 175 245 162 280 M248 135 C225 170 225 245 238 280" stroke="#072824" stroke-width="3" fill="none" opacity="0.45"/>' +
        '<path d="M200 105 C200 82 218 68 238 66 C230 85 218 96 200 105 Z" fill="#88C999"/>' +
        '<text x="200" y="348" text-anchor="middle" fill="#F3E7D8" font-family="Georgia, serif" font-size="20" font-weight="bold">' + label + '</text>' +
      '</svg>';
    }
    return '<svg viewBox="0 0 320 240" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">' +
      '<rect width="320" height="240" fill="#104943"/>' +
      '<circle cx="160" cy="108" r="56" fill="rgba(243,231,216,0.1)" stroke="rgba(223,183,97,0.45)" stroke-width="1.5"/>' +
      '<path d="M160 66 C188 70 204 94 200 122 C196 148 178 162 160 164 C142 162 124 148 120 122 C116 94 132 70 160 66 Z" fill="#C99A3B"/>' +
      '<path d="M160 66 C160 52 174 44 186 43 C180 54 172 61 160 66 Z" fill="#88C999"/>' +
      '<text x="160" y="205" text-anchor="middle" fill="#F3E7D8" font-family="sans-serif" font-size="13" font-weight="600">' + label + '</text>' +
    '</svg>';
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

  function renderImageWithFallback(url, altText, fallbackType) {
    var cleanUrl = normalizeDisplayImageUrl(url);
    if (cleanUrl !== '') {
      var driveId = extractDriveFileId(url);
      var altUrl = driveId ? ('https://lh3.googleusercontent.com/d/' + driveId + '=w1200') : '';
      return '<img src="' + escapeHtml(cleanUrl) + '" alt="' + escapeHtml(altText) + '" referrerpolicy="no-referrer" data-fb-type="' + escapeHtml(fallbackType) + '" data-fb-label="' + escapeHtml(altText) + '" data-fb-alt="' + escapeHtml(altUrl) + '" loading="lazy" onerror="window.__baleHandleImgErr(this)">';
    }
    return getSvgFallbackMarkup(fallbackType, altText);
  }

  window.__baleHandleImgErr = function (imgEl) {
    if (!imgEl || !imgEl.parentNode) return;
    var altSrc = imgEl.getAttribute('data-fb-alt') || '';
    if (altSrc && imgEl.getAttribute('data-fb-tried') !== '1') {
      imgEl.setAttribute('data-fb-tried', '1');
      imgEl.src = altSrc;
      return;
    }
    var type = imgEl.getAttribute('data-fb-type') || 'card';
    var label = imgEl.getAttribute('data-fb-label') || 'Bale Durian';
    imgEl.parentNode.innerHTML = getSvgFallbackMarkup(type, label);
  };

  function initPublicApp(forceRefresh) {
    if (!forceRefresh && publicCache.settings && publicCache.areas) {
      applySettingsUI(publicCache.settings);
      renderAreas(publicCache.areas);
      renderDurianPicker(publicCache.availableProducts);
      return;
    }

    window.baleApiCall('publicBootstrap', null, 'GET')
      .then(function (data) {
        if (!data) return;
        publicCache.settings = data.settings;
        publicCache.areas = data.areas.items || [];
        publicCache.availableProducts = data.availableProducts || [];

        if (data.products) {
          var key = makeProductCacheKey('Semua', '', 0);
          publicCache.productsByKey[key] = data.products;
          publicCache.categories = data.products.categories || ['Semua'];
          publicCache.loadedProducts = data.products.items || [];
          renderCategoryPills();
          renderProducts(publicCache.loadedProducts, data.products.hasMore);
        }

        if (data.gallery) {
          var gKey = makeProductCacheKey('Semua', '', 0);
          publicCache.galleryByKey[gKey] = data.gallery;
          publicCache.galleryCategories = data.gallery.categories || ['Semua'];
          publicCache.loadedGallery = data.gallery.items || [];
          renderGalleryCategoryPills();
          renderGallery(publicCache.loadedGallery, data.gallery.hasMore);
        }

        applySettingsUI(data.settings);
        renderAreas(publicCache.areas);
        renderDurianPicker(publicCache.availableProducts);
      })
      .catch(function (err) {
        showToast('Gagal memuat data: ' + (err && err.message ? err.message : 'Coba muat ulang.'));
      });
  }

  function applySettingsUI(s) {
    if (!s) return;
    var nama = s.NAMA_TOKO || 'Bale Durian';
    var tagline = s.TAGLINE || 'Kebun & Saung Durian Pilihan';

    document.getElementById('brandNameTop').textContent = nama;
    document.getElementById('brandTaglineTop').textContent = tagline;
    document.getElementById('brandNameFooter').textContent = nama;
    document.getElementById('brandTaglineFooter').textContent = tagline;
    document.getElementById('footerAlamat').textContent = s.ALAMAT_TOKO || '-';
    document.getElementById('footerJamBuka').textContent = s.JAM_BUKA || '-';
    document.getElementById('footerYear').textContent = String(new Date().getFullYear());

    var waNum = String(s.WHATSAPP_ADMIN || '6281234567890').replace(/\D/g, '');
    document.getElementById('footerWaBtn').href = 'https://wa.me/' + waNum + '?text=' + encodeURIComponent('Halo ' + nama + ', saya ingin bertanya mengenai stok durian dan reservasi tempat.');

    document.getElementById('heroImageContainer').innerHTML = renderImageWithFallback(s.HERO_IMAGE_URL, nama, 'hero');
    document.getElementById('storyImageContainer').innerHTML = renderImageWithFallback(s.TEMPAT_IMAGE_URL, 'Suasana ' + nama, 'story');

    renderLocationQr(s);
  }

  function renderLocationQr(s) {
    var mapsUrl = (s && s.MAPS_URL) ? String(s.MAPS_URL).trim() : '';
    var qrCard = document.getElementById('locationQrCard');
    var qrBox = document.getElementById('locationQrBox');
    var btnMaps = document.getElementById('btnOpenMapsQr');
    var footerMaps = document.getElementById('footerMapsLink');
    var qrAlamat = document.getElementById('qrCardAlamat');
    var qrTitle = document.getElementById('qrCardTitle');

    if (qrTitle) qrTitle.textContent = 'Arah Menuju ' + (s.NAMA_TOKO || 'Bale Durian');
    if (qrAlamat) qrAlamat.textContent = (s.ALAMAT_TOKO || '-') + (s.JAM_BUKA ? ' â€¢ ' + s.JAM_BUKA : '');

    if (!mapsUrl) {
      if (qrCard) qrCard.style.display = 'none';
      if (footerMaps) footerMaps.style.display = 'none';
      return;
    }

    if (qrCard) qrCard.style.display = 'flex';
    if (btnMaps) btnMaps.href = mapsUrl;
    if (footerMaps) {
      footerMaps.href = mapsUrl;
      footerMaps.style.display = 'inline';
    }

    if (qrBox) {
      if (typeof window.qrcode === 'function') {
        try {
          var qr = window.qrcode(0, 'M');
          qr.addData(mapsUrl);
          qr.make();
          qrBox.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
          return;
        } catch (err) {
          // fallback di bawah
        }
      }
      qrBox.innerHTML = '<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="#0B3B36" stroke-width="1.8"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>';
    }
  }

  function makeProductCacheKey(cat, search, offset) {
    return cat + '||' + search + '||' + offset;
  }

  function renderCategoryPills() {
    var wrap = document.getElementById('categoryFilterPills');
    var html = '';
    for (var i = 0; i < publicCache.categories.length; i++) {
      var cat = publicCache.categories[i];
      var activeCls = (cat === publicCache.currentCategory) ? ' active' : '';
      html += '<button type="button" class="filter-pill' + activeCls + '" data-cat="' + escapeHtml(cat) + '">' + escapeHtml(cat) + '</button>';
    }
    wrap.innerHTML = html;

    var btns = wrap.querySelectorAll('.filter-pill');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        publicCache.currentCategory = this.getAttribute('data-cat');
        publicCache.currentOffset = 0;
        renderCategoryPills();
        fetchPublicProducts(false);
      });
    }
  }

  function fetchPublicProducts(append) {
    var cat = publicCache.currentCategory;
    var search = publicCache.currentSearch;
    var offset = append ? publicCache.currentOffset : 0;
    var key = makeProductCacheKey(cat, search, offset);

    if (publicCache.productsByKey[key]) {
      var cached = publicCache.productsByKey[key];
      if (append) {
        publicCache.loadedProducts = publicCache.loadedProducts.concat(cached.items || []);
      } else {
        publicCache.loadedProducts = cached.items || [];
      }
      renderProducts(publicCache.loadedProducts, cached.hasMore);
      return;
    }

    var grid = document.getElementById('publicProductGrid');
    if (!append) {
      grid.innerHTML = '<div class="skeleton" style="height:310px;"></div><div class="skeleton" style="height:310px;"></div><div class="skeleton" style="height:310px;"></div><div class="skeleton" style="height:310px;"></div>';
    }

    window.baleApiCall('publicProducts', {
      category: cat,
      search: search,
      limit: publicCache.pageSize,
      offset: offset
    }, 'GET')
      .then(function (res) {
        publicCache.productsByKey[key] = res;
        if (append) {
          publicCache.loadedProducts = publicCache.loadedProducts.concat(res.items || []);
        } else {
          publicCache.loadedProducts = res.items || [];
        }
        renderProducts(publicCache.loadedProducts, res.hasMore);
      })
      .catch(function () {
        showToast('Gagal memuat katalog durian.');
      });
  }

  function renderStarIconsSvg(rating, size) {
    var sz = size || 14;
    var filledCount = Math.round(Number(rating) || 0);
    var html = '<span class="rating-stars" aria-label="Rating ' + escapeHtml(rating || 0) + ' dari 5">';
    for (var s = 1; s <= 5; s++) {
      var fillCol = (s <= filledCount) ? '#C99A3B' : 'none';
      var strokeCol = (s <= filledCount) ? '#C99A3B' : '#C9BDAE';
      html += '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" fill="' + fillCol + '" stroke="' + strokeCol + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
    }
    html += '</span>';
    return html;
  }

  function renderProductRatingSummary(p) {
    var count = Number(p.reviewCount) || 0;
    var avg = Number(p.avgRating) || 0;
    if (count > 0) {
      return renderStarIconsSvg(avg, 14) +
        '<span class="rating-score">' + avg.toFixed(1) + '</span>' +
        '<span>(' + count + ' ulasan)</span>';
    }
    return renderStarIconsSvg(0, 14) + '<span>Belum ada ulasan</span>';
  }

  function renderProducts(items, hasMore) {
    var grid = document.getElementById('publicProductGrid');
    var loadMoreBtn = document.getElementById('btnLoadMoreProducts');

    if (!items || items.length === 0) {
      grid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 36px 16px; background: rgba(255,255,255,0.06); border-radius: 20px; color: var(--cream-bg);">Belum ada produk durian yang cocok dengan pencarian Anda.</div>';
      loadMoreBtn.style.display = 'none';
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var p = items[i];
      var isHabis = (p.status !== 'Tersedia' || p.stok <= 0);
      var badgeCls = isHabis ? 'product-badge habis' : 'product-badge';
      var badgeText = isHabis ? 'Habis' : ('Stok: ' + p.stok + ' ' + escapeHtml(p.satuan));

      html += '<article class="product-card">' +
        '<div class="product-media">' +
          renderImageWithFallback(p.urlFoto, p.nama, 'card') +
          '<span class="' + badgeCls + '">' + badgeText + '</span>' +
        '</div>' +
        '<div class="product-body">' +
          '<span class="product-cat">' + escapeHtml(p.kategori) + '</span>' +
          '<h3 class="product-title">' + escapeHtml(p.nama) + '</h3>' +
          '<div class="rating-summary-row btn-open-reviews" data-idx="' + i + '" title="Lihat &amp; beri ulasan">' + renderProductRatingSummary(p) + '</div>' +
          '<p class="product-desc">' + escapeHtml(p.deskripsi || 'Durian pilihan segar.') + '</p>' +
          '<div class="product-footer">' +
            '<div>' +
              '<div class="product-price">' + formatRupiah(p.harga) + '</div>' +
              '<div class="product-unit">per ' + escapeHtml(p.satuan) + '</div>' +
            '</div>' +
            '<div style="display:flex; gap:6px;">' +
              '<button type="button" class="product-action-btn btn-detail-product" data-idx="' + i + '" title="Detail &amp; Ulasan">' +
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>' +
              '</button>' +
              '<button type="button" class="product-action-btn btn-pick-product" data-id="' + escapeHtml(p.id) + '" title="Pesan Durian Ini">' +
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</article>';
    }

    grid.innerHTML = html;
    loadMoreBtn.style.display = hasMore ? 'inline-flex' : 'none';

    var detailBtns = grid.querySelectorAll('.btn-detail-product, .btn-open-reviews');
    for (var d = 0; d < detailBtns.length; d++) {
      detailBtns[d].addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-idx'), 10);
        openProductDetail(publicCache.loadedProducts[idx]);
      });
    }

    var pickBtns = grid.querySelectorAll('.btn-pick-product');
    for (var k = 0; k < pickBtns.length; k++) {
      pickBtns[k].addEventListener('click', function () {
        var id = this.getAttribute('data-id');
        preselectProductForReservation(id);
      });
    }
  }

  function openProductDetail(p) {
    if (!p) return;
    document.getElementById('detailModalTitle').textContent = p.nama;
    var body = document.getElementById('detailModalBody');

    var starButtonsHtml = '';
    for (var s = 1; s <= 5; s++) {
      starButtonsHtml += '<button type="button" class="star-pick-btn active" data-star="' + s + '" aria-label="Beri ' + s + ' bintang">' +
        '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>' +
      '</button>';
    }

    body.innerHTML =
      '<div style="border-radius:16px; overflow:hidden; aspect-ratio:16/10; margin-bottom:14px; background:#0B3B36;">' +
        renderImageWithFallback(p.urlFoto, p.nama, 'card') +
      '</div>' +
      '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">' +
        '<span class="badge-pill badge-ok">' + escapeHtml(p.kategori) + '</span>' +
        '<strong style="font-size:1.15rem; color:var(--emerald-deep);">' + formatRupiah(p.harga) + ' / ' + escapeHtml(p.satuan) + '</strong>' +
      '</div>' +
      '<p style="color:var(--ink-muted); font-size:0.94rem; margin-bottom:10px;">' + escapeHtml(p.deskripsi || 'Durian segar pilihan.') + '</p>' +
      '<p style="font-size:0.86rem; margin-bottom:14px;">Status: <strong>' + escapeHtml(p.status) + '</strong> &bull; Sisa Stok: <strong>' + p.stok + ' ' + escapeHtml(p.satuan) + '</strong></p>' +
      '<button type="button" class="btn btn-emerald" id="modalPreselectBtn" style="width:100%;">Sertakan di Form Reservasi</button>' +
      '<div class="reviews-section">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">' +
          '<h4 style="font-family:\'Cormorant Garamond\', Georgia, serif; font-size:1.35rem; color:var(--emerald-deep);">Ulasan &amp; Rating Pembeli</h4>' +
          '<div class="rating-summary-row" id="detailRatingSummary">' + renderProductRatingSummary(p) + '</div>' +
        '</div>' +
        '<form class="review-form-box" id="productReviewForm">' +
          '<div class="form-group" style="margin-bottom:10px;">' +
            '<label>Beri Rating Anda</label>' +
            '<div class="star-picker" id="reviewStarPicker">' + starButtonsHtml + '</div>' +
            '<input type="hidden" id="revRatingValue" value="5">' +
          '</div>' +
          '<div class="form-group" style="margin-bottom:10px;">' +
            '<label for="revAuthorName">Nama Anda *</label>' +
            '<input type="text" id="revAuthorName" class="form-control" required placeholder="Contoh: Andi Wijaya">' +
          '</div>' +
          '<div class="form-group" style="margin-bottom:10px;">' +
            '<label for="revCommentText">Komentar Ulasan *</label>' +
            '<textarea id="revCommentText" class="form-control" rows="2" required placeholder="Bagaimana rasa, aroma, atau tekstur durian ini?"></textarea>' +
          '</div>' +
          '<button type="submit" class="btn btn-emerald btn-sm" id="btnSubmitReview">Kirim Ulasan</button>' +
        '</form>' +
        '<div class="review-list" id="detailReviewList">' +
          '<div style="font-size:0.85rem; color:var(--ink-muted);">Memuat ulasan...</div>' +
        '</div>' +
        '<div style="text-align:center; margin-top:12px;">' +
          '<button type="button" class="btn btn-outline-dark btn-sm" id="btnLoadMoreReviews" style="display:none;">Muat Ulasan Lainnya</button>' +
        '</div>' +
      '</div>';

    document.getElementById('productDetailModal').classList.add('open');

    document.getElementById('modalPreselectBtn').addEventListener('click', function () {
      document.getElementById('productDetailModal').classList.remove('open');
      preselectProductForReservation(p.id);
    });

    var currentStarVal = 5;
    var starBtns = document.querySelectorAll('#reviewStarPicker .star-pick-btn');
    function paintStarPicker(val) {
      for (var b = 0; b < starBtns.length; b++) {
        var sNum = parseInt(starBtns[b].getAttribute('data-star'), 10);
        if (sNum <= val) {
          starBtns[b].classList.add('active');
        } else {
          starBtns[b].classList.remove('active');
        }
      }
    }
    for (var bIdx = 0; bIdx < starBtns.length; bIdx++) {
      starBtns[bIdx].addEventListener('click', function () {
        currentStarVal = parseInt(this.getAttribute('data-star'), 10);
        document.getElementById('revRatingValue').value = String(currentStarVal);
        paintStarPicker(currentStarVal);
      });
    }

    var revState = { offset: 0, limit: 5, items: [] };
    function fetchReviews(append) {
      var cacheKey = p.id + '||' + revState.offset;
      if (publicCache.reviewsByProd[cacheKey]) {
        var cached = publicCache.reviewsByProd[cacheKey];
        revState.items = append ? revState.items.concat(cached.items || []) : (cached.items || []);
        renderDetailReviews(revState.items, cached.hasMore);
        return;
      }

      window.baleApiCall('publicProductReviews', {
        idProduk: p.id,
        limit: revState.limit,
        offset: revState.offset
      }, 'GET')
        .then(function (res) {
          publicCache.reviewsByProd[cacheKey] = res;
          revState.items = append ? revState.items.concat(res.items || []) : (res.items || []);
          renderDetailReviews(revState.items, res.hasMore);
        })
        .catch(function () {
          document.getElementById('detailReviewList').innerHTML = '<div style="font-size:0.85rem; color:var(--ink-muted);">Gagal memuat ulasan.</div>';
        });
    }

    function renderDetailReviews(items, hasMore) {
      var listEl = document.getElementById('detailReviewList');
      var moreBtn = document.getElementById('btnLoadMoreReviews');
      if (!listEl) return;

      if (!items || items.length === 0) {
        listEl.innerHTML = '<div style="font-size:0.85rem; color:var(--ink-muted); padding:8px 0;">Belum ada ulasan untuk durian ini. Jadilah yang pertama memberi rating!</div>';
        if (moreBtn) moreBtn.style.display = 'none';
        return;
      }

      var rHtml = '';
      for (var rIdx = 0; rIdx < items.length; rIdx++) {
        var rv = items[rIdx];
        rHtml += '<div class="review-item">' +
          '<div class="review-item-head">' +
            '<span class="review-author">' + escapeHtml(rv.namaPengulas) + '</span>' +
            renderStarIconsSvg(rv.rating, 13) +
          '</div>' +
          '<p class="review-text">' + escapeHtml(rv.komentar) + '</p>' +
          '<div class="review-date" style="margin-top:6px;">' + escapeHtml(rv.createdAt || '') + '</div>' +
        '</div>';
      }
      listEl.innerHTML = rHtml;
      if (moreBtn) moreBtn.style.display = hasMore ? 'inline-flex' : 'none';
    }

    document.getElementById('btnLoadMoreReviews').addEventListener('click', function () {
      revState.offset += revState.limit;
      fetchReviews(true);
    });

    document.getElementById('productReviewForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var submitBtn = document.getElementById('btnSubmitReview');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Mengirim...';

      var revPayload = {
        idProduk: p.id,
        namaPengulas: document.getElementById('revAuthorName').value,
        rating: document.getElementById('revRatingValue').value,
        komentar: document.getElementById('revCommentText').value
      };

      window.baleApiCall('createProductReview', { payload: revPayload }, 'POST')
        .then(function (res) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Kirim Ulasan';
          if (!res || !res.success) {
            showToast(res ? res.message : 'Gagal mengirim ulasan.');
            return;
          }
          p.avgRating = res.avgRating;
          p.reviewCount = res.reviewCount;
          publicCache.productsByKey = {};
          publicCache.reviewsByProd = {};
          document.getElementById('productReviewForm').reset();
          currentStarVal = 5;
          document.getElementById('revRatingValue').value = '5';
          paintStarPicker(5);
          document.getElementById('detailRatingSummary').innerHTML = renderProductRatingSummary(p);
          renderProducts(publicCache.loadedProducts, document.getElementById('btnLoadMoreProducts').style.display !== 'none');
          revState.offset = 0;
          revState.items = [];
          fetchReviews(false);
          showToast(res.message);
        })
        .catch(function (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Kirim Ulasan';
          showToast('Gagal mengirim ulasan: ' + (err && err.message ? err.message : 'Coba lagi.'));
        });
    });

    fetchReviews(false);
  }

  function preselectProductForReservation(prodId) {
    var chk = document.querySelector('.rsv-durian-chk[data-id="' + prodId + '"]');
    if (chk) {
      chk.checked = true;
      var qtyInput = document.querySelector('.rsv-durian-qty[data-id="' + prodId + '"]');
      if (qtyInput && Number(qtyInput.value) < 1) {
        qtyInput.value = 1;
      }
      showToast('Durian ditandai pada form reservasi di bawah.');
    } else {
      showToast('Produk ini sedang habis, silakan pilih jenis durian lain saat reservasi.');
    }
    document.getElementById('reservasi').scrollIntoView({ behavior: 'smooth' });
  }

  function renderAreas(areas) {
    var listEl = document.getElementById('publicVenueList');
    var selectEl = document.getElementById('rsvArea');

    if (!areas || areas.length === 0) {
      listEl.innerHTML = '<div style="padding:20px; background:var(--cream-card); border-radius:16px;">Belum ada data area/saung yang tersedia.</div>';
      selectEl.innerHTML = '<option value="">Belum ada saung tersedia</option>';
      return;
    }

    var listHtml = '';
    var selectHtml = '<option value="">-- Pilih Area / Saung --</option>';

    for (var i = 0; i < areas.length; i++) {
      var a = areas[i];
      var statusBadge = a.status === 'Penuh' ? ' <span class="badge-pill badge-warn">Penuh</span>' : ' <span class="badge-pill badge-ok">Tersedia</span>';

      listHtml += '<div class="venue-pill-card" data-area-id="' + escapeHtml(a.id) + '">' +
        '<div class="venue-thumb">' + renderImageWithFallback(a.urlFoto, a.nama, 'card') + '</div>' +
        '<div class="venue-info">' +
          '<div class="venue-name">' + escapeHtml(a.nama) + statusBadge + '</div>' +
          '<div class="venue-meta">Kapasitas: <strong>' + escapeHtml(a.kapasitas) + '</strong> &bull; ' + escapeHtml(a.fasilitas) + '</div>' +
        '</div>' +
        '<span class="venue-arrow" aria-hidden="true">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>' +
        '</span>' +
      '</div>';

      if (a.status === 'Aktif') {
        selectHtml += '<option value="' + escapeHtml(a.id) + '">' + escapeHtml(a.nama) + ' (' + escapeHtml(a.kapasitas) + ')</option>';
      }
    }

    listEl.innerHTML = listHtml;
    selectEl.innerHTML = selectHtml;

    var cards = listEl.querySelectorAll('.venue-pill-card');
    for (var j = 0; j < cards.length; j++) {
      cards[j].addEventListener('click', function () {
        var areaId = this.getAttribute('data-area-id');
        var sel = document.getElementById('rsvArea');
        sel.value = areaId;
        document.getElementById('reservasi').scrollIntoView({ behavior: 'smooth' });
        showToast('Area saung dipilih di form reservasi.');
      });
    }
  }

  function renderGalleryCategoryPills() {
    var wrap = document.getElementById('galleryCategoryPills');
    if (!wrap) return;
    var html = '';
    for (var i = 0; i < publicCache.galleryCategories.length; i++) {
      var cat = publicCache.galleryCategories[i];
      var activeCls = (cat === publicCache.galleryCategory) ? ' active' : '';
      html += '<button type="button" class="filter-pill' + activeCls + '" data-gcat="' + escapeHtml(cat) + '">' + escapeHtml(cat) + '</button>';
    }
    wrap.innerHTML = html;

    var btns = wrap.querySelectorAll('.filter-pill');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        publicCache.galleryCategory = this.getAttribute('data-gcat');
        publicCache.galleryOffset = 0;
        renderGalleryCategoryPills();
        fetchPublicGallery(false);
      });
    }
  }

  function fetchPublicGallery(append) {
    var cat = publicCache.galleryCategory;
    var search = publicCache.gallerySearch;
    var offset = append ? publicCache.galleryOffset : 0;
    var key = makeProductCacheKey(cat, search, offset);

    if (publicCache.galleryByKey[key]) {
      var cached = publicCache.galleryByKey[key];
      publicCache.loadedGallery = append
        ? publicCache.loadedGallery.concat(cached.items || [])
        : (cached.items || []);
      renderGallery(publicCache.loadedGallery, cached.hasMore);
      return;
    }

    var grid = document.getElementById('publicGalleryGrid');
    if (!append) {
      grid.innerHTML = '<div class="skeleton" style="height:240px;"></div><div class="skeleton" style="height:240px;"></div><div class="skeleton" style="height:240px;"></div><div class="skeleton" style="height:240px;"></div>';
    }

    window.baleApiCall('publicGallery', {
      category: cat,
      search: search,
      limit: publicCache.pageSize,
      offset: offset
    }, 'GET')
      .then(function (res) {
        publicCache.galleryByKey[key] = res;
        publicCache.loadedGallery = append
          ? publicCache.loadedGallery.concat(res.items || [])
          : (res.items || []);
        renderGallery(publicCache.loadedGallery, res.hasMore);
      })
      .catch(function () {
        showToast('Gagal memuat galeri foto durian.');
      });
  }

  function renderGallery(items, hasMore) {
    var grid = document.getElementById('publicGalleryGrid');
    var loadMoreBtn = document.getElementById('btnLoadMoreGallery');
    if (!grid) return;

    if (!items || items.length === 0) {
      grid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 36px 16px; background: rgba(255,255,255,0.06); border-radius: 20px; color: var(--cream-bg);">Belum ada foto galeri yang cocok.</div>';
      if (loadMoreBtn) loadMoreBtn.style.display = 'none';
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var g = items[i];
      html += '<article class="gallery-card" data-gidx="' + i + '">' +
        '<div class="gallery-media">' +
          renderImageWithFallback(g.urlFoto, g.judul, 'card') +
          '<span class="gallery-cat-badge">' + escapeHtml(g.kategori) + '</span>' +
        '</div>' +
        '<div class="gallery-caption">' +
          '<h3 class="gallery-title">' + escapeHtml(g.judul) + '</h3>' +
          '<p class="gallery-desc">' + escapeHtml(g.keterangan || 'Koleksi foto Bale Durian.') + '</p>' +
        '</div>' +
      '</article>';
    }

    grid.innerHTML = html;
    if (loadMoreBtn) loadMoreBtn.style.display = hasMore ? 'inline-flex' : 'none';

    var cards = grid.querySelectorAll('.gallery-card');
    for (var k = 0; k < cards.length; k++) {
      cards[k].addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-gidx'), 10);
        openGalleryLightbox(publicCache.loadedGallery[idx]);
      });
    }
  }

  function openGalleryLightbox(g) {
    if (!g) return;
    document.getElementById('lightboxTitle').textContent = g.judul;
    document.getElementById('lightboxCategory').textContent = g.kategori || 'Galeri Durian';
    document.getElementById('lightboxCaption').textContent = g.keterangan || '';
    document.getElementById('lightboxMedia').innerHTML = renderImageWithFallback(g.urlFoto, g.judul, 'hero');
    document.getElementById('galleryLightboxModal').classList.add('open');
  }

  function renderDurianPicker(list) {
    var wrap = document.getElementById('rsvDurianPicker');
    if (!list || list.length === 0) {
      wrap.innerHTML = '<div style="font-size:0.85rem; color:var(--ink-muted);">Belum ada stok durian siap pesan saat ini.</div>';
      return;
    }

    var html = '';
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      html += '<label class="durian-pick-item">' +
        '<span style="display:flex; align-items:center; gap:8px;">' +
          '<input type="checkbox" class="rsv-durian-chk" data-id="' + escapeHtml(d.id) + '" data-nama="' + escapeHtml(d.nama) + '" data-satuan="' + escapeHtml(d.satuan) + '">' +
          '<span><strong>' + escapeHtml(d.nama) + '</strong><br><small style="color:var(--ink-muted);">' + formatRupiah(d.harga) + '/' + escapeHtml(d.satuan) + '</small></span>' +
        '</span>' +
        '<input type="number" class="durian-pick-qty rsv-durian-qty" data-id="' + escapeHtml(d.id) + '" min="1" max="50" value="1" title="Jumlah">' +
      '</label>';
    }
    wrap.innerHTML = html;
  }

  function setupEvents() {
    var todayStr = new Date().toISOString().split('T')[0];
    document.getElementById('rsvTanggal').value = todayStr;
    document.getElementById('rsvTanggal').min = todayStr;

    document.getElementById('btnMobileMenu').addEventListener('click', function () {
      document.getElementById('mobileDrawer').classList.toggle('open');
    });

    var drawerItems = document.querySelectorAll('.drawer-nav-item');
    for (var i = 0; i < drawerItems.length; i++) {
      drawerItems[i].addEventListener('click', function () {
        document.getElementById('mobileDrawer').classList.remove('open');
      });
    }

    var dockItems = document.querySelectorAll('#publicBottomDock .dock-item');
    function setActiveDockSection(secId) {
      for (var d = 0; d < dockItems.length; d++) {
        if (dockItems[d].getAttribute('data-dock-section') === secId) {
          dockItems[d].classList.add('active');
        } else {
          dockItems[d].classList.remove('active');
        }
      }
    }
    for (var dIdx = 0; dIdx < dockItems.length; dIdx++) {
      dockItems[dIdx].addEventListener('click', function () {
        document.getElementById('mobileDrawer').classList.remove('open');
        var sec = this.getAttribute('data-dock-section');
        if (sec) setActiveDockSection(sec);
      });
    }
    var dockSections = ['top', 'katalog', 'tempat', 'galeri', 'reservasi'];
    var scrollTick = false;
    window.addEventListener('scroll', function () {
      if (scrollTick) return;
      scrollTick = true;
      window.requestAnimationFrame(function () {
        var scrollPos = (window.pageYOffset || document.documentElement.scrollTop || 0) + 160;
        var activeSec = 'top';
        for (var s = 0; s < dockSections.length; s++) {
          var el = document.getElementById(dockSections[s]);
          if (el && el.offsetTop <= scrollPos) {
            activeSec = dockSections[s];
          }
        }
        setActiveDockSection(activeSec);
        scrollTick = false;
      });
    }, { passive: true });

    document.getElementById('btnNavSearch').addEventListener('click', function () {
      document.getElementById('katalog').scrollIntoView({ behavior: 'smooth' });
      setTimeout(function () {
        document.getElementById('publicProductSearch').focus();
      }, 350);
    });

    document.getElementById('btnPublicRefresh').addEventListener('click', function () {
      publicCache.productsByKey = {};
      publicCache.galleryByKey = {};
      publicCache.reviewsByProd = {};
      publicCache.areas = null;
      publicCache.currentOffset = 0;
      publicCache.galleryOffset = 0;
      showToast('Menyegarkan data terbaru...');
      initPublicApp(true);
    });

    document.getElementById('publicProductSearch').addEventListener('input', function () {
      var val = this.value.trim();
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(function () {
        publicCache.currentSearch = val;
        publicCache.currentOffset = 0;
        fetchPublicProducts(false);
      }, 350);
    });

    document.getElementById('btnLoadMoreProducts').addEventListener('click', function () {
      publicCache.currentOffset += publicCache.pageSize;
      fetchPublicProducts(true);
    });

    document.getElementById('publicGallerySearch').addEventListener('input', function () {
      var val = this.value.trim();
      clearTimeout(galleryDebounceTimer);
      galleryDebounceTimer = setTimeout(function () {
        publicCache.gallerySearch = val;
        publicCache.galleryOffset = 0;
        fetchPublicGallery(false);
      }, 350);
    });

    document.getElementById('btnLoadMoreGallery').addEventListener('click', function () {
      publicCache.galleryOffset += publicCache.pageSize;
      fetchPublicGallery(true);
    });

    document.getElementById('btnCloseDetailModal').addEventListener('click', function () {
      document.getElementById('productDetailModal').classList.remove('open');
    });

    document.getElementById('btnCloseLightbox').addEventListener('click', function () {
      document.getElementById('galleryLightboxModal').classList.remove('open');
    });

    document.getElementById('galleryLightboxModal').addEventListener('click', function (e) {
      if (e.target === this) {
        this.classList.remove('open');
      }
    });

    document.getElementById('publicReservationForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = document.getElementById('btnSubmitReservation');
      btn.disabled = true;
      btn.textContent = 'Menyimpan Reservasi...';

      var selectedDurians = [];
      var chks = document.querySelectorAll('.rsv-durian-chk');
      for (var c = 0; c < chks.length; c++) {
        if (chks[c].checked) {
          var pid = chks[c].getAttribute('data-id');
          var pnama = chks[c].getAttribute('data-nama');
          var psat = chks[c].getAttribute('data-satuan');
          var qEl = document.querySelector('.rsv-durian-qty[data-id="' + pid + '"]');
          var qty = qEl ? (Number(qEl.value) || 1) : 1;
          selectedDurians.push(pnama + ' (' + qty + ' ' + psat + ')');
        }
      }

      var payload = {
        namaPembeli: document.getElementById('rsvNama').value,
        noWa: document.getElementById('rsvWa').value,
        idTempat: document.getElementById('rsvArea').value,
        tanggal: document.getElementById('rsvTanggal').value,
        jam: document.getElementById('rsvJam').value,
        jumlahOrang: document.getElementById('rsvJumlah').value,
        pesananDurian: selectedDurians.join(', '),
        catatan: document.getElementById('rsvCatatan').value
      };

      window.baleApiCall('createReservation', { payload: payload }, 'POST')
        .then(function (res) {
          btn.disabled = false;
          btn.textContent = 'Kirim Reservasi Tempat';

          if (!res || !res.success) {
            showToast(res ? res.message : 'Gagal mengirim reservasi.');
            return;
          }

          var r = res.reservation;
          document.getElementById('reservationFormWrap').style.display = 'none';
          document.getElementById('reservationSuccessBox').style.display = 'block';
          document.getElementById('successRsvKode').textContent = r.kode;
          document.getElementById('successRsvSummary').innerHTML =
            '<p><strong>Nama:</strong> ' + escapeHtml(r.namaPembeli) + ' (' + escapeHtml(r.noWa) + ')</p>' +
            '<p><strong>Area/Saung:</strong> ' + escapeHtml(r.namaTempat) + ' (' + r.jumlahOrang + ' orang)</p>' +
            '<p><strong>Jadwal:</strong> ' + escapeHtml(r.tanggal) + ' pukul ' + escapeHtml(r.jam) + '</p>' +
            '<p><strong>Pesanan Durian:</strong> ' + escapeHtml(r.pesananDurian) + '</p>' +
            '<p><strong>Catatan:</strong> ' + escapeHtml(r.catatan) + '</p>';

          var waTarget = String(res.whatsappAdmin || '6281234567890').replace(/\D/g, '');
          var waMsg = 'Halo Bale Durian, saya baru saja melakukan reservasi:\n' +
            'Kode: ' + r.kode + '\n' +
            'Nama: ' + r.namaPembeli + '\n' +
            'Area/Saung: ' + r.namaTempat + '\n' +
            'Tanggal/Jam: ' + r.tanggal + ' ' + r.jam + '\n' +
            'Jumlah Orang: ' + r.jumlahOrang + '\n' +
            'Pesanan Durian: ' + r.pesananDurian + '\n' +
            'Mohon konfirmasinya ya. Terima kasih!';
          document.getElementById('btnSendRsvWa').href = 'https://wa.me/' + waTarget + '?text=' + encodeURIComponent(waMsg);
          showToast('Reservasi berhasil dicatat!');
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'Kirim Reservasi Tempat';
          showToast('Terjadi kesalahan: ' + (err && err.message ? err.message : 'Gagal simpan.'));
        });
    });

    document.getElementById('btnNewReservation').addEventListener('click', function () {
      document.getElementById('publicReservationForm').reset();
      document.getElementById('rsvTanggal').value = todayStr;
      document.getElementById('reservationSuccessBox').style.display = 'none';
      document.getElementById('reservationFormWrap').style.display = 'block';
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    setupEvents();
    initPublicApp(false);
    if (typeof window.initBalePwa === 'function') {
      window.initBalePwa({ onNotify: showToast });
    }
  });
})();
