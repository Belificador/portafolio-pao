# Portafolio Creativo – Cutting Mat UI

Sitio estático publicado en Vercel, con contenido administrable desde `/admin`
(Supabase para datos, imágenes e inicio de sesión; Resend para avisos por correo).

## Estructura

- `*.dc.html` — páginas del sitio (`-Claro` = versión en modo claro). `Main.dc.html` es el inicio.
- `assets/site.js` — ventana **Cotizar**, botones Copiar y datos de contacto.
- `assets/cms.js` — pinta proyectos, filtros, destacados y páginas de detalle desde Supabase.
- `assets/config.js` — URL y clave pública (anon) de Supabase.
- `api/cotizar.js` — función de Vercel que guarda cada solicitud y envía el aviso por correo.
- `admin/` — panel: solicitudes, proyectos/piezas, categorías y etiquetas.
- `supabase/schema.sql` — tablas, permisos (RLS), almacenamiento de imágenes y datos iniciales.
- `_runtime/` — motor de las páginas (no editar).

## Puesta en marcha (una sola vez)

1. **Supabase** (supabase.com → New project)
   - SQL Editor → pega `supabase/schema.sql` → Run.
   - Authentication → Sign In / Providers → desactiva *Allow new users to sign up*.
   - Authentication → Users → *Add user* → tu correo y una contraseña.
   - SQL Editor → ejecuta (con tu correo):
     `insert into public.admins (user_id) select id from auth.users where email = 'leevieart@gmail.com';`
   - Project Settings → API: copia **Project URL** y **anon public key** en `assets/config.js`.
2. **Resend** (resend.com, crea la cuenta con el correo que recibirá los avisos) → API Keys → crea una.
3. **Vercel** → Settings → Environment Variables (Production y Preview):
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = clave *service_role* (secreta: solo aquí, nunca en el código)
   - `RESEND_API_KEY` = clave de Resend
   - `QUOTE_TO` = leevieart@gmail.com
   - (opcional) `QUOTE_FROM` = remitente de un dominio verificado en Resend
   - Luego **Redeploy**.

## Uso diario

Entra a `https://<tu-sitio>/admin` (guárdalo como ícono en el celular: “Agregar a pantalla de inicio”).

**Seguridad:** el panel exige correo + contraseña **y** un código de 6 dígitos de una app
(Google Authenticator / Authy). La primera vez muestra un QR para vincular la app. La base de datos
rechaza cualquier lectura o cambio sin ese código. Si pierdes el celular: en Supabase →
Authentication → Users → tu usuario → borra el factor MFA y vuelve a vincular al entrar.

- **Solicitudes**: cada cotización enviada desde el sitio, con estado, notas y respuesta por correo o WhatsApp.
- **Proyectos**: crea/edita proyectos (caso de estudio) y piezas; textos en ES y EN, portada, galería,
  categoría, etiquetas, destacado y publicado/borrador. ↑ ↓ cambia el orden en el sitio.
- **Categorías y etiquetas**: los filtros del portafolio y las tarjetas de categorías del inicio.
- **Stickers**: los stickers arrastrables de la portada del inicio.
- **Sobre mí**: el link del botón “Ver currículum” (tarjeta Experiencia) y los logos de
  *Habilidades y herramientas* (SVG o PNG con fondo transparente; cada logo se ve como sticker).

## Ver en local

`python3 -I -m http.server` en esta carpeta y abre `http://localhost:8000/Main.dc.html`
(el envío de cotizaciones solo funciona en Vercel, porque usa `api/cotizar.js`).
