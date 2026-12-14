/**
 * Konfigurasi Backend Google Apps Script untuk Vercel Frontend.
 * Ganti GAS_API_URL dengan URL Web App (/exec) dari Google Apps Script Anda.
 */
window.BALE_DURIAN_CONFIG = {
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxv3acaLuO6ioSOccB2XoRhcd6ybd6lArXBTmmJRz0czcjbStexxRTbGj7RXai5M3Bf/exec'
};

/**
 * Helper bersama untuk memanggil JSON API Google Apps Script dari Vercel.
 * Menggunakan Content-Type text/plain pada POST agar bebas CORS preflight di browser.
 */
window.baleApiCall = function (action, data, method) {
  var cfg = window.BALE_DURIAN_CONFIG || {};
  var baseUrl = String(cfg.GAS_API_URL || '').trim();

  if (!baseUrl || baseUrl.indexOf('GANTI_DENGAN_ID_DEPLOYMENT_ANDA') !== -1) {
    return Promise.reject(new Error('URL Backend Google Apps Script belum diisi di public/config.js.'));
  }

  var useMethod = (method || 'POST').toUpperCase();

  if (useMethod === 'GET') {
    var qs = ['action=' + encodeURIComponent(action)];
    if (data && typeof data === 'object') {
      var keys = Object.keys(data);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (data[k] !== undefined && data[k] !== null) {
          qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(data[k])));
        }
      }
    }
    var sep = baseUrl.indexOf('?') === -1 ? '?' : '&';
    return fetch(baseUrl + sep + qs.join('&'), {
      method: 'GET',
      redirect: 'follow'
    }).then(function (resp) {
      return resp.json();
    }).then(function (json) {
      if (!json || json.ok !== true) {
        throw new Error((json && json.error) ? json.error : 'Gagal memuat data dari server.');
      }
      return json.data;
    });
  }

  var bodyObj = { action: action };
  if (data && typeof data === 'object') {
    var pKeys = Object.keys(data);
    for (var j = 0; j < pKeys.length; j++) {
      bodyObj[pKeys[j]] = data[pKeys[j]];
    }
  }

  return fetch(baseUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(bodyObj)
  }).then(function (resp) {
    return resp.json();
  }).then(function (json) {
    if (!json || json.ok !== true) {
      throw new Error((json && json.error) ? json.error : 'Permintaan ke server gagal.');
    }
    return json.data;
  });
};

/**
 * Inisialisasi PWA bersama (Service Worker, Install Prompt Chrome/Android/Edge, & Panduan iOS Safari).
 */
window.initBalePwa = function (options) {
  var opts = options || {};
  var notify = typeof opts.onNotify === 'function' ? opts.onNotify : function () {};
  var DISMISS_KEY = 'bale_durian_pwa_banner_dismissed';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
    });
  }

  var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;

  var ua = String(window.navigator.userAgent || '').toLowerCase();
  var isIos = /(iphone|ipad|ipod)/.test(ua) || (ua.indexOf('macintosh') !== -1 && 'ontouchend' in document);
  var deferredPrompt = null;

  var bannerEl = document.getElementById('pwaInstallBanner');
  var bannerDescEl = document.getElementById('pwaBannerDesc');
  var installBtns = document.querySelectorAll('[data-pwa-install]');
  var dismissBtn = document.querySelector('[data-pwa-dismiss]');

  function setButtonsVisible(visible) {
    for (var i = 0; i < installBtns.length; i++) {
      installBtns[i].style.display = visible ? '' : 'none';
    }
  }

  function showBanner(msg) {
    if (!bannerEl || isStandalone) return;
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') return;
    } catch (e) {}
    if (bannerDescEl && msg) {
      bannerDescEl.textContent = msg;
    }
    bannerEl.classList.add('show');
  }

  function hideBanner() {
    if (bannerEl) {
      bannerEl.classList.remove('show');
    }
  }

  if (isStandalone) {
    setButtonsVisible(false);
    hideBanner();
    return;
  }

  if (dismissBtn) {
    dismissBtn.addEventListener('click', function () {
      hideBanner();
      try {
        sessionStorage.setItem(DISMISS_KEY, '1');
      } catch (e) {}
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    setButtonsVisible(true);
    showBanner('Akses katalog, galeri & reservasi lebih cepat langsung dari layar utama.');
  });

  if (isIos) {
    setButtonsVisible(true);
    showBanner('Di Safari iPhone/iPad: ketuk Bagikan (Share) lalu pilih "Add to Home Screen".');
  }

  for (var j = 0; j < installBtns.length; j++) {
    installBtns[j].addEventListener('click', function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function (choice) {
          if (choice && choice.outcome === 'accepted') {
            setButtonsVisible(false);
            hideBanner();
            notify('Memasang aplikasi Bale Durian...');
          }
          deferredPrompt = null;
        });
      } else if (isIos) {
        notify('Ketuk ikon Share di Safari lalu pilih "Add to Home Screen".');
      } else {
        notify('Buka menu browser lalu pilih "Install App" / "Tambahkan ke Layar Utama".');
      }
    });
  }

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    setButtonsVisible(false);
    hideBanner();
    notify('Aplikasi Bale Durian berhasil dipasang!');
  });
};
