// Panel de administración del portafolio (Supabase: Auth + Postgres + Storage).
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const C = window.SITE_CONFIG || {};
const app = document.getElementById("app");
const BUCKET = "portafolio";

// ---------------------------------------------------------------- utilidades
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    const aria = k.startsWith("aria-");
    if (v == null || (v === false && !aria)) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = !!v;
    else el.setAttribute(k, v === true && !aria ? "" : String(v));
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const $ = (sel, root = document) => root.querySelector(sel);
let toastT;
function toast(text, bad) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.className = "show" + (bad ? " bad" : "");
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.className = bad ? "bad" : ""), bad ? 5000 : 2600);
}
function fail(e, what) {
  console.error(e);
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/duplicate key|23505/.test(m)) return toast(`${what}: ese enlace (slug) ya existe, usa otro.`, true);
  toast(`${what}: ${m}`, true);
}
function slugify(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}
function fmtDate(iso) {
  return new Date(iso).toLocaleString("es", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function uuid() {
  return crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
}
async function confirmDo(text) { return window.confirm(text); }

// ---------------------------------------------------------------- arranque
if (!C.supabaseUrl || !C.supabaseAnonKey) {
  app.replaceChildren(h("div", { class: "wrap" }, h("div", { class: "card login" },
    h("h1", {}, "Falta configurar"),
    h("p", {}, "Completa supabaseUrl y supabaseAnonKey en assets/config.js para usar el panel."))));
  throw new Error("Supabase no configurado");
}
const sb = createClient(C.supabaseUrl, C.supabaseAnonKey);

const state = { view: "solicitudes", quotes: [], qFilter: "nueva", qSearch: "", qSel: null, projects: [], categories: [], tags: [], pFilter: { kind: "", cat: "", status: "", q: "" } };
let dirty = false;
window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

// setTimeout: no llamar a Supabase dentro del callback de auth (evita bloqueos internos)
sb.auth.onAuthStateChange((_ev, session) => { setTimeout(() => route(session), 0); });
sb.auth.getSession().then(({ data }) => route(data.session));

let lastKey = undefined;
async function route(session) {
  const uid = session && session.user ? session.user.id : null;
  let aal = null;
  if (uid) aal = (await sb.auth.mfa.getAuthenticatorAssuranceLevel()).data || {};
  const key = uid ? uid + ":" + aal.currentLevel : null;
  if (key === lastKey) return;
  lastKey = key;
  if (!uid) return renderLogin();
  const { data, error } = await sb.from("admins").select("user_id").eq("user_id", uid).maybeSingle();
  if (error || !data) return renderNoAccess(session.user.email);
  // Doble verificación obligatoria: sin el código de la app la base de datos no entrega nada.
  if (aal.currentLevel !== "aal2") return aal.nextLevel === "aal2" ? renderMfaVerify() : renderMfaEnroll();
  await loadTaxonomy();
  go(location.hash.replace("#", "") || "solicitudes");
}

// ---------------------------------------------------------------- login
function renderLogin() {
  const err = h("p", { class: "err" });
  const email = h("input", { class: "in", type: "email", autocomplete: "username", required: true });
  const pass = h("input", { class: "in", type: "password", autocomplete: "current-password", required: true });
  const btn = h("button", { class: "btn", type: "submit" }, "Entrar");
  const form = h("form", { class: "card login", onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = ""; btn.disabled = true; btn.textContent = "Entrando…";
    const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
    btn.disabled = false; btn.textContent = "Entrar";
    if (error) err.textContent = /invalid/i.test(error.message) ? "Correo o contraseña incorrectos." : error.message;
  } },
    h("h1", {}, "Panel"), h("p", { class: "muted", style: "margin:0 0 20px" }, "Solicitudes y proyectos del portafolio."),
    err,
    h("label", { class: "fld" }, "Correo", email),
    h("label", { class: "fld" }, "Contraseña", pass),
    h("div", { class: "acts", style: "margin-top:8px" }, btn));
  app.replaceChildren(h("div", { class: "wrap" }, form));
  email.focus();
}
// ---------------------------------------------------------------- doble verificación (2FA)
function codeForm({ title, intro, extra, submitLabel, onCode }) {
  const err = h("p", { class: "err" });
  const code = h("input", { class: "in", inputmode: "numeric", autocomplete: "one-time-code", pattern: "[0-9]{6}", maxlength: 6, placeholder: "000000", required: true,
    style: "font-size:26px;letter-spacing:.35em;text-align:center;max-width:240px" });
  const btn = h("button", { class: "btn", type: "submit" }, submitLabel);
  const form = h("form", { class: "card login", style: "max-width:520px", onsubmit: async (e) => {
    e.preventDefault();
    const v = code.value.replace(/\D/g, "");
    if (v.length !== 6) { err.textContent = "Escribe los 6 dígitos que muestra la app."; return code.focus(); }
    err.textContent = ""; btn.disabled = true; btn.textContent = "Verificando…";
    const msg = await onCode(v);
    btn.disabled = false; btn.textContent = submitLabel;
    if (msg) { err.textContent = msg; code.value = ""; code.focus(); }
  } },
    h("h1", {}, title), h("p", { style: "margin:0 0 18px" }, intro), extra || null, err,
    h("label", { class: "fld" }, "Código de 6 dígitos", code),
    h("div", { class: "acts", style: "margin-top:8px;align-items:center" }, btn,
      h("button", { type: "button", class: "btn o sm", onclick: () => sb.auth.signOut() }, "Cerrar sesión")));
  app.replaceChildren(h("div", { class: "wrap" }, form));
  code.focus();
}
async function afterVerify(error) {
  if (error) return /invalid|expired|code/i.test(error.message) ? "Código incorrecto o vencido. Espera el siguiente y vuelve a intentar." : error.message;
  const { data } = await sb.auth.getSession();
  route(data.session);
  return "";
}
async function renderMfaVerify() {
  const { data, error } = await sb.auth.mfa.listFactors();
  const f = !error && data && data.totp && data.totp[0];
  if (!f) return renderMfaEnroll();
  codeForm({
    title: "Verificación",
    intro: "Abre tu app de códigos (Google Authenticator, Authy…) y escribe el código de “Panel”.",
    submitLabel: "Entrar",
    onCode: async (code) => afterVerify((await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code })).error),
  });
}
async function renderMfaEnroll() {
  app.replaceChildren(h("p", { class: "boot" }, "Preparando la doble verificación…"));
  const lf = await sb.auth.mfa.listFactors();
  for (const f of (lf.data && lf.data.all) || []) if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Panel " + Date.now().toString(36), issuer: "Portafolio" });
  if (error) {
    app.replaceChildren(h("div", { class: "wrap" }, h("div", { class: "card login" }, h("h1", {}, "Error"), h("p", {}, error.message),
      h("button", { class: "btn", onclick: () => sb.auth.signOut() }, "Cerrar sesión"))));
    return;
  }
  const secret = data.totp.secret;
  const extra = h("div", {},
    h("ol", { style: "margin:0 0 16px;padding-left:20px;display:grid;gap:8px" },
      h("li", {}, "Instala ", h("b", {}, "Google Authenticator"), " o ", h("b", {}, "Authy"), " en tu celular."),
      h("li", {}, "En la app toca ", h("b", {}, "+"), " y escanea este código:",
        h("img", { src: data.totp.qr_code, alt: "Código QR para vincular la app", width: 200, height: 200, style: "display:block;margin-top:10px;background:#fff;border:2px solid #0D367D;border-radius:12px;padding:8px" })),
      h("li", {}, "¿No puedes escanear? Escribe esta clave en la app: ",
        h("code", { style: "font-weight:700;word-break:break-all" }, secret), " ",
        h("button", { type: "button", class: "btn o sm", onclick: () => navigator.clipboard.writeText(secret).then(() => toast("Clave copiada")) }, "Copiar")),
      h("li", {}, "Escribe abajo el código de 6 dígitos que aparece.")),
    h("p", { class: "muted", style: "margin:0 0 16px;font-size:13px" }, "Consejo: escanéalo también en un segundo dispositivo como respaldo, por si pierdes el celular."));
  codeForm({
    title: "Activa la doble verificación",
    intro: "Para proteger el panel, además de la contraseña se pide un código que cambia cada 30 segundos. Solo se configura una vez.",
    extra,
    submitLabel: "Activar y entrar",
    onCode: async (code) => afterVerify((await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code })).error),
  });
}

function renderNoAccess(mail) {
  app.replaceChildren(h("div", { class: "wrap" }, h("div", { class: "card login" },
    h("h1", {}, "Sin acceso"),
    h("p", {}, `La cuenta ${mail} no es administradora. Agrégala en Supabase (ver README) o entra con otra cuenta.`),
    h("button", { class: "btn", onclick: () => sb.auth.signOut() }, "Cerrar sesión"))));
}

