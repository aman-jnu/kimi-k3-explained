/* viz.js — shared chart chrome for all demos (dataviz-skill compliant).
   Validated categorical palette (light surface #fcfcfb):
   slot1 blue #2a78d6 · slot2 aqua #1baf7a · slot3 yellow #eda100 ·
   slot4 violet #4a3aa7 · slot5 red #e34948 */
(function () {
  "use strict";
  var tipEl = null;
  function ensureTip() {
    if (!tipEl) tipEl = document.getElementById("chartTip");
    return tipEl;
  }
  window.Viz = {
    C: {
      s1: "#2a78d6", s2: "#1baf7a", s3: "#eda100", s4: "#4a3aa7", s5: "#e34948",
      grid: "#e1e0d9", axis: "#c3c2b7", label: "#898781",
      ink: "#16213c", ink2: "#45526e", amberDeep: "#9a6700", blueDeep: "#1c5cab",
      surface: "#fcfcfb", good: "#006300", bad: "#d03b3b"
    },
    FONT: "'JetBrains Mono', Consolas, monospace",
    /* tooltip singleton — position near cursor */
    tipShow: function (html, clientX, clientY) {
      var t = ensureTip(); if (!t) return;
      t.innerHTML = html;
      t.classList.add("show");
      var x = clientX, y = clientY - 12;
      var r = t.getBoundingClientRect();
      var maxX = window.innerWidth - r.width - 12;
      x = Math.max(8, Math.min(x, maxX));
      if (y - r.height < 8) y = clientY + r.height + 24;
      t.style.left = x + "px"; t.style.top = y + "px";
    },
    tipHide: function () { var t = ensureTip(); if (t) t.classList.remove("show"); },
    el: function (tag, attrs, parent) {
      var e = document.createElementNS("http://www.w3.org/2000/svg", tag);
      if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(e);
      return e;
    },
    txt: function (parent, x, y, str, opts) {
      opts = opts || {};
      var t = this.el("text", {
        x: x, y: y,
        "font-family": this.FONT,
        "font-size": opts.size || 11,
        fill: opts.fill || this.C.label,
        "text-anchor": opts.anchor || "start"
      }, parent);
      if (opts.weight) t.setAttribute("font-weight", opts.weight);
      t.textContent = str;
      return t;
    },
    /* recessive hairline grid + baseline. plot = {x,y,w,h}, ticks = array of pixel positions */
    gridY: function (svg, plot, yTicks, fmt) {
      var C = this.C;
      yTicks.forEach(function (v) {
        Viz.el("line", { x1: plot.x, x2: plot.x + plot.w, y1: v.px, y2: v.px, stroke: C.grid, "stroke-width": 1 }, svg);
        Viz.txt(svg, plot.x - 8, v.px + 3.5, fmt ? fmt(v.v) : String(v.v), { anchor: "end", size: 10 });
      });
    },
    niceTicks: function (min, max, count) {
      if (max === min) max = min + 1;
      var span = max - min;
      var step0 = span / Math.max(1, count);
      var mag = Math.pow(10, Math.floor(Math.log(step0) / Math.LN10));
      var norm = step0 / mag;
      var step = (norm >= 5 ? 10 : norm >= 2.2 ? 5 : norm >= 1.2 ? 2 : 1) * mag;
      var out = [], v = Math.ceil(min / step) * step;
      for (; v <= max + step * 1e-9; v += step) out.push(v);
      return out;
    },
    fmtBytes: function (b) {
      if (b >= 1e12) return (b / 1e12).toFixed(b >= 1e13 ? 0 : 1) + " TB";
      if (b >= 1e9) return (b / 1e9).toFixed(b >= 1e10 ? 0 : 1) + " GB";
      if (b >= 1e6) return (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + " MB";
      if (b >= 1e3) return (b / 1e3).toFixed(0) + " KB";
      return b.toFixed(0) + " B";
    },
    fmtNum: function (n, d) {
      if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(1) + "B";
      if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + "M";
      if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(1) + "K";
      return n.toFixed(d === undefined ? 1 : d);
    }
  };
})();
