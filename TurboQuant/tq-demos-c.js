/* tq-demos-c.js — demo-mseplay (CH05) + demo-bias (CH06)
   Implements TurboQuant-MSE (Algorithm 1) in miniature: random rotation,
   per-coordinate Lloyd–Max lookup, rotate back. Seeded for stability. */
(function () {
  "use strict";

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randUnit(rnd, d) {
    var v = new Array(d), n = 0, i;
    for (i = 0; i < d; i++) { v[i] = rnd() * 2 - 1; n += v[i] * v[i]; }
    n = Math.sqrt(n);
    for (i = 0; i < d; i++) v[i] /= n;
    return v;
  }
  function gauss(rnd) {
    var u = 1 - rnd(), v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  /* Gaussian-limit Lloyd–Max levels (unit sigma), by bit-width */
  var LEVELS = {
    1: [0.7979],
    2: [0.4528, 1.510],
    3: [0.2338, 0.7376, 1.4806],
    4: [0.1246, 0.3949, 0.8434, 1.4606]
  };
  var THEORY = { 1: 0.36, 2: 0.117, 3: 0.03, 4: 0.009 };

  function codebook(b, sigma) {
    return LEVELS[b].reduce(function (acc, l) { acc.push(l * sigma, -l * sigma); return acc; }, []).sort(function (a, c) { return a - c; });
  }
  function snap(cb, v) {
    var best = cb[0], dm = 1e9;
    for (var i = 0; i < cb.length; i++) { var d2 = Math.abs(v - cb[i]); if (d2 < dm) { dm = d2; best = cb[i]; } }
    return best;
  }

  /* ---------------- CH05 · demo-mseplay ---------------- */
  function mseplay() {
    var cv = document.getElementById("mseCanvas");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var D = 24, SIGMA = 1 / Math.sqrt(D), b = 2, showRot = true;
    var rnd = mulberry32(20250419);
    var rot = makeRot(rnd, D);
    var x = randUnit(rnd, D);
    var sumMSE = 0, trials = 0;

    function makeRot(r, d) { /* random orthogonal via Gram-Schmidt on iid Gaussians */
      var M = [], i, j, k;
      for (i = 0; i < d; i++) { M.push([]); for (j = 0; j < d; j++) M[i].push(gauss(r)); }
      for (i = 0; i < d; i++) {
        for (k = 0; k < i; k++) {
          var dot = 0;
          for (j = 0; j < d; j++) dot += M[i][j] * M[k][j];
          for (j = 0; j < d; j++) M[i][j] -= dot * M[k][j];
        }
        var nrm = 0;
        for (j = 0; j < d; j++) nrm += M[i][j] * M[i][j];
        nrm = Math.sqrt(nrm);
        for (j = 0; j < d; j++) M[i][j] /= nrm;
      }
      return M;
    }
    function apply(M, v) {
      return M.map(function (row) {
        var s = 0;
        for (var j = 0; j < row.length; j++) s += row[j] * v[j];
        return s;
      });
    }
    function quantize() {
      var y = apply(rot, x), cb = codebook(b, SIGMA);
      var yt = y.map(function (v) { return snap(cb, v); });
      var xt = apply(transpose(rot), yt);
      var mseAcc = 0;
      for (var j = 0; j < D; j++) mseAcc += Math.pow(x[j] - xt[j], 2);
      return { y: y, yt: yt, xt: xt, mse: mseAcc };
    }
    function transpose(M) {
      return M[0].map(function (_, j) { return M.map(function (row) { return row[j]; }); });
    }

    function draw() {
      document.getElementById("mseBVal").textContent = b + " bit" + (b > 1 ? "s" : "");
      var q = quantize();
      var w = cv.clientWidth || 600, h = 280;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      var dispX = showRot ? q.y : x, dispT = showRot ? q.yt : q.xt;
      var maxAbs = 0.25;
      var L = 26, R = 14, bw = (w - L - R) / D, base = h - 64, amp = h - 120;

      /* residual stems */
      ctx.strokeStyle = "rgba(227,73,72,0.75)"; ctx.lineWidth = 1.5;
      for (var j = 0; j < D; j++) {
        var e = dispX[j] - dispT[j];
        if (Math.abs(e) > 1e-9) {
          var px = L + j * bw + bw / 2;
          ctx.beginPath();
          ctx.moveTo(px, base - e / maxAbs * amp);
          ctx.lineTo(px, base);
          ctx.stroke();
        }
      }
      for (j = 0; j < D; j++) {
        var cx = L + j * bw + 2, cw2 = bw - 4;
        var v0 = dispX[j], v1 = dispT[j];
        ctx.fillStyle = "rgba(22,33,60,0.30)";
        bar(ctx, cx, base, cw2, v0 / maxAbs * amp);
        ctx.fillStyle = "#2a78d6";
        bar(ctx, cx + cw2 / 2 - 1.5, base, 3, v1 / maxAbs * amp);
      }
      ctx.strokeStyle = "#c3c2b7"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(L - 6, base); ctx.lineTo(w - R, base); ctx.stroke();
      Viz.txt(ctx, L, h - 44, "grey: coordinates (" + (showRot ? "rotated Πx" : "original x") + ") · blue: reconstruction · red: residual", { size: 9.5 });

      sumMSE += q.mse; trials++;
      var avg = sumMSE / trials;
      document.getElementById("mseReadout").innerHTML =
        "measured MSE this vector: <b>" + q.mse.toFixed(4) + "</b><br>" +
        "running average over " + trials + " vectors: <b>" + avg.toFixed(4) + "</b><br>" +
        "theory at b=" + b + ": <b>" + THEORY[b] + "</b> · lower bound 4<sup>−b</sup>: <b>" + Math.pow(4, -b).toFixed(4) + "</b>";
    }
    function bar(c, x, baseY, w2, hgt) {
      var y = hgt > 0 ? baseY - hgt : baseY;
      c.fillRect(x, y, w2, Math.max(1.5, Math.abs(hgt)));
    }

    function wireSeg(id, fn) {
      Array.prototype.forEach.call(document.querySelectorAll("#" + id + " button"), function (btn) {
        btn.addEventListener("click", function () {
          Array.prototype.forEach.call(document.querySelectorAll("#" + id + " button"), function (x2) { x2.classList.toggle("on", x2 === btn); });
          fn(btn);
        });
      });
    }
    wireSeg("mseB", function (btn) { b = +btn.getAttribute("data-b"); sumMSE = 0; trials = 0; draw(); });
    document.getElementById("mseReroll").addEventListener("click", function () { x = randUnit(rnd, D); sumMSE = 0; trials = 0; draw(); });
    document.getElementById("mseAuto").addEventListener("click", function () {
      var n = 0, iv = setInterval(function () {
        x = randUnit(rnd, D); draw();
        if (++n >= 50) clearInterval(iv);
      }, 40);
    });
    document.getElementById("mseShowRot").addEventListener("change", function (e2) { showRot = e2.target.checked; draw(); });
    window.addEventListener("resize", draw);
    draw();
  }

  /* ---------------- CH06 · demo-bias ---------------- */
  function bias() {
    var cv = document.getElementById("biasCanvas");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var D = 512, SIGMA = 1 / Math.sqrt(D), b = 1;
    var rnd = mulberry32(777);

    function run() {
      var cb = codebook(b, SIGMA);
      var y = randUnit(rnd, D);
      var errs = [], trueIPs = [];
      for (var t = 0; t < 400; t++) {
        var x = randUnit(rnd, D);
        var ip = 0, ipq = 0;
        for (var j = 0; j < D; j++) {
          var xj = x[j], tq = snap(cb, xj);
          ip += y[j] * xj; ipq += y[j] * tq;
        }
        errs.push(ipq - ip);
        trueIPs.push(ip);
      }
      var mean = 0, i;
      for (i = 0; i < errs.length; i++) mean += errs[i];
      mean /= errs.length;
      var sd = 0;
      for (i = 0; i < errs.length; i++) sd += Math.pow(errs[i] - mean, 2);
      sd = Math.sqrt(sd / errs.length);
      var avgTrue = trueIPs.reduce(function (a, v) { return a + v; }, 0) / trueIPs.length;

      /* histogram */
      var w = cv.clientWidth || 600, h = 300;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      var lo = Math.min(-0.02, mean * 2.5), hi = Math.max(0.02, -mean * 2.5);
      var BINS = 42, bins = new Array(BINS).fill(0);
      errs.forEach(function (e) {
        var kx = Math.floor((e - lo) / (hi - lo) * BINS);
        if (kx >= 0 && kx < BINS) bins[kx]++;
      });
      var maxB = Math.max.apply(null, bins);
      var padL = 16, base = h - 52;
      var bw = (w - padL - 16) / BINS;
      bins.forEach(function (c2, k2) {
        var bh2 = c2 / maxB * (base - 30);
        ctx.fillStyle = "#2a78d6";
        ctx.fillRect(padL + k2 * bw + 0.75, base - bh2, bw - 1.5, bh2);
      });
      function X(e) { return padL + (e - lo) / (hi - lo) * (w - padL - 16); }
      ctx.strokeStyle = "#898781"; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(X(0), 20); ctx.lineTo(X(0), base); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "#eda100"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X(mean), 20); ctx.lineTo(X(mean), base); ctx.stroke();
      Viz.txt(ctx, X(mean) + 6, 34, "empirical mean", { size: 10, fill: "#9a6700", weight: 700 });
      Viz.txt(ctx, X(0) + 5, base - 6, "zero error", { size: 10, fill: "#898781" });

      var ratio = Math.abs(avgTrue) > 1e-4 ? (mean / avgTrue) : NaN;
      document.getElementById("biasReadout").innerHTML =
        "mean signed IP error (bias): <b>" + mean.toExponential(3) + "</b><br>" +
        "std (variance): <b>" + sd.toExponential(3) + "</b><br>" +
        "bias ÷ avg true IP: <b>" + (isNaN(ratio) ? "—" : ratio.toFixed(3)) + "</b>" +
        (b === 1 ? " · theory says −0.363 (shrink to 2/π ≈ 0.637 of truth)" : " · theory: bias → 0 as b grows") +
        "<br>trials: 400 · d = " + D + " · reproduces Fig. 1b logic";
    }

    Array.prototype.forEach.call(document.querySelectorAll("#biasB button"), function (btn) {
      btn.addEventListener("click", function () {
        b = +btn.getAttribute("data-b");
        Array.prototype.forEach.call(document.querySelectorAll("#biasB button"), function (x2) { x2.classList.toggle("on", x2 === btn); });
        run();
      });
    });
    document.getElementById("biasResample").addEventListener("click", run);
    window.addEventListener("resize", run);
    run();
  }

  function boot() { mseplay(); bias(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