// ---------------------------------------------------------------- estructura
function shell(content) {
  const nuevas = state.quotes.filter((q) => q.status === "nueva").length;
  const tab = (id, label, extra) => h("button", { class: "tab", "aria-current": state.view === id ? "page" : null, onclick: () => go(id) }, label, extra);
  app.replaceChildren(h("div", { class: "wrap" },
    h("header", { class: "top" },
      h("span", { class: "logo" }, "Panel"),
      h("nav", { "aria-label": "Secciones" },
        tab("solicitudes", "Solicitudes", nuevas ? h("span", { class: "badge", "aria-label": `${nuevas} nuevas` }, nuevas) : null),
        tab("proyectos", "Proyectos"),
        tab("filtros", "Categorías y etiquetas"),
        tab("stickers", "Stickers"),
        tab("sobremi", "Sobre mí")),
      h("a", { class: "btn o sm", href: "../Main.dc.html", target: "_blank", rel: "noopener" }, "Ver sitio"),
      h("button", { class: "btn o sm", onclick: async () => { if (dirty && !(await confirmDo("Hay cambios sin guardar. ¿Salir igual?"))) return; dirty = false; sb.auth.signOut(); } }, "Salir")),
    installTip(),
    h("main", {}, content)));
}
function installTip() {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone || localStorage.getItem("panel-tip") === "1") return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
  const how = ios ? "En el iPhone: toca Compartir (□↑) → “Agregar a pantalla de inicio”."
    : mobile ? "En Android: menú ⋮ → “Agregar a pantalla de inicio” o “Instalar app”."
    : "En la computadora: guárdalo como marcador (Ctrl + D) o usa el ícono de instalar en la barra de direcciones.";
  const box = h("div", { class: "card", role: "note", style: "display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:-12px 0 28px;padding:14px 20px" },
    h("span", {}, h("b", {}, "Entra con un toque: "), how),
    h("button", { class: "btn o sm", onclick: () => { localStorage.setItem("panel-tip", "1"); box.remove(); } }, "Entendido"));
  return box;
}
async function go(view, arg) {
  if (dirty && !(await confirmDo("Hay cambios sin guardar. ¿Salir del editor igual?"))) return;
  dirty = false;
  state.view = view === "editor" ? "proyectos" : view;
  if (location.hash !== "#" + state.view) history.replaceState(null, "", "#" + state.view);
  if (view === "solicitudes") return viewQuotes();
  if (view === "proyectos") return viewProjects();
  if (view === "editor") return viewEditor(arg);
  if (view === "filtros") return viewTaxonomy();
  if (view === "stickers") return viewStickers();
  if (view === "sobremi") return viewAbout();
  return viewQuotes();
}
async function loadTaxonomy() {
  const [c, t, q] = await Promise.all([
    sb.from("categories").select("*").order("sort").order("name_es"),
    sb.from("tags").select("*").order("sort").order("name_es"),
    sb.from("quotes").select("id,status").eq("status", "nueva"),
  ]);
  state.categories = c.data || [];
  state.tags = t.data || [];
  if (!state.quotes.length && q.data) state.quotes = q.data;
}

// ---------------------------------------------------------------- solicitudes
const STATUS = { nueva: "Nueva", revision: "En revisión", respondida: "Respondida", archivada: "Archivada" };
async function viewQuotes() {
  shell(h("p", { class: "boot" }, "Cargando solicitudes…"));
  const { data, error } = await sb.from("quotes").select("*").order("created_at", { ascending: false });
  if (error) return fail(error, "No se pudieron cargar las solicitudes");
  state.quotes = data;
  drawQuotes();
}
function drawQuotes() {
  const s = state.qSearch.toLowerCase();
  const list = state.quotes.filter((q) => (!state.qFilter || q.status === state.qFilter) &&
    (!s || [q.name, q.email, q.phone, q.service, q.details].join(" ").toLowerCase().includes(s)));
  if (!list.some((q) => q.id === state.qSel)) state.qSel = list[0] ? list[0].id : null;
  const count = (st) => state.quotes.filter((q) => !st || q.status === st).length;
  const chip = (st, label) => h("button", { class: state.qFilter === st ? "tag" : "tag o", "aria-pressed": state.qFilter === st, onclick: () => { state.qFilter = st; drawQuotes(); } }, `${label} (${count(st)})`);
  const search = h("input", { class: "search", type: "search", placeholder: "Buscar nombre, correo, texto…", value: state.qSearch, oninput: (e) => { state.qSearch = e.target.value; drawQuotes(); $(".search").focus(); } });
  const items = list.map((q) => h("button", { class: "qitem" + (q.status === "nueva" ? " unread" : ""), "aria-current": q.id === state.qSel, onclick: () => { state.qSel = q.id; drawQuotes(); } },
    h("div", { class: "r1" }, h("span", { class: "nm" }, q.name), h("span", { class: "tag st-" + q.status }, STATUS[q.status])),
    h("div", { class: "sub" }, [q.service, fmtDate(q.created_at)].filter(Boolean).join(" · ")),
    h("div", { class: "sub", style: "white-space:nowrap;overflow:hidden;text-overflow:ellipsis" }, q.details)));
  const sel = state.quotes.find((q) => q.id === state.qSel);
  shell(h("div", {},
    h("div", { class: "head" }, h("h1", {}, "Solicitudes"),
      h("button", { class: "btn o sm", style: "color:var(--ink)", onclick: viewQuotes }, "↻ Actualizar")),
    h("div", { class: "bar" }, chip("nueva", "Nuevas"), chip("revision", "En revisión"), chip("respondida", "Respondidas"), chip("archivada", "Archivadas"), chip("", "Todas"),
      h("span", { class: "grow" }), search),
    list.length
      ? h("div", { class: "qlay" }, h("div", { class: "qlist" }, items), sel ? quoteDetail(sel) : h("div"))
      : h("div", { class: "card empty" }, h("h3", { class: "sk" }, "No hay solicitudes aquí"), h("p", {}, state.quotes.length ? "Prueba con otro filtro." : "Cuando alguien pida una cotización aparecerá en esta lista."))));
}
function quoteDetail(q) {
  const status = h("select", { class: "in", style: "width:auto;display:inline-block;margin:0" },
    Object.entries(STATUS).map(([v, l]) => h("option", { value: v, selected: q.status === v ? true : null }, l)));
  status.value = q.status;
  status.addEventListener("change", () => saveQuote(q, { status: status.value }));
  const notes = h("textarea", { class: "in", rows: 3, placeholder: "Notas internas (solo tú las ves)", value: q.notes || "" });
  const phoneDigits = (q.phone || "").replace(/\D/g, "");
  const subject = (q.lang === "en" ? "Re: your quote request" : "Re: tu solicitud de cotización") + (q.service ? ` – ${q.service}` : "");
  const greet = q.lang === "en" ? `Hi ${q.name},\n\nThanks for your request.\n\n` : `Hola ${q.name},\n\nGracias por tu solicitud.\n\n`;
  const rows = [["Correo", q.email], ["Teléfono / WhatsApp", q.phone || "—"], ["Servicio", q.service || "—"], ["Plazo", q.timeline || "—"], ["Presupuesto", q.budget || "—"], ["Idioma", q.lang === "en" ? "Inglés" : "Español"], ["Recibida", fmtDate(q.created_at)]];
  return h("div", { class: "card qdet" },
    h("div", { class: "r1", style: "display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap" },
      h("span", { class: "tag st-" + q.status }, STATUS[q.status]),
      h("label", { class: "fld", style: "margin:0;display:flex;gap:8px;align-items:center" }, "Estado", status)),
    h("h2", {}, q.name),
    h("dl", { class: "kv" }, rows.map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])),
    h("div", { class: "fld", style: "margin:0" }, "Detalles del proyecto"),
    h("div", { class: "details" }, q.details),
    h("label", { class: "fld" }, "Notas", notes),
    h("div", { class: "acts" },
      h("button", { class: "btn o sm", onclick: () => saveQuote(q, { notes: notes.value }, "Notas guardadas") }, "Guardar notas"),
      h("a", { class: "btn sm", href: `mailto:${encodeURIComponent(q.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(greet)}`, onclick: () => { if (q.status === "nueva" || q.status === "revision") saveQuote(q, { status: "respondida" }); } }, "Responder por correo"),
      phoneDigits.length >= 7 ? h("a", { class: "btn o sm", href: `https://wa.me/${phoneDigits}?text=${encodeURIComponent(greet)}`, target: "_blank", rel: "noopener" }, "WhatsApp") : null,
      h("button", { class: "btn o sm", onclick: () => navigator.clipboard.writeText(q.email).then(() => toast("Correo copiado")) }, "Copiar correo"),
      h("button", { class: "btn danger sm", onclick: async () => {
        if (!(await confirmDo(`¿Eliminar la solicitud de ${q.name}? No se puede deshacer.`))) return;
        const { error } = await sb.from("quotes").delete().eq("id", q.id);
        if (error) return fail(error, "No se pudo eliminar");
        state.quotes = state.quotes.filter((x) => x.id !== q.id); toast("Solicitud eliminada"); drawQuotes();
      } }, "Eliminar")));
}
async function saveQuote(q, patch, msg) {
  const { error } = await sb.from("quotes").update(patch).eq("id", q.id);
  if (error) return fail(error, "No se pudo guardar");
  Object.assign(q, patch);
  toast(msg || `Estado: ${STATUS[q.status]}`);
  drawQuotes();
}

