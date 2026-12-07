// Supabase de mentira para probar la web estática (out/) en local: `node pruebas/mock.js out`.
// Dos estudios: «demo» (Ana y Leo) y «otro» (Rita). Usuarios: ana@test y resp@test (responsable) de demo, rita@test (otro),
// baja@test (tatuador de demo dado de baja: mi_tatuador() da null) y super@test (superadmin, sin estudio).
// Las tablas por estudio imitan la política restrictiva de 0017: con sesión solo se ve lo del propio estudio.
// Permiso de soporte (solo demo): con él vigente y una entrada de super@test desde que se dio, super@test lee las filas de demo.
// Cuentas de los estudios (cuentas_estudio); la función «cuentas» deja a resp@test crear y quitar las de recepción de demo.
// Baja de un estudio: exportar_estudio solo con «cerrado» (los demás, 55000) y la función «cuentas» con accion borrar_estudio
// (con /__fallar {"rpc":"borrar_estudio"} deja una cuenta pendiente).
// GET /__registro devuelve lo que se ha escrito (solicitudes, subidas, firmas…) para comprobarlo en e2e.js.
// POST /__fallar {"rpc":"mi_estudio"} hace que esa RPC responda 503 hasta otro POST /__fallar {}.
const http=require('http'),fs=require('fs'),path=require('path');
const OUT=process.argv[2];
const hoy=new Date();const f=n=>{const d=new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate()+n);return d.toISOString().slice(0,10)};
const D1='00000000-0000-4000-8000-000000000d01',D2='00000000-0000-4000-8000-000000000d02';
const ESTUDIOS={
 demo:{id:D1,subdominio:'demo',nombre:'Estudio Demo',nombre_corto:'Demo',direccion:'Calle Mayor, 1 · Madrid',ciudad:'Madrid',region:'Madrid',normativa:'la normativa de tatuaje de la Comunidad de Madrid',telefono:'+34 600 000 001',instagram:'estudiodemo',mapa:'https://maps.google.com/?q=Calle+Mayor+1+Madrid',titular:'',nif:'',resenas:'',logo:null,color_principal:null,color_secundario:null,fondo:null,modulos:{},
  tatuadores:[{id:'a',slug:'ana',nombre:'Ana',color:null,estilo:'Fine line',instagram:'ana.tattoo'},{id:'b',slug:'leo',nombre:'Leo',color:null,estilo:'Blackwork',instagram:'leo.tattoo'}]},
 otro:{id:D2,subdominio:'otro',nombre:'Otro Estudio',nombre_corto:'Otro',direccion:'Calle Colón, 2 · Valencia',ciudad:'Valencia',region:'Valencia',normativa:'',telefono:'+34 600 000 002',instagram:'otroestudio',mapa:'',titular:'',nif:'',resenas:'',logo:null,color_principal:null,color_secundario:null,fondo:null,modulos:{},
  tatuadores:[{id:'c',slug:'rita',nombre:'Rita',color:null,estilo:'Color',instagram:'rita.tattoo'}]}};
const T=[{id:'a',slug:'ana',nombre:'Ana',orden:1,estudio_id:D1},{id:'b',slug:'leo',nombre:'Leo',orden:2,estudio_id:D1},{id:'c',slug:'rita',nombre:'Rita',orden:1,estudio_id:D2}];
const R=[
 {id:'r1',tatuador_id:'a',fecha:f(0),inicio:'11:00:00',fin:'14:00:00',cliente:'Lucía',contacto:'600111222',nota:'Antebrazo, 2ª sesión',precio_cents:20000,entregado_cents:5000},
 {id:'r2',tatuador_id:'b',fecha:f(0),inicio:'16:00:00',fin:'20:00:00',cliente:'Pablo',contacto:'@pablo.ink',nota:''},
 {id:'r3',tatuador_id:'b',fecha:f(2),inicio:'00:00:00',fin:'24:00:00',cliente:'',contacto:'',nota:'Convención'},
 {id:'r4',tatuador_id:'a',fecha:f(3),inicio:'10:00:00',fin:'13:00:00',cliente:'Ana',contacto:'',nota:'',precio_cents:12000,entregado_cents:0},
 {id:'r5',tatuador_id:'a',fecha:f(3),inicio:'16:00:00',fin:'19:00:00',cliente:'Rubén',contacto:'',nota:'',precio_cents:8000,entregado_cents:8000},
 {id:'r6',tatuador_id:'b',fecha:f(6),inicio:'12:00:00',fin:'15:00:00',cliente:'Iris',contacto:'',nota:''},
 {id:'r7',tatuador_id:'a',fecha:f(-20),inicio:'11:00:00',fin:'14:00:00',cliente:'Carlos Martínez',contacto:'622333444',nota:'',precio_cents:35000,entregado_cents:15000},
 {id:'r8',tatuador_id:'a',fecha:f(-50),inicio:'11:00:00',fin:'14:00:00',cliente:'Elena',contacto:'@elena',nota:'',precio_cents:18000,entregado_cents:18000},
 {id:'r9',tatuador_id:'a',fecha:f(-80),inicio:'11:00:00',fin:'14:00:00',cliente:'Sofía',contacto:'633444555',nota:'',precio_cents:40000,entregado_cents:30000},
 {id:'r10',tatuador_id:'c',fecha:f(1),inicio:'10:00:00',fin:'12:00:00',cliente:'Marcos',contacto:'',nota:''}];
