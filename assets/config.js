/* Conexión pública con Supabase.
   La "anon key" es pública por diseño (va en el navegador); lo que protege los datos
   son las reglas de seguridad (RLS) definidas en supabase/schema.sql.
   Supabase → Project Settings → API: copia "Project URL" y la clave "anon public". */
window.SITE_CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: ""
};
