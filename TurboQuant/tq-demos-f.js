/* tq-demos-f.js — demos for CH 10 (demo-bounds) and CH 11 (demo-niah).
   Vanilla JS + SVG built with window.Viz helpers. No libraries, no fetch.
   Chrome palette (viz.js): grid #e1e0d9 · axis #c3c2b7 · labels #898781 10px JetBrains Mono.

   DOM ids used here (must exist in fragments/ch10-11.html):
     demo-bounds / boundsSvg / boundsB / boundsBVal / boundsReadout
     demo-niah   / niahSvg   / niahReadout                                     */
(function () {
  "use strict";
  if (window.__tqDemosF) return;               /* init guard */
  window.__tqDemosF = true;

  var C = {
    s1: "#2a78d6", amber: "#eda100", amberDeep: "#9a6700",
    grey: "#898781", grid: "#e1e0d9", axis: "#c3c2b7",
    ink: "#16213c", ink2: "#45526e", ink3: "#78829a",
    surface: "#fcfcfb", full: "#a7a59d"
  };
  var V = null; /* resolved at boot */

  function l10(v) { return Math.log(v) / Math.LN10; }
  function fmt(v) {
    if (Math.abs(v) >= 0.001) return String(parseFloat(v.toFixed(4)));
    return v.toExponential(2);
  }
  /* muted text needs to stay legible where it crosses hairline curves */
  function halo(t) {
    t.setAttribute("paint-order", "stroke");
    t.setAttribute("stroke", C.surface);
    t.setAttribute("stroke-width", "3");
    return t;
  }
  function hoverTarget(node, html, onEnter, onLeave) {
    node.style.cursor = "crosshair";
    node.addEventListener("mousemove", function (e) {
      V.tipShow(html, e.clientX, e.clientY);
      if (onEnter) onEnter();
    });
    node.addEventListener("mouseleave", function () {
      V.tipHide();
      if (onLeave) onLeave();
    });
  }

  /* ============================================================
     CH 10 · demo-bounds — the proven distortion envelope
     Two stacked mini-panels (MSE top, inner product bottom), each
     ONE log-scale y axis; x = bit-width b = 1..5.
     ============================================================ */
  function initBounds() {
    var svg = document.getElementById("boundsSvg");
    if (!svg || svg.getAttribute("data-built")) return;
    svg.setAttribute("data-built", "1");
    svg.setAttribute("viewBox", "0 0 640 420");

    var PX = 64, PW = 552;
    var BITS = [1, 2, 3, 4, 5];
    var K = Math.sqrt(3) * Math.PI / 2;        /* ≈ 2.7207 — Theorem 1 (MSE) */
    var K2 = Math.sqrt(3) * Math.PI * Math.PI; /* ≈ 17.095 — Theorem 2 general-b (IP) */
    var DIM = 1536;

    var panels = [
      {
        title: "MSE  ·  reconstruction distortion",
        top: 30, h: 140,
        minL: l10(5e-4), maxL: l10(1.25),
        decTicks: [-3, -2, -1, 0],
        lowerAt: function (b) { return Math.pow(4, -b); },
        upperAt: function (b) { return K * Math.pow(4, -b); },
        exact: [0.36, 0.117, 0.03, 0.009],
        loTag: "4^-b", upTag: "(√3π/2)·4^-b",
        metric: "MSE"
      },
      {
        title: "Inner product  ·  d = 1536",
        top: 236, h: 140,
        minL: l10(4e-7), maxL: l10(4e-3),
        decTicks: [-6, -5, -4, -3],
        lowerAt: function (b) { return Math.pow(4, -b) / DIM; },
        upperAt: function (b) { return K2 * Math.pow(4, -b) / DIM; },
        exact: [1.57 / DIM, 0.56 / DIM, 0.18 / DIM, 0.047 / DIM],
        loTag: "4^-b/1536", upTag: "(√3π²)·4^-b/1536",
        metric: "Inner product"
      }
    ];

    var readout = document.getElementById("boundsReadout");
    var bVal = document.getElementById("boundsBVal");
    var seg = document.getElementById("boundsB");
    var current = 2;

    panels.forEach(function (p) {
      var bot = p.top + p.h;
      var span = p.maxL - p.minL;
      function Y(v) { return p.top + (p.maxL - l10(v)) / span * p.h; }
      function X(b) { return PX + (b - 1) / 4 * PW; }
      p.Y = Y; p.X = X;

      /* selection band (kept behind everything else) */
      p.band = V.el("rect", {
        x: X(current) - PW / 8, y: p.top, width: PW / 4, height: p.h,
        fill: "rgba(42,120,214,.06)"
      }, svg);

      /* vertical grid at each bit-width + x tick labels */
      BITS.forEach(function (b) {
        V.el("line", { x1: X(b), x2: X(b), y1: p.top, y2: bot, stroke: C.grid, "stroke-width": 1 }, svg);
        V.txt(svg, X(b), bot + 16, String(b), { anchor: "middle", size: 10 });
      });
      /* decade grid + y tick labels (log scale) */
      p.decTicks.forEach(function (d) {
        var y = Y(Math.pow(10, d));
        V.el("line", { x1: PX, x2: PX + PW, y1: y, y2: y, stroke: C.grid, "stroke-width": 1 }, svg);
        V.txt(svg, PX - 8, y + 3.5, "1e" + d, { anchor: "end", size: 10 });
      });
      /* frame: one y axis + baseline per panel */
      V.el("line", { x1: PX, x2: PX, y1: p.top, y2: bot, stroke: C.axis, "stroke-width": 1 }, svg);
      V.el("line", { x1: PX, x2: PX + PW, y1: bot, y2: bot, stroke: C.axis, "stroke-width": 1 }, svg);
      V.txt(svg, PX + 4, p.top - 8, p.title, { size: 11, fill: C.ink2, weight: 600 });

      /* lower bound — grey dashed */
      var ptsL = BITS.map(function (b) { return X(b) + "," + Y(p.lowerAt(b)); }).join(" ");
      V.el("polyline", { points: ptsL, fill: "none", stroke: C.grey, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
      /* upper bound — blue solid */
      var ptsU = BITS.map(function (b) { return X(b) + "," + Y(p.upperAt(b)); }).join(" ");
      V.el("polyline", { points: ptsU, fill: "none", stroke: C.s1, "stroke-width": 2 }, svg);
      /* exact refined small-b constants — amber markers at b = 1..4 */
      p.exact.forEach(function (v, i) {
        V.el("circle", { cx: X(i + 1), cy: Y(v), r: 4.5, fill: C.amber, stroke: C.surface, "stroke-width": 1.5 }, svg);
      });

      /* direct labels on the curves */
      halo(V.txt(svg, X(2.4), Y(p.upperAt(2.4)) - 7, "upper bound", { anchor: "middle", size: 10, fill: C.s1, weight: 600 }));
      halo(V.txt(svg, X(2.4), Y(p.lowerAt(2.4)) + 16, "lower bound", { anchor: "middle", size: 10, fill: C.grey, weight: 600 }));
      var exY = Y(p.exact[1]);
      halo(V.txt(svg, X(2) - 10, exY + (p.metric === "MSE" ? 3.5 : -8), "exact small-b", { anchor: "end", size: 10, fill: C.amberDeep, weight: 600 }));

      /* hover targets: every bound point + every exact marker */
      BITS.forEach(function (b) {
        hoverTarget(V.el("circle", { cx: X(b), cy: Y(p.lowerAt(b)), r: 9, fill: "transparent" }, svg),
          '<span class="tt-t">Lower bound · the floor</span><br>' + p.metric + ', b = ' + b +
          ' · ' + p.loTag.replace("b", String(b)) + ' = ' + fmt(p.lowerAt(b)));
        hoverTarget(V.el("circle", { cx: X(b), cy: Y(p.upperAt(b)), r: 9, fill: "transparent" }, svg),
          '<span class="tt-t">TurboQuant guarantee</span><br>' + p.metric + ', b = ' + b +
          ' · ' + p.upTag.replace("b", String(b)) + ' = ' + fmt(p.upperAt(b)));
      });
      p.exact.forEach(function (v, i) {
        hoverTarget(V.el("circle", { cx: X(i + 1), cy: Y(v), r: 9, fill: "transparent" }, svg),
          '<span class="tt-t">Exact small-b constant</span><br>' + p.metric + ', b = ' + (i + 1) +
          ' · solved from Eq. (4) = ' + fmt(v));
      });
    });

    function show(b) {
      current = b;
      if (bVal) bVal.textContent = "b = " + b;
      if (seg) {
        Array.prototype.forEach.call(seg.querySelectorAll("button"), function (btn) {
          btn.classList.toggle("on", btn.getAttribute("data-b") === String(b));
        });
      }
      panels.forEach(function (p) {
        p.band.setAttribute("x", p.X(b) - PW / 8);
      });
      if (readout) {
        var m = panels[0], ip = panels[1];
        readout.innerHTML =
          '<b>Proven envelope at b = ' + b + '</b><br>' +
          'MSE&nbsp;&nbsp;<b>' + fmt(m.lowerAt(b)) + '</b> … <b>' + fmt(m.upperAt(b)) + '</b>' +
          '&nbsp;· exact ' + (b <= 4 ? fmt(m.exact[b - 1]) : '—') + '<br>' +
          'IP&nbsp;&nbsp;&nbsp;<b>' + fmt(ip.lowerAt(b)) + '</b> … <b>' + fmt(ip.upperAt(b)) + '</b>' +
          '&nbsp;· exact ' + (b <= 4 ? fmt(ip.exact[b - 1]) : '—');
      }
    }
    if (seg) {
      Array.prototype.forEach.call(seg.querySelectorAll("button"), function (btn) {
        btn.addEventListener("click", function () { show(parseInt(btn.getAttribute("data-b"), 10)); });
      });
    }
    show(2);
  }

  /* ============================================================
     CH 11 · demo-niah — Needle-In-A-Haystack recall, six methods
     Horizontal bars sorted ascending, ONE x axis 0..1, dashed
     guide at the full-precision score 0.997.
     ============================================================ */
  function initNiah() {
    var svg = document.getElementById("niahSvg");
    if (!svg || svg.getAttribute("data-built")) return;
    svg.setAttribute("data-built", "1");
    svg.setAttribute("viewBox", "0 0 640 300");

    var readout = document.getElementById("niahReadout");
    var DEFAULT_TIP =
      '<b>TurboQuant</b> 0.997 — identical recall to the uncompressed cache<br>while storing at most 25% of it. Hover a bar for detail.';

    var rows = [
      { n: "SnapKV",       v: 0.858, k: "token eviction" },
      { n: "PyramidKV",    v: 0.895, k: "token eviction" },
      { n: "KIVI",         v: 0.981, k: "scalar quantization, no formal guarantee" },
      { n: "PolarQuant",   v: 0.995, k: "quantization with theoretical guarantee" },
      { n: "Full-Precision", v: 0.997, k: "uncompressed 16-bit cache", full: true },
      { n: "TurboQuant",   v: 0.997, k: "quantization with theoretical guarantee", ours: true }
    ];
    var X0 = 142, X1 = 572, TOP = 30, RH = 35, BH = 21;
    var AX = TOP + rows.length * RH + 4;
    function X(v) { return X0 + v * (X1 - X0); }

    function setReadout(html) { if (readout) readout.innerHTML = html; }

    /* grid + ticks (single shared x scale) */
    [0, 0.25, 0.5, 0.75, 1].forEach(function (t) {
      V.el("line", { x1: X(t), x2: X(t), y1: TOP - 4, y2: AX, stroke: C.grid, "stroke-width": 1 }, svg);
      V.txt(svg, X(t), AX + 18, String(t), { anchor: "middle", size: 10 });
    });
    V.el("line", { x1: X0, x2: X1, y1: AX, y2: AX, stroke: C.axis, "stroke-width": 1.5 }, svg);
    V.txt(svg, (X0 + X1) / 2, AX + 36, "average recall score (0–1)", { anchor: "middle", size: 10 });

    /* full-precision guide */
    V.el("line", { x1: X(0.997), x2: X(0.997), y1: TOP - 6, y2: AX, stroke: C.full, "stroke-width": 1.5, "stroke-dasharray": "4 4" }, svg);
    V.txt(svg, X(0.997) - 5, TOP - 12, "full precision", { anchor: "end", size: 10, fill: C.ink3 });

    rows.forEach(function (r, i) {
      var y = TOP + i * RH;
      V.txt(svg, X0 - 10, y + BH / 2 + 3.5, r.n, { anchor: "end", size: 10, fill: (r.ours || r.full) ? C.ink : C.ink2, weight: r.ours ? 700 : 400 });
      V.el("rect", {
        x: X0, y: y, width: X(r.v) - X0, height: BH, rx: 3,
        fill: r.full ? C.full : C.s1,
        opacity: (r.ours || r.full) ? 1 : 0.45
      }, svg);
      V.txt(svg, X(r.v) + 6, y + BH / 2 + 3.5, r.v.toFixed(3), { size: 10, fill: C.ink, weight: r.ours ? 700 : 400 });
      if (r.ours) {
        V.txt(svg, X0 + 8, y + BH / 2 + 3.5, ">4× compressed · identical recall", { size: 10, fill: "#ffffff", weight: 700 });
      }

      var detail;
      if (r.ours) {
        detail = '<b>' + r.n + '</b> · recall ' + r.v.toFixed(3) + '<br>identical to full precision at &gt;4× compression';
      } else if (r.full) {
        detail = '<b>' + r.n + '</b> · recall ' + r.v.toFixed(3) + '<br>the uncompressed baseline every method chases';
      } else {
        detail = '<b>' + r.n + '</b> · recall ' + r.v.toFixed(3) + '<br>' + r.k +
                 '<br>gap to full precision: ' + (r.v - 0.997).toFixed(3);
      }
      var tip = '<span class="tt-t">' + r.k.charAt(0).toUpperCase() + r.k.slice(1) + '</span><br>' + detail;
      var hit = V.el("rect", { x: X0, y: y - 6, width: X1 - X0, height: BH + 12, fill: "transparent" }, svg);
      hoverTarget(hit, tip, function () { setReadout(detail); }, function () { setReadout(DEFAULT_TIP); });
    });

    setReadout(DEFAULT_TIP);
  }

  /* ---------- boot ---------- */
  function boot() {
    V = window.Viz;
    if (!V || typeof V.el !== "function") return;   /* viz.js must load first */
    try { initBounds(); } catch (e) { /* one demo failing must not kill the other */ }
    try { initNiah(); } catch (e) { /* noop */ }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