const CLI={r1:'c1',r7:'c2',r8:'c3',r9:'c1',r4:'c4',r5:'c5'};R.forEach(r=>{r.estudio_id=T.find(t=>t.id===r.tatuador_id).estudio_id;r.cliente_id=CLI[r.id]||null;r.fotos_final=[];r.cuidados_at=null;r.seguimiento_at=null});
R.find(r=>r.id==='r9').fotos_final=[D1+'/a/final1.jpg',D1+'/a/final2.jpg'];
const GAL=[{id:'g1',estudio_id:D1,tatuador_id:'a',reserva_id:null,ruta:D1+'/a/rosa.jpg',titulo:'Rosa fine line',created_at:new Date(Date.now()-5*864e5).toISOString()},
 {id:'g2',estudio_id:D2,tatuador_id:'c',reserva_id:null,ruta:D2+'/c/tigre.jpg',titulo:'Tigre de Rita',created_at:new Date(Date.now()-2*864e5).toISOString()}];
const FOTO=fs.readFileSync(__dirname+'/foto-prueba.jpg');
R.find(r=>r.id==='r9').cliente='Lucía';R.find(r=>r.id==='r9').contacto='600111222';
const C=[{id:'c1',tatuador_id:'a',nombre:'Lucía',contacto:'600111222',notas:'Piel sensible, cicatriza bien.',created_at:''},{id:'c2',tatuador_id:'a',nombre:'Carlos Martínez',contacto:'622333444',notas:'',created_at:''},{id:'c3',tatuador_id:'a',nombre:'Elena',contacto:'@elena',notas:'',created_at:''},{id:'c4',tatuador_id:'a',nombre:'Ana',contacto:'',notas:'',created_at:''},{id:'c5',tatuador_id:'a',nombre:'Rubén',contacto:'',notas:'',created_at:''}];
C.forEach(c=>c.estudio_id=D1);
const FIRMA='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const CONS=[{id:'k1',estudio_id:D1,tatuador_id:'a',reserva_id:'r9',cliente_id:'c1',token:'firmado',created_at:'',firmado_at:new Date(Date.now()-80*864e5).toISOString(),
 datos:{version:1,nombre:'Lucía Pérez Gil',dni:'12345678Z',nacimiento:'1996-04-12',telefono:'600111222',tutor:{nombre:'Ana Pérez Gil',dni:'87654321X',relacion:'Madre'},zona:'Antebrazo izquierdo, cara interna',descripcion:'Rosa fine line con tallo largo y dos hojas, unos 12 cm',salud:['alergias','piel','defensas'],salud_detalle:'Alergia al níquel y al látex. Dermatitis leve en el codo. Toma antihistamínicos en primavera y corticoides en crema de vez en cuando.',fotos:true},firma:FIRMA,tatuadores:{nombre:'Ana'},reservas:{fecha:f(-80)}},
];
R.forEach(r=>{if(r.precio_cents!=null)r.falta_cents=Math.max(r.precio_cents-r.entregado_cents,0)});
const P=[{id:'p1',reserva_id:'r1',tatuador_id:'a',fecha:f(-3),importe_cents:5000,forma:'bizum'},{id:'p2',reserva_id:'r5',tatuador_id:'a',fecha:f(-1),importe_cents:8000,forma:'efectivo'},
 {id:'p3',reserva_id:'r7',tatuador_id:'a',fecha:f(-20),importe_cents:15000,forma:'tarjeta'},{id:'p4',reserva_id:'r8',tatuador_id:'a',fecha:f(-50),importe_cents:18000,forma:null},
 {id:'p5',reserva_id:'r9',tatuador_id:'a',fecha:f(-80),importe_cents:30000,forma:'transferencia'}];
