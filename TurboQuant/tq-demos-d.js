/* tq-demos-d.js — demos for CH 07 (QJL, Lemma 4) and CH 08 (Algorithm 2, Theorem 2).
   Vanilla JS + canvas, seeded for reproducibility. Requires viz.js (window.Viz). */
(function () {
  "use strict";

  var SQRT_PI_HALF = Math.sqrt(Math.PI / 2); /* 1.2533 — QJL dequant scale (times 1/d) */

  /* ---------------- seeded RNG + Gaussians ---------------- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gaussMaker(rng) {
    var spare = null;
    return function () {
      if (spare !== null) { var s = spare; spare = null; return s; }
      var u = 0;
      while (u === 0) u = rng();
      var r = Math.sqrt(-2 * Math.log(u)), th = 2 * Math.PI * rng();
      spare = r * Math.sin(th);
      return r * Math.cos(th);
    };
  }

  /* ---------------- DPR-aware canvas ---------------- */
  function fit(cv) {
    var dpr = window.devicePixelRatio || 1;
    var w = cv.clientWidth || 640, h = cv.clientHeight || 280;
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    var ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, W: w, H: h };
  }

  /* ---------------- Lloyd–Max codebooks for N(0,1), cached ---------------- */
  var cbCache = {};
  function lloydCodebook(b) {
    if (cbCache[b]) return cbCache[b];
    var N = 4001, LO = -6, HI = 6, i, k, it;
    var xs = new Float64Array(N), ws = new Float64Array(N);
    for (i = 0; i < N; i++) {
      xs[i] = LO + (HI - LO) * i / (N - 1);
      ws[i] = Math.exp(-xs[i] * xs[i] / 2);
    }
    var m = 1 << b;
    var c = new Float64Array(m);
    for (k = 0; k < m; k++) c[k] = -2 + 4 * (k + 0.5) / m;
    for (it = 0; it < 500; it++) {
      var bounds = [];
      for (k = 0; k < m - 1; k++) bounds.push((c[k] + c[k + 1]) / 2);
      var sw = new Float64Array(m), swx = new Float64Array(m), cell = 0;
      for (i = 0; i < N; i++) {
        while (cell < m - 1 && xs[i] > bounds[cell]) cell++;
        sw[cell] += ws[i]; swx[cell] += ws[i] * xs[i];
      }
      var moved = 0;
      for (k = 0; k < m; k++) {
        var nc = sw[k] > 1e-12 ? swx[k] / sw[k] : c[k];
        moved = Math.max(moved, Math.abs(nc - c[k]));
        c[k] = nc;
      }
      if (moved < 1e-11) break;
    }
    cbCache[b] = c;
    return c;
  }
  function snap(v, c) {
    var best = 0, bd = Infinity, k;
    for (k = 0; k < c.length; k++) {
      var dd = Math.abs(v - c[k]);
      if (dd < bd) { bd = dd; best = k; }
    }
    return c[best];
  }

  /* ---------------- histogram helpers ---------------- */
  function makeHist(vals, lo, hi, nbins) {
    var counts = new Array(nbins);
    for (var k = 0; k < nbins; k++) counts[k] = 0;
    var wBin = (hi - lo) / nbins;
    for (var i = 0; i < vals.length; i++) {
      var j = Math.floor((vals[i] - lo) / wBin);
      if (j < 0) j = 0; if (j >= nbins) j = nbins - 1;
      counts[j]++;
    }
    return { counts: counts, lo: lo, hi: hi, wBin: wBin };
  }
  function extent(vals, lo, hi) {
    for (var i = 0; i < vals.length; i++) {
      if (vals[i] < lo) lo = vals[i];
      if (vals[i] > hi) hi = vals[i];
    }
    return [lo, hi];
  }
  function meanStd(vals) {
    var m = 0, i;
    for (i = 0; i < vals.length; i++) m += vals[i];
    m /= vals.length;
    var v = 0;
    for (i = 0; i < vals.length; i++) v += (vals[i] - m) * (vals[i] - m);
    v /= Math.max(1, vals.length - 1);
    return [m, Math.sqrt(v)];
  }
  function fmt(x, n) { return (x >= 0 ? "+" : "") + x.toFixed(n); }

  /* generic histogram frame: grid, axes, ticks. plot = {x,y,w,h} */
  function frame(ctx, W, H, yMax, lo, hi, yLab) {
    var C = Viz.C, M = { l: 46, r: 14, t: 24, b: 30 };
    var plot = { x: M.l, y: M.t, w: W - M.l - M.r, h: H - M.t - M.b };
    ctx.clearRect(0, 0, W, H);
    var yT = Viz.niceTicks(0, yMax, 4);
    yT.forEach(function (v) {
      var py = plot.y + plot.h - (v / yMax) * plot.h;
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(plot.x, py); ctx.lineTo(plot.x + plot.w, py); ctx.stroke();
      ctx.fillStyle = C.label; ctx.font = "10px " + Viz.FONT; ctx.textAlign = "right";
      ctx.fillText(String(Math.round(v * 10) / 10), plot.x - 6, py + 3.5);
    });
    var xT = Viz.niceTicks(lo, hi, 5);
    xT.forEach(function (v) {
      var px = plot.x + (v - lo) / (hi - lo) * plot.w;
      ctx.strokeStyle = C.grid;
      ctx.beginPath(); ctx.moveTo(px, plot.y); ctx.lineTo(px, plot.y + plot.h); ctx.stroke();
      ctx.fillStyle = C.label; ctx.font = "10px " + Viz.FONT; ctx.textAlign = "center";
      ctx.fillText(String(Math.round(v * 1000) / 1000), px, plot.y + plot.h + 14);
    });
    /* baseline + axis captions */
    ctx.strokeStyle = C.axis;
    ctx.beginPath(); ctx.moveTo(plot.x, plot.y + plot.h); ctx.lineTo(plot.x + plot.w, plot.y + plot.h); ctx.stroke();
    ctx.fillStyle = C.label; ctx.font = "10px " + Viz.FONT; ctx.textAlign = "left";
    ctx.fillText(yLab, plot.x, plot.y - 8);
    ctx.textAlign = "right";
    ctx.fillText("estimate of ⟨y,x⟩", plot.x + plot.w, H - 4);
    return plot;
  }
  function drawBars(ctx, plot, hist, color, alpha) {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    var bw = plot.w / hist.counts.length;
    for (var k = 0; k < hist.counts.length; k++) {
      if (!hist.counts[k]) continue;
      var hgt = hist.counts[k] / hist.yMax * plot.h;
      ctx.fillRect(plot.x + k * bw + 0.5, plot.y + plot.h - hgt, Math.max(1, bw - 1), hgt);
    }
    ctx.globalAlpha = 1;
  }
  function vline(ctx, plot, lo, hi, x, color, dash, label, labelAbove) {
    var px = plot.x + (x - lo) / (hi - lo) * plot.w;
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 1.6;
    ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(px, plot.y); ctx.lineTo(px, plot.y + plot.h); ctx.stroke();
    ctx.restore();
    if (label) {
      ctx.fillStyle = color; ctx.font = "10px " + Viz.FONT; ctx.textAlign = "left";
      ctx.fillText(label, px + 4, labelAbove ? plot.y + 10 : plot.y + plot.h - 6);
    }
  }
  function legend(ctx, xRight, y, items) {
    var C = Viz.C, x = xRight;
    ctx.font = "10.5px " + Viz.FONT;
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      ctx.textAlign = "right";
      ctx.fillStyle = C.ink2;
      ctx.fillText(it.label, x, y);
      x -= ctx.measureText(it.label).width + 6;
      if (it.dash) {
        ctx.strokeStyle = it.color; ctx.lineWidth = 1.6; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(x - 14, y - 3.5); ctx.lineTo(x, y - 3.5); ctx.stroke();
        ctx.setLineDash([]);
      } else if (it.line) {
        ctx.strokeStyle = it.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - 14, y - 3.5); ctx.lineTo(x, y - 3.5); ctx.stroke();
      } else {
        ctx.fillStyle = it.color;
        ctx.fillRect(x - 14, y - 10, 14, 10);
      }
      x -= 22;
    }
  }

  /* ============================================================
     DEMO 1 — demo-qjl : 500 independent QJL sketches of <y,x>
     ============================================================ */
  function initQJL() {
    var cv = document.getElementById("qjlCanvas");
    var signCv = document.getElementById("qjlSignCanvas");
    var dSeg = document.getElementById("qjlD");
    var dVal = document.getElementById("qjlDVal");
    var btnRun = document.getElementById("qjlResample");
    var btnSign = document.getElementById("qjlShowSign");
    var readout = document.getElementById("qjlReadout");
    if (!cv || !dSeg || !btnRun || !readout) return;

    var TRUE_T = 0.45, TRIALS = 500;
    var state = { d: 256, est: null, proj: null, showSign: false };

    function run() {
      var d = state.d;
      var rng = mulberry32(0x51a7 ^ (d * 2654435761));
      var gauss = gaussMaker(rng);
      var est = new Float64Array(TRIALS);
      var s2 = Math.sqrt(1 - TRUE_T * TRUE_T), s, i;
      for (s = 0; s < TRIALS; s++) {
        var acc = 0;
        for (i = 0; i < d; i++) {
          var a = gauss();                       /* s_i^T y  ~ N(0,1) */
          var b = TRUE_T * a + s2 * gauss();     /* s_i^T x  ~ N(0,1), cov = <y,x> */
          acc += a * (b >= 0 ? 1 : -1);
        }
        est[s] = SQRT_PI_HALF / d * acc;         /* <y, Qqjl^-1(Qqjl(x))> */
      }
      /* one concrete sign pattern sign(S·x): rows s_i^T x ~ N(0,1) */
      var proj = new Float64Array(d);
      for (i = 0; i < d; i++) proj[i] = gauss();
      state.est = est; state.proj = proj;
      draw(); drawSign();
      readout.innerHTML = readoutHtml();
    }

    function readoutHtml() {
      var d = state.d;
      var ms = meanStd(state.est);
      var th = Math.sqrt(Math.PI / (2 * d));
      return "true ⟨y,x⟩     : <b>" + fmt(TRUE_T, 4) + "</b><br>" +
        "empirical mean : <b>" + fmt(ms[0], 4) + "</b>  unbiased ✓<br>" +
        "empirical std  : " + ms[1].toFixed(4) + "<br>" +
        "theory std     : " + th.toFixed(4) + "  √(π/2d)<br>" +
        "sketches       : " + TRIALS + "   d = " + d;
    }

    function draw() {
      if (!state.est) return;
      var f = fit(cv), ctx = f.ctx, W = f.W, H = f.H;
      var C = Viz.C, d = state.d;
      var th = Math.sqrt(Math.PI / (2 * d));
      var lo = TRUE_T - 4.2 * th, hi = TRUE_T + 4.2 * th;
      var ex = extent(state.est, lo, hi);
      lo = Math.min(lo, ex[0] - th * 0.3); hi = Math.max(hi, ex[1] + th * 0.3);
      var hist = makeHist(state.est, lo, hi, 38);
      var yMax = Math.max(8, Math.max.apply(null, hist.counts) * 1.15);
      hist.yMax = yMax;
      var plot = frame(ctx, W, H, yMax, lo, hi, "sketches per bin");
      drawBars(ctx, plot, hist, C.s1, 0.85);
      /* dashed Lemma-4 envelope: truth +/- theoretical std */
      vline(ctx, plot, lo, hi, TRUE_T - th, C.label, [4, 3], "−1 std", true);
      vline(ctx, plot, lo, hi, TRUE_T + th, C.label, [4, 3], "+1 std (Lemma 4)", true);
      vline(ctx, plot, lo, hi, TRUE_T, Viz.C.amberDeep, [], null, false);
      legend(ctx, plot.x + plot.w, plot.y - 8, [
        { label: "true ⟨y,x⟩", color: Viz.C.amberDeep, line: true },
        { label: "±√(π/2d)", color: C.label, dash: true },
        { label: "QJL estimates", color: C.s1 }
      ]);
      state._plot = plot; state._hist = hist;
    }

    function drawSign() {
      if (!signCv || !state.proj) return;
      if (!state.showSign) { signCv.style.display = "none"; return; }
      signCv.style.display = "block";
      var d = state.proj.length;
      var W = signCv.clientWidth || 600;
      var cell = 5, cols = Math.max(16, Math.floor((W - 8) / cell));
      var rows = Math.ceil(d / cols);
      var H = rows * cell + 14;
      var dpr = window.devicePixelRatio || 1;
      signCv.width = Math.round(W * dpr);
      signCv.height = Math.round(H * dpr);
      signCv.style.height = H + "px";
      var ctx = signCv.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = Viz.C.surface;
      ctx.fillRect(0, 0, W, H);
      for (var i = 0; i < d; i++) {
        var r = Math.floor(i / cols), cc = i - r * cols;
        ctx.fillStyle = state.proj[i] >= 0 ? Viz.C.s1 : "#d9dce6";
        ctx.fillRect(4 + cc * cell, 4 + r * cell, cell - 1, cell - 1);
      }
      ctx.fillStyle = Viz.C.label; ctx.font = "10px " + Viz.FONT; ctx.textAlign = "left";
      ctx.fillText("one realization of sign(S·x)  —  +1 blue, −1 grey  (d = " + d + " independent bits)", 4, H - 1);
      state._signGeom = { cols: cols, cell: cell };
    }

    /* tooltips */
    cv.addEventListener("mousemove", function (ev) {
      if (!state._plot || !state._hist) return;
      var rect = cv.getBoundingClientRect();
      var x = ev.clientX - rect.left, y = ev.clientY - rect.top;
      var p = state._plot, h = state._hist;
      if (x < p.x || x > p.x + p.w || y < p.y || y > p.y + p.h) { Viz.tipHide(); return; }
      var k = Math.floor((x - p.x) / p.w * h.counts.length);
      k = Math.max(0, Math.min(h.counts.length - 1, k));
      var v0 = h.lo + k * h.wBin, v1 = v0 + h.wBin;
      Viz.tipShow(
        "<span class='tt-t'>bin " + k + "</span><br>estimate ∈ [" + v0.toFixed(3) + ", " + v1.toFixed(3) + ")<br>sketches: " + h.counts[k] +
        "<br>true value: " + TRUE_T.toFixed(3),
        ev.clientX, ev.clientY);
    });
    cv.addEventListener("mouseleave", function () { Viz.tipHide(); });
    if (signCv) {
      signCv.addEventListener("mousemove", function (ev) {
        if (!state._signGeom) return;
        var rect = signCv.getBoundingClientRect();
        var cc = Math.floor((ev.clientX - rect.left - 4) / state._signGeom.cell);
        var rr = Math.floor((ev.clientY - rect.top - 4) / state._signGeom.cell);
        var i = rr * state._signGeom.cols + cc;
        if (i < 0 || i >= state.proj.length) { Viz.tipHide(); return; }
        var v = state.proj[i];
        Viz.tipShow(
          "<span class='tt-t'>row " + i + "</span><br>sᵢᵀx = " + v.toFixed(3) + " → sign = " + (v >= 0 ? "+1" : "−1"),
          ev.clientX, ev.clientY);
      });
      signCv.addEventListener("mouseleave", function () { Viz.tipHide(); });
    }

    /* controls */
    dSeg.addEventListener("click", function (ev) {
      var b = ev.target && ev.target.getAttribute && ev.target.getAttribute("data-d");
      if (!b) return;
      state.d = parseInt(b, 10);
      Array.prototype.forEach.call(dSeg.querySelectorAll("button"), function (el) {
        el.classList.toggle("on", el === ev.target);
      });
      dVal.textContent = "d = " + state.d;
      run();
    });
    btnRun.addEventListener("click", run);
    if (btnSign) {
      btnSign.addEventListener("click", function () {
        state.showSign = !state.showSign;
        btnSign.textContent = state.showSign ? "Hide sign pattern" : "Show one sign(S·x)";
        drawSign();
      });
    }

    run();
    return function () { draw(); drawSign(); };
  }

  /* ============================================================
     DEMO 2 — demo-twostage : Algorithm 2 vs pure MSE, same budget
     ============================================================ */
  function initTwoStage() {
    var cv = document.getElementById("tsCanvas");
    var bSeg = document.getElementById("tsB");
    var bVal = document.getElementById("tsBVal");
    var dSeg = document.getElementById("tsD");
    var dVal = document.getElementById("tsDVal");
    var btnRun = document.getElementById("tsResample");
    var readout = document.getElementById("tsReadout");
    if (!cv || !bSeg || !dSeg || !btnRun || !readout) return;

    var TRUE_T = 0.55, TRIALS = 200;
    /* refined Theorem-1 MSE distortion D_mse(b-1) for b-1 = 1,2,3 */
    var DPREV = { 2: 0.36, 3: 0.117, 4: 0.03 };
    var state = { b: 2, d: 512, two: null, mse: null, gam: null };

    /* one full pipeline trial, distributionally exact:
       u = Πx uniform on sphere; w = Πy = t·u + √(1-t²)·w⊥ (conditional law);
       MSE stage on rotated coords; QJL via correlated Gaussians (a,b)=(sᵀy, sᵀr). */
    function run() {
      var b = state.b, d = state.d, t = TRUE_T;
      var rng = mulberry32(0x2b17 ^ (b * 40503 + d * 2246822519));
      var gauss = gaussMaker(rng);
      var cbPrev = lloydCodebook(b - 1), cbFull = lloydCodebook(b);
      var invSd = 1 / Math.sqrt(d);
      var s2 = Math.sqrt(Math.max(0, 1 - t * t));
      var two = new Float64Array(TRIALS), mse = new Float64Array(TRIALS), gam = new Float64Array(TRIALS);
      var u = new Float64Array(d), g = new Float64Array(d), e = new Float64Array(d);
      var u2 = new Float64Array(d), g2 = new Float64Array(d);
      var s, i;
      for (s = 0; s < TRIALS; s++) {
        /* --- two-stage arm: Algorithm 2 at total bit-width b --- */
        var n = 0;
        for (i = 0; i < d; i++) { u[i] = gauss(); g[i] = gauss(); n += u[i] * u[i]; }
        n = Math.sqrt(n);
        var dot = 0, m2 = 0;
        for (i = 0; i < d; i++) { u[i] /= n; dot += g[i] * u[i]; }
        for (i = 0; i < d; i++) { g[i] -= dot * u[i]; m2 += g[i] * g[i]; }
        m2 = Math.sqrt(m2);
        var gamma = 0;
        for (i = 0; i < d; i++) {
          var q = snap(u[i] / invSd, cbPrev) * invSd;   /* (b-1)-bit Lloyd-Max */
          e[i] = u[i] - q;
          gamma += e[i] * e[i];
        }
        gamma = Math.sqrt(gamma);
        var ipMse = 0, ipR = 0;
        for (i = 0; i < d; i++) {
          var wi = t * u[i] + s2 * (g[i] / m2);          /* Πy given Πx = u */
          ipMse += wi * (u[i] - e[i]);                   /* <y, x̃_mse> */
          ipR += wi * e[i];                              /* <y, r> */
        }
        var cc = ipR, sg = Math.sqrt(Math.max(0, gamma * gamma - cc * cc));
        var acc = 0;
        for (i = 0; i < d; i++) {
          var a = gauss();                               /* s_iᵀy ~ N(0,1) */
          var bb = cc * a + sg * gauss();                /* s_iᵀr ~ N(0,γ²), cov <y,r> */
          acc += a * (bb >= 0 ? 1 : -1);
        }
        two[s] = ipMse + SQRT_PI_HALF / d * gamma * acc; /* <y,x̃_mse> + QJL term */
        gam[s] = gamma;
        /* --- pure MSE arm: Algorithm 1 at the same total bit-width b --- */
        var n2 = 0;
        for (i = 0; i < d; i++) { u2[i] = gauss(); g2[i] = gauss(); n2 += u2[i] * u2[i]; }
        n2 = Math.sqrt(n2);
        var dot2 = 0, mm2 = 0;
        for (i = 0; i < d; i++) { u2[i] /= n2; dot2 += g2[i] * u2[i]; }
        for (i = 0; i < d; i++) { g2[i] -= dot2 * u2[i]; mm2 += g2[i] * g2[i]; }
        mm2 = Math.sqrt(mm2);
        var est = 0;
        for (i = 0; i < d; i++) {
          var wi2 = t * u2[i] + s2 * (g2[i] / mm2);
          est += wi2 * (snap(u2[i] / invSd, cbFull) * invSd);
        }
        mse[s] = est;
      }
      state.two = two; state.mse = mse; state.gam = gam;
      draw();
      readout.innerHTML = readoutHtml();
    }

    function readoutHtml() {
      var b = state.b, d = state.d;
      var mt = meanStd(state.two), mm = meanStd(state.mse);
      var gMean = 0, i;
      for (i = 0; i < state.gam.length; i++) gMean += state.gam[i];
      gMean /= state.gam.length;
      var dPrev = DPREV[b];
      var rmsExact = Math.sqrt(Math.PI / 2 * dPrev / d);
      var rmsBound = Math.sqrt(2.72 * Math.pow(4, -b) / d);
      return "two-stage mean err : <b>" + fmt(mt[0] - TRUE_T, 4) + "</b>  unbiased ✓<br>" +
        "two-stage std      : " + mt[1].toFixed(4) + "<br>" +
        "theory RMS (exact) : " + rmsExact.toFixed(4) + "  √(π/2·Dₘₛₑ(b−1)/d)<br>" +
        "Thm 2 bound RMS    : " + rmsBound.toFixed(4) + "  √(2.72·4⁻ᵇ/d)<br>" +
        "pure-MSE mean err  : <span class='warn-v'>" + fmt(mm[0] - TRUE_T, 4) + "</span>  biased ✗<br>" +
        "pure-MSE std       : " + mm[1].toFixed(4) + "<br>" +
        "avg residual ‖r‖   : " + gMean.toFixed(4) + "  (theory " + Math.sqrt(dPrev).toFixed(4) + ")";
    }

    function draw() {
      if (!state.two) return;
      var f = fit(cv), ctx = f.ctx, W = f.W, H = f.H;
      var C = Viz.C;
      var lo = TRUE_T - 0.05, hi = TRUE_T + 0.05, i;
      var ex2 = extent(state.two, lo, hi), exm = extent(state.mse, lo, hi);
      lo = Math.min(ex2[0], exm[0]); hi = Math.max(ex2[1], exm[1]);
      var pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
      var NB = 42;
      var hTwo = makeHist(state.two, lo, hi, NB), hMse = makeHist(state.mse, lo, hi, NB);
      var yMax = 0, k;
      for (k = 0; k < NB; k++) yMax = Math.max(yMax, hTwo.counts[k], hMse.counts[k]);
      yMax = Math.max(8, yMax * 1.15);
      hTwo.yMax = yMax; hMse.yMax = yMax;
      var plot = frame(ctx, W, H, yMax, lo, hi, "trials per bin");
      drawBars(ctx, plot, hMse, C.label, 0.45);
      drawBars(ctx, plot, hTwo, C.s1, 0.62);
      vline(ctx, plot, lo, hi, TRUE_T, Viz.C.amberDeep, [], "true ⟨y,x⟩", true);
      legend(ctx, plot.x + plot.w, plot.y - 8, [
        { label: "true ⟨y,x⟩", color: Viz.C.amberDeep, line: true },
        { label: "TurboQuant-MSE @ b", color: C.label },
        { label: "TurboQuant-Prod (Alg. 2)", color: C.s1 }
      ]);
      state._plot = plot; state._hTwo = hTwo; state._hMse = hMse;
    }

    cv.addEventListener("mousemove", function (ev) {
      if (!state._plot) return;
      var rect = cv.getBoundingClientRect();
      var x = ev.clientX - rect.left, y = ev.clientY - rect.top;
      var p = state._plot, NB = state._hTwo.counts.length;
      if (x < p.x || x > p.x + p.w || y < p.y || y > p.y + p.h) { Viz.tipHide(); return; }
      var k = Math.max(0, Math.min(NB - 1, Math.floor((x - p.x) / p.w * NB)));
      var v0 = state._hTwo.lo + k * state._hTwo.wBin;
      Viz.tipShow(
        "<span class='tt-t'>estimate ∈ [" + v0.toFixed(3) + ", " + (v0 + state._hTwo.wBin).toFixed(3) + ")</span><br>" +
        "Prod (unbiased): " + state._hTwo.counts[k] + " trials<br>" +
        "MSE @ same b: " + state._hMse.counts[k] + " trials<br>" +
        "truth: " + TRUE_T.toFixed(3),
        ev.clientX, ev.clientY);
    });
    cv.addEventListener("mouseleave", function () { Viz.tipHide(); });

    function wireSeg(seg, valEl, key, label) {
      seg.addEventListener("click", function (ev) {
        var v = ev.target && ev.target.getAttribute && (ev.target.getAttribute("data-b") || ev.target.getAttribute("data-d"));
        if (!v) return;
        state[key] = parseInt(v, 10);
        Array.prototype.forEach.call(seg.querySelectorAll("button"), function (el) {
          el.classList.toggle("on", el === ev.target);
        });
        valEl.textContent = label + " " + state[key];
        run();
      });
    }
    wireSeg(bSeg, bVal, "b", "b");
    wireSeg(dSeg, dVal, "d", "d");
    btnRun.addEventListener("click", run);

    run();
    return function () { draw(); };
  }

  /* ---------------- boot ---------------- */
  function init() {
    if (!window.Viz) return;
    var refreshers = [];
    if (initQJL) refreshers.push(initQJL());
    if (initTwoStage) refreshers.push(initTwoStage());
    var tmr = null;
    window.addEventListener("resize", function () {
      if (tmr) clearTimeout(tmr);
      tmr = setTimeout(function () {
        refreshers.forEach(function (fn) { fn(); });
      }, 150);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