// ---------------------------------------------------------------- proyectos: lista
async function viewProjects() {
  shell(h("p", { class: "boot" }, "Cargando proyectos…"));
  const { data, error } = await sb.from("projects").select("id,slug,kind,title_es,title_en,category_id,cover_url,featured,published,sort,updated_at").order("sort").order("created_at", { ascending: false });
  if (error) return fail(error, "No se pudieron cargar los proyectos");
  state.projects = data;
  drawProjects();
}
function drawProjects() {
  const F = state.pFilter, s = F.q.toLowerCase();
  const catName = (id) => (state.categories.find((c) => c.id === id) || {}).name_es;
  const list = state.projects.filter((p) => (!F.kind || p.kind === F.kind) && (!F.cat || p.category_id === F.cat) &&
    (!F.status || (F.status === "pub" ? p.published : F.status === "draft" ? !p.published : p.featured)) &&
    (!s || [p.title_es, p.title_en, p.slug].join(" ").toLowerCase().includes(s)));
  const sel = (key, opts) => h("select", { class: "search", style: "min-width:0", onchange: (e) => { F[key] = e.target.value; drawProjects(); } },
    opts.map(([v, l]) => h("option", { value: v, selected: F[key] === v ? true : null }, l)));
  const filtered = !!(F.kind || F.cat || F.status || F.q);
  const rows = list.map((p) => {
    const i = state.projects.indexOf(p);
    return h("div", { class: "prow" },
      p.cover_url ? h("img", { class: "thumb", src: p.cover_url, alt: "" }) : h("div", { class: "thumb ph" }, "Sin portada"),
      h("div", {},
        h("h3", { class: "sk" }, p.title_es),
        h("div", { class: "meta" },
          h("span", { class: "tag o" }, p.kind === "pieza" ? "Pieza" : "Proyecto"),
          catName(p.category_id) ? h("span", { class: "tag o" }, catName(p.category_id)) : null,
          h("span", { class: p.published ? "tag st-respondida" : "tag st-archivada" }, p.published ? "Publicado" : "Borrador"),
          p.featured ? h("span", { class: "tag" }, "★ Destacado") : null)),
      h("div", { class: "ctl" },
        h("button", { class: "btn o sm icon", title: "Subir", "aria-label": `Subir ${p.title_es}`, disabled: filtered || i === 0, onclick: () => move(i, -1) }, "↑"),
        h("button", { class: "btn o sm icon", title: "Bajar", "aria-label": `Bajar ${p.title_es}`, disabled: filtered || i === state.projects.length - 1, onclick: () => move(i, 1) }, "↓"),
        !p.published ? h("button", { class: "btn o sm", title: "Mostrar en el sitio", onclick: () => quickPublish(p) }, "Publicar") : null,
        h("button", { class: "btn sm", onclick: () => go("editor", p.id) }, "Editar")));
  });
  shell(h("div", {},
    h("div", { class: "head" }, h("h1", {}, "Proyectos y piezas"),
      h("button", { class: "btn", onclick: () => go("editor", null) }, "+ Nuevo")),
    h("div", { class: "bar" },
      sel("kind", [["", "Todo tipo"], ["proyecto", "Proyectos"], ["pieza", "Piezas"]]),
      sel("cat", [["", "Todas las categorías"], ...state.categories.map((c) => [c.id, c.name_es])]),
      sel("status", [["", "Todos los estados"], ["pub", "Publicados"], ["draft", "Borradores"], ["feat", "Destacados"]]),
      h("span", { class: "grow" }),
      h("input", { class: "search", type: "search", placeholder: "Buscar…", value: F.q, oninput: (e) => { F.q = e.target.value; drawProjects(); $(".search[type=search]").focus(); } })),
    filtered ? h("p", { class: "muted", style: "margin:-8px 0 14px" }, "Quita los filtros para cambiar el orden con ↑ ↓.") : null,
    rows.length ? h("div", { class: "plist" }, rows)
      : h("div", { class: "card empty" }, h("h3", { class: "sk" }, state.projects.length ? "Nada coincide" : "Aún no hay proyectos"),
        h("p", {}, state.projects.length ? "Prueba con otros filtros." : "Crea el primero con “+ Nuevo”."))));
}
async function move(i, dir) {
  const arr = state.projects, j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  arr.forEach((p, k) => (p.sort = k + 1));
  drawProjects();
  const res = await Promise.all(arr.map((p) => sb.from("projects").update({ sort: p.sort }).eq("id", p.id)));
  const bad = res.find((r) => r.error);
  if (bad) fail(bad.error, "No se pudo reordenar");
}

// ---------------------------------------------------------------- sobre mí
// Link del currículum (botón de la tarjeta Experiencia) y logos de Habilidades y herramientas.
function skillPreview(url, name) {
  return h("div", { class: "skl-prev" }, url ? h("img", { src: url, alt: name || "" }) : h("span", { class: "muted" }, "Sin logo"));
}
function niceName(fileName) {
  return fileName.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Programa";
}
// [clave, etiqueta, máximo, tipo, ¿ES y EN?]
const PROFILE = [
  ["name", "Nombre", 60, "input", false],
  ["role", "Especialidad / rol", 80, "input", true],
  ["location", "Ubicación (ciudad, país)", 80, "input", true],
  ["gender", "Género", 40, "input", true],
  ["nationality", "Nacionalidad", 60, "input", true],
  ["birth", "Fecha de nacimiento", 10, "date", false],
  ["status", "Disponibilidad (ej. Disponible para proyectos)", 60, "input", true],
  ["headline", "Frase de presentación", 120, "input", true],
  ["bio", "Biografía", 1200, "textarea", true],
];
const saveSettings = (values) => sb.from("site_settings").upsert(
  Object.entries(values).map(([key, value]) => ({ key, value, updated_at: new Date().toISOString() })));

function profileCard(settings) {
  const fields = {};
  const field = (key, label, max, kind) => {
    const el = h(kind === "textarea" ? "textarea" : "input", { class: "in", type: kind === "date" ? "date" : null, maxlength: max, rows: kind === "textarea" ? 5 : null });
    el.value = settings[key] || "";
    fields[key] = el;
    return h("label", { class: "fld" }, label, el);
  };
  const rows = PROFILE.map(([k, label, max, kind, bilingual]) => bilingual
    ? h("div", { class: "prf-grid" }, field(`profile_${k}_es`, `${label} · ES`, max, kind), field(`profile_${k}_en`, `${label} · EN`, max, kind))
    : h("div", { class: "prf-grid" }, field(`profile_${k}`, label, max, kind)));

  // El avatar se guarda al subirlo, sin recargar la vista para no borrar lo que se esté escribiendo
  const preview = h("div", { class: "prf-av" });
  const removeBtn = h("button", { class: "btn danger sm", onclick: async () => {
    if (!(await confirmDo("¿Quitar la foto de perfil?"))) return;
    const old = settings.avatar_path;
    const { error } = await saveSettings({ avatar_url: "", avatar_path: "" });
    if (error) return fail(error, "No se pudo quitar la foto");
    settings.avatar_url = settings.avatar_path = "";
    showAvatar(); toast("Foto quitada");
    await removeFiles([old]);
  } }, "Quitar foto");
  const showAvatar = () => {
    preview.replaceChildren(settings.avatar_url ? h("img", { src: settings.avatar_url, alt: "Foto de perfil actual" }) : h("span", {}, "Sin foto"));
    removeBtn.hidden = !settings.avatar_url;
  };
  showAvatar();
  const addAvatar = async ([file]) => {
    if (!file) return;
    toast("Subiendo foto…");
    try {
      const { blob, ext, type } = await compress(file, { max: 600, alpha: true });
      const path = `avatar/${uuid()}.${ext}`;
      const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: "31536000", upsert: false });
      if (up.error) throw up.error;
      const url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      const old = settings.avatar_path;
      const { error } = await saveSettings({ avatar_url: url, avatar_path: path });
      if (error) { await removeFiles([path]); throw error; }
      settings.avatar_url = url; settings.avatar_path = path;
      showAvatar(); toast("Foto guardada");
      await removeFiles([old]);
    } catch (e) { fail(e, "No se pudo subir la foto"); }
  };
  const save = async () => {
    const values = Object.fromEntries(Object.entries(fields).map(([k, el]) => [k, el.value.trim()]));
    const { error } = await saveSettings(values);
    if (error) return fail(error, "No se pudo guardar el perfil");
    Object.assign(settings, values);
    toast("Perfil guardado");
  };

  return h("section", { class: "card", style: "margin-bottom:24px" },
    h("h2", { class: "sk", style: "font-size:24px;margin:0 0 6px" }, "Perfil"),
    h("p", { style: "margin:0 0 14px" }, "Los datos de tu tarjeta y tu presentación. Todo lo que guardes es público. Un dato vacío no se muestra en la tarjeta; si dejas vacío el inglés, se usa el español."),
    h("div", { class: "prf-top" }, preview, h("div", {}, dropZone("+ Subir foto de perfil", false, addAvatar), removeBtn)),
    rows,
    h("button", { class: "btn sm", onclick: save }, "Guardar perfil"));
}

