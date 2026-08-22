/* demos-a.js — interactive demos for chapters 03–05 of "Kimi K3, explained".
   demo-memory · the memory wall: KV cache vs fixed state (CH 03)
   demo-kda    · play with the delta rule                (CH 03)
   demo-decay  · why bounding the decay matters          (CH 03)
   Vanilla JS + canvas only. Uses the shared Viz chrome (viz.js) when present;
   a minimal offline shim keeps tooltips and colors working from file:// otherwise. */
(function () {
  "use strict";

  /* ---------- fallback shim if viz.js is unavailable ---------- */
  if (!window.Viz) {
    var tipEl = null;
    window.Viz = {
      C: { s1: "#2a78d6", s2: "#1baf7a", s3: "#eda100", s4: "#4a3aa7", s5: "#e34948",
           grid: "#e1e0d9", axis: "#c3c2b7", label: "#898781", ink: "#16213c",
           ink2: "#45526e", amberDeep: "#9a6700", blueDeep: "#1c5cab",
           surface: "#fcfcfb", good: "#006300", bad: "#d03b3b" },
      FONT: "'JetBrains Mono', Consolas, monospace",
      tipShow: function (html, x, y) {
        if (!tipEl) {
          tipEl = document.getElementById("chartTip");
          if (!tipEl) { tipEl = document.createElement("div"); document.body.appendChild(tipEl); }
          tipEl.className = "chart-tip"; tipEl.id = "chartTip"; tipEl.setAttribute("role", "status");
        }
        tipEl.innerHTML = html;
        tipEl.classList.add("show");
        var r = tipEl.getBoundingClientRect();
        var px = Math.max(8, Math.min(x, window.innerWidth - r.width - 12));
        var py = y - r.height - 14;
        if (py < 8) py = y + 18;
        tipEl.style.left = px + "px"; tipEl.style.top = py + "px";
      },
      tipHide: function () { if (tipEl) tipEl.classList.remove("show"); }
    };
  }

  var VC = window.Viz.C, FONT = window.Viz.FONT;
  var TipShow = window.Viz.tipShow, TipHide = window.Viz.tipHide;
  var FmtBytes = window.Viz.fmtBytes || function (b) { return Math.round(b / 1e9) + " GB"; };
  var redraws = [];

  function $(id) { return document.getElementById(id); }

  /* DPR-aware canvas sizing; returns 2d context + CSS pixel dims */
  function prep(cv, cssH) {
    var dpr = window.devicePixelRatio || 1;
    var w = cv.clientWidth || 600;
    var h = cssH || Math.round(w * 0.62);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.height = h + "px";
    var ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function fmtInt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function pad(s, len) { s = String(s); while (s.length < len) s += " "; return s; }

  var SUPS = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
               "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
  function supStr(s) {
    var o = "", i;
    for (i = 0; i < s.length; i++) o += SUPS[s.charAt(i)] || s.charAt(i);
    return o;
  }
  function sci(x) {
    if (!isFinite(x)) return "∞";
    if (x === 0) return "0";
    var e = Math.floor(Math.log(Math.abs(x)) / Math.LN10);
    var m = x / Math.pow(10, e);
    return m.toFixed(1) + "×10" + supStr(String(e));
  }


  /* ================= demo-memory — the memory wall ================= */
  function initMemory() {
    var cv = $("memCanvas"); if (!cv) return;
    var sl = $("memCtx"), sv = $("memCtxVal"), ro = $("memReadout"), resetBtn = $("memReset");
    if (!sl || !sv || !ro || !resetBtn) return;
    var DEF = 423;                                 /* slider position for n = 100,000 */
    var PER_LAYER_FULL = 2 * 96 * 128 * 2;         /* 49,152 B per token per layer */
    var PER_TOKEN_MLA  = 1536 * 2;                 /* 3,072 B per token per layer  */
    var L_FULL = 70, L_MLA_ALL = 70, L_KDA = 70, L_MLA_HY = 23;
    var KDA_STATE_BYTES = 96 * 128 * 128 * 2;      /* fixed per-layer state, independent of n */
    var FIXED_TOTAL = KDA_STATE_BYTES * L_KDA;
    var CROSS_N = FIXED_TOTAL / ((L_MLA_ALL - L_MLA_HY) * PER_TOKEN_MLA);  /* about 1,525 tokens */
    var NMIN = 1e3, NMAX = 1e6;
    var H = 330, M = { l: 64, r: 136, t: 16, b: 44 };
    var geom = null;

    var samples = [];
    (function () {
      for (var i = 0; i <= 120; i++) {
        var n = Math.pow(10, 3 + 3 * i / 120);
        samples.push({ n: n,
          full: PER_LAYER_FULL * L_FULL * n,
          mla:  PER_TOKEN_MLA * L_MLA_ALL * n,
          hy:   FIXED_TOTAL + PER_TOKEN_MLA * L_MLA_HY * n });
      }
    })();

    /* log-scale slider -> context length, snapped to the 1-2-5 series */
    function nFromSlider(v) {
      var raw = Math.pow(10, 3 + v / 200);
      var k = Math.floor(Math.log(raw) / Math.LN10);
      var m = raw / Math.pow(10, k);
      var s = m < 1.5 ? 1 : (m < 3.5 ? 2 : (m < 7.5 ? 5 : 10));
      return s * Math.pow(10, k);
    }

    function draw() {
      var g = prep(cv, H), ctx = g.ctx, W = g.w;
      geom = g;
      var pw = W - M.l - M.r, ph = H - M.t - M.b, i;
      var lo = Math.log(1e9), hi = Math.log(1e13);
      function X(n) { return M.l + Math.log(n / NMIN) / Math.log(NMAX / NMIN) * pw; }
      function Y(b) {
        var bb = Math.min(1e13, Math.max(1e9, b));
        return M.t + (hi - Math.log(bb)) / (hi - lo) * ph;
      }
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1; ctx.font = "10px " + FONT;
      [[1e9, "1 GB"], [1e10, "10 GB"], [1e11, "100 GB"], [1e12, "1 TB"], [1e13, "10 TB"]].forEach(function (tk) {
        var yy = Y(tk[0]);
        ctx.strokeStyle = VC.grid;
        ctx.beginPath(); ctx.moveTo(M.l, yy); ctx.lineTo(M.l + pw, yy); ctx.stroke();
        ctx.fillStyle = VC.label; ctx.textAlign = "right";
        ctx.fillText(tk[1], M.l - 8, yy + 3.5);
      });
      ctx.strokeStyle = VC.axis;
      ctx.beginPath(); ctx.moveTo(M.l, M.t); ctx.lineTo(M.l, M.t + ph); ctx.lineTo(M.l + pw, M.t + ph); ctx.stroke();
      ctx.fillStyle = VC.label; ctx.textAlign = "center";
      [[1e3, "1K"], [1e4, "10K"], [1e5, "100K"], [1e6, "1M"]].forEach(function (tk) {
        ctx.fillText(tk[1], X(tk[0]), H - M.b + 17);
      });
      ctx.fillText("context length (tokens · log scale)", M.l + pw / 2, H - 6);

      function line(key, color) {
        ctx.beginPath();
        samples.forEach(function (s, idx) {
          if (idx === 0) ctx.moveTo(X(s.n), Y(s[key])); else ctx.lineTo(X(s.n), Y(s[key]));
        });
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      }
      line("full", VC.s1); line("mla", VC.s2); line("hy", VC.s3);

      /* direct labels at the right edge, collision-resolved */
      var last = samples[samples.length - 1];
      var labs = [
        { y: Y(last.full), t: "full attention", c: VC.s1 },
        { y: Y(last.mla), t: "MLA everywhere", c: VC.s2 },
        { y: Y(last.hy), t: "K3 hybrid", c: VC.s3 }
      ].sort(function (a, b) { return a.y - b.y; });
      for (i = 1; i < labs.length; i++) if (labs[i].y < labs[i - 1].y + 15) labs[i].y = labs[i - 1].y + 15;
      ctx.font = "11px " + FONT; ctx.textAlign = "start";
      labs.forEach(function (L) { ctx.fillStyle = L.c; ctx.fillText(L.t, M.l + pw + 8, L.y + 3.5); });

      /* crossover marker: fixed KDA state beats MLA growing cache */
      var cx = X(CROSS_N), cy = Y(FIXED_TOTAL + PER_TOKEN_MLA * L_MLA_HY * CROSS_N);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = VC.amberDeep; ctx.fillRect(-4, -4, 8, 8); ctx.restore();
      ctx.fillStyle = VC.amberDeep; ctx.textAlign = "center"; ctx.font = "10px " + FONT;
      ctx.fillText("crossover ~" + fmtInt(CROSS_N), cx, cy - 10);

      /* current-context cursor */
      var nCur = nFromSlider(+sl.value);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(22,33,60,.35)";
      ctx.beginPath(); ctx.moveTo(X(nCur), M.t); ctx.lineTo(X(nCur), M.t + ph); ctx.stroke();
      ctx.setLineDash([]);
      ["full", "mla", "hy"].forEach(function (key) {
        var col = key === "full" ? VC.s1 : (key === "mla" ? VC.s2 : VC.s3);
        var s = samples.reduce(function (a, b) {
          return Math.abs(Math.log(b.n / nCur)) < Math.abs(Math.log(a.n / nCur)) ? b : a;
        });
        ctx.beginPath(); ctx.arc(X(s.n), Y(s[key]), 4, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff"; ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
      });
    }

    cv.addEventListener("mousemove", function (ev) {
      if (!geom) return;
      var r = cv.getBoundingClientRect();
      var mx = ev.clientX - r.left;
      var pw = geom.w - M.l - M.r;
      if (mx < M.l - 4 || mx > M.l + pw + 4) { TipHide(); return; }
      var idx = Math.max(0, Math.min(samples.length - 1,
        Math.round((mx - M.l) / pw * (samples.length - 1))));
      var s = samples[idx];
      TipShow("<span class=\"tt-t\">n = " + fmtInt(s.n) + " tokens</span><br>" +
        "full attention · " + FmtBytes(s.full) + "<br>" +
        "MLA everywhere · " + FmtBytes(s.mla) + "<br>" +
        "K3 hybrid · " + FmtBytes(s.hy), ev.clientX, ev.clientY);
    });
    cv.addEventListener("mouseleave", TipHide);

    function update() {
      var n = nFromSlider(+sl.value);
      sv.textContent = fmtInt(n) + " tokens";
      var f = PER_LAYER_FULL * L_FULL * n;
      var m = PER_TOKEN_MLA * L_MLA_ALL * n;
      var h = FIXED_TOTAL + PER_TOKEN_MLA * L_MLA_HY * n;
      ro.textContent =
        pad("at n =", 12) + fmtInt(n) + "\n" +
        pad("full attn", 12) + pad(FmtBytes(f), 10) + "cache grows\n" +
        pad("MLA all", 12) + pad(FmtBytes(m), 10) + "flat slope\n" +
        pad("K3 hybrid", 12) + pad(FmtBytes(h), 10) + "fixed+slope\n" +
        "crossover ~" + fmtInt(CROSS_N) + " tokens:\n" +
        "beyond it, fixed state wins";
      draw();
    }
    sl.addEventListener("input", update);
    resetBtn.addEventListener("click", function () { sl.value = DEF; update(); });
    redraws.push(update);
    update();
  }


  /* ================= demo-kda — play with the delta rule ================= */
  function initKda() {
    var cv = $("kdaCanvas"); if (!cv) return;
    var N = 24, PAD = 12, BARS = 46, GAP = 14;
    var S = new Float32Array(N * N);
    var gate = new Float32Array(N);
    var o = new Float32Array(N);
    var stepCt = 0, lastRow = -1, qRow = -1, maxCell = 0.6;
    var alphaSl = $("kdaAlpha"), alphaVal = $("kdaAlphaVal");
    var betaSl = $("kdaBeta"), betaVal = $("kdaBetaVal");
    var ro = $("kdaReadout"), stepBtn = $("kdaStep"), autoBtn = $("kdaAuto"), resetBtn = $("kdaReset");
    var timer = null, cell = 16;
    if (!alphaSl || !betaSl || !ro || !stepBtn || !autoBtn || !resetBtn) return;

    function randVec() {
      var v = new Array(N), s = 0, i;
      for (i = 0; i < N; i++) { v[i] = Math.random() * 2 - 1; s += v[i] * v[i]; }
      s = Math.sqrt(s) || 1;
      for (i = 0; i < N; i++) v[i] /= s;
      return v;
    }

    /* one delta-rule step: fade (forget), subtract projection (retention), write, read */
    function doStep() {
      var a = parseFloat(alphaSl.value), b = parseFloat(betaSl.value);
      var i, j, s;
      var k = randVec(), v = randVec();
      for (i = 0; i < N; i++) {                       /* forget gate: per-row fade in [b, 1] */
        var f = 1 - gate[i] * (1 - b);
        if (f !== 1) for (j = 0; j < N; j++) S[i * N + j] *= f;
      }
      var c = new Float32Array(N);                    /* k^T S : old state on the new key */
      for (j = 0; j < N; j++) {
        s = 0;
        for (i = 0; i < N; i++) s += k[i] * S[i * N + j];
        c[j] = s;
      }
      for (i = 0; i < N; i++) {                       /* retention: S -= a * k (k^T S) */
        var ki = a * k[i];
        if (ki !== 0) for (j = 0; j < N; j++) S[i * N + j] -= ki * c[j];
      }
      var best = 0;                                   /* dominant key channel -> amber row */
      lastRow = 0;
      for (i = 0; i < N; i++) if (Math.abs(k[i]) > best) { best = Math.abs(k[i]); lastRow = i; }
      for (i = 0; i < N; i++) {                       /* write: S += a * k v^T */
        var kw = a * k[i];
        if (kw !== 0) for (j = 0; j < N; j++) S[i * N + j] += kw * v[j];
      }
      var q = randVec();                              /* read: o = S^T q over rows */
      best = 0; qRow = 0;
      for (i = 0; i < N; i++) if (Math.abs(q[i]) > best) { best = Math.abs(q[i]); qRow = i; }
      for (j = 0; j < N; j++) {
        s = 0;
        for (i = 0; i < N; i++) s += q[i] * S[i * N + j];
        o[j] = s;
      }
      var nrm = 0, mx = 0;                            /* stats + running color scale */
      for (i = 0; i < N * N; i++) {
        nrm += S[i] * S[i];
        var av = Math.abs(S[i]);
        if (av > mx) mx = av;
      }
      maxCell = Math.max(mx, maxCell * 0.96, 0.4);
      stepCt++;
      draw(); report(Math.sqrt(nrm));
    }

    function draw() {
      var wGuess = cv.clientWidth || 520;
      cell = Math.floor((wGuess - 2 * PAD) / N);
      var matW = cell * N;
      var g = prep(cv, PAD + matW + GAP + BARS + 6), ctx = g.ctx, W = g.w;
      var i, j, val, t;
      ctx.fillStyle = VC.surface; ctx.fillRect(0, 0, W, g.h);
      for (i = 0; i < N; i++) for (j = 0; j < N; j++) {          /* diverging heatmap */
        val = S[i * N + j];
        t = Math.min(1, Math.abs(val) / maxCell);
        ctx.fillStyle = val >= 0
          ? "rgba(42,120,214," + (0.05 + 0.95 * t).toFixed(3) + ")"
          : "rgba(237,161,0," + (0.08 + 0.92 * t).toFixed(3) + ")";
        ctx.fillRect(PAD + j * cell, PAD + i * cell, cell, cell);
      }
      ctx.strokeStyle = "rgba(22,33,60,.06)"; ctx.lineWidth = 1; /* hairline grid */
      for (i = 0; i <= N; i++) {
        ctx.beginPath(); ctx.moveTo(PAD + .5, PAD + i * cell + .5); ctx.lineTo(PAD + matW + .5, PAD + i * cell + .5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(PAD + i * cell + .5, PAD + .5); ctx.lineTo(PAD + i * cell + .5, PAD + matW + .5); ctx.stroke();
      }
      if (lastRow >= 0) {                                        /* amber write/decay row */
        ctx.fillStyle = "rgba(237,161,0,.12)";
        ctx.fillRect(PAD, PAD + lastRow * cell, matW, cell);
        ctx.strokeStyle = VC.amberDeep; ctx.lineWidth = 2;
        ctx.strokeRect(PAD - 1.5, PAD + lastRow * cell - 1.5, matW + 3, cell + 3);
      }
      if (qRow >= 0 && qRow !== lastRow) {                       /* blue read row */
        ctx.strokeStyle = VC.blueDeep; ctx.lineWidth = 2;
        ctx.strokeRect(PAD + 1.5, PAD + qRow * cell + 1.5, matW - 3, cell - 3);
      }
      var base = PAD + matW + GAP + BARS / 2;                    /* blue readout bars */
      var mxo = 1e-6;
      for (j = 0; j < N; j++) if (Math.abs(o[j]) > mxo) mxo = Math.abs(o[j]);
      ctx.strokeStyle = VC.axis;
      ctx.beginPath(); ctx.moveTo(PAD, base + .5); ctx.lineTo(PAD + matW, base + .5); ctx.stroke();
      var bw = Math.max(1, cell - 2);
      for (j = 0; j < N; j++) {
        var hh = o[j] / mxo * (BARS / 2 - 6);
        ctx.fillStyle = VC.s1;
        if (hh >= 0) ctx.fillRect(PAD + j * cell + 1, base - hh, bw, Math.max(hh, 1));
        else ctx.fillRect(PAD + j * cell + 1, base, bw, Math.max(-hh, 1));
      }
      ctx.fillStyle = VC.label; ctx.font = "10px " + FONT;
      ctx.textAlign = "end";
      ctx.fillText("readout o = S·q", PAD + matW, PAD + matW + 10);
    }

    function report(norm) {
      if (stepCt === 0) { ro.textContent = "step 0 · press Step or Auto"; return; }
      ro.innerHTML =
        "step <b>" + stepCt + "</b> · ‖S‖ = <b>" + norm.toFixed(2) + "</b><br>" +
        "wrote key row <span style=\"color:#9a6700\">" + lastRow +
        "</span> · read row <span style=\"color:#1c5cab\">" + qRow + "</span><br>" +
        "amber = write + decay · blue = read";
    }

    function resetState() {
      S.fill(0); o.fill(0);
      stepCt = 0; lastRow = -1; qRow = -1; maxCell = 0.6;
      var i;
      for (i = 0; i < N; i++) gate[i] = Math.random();
      draw(); report(0);
    }

    stepBtn.addEventListener("click", doStep);
    resetBtn.addEventListener("click", resetState);
    autoBtn.addEventListener("click", function () {
      if (timer) { clearInterval(timer); timer = null; autoBtn.classList.remove("on"); }
      else {
        timer = setInterval(doStep, 420);
        autoBtn.classList.add("on");
        if (stepCt === 0) doStep();
      }
    });
    function syncSliders() {
      alphaVal.textContent = (+alphaSl.value).toFixed(2);
      betaVal.textContent = (+betaSl.value).toFixed(2);
    }
    alphaSl.addEventListener("input", syncSliders);
    betaSl.addEventListener("input", syncSliders);

    cv.addEventListener("mousemove", function (ev) {
      var r = cv.getBoundingClientRect();
      var mx = ev.clientX - r.left, my = ev.clientY - r.top;
      var ci = Math.floor((my - PAD) / cell), cj = Math.floor((mx - PAD) / cell);
      if (ci < 0 || ci >= N || cj < 0 || cj >= N) { TipHide(); return; }
      var val = S[ci * N + cj];
      TipShow("S[" + ci + "," + cj + "] = " + (val >= 0 ? "+" : "") + val.toFixed(3), ev.clientX, ev.clientY);
    });
    cv.addEventListener("mouseleave", TipHide);

    syncSliders();
    resetState();
    redraws.push(draw);
  }


  /* ================= demo-decay — bounded vs unbounded log-decay ================= */
  function initDecay() {
    var cv = $("decayCanvas"); if (!cv) return;
    var sl = $("decGmin"), sv = $("decGminVal"), ro = $("decReadout");
    if (!sl || !sv || !ro) return;
    var EA = 3;                          /* e^A per-head scale, illustrative */
    var BF16MAX = 3.4e38;
    var THR = -Math.log(BF16MAX) / 16;   /* -88.7 / 16 = -5.55 per-token safe limit */
    var ZMIN = -6, ZMAX = 6, GLO = -21, GHI = 1;
    var H = 320, M = { l: 56, r: 18, t: 18, b: 40 };
    var geom = null;

    function sp(z) { return z > 30 ? z : Math.log(1 + Math.exp(z)); }
    function gU(z) { return -EA * sp(z); }                       /* Kimi Linear, unbounded */
    function gB(z, gmin) { return gmin / (1 + Math.exp(-EA * z)); } /* K3, bounded */

    function draw(gmin) {
      var g = prep(cv, H), ctx = g.ctx, W = g.w;
      geom = g;
      var pw = W - M.l - M.r, ph = H - M.t - M.b, i, z, y;
      function X(zz) { return M.l + (zz - ZMIN) / (ZMAX - ZMIN) * pw; }
      function Y(v) { return M.t + (GHI - v) / (GHI - GLO) * ph; }
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1; ctx.font = "10px " + FONT;
      for (y = 0; y >= -20; y -= 5) {
        var py = Y(y);
        ctx.strokeStyle = VC.grid;
        ctx.beginPath(); ctx.moveTo(M.l, py); ctx.lineTo(M.l + pw, py); ctx.stroke();
        ctx.fillStyle = VC.label; ctx.textAlign = "right";
        ctx.fillText(String(y), M.l - 7, py + 3.5);
      }
      for (z = -6; z <= 6; z += 2) {
        ctx.fillStyle = VC.label; ctx.textAlign = "center";
        ctx.fillText(String(z), X(z), H - M.b + 15);
      }
      var ty = Y(THR);                                           /* danger band + threshold */
      ctx.fillStyle = "rgba(227,73,72,.07)";
      ctx.fillRect(M.l, ty, pw, M.t + ph - ty);
      ctx.strokeStyle = VC.bad; ctx.globalAlpha = .4;
      ctx.beginPath(); ctx.moveTo(M.l, ty + .5); ctx.lineTo(M.l + pw, ty + .5); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = VC.bad; ctx.textAlign = "start";
      ctx.fillText("overflow zone", M.l + 8, ty + 14);
      ctx.fillStyle = VC.ink; ctx.textAlign = "start";
      ctx.fillText("BF16-safe limit: −88.7 / 16 = −5.55 per token", M.l + 8, ty - 7);
      ctx.strokeStyle = VC.axis;
      ctx.beginPath(); ctx.moveTo(M.l, M.t); ctx.lineTo(M.l, M.t + ph); ctx.lineTo(M.l + pw, M.t + ph); ctx.stroke();

      ctx.save();                                                /* the two mappings */
      ctx.beginPath(); ctx.rect(M.l, M.t, pw, ph); ctx.clip();
      function curve(fn, color) {
        ctx.beginPath();
        for (i = 0; i <= 140; i++) {
          z = ZMIN + (ZMAX - ZMIN) * i / 140;
          y = Y(fn(z));
          if (i === 0) ctx.moveTo(X(z), y); else ctx.lineTo(X(z), y);
        }
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      }
      curve(function (zz) { return gU(zz); }, VC.s5);
      curve(function (zz) { return gB(zz, gmin); }, VC.s1);
      ctx.restore();

      var zc = null;                                             /* where unbounded crosses */
      for (i = 0; i < 140; i++) {
        var z1 = ZMIN + (ZMAX - ZMIN) * i / 140;
        var z2 = ZMIN + (ZMAX - ZMIN) * (i + 1) / 140;
        var d1 = gU(z1) - THR, d2 = gU(z2) - THR;
        if (d1 > 0 && d2 <= 0) {
          zc = z1 + (z2 - z1) * d1 / (d1 - d2);
          break;
        }
      }
      if (zc !== null) {
        ctx.beginPath(); ctx.arc(X(zc), Y(THR), 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff"; ctx.fill();
        ctx.strokeStyle = VC.s5; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = VC.s5; ctx.textAlign = "start";
        ctx.fillText("unbounded crosses → overflow", X(zc) + 9, Y(THR) - 9);
      }
      var gy = Y(gmin);                                          /* dotted g_min floor */
      if (gy > M.t && gy < M.t + ph) {
        ctx.setLineDash([2, 3]); ctx.strokeStyle = "rgba(42,120,214,.6)";
        ctx.beginPath(); ctx.moveTo(M.l, gy + .5); ctx.lineTo(M.l + pw, gy + .5); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = VC.blueDeep; ctx.textAlign = "end";
        ctx.fillText("g_min = " + gmin.toFixed(1), M.l + pw - 4, gy - 6);
      }
      ctx.fillStyle = VC.label; ctx.textAlign = "center";        /* axis titles */
      ctx.fillText("pre-activation z", M.l + pw / 2, H - 5);
      ctx.save(); ctx.translate(13, M.t + ph / 2); ctx.rotate(-Math.PI / 2);
      ctx.fillText("per-token log-decay g(z)", 0, 0); ctx.restore();
    }

    function update() {
      var gmin = parseFloat(sl.value);
      sv.textContent = gmin.toFixed(1);
      var cum = 16 * gmin;
      var betaCum = Math.exp(cum), inv = Math.exp(-cum);
      var safe = inv <= BF16MAX;
      ro.innerHTML =
        "<b>K3 bounded</b> · beta in (" + sci(Math.exp(gmin)) + ", 1)<br>" +
        "worst tile: 16 × (" + gmin.toFixed(1) + ") = " + cum.toFixed(0) +
        " → beta_cum = " + sci(betaCum) + "<br>" +
        "1/beta_cum = e" + supStr("-" + String(Math.round(-cum))) + " = " + sci(inv) +
        " vs BF16 max 3.4×10³⁸<br>" +
        (safe
          ? "&nbsp;&nbsp;→ <b>SAFE</b> · every tile dense tensor-core"
          : "&nbsp;&nbsp;→ <span class=\"warn-v\">OVERFLOW RISK</span> · exceeds BF16") + "<br>" +
        "<b>Kimi Linear</b> · g = −e^A·Softplus(z) → −∞<br>" +
        "&nbsp;&nbsp;→ <span class=\"warn-v\">OVERFLOW RISK</span> · slow diagonal path";
      draw(gmin);
    }

    cv.addEventListener("mousemove", function (ev) {
      if (!geom) return;
      var r = cv.getBoundingClientRect();
      var mx = ev.clientX - r.left;
      var pw = geom.w - M.l - M.r;
      if (mx < M.l || mx > M.l + pw) { TipHide(); return; }
      var z = ZMIN + (mx - M.l) / pw * (ZMAX - ZMIN);
      var gmin = parseFloat(sl.value);
      TipShow(
        "z = " + z.toFixed(2) + "<br>" +
        "<span style=\"color:#ffc65c\">unbounded</span> g = " + gU(z).toFixed(2) + "<br>" +
        "<span style=\"color:#7db4ff\">bounded</span> g = " + gB(z, gmin).toFixed(2),
        ev.clientX, ev.clientY);
    });
    cv.addEventListener("mouseleave", TipHide);
    sl.addEventListener("input", update);
    redraws.push(update);
    update();
  }


  /* ================= boot ================= */
  function init() {
    initMemory();
    initKda();
    initDecay();
    var t = null;
    window.addEventListener("resize", function () {
      clearTimeout(t);
      t = setTimeout(function () {
        redraws.forEach(function (fn) { try { fn(); } catch (e) { /* keep others alive */ } });
      }, 120);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

/* ==================================================================
   Supplement (assembled post-review):
   1) heroState()  - drives the live delta-rule matrix in the hero
   2) demo-hybrid  - tune the KDA:MLA ratio, watch memory + compute
   ================================================================== */
(function () {
  "use strict";

  /* ---------- 1) hero canvas ---------- */
  function heroState() {
    var cv = document.getElementById("stateCanvas");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var COLS = 64, ROWS = 22;
    var S = [], qpos = 0, t = 0;
    for (var r = 0; r < ROWS; r++) { S.push(new Float32Array(COLS)); }
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    function fit() {
      var w = cv.clientWidth, h = cv.clientHeight || 300;
      cv.width = w * dpr; cv.height = h * dpr;
    }
    fit();
    window.addEventListener("resize", fit);

    function step() {
      t++;
      /* decay everything a little */
      for (var r = 0; r < ROWS; r++)
        for (var c = 0; c < COLS; c++) S[r][c] *= 0.965;
      /* rank-1 write along a drifting key direction */
      var kr = (t * 7) % ROWS;
      var strength = 0.55 + 0.45 * Math.sin(t * 0.31);
      for (var c2 = 0; c2 < COLS; c2++) {
        var env = Math.exp(-Math.pow((c2 - (t * 1.7) % COLS) / 6, 2));
        S[kr][c2] += strength * env;
        if (S[kr][c2] > 1.4) S[kr][c2] = 1.4;
      }
      /* erase the component an old write left along the same key */
      var old = (kr + ROWS - 5) % ROWS;
      for (var c3 = 0; c3 < COLS; c3++) S[old][c3] *= 0.72;
      /* advance the query read head */
      if (t % 3 === 0) qpos = (qpos + 1) % COLS;
    }

    function draw() {
      var W = cv.width, H = cv.height;
      var cw = W / COLS, ch = H / ROWS;
      ctx.fillStyle = "#0b1226";
      ctx.fillRect(0, 0, W, H);
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var v = S[r][c];
          if (v > 0.02) {
            var a = Math.min(1, v);
            /* amber writes cooling toward dim indigo as they decay */
            var rr = Math.round(237 - (237 - 70) * (1 - a));
            var gg = Math.round(161 - (161 - 80) * (1 - a));
            var bb = Math.round(90 * (1 - a));
            ctx.fillStyle = "rgba(" + rr + "," + gg + "," + bb + "," + (0.12 + 0.8 * a).toFixed(3) + ")";
            ctx.fillRect(c * cw + 0.5, r * ch + 0.5, cw - 1, ch - 1);
          }
        }
      }
      /* blue query read column */
      ctx.fillStyle = "rgba(125,180,255,0.85)";
      ctx.fillRect(qpos * cw, 0, Math.max(2, cw * 0.6), H);
      ctx.fillStyle = "rgba(125,180,255,0.14)";
      ctx.fillRect((qpos - 2) * cw, 0, cw * 4.6, H);
    }

    var acc = 0, last = 0;
    function loop(ts) {
      if (!last) last = ts;
      if (ts - last > 80) { last = ts; step(); draw(); }
      requestAnimationFrame(loop);
    }
    for (var i = 0; i < 30; i++) step();
    draw();
    if (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      requestAnimationFrame(loop);
    } else {
      setInterval(function () { step(); draw(); }, 400);
    }
  }

  /* ---------- 2) demo-hybrid ---------- */
  var HYB = {
    layers: 93,
    exactPerToken: 3072,        /* bytes/token/layer, MLA latent (illustrative) */
    kdaFixed: 96 * 128 * 128 * 2,   /* bytes/layer, fixed state (illustrative) */
    basePerToken: 49152,        /* bytes/token/layer, full-attention KV (illustrative) */
    kdaEqTokens: 512            /* KDA per-layer compute ~= 512 tokens of exact attention */
  };

  function hybLogPos(v) { return Math.round(Math.pow(10, 3 + (v / 100) * 3)); }

  function buildHybrid() {
    var nIn = document.getElementById("hybN");
    if (!nIn) return;
    var fIn = document.getElementById("hybF");
    var canvas = document.getElementById("hybCanvas");
    var ctx = canvas.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);

    function fmtTok(n) {
      if (n >= 1e6) return (n / 1e6) + "M";
      if (n >= 1e3) return Math.round(n / 1e3) + "K";
      return String(n);
    }
    function fmtGB(b) { return Viz.fmtBytes(b); }

    function calc() {
      var n = hybLogPos(+nIn.value);
      var f = (+fIn.value) / 100;
      var memMix = HYB.layers * (f * HYB.exactPerToken * n + (1 - f) * HYB.kdaFixed);
      var memBase = HYB.layers * HYB.basePerToken * n;
      var flopsMix = f + (1 - f) * (HYB.kdaEqTokens / n);   /* fraction of baseline attention compute */
      return { n: n, f: f, memMix: memMix, memBase: memBase, flopsMix: flopsMix };
    }

    function draw() {
      var s = calc();
      document.getElementById("hybNVal").textContent = fmtTok(s.n);
      document.getElementById("hybFVal").textContent = Math.round(s.f * 100) + "%";
      var w = canvas.clientWidth || 600, h = 300;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var L = 118, R = 16, midY = h / 2 + 8;
      var rows = [
        { title: "Cache memory", a: s.memBase, b: s.memMix, log: true, unit: "" },
        { title: "Attention compute", a: 1, b: s.flopsMix, log: false, unit: "%" }
      ];
      var maxLog = Math.log(1e13), minLog = Math.log(1e6);
      rows.forEach(function (row, i) {
        var yTop = i === 0 ? 26 : midY + 26;
        Viz.txt(ctx, L - 8, yTop - 8, row.title.toUpperCase(), { size: 10, fill: Viz.C.label, anchor: "end", weight: 700 });
        var trackW = w - L - R, bh = 18;
        /* baseline (grey) */
        var wa = i === 0
          ? (Math.log(row.a) - minLog) / (maxLog - minLog) * trackW
          : row.a * trackW;
        ctx.fillStyle = "#a7a59d";
        rounded(ctx, L, yTop, Math.max(3, wa), bh, 4); 
        Viz.txt(ctx, L + Math.max(3, wa) + 6, yTop + bh - 5,
          i === 0 ? "all-exact: " + fmtGB(row.a) : "baseline 100%", { size: 10.5, fill: "#52514e" });
        /* mix (blue) */
        var yb = yTop + bh + 7;
        var wb = i === 0
          ? (Math.log(Math.max(minLog, row.b)) - minLog) / (maxLog - minLog) * trackW
          : row.b * trackW;
        ctx.fillStyle = Viz.C.s1;
        rounded(ctx, L, yb, Math.max(3, wb), bh, 4);
        Viz.txt(ctx, L + Math.max(3, wb) + 6, yb + bh - 5,
          i === 0 ? "this mix: " + fmtGB(row.b) : "this mix: " + (row.b * 100).toFixed(1) + "%",
          { size: 10.5, fill: Viz.C.blueDeep, weight: 700 });
      });
      /* axis note */
      Viz.txt(ctx, L, h - 6, "memory on log scale (1 MB to 10 TB) - illustrative dimensions", { size: 9.5, fill: Viz.C.label });

      var ro = document.getElementById("hybReadout");
      ro.innerHTML =
        "<b>n</b> = " + fmtTok(s.n) + " tokens &middot; <b>" + Math.round(s.f * 100) + "%</b> exact layers<br>" +
        "memory: <b>" + fmtGB(s.memMix) + "</b> vs " + fmtGB(s.memBase) + " (" +
        (s.memMix / s.memBase * 100).toFixed(1) + "% of baseline)<br>" +
        "attention compute: <b>" + (s.flopsMix * 100).toFixed(1) + "%</b> of all-exact<br>" +
        (s.flopsMix < 0.5
          ? "the mix keeps full global passes while shedding most quadratic work"
          : "raise the exact share only if retrieval quality demands it");
    }
    function rounded(c2, x, y, w, h, r) {
      c2.beginPath();
      c2.moveTo(x + r, y);
      c2.arcTo(x + w, y, x + w, y + h, Math.min(r, w / 2));
      c2.arcTo(x + w, y + h, x, y + h, r);
      c2.arcTo(x, y + h, x, y, r);
      c2.arcTo(x, y, x + w, y, r);
      c2.closePath();
      c2.fill();
    }
    nIn.addEventListener("input", draw);
    fIn.addEventListener("input", draw);
    window.addEventListener("resize", draw);
    draw();
  }

  function init() { heroState(); buildHybrid(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
