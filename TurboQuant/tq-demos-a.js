/* tq-demos-a.js — demo-kvmem: KV-cache memory bill (CH02) */
(function () {
  "use strict";

  function boot() {
    var cv = document.getElementById("kvmemCanvas");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var MODELS = [
      { name: "7B-class", layers: 32, heads: 32, dh: 128 },
      { name: "70B-class", layers: 80, heads: 64, dh: 128 }
    ];
    var modelIdx = 0;
    var BITS = { "16": 2, "8": 1, "4": 0.5, "2.5": 2.5 / 8, "2": 0.25 };
    var bitsSel = "16";

    function tok() { return Math.round(Math.pow(10, 3 + (+el("kvmemTok").value / 100) * Math.log10(512))); }
    function el(id) { return document.getElementById(id); }

    function calc() {
      var m = MODELS[modelIdx];
      var t = tok();
      var perTokBytes = 2 /*K,V*/ * m.layers * m.heads * m.dh * BITS[bitsSel];
      return { t: t, m: m, cur: perTokBytes * t, fp16: 2 * m.layers * m.heads * m.dh * 2 * t };
    }
    function fmt(b) {
      if (b >= 1e12) return (b / 1e12).toFixed(b >= 1e13 ? 0 : 1) + " TB";
      if (b >= 1e9) return (b / 1e9).toFixed(b >= 1e10 ? 0 : 1) + " GB";
      return (b / 1e6).toFixed(0) + " MB";
    }

    function draw() {
      var s = calc();
      el("kvmemModelVal").textContent = s.m.name;
      el("kvmemTokVal").textContent = s.t >= 1e6 ? (s.t / 1e6) + "M" : Math.round(s.t / 1e3) + "K";
      el("kvmemBitsVal").textContent = bitsSel === "16" ? "16-bit FP16" : bitsSel + "-bit";
      var w = cv.clientWidth || 600, h = 280;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var L = 150, R = 20, rows = [
        { label: "FP16 reference", v: s.fp16, c: "#a7a59d", txt: "#52514e" },
        { label: bitsSel === "16" ? "FP16 (selected)" : bitsSel + "-bit cache", v: s.cur, c: "#2a78d6", txt: "#1c5cab" }
      ];
      var maxLog = Math.log(Math.max(s.fp16, s.cur, 1e9)), minLog = Math.log(1e7);
      rows.forEach(function (r, i) {
        var y = 34 + i * 64, bh = 26;
        Viz.txt(ctx, L - 12, y + bh - 7, r.label, { size: 11, fill: "#45526e", anchor: "end", weight: i === 1 ? 700 : 400 });
        var frac = (Math.log(r.v) - minLog) / (maxLog - minLog);
        frac = Math.max(0.02, Math.min(1, frac));
        ctx.fillStyle = r.c;
        roundRect(ctx, L, y, frac * (w - L - R), bh, 5);
        Viz.txt(ctx, L + frac * (w - L - R) + 8, y + bh - 7, fmt(r.v),
          { size: 11.5, fill: r.txt, weight: 700 });
      });
      /* decade gridlines */
      for (var d = Math.ceil(minLog); d <= Math.floor(maxLog); d++) {
        var x = L + (d - minLog) / (maxLog - minLog) * (w - L - R);
        ctx.strokeStyle = "#e1e0d9"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x, 118); ctx.stroke();
      }
      Viz.txt(ctx, L, h - 8, "single request · K and V · bar positions on shared log scale", { size: 9.5, fill: "#898781" });

      var comp = s.fp16 > 0 && s.fp16 !== s.cur ? (s.fp16 / s.cur) : 1;
      var fits = s.cur <= 80e9 ? "fits comfortably in one 80GB GPU alongside weights"
               : s.cur <= 320e9 ? "needs multiple GPUs — compression is what makes long context deployable"
               : "infeasible uncompressed — this is the long-context wall";
      el("kvmemReadout").innerHTML =
        "<b>" + s.m.layers + "</b> layers × <b>" + s.m.heads + "</b> heads × <b>" + s.m.dh +
        "</b> dims × 2 (K,V) × " + fmtTok(s.t) + " tokens<br>cache: <b>" + fmt(s.cur) +
        "</b> · vs FP16: <b>" + (comp > 1 ? comp.toFixed(1) + "× smaller" : "same") + "</b><br>" + fits;
    }
    function fmtTok(t) { return t >= 1e6 ? (t / 1e6) + "M" : Math.round(t / 1e3) + "K"; }
    function roundRect(c, x, y, w2, h2, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w2, y, x + w2, y + h2, Math.min(r, w2 / 2));
      c.arcTo(x + w2, y + h2, x, y + h2, r);
      c.arcTo(x, y + h2, x, y, r);
      c.arcTo(x, y, x + w2, y, r);
      c.closePath(); c.fill();
    }

    el("kvmemTok").addEventListener("input", draw);
    Array.prototype.forEach.call(el("kvmemModel").querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () {
        modelIdx = +b.getAttribute("data-m");
        Array.prototype.forEach.call(el("kvmemModel").querySelectorAll("button"), function (x) {
          x.classList.toggle("on", x === b);
        });
        draw();
      });
    });
    Array.prototype.forEach.call(el("kvmemBits").querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () {
        bitsSel = b.getAttribute("data-b");
        Array.prototype.forEach.call(el("kvmemBits").querySelectorAll("button"), function (x) {
          x.classList.toggle("on", x === b);
        });
        draw();
      });
    });
    window.addEventListener("resize", draw);
    draw();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
