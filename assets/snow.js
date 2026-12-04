// Gentle snowfall on a <canvas>. startSnow(canvas, {density}) — stops when the tab is hidden,
// and draws a single still frame for people who prefer reduced motion.
(function () {
  window.startSnow = function (canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var density = opts.density || 1;
    var w = 0, h = 0, flakes = [], raf = 0, t = 0;

    function make(anywhere) {
      var z = Math.random(); // depth: 0 far, 1 near
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -6,
        z: z,
        r: 0.5 + z * z * 2.8,
        vy: 0.22 + z * 1.0,
        ph: Math.random() * 6.283,
        amp: 0.25 + z * 0.7,
        o: 0.3 + z * 0.6
      };
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round((w * h) / 6500 * density);
      while (flakes.length < n) flakes.push(make(true));
      flakes.length = n;
      if (reduce) draw();
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        ctx.globalAlpha = f.o;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.283);
        ctx.fill();
      }
    }

    function step() {
      t += 0.008;
      var wind = Math.sin(t * 0.35) * 0.35 + 0.1;
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy;
        f.x += wind * (0.3 + f.z) + Math.sin(t * 2.2 + f.ph) * f.amp * 0.25;
        if (f.y > h + 6) { var n = make(false); n.x = Math.random() * w; flakes[i] = n; }
        if (f.x > w + 6) f.x = -6; else if (f.x < -6) f.x = w + 6;
      }
      draw();
      raf = requestAnimationFrame(step);
    }

    resize();
    window.addEventListener('resize', resize);
    if (reduce) { draw(); return; }
    raf = requestAnimationFrame(step);
    document.addEventListener('visibilitychange', function () {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(step);
    });
  };
})();
