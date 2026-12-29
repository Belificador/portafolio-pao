/* Contenido administrable del portafolio.
   Lee de Supabase (solo lo publicado) y pinta, dentro de los contenedores data-cms="…":
   - destacados  (Inicio y Portafolio): carrusel de proyectos destacados
   - categorias  (Inicio): tarjetas de categorías que enlazan al portafolio filtrado
   - filtros + resultados (Portafolio): filtros, búsqueda y grilla; ventana de pieza
   - detalle     (Caso de estudio / Pieza): página completa según ?p=slug
   Todo usa las mismas clases de diseño de las páginas (.card, .pc, .tag, .btn, .cats…). */
(function () {
  var C = window.SITE_CONFIG || {};
  var page = decodeURIComponent(location.pathname.split("/").pop() || "Main.dc.html");
  var claro = /-Claro\.dc\.html$/.test(page) || page === "Home-Claro.dc.html";
  var sfx = claro ? "-Claro" : "";
  var URLS = {
    portfolio: "Portafolio" + sfx + ".dc.html",
    proyecto: "Caso-de-Estudio" + sfx + ".dc.html",
    pieza: "Pieza" + sfx + ".dc.html"
  };

  var T = {
    es: {
      project: "Proyecto", piece: "Pieza", viewCase: "Ver →", viewPiece: "Ver pieza →",
      all: "Todos", projects: "Proyectos", pieces: "Piezas", search: "Buscar", clear: "Limpiar filtros",
      results: function (n) { return n + (n === 1 ? " resultado" : " resultados"); },
      none: "Sin resultados", noneText: "Prueba con otra categoría o limpia los filtros.",
      empty: "Pronto habrá proyectos aquí", emptyText: "Estoy preparando el portafolio. Vuelve pronto.",
      error: "No se pudo cargar el contenido.", retry: "Reintentar",
      notFound: "No encontré este proyecto", notFoundText: "Puede que ya no esté publicado.", back: "Ver portafolio",
      client: "Cliente", year: "Año", role: "Rol", deliverables: "Entregables",
      brief: "Brief", done: "Lo que se hizo", after: "Lo que sucedió después",
      prevProject: "← Proyecto anterior", nextProject: "Siguiente proyecto →",
      prevPiece: "← Pieza anterior", nextPiece: "Siguiente pieza →",
      category: "Categoría", close: "Cerrar ✕", piecePage: "Ver página de la pieza →",
      prev: "← Anterior", next: "Siguiente →", viewFilter: "Ver filtro →",
      viewAll: "Ver Todos", viewAllText: "Todo el trabajo en un solo lugar.", video: "Ver video", filters: "Filtros"
    },
    en: {
      project: "Project", piece: "Piece", viewCase: "View →", viewPiece: "View piece →",
      all: "All", projects: "Projects", pieces: "Pieces", search: "Search", clear: "Clear filters",
      results: function (n) { return n + (n === 1 ? " result" : " results"); },
      none: "No results", noneText: "Try another category or clear the filters.",
      empty: "Projects coming soon", emptyText: "I'm putting the portfolio together. Check back soon.",
      error: "The content couldn't be loaded.", retry: "Try again",
      notFound: "Project not found", notFoundText: "It may no longer be published.", back: "View portfolio",
      client: "Client", year: "Year", role: "Role", deliverables: "Deliverables",
      brief: "Brief", done: "What was done", after: "What happened next",
      prevProject: "← Previous project", nextProject: "Next project →",
      prevPiece: "← Previous piece", nextPiece: "Next piece →",
      category: "Category", close: "Close ✕", piecePage: "View piece page →",
      prev: "← Previous", next: "Next →", viewFilter: "View filter →",
      viewAll: "View All", viewAllText: "All the work in one place.", video: "Watch video", filters: "Filters"
    }
  };

  var CSS = [
    ".cms-marq{container-type:inline-size;overflow:hidden;padding:22px 0 30px;margin:-22px 0 -30px}",
    ".cms-marq.manual{overflow-x:auto;scrollbar-width:none}.cms-marq.manual::-webkit-scrollbar{display:none}",
    ".cms-track{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100cqw - 72px)/4);gap:24px;width:max-content;will-change:transform}",
    ".cms-img{display:block;width:100%;object-fit:cover;border:2px solid #558AE7;border-radius:12px;box-sizing:border-box;background:#0D367D}",
    ".cms-ph{display:flex;align-items:center;justify-content:center;text-align:center;padding:12px;width:100%;box-sizing:border-box;background:#0D367D;color:#EDE6D9;border:2px solid #558AE7;border-radius:12px;font-weight:700;font-size:14px}",
    ".cms-sk{background:linear-gradient(90deg,rgba(85,138,231,.25),rgba(85,138,231,.45),rgba(85,138,231,.25));background-size:200% 100%;animation:cmsk 1.2s linear infinite;border-radius:20px}",
    "@keyframes cmsk{to{background-position:-200% 0}}",
    ".cms-msg{text-align:center;padding:48px 24px;display:flex;flex-direction:column;align-items:center;gap:12px}",
    ".cms-msg h3{margin:0}.cms-msg p{margin:0}",
    ".cms-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:372px;grid-auto-flow:dense;gap:24px}",
    ".cms-grid .pc{display:flex;flex-direction:column}",
    ".cms-frame{aspect-ratio:4/3;overflow:hidden;border:2px solid #558AE7;border-radius:12px;background:#0D367D}.cms-frame .cms-img{width:100%;height:100%;border:0;border-radius:0}",
    ".tag.pz{background:#0D367D;color:#EDE6D9;box-shadow:0 0 0 1.5px #EDE6D9}",
    // Zoom al pasar el cursor por un proyecto: el de encima crece un poco y los demás se encogen.
    // Solo con mouse (no en pantallas táctiles) y sin "reducir movimiento".
    "@media (hover:hover) and (prefers-reduced-motion:no-preference){" +
      ".cms-track>.card,.cms-grid>*{position:relative;transition:transform .4s cubic-bezier(.22,1,.36,1),opacity .4s}" +
      ".cms-track:has(>.card:hover)>.card:not(:hover),.cms-grid:has(>*:hover)>*:not(:hover){transform:scale(.94);opacity:.85}" +
      ".cms-track>.card:hover,.cms-grid>*:hover{transform:scale(1.06);z-index:3}" +
    "}",
    ".cms-zoom{all:unset;display:block;cursor:zoom-in;flex:1;min-height:0}",
    ".cms-zoom:focus-visible{outline:3px solid #FFA93D;outline-offset:-3px}",
    ".cms-zoom img,.cms-zoom .cms-ph{height:100%;border-radius:12px}",
    ".cms-ov{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:rgba(13,54,125,.82);font:500 16px/1.5 'Montserrat Alternates',sans-serif}",
    ".cms-modal{width:min(1040px,100%);max-height:calc(100vh - 48px);overflow:auto;box-sizing:border-box;padding:28px;display:grid;grid-template-columns:1.2fr 1fr;gap:36px;border-radius:24px;animation:qin .35s cubic-bezier(.3,1.4,.5,1)}",
    "@keyframes qin{from{opacity:0;transform:translateY(18px) rotate(-1deg)}}",
    ".cms-modal .cms-img{aspect-ratio:4/3;object-fit:contain}",
    ".cms-gal{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:32px;align-items:start}",
    ".cms-gal img,.cms-gal video{display:block;width:100%;height:auto;border:2px solid #558AE7;border-radius:12px;box-sizing:border-box}",
    ".cms-video{position:relative;width:100%;aspect-ratio:16/9;border:2px solid #558AE7;border-radius:12px;overflow:hidden}.cms-video iframe{position:absolute;inset:0;width:100%;height:100%;border:0}",
    "@media (max-width:1000px){.cms-track{grid-auto-columns:calc((100cqw - 24px)/2)}.cms-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cms-modal{grid-template-columns:1fr}}",
    "@media (max-width:560px){.cms-gal>*{grid-column:1/-1!important}.cms-grid{grid-template-columns:minmax(0,1fr);grid-auto-rows:auto;gap:18px}.cms-grid>*{grid-column:auto!important}.cms-grid .pc{min-height:330px}}",
    "@media (max-width:900px){.cms-sep{display:none!important}.cms-q{margin-left:0!important;flex-basis:100%}.cms-q input{flex:1;width:auto!important}.cms-gal{gap:16px}.cms-modal{padding:18px;gap:18px;max-height:calc(100vh - 20px)}}"
  ].join("\n");

  // ---------------- utilidades ----------------
  function lang() {
    var on = document.querySelector(".hd .lang .on");
    return on && on.textContent.trim().toUpperCase() === "EN" ? "en" : "es";
  }
  function t() { return T[lang()]; }
  function f(o, field) { return (o && (o[field + "_" + lang()] || o[field + "_es"])) || ""; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function para(s) { return esc(s).replace(/\n/g, "<br>"); }
  function link(p) { return URLS[p.kind] + "?p=" + encodeURIComponent(p.slug); }
  function img(url, alt, style) {
    return url ? '<img class="cms-img" src="' + esc(url) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async" style="' + (style || "") + '">'
      : '<div class="cms-ph" style="' + (style || "") + '">' + esc(alt) + "</div>";
  }
  function msg(title, text, btn) {
    return '<div class="card cms-msg"><h3 class="sk" style="font-size:26px">' + esc(title) + "</h3><p>" + esc(text) + "</p>" + (btn || "") + "</div>";
  }

  // ---------------- datos ----------------
  var DATA = null, loading = null;
  function api(path) {
    return fetch(C.supabaseUrl.replace(/\/$/, "") + "/rest/v1/" + path, {
      headers: { apikey: C.supabaseAnonKey, Authorization: "Bearer " + C.supabaseAnonKey }
    }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  }
  function load() {
    if (loading) return loading;
    if (!C.supabaseUrl || !C.supabaseAnonKey) {
      loading = Promise.resolve({ categories: [], tags: [], projects: [] });
    } else {
      loading = Promise.all([
        api("categories?select=*&order=sort.asc,name_es.asc"),
        api("tags?select=*&order=sort.asc,name_es.asc"),
        api("projects?select=*,images:project_images(*),tags:project_tags(tag_id)&published=eq.true&order=sort.asc,created_at.desc")
      ]).then(function (r) {
        var cats = {}; r[0].forEach(function (c) { cats[c.id] = c; });
        r[2].forEach(function (p) {
          p.category = cats[p.category_id] || null;
          p.tagIds = (p.tags || []).map(function (x) { return x.tag_id; });
          p.images = (p.images || []).sort(function (a, b) { return a.sort - b.sort; });
        });
        return { categories: r[0], tags: r[1], projects: r[2] };
      });
    }
    loading.then(function (d) { DATA = d; }, function () { loading = null; });
    return loading;
  }

  // ---------------- tarjetas ----------------
  // Encuadre elegido en el panel, guardado al final del enlace de la portada: #encuadre=x,y,zoom
  function framed(url, alt) {
    if (!url) return img(url, alt, "aspect-ratio:4/3");
    var m = url.match(/#encuadre=(\d{1,3}),(\d{1,3}),(\d(?:\.\d+)?)$/);
    var x = m ? +m[1] : 50, y = m ? +m[2] : 50, z = m ? +m[3] : 1;
    return '<div class="cms-frame">' + img(url, alt, "object-position:" + x + "% " + y + "%;transform-origin:" + x + "% " + y + "%;transform:scale(" + z + ")") + "</div>";
  }
  function featuredCard(p) {
    var L = t();
    return '<div class="card">' + framed(p.cover_url, f(p, "title")) +
      '<p style="margin:14px 0 6px"><span class="tag' + (p.kind === "pieza" ? " pz" : "") + '">' + esc(f(p.category, "name") || (p.kind === "pieza" ? L.piece : L.project)) + "</span></p>" +
      '<h3 class="sk" style="font-size:20px">' + esc(f(p, "title")) + "</h3>" +
      '<a href="' + link(p) + '" style="font-weight:700;display:inline-block;margin-top:12px;text-decoration:underline">' + (p.kind === "pieza" ? L.viewPiece : L.viewCase) + "</a></div>";
  }
  function gridItem(p, i) {
    var L = t(), cat = esc(f(p.category, "name"));
    if (p.kind === "proyecto") {
      return '<div class="card" style="grid-column:span 2;display:flex;flex-direction:column;box-sizing:border-box">' +
        img(p.cover_url, f(p, "title"), "height:240px") +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:14px"><div>' +
        '<span class="tag">' + L.project.toUpperCase() + "</span>" + (cat ? ' <span class="tag o">' + cat + "</span>" : "") +
        '<h3 class="sk" style="font-size:22px;margin-top:8px">' + esc(f(p, "title")) + "</h3></div>" +
        '<a class="btn" href="' + link(p) + '" style="flex:none">' + L.viewCase + "</a></div></div>";
    }
    return '<div class="pc"><button class="cms-zoom" data-piece="' + i + '" aria-label="' + esc(f(p, "title")) + '">' + img(p.cover_url, f(p, "title"), "") + "</button>" +
      '<div style="padding:10px 14px 12px">' +
      '<span class="tag pz">' + L.piece.toUpperCase() + "</span>" + (cat ? ' <span class="tag o">' + cat + "</span>" : "") +
      '<a href="' + link(p) + '" style="display:block;margin-top:8px;font-size:14px;font-weight:700;text-decoration:underline">' + esc(f(p, "title")) + "</a></div></div>";
  }

  // ---------------- destacados (carrusel) ----------------
  // Cinta horizontal que avanza sola y sin cortes; se detiene con el cursor encima
  // (o al tocarla en el celular). Con "reducir movimiento" queda quieta y se desliza a mano.
  var SPEED = 40; // píxeles por segundo
  function renderFeatured(box) {
    var L = t(), list = DATA.projects.filter(function (p) { return p.featured; });
    if (!list.length) list = DATA.projects.slice(0, 8);
    if (!list.length) { box.innerHTML = msg(L.empty, L.emptyText); return; }
    var sec = box.closest("section") || document;
    var label = esc(sec.querySelector("h2") ? sec.querySelector("h2").textContent : "");
    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var cards = list.map(featuredCard).join("");
    if (still) {
      box.innerHTML = '<div class="cms-marq manual" tabindex="0" aria-label="' + label + '"><div class="cms-track">' + cards + "</div></div>";
      return;
    }
    // un "juego" con al menos 5 tarjetas (más de las que caben a la vista), y una copia
    // detrás para que el final empalme con el inicio
    var set = cards; while (set.split('class="card"').length - 1 < 5) set += cards;
    var copy = set.replace(/<a /g, '<a tabindex="-1" ');
    box.innerHTML = '<div class="cms-marq" aria-label="' + label + '"><div class="cms-track">' + set +
      '</div></div>';
    var track = box.querySelector(".cms-track"), n = track.children.length;
    track.insertAdjacentHTML("beforeend", copy);
    for (var i = n; i < track.children.length; i++) track.children[i].setAttribute("aria-hidden", "true");
    box._track = track; box._n = n; box._x = 0;
    if (box._wired) return;
    box._wired = true;
    var paused = false, last = 0;
    box.addEventListener("mouseenter", function () { paused = true; });
    box.addEventListener("mouseleave", function () { paused = false; });
    box.addEventListener("focusin", function () { paused = true; });
    box.addEventListener("focusout", function () { paused = false; });
    box.addEventListener("touchstart", function () { paused = true; }, { passive: true });
    box.addEventListener("touchend", function () { paused = false; });
    box.addEventListener("touchcancel", function () { paused = false; });
    (function frame(now) {
      var tr = box._track, dt = last ? Math.min(now - last, 50) : 0;
      last = now;
      if (tr && tr.isConnected && !paused) {
        var first = tr.children[0], twin = tr.children[box._n];
        var loop = twin ? twin.offsetLeft - first.offsetLeft : 0;
        if (loop > 0) {
          box._x = (box._x + SPEED * dt / 1000) % loop;
          tr.style.transform = "translateX(" + (-box._x) + "px)";
        }
      }
      requestAnimationFrame(frame);
    })(0);
  }

  // ---------------- categorías (Inicio) ----------------
  function renderCategories(box) {
    var L = t();
    var cells = DATA.categories.map(function (c) {
      return '<a href="' + URLS.portfolio + "?cat=" + encodeURIComponent(c.slug) + '#explorar" class="cat"><h3 class="sk" style="font-size:24px">' +
        esc(f(c, "name")) + "</h3><p>" + esc(f(c, "desc")) + "</p><b>" + L.viewFilter + "</b></a>";
    });
    cells.push('<a href="' + URLS.portfolio + '#explorar" class="cat"><h3 class="sk" style="font-size:24px">' + L.viewAll + "</h3><p>" + L.viewAllText + "</p><b>" + L.viewFilter + "</b></a>");
    box.innerHTML = cells.join("");
  }

  // ---------------- portafolio: filtros + resultados ----------------
  var S = null; // estado de filtros
  function initState() {
    var q = new URLSearchParams(location.search);
    S = { cat: q.get("cat") || "", kind: { proyectos: "proyecto", piezas: "pieza" }[q.get("tipo")] || "", tag: q.get("tag") || "", q: q.get("q") || "" };
  }
  function syncUrl() {
    var u = new URLSearchParams();
    if (S.cat) u.set("cat", S.cat);
    if (S.kind) u.set("tipo", S.kind === "proyecto" ? "proyectos" : "piezas");
    if (S.tag) u.set("tag", S.tag);
    if (S.q) u.set("q", S.q);
    var s = u.toString();
    try { history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + location.hash); } catch (_) {}
  }
  function matches(p) {
    if (S.cat && (!p.category || p.category.slug !== S.cat)) return false;
    if (S.kind && p.kind !== S.kind) return false;
    if (S.tag) {
      var tag = DATA.tags.filter(function (x) { return x.slug === S.tag; })[0];
      if (!tag || p.tagIds.indexOf(tag.id) < 0) return false;
    }
    if (S.q) {
      var tagNames = DATA.tags.filter(function (x) { return p.tagIds.indexOf(x.id) >= 0; })
        .map(function (x) { return x.name_es + " " + x.name_en; }).join(" ");
      var hay = [p.title_es, p.title_en, p.summary_es, p.summary_en, p.client, p.year,
        p.category ? p.category.name_es + " " + p.category.name_en : "", tagNames].join(" ").toLowerCase();
      if (hay.indexOf(S.q.toLowerCase().trim()) < 0) return false;
    }
    return true;
  }
  function renderFilters(box) {
    var L = t();
    var btn = function (key, val, label) {
      var on = S[key] === val;
      return '<button class="' + (on ? "btn" : "btn o") + '" aria-pressed="' + on + '" data-f="' + key + '" data-v="' + esc(val) + '">' + esc(label) + "</button>";
    };
    box.innerHTML =
      '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap" role="group" aria-label="' + L.filters + '">' +
      btn("cat", "", L.all) + DATA.categories.map(function (c) { return btn("cat", c.slug, f(c, "name")); }).join("") +
      '<span class="cms-sep" style="width:2px;height:32px;background:var(--ink);margin:0 6px"></span>' +
      btn("kind", "proyecto", L.projects) + btn("kind", "pieza", L.pieces) +
      '<label class="cms-q" style="margin-left:auto;font-weight:700;display:flex;gap:10px;align-items:center">' + L.search +
      '<input type="search" data-fq style="padding:12px 18px;border-radius:999px;border:2px solid var(--ink);background:transparent;color:var(--ink);font-family:inherit;font-size:15px;width:220px;max-width:100%;box-sizing:border-box"></label></div>' +
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:18px">' +
      DATA.tags.map(function (g) {
        var on = S.tag === g.slug;
        return '<button class="' + (on ? "tag" : "tag o") + '" aria-pressed="' + on + '" data-f="tag" data-v="' + esc(g.slug) + '">' + esc(f(g, "name")) + "</button>";
      }).join("") +
      '<button data-fclear style="background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer;text-decoration:underline;font-weight:700;margin-left:12px">' + L.clear + "</button>" +
      '<b style="margin-left:auto" aria-live="polite" data-fcount></b></div>';
    var input = box.querySelector("[data-fq]");
    input.value = S.q;
    if (!box._wired) {
      box._wired = true;
      box.addEventListener("click", function (e) {
        var b = e.target.closest("[data-f]");
        if (b) {
          var k = b.getAttribute("data-f"), v = b.getAttribute("data-v");
          S[k] = (S[k] === v && k !== "cat") || (k === "cat" && S.cat === v && v) ? "" : v;
          refresh();
          return;
        }
        if (e.target.closest("[data-fclear]")) {
          S = { cat: "", kind: "", tag: "", q: "" };
          box.querySelector("[data-fq]").value = "";
          refresh();
        }
      });
      box.addEventListener("input", function (e) {
        if (!e.target.matches("[data-fq]")) return;
        S.q = e.target.value;
        refresh();
      });
    }
  }
  function updateFilterButtons() {
    var box = document.querySelector('[data-cms="filtros"]');
    if (!box) return;
    box.querySelectorAll("[data-f]").forEach(function (b) {
      var on = S[b.getAttribute("data-f")] === b.getAttribute("data-v");
      var isTag = b.getAttribute("data-f") === "tag";
      b.className = on ? (isTag ? "tag" : "btn") : (isTag ? "tag o" : "btn o");
      b.setAttribute("aria-pressed", on);
    });
  }
  var shown = [];
  function renderResults(box) {
    var L = t();
    if (!DATA.projects.length) { box.innerHTML = msg(L.empty, L.emptyText); setCount(0); return; }
    shown = DATA.projects.filter(matches);
    setCount(shown.length);
    box.innerHTML = shown.length
      ? '<div class="cms-grid">' + shown.map(gridItem).join("") + "</div>"
      : msg(L.none, L.noneText, '<button class="btn" data-fclear2>' + L.clear + "</button>");
    if (!box._wired) {
      box._wired = true;
      box.addEventListener("click", function (e) {
        var z = e.target.closest("[data-piece]");
        if (z) { e.preventDefault(); openPiece(+z.getAttribute("data-piece")); return; }
        if (e.target.closest("[data-fclear2]")) {
          S = { cat: "", kind: "", tag: "", q: "" };
          var inp = document.querySelector("[data-fq]"); if (inp) inp.value = "";
          refresh();
        }
      });
    }
  }
  function setCount(n) {
    var c = document.querySelector("[data-fcount]");
    if (c) c.textContent = t().results(n);
  }
  function refresh() {
    syncUrl();
    updateFilterButtons();
    var r = document.querySelector('[data-cms="resultados"]');
    if (r) renderResults(r);
  }

  // ---------------- ventana de pieza ----------------
  var ov = null, lastFocus = null;
  function openPiece(i) {
    var p = shown[i]; if (!p) return;
    var pieces = shown.map(function (x, k) { return [x, k]; }).filter(function (x) { return x[0].kind === "pieza"; });
    var pos = pieces.findIndex(function (x) { return x[1] === i; });
    var L = t(), cat = f(p.category, "name");
    if (!ov) lastFocus = document.activeElement;
    closePiece(true);
    ov = document.createElement("div");
    ov.className = "cms-ov";
    ov.innerHTML = '<div class="card cms-modal" role="dialog" aria-modal="true" aria-labelledby="cms-pt">' +
      img(p.cover_url, f(p, "title"), "") +
      '<div style="display:flex;flex-direction:column;gap:14px"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px">' +
      '<span><span class="tag pz">' + L.piece.toUpperCase() + "</span>" + (cat ? ' <span class="tag o">' + esc(cat) + "</span>" : "") + "</span>" +
      '<button class="btn o" data-x style="padding:8px 16px">' + L.close + "</button></div>" +
      '<h2 class="sk" id="cms-pt" style="font-size:34px">' + esc(f(p, "title")) + "</h2>" +
      '<p style="margin:0">' + (cat ? "<b>" + L.category + "</b> " + esc(cat) + "<br>" : "") + (p.year ? "<b>" + L.year + "</b> " + esc(p.year) : "") + "</p>" +
      '<p style="margin:0">' + para(f(p, "summary")) + "</p>" +
      '<a href="' + link(p) + '" style="font-weight:700;text-decoration:underline">' + L.piecePage + "</a>" +
      '<div style="display:flex;gap:12px;margin-top:auto">' +
      '<button class="btn o" data-nav="-1"' + (pieces.length < 2 ? " disabled" : "") + ">" + L.prev + "</button>" +
      '<button class="btn" data-nav="1"' + (pieces.length < 2 ? " disabled" : "") + ">" + L.next + "</button></div></div></div>";
    ov.addEventListener("click", function (e) {
      if (e.target === ov || e.target.closest("[data-x]")) { closePiece(); return; }
      var n = e.target.closest("[data-nav]");
      if (n && pieces.length > 1) {
        var k = (pos + +n.getAttribute("data-nav") + pieces.length) % pieces.length;
        openPiece(pieces[k][1]);
      }
    });
    document.body.appendChild(ov);
    document.body.style.overflow = "hidden";
    ov.querySelector("[data-x]").focus();
  }
  function closePiece(keep) {
    if (!ov) return;
    ov.remove(); ov = null;
    if (keep) return;
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener("keydown", function (e) {
    if (!ov) return;
    if (e.key === "Escape") closePiece();
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      var b = ov.querySelector('[data-nav="' + (e.key === "ArrowRight" ? 1 : -1) + '"]');
      if (b) b.click();
    }
  });

  // ---------------- detalle (Caso de estudio / Pieza) ----------------
  function videoEmbed(url) {
    var m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
    if (m) return "https://www.youtube-nocookie.com/embed/" + m[1];
    m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return "https://player.vimeo.com/video/" + m[1];
    return "";
  }
  var SPAN = { full: 12, "two-thirds": 8, half: 6, third: 4, quarter: 3 };
  function media(url, alt) {
    var m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{10,})/);
    var src = m ? "https://drive.google.com/file/d/" + m[1] + "/preview" : videoEmbed(url);
    if (src) return '<div class="cms-video"><iframe src="' + esc(src) + '" title="' + esc(alt) + '" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>';
    if (/\.(mp4|webm)(\?|$)/i.test(url)) return '<video src="' + esc(url) + '" aria-label="' + esc(alt) + '" controls playsinline preload="metadata"></video>';
    return '<img src="' + esc(url) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async">';
  }
  function gallery(p) {
    var out = p.images.map(function (im) {
      return '<div style="grid-column:span ' + (SPAN[im.layout] || 12) + '">' + media(im.url, f(im, "alt") || f(p, "title")) + "</div>";
    });
    if (p.video_url) {
      var src = videoEmbed(p.video_url);
      out.push('<div style="grid-column:span 12">' + (src ? '<div class="cms-video"><iframe src="' + esc(src) + '" title="' + esc(f(p, "title")) + '" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>'
        : '<a class="btn" href="' + esc(p.video_url) + '" target="_blank" rel="noopener">' + t().video + "</a>") + "</div>");
    }
    return out.length ? '<section class="sec cms-gal">' + out.join("") + "</section>" : "";
  }
  function renderDetail(box) {
    var L = t();
    var kind = /^Pieza/.test(page) ? "pieza" : "proyecto";
    var slug = new URLSearchParams(location.search).get("p") || "";
    var list = DATA.projects.filter(function (x) { return x.kind === kind; });
    var p = list.filter(function (x) { return x.slug === slug; })[0];
    if (!p && !slug && list.length) p = list[0];
    if (!p) {
      box.innerHTML = '<section class="sec">' + msg(L.notFound, L.notFoundText, '<a class="btn" href="' + URLS.portfolio + '">' + L.back + "</a>") + "</section>";
      return;
    }
    document.title = f(p, "title") + " – Portafolio";
    var tags = DATA.tags.filter(function (g) { return p.tagIds.indexOf(g.id) >= 0; });
    var cat = f(p.category, "name");
    var head = '<div style="display:flex;gap:10px;margin-bottom:20px;flex-wrap:wrap">' +
      (kind === "pieza"
        ? '<span class="tag pz">' + L.piece.toUpperCase() + "</span>" + (cat ? '<span class="tag o">' + esc(cat) + "</span>" : "")
        : '<span class="tag">' + esc(cat || L.project) + "</span>") +
      tags.map(function (g) { return '<span class="tag o">' + esc(f(g, "name")) + "</span>"; }).join("") + "</div>" +
      '<h1 class="sk" style="font-size:72px">' + esc(f(p, "title")) + "</h1>" +
      (f(p, "summary") ? '<p style="font-size:20px;max-width:760px;margin:20px 0 36px">' + para(f(p, "summary")) + "</p>" : '<div style="height:36px"></div>');
    var meta = [[L.client, p.client], [L.year, p.year], [L.role, f(p, "role")], [L.deliverables, f(p, "deliverables")]]
      .filter(function (r) { return r[1]; })
      .map(function (r) { return '<div><small style="font-weight:700;letter-spacing:2px;text-transform:uppercase">' + esc(r[0]) + '</small><div class="sk" style="font-size:20px;margin-top:4px">' + esc(r[1]) + "</div></div>"; }).join("");
    var story = [[L.brief, f(p, "brief")], [L.done, f(p, "done")], [L.after, f(p, "after")]]
      .filter(function (r) { return r[1]; })
      .map(function (r) { return '<div><small style="font-weight:700;letter-spacing:2px;text-transform:uppercase">' + esc(r[0]) + '</small><p style="margin:4px 0 0">' + para(r[1]) + "</p></div>"; }).join("");
    var info = (meta || story) ? '<div class="card" style="padding:40px;display:grid;grid-template-columns:' + (meta && story ? "1fr 2fr" : "1fr") + ';gap:48px;border-radius:12px;border-style:dashed;border-width:3px">' +
      (meta ? '<div style="display:grid;gap:20px;align-content:start">' + meta + "</div>" : "") +
      (story ? '<div style="display:grid;gap:20px;align-content:start">' + story + "</div>" : "") + "</div>" : "";
    var i = list.indexOf(p), prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
    var nav = list.length > 1 ? '<section class="sec alt" style="display:grid;grid-template-columns:1fr 1fr;gap:32px">' +
      '<a href="' + link(prev) + '" class="card" style="padding:28px"><b>' + (kind === "pieza" ? L.prevPiece : L.prevProject) + '</b><h3 class="sk" style="font-size:26px;margin-top:10px">' + esc(f(prev, "title")) + "</h3></a>" +
      '<a href="' + link(next) + '" class="card" style="padding:28px;text-align:right"><b>' + (kind === "pieza" ? L.nextPiece : L.nextProject) + '</b><h3 class="sk" style="font-size:26px;margin-top:10px">' + esc(f(next, "title")) + "</h3></a></section>" : "";
    if (kind === "proyecto") {
      box.innerHTML = '<section class="sec" style="padding-bottom:32px">' + head + (p.cover_url ? img(p.cover_url, f(p, "title"), "max-height:520px") : "") + "</section>" +
        (info ? '<section class="sec alt">' + info + "</section>" : "") + gallery(p) + nav;
    } else {
      box.innerHTML = '<section class="sec" style="padding-bottom:32px">' + head + "</section>" +
        (p.cover_url ? '<section class="sec alt"><img src="' + esc(p.cover_url) + '" alt="' + esc(f(p, "title")) + '" style="display:block;max-width:100%;max-height:80vh;margin:0 auto;border:2px solid #558AE7;border-radius:12px"></section>' : "") +
        (info ? '<section class="sec">' + info + "</section>" : "") + gallery(p) + nav;
    }
  }

  // ---------------- stickers (Inicio) ----------------
  // Las 4 posiciones existen en la plantilla ([data-stk]); aquí se les pone el sticker elegido en el admin.
  // Se usan atributos data-* + CSS (el runtime no los toca al re-pintar). Sin stickers visibles → quedan los de ejemplo.
  var STK = null, stkWatch = null;
  var STK_CSS = [
    "[data-stk-set]>span:not(.stk-t){display:none!important}",
    "[data-stk-off]{display:none!important}",
    "[data-stk-size=s]{width:130px!important;height:130px!important}",
    "[data-stk-size=m]{width:175px!important;height:175px!important}",
    "[data-stk-size=l]{width:225px!important;height:225px!important}",
    "[data-stk-kind=imagen]{background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important}",
    "[data-stk-kind=imagen] .stk-i{width:100%;height:100%;object-fit:contain;pointer-events:none;-webkit-user-drag:none;user-select:none;filter:drop-shadow(0 6px 0 rgba(13,54,125,.35))}",
    "[data-stk-kind=texto][data-stk-color=naranja]{background:#FFA93D!important;color:#0D367D!important}",
    "[data-stk-kind=texto][data-stk-color=crema]{background:#EDE6D9!important;color:#0D367D!important}",
    "[data-stk-kind=texto][data-stk-color=azul]{background:#0D367D!important;color:#EDE6D9!important}",
    "[data-stk-kind=texto][data-stk-shape=circulo]{border-radius:50%!important}",
    "[data-stk-kind=texto][data-stk-shape=redondeado]{border-radius:24px!important}",
    ".stk-t{padding:10px;line-height:1.05;overflow-wrap:anywhere;pointer-events:none}",
    "[data-stk-size=s] .stk-t{font-size:17px}[data-stk-size=m] .stk-t{font-size:21px}[data-stk-size=l] .stk-t{font-size:26px}"
  ].join("\n");
  function applyStickers() {
    var els = document.querySelectorAll("[data-stk]");
    if (!STK || !STK.length || !els.length) return;
    var L = lang();
    els.forEach(function (el, i) {
      var s = STK[i];
      if (!s) { el.setAttribute("data-stk-off", ""); return; }
      el.removeAttribute("data-stk-off");
      el.setAttribute("data-stk-set", s.id);
      el.setAttribute("data-stk-kind", s.kind);
      el.setAttribute("data-stk-size", s.size || "m");
      el.setAttribute("data-stk-color", s.color || "naranja");
      el.setAttribute("data-stk-shape", s.shape || "redondeado");
      var mine = el.querySelector(".stk-i,.stk-t");
      if (s.kind === "imagen") {
        if (!mine || mine.className !== "stk-i") {
          if (mine) mine.remove();
          mine = document.createElement("img"); mine.className = "stk-i"; mine.alt = ""; mine.draggable = false; mine.decoding = "async";
          el.appendChild(mine);
        }
        if (mine.getAttribute("src") !== s.image_url) mine.src = s.image_url;
      } else {
        if (!mine || mine.className !== "sk stk-t") {
          if (mine) mine.remove();
          mine = document.createElement("span"); mine.className = "sk stk-t"; el.appendChild(mine);
        }
        mine.textContent = s["text_" + L] || s.text_es || "";
      }
    });
    // el runtime puede volver a montar los stickers: re-aplicar si cambian
    var host = els[0].parentNode;
    if (!stkWatch && host) {
      stkWatch = new MutationObserver(function () {
        var e = document.querySelectorAll("[data-stk]");
        for (var k = 0; k < e.length; k++) if (STK[k] && !e[k].querySelector(".stk-i,.stk-t")) return applyStickers();
      });
      stkWatch.observe(host, { childList: true, subtree: true });
      var lg = document.querySelector(".hd .lang");
      if (lg) new MutationObserver(applyStickers).observe(lg, { subtree: true, attributes: true, attributeFilter: ["class"] });
    }
  }
  function bootStickers() {
    if (!C.supabaseUrl || !C.supabaseAnonKey) return;
    // solo las páginas con stickers (Inicio) piden los datos
    if (!/^(Main|Home-Claro)\.dc\.html$/.test(page)) return;
    var ask = api("stickers?select=id,kind,image_url,text_es,text_en,color,shape,size&visible=eq.true&order=sort.asc,created_at.asc&limit=4");
    (function wait(n) {
      if (!document.querySelector("[data-stk]")) { if (n < 200) setTimeout(function () { wait(n + 1); }, 50); return; }
      ask.then(function (rows) {
        STK = rows || [];
        if (!STK.length) return; // sin stickers elegidos → quedan los de ejemplo
        var st = document.createElement("style"); st.textContent = STK_CSS; document.head.appendChild(st);
        applyStickers();
      }, function () { /* si falla, quedan los de ejemplo */ });
    })(0);
  }

  // ---------------- Sobre mí: habilidades (logos) y link del currículum ----------------
  // Las habilidades y el link se editan en el panel → pestaña "Sobre mí".
  var SKL_CSS = [
    ".skl{display:inline-flex;align-items:center;justify-content:center;width:84px;height:84px;transition:transform .25s cubic-bezier(.3,1.6,.5,1)}",
    ".skl:nth-child(odd){transform:rotate(-6deg)}.skl:nth-child(even){transform:rotate(5deg)}",
    ".skl:hover{transform:rotate(0) scale(1.12)}",
    // borde crema + línea azul + sombra: el mismo acabado de los stickers del sitio
    ".skl img{max-width:100%;max-height:100%;object-fit:contain;pointer-events:none;-webkit-user-drag:none;user-select:none;" +
      "filter:drop-shadow(3px 0 0 #EDE6D9) drop-shadow(-3px 0 0 #EDE6D9) drop-shadow(0 3px 0 #EDE6D9) drop-shadow(0 -3px 0 #EDE6D9)" +
      " drop-shadow(1.5px 0 0 #0D367D) drop-shadow(-1.5px 0 0 #0D367D) drop-shadow(0 1.5px 0 #0D367D) drop-shadow(0 -1.5px 0 #0D367D)" +
      " drop-shadow(0 5px 0 rgba(13,54,125,.35))}",
    "[data-cv][aria-disabled=true]{opacity:.45;pointer-events:none}",
    "@media (max-width:900px){.skl{width:64px;height:64px}}"
  ].join("\n");
  // Perfil (tarjeta y presentación): devuelve los textos que reemplazan a los de ejemplo
  var profile = null;
  window.perfilVals = function (en) {
    var p = profile || {};
    var filled = Object.keys(p).some(function (k) { return /^(profile|avatar)_/.test(k) && p[k]; });
    var out = { avBg: "#0D367D", avTxt: "[Avatar]", avAlt: "Avatar", r1: "flex", r2: "flex", r3: "flex", r4: "flex", r5: "block" };
    if (!filled) return out;
    function val(k) { return (en && p["profile_" + k + "_en"]) || p["profile_" + k + "_es"] || ""; }
    var birth = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.profile_birth || "");
    var rows = [val("location"), val("gender"), val("nationality"), birth ? birth[3] + " / " + birth[2] + " / " + birth[1] : ""];
    rows.forEach(function (v, i) {
      out["u" + (i * 2 + 2)] = v;
      out["r" + (i + 1)] = v ? "flex" : "none";
    });
    out.u9 = val("status"); out.r5 = out.u9 ? "block" : "none";
    if (p.profile_name) { out.t5 = p.profile_name; out.avAlt = p.profile_name; }
    if (val("role")) out.t6 = val("role");
    if (val("headline")) out.u10 = val("headline");
    if (val("bio")) out.u11 = val("bio");
    if (/^https?:\/\/[^\s"'();\\]+$/.test(p.avatar_url || "")) { out.avBg = 'url("' + p.avatar_url + '") center/cover no-repeat #0D367D'; out.avTxt = ""; }
    return out;
  };
  var SKL_DEMO = ["[Figma]", "[Illustrator]", "[After Effects]", "[Photoshop]", "[InDesign]", "[Premiere Pro]"];
  function bootAbout() {
    if (!/^Sobre-Mi(-Claro)?\.dc\.html$/.test(page)) return;
    var st = document.createElement("style"); st.textContent = SKL_CSS; document.head.appendChild(st);
    var ok = C.supabaseUrl && C.supabaseAnonKey;
    var skills = null, cv = null;
    var askSkills = ok ? api("skills?select=name,image_url&visible=eq.true&order=sort.asc,created_at.asc") : Promise.resolve([]);
    var askCv = ok ? api("site_settings?select=key,value") : Promise.resolve([]);
    function paint() {
      var box = document.querySelector("[data-skills]");
      if (box && skills && box.getAttribute("data-skills") !== "ok") {
        box.setAttribute("data-skills", "ok");
        box.innerHTML = skills.length
          ? skills.map(function (s) {
              return '<span class="skl" title="' + esc(s.name) + '"><img src="' + esc(s.image_url) + '" alt="' + esc(s.name) + '" loading="lazy" decoding="async"></span>';
            }).join("")
          : SKL_DEMO.map(function (n) { return '<div class="st bd sk" style="font-size:16px">' + esc(n) + "</div>"; }).join("");
      }
      var a = document.querySelector("[data-cv]");
      if (a && a.getAttribute("data-cv") !== "ok") {
        a.setAttribute("data-cv", "ok");
        if (cv) { a.href = cv; a.removeAttribute("aria-disabled"); }
        else { a.removeAttribute("href"); a.setAttribute("aria-disabled", "true"); }
      }
    }
    Promise.all([
      askSkills.then(function (r) { skills = r || []; }, function () { skills = []; }),
      askCv.then(function (r) {
        profile = {};
        (r || []).forEach(function (x) { profile[x.key] = String(x.value || "").trim(); });
        window.dispatchEvent(new Event("perfil"));
        var v = profile.cv_url || "";
        cv = /^https?:\/\/\S+$/i.test(v) ? v : "";
      }, function () { cv = ""; })
    ]).then(function () {
      paint();
      // el runtime puede volver a montar la sección (idioma/tema): volver a pintar
      new MutationObserver(paint).observe(document.documentElement, { childList: true, subtree: true });
    });
  }

  // ---------------- arranque ----------------
  function skeleton() {
    document.querySelectorAll("[data-cms]").forEach(function (b) {
      var k = b.getAttribute("data-cms");
      if (b.childElementCount) return;
      if (k === "destacados") b.innerHTML = '<div class="cms-sk" style="height:360px"></div>';
      else if (k === "resultados") b.innerHTML = '<div class="cms-sk" style="height:372px"></div>';
      else if (k === "detalle") b.innerHTML = '<section class="sec"><div class="cms-sk" style="height:520px"></div></section>';
    });
  }
  function renderAll() {
    document.querySelectorAll("[data-cms]").forEach(function (b) {
      var k = b.getAttribute("data-cms");
      if (k === "destacados") renderFeatured(b);
      else if (k === "categorias") renderCategories(b);
      else if (k === "filtros") renderFilters(b);
      else if (k === "resultados") renderResults(b);
      else if (k === "detalle") renderDetail(b);
    });
  }
  function failAll() {
    var L = t();
    document.querySelectorAll("[data-cms]").forEach(function (b) {
      if (b.getAttribute("data-cms") === "filtros" || b.getAttribute("data-cms") === "categorias") { b.innerHTML = ""; return; }
      b.innerHTML = msg(L.error, "", '<button class="btn" data-cms-retry>' + L.retry + "</button>");
    });
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-cms-retry]")) { skeletonReset(); start(); }
  });
  function skeletonReset() {
    document.querySelectorAll("[data-cms]").forEach(function (b) { b.innerHTML = ""; });
    skeleton();
  }
  var langWatch = null, didHash = false;
  function start() {
    load().then(function () {
      if (!S) initState();
      renderAll();
      if (!didHash && location.hash) {
        didHash = true;
        var el = document.getElementById(location.hash.slice(1));
        if (el) setTimeout(function () { el.scrollIntoView(); }, 30);
      }
      var lg = document.querySelector(".hd .lang");
      if (lg && !langWatch) {
        langWatch = new MutationObserver(function () { closePiece(); renderAll(); });
        langWatch.observe(lg, { subtree: true, attributes: true, attributeFilter: ["class"] });
      }
    }, failAll);
  }
  function boot() {
    if (!document.querySelector("[data-cms]")) {
      if ((boot.n = (boot.n || 0) + 1) < 200) return setTimeout(boot, 50);
      return;
    }
    var s = document.createElement("style");
    s.textContent = CSS;
    document.head.appendChild(s);
    skeleton();
    start();
  }
  load(); // empieza a pedir datos mientras la página se monta
  bootStickers();
  bootAbout();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
