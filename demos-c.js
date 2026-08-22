/* demos-c.js — interactive demos for CH 10-13 (Per-Head Muon, Scaling law).
   Vanilla JS + SVG/canvas only, no libraries, no fetch. Shared chrome: viz.js */
(function () {
  "use strict";

  /* ================= shared linear algebra ================= */

  /* cyclic Jacobi eigenvalue solver for a real symmetric matrix (in place on A) */
  function jacobiEigen(A, n) {
    var V = [], i, j, k, sweep;
    for (i = 0; i < n; i++) { V.push(new Array(n).fill(0)); V[i][i] = 1; }
    for (sweep = 0; sweep < 60; sweep++) {
      var off = 0;
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
      if (off < 1e-18 * n * n) break;
      for (var p = 0; p < n - 1; p++) {
        for (var q = p + 1; q < n; q++) {
          if (Math.abs(A[p][q]) < 1e-15) continue;
          var theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
          var t = Math.sign(theta) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
          if (theta === 0) t = 1;
          var c = 1 / Math.sqrt(t * t + 1), s = t * c;
          for (k = 0; k < n; k++) {
            var akp = A[k][p], akq = A[k][q];
            A[k][p] = c * akp - s * akq;
            A[k][q] = s * akp + c * akq;
          }
          for (k = 0; k < n; k++) {
            var apk = A[p][k], aqk = A[q][k];
            A[p][k] = c * apk - s * aqk;
            A[q][k] = s * apk + c * aqk;
          }
          for (k = 0; k < n; k++) {
            var vkp = V[k][p], vkq = V[k][q];
            V[k][p] = c * vkp - s * vkq;
            V[k][q] = s * vkp + c * vkq;
          }
        }
      }
    }
    var ev = [];
    for (i = 0; i < n; i++) ev.push(Math.abs(A[i][i]));
    return ev;
  }

  /* singular values of m x n matrix M via eigenvalues of M^T M */
  function singularValues(M, m, n) {
    var AtA = [], i, j, k;
    for (i = 0; i < n; i++) AtA.push(new Array(n).fill(0));
    for (i = 0; i < m; i++)
      for (j = 0; j < n; j++) {
        var s = 0;
        for (k = 0; k < m; k++) s += M[k][i] * M[k][j];
        AtA[i][j] = s;
      }
    var ev = jacobiEigen(AtA, n);
    ev.sort(function (a, b) { return b - a; });
    return ev.map(function (e) { return Math.sqrt(e); });
  }

  /* one quintic Newton-Schulz step, Muon's published coefficients (Jordan, 2024):
     X <- aX + b(XX^T X) + c(XX^T XX^T X), (a,b,c) ~ (3.4445, -4.7750, 2.0315) */
  function nsStep(X, n) {
    var a = 3.4445, b = -4.7750, c = 2.0315;
    /* G = X X^T (n x n) */
    var G = [], i, j, k;
    for (i = 0; i < n; i++) G.push(new Array(n).fill(0));
    for (i = 0; i < n; i++)
      for (j = i; j < n; j++) {
        var s = 0;
        for (k = 0; k < n; k++) s += X[i][k] * X[j][k];
        G[i][j] = s; G[j][i] = s;
      }
    /* A = G X  (= X X^T X), then B = G A (= X X^T X X^T X), out = aX + bA + cB */
    var A2 = [], B2 = [];
    for (i = 0; i < n; i++) { A2.push(new Array(n).fill(0)); B2.push(new Array(n).fill(0)); }
    for (i = 0; i < n; i++)
      for (j = 0; j < n; j++) {
        var s2 = 0;
        for (k = 0; k < n; k++) s2 += G[i][k] * X[k][j];
        A2[i][j] = s2;
      }
    for (i = 0; i < n; i++)
      for (j = 0; j < n; j++) {
        var s3 = 0;
        for (k = 0; k < n; k++) s3 += G[i][k] * A2[k][j];
        B2[i][j] = s3;
      }
    for (i = 0; i < n; i++)
      for (j = 0; j < n; j++) X[i][j] = a * X[i][j] + b * A2[i][j] + c * B2[i][j];
    return X;
  }

  function mulberry32(seed) {
    var t = seed >>> 0;
    return function () {
      t = (t + 0x6d2b79f5) >>> 0;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gaussian(rand) {
    var u = Math.max(rand(), 1e-12), v = Math.max(rand(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* build skewed matrix: U diag(s) V^T with s descending 1 .. 0.05 */
  function buildSkewed(n, rand) {
    var i, j, k;
    var U = randomOrtho(n, rand), Vt = randomOrtho(n, rand);
    var M = [];
    for (i = 0; i < n; i++) M.push(new Array(n).fill(0));
    for (i = 0; i < n; i++) {
      var sv = 1 - (i / (n - 1)) * 0.95; /* 1 -> 0.05 */
      for (j = 0; j < n; j++) {
        var s = 0;
        for (k = 0; k < n; k++) s += U[i][k] * (sv * Vt[k][j]);
        M[i][j] = s;
      }
    }
    return M;
  }

  function randomOrtho(n, rand) {
    var Q = [], i, j, k;
    for (i = 0; i < n; i++) { Q.push([]); for (j = 0; j < n; j++) Q[i].push(gaussian(rand)); }
    /* Gram-Schmidt */
    for (i = 0; i < n; i++) {
      for (j = 0; j < i; j++) {
        var d = 0;
        for (k = 0; k < n; k++) d += Q[i][k] * Q[j][k];
        for (k = 0; k < n; k++) Q[i][k] -= d * Q[j][k];
      }
      var nr = 0;
      for (k = 0; k < n; k++) nr += Q[i][k] * Q[i][k];
      nr = Math.sqrt(nr) || 1;
      for (k = 0; k < n; k++) Q[i][k] /= nr;
    }
    return Q;
  }

  function copyM(M) { return M.map(function (r) { return r.slice(); }); }

  /* ================= demo: orthogonalization equalizes directions ================= */

  function initMuonDemo() {
    var svg = document.getElementById("muonPlot");
    var slider = document.getElementById("muonIter");
    var valEl = document.getElementById("muonIterVal");
    var roEl = document.getElementById("muonReadout");
    if (!svg || !slider || !valEl || !roEl) return;

    var N = 24;
    var seedBase = 20260722;
    var base = buildSkewed(N, mulberry32(seedBase));
    /* cache singular values per iteration count 0..5 */
    var cache = {};
    var copies = {};
    var it;
    for (it = 0; it <= 5; it++) {
      copies[it] = copyM(base);
      for (var s = 0; s < it; s++) nsStep(copies[it], N);
      cache[it] = singularValues(copies[it], N, N);
    }

    function spread(sv) {
      var mx = sv[0], mn = sv[sv.length - 1];
      return mx / Math.max(mn, 1e-9);
    }

    /* chart frame built once */
    var W = 640, H = 380, m = { l: 56, r: 18, t: 20, b: 44 };
    var plot = { x: m.l, y: m.t, w: W - m.l - m.r, h: H - m.t - m.b };
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);

    function draw(k) {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var C = window.Viz.C;
      var pre = cache[0], post = cache[Math.min(k, 5)];
      /* y scale: normalized sigma_i / sigma_max, log scale from 1 to 1e-2 */
      var yMinLog = Math.log10(0.008), yMaxLog = Math.log10(1.05);
      function Y(v) {
        var lg = Math.log10(Math.max(v, 1e-4));
        return plot.y + plot.h - ((lg - yMinLog) / (yMaxLog - yMinLog)) * plot.h;
      }
      var ticksV = [1, 0.316, 0.1, 0.0316, 0.01];
      ticksV.forEach(function (v) {
        window.Viz.el("line", { x1: plot.x, x2: plot.x + plot.w, y1: Y(v), y2: Y(v), stroke: C.grid, "stroke-width": 1 }, svg);
        window.Viz.txt(svg, plot.x - 8, Y(v) + 3.5, v >= 1 ? "1" : String(v).replace("0.", ".").slice(0, 5), { anchor: "end", size: 10 });
      });
      /* axes */
      window.Viz.el("line", { x1: plot.x, y1: plot.y, x2: plot.x, y2: plot.y + plot.h, stroke: C.axis, "stroke-width": 1 }, svg);
      window.Viz.el("line", { x1: plot.x, y1: plot.y + plot.h, x2: plot.x + plot.w, y2: plot.y + plot.h, stroke: C.axis, "stroke-width": 1 }, svg);
      window.Viz.txt(svg, plot.x + plot.w / 2, H - 8, "singular direction index i (sorted)", { anchor: "middle", size: 10.5 });
      var yl = window.Viz.txt(svg, 14, plot.y + plot.h / 2, "normalized σ", { anchor: "middle", size: 10.5 });
      yl.setAttribute("transform", "rotate(-90 14 " + (plot.y + plot.h / 2) + ")");

      function pathOf(sv) {
        var d = "", i;
        for (i = 0; i < sv.length; i++) {
          var px = plot.x + (i / (sv.length - 1)) * plot.w;
          var py = Y(sv[i] / sv[0]);
          d += (i === 0 ? "M" : "L") + px.toFixed(1) + "," + py.toFixed(1);
        }
        return d;
      }
      window.Viz.el("path", { d: pathOf(pre), fill: "none", stroke: C.label, "stroke-width": 1.6, "stroke-dasharray": "5 4", opacity: 0.9 }, svg);
      window.Viz.el("path", { d: pathOf(post), fill: "none", stroke: C.s1, "stroke-width": 2.4, "stroke-linejoin": "round" }, svg);

      /* hover targets: transparent capture rect + moving crosshair */
      var hoverG = window.Viz.el("g", {}, svg);
      var hl = window.Viz.el("line", { x1: 0, x2: 0, y1: plot.y, y2: plot.y + plot.h, stroke: C.axis, "stroke-width": 1, opacity: 0 }, hoverG);
      function idxFromEvent(evt) {
        var rect = svg.getBoundingClientRect();
        var sx = (evt.clientX - rect.left) * (W / rect.width);
        var i = Math.round(((sx - plot.x) / plot.w) * (N - 1));
        return Math.max(0, Math.min(N - 1, i));
      }
      var cap = window.Viz.el("rect", { x: plot.x, y: plot.y, width: plot.w, height: plot.h, fill: "transparent" }, hoverG);
      cap.addEventListener("mousemove", function (evt) {
        var i = idxFromEvent(evt);
        var px = plot.x + (i / (N - 1)) * plot.w;
        hl.setAttribute("x1", px); hl.setAttribute("x2", px);
        hl.setAttribute("opacity", 1);
        window.Viz.tipShow(
          "<span class='tt-t'>direction " + (i + 1) + "</span><br>before σ: " + (pre[i] / pre[0]).toFixed(3) +
          "<br>after " + k + " NS iter: " + (post[i] / post[0]).toFixed(3),
          evt.clientX, evt.clientY);
      });
      cap.addEventListener("mouseleave", function () {
        hl.setAttribute("opacity", 0);
        window.Viz.tipHide();
      });

      var spk = spread(post);
      valEl.textContent = String(k);
      roEl.innerHTML =
        "NS iterations applied: <b>" + k + "</b><br>" +
        "spectral spread σ<sub>max</sub>/σ<sub>min</sub><br>&nbsp;&nbsp;before → after:<br>&nbsp;&nbsp;" +
        spread(pre).toFixed(1) + " → <b>" + spk.toFixed(2) + "</b><br>" +
        "σ range after: " + (post[N - 1] / post[0]).toFixed(3) + " – 1.000<br>" +
        "<span style='color:" + C.blueDeep + "'>every direction moves equally</span>";
    }

    slider.addEventListener("input", function () { draw(parseInt(slider.value, 10)); });
    draw(0);
  }

  /* ================= demo: 2.5x compute efficiency scaling law ================= */

  function initScalingDemo() {
    var svg = document.getElementById("scalingPlot");
    if (!svg) return;

    var W = 680, H = 400, m = { l: 60, r: 24, t: 22, b: 52 };
    var plot = { x: m.l, y: m.t, w: W - m.l - m.r, h: H - m.t - m.b };
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var C = window.Viz.C;

    /* log-log power laws L = a*C^-b, drawn shape only (loss units arbitrary):
       K3 passes through L(1e21) = 2.42 with slope b = 0.085;
       K2 is the SAME law shifted right by exactly 2.5x in C,
       so every loss level costs 2.5x less compute on the blue curve */
    var b3 = 0.085, b2 = b3;
    var L3a = 2.42 * Math.pow(1e21, b3);
    var L2a = L3a * Math.pow(2.5, b2);

    var cMin = 1e21, cMax = 1e25;
    var lMin = 1.0, lMax = 2.75;
    var Lref = 1.55;
    function X(c) { return plot.x + (Math.log10(c) - 21) / 4 * plot.w; }
    function Y(l) { return plot.y + (l - lMin) / (lMax - lMin) * plot.h; }

    /* grid + y axis labels (linear loss) */
    window.Viz.niceTicks(lMin, lMax, 5).forEach(function (v) {
      window.Viz.el("line", { x1: plot.x, x2: plot.x + plot.w, y1: Y(v), y2: Y(v), stroke: C.grid, "stroke-width": 1 }, svg);
      window.Viz.txt(svg, plot.x - 8, Y(v) + 3.5, v.toFixed(2), { anchor: "end", size: 10 });
    });
    [21, 22, 23, 24, 25].forEach(function (e) {
      window.Viz.txt(svg, X(Math.pow(10, e)), plot.y + plot.h + 18, "10^" + e, { anchor: "middle", size: 10 });
    });
    window.Viz.el("line", { x1: plot.x, y1: plot.y, x2: plot.x, y2: plot.y + plot.h, stroke: C.axis, "stroke-width": 1 }, svg);
    window.Viz.el("line", { x1: plot.x, y1: plot.y + plot.h, x2: plot.x + plot.w, y2: plot.y + plot.h, stroke: C.axis, "stroke-width": 1 }, svg);
    window.Viz.txt(svg, plot.x + plot.w / 2, H - 8, "training compute (FLOPs, log scale)", { anchor: "middle", size: 10.5 });
    var yl = window.Viz.txt(svg, 16, plot.y + plot.h / 2, "validation loss (OOD held-out)", { anchor: "middle", size: 10.5 });
    yl.setAttribute("transform", "rotate(-90 16 " + (plot.y + plot.h / 2) + ")");

    function curvePath(a, b) {
      var d = "", steps = 120, i;
      for (i = 0; i <= steps; i++) {
        var lc = 21 + (i / steps) * 4;
        var cc = Math.pow(10, lc);
        var ll = a * Math.pow(cc, -b);
        d += (i === 0 ? "M" : "L") + X(cc).toFixed(1) + "," + Y(ll).toFixed(1);
      }
      return d;
    }
    window.Viz.el("path", { d: curvePath(L2a, b2), fill: "none", stroke: C.label, "stroke-width": 2 }, svg);
    window.Viz.el("path", { d: curvePath(L3a, b3), fill: "none", stroke: C.s1, "stroke-width": 2.4 }, svg);

    /* direct labels near line ends */
    window.Viz.txt(svg, X(cMax) - 6, Y(L3a * Math.pow(cMax, -b3)) - 8, "Kimi K3", { anchor: "end", size: 11.5, fill: C.s1, weight: 700 });
    window.Viz.txt(svg, X(cMax) - 6, Y(L2a * Math.pow(cMax, -b2)) - 8, "Kimi K2 recipe", { anchor: "end", size: 11.5, fill: C.label });

    /* fixed dashed loss line + double arrow showing the 2.5x compute gap */
    window.Viz.el("line", { x1: plot.x, x2: plot.x + plot.w, y1: Y(Lref), y2: Y(Lref), stroke: C.s3, "stroke-width": 1.3, "stroke-dasharray": "6 4" }, svg);
    var c3 = Math.pow(Lref / L3a, -1 / b3);
    var c2 = Math.pow(Lref / L2a, -1 / b2);
    window.Viz.txt(svg, plot.x + 6, Y(Lref) - 6, "target validation loss " + Lref.toFixed(2), { size: 10, fill: C.amberDeep });
    var ax1 = X(c3), ax2 = X(c2), ay = Y(Lref);
    window.Viz.el("line", { x1: ax1, y1: ay, x2: ax2, y2: ay, stroke: C.s5, "stroke-width": 1.6 }, svg);
    [[ax1, 1], [ax2, -1]].forEach(function (pt) {
      var dir = pt[1], xx = pt[0];
      window.Viz.el("path", { d: "M" + xx + "," + ay + " L" + (xx + 7 * dir) + "," + (ay - 4) + " L" + (xx + 7 * dir) + "," + (ay + 4) + " z", fill: C.s5 }, svg);
    });
    window.Viz.txt(svg, (ax1 + ax2) / 2, ay + 16, "same loss · 2.5× less compute", { anchor: "middle", size: 11, fill: C.bad, weight: 700 });
    [c3, c2].forEach(function (cc) {
      window.Viz.el("circle", { cx: X(cc), cy: ay, r: 4, fill: "#fff", stroke: C.s5, "stroke-width": 2 }, svg);
    });

    /* crosshair tooltip */
    var cross = window.Viz.el("line", { x1: 0, x2: 0, y1: plot.y, y2: plot.y + plot.h, stroke: C.axis, "stroke-width": 1, opacity: 0 }, svg);
    var cap = window.Viz.el("rect", { x: plot.x, y: plot.y, width: plot.w, height: plot.h, fill: "transparent" }, svg);
    cap.addEventListener("mousemove", function (evt) {
      var rect = svg.getBoundingClientRect();
      var sx = (evt.clientX - rect.left) * (W / rect.width);
      var lg = 21 + ((sx - plot.x) / plot.w) * 4;
      lg = Math.max(21, Math.min(25, lg));
      var cc = Math.pow(10, lg);
      var l3 = L3a * Math.pow(cc, -b3), l2 = L2a * Math.pow(cc, -b2);
      cross.setAttribute("x1", X(cc)); cross.setAttribute("x2", X(cc));
      cross.setAttribute("opacity", 1);
      window.Viz.tipShow(
        "<span class='tt-t'>C = 10^" + lg.toFixed(2) + " FLOPs</span><br>K3 loss: <b>" + l3.toFixed(3) + "</b><br>K2 loss: " + l2.toFixed(3),
        evt.clientX, evt.clientY);
    });
    cap.addEventListener("mouseleave", function () {
      cross.setAttribute("opacity", 0);
      window.Viz.tipHide();
    });
  }

  /* ================= boot ================= */

  function init() {
    initMuonDemo();
    initScalingDemo();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
