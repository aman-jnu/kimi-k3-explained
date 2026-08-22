/* tq-hero.js — signature hero animation: a smooth signal snapped to Lloyd–Max levels.
   Amber = true value, blue staircase = b-bit reconstruction. Bit-width cycles 1→2→3. */
(function () {
  "use strict";

  function boot() {
    var cv = document.getElementById("heroWave");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);

    /* Gaussian-optimal Lloyd–Max centroids (unit variance), scaled by 1/sqrt(d)-style sigma.
       For N(0, s^2): b=1 -> {±0.7979s}; b=2 -> {±0.4528s, ±1.510s}; b=3 -> {±0.2338, ±0.7376, ±1.4806}s */
    var CODEBOOKS = {
      1: [0.7979],
      2: [0.4528, 1.510],
      3: [0.2338, 0.7376, 1.4806]
    };
    var ORDER = [1, 2, 3];

    function fit() {
      var w = cv.clientWidth, h = cv.clientHeight || 300;
      cv.width = w * dpr; cv.height = h * dpr;
    }
    fit();
    window.addEventListener("resize", fit);

    function f(x, t) {
      /* composite wave, phase drifting slowly */
      var p = t * 0.00035;
      return 0.62 * Math.sin(2.1 * x + p * 2.0)
           + 0.28 * Math.sin(5.3 * x - p * 3.1)
           + 0.14 * Math.sin(9.7 * x + p * 5.0);
    }

    var last = 0, frame = 0;
    function loop(ts) {
      requestAnimationFrame(loop);
      if (!last) last = ts;
      if (ts - last < 33) return;             /* ~30 fps */
      frame += ts - last;
      last = ts;
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      var W = cv.width / dpr, H = cv.height / dpr;
      var b = ORDER[Math.floor(ts / 3600) % ORDER.length];
      var cb = CODEBOOKS[b];
      var sig = 1.05;                          /* signal std */
      var mid = H / 2, amp = H * 0.36;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#0b1226";
      ctx.fillRect(0, 0, W, H);

      /* codebook level guides */
      ctx.strokeStyle = "rgba(125,180,255,0.10)";
      ctx.lineWidth = 1;
      cb.forEach(function (c) {
        [-c, c].forEach(function (lvl) {
          var y = mid - lvl / sig * amp;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
        });
      });

      /* staircase reconstruction (blue) */
      var stepPx = 26;
      ctx.strokeStyle = "#7db4ff";
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (var px = 0; px <= W; px += stepPx) {
        var v = Math.max(-sig, Math.min(sig, f(px / W * 6.283, ts)));
        var best = cb[0], dmin = 1e9;
        cb.forEach(function (c) {
          [-c, c].forEach(function (lvl) {
            var dd = Math.abs(v - lvl);
            if (dd < dmin) { dmin = dd; best = lvl; }
          });
        });
        var yq = mid - best / sig * amp;
        if (px === 0) ctx.moveTo(0, yq);
        else { ctx.lineTo(px, yq); ctx.lineTo(px + stepPx, yq); }
      }
      ctx.stroke();

      /* true signal (amber) */
      ctx.strokeStyle = "#ffc65c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var x = 0; x <= W; x += 2) {
        var y = mid - f(x / W * 6.283, ts) / sig * amp;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      /* label */
      ctx.font = "600 11px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#8fa3cf";
      ctx.fillText("b = " + b + "   ·   " + cb.length * 2 + " levels   ·   error ÷ 4 per bit", 12, H - 12);
    }
    requestAnimationFrame(loop);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
