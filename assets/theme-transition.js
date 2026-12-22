/* Transición al cambiar de tema (botón sol/luna del encabezado, button.sw).
   El tema nuevo se expande como un círculo que nace desde el botón y cubre la página
   (de oscuro a claro entra el crema; de claro a oscuro entra el azul marino: es la página real ya cambiada),
   y los títulos visibles vuelven a entrar con un barrido inclinado, escalonados.
   - No toca las plantillas: intercepta el clic, abre una View Transition y deja pasar el clic real
     para que el motor cambie el tema como siempre (clase dk/lt del contenedor .mat.pg).
   - Sin soporte de View Transitions o con "reducir movimiento": cambio instantáneo, como antes.
   - Basado en el análisis de animacionesvid/animacióntema.mp4 (círculo ~480 ms, títulos 420 ms cada 70 ms). */
(function () {
  "use strict";
  var CIRCLE_MS = 480, TITLE_MS = 420, TITLE_GAP = 70, MAX_TITLES = 6, WAIT_MS = 600;
  var EASE = "cubic-bezier(.22, 1, .36, 1)";
  if (typeof document.startViewTransition !== "function") return; // navegador sin soporte: queda el cambio instantáneo

  var css = document.createElement("style");
  css.textContent = [
    // sin el fundido por defecto: lo viejo queda quieto debajo y lo nuevo entra recortado en círculo
    "::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}",
    "::view-transition-new(root){z-index:2}",
    "@keyframes tt-in{from{opacity:.35;transform:translateY(18px) skewX(-12deg)}to{opacity:1;transform:none}}",
    ".tt-in{animation:tt-in " + TITLE_MS + "ms " + EASE + " both;transform-origin:0 100%}"
  ].join("\n");
  document.head.appendChild(css);

  var busy = false, passing = false;
  function reduced() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function themeOf(btn) {
    var pg = btn.closest(".pg") || document.querySelector(".mat.pg");
    return pg ? (pg.classList.contains("lt") ? "lt" : "dk") : null;
  }
  // espera a que el motor cambie la clase del tema (o se rinde a los 600 ms para no trabar nada).
  // Ojo: durante una View Transition el navegador pausa el dibujo y requestAnimationFrame no corre;
  // por eso se usa un MutationObserver + setTimeout, que sí funcionan en ese momento.
  function current() {
    var pg = document.querySelector(".mat.pg");
    return pg ? (pg.classList.contains("lt") ? "lt" : "dk") : null;
  }
  function waitForChange(before) {
    return new Promise(function (resolve) {
      if (current() !== before) return resolve(); // el motor ya lo cambió al recibir el clic
      var mo = new MutationObserver(function () { if (current() !== before) end(); });
      var timer = setTimeout(end, WAIT_MS);
      function end() { mo.disconnect(); clearTimeout(timer); resolve(); }
      mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["class"], childList: true });
    });
  }
  // títulos dentro de la pantalla: vuelven a entrar (solo los que no tienen ya un giro propio)
  function replayTitles() {
    var vh = window.innerHeight, n = 0;
    var list = document.querySelectorAll(".pg h1.sk, .pg h2.sk");
    for (var i = 0; i < list.length && n < MAX_TITLES; i++) {
      var h = list[i], r = h.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh || !r.width) continue;
      if (getComputedStyle(h).transform !== "none") continue; // no pisar transformaciones de la plantilla
      h.classList.remove("tt-in");
      void h.offsetWidth; // reinicia la animación si se pulsa dos veces seguidas
      h.style.animationDelay = (n * TITLE_GAP) + "ms";
      h.classList.add("tt-in");
      h.addEventListener("animationend", function done(ev) {
        if (ev.animationName !== "tt-in") return;
        this.classList.remove("tt-in"); this.style.animationDelay = "";
        this.removeEventListener("animationend", done);
      });
      n++;
    }
  }

  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("button.sw");
    if (!btn || passing) return;          // el clic que dejamos pasar llega al motor sin tocarlo
    if (reduced()) return;                // reducir movimiento: cambio instantáneo de siempre
    e.preventDefault();
    e.stopImmediatePropagation();         // el motor recibe el clic dentro de la transición
    if (busy) return;                     // clics repetidos mientras dura la transición: se ignoran
    busy = true;

    var r = btn.getBoundingClientRect();
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    var R = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    var before = themeOf(btn);

    var vt;
    try {
      vt = document.startViewTransition(function () {
        passing = true;
        try { btn.click(); } finally { passing = false; }
        return waitForChange(before).then(replayTitles);
      });
    } catch (err) {
      busy = false; passing = true; try { btn.click(); } finally { passing = false; } return;
    }
    vt.ready.then(function () {
      document.documentElement.animate(
        { clipPath: ["circle(0px at " + x + "px " + y + "px)", "circle(" + R + "px at " + x + "px " + y + "px)"] },
        { duration: CIRCLE_MS, easing: EASE, pseudoElement: "::view-transition-new(root)" }
      );
    }).catch(function () { /* si la transición se omite, el tema ya cambió igual */ });
    vt.finished.then(function () { busy = false; }, function () { busy = false; });
  }, true);
})();
