/* tq-demos-e.js — demo-frontier (CH09)
   Semilog distortion-frontier chart: Shannon lower bound 4^-b vs TurboQuant
   guarantee (sqrt(3)pi/2)*4^-b, plus exact Lloyd-Max values at small b.
   Vanilla SVG via shared Viz helpers; no libraries, no fetch. */
(function () {
  "use strict";

  if (window.__tqDemosELoaded) return;
  window.__tqDemosELoaded = true;

  var KAPPA = Math.sqrt(3) * Math.PI / 2;   /* resolved constant: sqrt(3)pi/2 ~= 2.7207 */
  var BMAX = 8;
  var EXACT = { 1: 0.36, 2: 0.117, 3: 0.03, 4: 0.009 };   /* Lloyd-Max numerics, CH04 */

  function lb(b) { return Math.pow(4, -b); }
  function ub(b) { return KAPPA * Math.pow(4, -b); }

  function fnum(v) {
    if (v >= 0.001) return Number(v.toPrecision(3)).toString();
    return v.toExponential(2);
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  }

  function frontier() {
    var stage = document.querySelector("#demo-frontier .stage");
    if (!stage || !window.Viz || stage.firstChild) return;

    var C = Viz.C;
    var W = 920, H = 430, L = 74, R = 28, T = 44, BOT = 52;
    var pw = W - L - R, ph = H - T - BOT;

    var svg = Viz.el("svg", {
      viewBox: "0 0 " + W + " " + H,
      "class": "plot",
      role: "img",
      "aria-label": "Semilog chart of worst-case MSE distortion versus bit-width: Shannon lower bound 4 to the minus b, TurboQuant upper bound 2.72 times higher, exact small-bit values in between"
    });
    stage.appendChild(svg);

    function X(b) { return L + ((b - 0.5) / BMAX) * pw; }
    function Y(v) {
      var lg = Math.log(v) / Math.LN10;           /* domain fixed: 1e-5 .. 1 */
      return T + ph * (1 - (lg + 5) / 5);
    }
    function bFromPx(px) {
      var b = 0.5 + ((px - L) / pw) * BMAX;
      return Math.max(1, Math.min(BMAX, Math.round(b)));
    }

    /* ---- chrome: title ---- */
    Viz.txt(svg, L, 26, "worst-case MSE distortion vs bit-width (unit vectors, log scale)",
      { size: 11, fill: C.ink2 });

    /* ---- gridlines + y labels (single y-axis) ---- */
    var decades = [
      { v: 1e0, t: "1" }, { v: 1e-1, t: "0.1" }, { v: 1e-2, t: "0.01" },
      { v: 1e-3, t: "0.001" }, { v: 1e-4, t: "0.0001" }, { v: 1e-5, t: "0.00001" }
    ];
    decades.forEach(function (d) {
      var py = Y(d.v);
      Viz.el("line", { x1: L, x2: L + pw, y1: py, y2: py, stroke: C.grid, "stroke-width": 1 }, svg);
      Viz.txt(svg, L - 8, py + 3.5, d.t, { anchor: "end", size: 10, fill: C.label });
    });

    /* ---- x ticks ---- */
    var b;
    for (b = 1; b <= BMAX; b++) {
      Viz.el("line", { x1: X(b), x2: X(b), y1: T + ph, y2: T + ph + 5, stroke: C.axis, "stroke-width": 1 }, svg);
      Viz.txt(svg, X(b), T + ph + 19, String(b), { anchor: "middle", size: 10, fill: C.label });
    }
    Viz.txt(svg, L + pw / 2, H - 8, "bit-width b (bits per coordinate)", { anchor: "middle", size: 10, fill: C.label });

    /* ---- axes ---- */
    Viz.el("line", { x1: L, x2: L + pw, y1: T + ph, y2: T + ph, stroke: C.axis, "stroke-width": 1 }, svg);
    Viz.el("line", { x1: L, x2: L, y1: T, y2: T + ph, stroke: C.axis, "stroke-width": 1 }, svg);

    /* ---- shaded band between the two curves ---- */
    var pts = [], i, bb;
    for (bb = 1; bb <= BMAX; bb++) pts.push(X(bb) + "," + Y(ub(bb)));
    for (bb = BMAX; bb >= 1; bb--) pts.push(X(bb) + "," + Y(lb(bb)));
    Viz.el("polygon", { points: pts.join(" "), fill: C.s1, opacity: 0.08 }, svg);

    /* ---- the two curves ---- */
    function curvePath(f) {
      var d = "", k;
      for (k = 1; k <= BMAX; k++) d += (k === 1 ? "M" : "L") + X(k) + " " + Y(f(k)) + " ";
      return d;
    }
    Viz.el("path", { d: curvePath(lb), fill: "none", stroke: C.label, "stroke-width": 1.6, "stroke-dasharray": "6 5" }, svg);
    Viz.el("path", { d: curvePath(ub), fill: "none", stroke: C.s1, "stroke-width": 2 }, svg);

    /* ---- annotations: double arrows ---- */
    function vArrow(x, y1, y2, color) {
      Viz.el("line", { x1: x, x2: x, y1: y1, y2: y2, stroke: color, "stroke-width": 1.4 }, svg);
      Viz.el("path", { d: "M " + x + " " + y1 + " l -4 7 l 8 0 z", fill: color }, svg);
      Viz.el("path", { d: "M " + x + " " + y2 + " l -4 -7 l 8 0 z", fill: color }, svg);
    }
    /* 1.45x at b=1 : exact 0.36 vs floor 0.25 */
    vArrow(X(1) - 26, Y(EXACT[1]), Y(lb(1)), C.amberDeep);
    Viz.txt(svg, X(1) - 32, (Y(EXACT[1]) + Y(lb(1))) / 2 + 4, "1.45×",
      { anchor: "end", size: 10, fill: C.amberDeep, weight: 700 });
    /* 2.72x forever at b=6 : gap between the curves */
    vArrow(X(6), Y(ub(6)), Y(lb(6)), C.blueDeep);
    Viz.txt(svg, X(6) + 12, Y(ub(6)) - 8, "≤ 2.72× forever",
      { anchor: "start", size: 11, fill: C.blueDeep, weight: 700 });

    /* ---- exact small-b points + value labels ---- */
    Object.keys(EXACT).forEach(function (k) {
      var kb = +k;
      var cx = X(kb), cy = Y(EXACT[kb]);
      var dot = Viz.el("circle", { cx: cx, cy: cy, r: 4.5, fill: C.s3, stroke: "#ffffff", "stroke-width": 1.5, cursor: "default" }, svg);
      Viz.txt(svg, cx - 10, cy + 3.5, fnum(EXACT[kb]), { anchor: "end", size: 10, fill: C.amberDeep, weight: 700 });
      var hit = Viz.el("circle", { cx: cx, cy: cy, r: 12, fill: "transparent", "pointer-events": "all" }, svg);
      function tip(ev) {
        var fl = lb(kb), ratio = EXACT[kb] / fl;
        showTip("<span class=\"tt-t\">TurboQuant exact (Lloyd–Max)</span><br>" +
          "b = " + kb + " · D<sub>mse</sub> ≈ " + fnum(EXACT[kb]) +
          "<br>floor 4^-" + kb + " = " + fnum(fl) +
          "<br>gap to floor: <b>" + ratio.toFixed(2) + "×</b>", ev);
      }
      hit.addEventListener("pointermove", tip);
      hit.addEventListener("pointerdown", tip);
      hit.addEventListener("pointerleave", Viz.tipHide);
      dot.addEventListener("pointermove", tip);
      dot.addEventListener("pointerleave", Viz.tipHide);
    });

    /* ---- direct labels near the right ends of the curves ---- */
    Viz.txt(svg, 620, 170, "TurboQuant guarantee", { anchor: "end", size: 11, fill: C.blueDeep, weight: 700 });
    Viz.txt(svg, 620, 185, "(√3π/2)·4^-b", { anchor: "end", size: 10, fill: C.blueDeep });
    Viz.txt(svg, 620, 312, "Shannon lower bound", { anchor: "end", size: 11, fill: C.ink2, weight: 700 });
    Viz.txt(svg, 620, 326, "4^-b", { anchor: "end", size: 10, fill: C.label });

    /* ---- legend (top-right, empty quadrant) ---- */
    var LX = 632, LY = 48, LW = 254, LH = 84;
    Viz.el("rect", { x: LX, y: LY, width: LW, height: LH, rx: 8, fill: C.surface, stroke: C.grid }, svg);
    Viz.el("line", { x1: LX + 14, x2: LX + 38, y1: LY + 20, y2: LY + 20, stroke: C.label, "stroke-width": 1.6, "stroke-dasharray": "6 5" }, svg);
    Viz.txt(svg, LX + 48, LY + 23, "Shannon lower bound", { size: 10.5, fill: C.ink2 });
    Viz.txt(svg, LX + 48, LY + 35, "4^-b  (nobody beats this)", { size: 9.5, fill: C.label });
    Viz.el("line", { x1: LX + 14, x2: LX + 38, y1: LY + 50, y2: LY + 50, stroke: C.s1, "stroke-width": 2 }, svg);
    Viz.txt(svg, LX + 48, LY + 53, "TurboQuant guarantee", { size: 10.5, fill: C.ink2 });
    Viz.txt(svg, LX + 48, LY + 65, "(√3π/2)·4^-b ≈ 2.72·4^-b", { size: 9.5, fill: C.label });
    Viz.el("circle", { cx: LX + 26, cy: LY + 76, r: 4.5, fill: C.s3, stroke: "#ffffff", "stroke-width": 1.5 }, svg);
    Viz.txt(svg, LX + 48, LY + 79, "exact Lloyd–Max, b ≤ 4", { size: 10.5, fill: C.ink2 });

    /* ---- hover targets for the two curves ---- */
    function curveHit(f, name, colorKey, formula) {
      var p = Viz.el("path", {
        d: curvePath(f), fill: "none", stroke: "transparent",
        "stroke-width": 18, "pointer-events": "stroke"
      }, svg);
      p.addEventListener("pointermove", function (ev) {
        var rect = svg.getBoundingClientRect();
        var scale = W / rect.width;
        var px = (ev.clientX - rect.left) * scale;
        var k = bFromPx(px);
        var v = f(k);
        showTip("<span class=\"tt-t\">" + name + "</span><br>b = " + k + " · " + formula(k) +
          " = " + fnum(v) + "<br>" + colorKey, ev);
      });
      p.addEventListener("pointerleave", Viz.tipHide);
    }
    curveHit(lb, "Shannon lower bound", "holds for every quantizer that exists", function (k) { return "4^-" + k; });
    curveHit(ub, "TurboQuant guarantee", "Theorem 1 · gap to floor: 2.72× at every b", function (k) { return "(√3π/2)·4^-" + k; });

    function showTip(html, ev) {
      Viz.tipShow(html, ev.clientX, ev.clientY);
    }
  }

  function boot() { frontier(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