P.forEach(p=>{const x=R.find(r=>r.id===p.reserva_id);p.estudio_id=D1;p.reservas={cliente:x.cliente,fecha:x.fecha}});
const SOL=[{id:'s1',estudio_id:D1,tatuador_id:'a',nombre:'Marta',contacto:'611 22 33 44',idea:'Golondrina fine line en la muñeca, unos 5 cm',fecha_preferida:f(5),franja:'tarde',estado:'pendiente',created_at:new Date().toISOString()}];
const HOR=['a','b','c'].flatMap(t=>[1,2,3,4,5,6,7].map(d=>({tatuador_id:t,estudio_id:T.find(x=>x.id===t).estudio_id,dia:d,abierto:!(d===7),abre:'10:00:00',cierra:d===6?'14:00:00':'21:00:00'})));
const CIE=[{id:'c1',estudio_id:D1,tatuador_id:'a',desde:f(8),hasta:f(10),motivo:'Convención'}];
const BIZ={n:process.env.SINBIZUM?'':'600 123 456'};const SEN=[];const TAR=[{id:'t1',estudio_id:D1,codigo:'ROSA-7K2M',importe_cents:10000,saldo_cents:4000,comprador:'Ana',para:'Pablo',forma:'efectivo',caduca:f(300),anulada:false,created_at:new Date(Date.now()-60*864e5).toISOString()},{id:'t2',estudio_id:D1,codigo:'MAR5-QW8E',importe_cents:5000,saldo_cents:5000,comprador:'',para:'Lucía',forma:'bizum',caduca:f(200),anulada:false,created_at:new Date(Date.now()-10*864e5).toISOString()},{id:'t3',estudio_id:D1,codigo:'VIEJ-A999',importe_cents:5000,saldo_cents:0,comprador:'',para:'Iris',forma:'efectivo',caduca:f(100),anulada:false,created_at:new Date(Date.now()-90*864e5).toISOString()}];
// Enlaces: «baja» es de un estudio inactivo; «cierra» se ve bien pero el estudio se da de baja antes de firmar o avisar.
const NO={error:'no_disponible'};
const REG=[];const apunta=(...a)=>{REG.push(a.join(' '));console.log(...a)};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const exp=Math.floor(Date.now()/1000)+3600;
const USUARIOS={'ana@test':{id:'u1',estudio:D1,tatuador:'a'},'rita@test':{id:'u3',estudio:D2,tatuador:'c'},'resp@test':{id:'u4',estudio:D1,tatuador:null,responsable:true},
 'baja@test':{id:'u6',estudio:D1,tatuador:null},'super@test':{id:'u5',estudio:null,tatuador:null,superadmin:true}};
const TG={bot_usuario:null,configurado:false};let FALLA=null;
// Panel de Calco: estudios con su cuota del mes (admin_estudios). Las demás RPC admin_* y la función «cuentas» se apuntan.
const D3='00000000-0000-4000-8000-000000000d03';
const AE=[{id:D1,subdominio:'demo',nombre:'Estudio Demo',activo:true,notas:'Primer estudio. Paga por transferencia.',created_at:'2025-01-10T10:00:00Z',facturables:2,cuota_cents:2900,soporte_hasta:null,
  tatuadores:[{id:'a',nombre:'Ana',slug:'ana',alta:'2025-01-10',baja:null},{id:'b',nombre:'Leo',slug:'leo',alta:'2025-01-10',baja:null}]},
 {id:D2,subdominio:'otro',nombre:'Otro Estudio',activo:true,notas:null,created_at:'2025-03-02T10:00:00Z',facturables:1,cuota_cents:1900,soporte_hasta:null,
  tatuadores:[{id:'c',nombre:'Rita',slug:'rita',alta:'2025-03-02',baja:null}]},
 {id:D3,subdominio:'cerrado',nombre:'Estudio Cerrado',activo:false,notas:'Cerró en verano.',created_at:'2025-02-01T10:00:00Z',facturables:0,cuota_cents:0,soporte_hasta:null,
  tatuadores:[{id:'z',nombre:'Zoe',slug:'zoe',alta:'2025-02-01',baja:'2026-06-30'}]}];
