/*!
 * WeatherWidget v1.0
 * Hordozható időjárás widget — Open-Meteo API (ingyenes, kulcs nélkül)
 *
 * HASZNÁLAT — data attribútummal (auto-init):
 *   <div data-weather="47.4979,19.0402" data-weather-refresh="15"></div>
 *   <script src="weather-widget.js"></script>
 *
 * HASZNÁLAT — JavaScript API-val:
 *   WeatherWidget.init({ lat: 47.4979, lon: 19.0402, target: '#my-widget', refresh: 15 });
 *
 * TÉMÁZÁS — CSS custom property-k felülírásával:
 *   #my-widget { --ww-bg: #1a1d27; --ww-accent: #6c63ff; }
 */
(function (global) {
  'use strict';

  // ── WMO időjárás kódok ────────────────────────────────────────────────────
  var WMO_ICONS = {
    0:'☀️', 1:'🌤️', 2:'⛅', 3:'🌥️',
    45:'🌫️', 48:'🌫️',
    51:'🌦️', 53:'🌦️', 55:'🌦️',
    61:'🌧️', 63:'🌧️', 65:'🌧️',
    71:'🌨️', 73:'🌨️', 75:'🌨️', 77:'🌨️',
    80:'🌧️', 81:'🌧️', 82:'🌧️',
    85:'🌨️', 86:'🌨️',
    95:'⛈️', 96:'⛈️', 99:'⛈️'
  };

  var WMO_LABELS = {
    0:'Derült', 1:'Kissé felhős', 2:'Változékony', 3:'Borult',
    45:'Ködös', 48:'Ködös',
    51:'Szitálás', 53:'Szitálás', 55:'Erős szitálás',
    61:'Eső', 63:'Mérsékelt eső', 65:'Erős eső',
    71:'Hószállingózás', 73:'Mérsékelt hóesés', 75:'Erős hóesés', 77:'Jégkristályok',
    80:'Zápor', 81:'Mérsékelt zápor', 82:'Erős zápor',
    85:'Mérsékelt hózápor', 86:'Erős hózápor',
    95:'Zivatar', 96:'Zivatar jégesővel', 99:'Erős zivatar'
  };

  // ── CSS (egyszer injektálva az egész oldalra) ─────────────────────────────
  var STYLE_ID = 'ww-global-styles';

  var CSS = [
    '.ww-widget {',
    '  display: inline-flex;',
    '  align-items: center;',
    '  gap: 6px;',
    '  padding: 4px 12px;',
    '  border-radius: 8px;',
    '  background: var(--ww-bg, rgba(34,38,58,.9));',
    '  border: 1px solid var(--ww-border, rgba(46,50,80,.8));',
    '  font-size: .82rem;',
    '  color: var(--ww-text, #e2e8f0);',
    '  white-space: nowrap;',
    '  cursor: default;',
    '  font-family: inherit;',
    '  flex-shrink: 0;',
    '  user-select: none;',
    '}',
    '.ww-icon  { font-size: 1em; line-height: 1; }',
    '.ww-temp  { font-weight: 700; color: var(--ww-accent, #a78bfa); }',
    '.ww-meta  { color: var(--ww-muted, #8892b0); font-size: .75rem; }',
    '.ww-label { color: var(--ww-muted, #8892b0); font-size: .75rem; display: none; }',
    '.ww-widget.ww-show-label .ww-label { display: inline; }',
  ].join('\n');

  function injectCSS() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ── DOM felépítés ─────────────────────────────────────────────────────────
  function buildDOM(el) {
    el.classList.add('ww-widget');
    el.innerHTML =
      '<span class="ww-icon">🌡️</span>' +
      '<span class="ww-temp">—</span>' +
      '<span class="ww-meta">—</span>' +
      '<span class="ww-label"></span>';
  }

  // ── API lekérés ───────────────────────────────────────────────────────────
  function fetchWeather(lat, lon, callback) {
    var url =
      'https://api.open-meteo.com/v1/forecast' +
      '?latitude=' + lat +
      '&longitude=' + lon +
      '&current=temperature_2m,weathercode,windspeed_10m,relative_humidity_2m' +
      '&timezone=auto' +
      '&wind_speed_unit=kmh';

    fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (j) { callback(null, j.current); })
      .catch(function (e) { callback(e, null); });
  }

  // ── Widget frissítés ──────────────────────────────────────────────────────
  function updateWidget(el, lat, lon) {
    fetchWeather(lat, lon, function (err, c) {
      if (err) { el.style.display = 'none'; return; }

      var icon  = WMO_ICONS[c.weathercode]  || '🌡️';
      var label = WMO_LABELS[c.weathercode] || '';

      el.querySelector('.ww-icon').textContent = icon;
      el.querySelector('.ww-temp').textContent = c.temperature_2m + '°C';
      el.querySelector('.ww-meta').textContent =
        '💧' + c.relative_humidity_2m + '%  🌬️' + c.windspeed_10m + 'km/h';
      el.querySelector('.ww-label').textContent = label;
      el.title = label + ' — ' + lat + ', ' + lon;
    });
  }

  // ── Widget inicializálás ──────────────────────────────────────────────────
  function attach(el, lat, lon, refreshMin) {
    injectCSS();
    buildDOM(el);
    updateWidget(el, lat, lon);
    if (refreshMin > 0) {
      setInterval(function () { updateWidget(el, lat, lon); }, refreshMin * 60000);
    }
  }

  // ── Publikus API ──────────────────────────────────────────────────────────

  /**
   * WeatherWidget.init(opts)
   * @param {object} opts
   *   lat      {number}          - szélességi fok (kötelező)
   *   lon      {number}          - hosszúsági fok (kötelező)
   *   target   {string|Element}  - CSS selector vagy DOM elem (alap: '[data-weather]')
   *   refresh  {number}          - auto-frissítés percekben (0 = kikapcsolva)
   *   label    {boolean}         - időjárás szöveg megjelenítése (alap: false)
   */
  function init(opts) {
    opts = opts || {};
    var lat     = parseFloat(opts.lat);
    var lon     = parseFloat(opts.lon);
    var refresh = parseInt(opts.refresh, 10) || 0;
    var target  = opts.target || '[data-weather]';
    var showLabel = !!opts.label;

    if (isNaN(lat) || isNaN(lon)) {
      console.warn('WeatherWidget: érvénytelen koordináták', opts);
      return;
    }

    var el = (typeof target === 'string') ? document.querySelector(target) : target;
    if (!el) {
      console.warn('WeatherWidget: target elem nem található:', target);
      return;
    }

    if (showLabel) el.classList.add('ww-show-label');
    attach(el, lat, lon, refresh);
  }

  /**
   * WeatherWidget.autoInit()
   * Megkeresi az összes [data-weather="lat,lon"] elemet és inicializálja őket.
   * Automatikusan lefut DOMContentLoaded-re.
   */
  function autoInit() {
    var els = document.querySelectorAll('[data-weather]');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        var parts   = ((global.DASHBOARD_CONFIG || {}).weather || el.getAttribute('data-weather') || '').split(',');
        var lat     = parseFloat(parts[0]);
        var lon     = parseFloat(parts[1]);
        var refresh = parseInt(el.getAttribute('data-weather-refresh') || '0', 10);
        var label   = el.hasAttribute('data-weather-label');

        if (isNaN(lat) || isNaN(lon)) return;
        if (label) el.classList.add('ww-show-label');
        attach(el, lat, lon, refresh);
      })(els[i]);
    }
  }

  // ── Export ────────────────────────────────────────────────────────────────
  global.WeatherWidget = { init: init, autoInit: autoInit };

  // Auto-init ha vannak [data-weather] elemek
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }

}(typeof window !== 'undefined' ? window : this));
