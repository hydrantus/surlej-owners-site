// Falling snow or rain on a <canvas>.
//   var p = startSnow(canvas, {density: 1});      // snow, as on /mikulik
//   p.set({mode: 'rain', intensity: .6, wind: .3}); // mode: 'snow' | 'rain' | 'none'; intensity 0..1
// Stops drawing when the tab is hidden or nothing falls, and draws one still frame for people
// who prefer reduced motion.
(function () {
  window.startSnow = function (canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var state = { mode: 'snow', intensity: opts.density || 1, wind: 0.1 };
    var w = 0, h = 0, parts = [], raf = 0, t = 0;

    function make(anywhere) {
      var z = Math.random(); // depth: 0 far, 1 near
      var rain = state.mode === 'rain';
      return {
        x: Math.random() * (w + 200) - 100,
        y: anywhere ? Math.random() * h : -20,
        z: z,
        r: rain ? 0.6 + z * 0.9 : 0.5 + z * z * 2.8,
        len: 8 + z * 14,
        vy: rain ? 9 + z * 8 : 0.22 + z * 1.0,
        ph: Math.random() * 6.283,
        amp: 0.25 + z * 0.7,
        o: rain ? 0.12 + z * 0.3 : 0.3 + z * 0.6
      };
    }

    function target() {
      if (state.mode === 'none') return 0;
      var per = state.mode === 'rain' ? 9000 : 6500;
      return Math.round((w * h) / per * Math.max(0, Math.min(1.6, state.intensity)));
    }

    function fit() {
      var n = target();
      while (parts.length < n) parts.push(make(true));
      parts.length = n;
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fit();
      draw();
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      var rain = state.mode === 'rain';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dfe8ff';
      ctx.lineCap = 'round';
      var slant = state.wind * 6;
      for (var i = 0; i < parts.length; i++) {
        var f = parts[i];
        ctx.globalAlpha = f.o;
        if (rain) {
          ctx.lineWidth = f.r;
          ctx.beginPath();
          ctx.moveTo(f.x, f.y);
          ctx.lineTo(f.x - slant * f.len / 10, f.y - f.len);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, 6.283);
          ctx.fill();
        }
      }
    }

    function step() {
      raf = 0;
      if (document.hidden || !parts.length) { draw(); return; }
      t += 0.008;
      var rain = state.mode === 'rain';
      var gust = rain ? state.wind * 6 : Math.sin(t * 0.35) * 0.35 + state.wind;
      for (var i = 0; i < parts.length; i++) {
        var f = parts[i];
        f.y += f.vy;
        f.x += rain ? gust * (0.6 + f.z) : gust * (0.3 + f.z) + Math.sin(t * 2.2 + f.ph) * f.amp * 0.25;
        if (f.y > h + 20) parts[i] = make(false);
        else if (f.x > w + 100) f.x = -100; else if (f.x < -100) f.x = w + 100;
      }
      draw();
      raf = requestAnimationFrame(step);
    }

    function run() { if (!reduce && !raf) raf = requestAnimationFrame(step); }

    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) run(); });
    run();

    return {
      set: function (s) {
        var modeChanged = s.mode !== undefined && s.mode !== state.mode;
        for (var k in s) state[k] = s[k];
        if (modeChanged) parts = [];
        fit();
        if (reduce) draw(); else run();
      }
    };
  };
})();