async function viewAbout() {
  shell(h("p", { class: "boot" }, "Cargando…"));
  const [sk, cfg] = await Promise.all([
    sb.from("skills").select("*").order("sort").order("created_at"),
    sb.from("site_settings").select("key,value")
  ]);
  const err = sk.error || cfg.error;
  if (err) {
    return shell(h("div", { class: "card" }, h("h3", { class: "sk" }, "No se pudo cargar Sobre mí"),
      h("p", {}, err.message),
      h("p", { class: "muted" }, "Si es la primera vez: en Supabase → SQL Editor, vuelve a ejecutar supabase/schema.sql para crear las tablas nuevas (site_settings y skills).")));
  }
  const list = sk.data || [];
  const settings = Object.fromEntries((cfg.data || []).map((r) => [r.key, r.value]));

  // --- currículum ---
  const cvIn = h("input", { class: "in", type: "url", inputmode: "url", placeholder: "https://drive.google.com/…", value: settings.cv_url || "", maxlength: 2000 });
  const cvState = h("p", { class: "muted", style: "margin:8px 0 0" });
  const showState = () => { cvState.textContent = cvIn.value.trim() ? "El botón “Ver currículum” abre este link en una pestaña nueva." : "Sin link: el botón se ve atenuado y no se puede pulsar."; };
  showState();
  cvIn.addEventListener("input", showState);
  const saveCv = async () => {
    const v = cvIn.value.trim();
    if (v && !/^https?:\/\/\S+$/i.test(v)) return toast("El link debe empezar con https:// (cópialo completo desde la barra del navegador)", true);
    const { error } = await sb.from("site_settings").upsert({ key: "cv_url", value: v, updated_at: new Date().toISOString() });
    if (error) return fail(error, "No se pudo guardar el link");
    toast(v ? "Link del currículum guardado" : "Link quitado");
  };
  const testCv = () => {
    const v = cvIn.value.trim();
    if (!/^https?:\/\/\S+$/i.test(v)) return toast("Escribe primero un link que empiece con https://", true);
    window.open(v, "_blank", "noopener");
  };

  // --- habilidades ---
  const persistOrder = async () => {
    list.forEach((x, k) => (x.sort = k + 1));
    const r = await Promise.all(list.map((x) => sb.from("skills").update({ sort: x.sort }).eq("id", x.id)));
    const bad = r.find((x) => x.error); if (bad) return fail(bad.error, "No se pudo reordenar");
    viewAbout();
  };
  const addLogos = async (files) => {
    if (!files.length) return;
    let n = 0;
    toast(files.length > 1 ? `Subiendo ${files.length} logos…` : "Subiendo logo…");
    for (const file of files) {
      try {
        const { blob, ext, type } = await compress(file, { max: 400, alpha: true });
        const path = `skills/${uuid()}.${ext}`;
        const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: "31536000", upsert: false });
        if (up.error) throw up.error;
        const url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        const ins = await sb.from("skills").insert({ name: niceName(file.name), image_url: url, image_path: path, visible: true, sort: list.length + 1 + n });
        if (ins.error) { await removeFiles([path]); throw ins.error; }
        n++;
      } catch (e) { fail(e, `No se pudo subir “${file.name}”`); }
    }
    if (n) { toast(n === 1 ? "Logo añadido: revisa el nombre y guarda" : `${n} logos añadidos: revisa los nombres`); viewAbout(); }
  };
  const card = (it, i) => {
    const name = h("input", { class: "in", value: it.name, maxlength: 40 });
    const vis = h("input", { type: "checkbox", checked: it.visible });
    vis.addEventListener("change", async () => {
      const { error } = await sb.from("skills").update({ visible: vis.checked }).eq("id", it.id);
      if (error) { vis.checked = !vis.checked; return fail(error, "No se pudo cambiar"); }
      toast(vis.checked ? "Ahora se ve en Sobre mí" : "Oculto de Sobre mí"); viewAbout();
    });
    const save = async () => {
      const v = name.value.trim();
      if (!v) return toast("Escribe el nombre del programa", true);
      const { error } = await sb.from("skills").update({ name: v }).eq("id", it.id);
      if (error) return fail(error, "No se pudo guardar");
      toast("Guardado"); viewAbout();
    };
    const del = async () => {
      if (!(await confirmDo(`¿Eliminar el logo de “${it.name}”?`))) return;
      const { error } = await sb.from("skills").delete().eq("id", it.id);
      if (error) return fail(error, "No se pudo eliminar");
      await removeFiles([it.image_path]);
      toast("Eliminado"); viewAbout();
    };
    const swap = (d) => { const j = i + d; [list[i], list[j]] = [list[j], list[i]]; persistOrder(); };
    return h("div", { class: "card skl-card" + (it.visible ? "" : " off") },
      skillPreview(it.image_url, it.name),
      h("div", { class: "stk-f" },
        h("div", { class: "meta" }, it.visible ? h("span", { class: "tag st-respondida" }, `Visible · ${i + 1}.º`) : h("span", { class: "tag st-archivada" }, "Oculto")),
        h("label", { class: "fld" }, "Nombre del programa ", h("small", {}, "(se ve al pasar el cursor y lo leen los lectores de pantalla)"), name),
        h("label", { class: "chk" }, vis, "Mostrar en Sobre mí"),
        h("div", { class: "acts" },
          h("button", { class: "btn o sm icon", title: "Antes", "aria-label": "Mover antes", disabled: i === 0, onclick: () => swap(-1) }, "↑"),
          h("button", { class: "btn o sm icon", title: "Después", "aria-label": "Mover después", disabled: i === list.length - 1, onclick: () => swap(1) }, "↓"),
          h("button", { class: "btn sm", onclick: save }, "Guardar"),
          h("button", { class: "btn danger sm", onclick: del }, "Eliminar"))));
  };

  shell(h("div", {},
    h("div", { class: "head" }, h("h1", {}, "Sobre mí"),
      h("a", { class: "btn o sm", href: "../Sobre-Mi.dc.html#trayectoria", target: "_blank", rel: "noopener" }, "Ver en Sobre mí")),
    profileCard(settings),
    h("section", { class: "card", style: "margin-bottom:24px" },
      h("h2", { class: "sk", style: "font-size:24px;margin:0 0 6px" }, "Currículum"),
      h("p", { style: "margin:0 0 14px" }, "Link del botón “Ver currículum” de la tarjeta Experiencia. Puede ser un PDF en Google Drive, Dropbox, tu LinkedIn… Asegúrate de que el link se pueda abrir sin iniciar sesión."),
      h("label", { class: "fld", style: "margin:0" }, "Link del currículum", cvIn),
      cvState,
      h("div", { class: "acts", style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:14px" },
        h("button", { class: "btn sm", onclick: saveCv }, "Guardar link"),
        h("button", { class: "btn o sm", onclick: testCv }, "Probar link ↗"))),
    h("section", { class: "card" },
      h("h2", { class: "sk", style: "font-size:24px;margin:0 0 6px" }, "Habilidades y herramientas"),
      h("p", { style: "margin:0 0 6px" }, "Cada logo se ve como un sticker en Sobre mí (modo oscuro y claro), en el orden de esta lista."),
      h("p", { class: "muted", style: "margin:0 0 16px" }, list.length
        ? "Usa SVG o PNG con fondo transparente para que el sticker luzca recortado."
        : "Aún no hay logos: en la página se ven nombres de ejemplo. Sube los logos de tus programas (SVG o PNG con fondo transparente)."),
      dropZone("+ Subir logos de programas", true, addLogos)),
    h("div", { class: "stk-grid" }, list.map(card))));
}