const cuotaAE=e=>{e.facturables=e.tatuadores.filter(t=>!t.baja).length;e.cuota_cents=e.facturables?1900+1000*(e.facturables-1):0};
const usuario=email=>({id:USUARIOS[email].id,email,aud:'authenticated',role:'authenticated'});
const jwt=email=>b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:USUARIOS[email].id,email,exp,role:'authenticated',aud:'authenticated'})+'.x';
// ¿Quién llama? null = anónimo (clave anónima).
const quien=q=>{const a=(q.headers.authorization||'').replace('Bearer ','');const p=a.split('.');if(p.length!==3)return null;try{const e=JSON.parse(Buffer.from(p[1],'base64url')).email;return USUARIOS[e]?{email:e,...USUARIOS[e]}:null}catch{return null}};
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'*'};
// Filtros eq.x de PostgREST y la política restrictiva «solo su estudio» para quien tiene sesión.
const filtra=(filas,u,yo)=>{let x=filas;for(const[k,v]of u.searchParams)if(v.startsWith('eq.')&&k!=='select')x=x.filter(r=>r[k]===undefined||String(r[k])===v.slice(3));if(yo)x=x.filter(r=>r.estudio_id===yo.estudio||soporteVigente(yo,r.estudio_id));return x};
const SOPORTE={desde:null,hasta:null,entradas:[]};
const soporteVigente=(yo,e)=>Boolean(yo&&yo.superadmin&&e===D1&&SOPORTE.hasta&&new Date(SOPORTE.hasta)>new Date()&&SOPORTE.entradas.some(x=>x.email===yo.email&&x.entrada>=SOPORTE.desde));
const CUENTAS={[D1]:[{user_id:'u4',email:'resp@test',rol:'responsable',tatuador_id:null,tatuador:null},{user_id:'u1',email:'ana@test',rol:'tatuador',tatuador_id:'a',tatuador:'Ana'},{user_id:'u7',email:'recepcion@test',rol:'recepcion',tatuador_id:null,tatuador:null}],
 [D2]:[{user_id:'u3',email:'rita@test',rol:'tatuador',tatuador_id:'c',tatuador:'Rita'}]};
