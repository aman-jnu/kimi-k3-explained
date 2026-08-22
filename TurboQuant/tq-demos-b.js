/* tq-demos-b.js — demo-lloyd: train a Lloyd–Max quantizer live (CH04) */
(function () {
  "use strict";

  function boot() {
    var cv = document.getElementById("lloydCanvas");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var dist = "gauss", b = 2, cents = [], iter = 0, auto = null;

    var DISTS = {
      gauss:   { name: "N(0,1)",     f: function (x) { return Math.exp(-x * x / 2); },                    lo: -4, hi: 4, varr: 1 },
      beta16:  { name: "Beta d=16",  f: function (x) { return Math.pow(1 - x * x, 6.5); },                lo: -1, hi: 1, varr: 1 / 16 },
      beta1536:{ name: "Beta d=1536",f: function (x) { return Math.exp(-x * x * 1536 / 2); },             lo: -0.12, hi: 0.12, varr: 1 / 1536 }
    };

    function grid(N) {
      var D = DISTS[dist], xs = [], ws = [], tot = 0, i;
      for (i = 0; i <= N; i++) {
        var x = D.lo + (D.hi - D.lo) * i / N;
        xs.push(x);
        ws.push(D.f(x)); tot += D.f(x);
      }
      for (i = 0; i <= N; i++) ws[i] /= tot;
      return { xs: xs, ws: ws, D: D };
    }
    function reset() {
      var g = grid(600), n = Math.pow(2, b), i;
      cents = [];
      for (i = 0; i < n; i++) {
        var q = (i + 0.5) / n, acc = 0, j = 0;
        while (j < g.ws.length - 1 && acc < q) { acc += g.ws[j]; j++; }
        cents.push(g.xs[j]);
      }
      iter = 0;
      step(); draw();
    }
    function step() {
      var g = grid(900), n = cents.length, k, out = [];
      cents.sort(function (a, c) { return a - c; });
      for (k = 0; k < n; k++) {
        var lo = k === 0 ? g.D.lo : (cents[k - 1] + cents[k]) / 2;
        var hi = k === n - 1 ? g.D.hi : (cents[k] + cents[k + 1]) / 2;
        var num = 0, den = 0;
        for (var i = 0; i < g.xs.length; i++) {
          if (g.xs[i] >= lo && g.xs[i] < hi) { num += g.xs[i] * g.ws[i]; den += g.ws[i]; }
        }
        out.push(den > 0 ? num / den : cents[k]);
      }
      cents = out; iter++;
      draw();
    }
    function mse() {
      var g = grid(900), s = 0;
      for (var i = 0; i < g.xs.length; i++) {
        var best = 1e9;
        for (var k = 0; k < cents.length; k++) best = Math.min(best, Math.pow(g.xs[i] - cents[k], 2));
        s += best * g.ws[i];
      }
      return s;
    }

    function draw() {
      var D = DISTS[dist];
      el("lloydDistVal").textContent = D.name;
      el("lloydBVal").textContent = b + " bit" + (b > 1 ? "s" : "") + " → " + Math.pow(2, b) + " levels";
      var w = cv.clientWidth || 600, h = 300;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      var padL = 18, padR = 18, base = h - 40, top = 24;
      var g = grid(500), maxF = 0, i;
      for (i = 0; i < g.ws.length; i++) maxF = Math.max(maxF, D.f(g.xs[i]));
      function X(x) { return padL + (x - D.lo) / (D.hi - D.lo) * (w - padL - padR); }
      function Y(fv) { return base - fv / maxF * (base - top); }

      /* density fill */
      ctx.beginPath();
      ctx.moveTo(X(g.xs[0]), base);
      for (i = 0; i < g.xs.length; i++) ctx.lineTo(X(g.xs[i]), Y(D.f(g.xs[i])));
      ctx.lineTo(X(g.xs[g.xs.length - 1]), base);
      ctx.closePath();
      ctx.fillStyle = "rgba(22,33,60,0.08)"; ctx.fill();

      /* Voronoi cells */
      var sorted = cents.slice().sort(function (a, c) { return a - c; });
      for (var k = 0; k < sorted.length; k++) {
        var lo = k === 0 ? D.lo : (sorted[k - 1] + sorted[k]) / 2;
        var hi = k === sorted.length - 1 ? D.hi : (sorted[k] + sorted[k + 1]) / 2;
        if (k % 2 === 0) {
          ctx.fillStyle = "rgba(42,120,214,0.07)";
          ctx.fillRect(X(lo), top, X(hi) - X(lo), base - top);
        }
        if (k > 0) {
          ctx.strokeStyle = "#c3c2b7"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(X(lo), top); ctx.lineTo(X(lo), base); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      /* density stroke */
      ctx.strokeStyle = "#45526e"; ctx.lineWidth = 2;
      ctx.beginPath();
      for (i = 0; i < g.xs.length; i++) { var px = X(g.xs[i]), py = Y(D.f(g.xs[i])); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke();
      /* centroids */
      sorted.forEach(function (c) {
        var cx = X(c), cy = Y(D.f(c));
        ctx.fillStyle = "#eda100";
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#9a6700"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx, cy + 7); ctx.lineTo(cx, base); ctx.stroke();
      });
      Viz.txt(ctx, padL, h - 10, "amber dots = centroids · vertical dashes = decision boundaries (Voronoi midpoints)", { size: 9.5 });

      var m = mse(), pd = 2.72 * D.varr * Math.pow(4, -b) / D.varr * D.varr;
      pd = 2.72 * D.varr * Math.pow(4, -b);
      el("lloydReadout").innerHTML =
        "iteration <b>" + iter + "</b> · levels <b>" + cents.length + "</b><br>" +
        "measured MSE: <b>" + m.toExponential(3) + "</b> (" + (m / D.varr * 100).toFixed(2) + "% of variance)<br>" +
        "Panter–Dite asymptote (√3π/2 · σ² · 4<sup>−b</sup>): <b>" + pd.toExponential(3) + "</b>";
    }

    function wire(id, fn) { var bEl = document.getElementById(id); if (bEl) bEl.addEventListener("click", fn); }
    wire("lloydStep", function () { for (var i = 0; i < 10; i++) step(); });
    wire("lloydReset", reset);
    wire("lloydAuto", function () {
      if (auto) { clearInterval(auto); auto = null; return; }
      auto = setInterval(step, 250);
    });
    Array.prototype.forEach.call(document.querySelectorAll("#lloydDist button"), function (btn) {
      btn.addEventListener("click", function () {
        dist = btn.getAttribute("data-d");
        Array.prototype.forEach.call(document.querySelectorAll("#lloydDist button"), function (x) { x.classList.toggle("on", x === btn); });
        reset();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("#lloydB button"), function (btn) {
      btn.addEventListener("click", function () {
        b = +btn.getAttribute("data-b");
        Array.prototype.forEach.call(document.querySelectorAll("#lloydB button"), function (x) { x.classList.toggle("on", x === btn); });
        reset();
      });
    });
    window.addEventListener("resize", draw);
    reset();
  }

  function el(id) { return document.getElementById(id); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
