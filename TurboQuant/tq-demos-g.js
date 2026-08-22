/* tq-demos-g.js — demo-idextime: Table 2 indexing times, grouped horizontal bars on a log axis (CH12) */
(function () {
  "use strict";

  var booted = false;

  /* Exact Table 2 values — quantization (indexing) seconds, 4-bit, 100K points */
  var GROUPS = [
    { label: "GloVe · d = 200",       tq: 0.0007, pq: 37.04,  rq: 597.25 },
    { label: "OpenAI3 · d = 1536",    tq: 0.0013, pq: 239.75, rq: 2267.59 },
    { label: "OpenAI3 · d = 3072",    tq: 0.0021, pq: 494.42, rq: 3957.19 }
  ];
  /* draw order within each group: longest bar first, TurboQuant lands on the axis */
  var SERIES = [
    { key: "rq", name: "RabitQ",        color: "#e34948", insideFill: "#ffffff" },
    { key: "pq", name: "PQ · k-means",  color: "#eda100", insideFill: "#241a00" }, /* dark relief on amber */
    { key: "tq", name: "TurboQuant",    color: "#2a78d6", insideFill: "#ffffff" }
  ];
  var LG_MIN = -4, LG_MAX = 4; /* domain 1e-4 .. 1e4 seconds */
  var DECADES = ["0.0001 s", "0.001 s", "0.01 s", "0.1 s", "1 s", "10 s", "100 s", "1000 s", "10000 s"];

  function lg(v) { return Math.LOG10E * Math.log(v); }

  function human(v) {
    if (v >= 3600) return (v / 3600).toFixed(1) + " hours";
    if (v >= 60) return (v / 60).toFixed(1) + " min";
    if (v >= 1) return v.toFixed(2) + " s";
    if (v >= 1e-3) return (v * 1e3).toFixed(2) + " ms";
    return (v * 1e6).toFixed(0) + " µs";
  }
  function commas(n) {
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function boot() {
    if (booted) return;
    booted = true;
    var host = document.querySelector("#demo-idextime .stage");
    if (!host || !window.Viz || !window.Viz.el) return;
    var V = window.Viz;
    var C = V.C;

    var W = 960, plotX = 96, plotW = 816;
    var barH = 17, labelH = 20, rowStep = 23, groupGap = 18;

    /* ---- layout pass ---- */
    var items = [], gy = 46;
    GROUPS.forEach(function (g, gi) {
      items.push({ kind: "label", y: gy, g: g, gi: gi });
      gy += labelH;
      SERIES.forEach(function (s) {
        items.push({ kind: "bar", y: gy, g: g, gi: gi, s: s });
        gy += rowStep;
      });
      gy += groupGap;
    });
    var yTop = 40, yBot = gy - groupGap;
    var H = yBot + 44;

    /* ---- svg scaffold ---- */
    var svg = V.el("svg", {
      viewBox: "0 0 " + W + " " + H,
      "class": "plot",
      role: "img",
      "aria-label": "Grouped horizontal bar chart of Table 2 indexing times on a logarithmic scale"
    });
    svg.style.width = "100%";
    host.appendChild(svg);

    /* legend (top right) — order matches brief color list */
    var LEG = [
      { name: "TurboQuant",   color: "#2a78d6", x: 480 },
      { name: "PQ · k-means", color: "#eda100", x: 620 },
      { name: "RabitQ",       color: "#e34948", x: 770 }
    ];
    LEG.forEach(function (k) {
      V.el("rect", { x: k.x, y: 10, width: 12, height: 12, rx: 3, fill: k.color }, svg);
      V.txt(svg, k.x + 17, 20, k.name, { size: 11, fill: C.ink2 });
    });

    /* decade gridlines + labels — the ONE log axis */
    for (var i = 0; i <= LG_MAX - LG_MIN; i++) {
      var gx = plotX + (i / (LG_MAX - LG_MIN)) * plotW;
      V.el("line", { x1: gx, x2: gx, y1: yTop, y2: yBot, stroke: C.grid, "stroke-width": 1 }, svg);
      V.txt(svg, gx, yBot + 17, DECADES[i], {
        size: 10,
        fill: C.label,
        anchor: i === 0 ? "start" : (i === LG_MAX - LG_MIN ? "end" : "middle")
      });
    }
    /* baseline */
    V.el("line", { x1: plotX, x2: plotX + plotW, y1: yBot, y2: yBot, stroke: C.axis, "stroke-width": 1 }, svg);

    /* ---- bars ---- */
    items.forEach(function (it) {
      if (it.kind === "label") {
        V.txt(svg, plotX, it.y + 11, it.g.label, { size: 11, fill: C.ink2, weight: 700 });
        return;
      }
      var v = it.g[it.s.key];
      var frac = (lg(v) - LG_MIN) / (LG_MAX - LG_MIN);
      var bw = Math.max(2, frac * plotW);
      var rect = V.el("rect", {
        x: plotX, y: it.y, width: bw, height: barH, rx: 3,
        fill: it.s.color, "fill-opacity": 0.92
      }, svg);

      /* direct value label — exact Table 2 number on every bar */
      var midY = it.y + barH / 2 + 3.5;
      if (bw > plotW - 90) {
        V.txt(svg, plotX + bw - 8, midY, v + " s", { size: 11, fill: it.s.insideFill, anchor: "end", weight: 700 });
      } else {
        V.txt(svg, plotX + bw + 8, midY, v + " s", { size: 11, fill: C.ink2, weight: 700 });
      }

      /* annotation beside the first TurboQuant bar */
      if (it.gi === 0 && it.s.key === "tq") {
        V.el("line", {
          x1: plotX + bw + 74, x2: plotX + 320, y1: midY - 3.5, y2: midY - 3.5,
          stroke: C.axis, "stroke-width": 1, "stroke-dasharray": "2 3"
        }, svg);
        V.txt(svg, plotX + 328, midY, "rotation + lookup — nothing to train", {
          size: 10.5, fill: C.blueDeep, weight: 700
        });
      }

      /* full-row hover hit area */
      var hit = V.el("rect", {
        x: plotX, y: it.y - 2, width: plotW, height: barH + 4,
        fill: "transparent", style: "cursor:pointer"
      }, svg);

      function over(e) {
        rect.setAttribute("stroke", C.ink);
        rect.setAttribute("stroke-width", 1.5);
        rect.setAttribute("fill-opacity", 1);
        var html = '<span class="tt-t">' + it.s.name + '</span> · ' + it.g.label +
          '<br>indexing: <b>' + v + ' s</b> (' + human(v) + ')';
        if (it.s.key === "tq") {
          html += '<br><b>one rotation + LUT pass</b> — nothing trained';
        } else {
          html += '<br>TurboQuant same index: ' + it.g.tq + ' s → <b>' +
            commas(v / it.g.tq) + '×</b> slower';
        }
        V.tipShow(html, e.clientX, e.clientY);
      }
      function out() {
        rect.removeAttribute("stroke");
        rect.removeAttribute("stroke-width");
        rect.setAttribute("fill-opacity", 0.92);
        V.tipHide();
      }
      hit.addEventListener("mousemove", over);
      hit.addEventListener("mouseenter", over);
      hit.addEventListener("mouseleave", out);
    });

    /* footnote */
    V.txt(svg, plotX, H - 8,
      "Table 2 · index-build time, seconds, LOG scale · 4-bit · 100,000 vectors · one NVIDIA A100",
      { size: 9.5, fill: C.label });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
