// Cuentas de acceso: crear (con contraseña provisional) y quitar. La llaman el panel de Calco
// y el panel del estudio con supabase.functions.invoke('cuentas', { body }).
// Quién llama se mira con su propio JWT; lo demás, con la clave service_role.
// SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY los pone Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { manejar, type Deps, type Rol } from './logica.ts';

const URL_BD = Deno.env.get('SUPABASE_URL') ?? '';
const admin = createClient(URL_BD, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
  auth: { persistSession: false, autoRefreshToken: false },
});

// La web: calco.app y los subdominios de los estudios.
function cors(origen: string | null): Record<string, string> {
  const ok = origen && /^https:\/\/([a-z0-9-]+\.)?calco\.app$/.test(origen);
  return {
    ...(ok ? { 'Access-Control-Allow-Origin': origen } : {}),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

Deno.serve(async (req) => {
  const cabeceras = cors(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras });
  if (req.method !== 'POST') return Response.json({ error: 'Solo POST' }, { status: 405, headers: cabeceras });

  const jwt = req.headers.get('authorization');
  const deps: Deps = {
    async quien() {
      if (!jwt) return null;
      const yo = createClient(URL_BD, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
        global: { headers: { Authorization: jwt } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const [u, s, e, r] = await Promise.all([yo.auth.getUser(jwt.replace(/^Bearer /i, '')),
        yo.rpc('es_superadmin'), yo.rpc('mi_estudio'), yo.rpc('es_responsable')]);
      // Sin sesión (anon no puede llamar a las RPC) o JWT caducado.
      if (u.error || !u.data.user || s.error || e.error || r.error) return null;
      return { id: u.data.user.id, superadmin: s.data === true, estudio: (e.data as string | null) ?? null, responsable: r.data === true };
    },
    async miembro(userId) {
      const { data, error } = await admin.from('miembros').select('estudio_id, rol').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data as { estudio_id: string; rol: Rol } | null;
    },
    async esSuperadmin(userId) {
      const { count, error } = await admin.from('superadmins').select('user_id', { count: 'exact', head: true }).eq('user_id', userId);
      if (error) throw error;
      return (count ?? 0) > 0;
    },
    async crearUsuario(email, clave) {
      const { data, error } = await admin.auth.admin.createUser({
        email, password: clave, email_confirm: true, user_metadata: { must_change_password: true },
      });
      if (error) {
        return { error: error.code === 'email_exists' || /already been registered/i.test(error.message) ? 'existe' : error.message };
      }
      return { id: data.user.id };
    },
    async borrarUsuario(id) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
    },
    async vincular(f) {
      const { error } = await admin.from('miembros').insert(f);
      return error ? error.message : null;
    },
  };

  try {
    const cuerpo = await req.json().catch(() => null);
    const r = await manejar(cuerpo, deps);
    return Response.json(r.cuerpo, { status: r.status, headers: cabeceras });
  } catch (e) {
    console.error('cuentas', e);
    return Response.json({ error: 'Algo ha fallado. Prueba otra vez en un momento.' }, { status: 500, headers: cabeceras });
  }
});