// ---------------------------------------------------------------- imágenes
async function compress(file, opt = {}) {
  if (!/^image\//.test(file.type)) throw new Error("El archivo no es una imagen");
  if (file.type === "image/gif") return { blob: file, ext: "gif", type: "image/gif" }; // conserva animación
  const bmp = file.type === "image/svg+xml" ? await svgImage(file, opt.max || 2000) : await createImageBitmap(file);
  const max = opt.max || 2000, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  let blob = await new Promise((r) => c.toBlob(r, "image/webp", 0.86));
  if (blob && blob.type === "image/webp") return { blob, ext: "webp", type: "image/webp" };
  if (opt.alpha) { blob = await new Promise((r) => c.toBlob(r, "image/png")); return { blob, ext: "png", type: "image/png" }; } // conserva fondo transparente
  blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
  return { blob, ext: "jpg", type: "image/jpeg" };
}
// Abre un SVG como imagen con un tamaño concreto (algunos SVG no traen width/height)
async function svgImage(file, size) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error("No se pudo leer el SVG")); img.src = url; });
    let w = img.naturalWidth, hh = img.naturalHeight;
    if (!w || !hh) { w = size; hh = size; }
    const k = size / Math.max(w, hh); // los SVG escalan sin perder calidad: se dibujan al tamaño final
    const c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(hh * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
async function upload(file, projectId) {
  const { blob, ext, type } = await compress(file);
  const path = `projects/${projectId}/${uuid()}.${ext}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: "31536000", upsert: false });
  if (error) throw error;
  return { path, url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
}
// ---------------------------------------------------------------- galería: tipos de archivo y enlaces
const SIZES = [["full", "Ancho completo", 12], ["two-thirds", "Dos tercios", 8], ["half", "Mitad (2 columnas)", 6], ["third", "Un tercio (3 columnas)", 4], ["quarter", "Un cuarto (4 columnas)", 3]];
const VIDEO_TYPES = { "video/mp4": "mp4", "video/webm": "webm" };
const MAX_MB = 50;
const SQL_HINT = "Falta ejecutar supabase/migracion-galeria.sql en Supabase → SQL Editor";
const isVideoFile = (url) => /\.(mp4|webm)(\?|$)/i.test(url);
const driveId = (url) => (url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{10,})/) || [])[1];
function linkKind(url) {
  if (!/^https?:\/\/\S+$/i.test(url)) return "";
  if (driveId(url)) return "Google Drive";
  if (/(youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\/)[\w-]{6,}/i.test(url)) return "YouTube";
  if (/vimeo\.com\/(video\/)?\d+/i.test(url)) return "Vimeo";
  if (isVideoFile(url)) return "Video";
  return /\.(gif|png|jpe?g|webp|avif)(\?|$)/i.test(url) ? "Imagen" : "";
}
function mediaPreview(url) {
  const kind = linkKind(url);
  if (isVideoFile(url)) return h("video", { src: url, controls: true, preload: "metadata", playsinline: true });
  if (kind === "Google Drive") return h("iframe", { src: `https://drive.google.com/file/d/${driveId(url)}/preview`, title: "Vista previa de Drive", loading: "lazy" });
  if (kind === "YouTube" || kind === "Vimeo") return h("a", { class: "gi-link", href: url, target: "_blank", rel: "noopener" }, `▶ ${kind}`);
  return h("img", { src: url, alt: "" });
}
async function uploadMedia(file, projectId) {
  if (file.size > MAX_MB * 1048576 && (file.type === "image/gif" || VIDEO_TYPES[file.type])) throw new Error(`Pesa más de ${MAX_MB} MB: súbelo a Drive y añade el enlace`);
  const ext = VIDEO_TYPES[file.type];
  if (!ext) return upload(file, projectId);
  const path = `projects/${projectId}/${uuid()}.${ext}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) throw error;
  return { path, url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
}
async function removeFiles(paths) {
  const list = paths.filter(Boolean);
  if (list.length) await sb.storage.from(BUCKET).remove(list);
}
function dropZone(label, multiple, onFiles, accept = "image/*") {
  const ok = (f) => accept.split(",").some((a) => a.endsWith("/*") ? f.type.startsWith(a.slice(0, -1)) : f.type === a);
  const input = h("input", { type: "file", accept, multiple: multiple ? true : null, onchange: () => { onFiles([...input.files]); input.value = ""; } });
  const z = h("label", { class: "drop", tabindex: 0, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } } },
    h("b", {}, label), h("small", { class: "muted" }, "Arrastra aquí o haz clic · se optimizan al subir"), input);
  z.addEventListener("dragover", (e) => { e.preventDefault(); z.classList.add("over"); });
  z.addEventListener("dragleave", () => z.classList.remove("over"));
  z.addEventListener("drop", (e) => { e.preventDefault(); z.classList.remove("over"); const files = [...e.dataTransfer.files].filter(ok); if (files.length) onFiles(files); });
  return z;
}

// ---------------------------------------------------------------- proyectos: editor
const TEXTS = [
  ["title", "Título", true, "input"],
  ["summary", "Resumen", true, "textarea"],
  ["role", "Rol", false, "input"],
  ["deliverables", "Entregables", false, "input"],
  ["brief", "Brief", false, "textarea"],
  ["done", "Lo que se hizo", false, "textarea"],
  ["after", "Lo que sucedió después", false, "textarea"],
];
async function viewEditor(id) {
  shell(h("p", { class: "boot" }, "Cargando…"));
  let p, images = [], tagIds = [];
  if (id) {
    const [pr, im, tg] = await Promise.all([
      sb.from("projects").select("*").eq("id", id).single(),
      sb.from("project_images").select("*").eq("project_id", id).order("sort"),
      sb.from("project_tags").select("tag_id").eq("project_id", id),
    ]);
    if (pr.error) return fail(pr.error, "No se pudo abrir");
    p = pr.data; images = im.data || []; tagIds = (tg.data || []).map((x) => x.tag_id);
  } else {
    const minSort = Math.min(0, ...state.projects.map((x) => x.sort || 0));
    p = { id: uuid(), kind: "proyecto", slug: "", category_id: state.categories[0] ? state.categories[0].id : null, published: true, featured: false, sort: minSort - 1, client: "", year: String(new Date().getFullYear()), video_url: "", cover_url: "", cover_path: "" };
    TEXTS.forEach(([k]) => { p[k + "_es"] = ""; p[k + "_en"] = ""; });
  }
  const isNew = !id;
  const uploaded = []; // rutas subidas en esta sesión (para limpiar si se cancela)
  const removed = [];  // rutas a borrar al guardar
  let slugTouched = !!p.slug;
  const markDirty = () => { dirty = true; };

  // --- campos de texto ES | EN
  const fields = {};
  const textRows = TEXTS.map(([k, label, req, kind]) => {
    const mk = (lng) => {
      const el = h(kind === "textarea" ? "textarea" : "input", { class: "in", value: p[`${k}_${lng}`] || "", rows: kind === "textarea" ? 3 : null, oninput: markDirty });
      fields[`${k}_${lng}`] = el;
      return h("label", { class: "fld" }, `${label} · ${lng.toUpperCase()}`, req ? " *" : "", el);
    };
    return h("div", { class: "grid2" }, mk("es"), mk("en"));
  });
  fields.title_es.addEventListener("input", () => { if (!slugTouched) slug.value = slugify(fields.title_es.value); });

  // --- generales
  const slug = h("input", { class: "in", value: p.slug, oninput: () => { slugTouched = true; markDirty(); } });
  const client = h("input", { class: "in", value: p.client || "", oninput: markDirty });
  const year = h("input", { class: "in", value: p.year || "", inputmode: "numeric", oninput: markDirty });
  // el antiguo campo "Video" pasa a la galería (si es un enlace que ella sabe mostrar)
  let oldVideo = p.video_url || "";
  if (oldVideo && linkKind(oldVideo)) { images.push({ url: oldVideo, path: "", layout: "full", alt_es: "", alt_en: "" }); oldVideo = ""; }
  const cat = h("select", { class: "in", onchange: markDirty }, h("option", { value: "" }, "— Sin categoría —"),
    state.categories.map((c) => h("option", { value: c.id, selected: p.category_id === c.id ? true : null }, c.name_es)));
  cat.value = p.category_id || "";
  const kindSeg = h("div", { class: "seg", role: "radiogroup", "aria-label": "Tipo" },
    ["proyecto", "pieza"].map((v) => h("label", {}, h("input", { type: "radio", name: "kind", value: v, checked: p.kind === v, onchange: markDirty }), v === "proyecto" ? "Proyecto (caso de estudio)" : "Pieza")));
  const pub = h("input", { type: "checkbox", checked: p.published, onchange: () => { if (!pub.checked) feat.checked = false; markDirty(); syncSave(); } });
  const feat = h("input", { type: "checkbox", checked: p.featured, onchange: () => { if (feat.checked) pub.checked = true; markDirty(); syncSave(); } });
  const saveLabel = () => (pub.checked ? "Guardar y publicar" : "Guardar borrador");
  const syncSave = () => { if (!saveBtn.disabled) saveBtn.textContent = saveLabel(); };
  const chosen = new Set(tagIds);
  const chips = h("div", { class: "chips" }, state.tags.map((t) => {
    const b = h("button", { type: "button", class: chosen.has(t.id) ? "tag" : "tag o", "aria-pressed": chosen.has(t.id), onclick: () => {
      chosen.has(t.id) ? chosen.delete(t.id) : chosen.add(t.id);
      b.className = chosen.has(t.id) ? "tag" : "tag o"; b.setAttribute("aria-pressed", chosen.has(t.id)); markDirty();
    } }, t.name_es);
    return b;
  }));

  // --- encuadre de la portada en Destacados (viaja al final del enlace: #encuadre=x,y,zoom)
  const frameBox = h("div", { class: "frm" });
  const drawFrame = () => {
    if (!p.cover_url) return frameBox.replaceChildren();
    const [base, hash] = p.cover_url.split("#encuadre=");
    let [x, y, z] = hash ? hash.split(",").map(Number) : [50, 50, 1];
    const pic = h("img", { src: base, alt: "Así se verá en Destacados", draggable: "false" });
    const view = h("div", { class: "frm-view" }, pic);
    const range = (label, min, max, step, value, set) => {
      const el = h("input", { type: "range", min, max, step, oninput: () => { set(Number(el.value)); apply(true); } });
      el.value = value;
      return { el, row: h("label", { class: "fld", style: "margin:0" }, label, el) };
    };
    const zoom = range("Acercar", 1, 3, 0.05, z, (v) => (z = v));
    const hor = range("Mover a los lados", 0, 100, 1, x, (v) => (x = v));
    const ver = range("Mover arriba / abajo", 0, 100, 1, y, (v) => (y = v));
    const apply = (changed) => {
      pic.style.objectPosition = pic.style.transformOrigin = `${x}% ${y}%`;
      pic.style.transform = `scale(${z})`;
      zoom.el.value = z; hor.el.value = x; ver.el.value = y;
      if (!changed) return;
      p.cover_url = x === 50 && y === 50 && z === 1 ? base : `${base}#encuadre=${x},${y},${z}`;
      markDirty();
    };
    // arrastrar la imagen: se desplaza junto con el cursor
    let last = null;
    view.addEventListener("pointerdown", (e) => { last = [e.clientX, e.clientY]; view.setPointerCapture(e.pointerId); });
    view.addEventListener("pointerup", () => (last = null));
    view.addEventListener("pointercancel", () => (last = null));
    view.addEventListener("pointermove", (e) => {
      if (!last || !pic.naturalWidth) return;
      const w = view.clientWidth, hh = view.clientHeight, k = Math.max(w / pic.naturalWidth, hh / pic.naturalHeight);
      const spareX = pic.naturalWidth * k * z - w, spareY = pic.naturalHeight * k * z - hh; // lo que queda fuera
      const clamp = (v) => Math.min(100, Math.max(0, Math.round(v)));
      if (spareX > 1) x = clamp(x - ((e.clientX - last[0]) / spareX) * 100);
      if (spareY > 1) y = clamp(y - ((e.clientY - last[1]) / spareY) * 100);
      last = [e.clientX, e.clientY];
      apply(true);
    });
    apply(false);
    frameBox.replaceChildren(
      h("div", {}, h("b", {}, "Encuadre en Destacados (Inicio)"),
        h("p", { class: "muted", style: "margin:4px 0 0" }, "Arrastra la imagen para elegir qué parte se ve.")),
      view, zoom.row, hor.row, ver.row,
      h("button", { type: "button", class: "btn o sm", onclick: () => { x = y = 50; z = 1; apply(true); } }, "Centrar de nuevo"));
  };

  // --- portada
  const coverBox = h("div", { class: "cover" });
  const drawCover = () => {
    drawFrame();
    coverBox.replaceChildren(
      p.cover_url ? h("img", { src: p.cover_url, alt: "Portada" }) : h("div", { class: "ph" }, "Sin portada"),
      h("div", { style: "display:grid;gap:10px;min-width:240px" },
        dropZone(p.cover_url ? "Reemplazar portada" : "Subir portada", false, async (files) => {
          if (!files[0]) return;
          toast("Subiendo portada…");
          try {
            const r = await upload(files[0], p.id);
            uploaded.push(r.path);
            if (p.cover_path) removed.push(p.cover_path);
            p.cover_url = r.url; p.cover_path = r.path; markDirty(); drawCover(); toast("Portada lista (falta guardar)");
          } catch (e) { fail(e, "No se pudo subir"); }
        }),
        p.cover_url ? h("button", { type: "button", class: "btn danger sm", onclick: () => { if (p.cover_path) removed.push(p.cover_path); p.cover_url = ""; p.cover_path = ""; markDirty(); drawCover(); } }, "Quitar portada") : null));
  };
  drawCover();

  // --- galería
  const galBox = h("div", { class: "gal" });
  let dragFrom = null;
  const move = (from, to) => { images.splice(to, 0, ...images.splice(from, 1)); markDirty(); drawGal(); };
  const addFiles = async (files) => {
    for (const [n, file] of files.entries()) {
      toast(`Subiendo ${n + 1} de ${files.length}…`);
      try {
        const r = await uploadMedia(file, p.id);
        uploaded.push(r.path);
        images.push({ url: r.url, path: r.path, layout: "full", alt_es: "", alt_en: "" });
        markDirty(); drawGal();
        toast("Listo (falta guardar)");
      } catch (e) {
        if (VIDEO_TYPES[file.type] && /mime|size|exceeded/i.test(e.message)) toast(SQL_HINT, true);
        else fail(e, `No se pudo subir ${file.name}`);
      }
    }
  };
  const linkIn = h("input", { class: "in", type: "url", placeholder: "Pega un enlace de Drive, YouTube o Vimeo", "aria-label": "Enlace de video", style: "margin:0;flex:1;min-width:220px",
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } } });
  const addLink = () => {
    const url = linkIn.value.trim();
    const kind = linkKind(url);
    if (!kind) return toast("Ese enlace no sirve. En Drive usa “Compartir → Copiar enlace” de un archivo (no de una carpeta)", true);
    images.push({ url, path: "", layout: "full", alt_es: "", alt_en: "" });
    linkIn.value = ""; markDirty(); drawGal();
    toast(kind === "Google Drive" ? "Añadido. En Drive debe estar como “Cualquier persona con el enlace”" : "Añadido (falta guardar)");
  };
  const drawGal = () => {
    galBox.replaceChildren(...images.map((im, i) => {
      const size = h("select", { class: "in", onchange: (e) => { im.layout = e.target.value; markDirty(); drawGal(); } },
        SIZES.map(([v, label]) => h("option", { value: v }, label)));
      size.value = im.layout;
      const handle = h("div", { class: "gi-drag", draggable: "true", title: "Arrastra para reordenar",
        ondragstart: (e) => { dragFrom = i; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); },
        ondragend: () => { dragFrom = null; } }, "⠿ Arrastrar");
      return h("div", { class: "gi", style: `--span:${(SIZES.find((x) => x[0] === im.layout) || SIZES[0])[2]}`,
        ondragover: (e) => { if (dragFrom !== null) e.preventDefault(); },
        ondrop: (e) => { if (dragFrom === null) return; e.preventDefault(); const from = dragFrom; dragFrom = null; if (from !== i) move(from, i); } },
        handle, mediaPreview(im.url),
        h("label", { class: "fld", style: "margin:0" }, "Tamaño", size),
        h("div", { class: "row" },
          h("input", { class: "in", style: "margin:0", placeholder: "Texto alternativo ES", value: im.alt_es || "", oninput: (e) => { im.alt_es = e.target.value; markDirty(); } })),
        h("div", { class: "row" },
          h("input", { class: "in", style: "margin:0", placeholder: "Alt text EN", value: im.alt_en || "", oninput: (e) => { im.alt_en = e.target.value; markDirty(); } })),
        h("div", { class: "row" },
          h("span", {},
            h("button", { type: "button", class: "btn o sm icon", "aria-label": "Mover antes", disabled: i === 0, onclick: () => move(i, i - 1) }, "←"), " ",
            h("button", { type: "button", class: "btn o sm icon", "aria-label": "Mover después", disabled: i === images.length - 1, onclick: () => move(i, i + 1) }, "→")),
          h("button", { type: "button", class: "btn danger sm", onclick: () => { removed.push(im.path); images.splice(i, 1); markDirty(); drawGal(); } }, "Quitar")));
    }),
      h("div", { class: "gal-add" },
        dropZone("Añadir imágenes, GIF o videos (MP4, WebM)", true, addFiles, "image/*,video/mp4,video/webm"),
        h("div", { class: "gal-link" }, linkIn, h("button", { type: "button", class: "btn sm", onclick: addLink }, "Añadir enlace"))));
  };
  drawGal();

  // --- guardar / validar
  const err = h("p", { class: "err" });
  async function save() {
    err.textContent = "";
    Object.values(fields).forEach((el) => el.classList.remove("bad"));
    const missing = [];
    TEXTS.forEach(([k, label, req]) => {
      const es = fields[k + "_es"].value.trim(), en = fields[k + "_en"].value.trim();
      if ((req || es || en) && !es) { missing.push(`${label} (ES)`); fields[k + "_es"].classList.add("bad"); }
      if ((req || es || en) && !en) { missing.push(`${label} (EN)`); fields[k + "_en"].classList.add("bad"); }
    });
    const s = slugify(slug.value || fields.title_es.value);
    if (!s) missing.push("Enlace (slug)");
    if (missing.length) {
      err.textContent = "Completa en ambos idiomas: " + missing.join(", ") + ".";
      const first = $(".in.bad"); if (first) first.focus();
      return;
    }
    slug.value = s;
    const row = {
      id: p.id, slug: s, kind: $('input[name=kind]:checked').value, category_id: cat.value || null,
      client: client.value.trim(), year: year.value.trim(), video_url: oldVideo,
      cover_url: p.cover_url || "", cover_path: p.cover_path || "",
      published: pub.checked, featured: feat.checked, sort: p.sort || 0,
    };
    TEXTS.forEach(([k]) => { row[k + "_es"] = fields[k + "_es"].value.trim(); row[k + "_en"] = fields[k + "_en"].value.trim(); });
    saveBtn.disabled = true; saveBtn.textContent = "Guardando…";
    try {
      const r1 = await sb.from("projects").upsert(row);
      if (r1.error) throw r1.error;
      // imágenes: borra las quitadas y reescribe el orden
      const keepIds = images.filter((im) => im.id).map((im) => im.id);
      let del = sb.from("project_images").delete().eq("project_id", p.id);
      if (keepIds.length) del = del.not("id", "in", `(${keepIds.join(",")})`);
      const r2 = await del; if (r2.error) throw r2.error;
      const imgRows = images.map((im, i) => ({ id: im.id || uuid(), project_id: p.id, url: im.url, path: im.path || "", layout: im.layout, alt_es: im.alt_es || "", alt_en: im.alt_en || "", sort: i }));
      if (imgRows.length) { const r3 = await sb.from("project_images").upsert(imgRows); if (r3.error) throw (/layout_check/.test(r3.error.message) ? new Error(SQL_HINT) : r3.error); imgRows.forEach((r, i) => (images[i].id = r.id)); }
      // etiquetas
      const r4 = await sb.from("project_tags").delete().eq("project_id", p.id); if (r4.error) throw r4.error;
      if (chosen.size) { const r5 = await sb.from("project_tags").insert([...chosen].map((tag_id) => ({ project_id: p.id, tag_id }))); if (r5.error) throw r5.error; }
      await removeFiles(removed.splice(0));
      uploaded.length = 0;
      dirty = false;
      toast(row.published ? (row.featured ? "Publicado y destacado en Inicio" : "Publicado en el portafolio") : "Guardado como borrador: no se ve en el sitio hasta que marques “Publicado”");
      go("proyectos");
    } catch (e) {
      fail(e, "No se pudo guardar");
    } finally {
      saveBtn.disabled = false; saveBtn.textContent = saveLabel();
    }
  }
  async function cancel() {
    if (dirty && !(await confirmDo("¿Descartar los cambios?"))) return;
    await removeFiles(uploaded.filter((x) => !removed.includes(x)));
    dirty = false;
    go("proyectos");
  }
  async function destroy() {
    if (!(await confirmDo(`¿Eliminar “${p.title_es || "este proyecto"}” y todas sus imágenes? No se puede deshacer.`))) return;
    const { error } = await sb.from("projects").delete().eq("id", p.id);
    if (error) return fail(error, "No se pudo eliminar");
    await removeFiles([p.cover_path, ...images.map((im) => im.path), ...uploaded, ...removed]);
    dirty = false; toast("Eliminado"); go("proyectos");
  }
  const saveBtn = h("button", { class: "btn", onclick: save }, saveLabel());
  const pageUrl = () => `../${$('input[name=kind]:checked') && $('input[name=kind]:checked').value === "pieza" ? "Pieza" : "Caso-de-Estudio"}.dc.html?p=${encodeURIComponent(p.slug)}`;

  shell(h("div", { class: "ed" },
    h("div", { class: "head" }, h("h1", {}, isNew ? "Nuevo" : p.title_es),
      h("button", { class: "btn o sm", style: "color:var(--ink)", onclick: cancel }, "← Volver a la lista")),
    h("section", { class: "card" }, h("h3", { class: "sk" }, "General"),
      h("div", { class: "fld" }, "Tipo", h("br"), kindSeg),
      h("div", { class: "grid4" },
        h("label", { class: "fld" }, "Categoría", cat),
        h("label", { class: "fld" }, "Cliente", client),
        h("label", { class: "fld" }, "Año", year),
        h("label", { class: "fld" }, "Enlace (slug) ", h("small", {}, "se crea del título"), slug)),
      h("div", { class: "fld" }, "Etiquetas (filtros) ", h("small", {}, "toca para activar"), chips),
      h("div", { class: "acts", style: "gap:28px" },
        h("label", { class: "chk" }, pub, "Publicado (visible en el sitio; sin marcar = borrador oculto)"),
        h("label", { class: "chk" }, feat, "★ Destacado (aparece primero en el carrusel de Inicio)"))),
    h("section", { class: "card" }, h("h3", { class: "sk" }, "Textos"),
      h("p", { class: "muted", style: "margin:-8px 0 16px" }, "Título y resumen son obligatorios. Los demás son opcionales, pero si llenas uno en un idioma, llénalo también en el otro."),
      textRows),
    h("section", { class: "card" }, h("h3", { class: "sk" }, "Portada"),
      h("p", { class: "muted", style: "margin:-8px 0 16px" }, "Imagen de las tarjetas, la cabecera del caso y la ventana de pieza."), coverBox, frameBox),
    h("section", { class: "card" }, h("h3", { class: "sk" }, "Galería"),
      h("p", { class: "muted", style: "margin:-8px 0 16px" }, "Imágenes y videos del detalle. Elige el ancho de cada uno y arrástralos para ordenarlos; así se acomodan también en la página (en el celular van a una columna)."), galBox),
    h("div", { class: "savebar" },
      h("span", { class: "grow" }, err),
      !isNew ? h("button", { class: "btn danger sm", onclick: destroy }, "Eliminar") : null,
      !isNew && p.published ? h("a", { class: "btn o sm", href: pageUrl(), target: "_blank", rel: "noopener" }, "Ver en el sitio") : null,
      h("button", { class: "btn o sm", onclick: cancel }, "Cancelar"),
      saveBtn)));
  err.style.color = "#FFB4A8";
}

