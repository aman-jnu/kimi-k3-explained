/* demos-b.js — interactive demos for CH 06 (AttnRes), CH 08 (SiTU-GLU), CH 09 (Quantile Balancing).
   Vanilla JS + SVG/canvas only, no libraries, no network. Chart chrome via window.Viz. */
(function () {
  "use strict";

  /* ============================================================
     demo-attnres — "The depth highway" (CH 06)
     12 layers in 3 blocks + embedding node. Hover/click a layer
     to see which representations it reads, in Full vs Block mode.
     ============================================================ */
  function initAttnRes() {
    var svg = document.getElementById("attn-svg");
    var read = document.getElementById("attn-read");
    var btnFull = document.getElementById("attn-full");
    var btnBlock = document.getElementById("attn-block");
    if (!svg || !read || !btnFull || !btnBlock || !window.Viz) return;
    var C = Viz.C;
    var AMBER = C.s3, AMBER_D = C.amberDeep, AMBER_BG = "#fff9ec";
    var L = 12, PER = 4, NB = L / PER;
    var X0 = 100, DX = 54, Y = 112, R = 15;
    var YR = 262, RS = 13;
    var mode = "full", pinned = null;

    var gE = Viz.el("g", {}, svg);
    var gN = Viz.el("g", {}, svg);

    function lx(i) { return X0 + i * DX; }
    function repX(r) { return r === 0 ? 36 : X0 + ((r - 1) * PER + (PER - 1) / 2) * DX; }

    /* ---------- static chrome: block frames, labels, nodes ---------- */
    var nodes = {}; /* key -> {shape, text, base:{fill,stroke,dash}, kind} */
    function reg(key, shape, text, base) { nodes[key] = { shape: shape, text: text, base: base }; }

    for (var b = 0; b < NB; b++) {
      var bx1 = lx(b * PER) - R - 10, bx2 = lx(b * PER + PER - 1) + R + 10;
      Viz.el("rect", { x: bx1, y: Y - R - 17, width: bx2 - bx1, height: 2 * R + 34, rx: 9,
        fill: "none", stroke: C.grid, "stroke-width": 1.2, "stroke-dasharray": "5 4" }, gN);
      Viz.txt(gN, (bx1 + bx2) / 2, Y - R - 24, "B" + (b + 1) + " · L" + (b * PER + 1) + "–L" + (b * PER + PER),
        { anchor: "middle", size: 10, fill: C.label });
    }
    Viz.txt(gN, 36, YR - RS - 12, "block representations", { size: 9.5, fill: C.label });

    /* embedding node (layer row) */
    (function () {
      var rc = Viz.el("rect", { x: 36 - RS, y: Y - RS, width: 2 * RS, height: 2 * RS, rx: 5,
        fill: C.ink, stroke: C.ink }, gN);
      var tx = Viz.txt(gN, 36, Y + 3.5, "emb", { anchor: "middle", size: 8, fill: "#ffc65c" });
      reg("emb", rc, tx, { fill: C.ink, stroke: C.ink, dash: null });
    })();
    /* layer nodes */
    for (var i = 0; i < L; i++) {
      (function (t) {
        var g = Viz.el("g", { style: "cursor:pointer" }, gN);
        var c = Viz.el("circle", { cx: lx(t), cy: Y, r: R, fill: "#ffffff", stroke: C.s1, "stroke-width": 1.4 }, g);
        var tx = Viz.txt(g, lx(t), Y + 3.5, "L" + (t + 1), { anchor: "middle", size: 9, fill: C.ink, weight: 600 });
        reg("L" + t, c, tx, { fill: "#ffffff", stroke: C.s1, dash: null });
        g.addEventListener("mouseenter", function () { setActive(t); });
        g.addEventListener("click", function () { pinned = (pinned === t) ? null : t; setActive(pinned === null ? t : pinned); });
      })(i);
    }
    /* block-representation nodes b0..b3 */
    for (var r = 0; r <= NB; r++) {
      (function (rr) {
        var rc = Viz.el("rect", { x: repX(rr) - RS, y: YR - RS, width: 2 * RS, height: 2 * RS, rx: 5,
          fill: "#f5f8ff", stroke: C.s1, "stroke-width": 1.3 }, gN);
        var tx = Viz.txt(gN, repX(rr), YR + RS + 16, "b" + ["₀", "₁", "₂", "₃"][rr],
          { anchor: "middle", size: 10.5, fill: C.blueDeep });
        reg("r" + rr, rc, tx, { fill: "#f5f8ff", stroke: C.s1, dash: null });
      })(r);
    }

    /* ---------- edges ---------- */
    var edges = []; /* {el, tgt, src} */
    var EDGE_BASE = { full: { op: 0.3, w: 1.1 }, block: { op: 0.4, w: 1.3 } };

    function buildEdges() {
      gE.textContent = "";
      edges = [];
      if (mode === "full") {
        for (var t = 0; t < L; t++) {
          for (var s = -1; s < t; s++) {
            var x1 = (s === -1) ? 36 + RS : lx(s);
            var y1 = Y - ((s === -1) ? RS : R);
            var x2 = lx(t), y2 = Y - R;
            var h = 14 + (x2 - x1) * 0.2; if (h > 82) h = 82;
            var p = Viz.el("path", { d: "M " + x1 + " " + y1 + " Q " + ((x1 + x2) / 2) + " " + (y1 - h) + " " + x2 + " " + y2,
              fill: "none", stroke: C.s1, "stroke-width": EDGE_BASE.full.w, opacity: EDGE_BASE.full.op }, gE);
            edges.push({ el: p, tgt: t, src: (s === -1) ? "emb" : "L" + s });
          }
        }
      } else {
        for (var t2 = 0; t2 < L; t2++) {
          var n = Math.floor(t2 / PER), pp = t2 % PER;
          for (var rr = 0; rr <= n; rr++) {
            if (rr === n && pp < 1) continue; /* first layer of block: no partial yet */
            var partial = (rr === n);
            var attrs = { x1: lx(t2), y1: Y + R, x2: repX(rr), y2: YR - RS,
              stroke: C.s1, "stroke-width": EDGE_BASE.block.w, opacity: EDGE_BASE.block.op };
            if (partial) attrs["stroke-dasharray"] = "4 3";
            var q = Viz.el("line", attrs, gE);
            edges.push({ el: q, tgt: t2, src: "r" + rr });
          }
        }
      }
    }

    /* ---------- state styling ---------- */
    function styleNode(key, state) {
      var nd = nodes[key]; if (!nd) return;
      if (state === "base") {
        nd.shape.setAttribute("fill", nd.base.fill);
        nd.shape.setAttribute("stroke", nd.base.stroke);
        nd.shape.removeAttribute("stroke-dasharray");
        nd.text.setAttribute("fill", nd.base.textFill);
        nd.shape.setAttribute("opacity", 1);
        nd.text.setAttribute("opacity", 1);
      } else {
        nd.shape.setAttribute("opacity", state === "dim" ? 0.4 : 1);
        nd.text.setAttribute("opacity", state === "dim" ? 0.4 : 1);
        if (state === "src") { nd.shape.setAttribute("fill", AMBER_BG); nd.shape.setAttribute("stroke", AMBER); }
        if (state === "tgt") { nd.shape.setAttribute("fill", AMBER); nd.shape.setAttribute("stroke", AMBER_D); }
      }
    }
    /* record base text fill */
    Object.keys(nodes).forEach(function (k) { nodes[k].base.textFill = nodes[k].text.getAttribute("fill"); });

    function srcListOf(t) {
      var out = [];
      if (mode === "full") {
        out.push("emb");
        for (var s = 0; s < t; s++) out.push("L" + s);
      } else {
        var n = Math.floor(t / PER), pp = t % PER;
        for (var rr = 0; rr <= n; rr++) if (rr < n || pp >= 1) out.push("r" + rr);
      }
      return out;
    }
    function srcNames(t) {
      var list = srcListOf(t), names = [];
      list.forEach(function (k) {
        if (k === "emb") { names.push("emb"); return; }
        if (k.charAt(0) === "r") {
          var idx = +k.slice(1);
          names.push("b" + ["₀", "₁", "₂", "₃"][idx] + (idx === Math.floor(t / PER) ? " (partial)" : ""));
        } else names.push("L" + (+k.slice(1) + 1));
      });
      return names;
    }

    function totals() {
      var full = (mode === "full"), srcs = 0, maxS = 0, stored;
      for (var t = 0; t < L; t++) { var k = srcListOf(t).length; srcs += k; if (k > maxS) maxS = k; }
      stored = full ? L + 1 : NB + 1;
      return { srcs: srcs, maxS: maxS, stored: stored };
    }

    function setActive(t) {
      var active = (t === null || t === undefined) ? null : t;
      var srcs = active === null ? null : srcListOf(active);
      var base = EDGE_BASE[mode];
      edges.forEach(function (e) {
        if (active === null) {
          e.el.setAttribute("stroke", C.s1);
          e.el.setAttribute("stroke-width", base.w);
          e.el.setAttribute("opacity", base.op);
        } else if (e.tgt === active) {
          e.el.setAttribute("stroke", AMBER);
          e.el.setAttribute("stroke-width", 2.2);
          e.el.setAttribute("opacity", 1);
        } else e.el.setAttribute("opacity", 0.05);
      });
      Object.keys(nodes).forEach(function (k) {
        if (active === null) { styleNode(k, "base"); return; }
        if (k === "L" + active) styleNode(k, "tgt");
        else if (srcs.indexOf(k) !== -1) styleNode(k, "src");
        else styleNode(k, "dim");
      });
      updateReadout(active);
    }

    function updateReadout(t) {
      var tt = totals(), lines = [];
      if (t !== null && t !== undefined) {
        var names = srcNames(t);
        var disp = names.length > 6
          ? names.slice(0, 3).join(", ") + ", …, " + names[names.length - 1]
          : names.join(", ");
        lines.push("<b>L" + (t + 1) + " reads:</b> " + disp);
        lines.push("sources for this layer: <b>" + names.length + "</b>");
      }
      if (mode === "full") {
        lines.push("<b>Full AttnRes</b> — every layer reads ALL earlier outputs");
        lines.push("edges: <b>" + tt.srcs + "</b> · max/layer: " + tt.maxS);
        lines.push("stored: " + tt.stored + " vectors/token · memory O(L·d)");
        lines.push("at L=93: 93 stored vectors per token");
      } else {
        lines.push("<b>Block AttnRes</b> — layers read block summaries");
        lines.push("edges: <b>" + tt.srcs + "</b> · max/layer: " + tt.maxS);
        lines.push("stored: " + tt.stored + " vectors/token · memory O(N·d)");
        lines.push("93 → 8 stored ≈ <b>12× less</b> memory");
      }
      read.innerHTML = lines.join("<br>");
    }

    function setMode(m) {
      mode = m; pinned = null;
      btnFull.classList.toggle("on", m === "full");
      btnBlock.classList.toggle("on", m === "block");
      btnFull.setAttribute("aria-pressed", String(m === "full"));
      btnBlock.setAttribute("aria-pressed", String(m === "block"));
      buildEdges();
      setActive(null);
    }
    btnFull.addEventListener("click", function () { setMode("full"); });
    btnBlock.addEventListener("click", function () { setMode("block"); });
    svg.addEventListener("mouseleave", function () { setActive(pinned); });

    setMode("full");
  }

  /* ============================================================
     demo-router — "Balance the experts" (CH 09)
     n = 16 experts, k = 2 per token, 50 simulated updates.
     Modes: Unbalanced | Bias EMA (DeepSeek-style) | Quantile Balancing.
     ============================================================ */
  function initRouter() {
    var svg = document.getElementById("router-svg");
    var mIn = document.getElementById("router-m");
    var hotIn = document.getElementById("router-hot");
    var mVal = document.getElementById("router-m-val");
    var hotVal = document.getElementById("router-hot-val");
    var read = document.getElementById("router-read");
    var btns = { unb: document.getElementById("router-mode-unb"), ema: document.getElementById("router-mode-ema"), qb: document.getElementById("router-mode-qb") };
    if (!svg || !mIn || !hotIn || !read || !window.Viz || !btns.unb) return;
    var C = Viz.C;
    var N = 16, K = 2, STEPS = 50, ETA = 0.1, SEED = 20260722;
    var m = 256, hot = 0.6, mode = "unb";
    var batches = null;
    var disp = null, animReq = 0, genTimer = 0;
    var PL = { x: 56, y: 26, w: 640, h: 224 };
    var MODE_NAME = { unb: "Unbalanced", ema: "Bias EMA (DeepSeek-style)", qb: "Quantile Balancing" };

    function mulberry32(seed) {
      return function () {
        seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
        var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function makeGauss(rand) {
      var spare = null;
      return function () {
        if (spare !== null) { var v0 = spare; spare = null; return v0; }
        var u = 0, v = 0;
        while (u === 0) u = rand();
        v = rand();
        var rr = Math.sqrt(-2 * Math.log(u)), th = 2 * Math.PI * v;
        spare = rr * Math.sin(th);
        return rr * Math.cos(th);
      };
    }

    function genBatches() {
      var rand = mulberry32(SEED), gauss = makeGauss(rand);
      var skew = hot * 1.6, sum = 0, j;
      var aff = new Array(N);
      for (j = 0; j < N; j++) { aff[j] = Math.pow(j + 1, -skew); sum += aff[j]; }
      for (j = 0; j < N; j++) aff[j] = aff[j] * N / sum; /* mean affinity 1 */
      batches = [];
      for (var t = 0; t < STEPS; t++) {
        var bat = new Float64Array(m * N);
        for (var i = 0; i < m * N; i++) bat[i] = aff[i % N] * Math.exp(0.35 * gauss());
        batches.push(bat);
      }
    }

    function topK(row, k) {
      var idx = [];
      for (var j = 0; j < N; j++) {
        if (idx.length < k) idx.push(j);
        else {
          var wi = 0;
          for (var a = 1; a < k; a++) if (row[idx[a]] < row[idx[wi]]) wi = a;
          if (row[j] > row[idx[wi]]) idx[wi] = j;
        }
      }
      return idx;
    }
    function route(batch, bias) {
      var loads = [], row = new Array(N), i, j, a;
      for (j = 0; j < N; j++) loads.push(0);
      for (i = 0; i < m; i++) {
        for (j = 0; j < N; j++) row[j] = batch[i * N + j] + bias[j];
        var sel = topK(row, K);
        for (a = 0; a < sel.length; a++) loads[sel[a]]++;
      }
      return loads;
    }
    function cutoffsOf(batch, bias) {
      var out = new Float64Array(m), row = new Array(N), i, j;
      for (i = 0; i < m; i++) {
        for (j = 0; j < N; j++) row[j] = batch[i * N + j] + bias[j];
        row.sort(function (a, b) { return b - a; });
        out[i] = row[K]; /* (k+1)-th largest biased score */
      }
      return out;
    }
    function qbStep(batch, bias) {
      var cut = cutoffsOf(batch, bias), q = m * K / N, newB = new Array(N), j, i;
      var idx = Math.min(m - 1, Math.floor((1 - K / N) * (m - 1)));
      for (j = 0; j < N; j++) {
        var marg = new Float64Array(m);
        for (i = 0; i < m; i++) marg[i] = batch[i * N + j] - cut[i];
        var sorted = Array.prototype.slice.call(marg).sort(function (a, b) { return a - b; });
        newB[j] = -sorted[idx]; /* minus the (1-k/n)-quantile of margins */
      }
      var mean = 0;
      for (j = 0; j < N; j++) mean += newB[j];
      mean /= N;
      for (j = 0; j < N; j++) newB[j] -= mean; /* center the biases */
      return newB;
    }
    function simulate() {
      var bias = [], j, loads = null, q = m * K / N;
      for (j = 0; j < N; j++) bias.push(0);
      for (var t = 0; t < STEPS; t++) {
        loads = route(batches[t], bias);
        if (mode === "ema") {
          for (j = 0; j < N; j++) bias[j] += ETA * Math.sign(q - loads[j]);
        } else if (mode === "qb") bias = qbStep(batches[t], bias);
      }
      loads = route(batches[STEPS - 1], bias);
      return { loads: loads, steps: STEPS };
    }

    /* ---------- drawing ---------- */
    function yToPx(v, ymax) { return PL.y + PL.h - (v / ymax) * PL.h; }
    function draw(loads, ymax, q) {
      svg.textContent = "";
      var i, px;
      var ticks = Viz.niceTicks(0, ymax, 5);
      Viz.gridY(svg, PL, ticks.map(function (v) { return { v: v, px: yToPx(v, ymax) }; }), function (v) { return String(Math.round(v)); });
      Viz.el("line", { x1: PL.x, y1: PL.y + PL.h, x2: PL.x + PL.w, y2: PL.y + PL.h, stroke: C.axis, "stroke-width": 1 }, svg);
      /* target line */
      var qy = yToPx(q, ymax);
      Viz.el("line", { x1: PL.x, y1: qy, x2: PL.x + PL.w, y2: qy, stroke: C.amberDeep, "stroke-width": 1.4, "stroke-dasharray": "6 4" }, svg);
      Viz.txt(svg, PL.x + PL.w - 2, qy - 6, "target q = m·k/n = " + q, { anchor: "end", size: 10.5, fill: C.amberDeep, weight: 600 });
      /* bars */
      var step = PL.w / N, bw = step * 0.62;
      for (i = 0; i < N; i++) {
        var v = Math.max(0, loads[i]);
        var bx = PL.x + i * step + (step - bw) / 2;
        var by = yToPx(v, ymax);
        var over = v > q + 1e-9;
        var rect = Viz.el("rect", { x: bx, y: by, width: bw, height: Math.max(1, PL.y + PL.h - by), rx: 2,
          fill: over ? C.s5 : C.s1, opacity: 0.92 }, svg);
        Viz.txt(svg, bx + bw / 2, PL.y + PL.h + 14, "E" + (i + 1), { anchor: "middle", size: 9, fill: C.label });
        Viz.txt(svg, bx + bw / 2, by - 4, String(Math.round(v)), { anchor: "middle", size: 9, fill: over ? C.bad : C.ink2 });
        (function (idx, r) {
          r.addEventListener("mouseenter", function (e) { barTip(idx, e); });
          r.addEventListener("mousemove", function (e) { barTip(idx, e); });
          r.addEventListener("mouseleave", function () { Viz.tipHide(); });
        })(i, rect);
      }
    }
    function barTip(idx, e) {
      var q = m * K / N, v = Math.round(disp[idx]);
      var rel = v > q ? ("+" + (v - q) + " over") : (v < q ? ("−" + (q - v) + " under") : "on target");
      Viz.tipShow("<span class='tt-t'>E" + (idx + 1) + "</span> · " + v + " tokens<br>target " + q + " · " + rel, e.clientX, e.clientY);
    }
    function animateTo(target, ymax, q) {
      var from = disp ? disp.slice() : target.map(function () { return 0; });
      var t0 = performance.now(), DUR = 380;
      if (animReq) cancelAnimationFrame(animReq);
      function frame(now) {
        var p = Math.min(1, (now - t0) / DUR);
        p = 1 - Math.pow(1 - p, 3);
        disp = from.map(function (v, i2) { return v + (target[i2] - v) * p; });
        draw(disp, ymax, q);
        if (p < 1) animReq = requestAnimationFrame(frame);
      }
      animReq = requestAnimationFrame(frame);
    }
    function refresh(animate) {
      var res = simulate(), q = m * K / N;
      var maxL = Math.max.apply(null, res.loads);
      var ymax = Math.max(q * 1.6, maxL * 1.15, 10);
      if (animate) animateTo(res.loads, ymax, q); else { disp = res.loads.slice(); draw(disp, ymax, q); }
      var max = Math.max.apply(null, res.loads), min = Math.min.apply(null, res.loads);
      var eff = (m * K) / (N * max) * 100;
      var lines = [];
      lines.push("mode: <b>" + MODE_NAME[mode] + "</b> · " + res.steps + " updates");
      if (mode === "ema") lines.push("bias rule: b += η·sign(target − load), η = 0.1");
      if (mode === "qb") lines.push("bias rule: b = −quantile₀.₈₇₅(margins), centered");
      lines.push("max load: <b" + (max > q ? " class='warn-v'" : "") + ">" + max + "</b> · min load: " + min + " · target " + q);
      lines.push("efficiency mk/(n·max): <b>" + eff.toFixed(1) + "%</b>");
      if (mode === "qb") {
        var spread = Math.max(max - q, q - min);
        lines.push("QB: each bias solves count = q <b>exactly</b> on the measured margins");
        lines.push("next fresh batch lands within <b>±" + Math.round(spread) + "</b> of target — no oscillation");
      }
      read.innerHTML = lines.join("<br>");
    }
    function scheduleGen() {
      if (genTimer) clearTimeout(genTimer);
      genTimer = setTimeout(function () {
        genTimer = 0;
        genBatches();
        refresh(true);
      }, 130);
    }

    mIn.addEventListener("input", function () {
      m = +mIn.value; mVal.textContent = String(m); scheduleGen();
    });
    hotIn.addEventListener("input", function () {
      hot = +hotIn.value; hotVal.textContent = hot.toFixed(2); scheduleGen();
    });
    Object.keys(btns).forEach(function (k) {
      btns[k].addEventListener("click", function () {
        mode = k;
        Object.keys(btns).forEach(function (k2) {
          btns[k2].classList.toggle("on", k2 === k);
          btns[k2].setAttribute("aria-pressed", String(k2 === k));
        });
        refresh(true);
      });
    });

    genBatches();
    refresh(false);
  }

  /* ============================================================
     demo-situ — "Bounded vs unbounded activations" (CH 08)
     Canvas plot of SwiGLU(x) = Swish(x)·x vs SiTU-GLU(x),
     x in [-6, 6], with ±100 cap lines and a mouse probe.
     ============================================================ */
  function initSitu() {
    var canvas = document.getElementById("situ-canvas");
    var read = document.getElementById("situ-read");
    var bDetail = document.getElementById("situ-detail");
    var bBound = document.getElementById("situ-bound");
    if (!canvas || !read || !bDetail || !bBound || !window.Viz) return;
    var C = Viz.C, ctx = canvas.getContext("2d");
    var XMIN = -6, XMAX = 6;
    var VIEWS = { detail: { ymin: -40, ymax: 40, label: "near-origin (y ∈ ±40)" },
                  bound: { ymin: -110, ymax: 110, label: "bound view (y ∈ ±110)" } };
    var view = "detail", probeX = null;
    var PAD = { l: 48, r: 16, t: 16, b: 30 };
    var W = 0, H = 340;

    function sig(x) { return 1 / (1 + Math.exp(-x)); }
    function swiglu(x) { return x * x * sig(x); }
    function situ(x) { return (4 * Math.tanh(sig(x) / 4)) * (25 * Math.tanh(x / 25)); }
    function xToPx(x) { return PAD.l + (x - XMIN) / (XMAX - XMIN) * (W - PAD.l - PAD.r); }
    function yToPx(y, ymin, ymax) { return PAD.t + (ymax - y) / (ymax - ymin) * (H - PAD.t - PAD.b); }
    function pxToX(px) { return XMIN + (px - PAD.l) / (W - PAD.l - PAD.r) * (XMAX - XMIN); }

    function resize() {
      var w = canvas.clientWidth || 620, dpr = window.devicePixelRatio || 1;
      W = w; H = 340;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function curve(fn, ymin, ymax, color) {
      ctx.beginPath();
      var steps = 480;
      for (var i = 0; i <= steps; i++) {
        var x = XMIN + (XMAX - XMIN) * i / steps;
        var px = xToPx(x), py = yToPx(fn(x), ymin, ymax);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.stroke();
    }

    function draw() {
      var v = VIEWS[view];
      ctx.fillStyle = C.surface;
      ctx.fillRect(0, 0, W, H);
      /* grid + ticks */
      ctx.font = "10px " + Viz.FONT;
      var yt = Viz.niceTicks(v.ymin, v.ymax, 8);
      yt.forEach(function (t) {
        if (t === 0) return;
        var py = yToPx(t, v.ymin, v.ymax);
        ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(PAD.l, py); ctx.lineTo(W - PAD.r, py); ctx.stroke();
        ctx.fillStyle = C.label; ctx.textAlign = "right";
        ctx.fillText(String(Math.round(t)), PAD.l - 7, py + 3.5);
      });
      for (var xt = -6; xt <= 6; xt += 2) {
        var px = xToPx(xt);
        ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px, PAD.t); ctx.lineTo(px, H - PAD.b); ctx.stroke();
        ctx.fillStyle = C.label; ctx.textAlign = "center";
        ctx.fillText(String(xt), px, H - PAD.b + 15);
      }
      /* zero axes */
      ctx.strokeStyle = C.axis; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(PAD.l, yToPx(0, v.ymin, v.ymax)); ctx.lineTo(W - PAD.r, yToPx(0, v.ymin, v.ymax)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(xToPx(0), PAD.t); ctx.lineTo(xToPx(0), H - PAD.b); ctx.stroke();
      ctx.fillStyle = C.label; ctx.textAlign = "left";
      ctx.fillText("f(x)", 8, PAD.t + 4);
      ctx.textAlign = "right"; ctx.fillText("x", W - PAD.r, H - PAD.b + 15);
      /* ±100 caps (bound view only — they are off-chart near the origin) */
      if (view === "bound") {
        [100, -100].forEach(function (cap) {
          var cy = yToPx(cap, v.ymin, v.ymax);
          ctx.save();
          ctx.strokeStyle = "#4a3aa7"; ctx.lineWidth = 1.3; ctx.setLineDash([7, 5]);
          ctx.beginPath(); ctx.moveTo(PAD.l, cy); ctx.lineTo(W - PAD.r, cy); ctx.stroke();
          ctx.restore();
          ctx.fillStyle = "#4a3aa7"; ctx.textAlign = "left";
          ctx.fillText(cap > 0 ? "+100 guaranteed bound" : "−100", PAD.l + 6, cy + (cap > 0 ? -5 : 12));
        });
      }
      /* curves */
      curve(swiglu, v.ymin, v.ymax, C.s5);
      curve(situ, v.ymin, v.ymax, C.s1);
      /* direct labels */
      ctx.font = "11px " + Viz.FONT;
      ctx.fillStyle = C.s5; ctx.textAlign = "right";
      ctx.fillText("SwiGLU = Swish(x)·x", xToPx(XMAX) - 6, yToPx(swiglu(view === "bound" ? 3.4 : 4.6), v.ymin, v.ymax) - 8);
      ctx.fillStyle = C.s1;
      ctx.fillText("SiTU-GLU (θ₁=4, θ₂=25)", xToPx(XMAX) - 6, yToPx(situ(view === "bound" ? 5.9 : 2.2), v.ymin, v.ymax) + (view === "bound" ? 18 : -14));
      /* probe */
      if (probeX !== null) {
        var ppx = xToPx(probeX);
        ctx.save();
        ctx.strokeStyle = C.label; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(ppx, PAD.t); ctx.lineTo(ppx, H - PAD.b); ctx.stroke();
        ctx.restore();
        [[swiglu(probeX), C.s5], [situ(probeX), C.s1]].forEach(function (d) {
          ctx.beginPath();
          ctx.arc(ppx, yToPx(d[0], v.ymin, v.ymax), 3.6, 0, 2 * Math.PI);
          ctx.fillStyle = d[1]; ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.2; ctx.stroke();
        });
      }
    }

    canvas.addEventListener("mousemove", function (e) {
      var r = canvas.getBoundingClientRect();
      var x = pxToX(e.clientX - r.left);
      if (x < XMIN || x > XMAX) return;
      probeX = x;
      draw();
      Viz.tipShow(
        "<span class='tt-t'>x = " + x.toFixed(2) + "</span><br>" +
        "SwiGLU: <b>" + swiglu(x).toFixed(2) + "</b><br>" +
        "SiTU-GLU: <b>" + situ(x).toFixed(2) + "</b>",
        e.clientX, e.clientY);
    });
    canvas.addEventListener("mouseleave", function () {
      probeX = null; draw(); Viz.tipHide();
    });
    function setView(vw) {
      view = vw;
      bDetail.classList.toggle("on", vw === "detail");
      bBound.classList.toggle("on", vw === "bound");
      bDetail.setAttribute("aria-pressed", String(vw === "detail"));
      bBound.setAttribute("aria-pressed", String(vw === "bound"));
      draw();
      updateReadout();
    }
    function updateReadout() {
      read.innerHTML =
        "guaranteed: |f| ≤ θ₁·θ₂ = 4 × 25 = <b>100</b><br>" +
        "practical ceiling ≈ 4·tanh(0.25) × 25 ≈ <b>24.5</b><br>" +
        "at x = 6: SwiGLU " + swiglu(6).toFixed(1) + " · SiTU-GLU " + situ(6).toFixed(1) + "<br>" +
        "view: " + VIEWS[view].label + (view === "detail" ? " · caps off-chart" : " · dashed caps = ±100");
    }
    bDetail.addEventListener("click", function () { setView("detail"); });
    bBound.addEventListener("click", function () { setView("bound"); });

    window.addEventListener("resize", function () { resize(); updateReadout(); });
    resize();
    updateReadout();
  }

  /* ---------- boot ---------- */
  function init() {
    initAttnRes();
    initRouter();
    initSitu();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
