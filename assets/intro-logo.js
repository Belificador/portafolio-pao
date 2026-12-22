/* Intro de Inicio: al entrar, una cortina con el fondo del tema muestra el logo de Leevie
   dibujándose (contornos) → relleno → quieto, y luego la cortina se desvanece y deja ver la página.
   - Tiempos del video de referencia: dibujo 0–3100 ms · relleno 3100–3800 · quieto 3800–5000 ·
     la cortina se desvanece 5000–5600 (en el video se desvanece el logo; aquí se va todo para mostrar la página).
   - Una vez por sesión de la pestaña (al volver a Inicio desde otra página no se repite).
     Para verla otra vez: abrir Inicio con ?intro=1
   - Clic, tecla, rueda o toque: la salta. "Reducir movimiento": no se muestra.
   - Nunca bloquea: si algo falla o tarda, la cortina se quita sola.
   - No toca la plantilla de la página: la cortina va fuera del contenido que dibuja el motor. */
(function () {
  "use strict";
  var KEY = "leevie-intro-vista";
  var force = /[?&]intro=1\b/.test(location.search);
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var seen = false;
  try { seen = sessionStorage.getItem(KEY) === "1"; } catch (e) { /* sin almacenamiento: se muestra */ }
  if (reduce || (seen && !force)) return;
  try { sessionStorage.setItem(KEY, "1"); } catch (e) { /* nada */ }

  var page = decodeURIComponent(location.pathname.split("/").pop() || "");
  var claro = /-Claro\.dc\.html$/.test(page);
  var BG = claro ? "#EDE6D9" : "#0D367D", INK = claro ? "#0D367D" : "#EDE6D9", ACC = "#FFA93D";

  var DRAW = 2650, LAST_END = 3100, MAX_GAP = 90, FILL_AT = 3100, FILL_MS = 700, OUT_AT = 5000, OUT_MS = 600, SKIP_MS = 400;
  var STROKE_PX = 1.5, STROKE_OPACITY = 0.55, SAFETY_MS = 9000;
  var SRC = { g: "./logos/logogrande.svg", c: "./logos/logochiquitox.svg" };
  var NS = "http://www.w3.org/2000/svg";
  var root = document.documentElement;

  // cortina inmediata (antes de que se pinte la página), luego se reemplaza por la intro
  var css = document.createElement("style");
  css.textContent = [
    "html.lv-intro-wait::after{content:'';position:fixed;inset:0;z-index:2147483000;background:" + BG + "}",
    ".lv-intro{position:fixed;inset:0;z-index:2147483001;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:" + BG + ";cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent}",
    ".lv-intro svg{display:block;height:auto;overflow:visible}",
    ".lv-intro .lv-g{width:min(clamp(280px,58vw,620px),84vw);max-height:70vh}",
    ".lv-intro .lv-c{display:none;width:clamp(150px,46vw,300px);max-height:60vh}",
    "@media (max-width:500px){.lv-intro .lv-g{width:84vw}}",
    "@media (max-width:900px){.lv-intro .lv-g{display:none}.lv-intro .lv-c{display:block}}"
  ].join("\n");
  document.head.appendChild(css);
  root.classList.add("lv-intro-wait");
  root.setAttribute("data-intro", "on"); // otras animaciones de Inicio esperan a que termine

  var done = false, raf = 0, box = null, t0 = 0, outStart = 0, outMs = OUT_MS, cleanups = [];
  function on(t, type, fn, opt) { t.addEventListener(type, fn, opt); cleanups.push(function () { t.removeEventListener(type, fn, opt); }); }
  function finish() {
    if (done) return; done = true;
    if (raf) cancelAnimationFrame(raf);
    cleanups.splice(0).forEach(function (f) { f(); });
    if (box && box.parentNode) box.parentNode.removeChild(box);
    root.classList.remove("lv-intro-wait");
    root.removeAttribute("data-intro");
    document.dispatchEvent(new Event("leevie:intro-fin"));
  }
  var safety = setTimeout(finish, SAFETY_MS); // pase lo que pase, la página queda visible
  cleanups.push(function () { clearTimeout(safety); });

  function ease(v) { v = v < 0 ? 0 : v > 1 ? 1 : v; return 0.5 - 0.5 * Math.cos(Math.PI * v); }
  function el(tag, a) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); return e; }
  function read(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url); return r.text(); }).then(function (txt) {
      var svg = new DOMParser().parseFromString(txt, "image/svg+xml").querySelector("svg");
      var vb = svg && svg.getAttribute("viewBox");
      if (!vb) throw new Error(url);
      var colors = {}, st = (svg.querySelector("style") || {}).textContent || "";
      st.replace(/\.([\w-]+)\s*\{[^}]*fill:\s*(#[0-9a-f]{3,8})/gi, function (_, k, c) { colors[k] = c; });
      var paths = [].map.call(svg.querySelectorAll("path"), function (p) {
        return { d: p.getAttribute("d"), acc: /^#?ffa93d$/i.test(colors[p.getAttribute("class")] || p.getAttribute("fill") || "") };
      }).filter(function (p) { return p.d; });
      if (!paths.length) throw new Error(url);
      return { vb: vb, vbW: parseFloat(vb.split(/[\s,]+/)[2]), paths: paths };
    });
  }
  function build(kind, sh) {
    var svg = el("svg", { viewBox: sh.vb, "class": "lv-" + kind, "aria-hidden": "true", focusable: "false" });
    var out = el("g", { fill: "none", stroke: INK, "stroke-linecap": "round", "stroke-linejoin": "round" });
    var fill = el("g", { opacity: "0" });
    var n = sh.paths.length, gap = n > 1 ? Math.min(MAX_GAP, (LAST_END - DRAW) / (n - 1)) : 0;
    var lines = sh.paths.map(function (p, i) {
      var s = el("path", { d: p.d, pathLength: "1", "stroke-dasharray": "1 1", "stroke-dashoffset": "1", "stroke-opacity": "0" });
      out.appendChild(s);
      fill.appendChild(el("path", { d: p.d, fill: p.acc ? ACC : INK }));
      return { node: s, delay: i * gap };
    });
    svg.appendChild(out); svg.appendChild(fill);
    return { svg: svg, out: out, fill: fill, lines: lines, vbW: sh.vbW };
  }
  function render(v, t) {
    for (var i = 0; i < v.lines.length; i++) {
      var l = v.lines[i], p = ease((t - l.delay) / DRAW);
      l.node.setAttribute("stroke-dashoffset", (1 - p).toFixed(4));
      l.node.setAttribute("stroke-opacity", p > 0 ? STROKE_OPACITY : 0);
    }
    var f = ease((t - FILL_AT) / FILL_MS);
    v.fill.setAttribute("opacity", f.toFixed(4));
    v.out.setAttribute("opacity", (1 - f).toFixed(4));
  }

  function start(views) {
    if (done) return;
    box = document.createElement("div");
    box.className = "lv-intro";
    box.setAttribute("aria-hidden", "true"); // decorativa: el contenido de la página sigue disponible
    views.forEach(function (v) { box.appendChild(v.svg); });
    document.body.appendChild(box);
    root.classList.remove("lv-intro-wait");
    views.forEach(function (v) {
      var w = v.svg.getBoundingClientRect().width;
      if (w > 0) v.out.setAttribute("stroke-width", (STROKE_PX * v.vbW / w).toFixed(3));
    });
    function skip(e) {
      if (e && e.type === "wheel") e.preventDefault();
      if (!outStart) { outStart = performance.now(); outMs = SKIP_MS; }
    }
    on(box, "click", skip);
    on(box, "wheel", skip, { passive: false });
    on(box, "touchstart", skip, { passive: true });
    on(window, "keydown", skip);
    function frame(now) {
      if (!t0) t0 = now;
      var t = now - t0;
      if (!outStart && t >= OUT_AT) outStart = now;
      for (var i = 0; i < views.length; i++) render(views[i], t);
      if (outStart) {
        var k = ease((now - outStart) / outMs);
        box.style.opacity = String(1 - k);
        if (k >= 1) return finish();
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
  }

  var shapes = Promise.all([read(SRC.g), read(SRC.c)]);
  function ready() {
    shapes.then(function (sh) { start([build("g", sh[0]), build("c", sh[1])]); }, finish);
  }
  // arranca apenas existe <body> (sin esperar a que termine de cargar toda la página: con una conexión
  // lenta, las fuentes externas podían retrasar el logo y dejar la cortina vacía unos segundos)
  var began = false;
  function begin() { if (began || !document.body) return; began = true; ready(); }
  (function waitBody(n) { if (began) return; if (document.body) return begin(); if (n < 500) setTimeout(function () { waitBody(n + 1); }, 10); })(0);
  document.addEventListener("DOMContentLoaded", begin);
  // si la pestaña queda oculta durante la intro, no tiene sentido seguirla: se quita
  on(document, "visibilitychange", function () { if (document.hidden) finish(); });
})();