async function quickPublish(p) {
  const { error } = await sb.from("projects").update({ published: true }).eq("id", p.id);
  if (error) return fail(error, "No se pudo publicar");
  p.published = true;
  toast("Publicado: ya se ve en el sitio");
  go("proyectos");
}

// ---------------------------------------------------------------- categorías y etiquetas
async function viewTaxonomy() {
  shell(h("p", { class: "boot" }, "Cargando…"));
  await loadTaxonomy();
  const block = (table, title, hint, withDesc) => {
    const list = table === "categories" ? state.categories : state.tags;
    const row = (it, i) => {
      const f = {
        slug: h("input", { class: "in", value: it.slug || "" }),
        name_es: h("input", { class: "in", value: it.name_es || "" }),
        name_en: h("input", { class: "in", value: it.name_en || "" }),
        desc_es: withDesc ? h("input", { class: "in", value: it.desc_es || "", maxlength: 200 }) : null,
        desc_en: withDesc ? h("input", { class: "in", value: it.desc_en || "", maxlength: 200 }) : null,
      };
      f.name_es.addEventListener("input", () => { if (!it.id) f.slug.value = slugify(f.name_es.value); });
      const save = async () => {
        const rec = { slug: slugify(f.slug.value || f.name_es.value), name_es: f.name_es.value.trim(), name_en: f.name_en.value.trim(), sort: it.sort ?? list.length + 1 };
        if (withDesc) { rec.desc_es = f.desc_es.value.trim(); rec.desc_en = f.desc_en.value.trim(); }
        if (!rec.name_es || !rec.name_en || !rec.slug) return toast("Nombre en ES y EN son obligatorios", true);
        const q = it.id ? sb.from(table).update(rec).eq("id", it.id) : sb.from(table).insert(rec);
        const { error } = await q;
        if (error) return fail(error, "No se pudo guardar");
        toast("Guardado"); viewTaxonomy();
      };
      const del = async () => {
        if (!(await confirmDo(`¿Eliminar “${it.name_es}”? ${table === "categories" ? "Sus proyectos quedarán sin categoría." : "Se quitará de los proyectos que la tengan."}`))) return;
        const { error } = await sb.from(table).delete().eq("id", it.id);
        if (error) return fail(error, "No se pudo eliminar");
        toast("Eliminado"); viewTaxonomy();
      };
      const swap = async (d) => {
        const j = i + d, a = list[i], b = list[j];
        list.forEach((x, k) => (x.sort = k + 1));
        [a.sort, b.sort] = [b.sort, a.sort];
        const r = await Promise.all(list.map((x) => sb.from(table).update({ sort: x.sort }).eq("id", x.id)));
        const bad = r.find((x) => x.error); if (bad) return fail(bad.error, "No se pudo reordenar");
        viewTaxonomy();
      };
      return h("div", { class: "trow" + (withDesc ? " cat" : "") },
        h("label", { class: "fld" }, "Slug", f.slug),
        h("label", { class: "fld" }, "Nombre ES", f.name_es),
        h("label", { class: "fld" }, "Nombre EN", f.name_en),
        h("div", { class: "ctl" },
          it.id ? h("button", { class: "btn o sm icon", "aria-label": "Subir", disabled: i === 0, onclick: () => swap(-1) }, "↑") : null,
          it.id ? h("button", { class: "btn o sm icon", "aria-label": "Bajar", disabled: i === list.length - 1, onclick: () => swap(1) }, "↓") : null,
          h("button", { class: "btn sm", onclick: save }, it.id ? "Guardar" : "Añadir"),
          it.id ? h("button", { class: "btn danger sm", onclick: del }, "✕") : null),
        withDesc ? h("label", { class: "fld desc" }, "Descripción ES (tarjeta en Inicio)", f.desc_es) : null,
        withDesc ? h("label", { class: "fld desc" }, "Descripción EN", f.desc_en) : null);
    };
    return h("section", { class: "card" },
      h("h3", { class: "sk", style: "font-size:22px" }, title),
      h("p", { class: "muted", style: "margin:4px 0 8px" }, hint),
      list.map(row),
      h("div", { style: "margin-top:8px" }, h("b", {}, "Nueva"), row({}, list.length)));
  };
  shell(h("div", {},
    h("div", { class: "head" }, h("h1", {}, "Categorías y etiquetas")),
    h("div", { class: "tx" },
      block("categories", "Categorías", "Botones grandes del filtro y tarjetas de la sección Portafolio en Inicio.", true),
      block("tags", "Etiquetas", "Filtros pequeños (Logo, Packaging…). Un proyecto puede tener varias.", false))));
}

