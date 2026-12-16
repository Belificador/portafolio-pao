// Vercel Function: recibe una solicitud de cotización, la guarda en Supabase
// y envía un aviso por correo con Resend.
//
// Variables de entorno (Vercel → Settings → Environment Variables):
//   SUPABASE_URL               URL del proyecto (https://xxxx.supabase.co)
//   SUPABASE_SERVICE_ROLE_KEY  clave "service_role" (secreta, nunca en el código)
//   RESEND_API_KEY             clave de Resend (opcional: sin ella no se envía aviso)
//   QUOTE_TO                   correo que recibe el aviso (por defecto leevieart@gmail.com)
//   QUOTE_FROM                 remitente verificado en Resend (por defecto onboarding@resend.dev)

const LIMITS = { name: 120, email: 200, phone: 40, service: 80, timeline: 80, budget: 120, details: 5000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(v, max) {
  return String(v == null ? '' : v).replace(/\u0000/g, '').trim().slice(0, max);
}

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function validate(body) {
  const b = body && typeof body === 'object' ? body : {};
  const q = {};
  for (const k of Object.keys(LIMITS)) q[k] = clean(b[k], LIMITS[k]);
  q.lang = b.lang === 'en' ? 'en' : 'es';
  const errors = [];
  if (!q.name) errors.push('name');
  if (!EMAIL_RE.test(q.email)) errors.push('email');
  if (!q.details) errors.push('details');
  return { q, errors };
}

async function saveQuote(q) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase no está configurado');
  const r = await fetch(url.replace(/\/$/, '') + '/rest/v1/quotes', {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify(q),
  });
  if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 300));
  const rows = await r.json();
  return rows[0];
}

async function notify(q, row) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return 'skipped';
  const to = process.env.QUOTE_TO || 'leevieart@gmail.com';
  const from = process.env.QUOTE_FROM || 'Portafolio <onboarding@resend.dev>';
  const rows = [
    ['Nombre', q.name], ['Correo', q.email], ['Teléfono / WhatsApp', q.phone || '—'],
    ['Servicio', q.service || '—'], ['Plazo', q.timeline || '—'], ['Presupuesto', q.budget || '—'],
    ['Idioma', q.lang.toUpperCase()],
  ];
  const html =
    '<div style="font-family:Arial,sans-serif;color:#0D367D;max-width:560px">' +
    '<h2 style="margin:0 0 12px">Nueva solicitud de cotización</h2>' +
    '<table style="border-collapse:collapse;width:100%">' +
    rows.map(([k, v]) => '<tr><td style="padding:6px 10px 6px 0;font-weight:bold;white-space:nowrap">' + esc(k) + '</td><td style="padding:6px 0">' + esc(v) + '</td></tr>').join('') +
    '</table><h3 style="margin:18px 0 6px">Detalles</h3><p style="white-space:pre-wrap;margin:0">' + esc(q.details) + '</p>' +
    '<p style="margin-top:20px;font-size:13px;color:#555">Revísala en el panel: /admin · ID ' + esc(String(row && row.id || '')) + '</p></div>';
  const text = rows.map(([k, v]) => k + ': ' + v).join('\n') + '\n\nDetalles:\n' + q.details;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], reply_to: q.email, subject: 'Nueva cotización – ' + q.name + (q.service ? ' (' + q.service + ')' : ''), html, text }),
  });
  if (!r.ok) throw new Error('Resend ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return 'sent';
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method' });
  }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { body = {}; } }
  body = body || {};

  // Anti-spam: campo trampa invisible y tiempo mínimo para llenar el formulario.
  if (clean(body.website, 200) || (Number(body.elapsed) > 0 && Number(body.elapsed) < 2500)) {
    return res.status(200).json({ ok: true });
  }

  const { q, errors } = validate(body);
  if (errors.length) return res.status(400).json({ ok: false, error: 'invalid', fields: errors });

  let row;
  try {
    row = await saveQuote(q);
  } catch (e) {
    console.error('[cotizar] save failed', e.message);
    return res.status(500).json({ ok: false, error: 'save' });
  }
  try {
    await notify(q, row);
  } catch (e) {
    // La solicitud ya quedó guardada: el aviso fallido no debe romper la respuesta.
    console.error('[cotizar] notify failed', e.message);
  }
  return res.status(200).json({ ok: true });
};

module.exports.validate = validate;
