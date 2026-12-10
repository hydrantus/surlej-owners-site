// Chooses the UI language (it, de, fr, en) the same way on every page.
//
// Order:
//   1. ?lang=xx in the URL (a link that asks for a language; not remembered)
//   2. the language the visitor picked in the switcher (cookie "lang", 2 years)
//      — once the site has logins, the language in the user's profile goes first (see CLAUDE.md)
//   3. the browser's main language, if it is Italian, German or French
//   4. where the visitor is (country and Swiss canton from geo.surlej-owners.ch):
//        Italy, Ticino -> it; Germany, Austria, German-speaking Switzerland -> de;
//        France, French-speaking Switzerland -> fr; anywhere else -> en
//      Until that answer arrives (or if it fails), the browser's time zone stands in for the country;
//      it cannot tell Swiss cantons apart, so Switzerland counts as German there.
//   5. English
//
// Usage: SiteLang.init({ supported: ['it','de','fr','en'], apply: function (lang) { ... } })
// Buttons with data-lang="xx" inside .langs are wired up automatically.
(function () {
  var GEO_URL = 'https://geo.surlej-owners.ch/';
  var GEO_TIMEOUT_MS = 2500;
  var COOKIE = 'lang';
  // French-speaking cantons, and bilingual ones with a French majority (Fribourg, Valais).
  var FRENCH_CANTONS = ['GE', 'VD', 'NE', 'JU', 'FR', 'VS'];
  var TIME_ZONES = {
    'Europe/Rome': 'IT', 'Europe/Berlin': 'DE', 'Europe/Busingen': 'DE', 'Europe/Vienna': 'AT',
    'Europe/Paris': 'FR', 'Europe/Zurich': 'CH'
  };

  function getCookie(name) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function setCookie(name, value) {
    document.cookie = name + '=' + encodeURIComponent(value) + '; Max-Age=63072000; Path=/; SameSite=Lax' +
      (location.protocol === 'https:' ? '; Secure' : '');
  }

  function fromPlace(country, region) {
    country = String(country || '').toUpperCase();
    region = String(region || '').toUpperCase();
    if (country === 'IT') return 'it';
    if (country === 'DE' || country === 'AT') return 'de';
    if (country === 'FR') return 'fr';
    if (country === 'CH') {
      if (region === 'TI') return 'it';
      if (FRENCH_CANTONS.indexOf(region) >= 0) return 'fr';
      return 'de';
    }
    return null;
  }

  function fromBrowser() {
    var first = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    var l = String(first).slice(0, 2).toLowerCase();
    return (l === 'it' || l === 'de' || l === 'fr') ? l : null;
  }

  function fromTimeZone() {
    try { return fromPlace(TIME_ZONES[Intl.DateTimeFormat().resolvedOptions().timeZone], ''); }
    catch (e) { return null; }
  }

  function fetchGeo(done) {
    try {
      var cached = sessionStorage.getItem('geo');
      if (cached) { var g = JSON.parse(cached); return done(g.country, g.region); }
    } catch (e) { /* no sessionStorage: just fetch */ }
    if (!window.fetch) return done(null, null);
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, GEO_TIMEOUT_MS);
    fetch(GEO_URL, { signal: ctrl ? ctrl.signal : undefined, credentials: 'omit', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (g) {
        clearTimeout(timer);
        if (!g) return done(null, null);
        try { sessionStorage.setItem('geo', JSON.stringify(g)); } catch (e) { /* ignore */ }
        done(g.country, g.region);
      })
      .catch(function () { clearTimeout(timer); done(null, null); });
  }

  window.SiteLang = {
    fromPlace: fromPlace,
    init: function (opts) {
      var ok = function (l) { return l && opts.supported.indexOf(l) >= 0 ? l : null; };
      var picked = false;
      var choose = function (l) { picked = true; setCookie(COOKIE, l); opts.apply(l); };
      document.querySelectorAll('.langs [data-lang]').forEach(function (b) {
        b.addEventListener('click', function () { choose(b.dataset.lang); });
      });

      var fromUrl = ok(new URLSearchParams(location.search).get('lang'));
      var known = fromUrl || ok(getCookie(COOKIE)) || ok(fromBrowser());
      if (known) { opts.apply(known); return; }

      // Not known yet: show the time-zone guess at once, then correct it from the visitor's location.
      opts.apply(ok(fromTimeZone()) || 'en');
      fetchGeo(function (country, region) {
        if (picked) return; // the visitor chose meanwhile: never override that
        var l = ok(fromPlace(country, region));
        if (l || country) opts.apply(l || 'en');
      });
    }
  };
})();
