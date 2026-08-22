/* app.js — nav rail, scrollspy, level filter, reveals, KaTeX boot, progress bar */
(function () {
  "use strict";

  /* ---------- build TOC from chapters ---------- */
  function buildTOC() {
    var toc = document.getElementById("toc");
    if (!toc) return;
    var chapters = document.querySelectorAll("section.chapter");
    var ol = document.createElement("ol");
    chapters.forEach(function (sec) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = "#" + sec.id;
      var no = sec.querySelector(".chap-tag .no");
      var n = document.createElement("span");
      n.className = "n";
      n.textContent = no ? no.textContent.replace("CH ", "") : "·";
      var label = document.createElement("span");
      label.className = "t";
      label.textContent = sec.getAttribute("data-title") || sec.id;
      label.title = label.textContent;
      a.appendChild(n); a.appendChild(label);
      li.appendChild(a);
      ol.appendChild(li);
    });
    toc.appendChild(ol);
  }

  /* ---------- scrollspy ---------- */
  function spy() {
    var links = Array.prototype.slice.call(document.querySelectorAll("#toc a"));
    if (!links.length) return;
    var map = {};
    links.forEach(function (a) { map[a.getAttribute("href").slice(1)] = a; });
    var active = null;
    function update() {
      var best = null, bestTop = Infinity;
      document.querySelectorAll("section.chapter").forEach(function (sec) {
        var r = sec.getBoundingClientRect();
        if (r.top <= 140 && r.bottom > 140 && r.top < bestTop) { best = sec.id; bestTop = r.top; }
      });
      if (!best) {
        // past last section? keep last
        var secs = document.querySelectorAll("section.chapter");
        if (secs.length && secs[secs.length - 1].getBoundingClientRect().top <= 140) best = secs[secs.length - 1].id;
      }
      if (best && best !== active) {
        active = best;
        links.forEach(function (a) { a.classList.toggle("active", a.getAttribute("href") === "#" + best); });
      }
      // progress
      var doc = document.documentElement;
      var p = doc.scrollTop / Math.max(1, doc.scrollHeight - doc.clientHeight);
      var thumb = document.getElementById("progressThumb");
      if (thumb) thumb.style.width = (p * 100).toFixed(2) + "%";
    }
    document.addEventListener("scroll", update, { passive: true });
    update();
  }

  /* ---------- level filter ---------- */
  function levels() {
    var btns = document.querySelectorAll(".level-switch button");
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        document.body.setAttribute("data-level", b.getAttribute("data-lvl"));
        btns.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        try { localStorage.setItem("k3-level", b.getAttribute("data-lvl")); } catch (e) {}
      });
    });
    try {
      var saved = localStorage.getItem("k3-level");
      if (saved) {
        var match = document.querySelector('.level-switch button[data-lvl="' + saved + '"]');
        if (match) match.click();
      }
    } catch (e) {}
  }

  /* ---------- reveals ---------- */
  function reveals() {
    var els = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) {
      els.forEach(function (e) { e.classList.add("in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -40px 0px", threshold: 0.05 });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------- KaTeX boot (graceful if CDN unavailable) ---------- */
  function katexBoot() {
    function go() {
      if (typeof renderMathInElement === "function") {
        renderMathInElement(document.body, {
          delimiters: [
            { left: "\\[", right: "\\]", display: true },
            { left: "\\(", right: "\\)", display: false }
          ],
          throwOnError: false
        });
      }
    }
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go); // after deferred katex scripts
  }

  document.addEventListener("DOMContentLoaded", function () {
    buildTOC();
    spy();
    levels();
    reveals();
    katexBoot();
  });
})();
