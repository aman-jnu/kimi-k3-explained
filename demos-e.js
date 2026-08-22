/* demos-e.js — interactive charts for chapters 19-23.
   CH19  demo-stack : causal dependency DAG of the compression flywheel
   CH22  demo-bench : grouped bars, 7 benchmarks x 3 models
   CH22  demo-cost  : horizontal bars, BrowseComp cost per task (log $ axis)
   Vanilla JS + SVG only. Depends on the shared helper window.Viz (viz.js),
   which also owns the singleton tooltip (#chartTip). */

(function () {
  "use strict";

  function boot() {
    buildStack();
    buildBench();
    buildCost();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  /* ==================================================================
     CH19 · demo-stack — the compression flywheel as a hoverable DAG
     ================================================================== */

  var CATS = {
    attn:  { color: "#2a78d6", fill: "#f2f7fe", name: "Attention" },
    moe:   { color: "#4a3aa7", fill: "#eceafc", name: "Mixture of Experts" },
    quant: { color: "#eda100", fill: "#fff9ec", name: "Stability + quantization" },
    sys:   { color: "#1baf7a", fill: "#ecfaf5", name: "Systems co-design" },
    out:   { color: "#16213c", fill: "#16213c", name: "Outcome" }
  };

  var DAG_W = 1080, DAG_H = 560;           // canvas of the DAG viewBox
  var COL_X = [18, 232, 446, 660, 874];   // left edge of each layer's boxes
  var NW = 188;                            // node box width
  var LH = 16, PADY = 18, VGAP = 30;       // node metric + stacking gaps

  var STACK_NODES = [
    { id: "decay", col: 0, cat: "attn", lines: ["Bounded decay", "g_min = -5"],
      tip: "Caps the per-token log-decay at -5: beta stays in (e^-5, 1), so the worst cumulative decay over a 16-token tile is e^-80 and its reciprocal e^80 still fits BF16.",
      unlock: "Every KDA tile becomes a dense tensor-core matmul - the slow position-pair diagonal path disappears." },
    { id: "latent", col: 0, cat: "moe", lines: ["Latent MoE width", "3584 (half of 7168)"],
      tip: "Separates routed-expert width from model width: experts run 3584 -> 3072 -> 3584, roughly 4.7x lighter than a full-width FFN.",
      unlock: "896 specialist experts become affordable - knowledge scales without per-token cost." },
    { id: "stab", col: 0, cat: "quant", lines: ["Stability stack:", "SiTU-GLU +/-100,", "RMSNorm(u) + QB"],
      tip: "Activations hard-capped at |f| <= 100, the routed branch renormalized before up-projection, and router biases set from margin quantiles for exact target load.",
      unlock: "Training holds together at 56:1 sparsity - which is what makes QAT from SFT onward safe." },
    { id: "attnres", col: 0, cat: "attn", lines: ["AttnRes block", "representations"],
      tip: "Each layer attends over all previous block summaries (N = 8 blocks), not just its predecessor; O(Ld) memory drops to O(Nd).",
      unlock: "93 layers of depth pay off - and the same block features feed the EAGLE-3 draft model." },
    { id: "muon", col: 0, cat: "quant", lines: ["Per-Head Muon", "(96 independent heads)"],
      tip: "Newton-Schulz orthogonalization applied per head block instead of over the whole Q/K/V projection.",
      unlock: "Even learning dynamics across 96 heads - part of the retuned recipe behind the ~2.5x scaling-efficiency gain." },

    { id: "tiles", col: 1, cat: "sys", lines: ["All KDA tiles =", "dense tensor-core", "matmuls"],
      tip: "With decay bounded, cumulative decays AND their reciprocals stay inside BF16 range, so no tile ever needs the overflow-safe fallback.",
      unlock: "Cheap KDA (FlashKDA overlaps intra-chunk work with state propagation) - the 3:1 hybrid becomes economically viable." },
    { id: "experts", col: 1, cat: "moe", lines: ["896 experts,", "16 active per token"],
      tip: "56:1 sparsity with a stable routed branch: RMSNorm before up-projection keeps the aggregated expert output predictable.",
      unlock: "Knowledge capacity grows to 2.78T total parameters while activated compute stays at 104B per token." },
    { id: "mxfp4", col: 1, cat: "quant", lines: ["Safe QAT -> MXFP4:", "5.6 TB -> 1.4 TB", "of expert weights"],
      tip: "Trained WITH quantization from SFT through RL, so rollouts and training share one numeric scheme - no train/inference mismatch.",
      unlock: "2.8T parameters become trainable - and servable - on realistic hardware." },

    { id: "hybrid", col: 2, cat: "attn", lines: ["Hybrid 3:1 rhythm", "viable"],
      tip: "Three cheap KDA layers per block, one exact Gated MLA layer: 75% of attention runs in linear memory.",
      unlock: "Long context stops being a KV-cache problem; only a quarter of layers keep a growing cache." },
    { id: "thruput", col: 2, cat: "sys", lines: ["Systems co-design:", "FlashKDA - KCP -", "MoonEP - AgentENV"],
      tip: "Overlapped kernels, fixed-size all-gathers, perfectly balanced expert parallelism, and microVM sandboxes (133 ms checkpoint / 49 ms resume).",
      unlock: "Training and rollout throughput that makes million-token experiments affordable." },

    { id: "nope", col: 3, cat: "attn", lines: ["NoPE: context to 1M,", "nothing rescaled"],
      tip: "KDA's gated recurrence carries positional information implicitly, so MLA layers need no RoPE to stretch.",
      unlock: "1M-token contexts with zero rescaling, interpolation, or positional fine-tuning." },
    { id: "rl", col: 3, cat: "sys", lines: ["1M-token agentic RL", "affordable"],
      tip: "Partial rollouts, co-located training, a KV write-back pool, and fork-for-judging sandboxes keep each experiment within a few hundred GPUs.",
      unlock: "The long-horizon agentic behavior that wins BrowseComp-class benchmarks." },
    { id: "t28", col: 3, cat: "moe", lines: ["2.8T parameters", "trained on realistic", "hardware"],
      tip: "4-bit expert storage, balanced expert parallelism, and pluggable activation policies remove the memory wall.",
      unlock: "Open 3T-class weights - the first of their kind." },

    { id: "result", col: 4, cat: "out", lines: ["Frontier results:", "benchmark wins +", "~2.5x scaling", "efficiency"],
      tip: "GPQA 93.5 - BrowseComp 91.2 at $2.03/task - WebDev Arena #1 - Artificial Analysis #4 of 580.",
      unlock: "The flywheel closes: capability funds credibility, credibility funds the next round of scale." }
  ];

  var STACK_EDGES = [
    ["decay", "tiles"], ["tiles", "hybrid"], ["tiles", "thruput"], ["hybrid", "nope"],
    ["latent", "experts"], ["stab", "experts"], ["stab", "mxfp4"], ["mxfp4", "t28"],
    ["thruput", "t28"], ["thruput", "rl"], ["muon", "result"], ["attnres", "result"],
    ["experts", "result"], ["nope", "result"], ["rl", "result"], ["t28", "result"]
  ];

  function buildStack() {
    var host = document.getElementById("demo-stack");
    if (!host) return;
    var stageEl = host.querySelector(".stage");
    if (!stageEl) return;

    var svg = Viz.el("svg", {
      viewBox: "0 0 " + DAG_W + " " + DAG_H,
      width: "100%", class: "plot",
      role: "img",
      "aria-label": "Dependency graph of Kimi K3 innovations, left to right, colored by subsystem"
    });
    stageEl.appendChild(svg);

    var defs = Viz.el("defs", null, svg);
    Object.keys(CATS).forEach(function (k) {
      var m = Viz.el("marker", {
        id: "dagArr-" + k, viewBox: "0 0 10 10", refX: "8.5", refY: "5",
        markerWidth: "7", markerHeight: "7", orient: "auto",
        markerUnits: "userSpaceOnUse"
      }, defs);
      Viz.el("path", { d: "M0,0 L10,5 L0,10 z", fill: CATS[k].color }, m);
    });

    /* --- layout: stack each column, vertically centered --- */
    var byId = {};
    var byCol = [[], [], [], [], []];
    STACK_NODES.forEach(function (n) {
      n.h = n.lines.length * LH + PADY;
      n.cx = COL_X[n.col];
      n.cy = 0;
      byId[n.id] = n;
      byCol[n.col].push(n);
    });
    byCol.forEach(function (colNodes) {
      var total = 0;
      colNodes.forEach(function (n) { total += n.h; });
      total += VGAP * (colNodes.length - 1);
      var y = (DAG_H - total) / 2;
      colNodes.forEach(function (n) {
        n.y = y;
        n.cy = y + n.h / 2;
        y += n.h + VGAP;
      });
    });

    /* --- edges (under nodes) --- */
    var edgeEls = [];
    var adj = {};
    STACK_NODES.forEach(function (n) { adj[n.id] = []; });

    STACK_EDGES.forEach(function (e) {
      var s = byId[e[0]], t = byId[e[1]];
      var x1 = s.cx + NW + 2, y1 = s.cy;
      var x2 = t.cx - 3, y2 = t.cy;
      var dx = x2 - x1;
      var d = "M" + x1 + "," + y1 +
              " C" + (x1 + dx * 0.45) + "," + y1 +
              " " + (x2 - dx * 0.45) + "," + y2 +
              " " + x2 + "," + y2;
      var p = Viz.el("path", {
        d: d, fill: "none",
        stroke: "#cbcac0", "stroke-width": 1.5, opacity: 0.95,
        "marker-end": "url(#dagArr-out)"
      }, svg);
      edgeEls.push({ el: p, src: s.id, tgt: t.id, cat: s.cat });
      adj[s.id].push(t.id);
      adj[t.id].push(s.id);
    });

    /* --- nodes --- */
    var nodeEls = {};
    STACK_NODES.forEach(function (n) {
      var c = CATS[n.cat];
      var g = Viz.el("g", { opacity: 1 }, svg);
      Viz.el("rect", {
        x: n.cx, y: n.y, width: NW, height: n.h, rx: 9,
        fill: c.fill, stroke: c.color, "stroke-width": 1.4
      }, g);
      var base = n.y + PADY / 2 + LH / 2 + 1;
      n.lines.forEach(function (line, i) {
        Viz.txt(g, n.cx + NW / 2, base + i * LH, line, {
          anchor: "middle", size: 11,
          fill: n.cat === "out" ? (i === 0 ? "#ffffff" : "#c9d4ea") : (i === 0 ? "#16213c" : "#45526e"),
          weight: i === 0 ? 700 : 400
        });
      });

      function over(ev) {
        highlight(n.id, true);
        move.call(g, ev);
      }
      function move(ev) {
        var html = '<span class="tt-t">' + n.lines.join(" ").replace(/,+$/, "") + "</span><br>" +
                   n.tip + "<br><b>Unlocks:</b> " + n.unlock;
        Viz.tipShow(html, ev.clientX, ev.clientY);
      }
      function out() {
        highlight(null, false);
        Viz.tipHide();
      }
      g.addEventListener("mouseenter", over);
      g.addEventListener("mousemove", move);
      g.addEventListener("mouseleave", out);
      nodeEls[n.id] = g;
    });

    function highlight(activeId, on) {
      edgeEls.forEach(function (e) {
        var hot = on && (e.src === activeId || e.tgt === activeId);
        if (!on) {
          e.el.setAttribute("stroke", "#cbcac0");
          e.el.setAttribute("stroke-width", 1.5);
          e.el.setAttribute("opacity", 0.95);
          e.el.setAttribute("marker-end", "url(#dagArr-out)");
        } else if (hot) {
          e.el.setAttribute("stroke", CATS[e.cat].color);
          e.el.setAttribute("stroke-width", 2.4);
          e.el.setAttribute("opacity", 1);
          e.el.setAttribute("marker-end", "url(#dagArr-" + e.cat + ")");
        } else {
          e.el.setAttribute("opacity", 0.12);
        }
      });
      STACK_NODES.forEach(function (n) {
        var hot = !on || n.id === activeId || adj[activeId].indexOf(n.id) !== -1;
        nodeEls[n.id].setAttribute("opacity", hot ? 1 : 0.3);
      });
    }

    /* --- legend --- */
    var legend = document.createElement("div");
    legend.className = "legend";
    legend.style.marginTop = "10px";
    ["attn", "moe", "quant", "sys", "out"].forEach(function (k) {
      var item = document.createElement("span");
      item.className = "k";
      var sw = document.createElement("span");
      sw.className = "swatch";
      sw.style.background = CATS[k].color;
      item.appendChild(sw);
      item.appendChild(document.createTextNode(CATS[k].name));
      legend.appendChild(item);
    });
    stageEl.appendChild(legend);
  }

  /* ==================================================================
     CH22 · demo-bench — grouped bars, 7 benchmarks x 3 models
     ================================================================== */

  var BENCH_ROWS = [
    { b: "GPQA Diamond",         k3: 93.5, cl: 92.6, gp: 94.1 },
    { b: "DeepSWE",              k3: 67.5, cl: 70.0, gp: 73.0 },
    { b: "Terminal-Bench 2.1",   k3: 88.3, cl: 88.0, gp: 88.8 },
    { b: "FrontierSWE",          k3: 81.2, cl: 86.6, gp: 71.3 },
    { b: "BrowseComp",           k3: 91.2, cl: 88.0, gp: 90.4 },
    { b: "Math-Vision w/ tool",  k3: 97.8, cl: 98.6, gp: 97.8 },
    { b: "ZeroBench w/ tool",    k3: 41.0, cl: 46.0, gp: 35.0 }
  ];
  var BENCH_SERIES = [
    { key: "k3", name: "Kimi K3",        c: "#2a78d6", lab: "#1c5cab" },
    { key: "cl", name: "Claude Fable 5", c: "#1baf7a", lab: "#0c7a55" },
    { key: "gp", name: "GPT-5.6 Sol",    c: "#eda100", lab: "#9a6700" }
  ];

  function buildBench() {
    var host = document.getElementById("demo-bench");
    if (!host) return;
    var stageEl = host.querySelector(".stage");
    if (!stageEl) return;

    var W = 1000, H = 520;
    var L = 56, R = 14, T = 46, B = 96;
    var pw = W - L - R, ph = H - T - B;           // 930 x 378
    var y0 = T + ph;                              // baseline pixel y

    var svg = Viz.el("svg", {
      viewBox: "0 0 " + W + " " + H, width: "100%", class: "plot",
      role: "img", "aria-label": "Grouped bar chart of seven benchmarks scored by Kimi K3, Claude Fable 5 and GPT-5.6 Sol"
    });
    stageEl.appendChild(svg);

    /* y grid + labels (single axis, recessive) */
    var ticks = Viz.niceTicks(0, 100, 4).filter(function (v) { return v >= 0 && v <= 100; });
    var yTicks = ticks.map(function (v) {
      return { v: v, px: y0 - (v / 100) * ph };
    });
    Viz.gridY(svg, { x: L, y: T, w: pw, h: ph }, yTicks, function (v) { return v + "%"; });
    Viz.el("line", { x1: L, x2: L + pw, y1: y0, y2: y0, stroke: "#c3c2b7", "stroke-width": 1.2 }, svg);

    /* legend */
    var lx = L;
    BENCH_SERIES.forEach(function (s) {
      Viz.el("rect", { x: lx, y: 16, width: 12, height: 12, rx: 3, fill: s.c }, svg);
      Viz.txt(svg, lx + 18, 26, s.name, { size: 11, fill: "#45526e" });
      lx += 18 + s.name.length * 6.7 + 26;
    });

    /* bars */
    var n = BENCH_ROWS.length;
    var gw = pw / n;
    var barW = 30, gap = 9, trio = barW * 3 + gap * 2;

    BENCH_ROWS.forEach(function (row, gi) {
      var gx = L + gi * gw + (gw - trio) / 2;
      var cx = L + gi * gw + gw / 2;
      BENCH_SERIES.forEach(function (s, si) {
        var v = row[s.key];
        var bx = gx + si * (barW + gap);
        var by = y0 - (v / 100) * ph;
        var bar = Viz.el("rect", {
          x: bx.toFixed(1), y: by.toFixed(1), width: barW, height: (y0 - by).toFixed(1),
          fill: s.c, rx: 2
        }, svg);
        Viz.txt(svg, bx + barW / 2, by - 6, v.toFixed(1), {
          anchor: "middle", size: 9.5, fill: s.lab, weight: 700
        });
        bar.addEventListener("mousemove", function (ev) {
          bar.setAttribute("stroke", "#16213c");
          bar.setAttribute("stroke-width", 1.5);
          Viz.tipShow('<span class="tt-t">' + row.b + "</span><br>" + s.name + " - " +
                      v.toFixed(1) + "%", ev.clientX, ev.clientY);
        });
        bar.addEventListener("mouseleave", function () {
          bar.removeAttribute("stroke");
          bar.removeAttribute("stroke-width");
          Viz.tipHide();
        });
      });
      /* rotated x tick label */
      var lbl = Viz.txt(svg, cx + 26, y0 + 22, row.b, {
        anchor: "end", size: 10.5, fill: "#45526e"
      });
      lbl.setAttribute("transform", "rotate(-18 " + (cx + 26) + " " + (y0 + 22) + ")");
    });
  }

  /* ==================================================================
     CH22 · demo-cost — BrowseComp $/task, horizontal bars, log axis
     ================================================================== */

  function buildCost() {
    var host = document.getElementById("demo-cost");
    if (!host) return;
    var stageEl = host.querySelector(".stage");
    if (!stageEl) return;

    var ROWS = [
      { name: "Kimi K3",        v: 2.03, price: "$2.03",  acc: "91.2%", c: "#2a78d6",
        note: "reported cost" },
      { name: "GPT-5.6 Sol",    v: 4,    price: "~$4",    acc: "90.4%", c: "#eda100",
        note: "approximate cost" },
      { name: "Claude Fable 5", v: 20,   price: "~$20+",  acc: "88.0%", c: "#1baf7a",
        note: "approximate cost, lower bound" }
    ];

    var W = 1000, H = 300;
    var X0 = 235, X1 = 955;                 // plot horizontal span
    var LOGMIN = 0, LOGMAX = Math.log(40) / Math.LN10;   // $1 .. $40
    function px(v) {
      return X0 + (Math.log(v) / Math.LN10 - LOGMIN) / (LOGMAX - LOGMIN) * (X1 - X0);
    }

    var svg = Viz.el("svg", {
      viewBox: "0 0 " + W + " " + H, width: "100%", class: "plot",
      role: "img", "aria-label": "Horizontal bars comparing BrowseComp cost per task for three models on a logarithmic dollar axis"
    });
    stageEl.appendChild(svg);

    /* vertical log gridlines */
    [1, 2, 5, 10, 20].forEach(function (v) {
      var x = px(v);
      Viz.el("line", { x1: x, x2: x, y1: 40, y2: 222, stroke: "#e1e0d9", "stroke-width": 1 }, svg);
      Viz.txt(svg, x, 240, "$" + v, { anchor: "middle", size: 10, fill: "#898781" });
    });
    Viz.el("line", { x1: X0, x2: X0, y1: 40, y2: 222, stroke: "#c3c2b7", "stroke-width": 1.2 }, svg);

    var rowTop = 52, rowH = 58, barH = 34;
    ROWS.forEach(function (r, i) {
      var cy = rowTop + i * rowH + barH / 2;
      var bx = px(1), ex = px(r.v);
      Viz.txt(svg, X0 - 12, cy + 4, r.name, {
        anchor: "end", size: 11.5, fill: "#16213c", weight: 700
      });
      var bar = Viz.el("rect", {
        x: bx, y: cy - barH / 2, width: Math.max(2, ex - bx), height: barH,
        fill: r.c, rx: 4
      }, svg);
      Viz.txt(svg, ex + 10, cy + 4, r.price + " - " + r.acc, {
        size: 11, fill: "#16213c", weight: 700
      });
      bar.addEventListener("mousemove", function (ev) {
        bar.setAttribute("stroke", "#16213c");
        bar.setAttribute("stroke-width", 1.5);
        Viz.tipShow('<span class="tt-t">' + r.name + "</span><br>" + r.price + " per task at " +
                    r.acc + " on BrowseComp<br><span style=\"opacity:.75\">" + r.note + "</span>",
                    ev.clientX, ev.clientY);
      });
      bar.addEventListener("mouseleave", function () {
        bar.removeAttribute("stroke");
        bar.removeAttribute("stroke-width");
        Viz.tipHide();
      });
    });

    Viz.txt(svg, X0, 274,
      "log-scaled dollar axis - adjacent gridlines are x2 apart - accuracy annotated at each bar end",
      { size: 10, fill: "#898781" });
  }
})();
