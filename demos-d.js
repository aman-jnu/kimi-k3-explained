/* ============================================================
   demos-d.js — interactive demos for CH14–CH18
   1. #demo-quant — "The compression calculator"   (SVG bars)
   2. #demo-spec  — "The acceptance game"          (canvas lines)
   Vanilla JS only. Depends on shared chrome in viz.js.
   ============================================================ */
(function () {
  "use strict";

  function initAll() {
    if (!window.Viz) return; /* viz.js provides palette + tooltip singleton */
    initQuant();
    initSpec();
  }

  /* ============================================================
     DEMO 1 — compression calculator (#demo-quant)
     Total model bytes: expert weights at chosen MX format plus a
     clearly-labeled illustrative BF16 non-expert share (0.35T).
     ============================================================ */
  var FMT = {
    bf16:  { label: "BF16",  bytes: 2 },
    mxfp8: { label: "MXFP8", bytes: 1 },
    mxfp4: { label: "MXFP4", bytes: 0.5 }
  };
  var NON_EXPERT_T = 0.35;        /* illustrative constant, labeled as such in HTML */
  var NODE_BYTES = 8 * 80 * 1e9;  /* 1 node = 8 GPUs x 80 GB HBM = 640 GB */

  function initQuant() {
    var svg = document.getElementById("quantChart");
    if (!svg) return;
    var slider = document.getElementById("quantParams");
    var sliderVal = document.getElementById("quantParamsVal");
    var seg = document.getElementById("quantFmt");
    var readout = document.getElementById("quantReadout");

    var C = Viz.C;
    var W = 780, H = 252;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var fmt = "mxfp4";

    /* geometry (viewBox units) */
    var plot = { x: 172, y: 30, w: W - 172 - 18, axisY: 198 };
    var rowA = { y: 46, h: 42 };   /* BF16 baseline */
    var rowB = { y: 134, h: 42 };  /* chosen format */

    function compute() {
      var pe = parseFloat(slider.value);
      var expBase = pe * 1e12 * 2;                  /* experts @ BF16 */
      var expChosen = pe * 1e12 * FMT[fmt].bytes;   /* experts @ chosen format */
      var nonExp = NON_EXPERT_T * 1e12 * 2;         /* non-expert @ BF16 (fixed, illustrative) */
      return {
        pe: pe,
        expBase: expBase,
        expChosen: expChosen,
        nonExp: nonExp,
        totalBase: expBase + nonExp,
        totalChosen: expChosen + nonExp
      };
    }

    function segTip(title, detail, big) {
      return "<span class='tt-t'>" + title + "</span><br>" + detail +
             "<br><span class='tt-t'>" + big + "</span>";
    }

    function draw() {
      var d = compute();
      var maxV = d.totalBase * 1.02; /* chosen never exceeds baseline (bytes-per-value <= 2) */
      function X(v) { return plot.x + (v / maxV) * plot.w; }

      while (svg.firstChild) svg.removeChild(svg.firstChild);

      /* recessive vertical grid + one value axis */
      var ticks = Viz.niceTicks(0, maxV, 6);
      ticks.forEach(function (v) {
        if (v <= 0) return;
        Viz.el("line", { x1: X(v), x2: X(v), y1: plot.y - 8, y2: plot.axisY, stroke: C.grid, "stroke-width": 1 }, svg);
        Viz.txt(svg, X(v), plot.axisY + 17, Viz.fmtBytes(v), { anchor: "middle", size: 10 });
      });
      Viz.el("line", { x1: plot.x, x2: plot.x + plot.w, y1: plot.axisY, y2: plot.axisY, stroke: C.axis, "stroke-width": 1 }, svg);
      Viz.el("line", { x1: plot.x, x2: plot.x, y1: plot.y - 8, y2: plot.axisY, stroke: C.axis, "stroke-width": 1 }, svg);
      Viz.txt(svg, plot.x + plot.w, plot.axisY + 33, "total model bytes", { anchor: "end", size: 10 });

      /* saved region (expert-byte delta) annotated on the baseline bar */
      var saved = d.expBase - d.expChosen;
      var hasSaved = saved > 1e9;

      function bar(row, nameText, expertBytesVal, fmtInfo) {
        var xe = X(expertBytesVal), xn = X(d.nonExp);
        Viz.txt(svg, plot.x - 10, row.y + row.h / 2 + 4, nameText, { anchor: "end", size: 11, fill: C.ink });

        var eRect = Viz.el("rect", { x: plot.x, y: row.y, width: Math.max(0, xe - plot.x), height: row.h, fill: C.s1 }, svg);
        var nRect = Viz.el("rect", { x: xe, y: row.y, width: Math.max(0, xn), height: row.h, fill: C.s1, opacity: 0.35 }, svg);

        var total = expertBytesVal + d.nonExp;
        Viz.txt(svg, X(total) + 8, row.y + row.h / 2 + 4, Viz.fmtBytes(total),
                { anchor: "start", size: 11, fill: C.ink, weight: "700" });

        /* tooltips (hit areas over the visible segments) */
        function hits(rect, html) {
          rect.addEventListener("mousemove", function (e) { Viz.tipShow(html, e.clientX, e.clientY); });
          rect.addEventListener("mouseleave", Viz.tipHide);
        }
        hits(eRect, segTip(fmtInfo.label + " expert weights",
                           d.pe.toFixed(2) + " T params × " + fmtInfo.bytes + " B",
                           Viz.fmtBytes(expertBytesVal)));
        hits(nRect, segTip("Non-expert components @ BF16",
                           "illustrative " + NON_EXPERT_T + " T × 2 B (attention proj., latent proj., shared experts, routers)",
                           Viz.fmtBytes(d.nonExp)));
      }

      bar(rowA, "BF16 baseline", d.expBase, FMT.bf16);
      bar(rowB, FMT[fmt].label + " experts", d.expChosen, FMT[fmt]);

      if (hasSaved) {
        var rx = X(d.totalChosen), rw = X(d.totalBase) - X(d.totalChosen);
        Viz.el("rect", { x: rx, y: rowA.y, width: rw, height: rowA.h, fill: "#eda100", opacity: 0.10 }, svg);
        Viz.el("rect", { x: rx, y: rowA.y, width: rw, height: rowA.h, fill: "none", stroke: C.s3, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
        var lbl = "− " + Viz.fmtBytes(saved);
        if (rw > 90) {
          Viz.txt(svg, rx + rw / 2, rowA.y - 7, lbl, { anchor: "middle", size: 11, fill: C.amberDeep, weight: "700" });
        } else {
          Viz.txt(svg, X(d.totalBase) + 8, rowA.y - 7, lbl, { anchor: "start", size: 11, fill: C.amberDeep, weight: "700" });
        }
      }

      /* readout */
      var ratio = d.totalChosen / d.totalBase;
      var nodes = Math.ceil(d.totalChosen / NODE_BYTES);
      var nodesBase = Math.ceil(d.totalBase / NODE_BYTES);
      var lines = [];
      lines.push("EXPERTS " + d.pe.toFixed(2) + " T × " + FMT[fmt].bytes + " B  →  <b>" + Viz.fmtBytes(d.expChosen) + "</b>");
      lines.push("NON-EXPERT " + NON_EXPERT_T + " T × 2 B (illustrative)  →  " + Viz.fmtBytes(d.nonExp));
      lines.push("TOTAL <b>" + Viz.fmtBytes(d.totalChosen) + "</b>  vs BF16 baseline " + Viz.fmtBytes(d.totalBase));
      if (hasSaved) {
        lines.push("SAVINGS <b>" + ratio.toFixed(1) + "× smaller</b> · −" + Viz.fmtBytes(saved) +
                   " (−" + Math.round((1 - ratio) * 100) + "%)");
      } else {
        lines.push("SAVINGS none — this IS the BF16 baseline (1.0×)");
      }
      lines.push("FITS IN <b>" + nodes + " node" + (nodes === 1 ? "" : "s") + "</b> × 8 GPUs × 80 GB HBM  (baseline: " + nodesBase + ")");
      readout.innerHTML = lines.join("<br>");

      sliderVal.textContent = d.pe.toFixed(2) + " T";
    }

    slider.addEventListener("input", draw);
    Array.prototype.forEach.call(seg.querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () {
        fmt = b.getAttribute("data-fmt");
        Array.prototype.forEach.call(seg.querySelectorAll("button"), function (x) {
          x.classList.toggle("on", x === b);
        });
        draw();
      });
    });
    draw();
  }

  /* ============================================================
     DEMO 2 — acceptance game (#demo-spec)
     E(alpha, k) = (1 - alpha^(k+1)) / (1 - alpha): expected tokens
     per target forward pass. Highlighted curve = current alpha;
     faint reference curves at 0.6 / 0.7 / 0.8 / 0.9.
     ============================================================ */
  function initSpec() {
    var canvas = document.getElementById("specChart");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var alphaEl = document.getElementById("specAlpha");
    var kEl = document.getElementById("specK");
    var alphaVal = document.getElementById("specAlphaVal");
    var kVal = document.getElementById("specKVal");
    var readout = document.getElementById("specReadout");
    if (!ctx || !alphaEl || !kEl || !readout) return;

    var C = Viz.C;
    var REFS = [0.6, 0.7, 0.8, 0.9];
    var KMAX = 7, YMAX = 7;
    var M = { l: 42, r: 14, t: 14, b: 30 };
    var w = 0, h = 0, plot = { x: 0, y: 0, w: 0, h: 0 };
    var hoverK = null;

    function E(a, k) { return (1 - Math.pow(a, k + 1)) / (1 - a); }
    function X(k) { return plot.x + (k / KMAX) * plot.w; }
    function Y(v) { return plot.y + plot.h - (v / YMAX) * plot.h; }

    function fit() {
      w = canvas.clientWidth || canvas.parentNode.clientWidth || 600;
      h = Math.max(240, Math.min(330, Math.round(w * 0.42)));
      var dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      plot.x = M.l; plot.y = M.t;
      plot.w = w - M.l - M.r;
      plot.h = h - M.t - M.b;
      draw();
    }

    function curve(a, style) {
      ctx.beginPath();
      for (var s = 0; s <= 140; s++) {
        var k = (s / 140) * KMAX;
        var px = X(k), py = Y(E(a, k));
        if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = style.color;
      ctx.globalAlpha = style.alpha;
      ctx.lineWidth = style.width;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function draw() {
      var a = parseFloat(alphaEl.value);
      var k = parseInt(kEl.value, 10);
      ctx.clearRect(0, 0, w, h);
      ctx.font = "10px 'JetBrains Mono', Consolas, monospace";

      /* recessive grid + single pair of axes */
      var yt = Viz.niceTicks(0, YMAX, 8);
      yt.forEach(function (v) {
        ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(plot.x, Y(v)); ctx.lineTo(plot.x + plot.w, Y(v)); ctx.stroke();
        ctx.fillStyle = C.label; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(String(v), plot.x - 7, Y(v));
      });
      for (var kt = 1; kt <= KMAX; kt++) {
        ctx.fillStyle = C.label; ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillText(String(kt), X(kt), plot.y + plot.h + 8);
      }
      ctx.strokeStyle = C.axis; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(plot.x, plot.y + plot.h); ctx.lineTo(plot.x + plot.w, plot.y + plot.h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(plot.x, plot.y); ctx.lineTo(plot.x, plot.y + plot.h); ctx.stroke();
      ctx.fillStyle = C.label; ctx.textAlign = "center";
      ctx.fillText("draft length k", plot.x + plot.w / 2, plot.y + plot.h + 20);
      ctx.save();
      ctx.translate(12, plot.y + plot.h / 2); ctx.rotate(-Math.PI / 2);
      ctx.fillText("tokens per forward E", 0, 0);
      ctx.restore();

      /* faint reference curves, then the highlighted one */
      REFS.forEach(function (r) { curve(r, { color: C.label, alpha: 0.35, width: 1.4 }); });
      curve(a, { color: C.s1, alpha: 1, width: 2.5 });

      /* hover guide */
      if (hoverK !== null) {
        var hx = X(hoverK);
        ctx.strokeStyle = C.axis; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(hx, plot.y); ctx.lineTo(hx, plot.y + plot.h); ctx.stroke();
        ctx.setLineDash([]);
      }

      /* marker at current (alpha, k) */
      var mx = X(k), my = Y(E(a, k));
      if (hoverK !== null) {
        ctx.beginPath(); ctx.arc(X(hoverK), Y(E(a, hoverK)), 8, 0, Math.PI * 2);
        ctx.strokeStyle = C.s3; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fillStyle = C.s3; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = "#ffffff"; ctx.stroke();

      /* readout */
      var ev = E(a, k);
      alphaVal.textContent = a.toFixed(2);
      kVal.textContent = String(k);
      readout.innerHTML =
        "α = <b>" + a.toFixed(2) + "</b> · draft length k = <b>" + k + "</b><br>" +
        "E = (1 − " + a.toFixed(2) + "^" + (k + 1) + ") / " + (1 - a).toFixed(2) +
        " = <b>" + ev.toFixed(2) + "</b> tokens per target forward<br>" +
        "speedup ≈ <b>×" + ev.toFixed(2) + "</b> vs serial decoding (1 token / forward)<br>" +
        sentence(a, k, ev);
    }

    function sentence(a, k, ev) {
      if (a < 0.66) {
        return "Weak acceptance — most drafts die at the first rejection, so raising k mostly buys wasted draft compute. A better draft (higher α) pays here; a longer one does not.";
      }
      if (ev > k * 0.92 && k >= 3) {
        return "Nearly every drafted token survives — the draft does the writing and the target only referees. Longer drafts keep paying at this acceptance.";
      }
      if (ev >= 3) {
        return "About " + ev.toFixed(1) + " of every " + k + " drafted tokens survive each verify — one cheap draft sweep replaces most full passes of the 2.8T model.";
      }
      return ev.toFixed(2) + " tokens survive per verify at this acceptance — modest; lift α or keep k short.";
    }

    canvas.addEventListener("mousemove", function (e) {
      var r = canvas.getBoundingClientRect();
      var mx = e.clientX - r.left;
      var k = Math.round(((mx - plot.x) / plot.w) * KMAX);
      if (k < 1) k = 1;
      if (k > KMAX) k = KMAX;
      hoverK = k;
      draw();
      var a = parseFloat(alphaEl.value);
      var ev = E(a, k);
      Viz.tipShow(
        "<span class='tt-t'>α = " + a.toFixed(2) + " · k = " + k + "</span><br>" +
        "E = " + ev.toFixed(2) + " tokens / verify<br>" +
        "≈ ×" + ev.toFixed(2) + " throughput vs serial",
        e.clientX, e.clientY
      );
    });
    canvas.addEventListener("mouseleave", function () {
      hoverK = null;
      Viz.tipHide();
      draw();
    });
    alphaEl.addEventListener("input", draw);
    kEl.addEventListener("input", draw);

    var rt;
    window.addEventListener("resize", function () {
      clearTimeout(rt);
      rt = setTimeout(fit, 120);
    });
    fit();
  }

  /* ---------- boot ---------- */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
