/* Inicio: al cargar la página, los stickers de la portada aparecen uno por uno,
   como si se fueran pegando (crecen desde pequeños con un leve giro y un rebote).
   - Usa las propiedades separadas scale / rotate / opacity: NO toca "transform",
     que es lo que usan los stickers para arrastrarse y girar (así no hay choques).
   - Si la intro del logo se está mostrando, espera a que termine.
   - "Reducir movimiento": los stickers aparecen directamente, sin animación.
   - Nunca deja stickers ocultos: si algo falla, a los 9 s se muestran igual. */
(function () {
  "use strict";
  var DUR = 560, GAP = 170, SAFETY_MS = 9000;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var root = document.documentElement;

  var css = document.createElement("style");
  css.textContent = [
    // ocultos mientras esperan su turno (solo durante la carga)
    "html.stk-pre [data-stk]:not([data-stk-in]){opacity:0}",
    "@keyframes stk-in{" +
      "0%{opacity:0;scale:.25;rotate:-14deg}" +
      "55%{opacity:1;scale:1.12;rotate:4deg}" +
      "78%{scale:.96;rotate:-1.5deg}" +
      "100%{opacity:1;scale:1;rotate:0deg}}",
    "[data-stk-in]{animation:stk-in " + DUR + "ms cubic-bezier(.3,1.3,.5,1) both}"
  ].join("\n");
  document.head.appendChild(css);
  root.classList.add("stk-pre");

  var started = false;
  function reveal() { root.classList.remove("stk-pre"); }
  var safety = setTimeout(reveal, SAFETY_MS);

  function run() {
    if (started) return;
    var els = document.querySelectorAll("[data-stk]");
    if (!els.length) return;
    started = true;
    clearTimeout(safety);
    for (var i = 0; i < els.length; i++) {
      els[i].style.animationDelay = (i * GAP) + "ms";
      els[i].setAttribute("data-stk-in", "");
    }
    // al terminar, quitar la marca para que no vuelva a animarse si el motor redibuja
    setTimeout(function () {
      reveal();
      var list = document.querySelectorAll("[data-stk-in]");
      for (var k = 0; k < list.length; k++) { list[k].removeAttribute("data-stk-in"); list[k].style.animationDelay = ""; }
    }, (els.length - 1) * GAP + DUR + 50);
  }
  // espera a que el motor monte los stickers y a que termine la intro del logo (si se muestra)
  function tryStart() {
    if (root.getAttribute("data-intro") === "on") return; // la intro avisa con "leevie:intro-fin"
    run();
  }
  document.addEventListener("leevie:intro-fin", function () { setTimeout(tryStart, 60); });
  (function wait(n) {
    if (started) return;
    if (document.querySelector("[data-stk]")) { tryStart(); if (started || root.getAttribute("data-intro") === "on") return; }
    if (n < 300) setTimeout(function () { wait(n + 1); }, 50);
    else reveal();
  })(0);
})();
