export function FaltaConfigurar() {
  return (
    <main className="gutter mx-auto flex max-w-lg flex-1 flex-col justify-center gap-4 py-10">
      <h1 className="font-display text-2xl">Falta conectar Supabase</h1>
      <p className="text-tenue">
        Rellena <code>NEXT_PUBLIC_SUPABASE_URL</code> y <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (en{' '}
        <code>.env.local</code> o en las variables de Cloudflare Pages) y vuelve a construir la web. Los
        pasos están en el README del proyecto.
      </p>
    </main>
  );
}