http.createServer((q,r)=>{let body='';q.on('data',c=>body+=c);q.on('end',()=>{
 const u=new URL(q.url,'http://x');const j=(o,s=200)=>{r.writeHead(s,{...cors,'content-type':'application/json'});r.end(JSON.stringify(o))};
 if(q.method==='OPTIONS'){r.writeHead(204,cors);return r.end()}
 if(u.pathname==='/__registro')return j(REG);
 if(u.pathname==='/__fallar'){FALLA=JSON.parse(body||'{}').rpc||null;return j({})}
 if(FALLA&&u.pathname==='/rest/v1/rpc/'+FALLA)return j({message:'Service Unavailable'},503);
 const yo=quien(q);
 if(u.pathname.startsWith('/auth/v1/token')){const e=JSON.parse(body||'{}').email||'ana@test';if(!USUARIOS[e])return j({error:'invalid_grant',error_description:'Invalid login credentials'},400);return j({access_token:jwt(e),token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'r',user:usuario(e)})}
 if(u.pathname==='/auth/v1/user')return yo?j(usuario(yo.email)):j({},401);
 if(u.pathname==='/auth/v1/logout')return j({});
 if(u.pathname==='/rest/v1/rpc/estudio_publico'){const s=String(JSON.parse(body||'{}').p_subdominio||'').trim().toLowerCase();return j(ESTUDIOS[s]||null)}
 // Como 0020: anon no lee estas tablas; la web pública usa estudio_publico y las funciones *_publica(s).
 if(!yo&&q.method==='GET'&&['/rest/v1/tatuadores','/rest/v1/galeria','/rest/v1/horarios','/rest/v1/cierres'].includes(u.pathname))return j({code:'42501',message:'permission denied for table '+u.pathname.slice(9)},401);
 if(u.pathname==='/rest/v1/rpc/galeria_publica'){const e=JSON.parse(body||'{}').p_estudio;return j(filtra(GAL.filter(g=>g.estudio_id===e),u,null).sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(({id,tatuador_id,ruta,titulo,created_at})=>({id,tatuador_id,ruta,titulo,created_at})))}
 if(u.pathname==='/rest/v1/rpc/horarios_publicos'){const e=JSON.parse(body||'{}').p_estudio;return j(HOR.filter(h=>h.estudio_id===e).map(({estudio_id,...h})=>h))}
 if(u.pathname==='/rest/v1/rpc/cierres_publicos'){const e=JSON.parse(body||'{}').p_estudio;return j(CIE.filter(c=>c.estudio_id===e&&c.hasta>=f(0)).map(({id,tatuador_id,desde,hasta})=>({id,tatuador_id,desde,hasta})))}
 if(u.pathname==='/rest/v1/tatuadores')return j(filtra(T,u,yo));
 if(u.pathname==='/rest/v1/rpc/ocupacion'){const b=JSON.parse(body||'{}');if(!b.p_estudio)return j({code:'PGRST202',message:'Could not find the function public.ocupacion(desde, hasta)'},404);return j(R.filter(x=>x.estudio_id===b.p_estudio&&x.fecha>=b.desde&&x.fecha<=b.hasta).map(({tatuador_id,fecha,inicio,fin})=>({tatuador_id,fecha,inicio,fin})))}
 if(u.pathname==='/rest/v1/rpc/mi_tatuador')return j(yo?yo.tatuador:null);
 if(u.pathname==='/rest/v1/rpc/mi_estudio')return j(yo?yo.estudio:null);
 if(u.pathname==='/rest/v1/rpc/es_recepcion')return j(false);
 if(u.pathname==='/rest/v1/rpc/es_responsable')return j(Boolean(yo&&yo.responsable));
 if(u.pathname==='/rest/v1/rpc/es_superadmin')return j(Boolean(yo&&yo.superadmin));
 if(u.pathname==='/rest/v1/rpc/admin_telegram'){if(!yo||!yo.superadmin)return j({code:'42501',message:'Solo la administración de Calco'},403);return j(TG)}
 if(u.pathname==='/rest/v1/rpc/configurar_telegram'){if(!yo||!yo.superadmin)return j({code:'P0001',message:'Solo la administración de Calco puede configurar los avisos'},400);const b=JSON.parse(body);Object.assign(TG,{bot_usuario:String(b.p_usuario).trim().replace(/^@/,''),configurado:true});apunta('TELEGRAM',body);return j(null)}
 if(u.pathname==='/rest/v1/rpc/exportar_estudio'){if(!yo||!yo.superadmin)return j({code:'42501',message:'Solo la administración de Calco'},403);
  if(JSON.parse(body).p_estudio!==D3)return j({code:'55000',message:'Desactiva el estudio antes'},400);const k=CONS[0];
  const cons=['k1','k2'].map((id,i)=>({id,firmado_at:k.firmado_at,datos:k.datos,firma:k.firma,tatuador:'Zoe',fecha:i?null:f(-80)}));
  return j({estudio:{...ESTUDIOS.demo,id:D3,subdominio:'cerrado',nombre:'Estudio Cerrado',nombre_corto:'Cerrado',tatuadores:[{id:'z',slug:'zoe',nombre:'Zoe',color:null,estilo:'',instagram:''}]},
   reservas:[{fecha:f(-80),inicio:'10:00:00',fin:'13:00:00',tatuador:'Zoe',cliente:'Lucía',contacto:'600111222',nota:'Antebrazo; 1ª sesión',precio_cents:30000,entregado_cents:30000},
    {fecha:f(-40),inicio:'16:00:00',fin:'18:00:00',tatuador:'Zoe',cliente:'Marta "la del puerto"',contacto:'@marta',nota:null,precio_cents:null,entregado_cents:0}],
   clientes:[{nombre:'=HYPERLINK("http://x")',contacto:'600111222',notas:'Cita en dos\nlíneas',tatuador:'Zoe',created_at:'2025-02-03T10:00:00Z'}],
   pagos:[{fecha:f(-80),tatuador:'Zoe',cliente:'Lucía',importe_cents:1250,forma:'bizum'}],consentimientos:cons})}
 if(u.pathname.startsWith('/rest/v1/rpc/admin_')&&u.pathname!=='/rest/v1/rpc/admin_telegram'){if(!yo||!yo.superadmin)return j({code:'42501',message:'Solo la administración de Calco'},403);
  const rpc=u.pathname.slice(13),b=JSON.parse(body||'{}');if(rpc==='admin_estudios'){AE[0].soporte_hasta=SOPORTE.hasta;return j(AE)}apunta('ADMIN',rpc,body);const e=AE.find(x=>x.id===(b.p_estudio));
  if(rpc==='admin_estudio_guardar'){if(AE.some(x=>x!==e&&x.subdominio===b.p_subdominio))return j({code:'23505',message:'duplicate key value violates unique constraint'},409);Object.assign(e,{subdominio:b.p_subdominio,activo:b.p_activo,notas:b.p_notas});return j(null)}
  if(rpc==='admin_crear_estudio'){const n={id:'e'+AE.length,...b.p_datos,activo:false,notas:null,created_at:new Date().toISOString(),soporte_hasta:null,tatuadores:[]};cuotaAE(n);AE.push(n);return j(n.id)}
  if(rpc==='admin_tatuador_alta'){const t={id:'t'+Date.now()+Math.random().toString(36).slice(2,6),nombre:b.p_nombre,slug:b.p_slug,alta:f(0),baja:null};e.tatuadores.push(t);cuotaAE(e);return j(t.id)}
  if(rpc==='admin_estudio_baja'){const x=AE.find(x=>x.id===b.p_estudio);let n=0;if(x){for(const t of x.tatuadores){if(!t.baja||t.baja>b.p_baja){t.baja=b.p_baja;n++}}cuotaAE(x)}return j(n)}
  if(rpc==='admin_tatuador_baja'){for(const x of AE){const t=x.tatuadores.find(t=>t.id===b.p_tatuador);if(t){t.baja=b.p_baja;cuotaAE(x)}}return j(null)}
  return j(null)}
 if(u.pathname==='/functions/v1/cuentas'){if(!yo)return j({error:'Inicia sesión'},401);const b=JSON.parse(body);
  const de=b.accion==='quitar'?Object.entries(CUENTAS).map(([e,l])=>[e,l.find(c=>c.user_id===b.user_id)]).find(x=>x[1]):[b.estudio_id,b];
  if(b.accion==='borrar_estudio'){if(!yo.superadmin)return j({error:'Solo la administración de Calco borra estudios'},403);apunta('BORRAR',body);
   if(b.estudio_id!==D3||b.confirmacion!=='cerrado')return j({error:'No se ha podido borrar. Revisa que el estudio esté desactivado y el subdominio escrito tal cual.'},400);
   return j(FALLA==='borrar_estudio'?{fotos:3,cuentas:1,pendiente:['cuenta u9']}:{fotos:3,cuentas:2,pendiente:[]})}
  if(!yo.superadmin&&!(yo.responsable&&de&&de[0]===yo.estudio&&de[1].rol==='recepcion'))return j({error:'Solo el responsable del estudio gestiona cuentas'},403);
  apunta('CUENTAS',body);
  if(b.accion==='quitar'){if(de)CUENTAS[de[0]].splice(CUENTAS[de[0]].indexOf(de[1]),1);return j({})}
  const t=b.tatuador_id&&[...T,...AE.flatMap(e=>e.tatuadores)].find(x=>x.id===b.tatuador_id);
  (CUENTAS[b.estudio_id]??=[]).push({user_id:'u'+Date.now(),email:b.email,rol:b.rol,tatuador_id:t?t.id:null,tatuador:t?t.nombre:null});
  return j({email:b.email,clave:'Provisional2345'})}
 if(u.pathname==='/rest/v1/rpc/cuentas_estudio'){const e=JSON.parse(body).p_estudio;if(!yo||!(yo.superadmin||(yo.responsable&&yo.estudio===e)))return j({code:'42501',message:'Solo el responsable del estudio'},403);return j(CUENTAS[e]||[])}
 if(u.pathname==='/rest/v1/rpc/soporte_permitir'){if(!yo||!yo.responsable)return j({code:'42501',message:'Solo el responsable del estudio'},403);const si=JSON.parse(body).p_activar;
  SOPORTE.desde=si?new Date().toISOString():null;SOPORTE.hasta=si?new Date(Date.now()+48*3600e3).toISOString():null;apunta('SOPORTE PERMITE',body);return j(SOPORTE.hasta)}
 if(u.pathname==='/rest/v1/rpc/soporte_entrar'){const e=JSON.parse(body).p_estudio;if(!yo||!yo.superadmin||e!==D1||!SOPORTE.hasta||new Date(SOPORTE.hasta)<=new Date())return j(null);
  SOPORTE.entradas.push({id:SOPORTE.entradas.length+1,estudio_id:D1,email:yo.email,tipo:'soporte',entrada:new Date().toISOString()});apunta('SOPORTE ENTRA',yo.email);return j(SOPORTE.hasta)}
 if(u.pathname==='/rest/v1/rpc/soporte_vigente')return j(soporteVigente(yo,JSON.parse(body).p_estudio));
 if(u.pathname==='/rest/v1/soporte_entradas')return j(yo&&yo.responsable&&yo.estudio===D1?[...SOPORTE.entradas].reverse():[]);
 if(u.pathname==='/rest/v1/estudios'){if(q.method==='PATCH'){const e=Object.values(ESTUDIOS).find(e=>'eq.'+e.id===u.searchParams.get('id'));if(!yo||!yo.responsable||!e||e.id!==yo.estudio)return j([]);Object.assign(e,JSON.parse(body));apunta('ESTUDIO',q.method,body);return j(null,204)}const x=Object.values(ESTUDIOS).filter(e=>yo&&e.id===yo.estudio).map(e=>({...e,soporte_desde:e.id===D1?SOPORTE.desde:null,soporte_hasta:e.id===D1?SOPORTE.hasta:null}));return j((q.headers.accept||'').includes('vnd.pgrst.object')?x[0]||null:x)}
 if(u.pathname==='/rest/v1/reservas'){if(q.method==='GET'){const fl=u.searchParams.get('falta_cents');const rr=filtra(R,u,yo).filter(x=>(!yo||!yo.tatuador||x.tatuador_id===yo.tatuador)&&(!fl||(x.falta_cents>0&&x.fecha<=f(0))));return j(rr.map(x=>({precio_cents:null,entregado_cents:0,...x})))};apunta('RESERVA',q.method,u.search,body);return j({id:'nueva'},201)}
 if(u.pathname==='/rest/v1/galeria'){if(q.method==='GET')return j(filtra(GAL,u,yo).sort((a,b)=>b.created_at.localeCompare(a.created_at)));if(q.method==='POST'){const b=JSON.parse(body);GAL.unshift({id:'g'+GAL.length,estudio_id:yo&&yo.estudio,created_at:new Date().toISOString(),...b});apunta('GALERIA',body);return j(null,201)}apunta('GALERIA',q.method,u.search);return j(null,204)}
 if(u.pathname==='/rest/v1/rpc/puede_publicar')return j(JSON.parse(body).p_reserva==='r9');
 if(u.pathname.startsWith('/storage/v1/object/sign/')){const b=JSON.parse(body||'{}');if(b.paths)return j(b.paths.map(p=>({path:p,signedURL:'/object/public/referencias/'+p,error:null})));return j({signedURL:'/object/public/referencias/x.jpg'})}
 if(u.pathname.startsWith('/storage/v1/object/public/')){r.writeHead(200,{...cors,'content-type':'image/jpeg'});return r.end(FOTO)}
 if(u.pathname.startsWith('/storage/v1/object/')){apunta('STORAGE',q.method,u.pathname,yo?yo.email:'anon');return j({Key:u.pathname},200)}
 if(u.pathname==='/rest/v1/clientes'){if(q.method==='GET')return j(filtra(C,u,yo));apunta('CLIENTE',q.method,body);return j(null,204)}
 if(u.pathname==='/rest/v1/consentimientos'){if(q.method==='GET'){const p=Object.fromEntries(u.searchParams);let x=filtra(CONS,u,yo);if(p.firmado_at)x=x.filter(c=>c.firmado_at);if((q.headers.accept||'').includes('vnd.pgrst.object'))return j(x[0]||null);return j(x)}apunta('CONSENT',q.method,body);const nb=JSON.parse(body||'{}');CONS.push({id:'k'+(CONS.length+1),estudio_id:D1,tatuador_id:'a',cliente_id:(R.find(x=>x.id===nb.reserva_id)||{}).cliente_id,...nb,token:'nuevo',firmado_at:null});return j(null,201)}
 if(u.pathname==='/rest/v1/rpc/consentimiento_ver'){const t=JSON.parse(body).p_token;if(t==='baja')return j(NO);const c=CONS.find(c=>c.token===t);const k1=CONS[0].datos;return j(t==='abc'||t==='cierra'||c?{subdominio:'demo',tatuador:'Ana',fecha:f(0),cliente:'Lucía',firmado:!!(c&&c.firmado_at),texto:{normativa:'la norma',declaraciones:ESTUDIOS.demo.consentimiento_declaraciones||['Primera declaración','Segunda declaración']},previo:{nombre:k1.nombre,dni_final:'678Z',nacimiento:k1.nacimiento,telefono:k1.telefono,tutor:null}}:null)}
 if(u.pathname==='/rest/v1/rpc/consentimiento_firmar'){const b=JSON.parse(body);apunta('FIRMA',b.p_token,JSON.stringify(b.p_datos),'firma',b.p_firma.length,'bytes');return j(b.p_token==='cierra'?NO:true)}
 if(u.pathname==='/rest/v1/pagos'){if(q.method==='GET')return j(filtra(P,u,yo));apunta('PAGO',q.method,u.search,body);return j(null,201)}
 if(u.pathname==='/rest/v1/solicitudes'){if(q.method==='GET')return j(filtra(SOL,u,yo));apunta('SOLICITUD',q.method,yo?yo.email:'anon',body);return j(null,201)}
 if(u.pathname==='/rest/v1/rpc/telegram_estado')return j({bot:'CalcoAvisosBot',conectado:false,enlace:'https://t.me/CalcoAvisosBot?start=abc'});
 if(u.pathname==='/rest/v1/horarios'){if(q.method==='GET')return j(filtra(HOR,u,yo));apunta('HORARIO',u.search,body);r.writeHead(204,cors);return r.end()}
 if(u.pathname==='/rest/v1/cierres'){if(q.method==='GET')return j(filtra(CIE,u,yo));apunta('CIERRE',q.method,body);return j(null,201)}
 if(u.pathname==='/rest/v1/rpc/bizum_de')return j(BIZ.n);
 if(u.pathname==='/rest/v1/rpc/guardar_bizum'){BIZ.n=JSON.parse(body).p_numero;apunta('BIZUM',body);return j(null)}
 if(u.pathname==='/rest/v1/senales'){if(q.method==='GET'){const rid=u.searchParams.get('reserva_id');const x=SEN.find(s=>'eq.'+s.reserva_id===rid)||null;return j(x)}if(q.method==='POST'){const b=JSON.parse(body);SEN.push({id:'sn'+SEN.length,token:'tok'+SEN.length,avisada_at:null,pago_id:null,...b});apunta('SENAL',body);return j(null,201)}apunta('SENAL',q.method,u.search);SEN.length=0;return j(null,204)}
 if(u.pathname==='/rest/v1/rpc/senal_confirmar'){const s=SEN.find(s=>s.id===JSON.parse(body).p_senal);s.pago_id='px';apunta('CONFIRMA',body);return j(null)}
 if(u.pathname==='/rest/v1/rpc/senal_ver'){const t=JSON.parse(body).p_token;if(t==='baja')return j(NO);return j(t==='tok'||t==='cierra'?{subdominio:'demo',tatuador:'Ana',bizum:'600 123 456',importe_cents:5000,fecha:f(3),inicio:'10:00:00',fin:'13:00:00',concepto:'Señal Ana '+f(3).slice(8)+'/'+f(3).slice(5,7),avisada:false,pagada:false}:null)}
 if(u.pathname==='/rest/v1/rpc/senal_avisar'){const t=JSON.parse(body).p_token;apunta('AVISA',body);return j(t==='cierra'?NO:true)}
 if(u.pathname==='/rest/v1/tarjetas_regalo'){if(q.method==='GET'){const p=Object.fromEntries(u.searchParams);let x=filtra(TAR,u,yo);if(p.codigo)x=x.filter(t=>'eq.'+t.codigo===p.codigo);if((q.headers.accept||'').includes('vnd.pgrst.object'))return j(x[0]||null);return j(x)}if(q.method==='POST'){const b=JSON.parse(body);const t={id:'t'+TAR.length,estudio_id:D1,codigo:'NUEV-A234',saldo_cents:b.importe_cents,anulada:false,created_at:new Date().toISOString(),...b};TAR.unshift(t);apunta('TARJETA',body);return j({id:t.id},201)}apunta('TARJETA',q.method,u.search,body);return j(null,204)}
 if(u.pathname==='/rest/v1/rpc/push_activo')return j(false);
 if(u.pathname.startsWith('/rest/'))return j({}, 200);
 // estáticos
 // Como el Worker (Task 7): /<slug>/… de un tatuador se sirve desde /tatuador/….
 const seg=decodeURIComponent(u.pathname).split('/');if(seg.length>2&&seg[1]&&!fs.existsSync(path.join(OUT,seg[1]))&&!seg[1].includes('.'))seg[1]='tatuador';
 let p=path.join(OUT,seg.join('/'));if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');
 if(!fs.existsSync(p)){r.writeHead(404);return r.end('404')}
 const ext=path.extname(p);r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'}[ext]||'application/octet-stream'});fs.createReadStream(p).pipe(r);
})}).listen(4321,()=>console.log('ok'));
