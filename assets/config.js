/* Conexión pública con Supabase.
   La "anon key" es pública por diseño (va en el navegador); lo que protege los datos
   son las reglas de seguridad (RLS) definidas en supabase/schema.sql.
   Supabase → Project Settings → API: copia "Project URL" y la clave "anon public". */
window.SITE_CONFIG = {
  supabaseUrl: "https://ljvvcprkoueglwfwfqku.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxqdnZjcHJrb3VlZ2x3ZndmcWt1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0NTk5MjYsImV4cCI6MjExMzAzNTkyNn0.b-oSvPNitn2waWcvY5XrjZXFlKnrhoBctCBzwh85dmw"
};
