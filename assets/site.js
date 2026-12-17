/* Funciones compartidas por todas las páginas del portafolio:
   - Ventana emergente "Cotizar" (cualquier elemento con data-cotizar la abre)
   - Botones "Copiar" (data-copy="texto", data-ok="mensaje de confirmación")
   Datos de contacto en un solo lugar: */
(function () {
  var MAIL = "leevieart@gmail.com";
  var TEL = "+58 412-9890502";
  var TEL_LINK = "+584129890502";
  var WA = "584129890502";

  var T = {
    es: {
      close: "Cerrar", kicker: "Cotización", title: "Cotiza tu proyecto",
      intro: "Cuéntame qué necesitas y te respondo con una propuesta: alcance, tiempos y precio.",
      mail: "Correo", phone: "Teléfono", name: "Nombre", email: "Correo", service: "Servicio",
      services: ["Branding", "Diseño Gráfico", "Diseño Multimedia", "Otro"],
      when: "Plazo", whens: ["Lo antes posible", "2 – 4 semanas", "1 – 2 meses", "Flexible"],
      budget: "Presupuesto estimado", optional: "Opcional", details: "Detalles del proyecto",
      phoneF: "Teléfono / WhatsApp", send: "Enviar solicitud", sending: "Enviando…",
      hi: "Hola, me gustaría solicitar una cotización.",
      need: "Escribe tu nombre, un correo válido y los detalles del proyecto.",
      okTitle: "¡Solicitud enviada!", okText: "Gracias, {n}. Recibí tu solicitud y te responderé pronto a {e}.",
      okMore: "¿Prefieres hablar ya? Escríbeme por WhatsApp.", done: "Listo",
      fail: "No se pudo enviar en este momento. Escríbeme directo a " + MAIL + " o por WhatsApp."
    },
    en: {
      close: "Close", kicker: "Quote", title: "Get a quote",
      intro: "Tell me what you need and I'll reply with a proposal: scope, timeline and price.",
      mail: "Email", phone: "Phone", name: "Name", email: "Email", service: "Service",
      services: ["Branding", "Graphic Design", "Multimedia Design", "Other"],
      when: "Timeline", whens: ["As soon as possible", "2 – 4 weeks", "1 – 2 months", "Flexible"],
      budget: "Estimated budget", optional: "Optional", details: "Project details",
      phoneF: "Phone / WhatsApp", send: "Send request", sending: "Sending…",
      hi: "Hi, I'd like to request a quote.",
      need: "Add your name, a valid email and the project details.",
      okTitle: "Request sent!", okText: "Thanks, {n}. I got your request and will reply soon to {e}.",
      okMore: "Want to talk now? Message me on WhatsApp.", done: "Done",
      fail: "It couldn't be sent right now. Write to me at " + MAIL + " or on WhatsApp."
    }
  };

  var CSS = [
    ".qov{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:rgba(13,54,125,.55);backdrop-filter:blur(3px);color:var(--ink);font:500 16px/1.5 'Montserrat Alternates',sans-serif}",
    ".qbox{position:relative;width:min(1080px,100%);max-height:calc(100vh - 48px);overflow:auto;box-sizing:border-box;padding:48px;border:2px solid var(--ink);border-radius:28px;box-shadow:0 0 0 2px #558AE7,10px 10px 0 rgba(13,54,125,.35);background-color:var(--bg);background-image:linear-gradient(var(--g2) 1px,transparent 1px),linear-gradient(90deg,var(--g2) 1px,transparent 1px),linear-gradient(var(--g) 1px,transparent 1px),linear-gradient(90deg,var(--g) 1px,transparent 1px);background-size:120px 120px,120px 120px,24px 24px,24px 24px;animation:qin .4s cubic-bezier(.3,1.4,.5,1)}",
    "@keyframes qin{from{opacity:0;transform:translateY(18px) rotate(-1deg)}}",
    ".qx{position:absolute;top:18px;right:18px;width:44px;height:44px;padding:0!important}",
    ".qgrid{display:grid;grid-template-columns:1fr 1.1fr;gap:48px;align-items:center}",
    ".qci{display:grid;gap:12px;margin-top:28px}",
    ".qci a{display:flex;align-items:center;gap:14px;font-weight:700;font-size:18px;width:max-content}",
    ".qci .tag{min-width:72px;text-align:center}",
    ".qci a:hover span+span,.qci a:focus-visible span+span{text-decoration:underline}",
    ".fl{display:block;margin-bottom:14px;font-weight:700}",
    ".fi{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:12px;border:2px solid #0D367D;border-radius:10px;background:transparent;color:#0D367D;font-family:inherit;font-size:15px}",
    ".fi::placeholder{color:rgba(13,54,125,.5)}",
    ".f2{display:grid;grid-template-columns:1fr 1fr;gap:12px}",
    ".qerr{margin:0 0 14px;font-weight:700;font-size:14px;color:#B3261E}",
    ".qerr:empty{display:none}",
    ".qhp{position:absolute!important;left:-9999px!important;width:1px;height:1px;opacity:0}",
    ".qok{text-align:center;padding:24px 8px}.qok h3{font-size:30px;margin:0 0 12px}.qok p{margin:0 0 18px}",
    ".qbusy{opacity:.6;pointer-events:none}",
    "@media (max-width:820px){.qgrid{grid-template-columns:1fr;gap:28px}.qbox{padding:32px 22px}.f2{grid-template-columns:1fr}}"
  ].join("\n");

  function injectCss() {
    if (document.getElementById("site-shared-css")) return;
    var s = document.createElement("style");
    s.id = "site-shared-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function lang() {
    var on = document.querySelector(".hd .lang .on");
    return on && on.textContent.trim().toUpperCase() === "EN" ? "en" : "es";
  }

  function opts(list) {
    return list.map(function (o) { return "<option>" + o + "</option>"; }).join("");
  }

  var ov = null, lastFocus = null;

  function build(L) {
    var el = document.createElement("div");
    el.className = "qov";
    el.innerHTML =
      '<div class="qbox" role="dialog" aria-modal="true" aria-labelledby="q-title">' +
      '<button type="button" class="btn o sm qx" data-qclose aria-label="' + L.close + '">✕</button>' +
      '<div class="qgrid"><div>' +
      '<span class="tag">' + L.kicker + '</span>' +
      '<h2 class="sk" id="q-title" style="font-size:42px;margin-top:18px">' + L.title + '</h2>' +
      '<p class="inv-p" style="max-width:460px;margin:20px 0 0">' + L.intro + '</p>' +
      '<div class="qci">' +
      '<a href="mailto:' + MAIL + '"><span class="tag">' + L.mail + '</span><span>' + MAIL + '</span></a>' +
      '<a href="tel:' + TEL_LINK + '"><span class="tag">' + L.phone + '</span><span>' + TEL + '</span></a>' +
      '</div></div>' +
      '<form class="card" style="padding:32px;transform:rotate(-1deg)" novalidate>' +
      '<div class="f2"><label class="fl">' + L.name + '<input class="fi" name="qn" autocomplete="name"></label>' +
      '<label class="fl">' + L.email + '<input class="fi" name="qe" type="email" autocomplete="email"></label></div>' +
      '<div class="f2"><label class="fl">' + L.service + '<select class="fi" name="qs">' + opts(L.services) + '</select></label>' +
      '<label class="fl">' + L.when + '<select class="fi" name="qp">' + opts(L.whens) + '</select></label></div>' +
      '<div class="f2"><label class="fl">' + L.phoneF + '<input class="fi" name="qt" type="tel" autocomplete="tel" placeholder="' + L.optional + '"></label>' +
      '<label class="fl">' + L.budget + '<input class="fi" name="qb" placeholder="' + L.optional + '"></label></div>' +
      '<label class="qhp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>' +
      '<label class="fl" style="margin-bottom:20px">' + L.details + '<textarea class="fi" name="qd" rows="3"></textarea></label>' +
      '<p class="qerr" role="alert"></p>' +
      '<div style="display:flex;gap:12px;flex-wrap:wrap">' +
      '<button type="submit" class="btn" data-qmail>' + L.send + '</button>' +
      '<button type="button" class="btn o" data-qwa>WhatsApp</button>' +
      '</div></form></div></div>';

    var form = el.querySelector("form");
    var opened = Date.now();
    function val(n) { return (form.elements[n].value || "").trim(); }
    function message() {
      return [L.hi, "",
        L.name + ": " + val("qn"),
        L.email + ": " + val("qe"),
        L.phoneF + ": " + (val("qt") || "—"),
        L.service + ": " + val("qs"),
        L.when + ": " + val("qp"),
        L.budget + ": " + (val("qb") || "—"),
        "", L.details + ":", val("qd")].join("\n");
    }
    function err(t) { el.querySelector(".qerr").textContent = t || ""; }
    function ready(needEmail) {
      var miss = !val("qn") ? "qn" : (needEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val("qe"))) ? "qe" : !val("qd") ? "qd" : "";
      err(miss ? L.need : "");
      if (miss) form.elements[miss].focus();
      return !miss;
    }
    function waLink() { return "https://wa.me/" + WA + "?text=" + encodeURIComponent(message()); }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!ready(true)) return;
      var btn = form.querySelector("[data-qmail]");
      btn.textContent = L.sending; form.classList.add("qbusy");
      fetch("/api/cotizar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: val("qn"), email: val("qe"), phone: val("qt"), service: val("qs"), timeline: val("qp"),
          budget: val("qb"), details: val("qd"), lang: lang(), website: val("website"), elapsed: Date.now() - opened })
      }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) throw new Error("x"); }); })
        .then(function () {
          var n = val("qn"), m = val("qe"), wa = waLink();
          form.classList.remove("qbusy");
          form.innerHTML = '<div class="qok" role="status"><h3 class="sk">' + L.okTitle + '</h3><p></p><p style="font-size:14px">' + L.okMore + '</p>' +
            '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap"><button type="button" class="btn" data-qclose>' + L.done + '</button>' +
            '<a class="btn o" target="_blank" rel="noopener">WhatsApp</a></div></div>';
          form.querySelector(".qok p").textContent = L.okText.replace("{n}", n).replace("{e}", m);
          form.querySelector(".qok a").href = wa;
          form.querySelector("[data-qclose]").focus();
        })
        .catch(function () { form.classList.remove("qbusy"); btn.textContent = L.send; err(L.fail); });
    });
    el.querySelector("[data-qwa]").addEventListener("click", function () {
      if (!ready(false)) return;
      window.open(waLink(), "_blank", "noopener");
    });
    el.addEventListener("click", function (e) {
      if (e.target === el || e.target.closest("[data-qclose]")) close();
    });
    return el;
  }

  function open() {
    injectCss();
    lastFocus = document.activeElement;
    if (ov) ov.remove();
    ov = build(T[lang()]);
    document.body.appendChild(ov);
    document.body.style.overflow = "hidden";
    ov.querySelector("[name=qn]").focus();
  }

  function close() {
    if (!ov) return;
    ov.remove();
    ov = null;
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function copy(btn) {
    var text = btn.getAttribute("data-copy");
    var done = function () {
      btn.setAttribute("data-done", "");
      clearTimeout(btn._t);
      btn._t = setTimeout(function () { btn.removeAttribute("data-done"); }, 1600);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (_) {}
      ta.remove();
    }
  }

  // Menú ☰ en móvil: se añade al encabezado; despliega secciones, idioma y tema.
  function mobileNav() {
    var hd = document.querySelector(".hd");
    if (!hd) return;
    if (hd.querySelector(".mnav-btn")) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "mnav-btn"; b.setAttribute("aria-expanded", "false");
    b.setAttribute("aria-label", "Menú"); b.textContent = "☰";
    hd.appendChild(b);
  }
  function setNav(open) {
    document.documentElement.classList.toggle("mnav-open", open);
    var b = document.querySelector(".mnav-btn");
    if (b) { b.setAttribute("aria-expanded", open ? "true" : "false"); b.textContent = open ? "✕" : "☰"; }
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target : e.target.parentElement;
    if (t.closest(".mnav-btn")) { setNav(!document.documentElement.classList.contains("mnav-open")); return; }
    if (!document.documentElement.classList.contains("mnav-open")) return;
    if (t.closest(".hd nav a") || t.closest("[data-cotizar]") || !t.closest(".hd")) setNav(false);
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setNav(false); });
  // el encabezado lo monta el runtime: esperar a que exista y vigilar si se vuelve a montar
  (function waitHd(n) {
    if (document.querySelector(".hd")) {
      mobileNav();
      new MutationObserver(mobileNav).observe(document.body, { childList: true, subtree: true });
      return;
    }
    if (n < 200) setTimeout(function () { waitHd(n + 1); }, 50);
  })(0);

  // Acceso discreto al panel: 3 clics seguidos en el logo del encabezado → /admin.
  // Un clic normal sigue yendo al inicio (con una espera mínima para poder contar).
  var logoN = 0, logoT = null;
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest(".hd > a.sk");
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    clearTimeout(logoT);
    if (++logoN >= 3) { logoN = 0; location.href = "admin/"; return; }
    logoT = setTimeout(function () { logoN = 0; location.href = a.href; }, 380);
  }, true);
  // evita que el triple clic seleccione el texto del logo
  document.addEventListener("mousedown", function (e) {
    if (e.detail > 1 && e.target.closest && e.target.closest(".hd > a.sk")) e.preventDefault();
  }, true);

  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-cotizar]");
    if (t) { e.preventDefault(); open(); return; }
    var c = e.target.closest && e.target.closest("[data-copy]");
    if (c) { e.preventDefault(); copy(c); }
  });

  document.addEventListener("keydown", function (e) {
    if (!ov) return;
    if (e.key === "Escape") { close(); return; }
    if (e.key === "Tab") {
      var f = ov.querySelectorAll("button,input,select,textarea,a[href]");
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();
