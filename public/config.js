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
