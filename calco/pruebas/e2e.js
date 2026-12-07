// Recorrido de la web pública con el mock (`node pruebas/mock.js out`): `node pruebas/e2e.js [carpeta-capturas]`.
// Imprime cada comprobación y acaba con código 1 si alguna falla.
const fs = require('fs');
const { chromium, devices } = require('playwright');
const S = process.argv[2];
const W = 'http://localhost:4321';
let fallos = 0;
const ok = (que, si) => { console.log(`${si ? 'OK   ' : 'FALLO'} ${que}`); if (!si) fallos++; };
const foto = (p, n) => (S ? p.screenshot({ path: `${S}/${n}.png`, fullPage: true }) : null);
const texto = (p) => p.locator('body').innerText();
const registro = () => fetch(W + '/__registro').then((r) => r.json());

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(`${m.text()} ${m.location().url}`); });
  p.on('response', (r) => { if (r.status() >= 400) errs.push(`${r.status()} ${r.url()}`); });

  // 1) Portada de demo.
  await p.goto(W + '/?estudio=demo');
  await p.getByRole('heading', { name: 'Ana' }).first().waitFor({ timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(800);
  let t = await texto(p);
  ok('la portada muestra el nombre de demo', t.includes('Estudio Demo'));
  ok('y no «Origin»', !t.includes('Origin') && !(await p.title()).includes('Origin'));
  ok('lista a Ana y a Leo', t.includes('Ana') && t.includes('Leo'));
  ok('y no a Rita', !t.includes('Rita'));
  ok('la agenda carga (ocupacion con el estudio)', !t.includes('No se pudo cargar la agenda'));
  const imgs = await p.locator('img').evaluateAll((l) => l.map((i) => i.getAttribute('src') || ''));
  ok('los destacados salen de la galería de demo', imgs.some((s) => s.includes('/galeria/00000000-0000-4000-8000-000000000d01/a/')));
  ok('sin fotos de otro estudio ni de public/trabajos', !imgs.some((s) => s.includes('000000000d02') || s.includes('/trabajos/')));
  await foto(p, 'portada');
  // Dominio raíz sin estudio: la web de venta (no «Este estudio no está disponible»).
  await p.goto(W + '/'); await p.waitForTimeout(1000);
  t = await texto(p);
  ok('el dominio raíz enseña la web de venta con el precio', t.includes('con tu marca') && t.includes('19 €') && t.includes('29 €'));
  ok('la web de venta no dice «no disponible»', !t.includes('no está disponible'));
  await foto(p, 'venta');
  await p.goto(W + '/?estudio=demo'); await p.waitForTimeout(800);

  // 2) Estudio que no existe.
  await p.goto(W + '/?estudio=nada');
  await p.getByText('no está disponible').first().waitFor({ timeout: 8000 }).catch(() => {});
  ok('/?estudio=nada muestra «no está disponible»', (await texto(p)).includes('no está disponible'));

  // 3) Pedir cita con una foto: la foto va a <estudio>/<tatuador>/ y la solicitud sale sin sesión.
  await p.goto(W + '/cita/?estudio=demo&t=ana');
  await p.getByText('¿Con quién?').waitFor({ timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(500);
  t = await texto(p);
  ok('el formulario de cita lista a Ana y Leo, no a Rita', t.includes('Ana') && t.includes('Leo') && !t.includes('Rita'));
  await p.fill('#nombre', 'Marta Ruiz'); await p.fill('#contacto', '611223344'); await p.fill('#idea', 'Golondrina en la muñeca');
  await p.setInputFiles('#fotos', __dirname + '/foto-prueba.jpg');
  await p.check('#privacidad');
  await p.getByRole('button', { name: 'Enviar solicitud' }).click();
  await p.getByText('Solicitud enviada').waitFor({ timeout: 8000 }).catch(() => {});
  ok('la solicitud se envía', await p.getByText('Solicitud enviada').isVisible());
  let reg = await registro();
  ok('la foto sube a referencias/<estudio>/<tatuador>/', reg.some((l) => /STORAGE POST \/storage\/v1\/object\/referencias\/00000000-0000-4000-8000-000000000d01\/a\/[0-9a-f-]{36}\.jpg anon/.test(l)));
  ok('la solicitud lleva esa ruta', reg.some((l) => l.startsWith('SOLICITUD POST anon') && l.includes('"00000000-0000-4000-8000-000000000d01/a/')));

  // 4) Enlaces de un estudio dado de baja.
  await p.goto(W + '/consentimiento/?estudio=demo&t=baja'); await p.waitForTimeout(1200);
  ok('consentimiento de un estudio inactivo: «no disponible»', (await texto(p)).includes('no disponible'));
  await p.goto(W + '/senal/?estudio=demo&t=baja'); await p.waitForTimeout(1200);
  ok('señal de un estudio inactivo: «no disponible»', (await texto(p)).includes('no disponible'));
  await p.goto(W + '/senal/?estudio=demo&t=cierra');
  await p.getByRole('button', { name: 'Ya he hecho el Bizum' }).click({ timeout: 8000 }); await p.waitForTimeout(800);
  t = await texto(p);
  ok('avisar de la señal con el estudio ya de baja: «no disponible», no «¡Gracias!»', t.includes('no disponible') && !t.includes('¡Gracias!'));
  await p.goto(W + '/consentimiento/?estudio=demo&t=cierra');
  await p.locator('#dni').waitFor({ timeout: 8000 });
  ok('el formulario muestra las declaraciones del estudio', (await texto(p)).includes('Primera declaración') && (await p.locator('input[id^="declaro-"]').count()) === 2);
  await p.fill('#dni', '12345678Z'); await p.fill('#zona', 'Antebrazo');
  for (const c of await p.locator('input[id^="declaro-"], #consiento-salud').all()) await c.check();
  await p.locator('canvas').scrollIntoViewIfNeeded();
  const lienzo = await p.locator('canvas').boundingBox();
  await p.mouse.move(lienzo.x + 30, lienzo.y + 40); await p.mouse.down();
  await p.mouse.move(lienzo.x + 120, lienzo.y + 80, { steps: 5 }); await p.mouse.move(lienzo.x + 200, lienzo.y + 50, { steps: 5 }); await p.mouse.up();
  await p.getByRole('button', { name: 'Firmar y enviar' }).click(); await p.waitForTimeout(800);
  t = await texto(p);
  reg = await registro();
  ok('se intentó firmar', reg.some((l) => l.startsWith('FIRMA cierra')));
  ok('firmar con el estudio ya de baja: «no disponible», no «¡Firmado!»', t.includes('no disponible') && !t.includes('¡Firmado'));
  await foto(p, 'consentimiento-baja');

  // 5) Con la sesión de otro estudio (rita@test) la web de demo se ve igual.
  await p.goto(W + '/panel/?estudio=otro');
  await p.fill('#email', 'rita@test'); await p.fill('#password', 'x'); await p.click('button[type=submit]');
  await p.waitForTimeout(1500);
  await p.goto(W + '/?estudio=demo');
  await p.getByRole('heading', { name: 'Ana' }).first().waitFor({ timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(800);
  t = await texto(p);
  const imgs2 = await p.locator('img').evaluateAll((l) => l.map((i) => i.getAttribute('src') || ''));
  ok('con sesión de otro estudio: Ana y Leo y la galería de demo', t.includes('Ana') && t.includes('Leo') && imgs2.some((s) => s.includes('000000000d01/a/')));
  ok('con sesión de otro estudio: la agenda carga', !t.includes('No se pudo cargar la agenda'));
  await foto(p, 'portada-con-sesion');

  // 6) Agenda de un tatuador: /<slug>/ (el mock sirve /tatuador/, como el Worker).
  await p.goto(W + '/ana/?estudio=demo');
  await p.getByText('Agenda de Ana').first().waitFor({ timeout: 8000 }).catch(() => {});
  t = await texto(p);
  ok('/ana/ muestra «Agenda de Ana»', t.includes('Agenda de Ana'));
  ok('y enlaza a la agenda de Leo', (await p.locator('a[href="/leo/"]').count()) > 0);
  await foto(p, 'agenda-ana');
  await p.goto(W + '/rita/?estudio=demo'); await p.waitForTimeout(1200);
  t = await texto(p);
  ok('/rita/ en demo no existe', t.includes('Esta página no existe') && !t.includes('Agenda de Rita'));

  // 7) Enlaces de demo abiertos en la web de otro estudio.
  await p.goto(W + '/senal/?estudio=otro&t=tok'); await p.waitForTimeout(1200);
  t = await texto(p);
  ok('señal de demo abierta en «otro»: «no disponible»', t.includes('no disponible') && !t.includes('Ya he hecho el Bizum'));
  await p.goto(W + '/consentimiento/?estudio=otro&t=abc'); await p.waitForTimeout(1200);
  ok('consentimiento de demo abierto en «otro»: «no disponible»', (await texto(p)).includes('no disponible'));
  await p.goto(W + '/senal/?estudio=demo&t=tok');
  await p.getByRole('button', { name: 'Ya he hecho el Bizum' }).waitFor({ timeout: 8000 }).catch(() => {});
  ok('control: la señal en demo sí se ve', await p.getByRole('button', { name: 'Ya he hecho el Bizum' }).isVisible());

  // 8) Panel de demo con la sesión de rita@test (de «otro»): bloqueado y sin pedir datos.
  const pedidas = [];
  const apuntaPedida = (q) => { if (/\/rest\/v1\/(reservas|solicitudes|tatuadores|clientes|pagos)/.test(q.url())) pedidas.push(q.url()); };
  p.on('request', apuntaPedida);
  await p.goto(W + '/panel/?estudio=demo');
  await p.getByText('Esta cuenta es de otro estudio').waitFor({ timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(800);
  ok('rita@test en demo: «Esta cuenta es de otro estudio»', (await texto(p)).includes('Esta cuenta es de otro estudio'));
  ok('y no se piden datos del panel', pedidas.length === 0);
  p.off('request', apuntaPedida);
  await foto(p, 'panel-otro-estudio');
  await p.getByRole('button', { name: 'Cerrar sesión' }).click().catch(() => {});
  await p.locator('#email').waitFor({ timeout: 8000 }).catch(() => {});
  ok('«Cerrar sesión» vuelve al login', await p.locator('#email').isVisible());

  // 9) La responsable de demo: selector de tatuadores, ajustes del estudio y módulos.
  await p.fill('#email', 'resp@test'); await p.fill('#password', 'x'); await p.click('button[type=submit]');
  const selector = p.getByRole('group', { name: 'Agenda de' });
  await selector.waitFor({ timeout: 8000 }).catch(() => {});
  ok('resp@test ve un selector con Ana y Leo',
    (await selector.getByRole('button', { name: 'Ana' }).count()) === 1 && (await selector.getByRole('button', { name: 'Leo' }).count()) === 1);
  await p.getByRole('tab', { name: 'Clientes' }).click().catch(() => {}); await p.waitForTimeout(800);
  ok('control: con regalos encendido, «Tarjetas regalo» en Clientes', (await texto(p)).includes('Tarjetas regalo'));
  await p.getByRole('tab', { name: 'Ajustes' }).click().catch(() => {});
  await p.getByText('Datos del estudio').waitFor({ timeout: 8000 }).catch(() => {});
  ok('en Ajustes, «Datos del estudio»', (await texto(p)).includes('Datos del estudio'));
  await foto(p, 'ajustes-estudio');
  // Texto propio del consentimiento: se guarda como líneas y se limpia al volver al modelo.
  await p.getByLabel('Declaraciones del consentimiento').fill('Línea propia uno\n\nLínea propia dos').catch(() => {});
  await p.getByRole('button', { name: 'Guardar texto' }).click().catch(() => {});
  await p.waitForTimeout(800);
  reg = await registro();
  ok('se guarda el texto propio del consentimiento, sin líneas vacías',
    reg.some((l) => l.startsWith('ESTUDIO PATCH') && l.includes('"consentimiento_declaraciones":["Línea propia uno","Línea propia dos"]')));
  await p.getByLabel('Tarjetas regalo').uncheck().catch(() => {});
  await p.getByRole('button', { name: 'Guardar los datos del estudio' }).click().catch(() => {});
  await p.waitForTimeout(800);
  reg = await registro();
  ok('se guardan los módulos del estudio', reg.some((l) => l.startsWith('ESTUDIO PATCH') && l.includes('"regalos":false')));
  await p.goto(W + '/panel/?estudio=demo');
  await p.getByRole('tab', { name: 'Clientes' }).click({ timeout: 8000 }).catch(() => {}); await p.waitForTimeout(800);
  t = await texto(p);
  ok('con regalos apagado, no aparece «Tarjetas regalo» en Clientes', t.includes('Clientes') && !t.includes('Tarjetas regalo'));

  // 10) Si una RPC de la sesión falla, el panel no decide nada: «No se pudo comprobar tu cuenta», no «otro estudio».
  const fallar = (o) => fetch(W + '/__fallar', { method: 'POST', body: JSON.stringify(o) });
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await fallar({ rpc: 'mi_estudio' });
  await p.goto(W + '/panel/?estudio=demo');
  await p.fill('#email', 'ana@test'); await p.fill('#password', 'x'); await p.click('button[type=submit]');
  await p.getByText('No se pudo comprobar tu cuenta').waitFor({ timeout: 8000 }).catch(() => {});
  t = await texto(p);
  ok('con mi_estudio caída: «No se pudo comprobar tu cuenta»', t.includes('No se pudo comprobar tu cuenta'));
  ok('y no «otro estudio»', !t.includes('otro estudio'));
  await foto(p, 'panel-sin-comprobar');
  await fallar({});
  await p.getByRole('button', { name: 'Reintentar' }).click().catch(() => {});
  await p.getByRole('tab', { name: 'Agenda' }).waitFor({ timeout: 8000 }).catch(() => {});
  ok('«Reintentar» con la red de vuelta abre el panel (pestaña «Agenda»)',
    !(await texto(p)).includes('No se pudo comprobar') && (await p.getByRole('tab', { name: 'Agenda' }).count()) === 1);
  await p.goto(W + '/panel/consentimiento/?estudio=demo&id=k1');
  await p.getByText('Lucía Pérez Gil').first().waitFor({ timeout: 8000 }).catch(() => {});
  t = await texto(p);
  ok('/panel/consentimiento/?id=k1 como ana@test: «Lucía Pérez Gil», «Consentimiento informado» e «Imprimir o guardar PDF»',
    t.includes('Lucía Pérez Gil') && t.includes('Consentimiento informado') && (await p.getByRole('button', { name: 'Imprimir o guardar PDF' }).count()) === 1);

  // 11) /admin/: solo la administración de Calco, y nunca en el subdominio de un estudio.
  const admin = [];
  const apuntaAdmin = (q) => { if (/\/rpc\/(admin_|configurar_)/.test(q.url())) admin.push(q.url()); };
  p.on('request', apuntaAdmin);
  await p.goto(W + '/admin/?estudio=demo');
  await p.getByText('calco.app/admin').waitFor({ timeout: 8000 }).catch(() => {});
  ok('/admin/ en el subdominio de demo: «calco.app/admin»', (await texto(p)).includes('calco.app/admin'));
  await p.goto(W + '/admin/');
  await p.getByText('Solo para la administración de Calco').waitFor({ timeout: 8000 }).catch(() => {});
  ok('/admin/ como ana@test: «Solo para la administración de Calco»', (await texto(p)).includes('Solo para la administración de Calco'));
  ok('y no se pide nada de la administración', admin.length === 0);
  p.off('request', apuntaAdmin);
  await foto(p, 'admin-no');
  await p.getByRole('button', { name: 'Cerrar sesión' }).click().catch(() => {});
  await p.locator('#email').waitFor({ timeout: 8000 }).catch(() => {});
  ok('/admin/ sin sesión: el login', await p.locator('#email').isVisible());
  t = await texto(p);
  ok('y dice «Administración de Calco», no «Panel del estudio»', t.includes('Administración de Calco') && !t.includes('Panel del estudio'));
  await p.fill('#email', 'super@test'); await p.fill('#password', 'x'); await p.click('button[type=submit]');
  await p.getByText('Avisos por Telegram').waitFor({ timeout: 8000 }).catch(() => {});
  t = await texto(p);
  ok('/admin/ como super@test: «Estudios» y «Avisos por Telegram»', t.includes('Estudios') && t.includes('Avisos por Telegram'));
  await p.fill('#bot-clave', '123:abc').catch(() => {}); await p.fill('#bot-usuario', '@CalcoAvisosBot').catch(() => {});
  await p.getByRole('button', { name: 'Guardar el bot' }).click().catch(() => {});
  await p.getByText('@CalcoAvisosBot').first().waitFor({ timeout: 8000 }).catch(() => {});
  reg = await registro();
  ok('guardar el bot llama a configurar_telegram', reg.some((l) => l.startsWith('TELEGRAM') && l.includes('"p_usuario"')));
  ok('y se ve el bot configurado', (await texto(p)).includes('@CalcoAvisosBot'));
  await foto(p, 'admin');
  const fallosPagina = [];
  const apuntaFallo = (e) => fallosPagina.push(e.message);
  p.on('pageerror', apuntaFallo);
  await p.locator('header a').first().click().catch(() => {});
  await p.waitForTimeout(1000);
  p.off('pageerror', apuntaFallo);
  ok('pulsar el logo en /admin/ se queda en /admin/ y sin errores', fallosPagina.length === 0 && new URL(p.url()).pathname === '/admin/' && (await texto(p)).includes('Avisos por Telegram'));

  // 11b) Estudios con la cuota del mes, editar uno y dar de alta otro (el registro guarda el orden de los pasos).
  const sinDuro = async () => (await texto(p)).replace(/\u00a0/g, ' '); // Intl separa «€» con un espacio duro
  await p.getByText('Estudio Demo').first().waitFor({ timeout: 8000 }).catch(() => {});
  t = await sinDuro();
  ok('se ve «Estudio Demo» con «2 tatuadores facturables · 29,00 €»', t.includes('Estudio Demo') && t.includes('2 tatuadores facturables · 29,00 €'));
  ok('y el total del mes: 48,00 €', t.includes('48,00 €'));
  const demo = p.getByRole('article', { name: 'Estudio Demo' });
  await demo.getByRole('button', { name: 'Editar', exact: true }).click().catch(() => {});
  // Baja a mes vencido: la fecha propuesta es el próximo día 10 (Ana se dio de alta un día 10).
  await demo.getByRole('button', { name: 'Dar de baja' }).first().click().catch(() => {});
  const hoyD = new Date(); const prox = new Date(hoyD.getFullYear(), hoyD.getMonth() + (hoyD.getDate() >= 10 ? 1 : 0), 10);
  const esperada = `${prox.getFullYear()}-${String(prox.getMonth() + 1).padStart(2, '0')}-10`;
  ok('«Dar de baja» propone el fin del mes pagado (próximo día 10)', (await demo.locator('input[name=baja]').first().inputValue().catch(() => '')) === esperada);
  await demo.getByRole('button', { name: 'Cancelar' }).first().click().catch(() => {});
  // Baja del estudio a fin de mes: un botón que llama a admin_estudio_baja con el próximo día 10.
  p.once('dialog', (d) => d.accept());
  await p.getByRole('button', { name: /Baja del estudio a fin de mes/ }).first().click().catch(() => {});
  await p.waitForTimeout(600);
  reg = await registro();
  ok('«Baja del estudio a fin de mes» llama a admin_estudio_baja con el próximo día 10', reg.some((l) => l.startsWith('ADMIN admin_estudio_baja') && l.includes(`"p_baja":"${esperada}"`)));
  await demo.getByLabel('Subdominio').fill('otro').catch(() => {});
  await demo.getByRole('button', { name: 'Guardar cambios' }).click().catch(() => {});
  await demo.getByText('Ese subdominio ya lo usa otro estudio').waitFor({ timeout: 8000 }).catch(() => {});
  ok('editar demo con el subdominio «otro»: «Ese subdominio ya lo usa otro estudio»', (await texto(p)).includes('Ese subdominio ya lo usa otro estudio'));
  await demo.getByLabel('Subdominio').fill('demo').catch(() => {});
  await demo.getByLabel('Activo', { exact: true }).uncheck().catch(() => {});
  await demo.getByRole('button', { name: 'Guardar cambios' }).click().catch(() => {});
  await p.waitForTimeout(800);
  reg = await registro();
  ok('desactivar demo llama a admin_estudio_guardar con p_activo false', reg.some((l) => l.startsWith('ADMIN admin_estudio_guardar') && l.includes('"p_activo":false')));
  await p.getByRole('button', { name: 'Nuevo estudio' }).click().catch(() => {});
  await p.fill('#alta-subdominio', 'nuevo').catch(() => {}); await p.fill('#alta-nombre', 'Nuevo').catch(() => {});
  await p.fill('#alta-ciudad', 'Sevilla').catch(() => {});
  await p.fill('#alta-t0-nombre', 'Nora').catch(() => {}); await p.fill('#alta-t0-slug', 'nora').catch(() => {}); await p.fill('#alta-t0-email', 'nora@nuevo.test').catch(() => {});
  await p.getByRole('button', { name: 'Otro tatuador' }).click().catch(() => {});
  await p.fill('#alta-t1-nombre', 'Iker').catch(() => {}); await p.fill('#alta-t1-slug', 'iker').catch(() => {});
  await p.fill('#alta-responsable', 'jefa@nuevo.test').catch(() => {});
  await p.getByRole('button', { name: 'Crear estudio' }).click().catch(() => {});
  await p.getByText('Estudio creado y activado').waitFor({ timeout: 8000 }).catch(() => {});
  reg = await registro();
  const pasos = reg.slice(reg.findIndex((l) => l.startsWith('ADMIN admin_crear_estudio'))).filter((l) => /^(ADMIN|CUENTAS)/.test(l));
  ok('el alta va en orden: crear, 2 tatuadores, 2 cuentas y activar',
    pasos.map((l) => (l.startsWith('CUENTAS') ? 'CUENTAS' : l.split(' ')[1])).join(',') === 'admin_crear_estudio,admin_tatuador_alta,admin_tatuador_alta,CUENTAS,CUENTAS,admin_estudio_guardar'
    && pasos[5].includes('"p_activo":true'));
  ok('y se ven dos contraseñas provisionales', ((await texto(p)).match(/Contraseña provisional de/g) || []).length === 2);
  await foto(p, 'admin');
  // La cuenta de un tatuador que ya está de alta se crea desde «Editar».
  await demo.getByLabel('Correo', { exact: true }).fill('leo@test').catch(() => {});
  await demo.getByLabel('Rol').selectOption('tatuador').catch(() => {});
  const conCuenta = await demo.locator('select[name=tatuador] option').allTextContents().catch(() => []);
  ok('«Añadir cuenta → Tatuador» ofrece a Leo y no a Ana, que ya tiene cuenta', conCuenta.includes('Leo') && !conCuenta.includes('Ana'));
  await demo.locator('select[name=tatuador]').selectOption({ label: 'Leo' }).catch(() => {});
  await demo.getByRole('button', { name: 'Añadir cuenta' }).click().catch(() => {});
  await demo.getByText('Contraseña provisional de leo@test').waitFor({ timeout: 8000 }).catch(() => {});
  reg = await registro();
  ok('«Añadir cuenta» de Leo: CUENTAS con rol tatuador y su id', reg.some((l) => l.startsWith('CUENTAS') && l.includes('"rol":"tatuador"') && l.includes('"tatuador_id":"b"')));
  ok('y se ve su contraseña provisional', (await texto(p)).includes('Contraseña provisional de leo@test'));

  // 11c) Exportar y borrar un estudio: solo desactivado; tres CSV, los consentimientos para imprimir y el borrado con su subdominio.
  await p.goto(W + '/admin/exportar/?e=00000000-0000-4000-8000-000000000d01');
  await p.getByText('Desactiva el estudio antes de exportarlo').waitFor({ timeout: 8000 }).catch(() => {});
  ok('exportar demo: «Desactiva el estudio antes de exportarlo»', (await texto(p)).includes('Desactiva el estudio antes de exportarlo'));
  await p.goto(W + '/admin/');
  await p.getByRole('article', { name: 'Estudio Cerrado' }).getByRole('link', { name: 'Exportar y borrar' }).click().catch(() => {});
  await p.getByText('Consentimientos firmados').waitFor({ timeout: 8000 }).catch(() => {});
  const csv = async (nombre) => {
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.getByRole('button', { name: nombre }).click()]).catch(() => []);
    return d ? { nombre: d.suggestedFilename(), texto: fs.readFileSync(await d.path(), 'utf8') } : { nombre: '', texto: '' };
  };
  const citas = await csv('citas-cerrado.csv');
  ok('«citas-cerrado.csv» se descarga con ese nombre, empieza por el BOM y tiene 3 líneas',
    citas.nombre === 'citas-cerrado.csv' && citas.texto.startsWith('\ufeff') && citas.texto.split('\r\n').length === 3);
  ok('y los importes en euros con coma (300,00)', citas.texto.includes(';300,00;300,00'));
  const clientes = await csv('clientes-cerrado.csv');
  ok("«clientes-cerrado.csv» lleva la fórmula desactivada ('=)", clientes.texto.includes("'="));
  const pagos = await csv('pagos-cerrado.csv');
  ok('«pagos-cerrado.csv» tiene el pago de 12,50', pagos.texto.includes('12,50'));
  t = await texto(p);
  ok('«Consentimientos firmados (2)»', t.includes('Consentimientos firmados (2)'));
  const pdf = await p.pdf({ format: 'A4' }).catch(() => Buffer.alloc(0));
  ok('page.pdf() da más de 10 000 bytes y la página tiene «Lucía Pérez Gil»', pdf.length > 10000 && t.includes('Lucía Pérez Gil'));
  await foto(p, 'admin-exportar');
  const borrar = p.getByRole('button', { name: 'Borrar estudio' });
  await p.getByLabel('Escribe cerrado para confirmar').fill('CERRADO').catch(() => {});
  ok('con «CERRADO», «Borrar estudio» está desactivado', await borrar.isDisabled().catch(() => false));
  await p.getByLabel('Escribe cerrado para confirmar').fill('cerrado').catch(() => {});
  ok('con «cerrado», se activa', await borrar.isEnabled().catch(() => false));
  await borrar.click().catch(() => {});
  await p.getByText('Estudio borrado').waitFor({ timeout: 8000 }).catch(() => {});
  reg = await registro();
  ok('el registro tiene BORRAR con "confirmacion":"cerrado"', reg.some((l) => l.startsWith('BORRAR') && l.includes('"confirmacion":"cerrado"')));
  t = await texto(p);
  ok('se ve «Estudio borrado: 3 fotos y 2 cuentas» y no «queda limpieza manual»', t.includes('Estudio borrado: 3 fotos y 2 cuentas') && !t.includes('queda limpieza manual'));
  await fallar({ rpc: 'borrar_estudio' });
  await p.reload();
  await p.getByLabel('Escribe cerrado para confirmar').fill('cerrado', { timeout: 8000 }).catch(() => {});
  await borrar.click().catch(() => {});
  await p.getByText('queda limpieza manual').waitFor({ timeout: 8000 }).catch(() => {});
  t = await texto(p);
  ok('con una cuenta sin borrar: «El estudio ya está borrado; queda limpieza manual:» y «cuenta u9»', t.includes('El estudio ya está borrado; queda limpieza manual:') && t.includes('cuenta u9'));
  await fallar({});
  await p.getByRole('link', { name: 'Volver a la lista' }).click().catch(() => {});
  await p.getByText('Avisos por Telegram').waitFor({ timeout: 8000 }).catch(() => {});
  ok('«Volver a la lista» lleva a /admin/', new URL(p.url()).pathname === '/admin/');
  await foto(p, 'admin-borrado');

  // 12) Un tatuador dado de baja con la sesión abierta no se queda en «Cargando…».
  await p.getByRole('button', { name: 'Cerrar sesión' }).click().catch(() => {});
  await p.locator('#email').waitFor({ timeout: 8000 }).catch(() => {});
  await p.goto(W + '/panel/?estudio=demo');
  await p.fill('#email', 'baja@test'); await p.fill('#password', 'x'); await p.click('button[type=submit]');
  await p.getByText('Tu cuenta ya no está activa en este estudio').waitFor({ timeout: 8000 }).catch(() => {});
  ok('baja@test: «Tu cuenta ya no está activa en este estudio»', (await texto(p)).includes('Tu cuenta ya no está activa en este estudio'));
  await p.getByRole('button', { name: 'Cerrar sesión' }).click().catch(() => {});
  await p.locator('#email').waitFor({ timeout: 8000 }).catch(() => {});
  ok('y «Cerrar sesión» vuelve al login', await p.locator('#email').isVisible());

  // 13) Permiso de soporte: sin él, la administración de Calco no ve el panel; con él, lo ve sin poder escribir.
  const entrar = async (email) => {
    await p.fill('#email', email); await p.fill('#password', 'x'); await p.click('button[type=submit]');
  };
  const salir = async () => {
    await p.getByRole('button', { name: 'Cerrar sesión' }).click().catch(() => {});
    await p.locator('#email').waitFor({ timeout: 8000 }).catch(() => {});
  };
  const ajustes = async () => {
    await p.getByRole('tab', { name: 'Ajustes' }).click({ timeout: 8000 }).catch(() => {});
    await p.getByText('Acceso de soporte').waitFor({ timeout: 8000 }).catch(() => {});
  };
  const reservas = [];
  const apuntaReservas = (q) => { if (q.url().includes('/rest/v1/reservas')) reservas.push(q.url()); };
  p.on('request', apuntaReservas);
  await entrar('super@test');
  await p.getByText('no ha dado permiso de soporte').waitFor({ timeout: 8000 }).catch(() => {});
  ok('super@test en demo sin permiso: «Estudio Demo no ha dado permiso de soporte»', (await texto(p)).includes('Estudio Demo no ha dado permiso de soporte'));
  ok('y no se piden reservas', reservas.length === 0);
  p.off('request', apuntaReservas);
  await foto(p, 'soporte-sin-permiso');
  await salir();
  await entrar('resp@test');
  await ajustes();
  await p.getByRole('button', { name: 'Permitir acceso de soporte (48 h)' }).click().catch(() => {});
  await p.getByText('Calco puede ver tu panel hasta').waitFor({ timeout: 8000 }).catch(() => {});
  ok('«Permitir acceso de soporte» → «Calco puede ver tu panel hasta…»', (await texto(p)).includes('Calco puede ver tu panel hasta'));
  const cuentas = p.getByRole('list', { name: 'Cuentas del estudio' });
  await cuentas.getByText('recepcion@test').waitFor({ timeout: 8000 }).catch(() => {});
  const conQuitar = await cuentas.getByRole('listitem').filter({ has: p.getByRole('button', { name: 'Quitar' }) }).allTextContents();
  const filas = (await cuentas.getByRole('listitem').allTextContents()).join(' ');
  ok('las cuentas de demo: resp, ana y recepcion', ['resp@test', 'ana@test', 'recepcion@test'].every((c) => filas.includes(c)));
  ok('solo la fila de recepcion@test tiene «Quitar»', conQuitar.length === 1 && conQuitar[0].includes('recepcion@test'));
  await p.fill('#cuenta-recepcion', 'nueva@test').catch(() => {});
  await p.getByRole('button', { name: 'Añadir cuenta de recepción' }).click().catch(() => {});
  await p.getByText('Contraseña provisional de nueva@test').waitFor({ timeout: 8000 }).catch(() => {});
  reg = await registro();
  ok('«Añadir cuenta de recepción»: CUENTAS con rol recepcion', reg.some((l) => l.startsWith('CUENTAS') && l.includes('"rol":"recepcion"') && l.includes('nueva@test')));
  ok('y se ve su «Contraseña provisional»', (await texto(p)).includes('Contraseña provisional de nueva@test'));
  await foto(p, 'ajustes-soporte-cuentas');
  const nueva = cuentas.getByRole('listitem').filter({ hasText: 'nueva@test' });
  await nueva.getByRole('button', { name: 'Quitar' }).click().catch(() => {});
  await nueva.getByRole('button', { name: 'Sí, quitar' }).click().catch(() => {});
  await p.waitForTimeout(800);
  reg = await registro();
  ok('«Quitar» nueva@test, con confirmación: CUENTAS quitar', reg.some((l) => l.startsWith('CUENTAS') && l.includes('"accion":"quitar"')));
  ok('y ya no sale en la lista', (await cuentas.getByText('nueva@test').count()) === 0);
  await salir();
  await entrar('super@test');
  await p.getByText('Modo soporte de Calco').waitFor({ timeout: 8000 }).catch(() => {});
  await p.getByText('Agenda de Ana').waitFor({ timeout: 8000 }).catch(() => {});
  t = await texto(p);
  ok('super@test con permiso: «Modo soporte de Calco» y «Agenda de Ana»', t.includes('Modo soporte de Calco') && t.includes('Agenda de Ana'));
  ok('en soporte no se puede dar cita a una solicitud', await p.getByRole('button', { name: 'Dar cita' }).isDisabled().catch(() => false));
  const sinWhatsapp = async () => (await p.locator('a[href*="wa.me"], a[href^="tel:"], a[href*="instagram.com"]').count()) === 0;
  ok('ni «Preguntar por WhatsApp» ni enlaces para escribir o llamar a clientes', !t.includes('Preguntar por WhatsApp') && (await sinWhatsapp()));
  await foto(p, 'soporte');
  reg = await registro();
  ok('el registro tiene un solo «SOPORTE ENTRA»', reg.filter((l) => l.startsWith('SOPORTE ENTRA')).length === 1);
  // Ver sí funciona: la cita de hoy de Lucía, sus pagos y su ficha.
  const d = new Date();
  const hoyMock = new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString().slice(0, 10); // como f(0) del mock
  await p.locator(`button[data-fecha="${hoyMock}"]`).first().click().catch(() => {});
  const hoja = p.getByRole('dialog');
  await hoja.getByText('Lucía').first().waitFor({ timeout: 8000 }).catch(() => {});
  t = await hoja.innerText().catch(() => '');
  ok('en soporte, la cita de hoy se ve (Lucía) sin «+ Añadir cita», «Editar» ni «Recordar cita por WhatsApp»',
    t.includes('Lucía') && !t.includes('Añadir cita') && !t.includes('Editar') && !t.includes('Recordar cita'));
  await hoja.getByRole('button', { name: 'Ver pagos y recibo' }).click({ timeout: 8000 }).catch(() => {});
  await hoja.getByText('Ocultar').waitFor({ timeout: 8000 }).catch(() => {});
  ok('«Ver pagos y recibo» abre los pagos, sin quitar pagos ni mandar el recibo',
    (await hoja.getByText('Ocultar').count()) === 1 && (await hoja.getByRole('button', { name: /Quitar el pago/ }).count()) === 0
    && !(await hoja.innerText()).includes('recibo por WhatsApp') && (await sinWhatsapp()));
  await hoja.getByRole('button', { name: 'Ficha del cliente' }).click({ timeout: 8000 }).catch(() => {});
  await p.getByText('Historial de citas').waitFor({ timeout: 8000 }).catch(() => {});
  t = await texto(p);
  ok('«Ficha del cliente» abre la ficha de Lucía con su historial', /historial de citas/i.test(t) && (await p.locator('#ficha-notas').inputValue().catch(() => '')).includes('Piel sensible'));
  ok('la ficha no se puede guardar', await p.getByRole('button', { name: 'Guardar ficha' }).isDisabled().catch(() => false));
  ok('en Clientes no sale «Vender tarjeta» y no hay enlaces de WhatsApp', !t.includes('Vender tarjeta') && (await sinWhatsapp()));
  await foto(p, 'soporte-ficha');
  // La responsable retira el permiso desde otro móvil mientras Calco tiene el panel abierto.
  const ctx2 = await b.newContext({ ...devices['iPhone 13'] });
  const p2 = await ctx2.newPage();
  await p2.goto(W + '/panel/?estudio=demo');
  await p2.fill('#email', 'resp@test'); await p2.fill('#password', 'x'); await p2.click('button[type=submit]');
  await p2.getByRole('tab', { name: 'Ajustes' }).click({ timeout: 8000 }).catch(() => {});
  const entradas = p2.getByRole('region', { name: 'Entradas de soporte' });
  await entradas.getByText('super@test').waitFor({ timeout: 8000 }).catch(() => {});
  ok('en «Entradas de soporte» sale super@test', (await entradas.getByText('super@test').count()) === 1);
  await p2.getByRole('button', { name: 'Retirar permiso' }).click().catch(() => {});
  await p2.getByRole('button', { name: 'Permitir acceso de soporte (48 h)' }).waitFor({ timeout: 8000 }).catch(() => {});
  await ctx2.close();
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.getByText('El permiso de soporte ha caducado o se ha retirado').waitFor({ timeout: 8000 }).catch(() => {});
  t = await texto(p);
  ok('con el panel abierto, al volver a la pestaña: «El permiso de soporte ha caducado o se ha retirado»',
    t.includes('El permiso de soporte ha caducado o se ha retirado') && !/historial de citas/i.test(t));
  reg = await registro();
  ok('y sin otra entrada en el registro', reg.filter((l) => l.startsWith('SOPORTE ENTRA')).length === 1);
  await p.reload();
  await p.getByText('no ha dado permiso de soporte').waitFor({ timeout: 8000 }).catch(() => {});
  ok('tras «Retirar permiso», super@test vuelve a ver «no ha dado permiso»', (await texto(p)).includes('no ha dado permiso de soporte'));

  // El 503 provocado en el paso 10 no cuenta.
  // Tampoco el 409 del subdominio repetido del paso 11b ni el 55000 de exportar demo del 11c.
  const provocado = (e) => (e.includes('503') && /\/rpc\/mi_estudio|\/panel\/\?estudio=demo/.test(e))
    || (e.includes('409') && e.includes('/rpc/admin_estudio_guardar'))
    || (e.includes('400') && e.includes('/rpc/exportar_estudio'));
  const otros = errs.filter((e) => !provocado(e));
  ok('0 errores en la consola', otros.length === 0);
  if (otros.length) console.log(otros);
  await b.close();
  console.log(fallos ? `${fallos} FALLOS` : 'TODO OK');
  process.exit(fallos ? 1 : 0);
})();
