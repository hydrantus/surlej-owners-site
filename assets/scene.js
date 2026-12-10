// The living landscape of the home page: Lej da Silvaplana seen from Surlej, coloured for the real
// time of day, season and (when available) the current weather in Silvaplana.
//
// How it works, all in the browser:
//   * Sun position for Silvaplana is computed from the clock (no service needed). Its elevation picks
//     the light: night, blue hour, sunset/alpenglow, golden hour, day; in between, colours blend.
//   * The date picks the season's materials: snow line, frozen lake, meadow colour, larches (gold in
//     October). Key dates are blended too, so the scene changes a little every day.
//   * Weather comes from https://geo.surlej-owners.ch/weather (Open-Meteo, cached by Cloudflare).
//     Without it, the scene uses typical weather for the season.
//   * Every colour of alps.svg is a CSS variable; this script sets them on the .scene element.
//
// Preview any moment: ?at=2026-10-20T17:30 (local time)  ?weather=clear|cloudy|overcast|fog|rain|snow|storm
// Time-lapse: ?speed=3600 (one hour per second).  ?speed=86400&at=2026-01-01T12:00 shows a year in ~6 min.
(function () {
  var LAT = 46.457, LON = 9.795; // Surlej
  var WEATHER_URL = 'https://geo.surlej-owners.ch/weather';

  // ---------- colour helpers ----------
  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function prep(v) { // '#rrggbb' -> [r,g,b], recursively
    if (typeof v === 'string' && v[0] === '#') return hex(v);
    if (Array.isArray(v)) return v.map(prep);
    if (v && typeof v === 'object') { var o = {}; for (var k in v) o[k] = prep(v[k]); return o; }
    return v;
  }
  function lerp(a, b, t) {
    if (typeof a === 'number') return a + (b - a) * t;
    if (Array.isArray(a)) return a.map(function (x, i) { return lerp(x, b[i], t); });
    var o = {}; for (var k in a) o[k] = lerp(a[k], b[k], t); return o;
  }
  function mul(c, k) { return [c[0] * k[0], c[1] * k[1], c[2] * k[2]]; }
  function scale(c, s) { return [c[0] * s, c[1] * s, c[2] * s]; }
  function mix(a, b, t) { return lerp(a, b, t); }
  function css(c) { return 'rgb(' + c.map(function (v) { return Math.round(Math.max(0, Math.min(255, v))); }).join(',') + ')'; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function grey(c) { var l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return [l * 0.96, l * 0.98, l * 1.04]; }
  function keyed(frames, key, x) { // blend between keyframes sorted by frames[i][key]
    if (x <= frames[0][key]) return frames[0];
    for (var i = 1; i < frames.length; i++) {
      if (x <= frames[i][key]) {
        var a = frames[i - 1], b = frames[i];
        return lerp(a, b, (x - a[key]) / (b[key] - a[key]));
      }
    }
    return frames[frames.length - 1];
  }

  // ---------- light, by sun elevation (degrees) ----------
  // sky: 7 stops top to horizon; amb: light on the land; snow: light on snow (pink at alpenglow).
  var LIGHT = prep([
    { e: -18, sky: ['#03061a', '#070d27', '#0d1638', '#162149', '#1e2a56', '#26305f', '#2b3565'], amb: [.30, .32, .52], snow: [.46, .50, .78], stars: 1, lights: 1 },
    { e: -6, sky: ['#070c22', '#0f1a3f', '#26306a', '#5a5590', '#b78ea8', '#e7b6a6', '#f3c9a7'], amb: [.38, .40, .66], snow: [1.0, .87, .93], stars: .8, lights: 1 },
    { e: -1, sky: ['#24366f', '#3f528f', '#6e74ab', '#b58ea8', '#eea383', '#ffbf8a', '#ffd49e'], amb: [.70, .60, .64], snow: [1.06, .82, .80], stars: .12, lights: .8 },
    { e: 4, sky: ['#3a69b2', '#557fc2', '#7798cf', '#a3b5d6', '#d9cdc4', '#f3d3b0', '#f9dcb5'], amb: [.96, .84, .74], snow: [1.05, .93, .84], stars: 0, lights: 0 },
    { e: 12, sky: ['#3168bb', '#4479c6', '#5f91d3', '#82aade', '#a8c3e6', '#c9d9ee', '#dde6f1'], amb: [1, .97, .93], snow: [1.02, 1, .98], stars: 0, lights: 0 },
    { e: 35, sky: ['#2a63bd', '#3874c9', '#5189d4', '#74a3df', '#9cbfe8', '#c0d6ef', '#d9e5f3'], amb: [1.04, 1.04, 1.04], snow: [1, 1, 1], stars: 0, lights: 0 }
  ]);

  // ---------- materials, by day of year ----------
  var WINTER = { far: ['#9aa0b4', '#6a7088'], mid: ['#5a6475', '#3a4352'], shore: ['#f6f8fc', '#e2e8f2', '#b9c3d6', '#7d889e'], pine: '#26392f', larch: '#5a5048', water: '#2b4a66', snowLow: 1, snowMid: 1, snowHigh: 1, midSnow: .5, ice: .95 };
  var SEASONS = prep([
    Object.assign({ d: 15 }, WINTER),
    Object.assign({ d: 80 }, WINTER),
    { d: 120, far: ['#8a8c98', '#5d6274'], mid: ['#4d6248', '#2f4130'], shore: ['#a9ad7a', '#8a9660', '#5f7342', '#3d5030'], pine: '#23392b', larch: '#8bb35a', water: '#2d6478', snowLow: .3, snowMid: 1, snowHigh: 1, midSnow: 0, ice: 0 },
    { d: 165, far: ['#8a8a92', '#5c6070'], mid: ['#41633f', '#2a442b'], shore: ['#9cc46a', '#77a24f', '#4f7a37', '#2f4d24'], pine: '#22392a', larch: '#6aa043', water: '#1f7f93', snowLow: 0, snowMid: .65, snowHigh: 1, midSnow: 0, ice: 0 },
    { d: 227, far: ['#8d8a88', '#5f5f68'], mid: ['#3c5b3a', '#263f28'], shore: ['#93b75f', '#6f9446', '#4a7033', '#2c4522'], pine: '#203627', larch: '#557f3a', water: '#1d7a8c', snowLow: 0, snowMid: .15, snowHigh: .85, midSnow: 0, ice: 0 },
    { d: 268, far: ['#8d8984', '#5f5d64'], mid: ['#556036', '#36432a'], shore: ['#b3a964', '#8c8a4b', '#5d6435', '#3a4226'], pine: '#213527', larch: '#b49b3f', water: '#276a7c', snowLow: 0, snowMid: .25, snowHigh: .9, midSnow: 0, ice: 0 },
    { d: 293, far: ['#8e8a86', '#605e66'], mid: ['#7a6a33', '#4a4128'], shore: ['#c2a660', '#98803f', '#66572f', '#3f3823'], pine: '#203427', larch: '#e6a535', water: '#26647a', snowLow: .1, snowMid: .8, snowHigh: 1, midSnow: 0, ice: 0 },
    { d: 329, far: ['#959aac', '#666b82'], mid: ['#566070', '#384151'], shore: ['#eef2f8', '#d3dbe8', '#a7b2c6', '#6f7b91'], pine: '#24372d', larch: '#6b5a4a', water: '#284a62', snowLow: .8, snowMid: 1, snowHigh: 1, midSnow: .35, ice: 0 },
    Object.assign({ d: 380 }, prep(WINTER))
  ]);

  // ---------- sun and moon ----------
  function sun(date) {
    var r = Math.PI / 180, d = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 864e5;
    var L = 280.46 + 0.9856474 * d, g = (357.528 + 0.9856003 * d) * r;
    var lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, eps = (23.439 - 4e-7 * d) * r;
    var ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    var ha = ((18.697374558 + 24.06570982441908 * d) * 15 + LON) * r - ra, lat = LAT * r;
    var el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
    var az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(ha));
    return { el: el / r, az: (az / r + 360) % 360 };
  }
  function moonPhase(date) { // 0 new, .5 full
    var p = ((date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) / 29.530588853;
    return p - Math.floor(p);
  }
  function drawMoon(cv, f) {
    var ctx = cv.getContext('2d'), s = cv.width, r = s / 2 - 1;
    ctx.clearRect(0, 0, s, s);
    ctx.save(); ctx.translate(s / 2, s / 2);
    ctx.fillStyle = 'rgba(200,205,230,.10)'; // earthshine
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
    var waxing = f < 0.5, k = Math.cos(2 * Math.PI * f), crescent = k > 0;
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, !waxing);
    ctx.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, waxing ? crescent : !crescent);
    var grd = ctx.createRadialGradient(-r * .25, -r * .25, r * .1, 0, 0, r);
    grd.addColorStop(0, '#fffaf0'); grd.addColorStop(.7, '#f2e6cf'); grd.addColorStop(1, '#d8cbb4');
    ctx.fillStyle = grd; ctx.fill();
    ctx.restore();
  }

  // ---------- weather ----------
  // -> {cloud 0..1, fog 0..1, mode 'none'|'snow'|'rain', amount 0..1, wind}
  var NAMED = {
    clear: { cloud: 0 }, cloudy: { cloud: .45 }, overcast: { cloud: .9 }, fog: { cloud: .8, fog: 1 },
    rain: { cloud: .95, mode: 'rain', amount: .6 }, snow: { cloud: .9, mode: 'snow', amount: .8 },
    storm: { cloud: 1, mode: 'rain', amount: 1, wind: .6 }
  };
  function fromCode(w) {
    var c = w.code, x = { cloud: 0, fog: 0, mode: 'none', amount: 0, wind: clamp((w.wind || 0) / 40, 0, .8) };
    if (c === 1) x.cloud = .15; else if (c === 2) x.cloud = .45; else if (c === 3) x.cloud = .9;
    else if (c === 45 || c === 48) { x.cloud = .8; x.fog = 1; }
    else if (c >= 51 && c <= 57) { x.cloud = .9; x.mode = 'rain'; x.amount = .3; }
    else if (c >= 61 && c <= 67) { x.cloud = .95; x.mode = 'rain'; x.amount = [.5, .5, .8, .8, 1, 1, 1][c - 61]; }
    else if (c >= 80 && c <= 82) { x.cloud = .8; x.mode = 'rain'; x.amount = [.5, .8, 1][c - 80]; }
    else if (c >= 71 && c <= 77) { x.cloud = .9; x.mode = 'snow'; x.amount = [.4, .4, .7, .7, 1, 1, .4][c - 71]; }
    else if (c === 85 || c === 86) { x.cloud = .85; x.mode = 'snow'; x.amount = c === 85 ? .6 : 1; }
    else if (c >= 95) { x.cloud = 1; x.mode = 'rain'; x.amount = 1; }
    if (typeof w.cloud === 'number' && x.mode === 'none' && !x.fog) x.cloud = w.cloud / 100;
    if (x.mode === 'rain' && typeof w.temp === 'number' && w.temp < 0.5) x.mode = 'snow';
    return x;
  }
  function typical(m, el) { // no live weather: clear, with gentle snow on winter evenings and nights
    var snowing = m.snowLow > .6 && el < 0;
    return { cloud: .1, fog: 0, mode: snowing ? 'snow' : 'none', amount: snowing ? .7 : 0, wind: .1 };
  }

  // ---------- the scene ----------
  window.startScene = function (opts) {
    var q = new URLSearchParams(location.search);
    var at = q.get('at') ? Date.parse(q.get('at')) : NaN;
    var speed = parseFloat(q.get('speed')) || 1;
    var t0 = isNaN(at) ? Date.now() : at, p0 = Date.now();
    var forced = NAMED[q.get('weather')] || null;
    var live = null;
    var root = opts.root, el = opts;
    var moonF = -1;

    function now() { return new Date(t0 + (Date.now() - p0) * speed); }
    function dayOfYear(d) { return (d - new Date(d.getFullYear(), 0, 0)) / 864e5; }

    function render() {
      var date = now(), s = sun(date);
      var doy = dayOfYear(date); if (doy < 15) doy += 365;
      var m = keyed(SEASONS, 'd', doy);
      var L = keyed(LIGHT, 'e', s.el);
      var w = forced ? Object.assign({ cloud: 0, fog: 0, mode: 'none', amount: 0, wind: .1 }, forced)
        : live ? live : typical(m, s.el);
      var c = w.cloud;

      var dim = 1 - 0.38 * c;
      var amb = scale(L.amb, dim), snowLight = scale(lerp(L.snow, L.amb, .55 * c), dim);
      var sky = L.sky.map(function (col) { return mix(col, scale(grey(col), 1 - .12 * c), .7 * c); });

      var vars = {};
      function set(k, v) { vars[k] = typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : css(v); }
      set('far-0', mix(mul(m.far[0], amb), sky[4], .22));
      set('far-1', mix(mul(m.far[1], amb), sky[5], .18));
      var snow0 = mul([255, 255, 255], snowLight), snow1 = mul([233, 237, 245], snowLight);
      set('snow-0', snow0); set('snow-1', snow1); set('snow-2', mix(snow1, sky[3], .45));
      set('mid-0', mix(mul(m.mid[0], amb), sky[5], .1));
      set('mid-1', mul(m.mid[1], amb));
      var water = mul(m.water, amb);
      set('lake-0', mix(sky[5], water, .35)); set('lake-1', mix(sky[3], water, .6)); set('lake-2', scale(water, .75));
      set('reflect', scale(mul(m.mid[1], amb), .6)); set('reflect-op', .38);
      set('shimmer', mix(sky[5], [255, 255, 255], .3)); set('shimmer-op', (1 - m.ice) * (1 - .6 * c));
      var shore = m.shore.map(function (col) { return mul(col, m.snowLow > .5 ? mix(amb, snowLight, .35) : amb); });
      set('shore-0', shore[0]); set('shore-1', shore[1]); set('shore-2', shore[2]); set('shore-3', shore[3]);
      set('ice-0', mul([240, 244, 250], mix(amb, snowLight, .35))); set('ice-1', mul([200, 210, 226], amb));
      set('pine', mul(m.pine, amb)); set('pine-far', scale(mul(m.pine, amb), .9)); set('larch', mul(m.larch, amb));
      set('snow-low', m.snowLow); set('snow-mid', m.snowMid); set('snow-high', m.snowHigh);
      set('mid-snow', m.midSnow); set('ice', m.ice); set('lights', L.lights);
      set('fog', mix(sky[5], [235, 238, 245], .3)); set('fog-op', w.fog * .85);
      set('cloud', mix(sky[4], scale([250, 251, 255], (amb[0] + amb[1] + amb[2]) / 3), .55));
      set('cloud-op', clamp((c - .2) * 1.25, 0, .9));
      for (var k in vars) root.style.setProperty('--' + k, vars[k]);
      root.style.background = 'linear-gradient(180deg,' + sky.map(function (col, i) {
        return css(col) + ' ' + [0, 28, 50, 66, 80, 90, 100][i] + '%';
      }).join(',') + ')';

      // stars, moon, sun
      if (el.stars) el.stars.style.opacity = L.stars * Math.pow(1 - c, 2);
      var night = clamp((-s.el - 2) / 6, 0, 1);
      if (el.moon) {
        var f = moonPhase(date);
        if (Math.abs(f - moonF) > .004) { drawMoon(el.moon, f); moonF = f; }
        var lit = (1 - Math.cos(2 * Math.PI * f)) / 2;
        el.moon.style.opacity = lit < .04 ? 0 : night * (1 - .85 * c);
      }
      if (el.sun) {
        // Looking south across the lake: east on the left, west on the right.
        el.sun.style.left = clamp(50 + (s.az - 180) / 1.6, -10, 110) + '%';
        el.sun.style.top = clamp(64 - s.el * 1.6, 17, 80) + '%'; // stays below the building names
        el.sun.style.opacity = clamp((s.el + 3) / 5, 0, 1) * (1 - .95 * c);
      }
      if (el.precip) el.precip.set({ mode: w.amount > 0 ? w.mode : 'none', intensity: w.amount, wind: w.wind });
      root.dataset.light = s.el > 2 ? 'day' : 'night';
    }

    function fetchWeather() {
      if (forced || !window.fetch) return;
      fetch(WEATHER_URL, { credentials: 'omit' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (w) { if (w && typeof w.code === 'number') { live = fromCode(w); render(); } })
        .catch(function () { /* keep the typical weather */ });
    }

    render();
    if (isNaN(at) && speed === 1) { fetchWeather(); setInterval(fetchWeather, 15 * 60 * 1000); }
    setInterval(render, speed > 60 ? 100 : 60 * 1000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });
    return { render: render };
  };
})();