// ---------------------------------------------------------------- stickers
const STK_MAX = 4;
const STK_POS = ["arriba a la izquierda", "abajo a la izquierda", "arriba a la derecha", "abajo a la derecha"];
const STK_COLORS = { naranja: ["#FFA93D", "#0D367D"], crema: ["#EDE6D9", "#0D367D"], azul: ["#0D367D", "#EDE6D9"] };
const STK_SIZES = { s: 130, m: 175, l: 225 };
function stickerPreview(s, scale = 0.62) {
  const px = Math.round(STK_SIZES[s.size || "m"] * scale);
  const box = { width: px + "px", height: px + "px", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", flex: "none", transform: "rotate(-6deg)" };
  if (s.kind === "imagen") {
    return h("div", { style: Object.entries(box).map(([k, v]) => k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()) + ":" + v).join(";") },
      s.image_url ? h("img", { src: s.image_url, alt: "", style: "width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 4px 0 rgba(13,54,125,.35))" }) : h("span", { class: "muted" }, "Sin imagen"));
  }
  const [bg, fg] = STK_COLORS[s.color || "naranja"];
  const css = Object.entries(box).map(([k, v]) => k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()) + ":" + v).join(";") +
    `;background:${bg};color:${fg};border:5px solid #EDE6D9;box-shadow:0 0 0 2px #0D367D,0 5px 0 rgba(13,54,125,.35);border-radius:${s.shape === "circulo" ? "50%" : "18px"};padding:6px;box-sizing:border-box;font-size:${Math.round({ s: 17, m: 21, l: 26 }[s.size || "m"] * scale)}px;line-height:1.05;overflow-wrap:anywhere`;
  return h("div", { style: css }, h("span", { class: "sk" }, s.text_es || "Texto"));
}
async function viewStickers() {
  shell(h("p", { class: "boot" }, "Cargando…"));
  const { data, error } = await sb.from("stickers").select("*").order("sort").order("created_at");
  if (error) return shell(h("div", { class: "card" }, h("h3", { class: "sk" }, "No se pudieron cargar los stickers"), h("p", {}, error.message)));
  const list = data || [];
  const visibles = list.filter((x) => x.visible);
  const posOf = (it) => visibles.indexOf(it);

  const persistOrder = async () => {
    list.forEach((x, k) => (x.sort = k + 1));
    const r = await Promise.all(list.map((x) => sb.from("stickers").update({ sort: x.sort }).eq("id", x.id)));
    const bad = r.find((x) => x.error); if (bad) return fail(bad.error, "No se pudo reordenar");
    viewStickers();
  };
  const addImages = async (files) => {
    if (!files.length) return;
    let n = 0, vis = visibles.length;
    toast(files.length > 1 ? `Subiendo ${files.length} stickers…` : "Subiendo sticker…");
    for (const file of files) {
      try {
        const { blob, ext, type } = await compress(file, { max: 700, alpha: true });
        const path = `stickers/${uuid()}.${ext}`;
        const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: "31536000", upsert: false });
        if (up.error) throw up.error;
        const url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        const visible = vis < STK_MAX; if (visible) vis++;
        const ins = await sb.from("stickers").insert({ kind: "imagen", image_url: url, image_path: path, visible, size: "m", sort: list.length + 1 + n });
        if (ins.error) { await removeFiles([path]); throw ins.error; }
        n++;
      } catch (e) { fail(e, `No se pudo subir “${file.name}”`); }
    }
    if (n) { toast(n === 1 ? "Sticker añadido" : `${n} stickers añadidos`); viewStickers(); }
  };
  const addText = async () => {
    const ins = await sb.from("stickers").insert({ kind: "texto", text_es: "¡Hola!", text_en: "Hi!", color: "naranja", shape: "circulo", size: "m", visible: visibles.length < STK_MAX, sort: list.length + 1 });
    if (ins.error) return fail(ins.error, "No se pudo crear");
    toast("Sticker de texto creado: cambia el texto y guarda"); viewStickers();
  };

  const card = (it, i) => {
    const draft = Object.assign({}, it);
    const prevBox = h("div", { class: "stk-prev" }, stickerPreview(draft));
    const redraw = () => prevBox.replaceChildren(stickerPreview(draft));
    const sel = (key, opts) => {
      const el = h("select", { class: "in", onchange: () => { draft[key] = el.value; redraw(); } }, opts.map(([v, l]) => h("option", { value: v, selected: draft[key] === v ? true : null }, l)));
      return el;
    };
    const size = sel("size", [["s", "Pequeño"], ["m", "Mediano"], ["l", "Grande"]]);
    let tes, ten, color, shape;
    if (it.kind === "texto") {
      tes = h("input", { class: "in", value: it.text_es || "", maxlength: 40, oninput: () => { draft.text_es = tes.value; redraw(); } });
      ten = h("input", { class: "in", value: it.text_en || "", maxlength: 40, oninput: () => { draft.text_en = ten.value; } });
      color = sel("color", [["naranja", "Naranja"], ["crema", "Crema"], ["azul", "Azul"]]);
      shape = sel("shape", [["circulo", "Círculo"], ["redondeado", "Cuadrado redondeado"]]);
    }
    const vis = h("input", { type: "checkbox", checked: it.visible });
    vis.addEventListener("change", async () => {
      if (vis.checked && visibles.length >= STK_MAX) { vis.checked = false; return toast(`Solo caben ${STK_MAX} stickers en la página. Oculta otro primero.`, true); }
      const { error } = await sb.from("stickers").update({ visible: vis.checked }).eq("id", it.id);
      if (error) { vis.checked = !vis.checked; return fail(error, "No se pudo cambiar"); }
      toast(vis.checked ? "Ahora se ve en la página" : "Oculto de la página"); viewStickers();
    });
    const save = async () => {
      const rec = { size: size.value };
      if (it.kind === "texto") {
        rec.text_es = tes.value.trim(); rec.text_en = ten.value.trim(); rec.color = color.value; rec.shape = shape.value;
        if (!rec.text_es || !rec.text_en) return toast("Escribe el texto en ES y EN", true);
      }
      const { error } = await sb.from("stickers").update(rec).eq("id", it.id);
      if (error) return fail(error, "No se pudo guardar");
      toast("Guardado"); viewStickers();
    };
    const del = async () => {
      if (!(await confirmDo("¿Eliminar este sticker?"))) return;
      const { error } = await sb.from("stickers").delete().eq("id", it.id);
      if (error) return fail(error, "No se pudo eliminar");
      await removeFiles([it.image_path]);
      toast("Eliminado"); viewStickers();
    };
    const swap = (d) => { const j = i + d; [list[i], list[j]] = [list[j], list[i]]; persistOrder(); };
    const pos = posOf(it);
    return h("div", { class: "card stk-card" + (it.visible ? "" : " off") },
      prevBox,
      h("div", { class: "stk-f" },
        h("div", { class: "meta" },
          h("span", { class: "tag o" }, it.kind === "imagen" ? "Imagen" : "Texto"),
          it.visible ? h("span", { class: "tag st-respondida" }, `Visible · ${STK_POS[pos]}`) : h("span", { class: "tag st-archivada" }, "Oculto")),
        h("label", { class: "chk" }, vis, "Mostrar en la página"),
        h("div", { class: "grid2" },
          h("label", { class: "fld" }, "Tamaño", size),
          it.kind === "texto" ? h("label", { class: "fld" }, "Color", color) : null,
          it.kind === "texto" ? h("label", { class: "fld" }, "Texto ES", tes) : null,
          it.kind === "texto" ? h("label", { class: "fld" }, "Texto EN", ten) : null,
          it.kind === "texto" ? h("label", { class: "fld" }, "Forma", shape) : null),
        h("div", { class: "acts" },
          h("button", { class: "btn o sm icon", title: "Antes", "aria-label": "Mover antes", disabled: i === 0, onclick: () => swap(-1) }, "↑"),
          h("button", { class: "btn o sm icon", title: "Después", "aria-label": "Mover después", disabled: i === list.length - 1, onclick: () => swap(1) }, "↓"),
          h("button", { class: "btn sm", onclick: save }, "Guardar"),
          h("button", { class: "btn danger sm", onclick: del }, "Eliminar"))));
  };

  shell(h("div", {},
    h("div", { class: "head" }, h("h1", {}, "Stickers"),
      h("a", { class: "btn o sm", href: "../Main.dc.html", target: "_blank", rel: "noopener" }, "Ver en Inicio")),
    h("section", { class: "card" },
      h("p", { style: "margin:0 0 6px" }, h("b", {}, `Visibles: ${visibles.length} de ${STK_MAX}. `),
        "Se muestran en Inicio (modo oscuro y claro) y los visitantes pueden arrastrarlos. El orden define el lugar: 1.º arriba a la izquierda, 2.º abajo a la izquierda, 3.º arriba a la derecha y 4.º abajo a la derecha."),
      h("p", { class: "muted", style: "margin:0 0 16px" }, list.length ? "Si ocultas todos, vuelven a verse los stickers de ejemplo." : "Aún no hay stickers: se ven los de ejemplo. Sube tus diseños en PNG con fondo transparente para que luzcan recortados."),
      h("div", { class: "stk-add" },
        dropZone("+ Subir stickers (imagen)", true, addImages),
        h("button", { class: "btn o", onclick: addText }, "+ Sticker de texto"))),
    h("div", { class: "stk-grid" }, list.map(card))));
}
