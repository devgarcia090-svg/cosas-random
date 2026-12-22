# Capa de Navidad — cómo montarla en otra web

Guía de traspaso. Describe la decoración navideña de **mayarottweiler.com**
para reproducirla en otro sitio: guirnalda de luces bajo el nav, adornos en
las esquinas, nieve cayendo y cursor temático.

Todo vive en **un solo bloque de JS autocontenido** que se inyecta su propio
CSS y se apaga solo en una fecha. No hay dependencias, ni build, ni librerías.

---

## 1. Qué hace

| Pieza | Qué es |
|---|---|
| Guirnalda | Cable SVG ondulado colgado justo debajo del nav, con bombillas que parpadean a ritmos distintos |
| Esquinas | Cuatro adornos fijos en las esquinas de la ventana, por detrás del nav |
| Nieve | 18–34 copos dibujados en SVG que caen con deriva lateral y giro |
| Cursor | Huella de perro todo el año; gorro de Papá Noel mientras la capa esté viva |

Se apaga sola al pasar `FIN` (en nuestro caso 7 de enero). Para matarla antes,
`APAGADA = true`. Con `prefers-reduced-motion: reduce` no hay nieve ni
parpadeo: queda la decoración quieta.

---

## 2. Qué necesita la web destino

Antes de pegar nada, comprobad estas tres cosas:

1. **Altura del nav.** La guirnalda cuelga de `top: var(--alto-nav, 76px)`.
   Si la web no define esa variable, poned el valor real en el fallback o la
   guirnalda flotará sobre el contenido o quedará escondida detrás del nav.
2. **z-index del nav.** Los adornos de esquina van a `z-index: 900` y la
   guirnalda a `899` **a propósito**, para quedar por debajo del nav. Si el nav
   del sitio destino está por debajo de 900, subidlo o bajad estos valores:
   si los adornos quedan por encima, tapan el logo y el botón del menú.
3. **Un sitio donde poner los SVG de las esquinas** (ver punto 5).

---

## 3. El código

Pegar tal cual al final del JS global del sitio. No toca el nav ni ningún
elemento existente: todo lo que crea son hijos directos de `<body>`.

```js
/* ══ CAPA DE NAVIDAD ══════════════════════════════════
   Guirnalda bajo el nav, adornos en las esquinas y nieve.
   Se apaga sola al pasar FIN. Para matarla antes: APAGADA = true.
   El nav NO se toca: la guirnalda es un elemento aparte y los
   adornos van por encima solo en las esquinas.                */
(function () {
  var APAGADA = false;
  var FIN = new Date('2027-01-07T23:59:59');
  if (APAGADA || new Date() > FIN) return;

  // El cursor navideño vive en el CSS colgado de esta clase.
  document.documentElement.classList.add('es-navidad');

  var quieto = window.matchMedia &&
               matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CSS = [
    /* ── Guirnalda ───────────────────────────────────── */
    '.nv-g{position:fixed;left:0;right:0;top:var(--alto-nav,76px);height:52px;',
      'z-index:899;pointer-events:none}',
    '.nv-g .cable{position:absolute;inset:0 0 auto 0;width:100%;height:30px;overflow:visible}',
    /* Bombilla: óvalo con el culo más ancho, brillo arriba a la
       izquierda y casquillo dorado. El giro cuelga del casquillo,
       no del centro, para que parezca colgada del cable. */
    '.nv-luz{position:absolute;top:var(--y);left:var(--x);width:13px;height:19px;',
      'margin-left:-6.5px;border-radius:50% 50% 50% 50% / 58% 58% 42% 42%;',
      'background:radial-gradient(circle at 34% 28%,rgba(255,255,255,.8),transparent 46%),var(--c);',
      'box-shadow:0 0 12px 3px var(--c);transform:rotate(var(--g));transform-origin:50% -5px}',
    '.nv-luz::before{content:"";position:absolute;left:3px;top:-5px;width:7px;height:6px;',
      'border-radius:2px;background:linear-gradient(#E9C46A,#A0761C)}',
    quieto ? '' :
      '.nv-luz{animation:nvLuz var(--dur) ease-in-out var(--r) infinite alternate}',
    /* El parpadeo va en opacidad Y en box-shadow: solo con opacidad
       parece un interruptor, con el halo parece una bombilla. */
    '@keyframes nvLuz{from{opacity:1;box-shadow:0 0 15px 4px var(--c)}',
      'to{opacity:.42;box-shadow:0 0 3px 0 var(--c)}}',

    /* ── Esquinas ────────────────────────────────────── */
    /* Los SVG están dibujados para la esquina INFERIOR IZQUIERDA.
       Para las demás hay que voltearlos, o el borde recto del dibujo
       queda a la vista en mitad de la página. */
    '.nv-esq{position:fixed;z-index:900;pointer-events:none;user-select:none;',
      'width:clamp(56px,8vw,150px);height:auto}',
    '.nv-ii{bottom:0;left:0}',                          /* tal cual */
    '.nv-si{top:0;left:0;transform:scaleY(-1)}',        /* volteo vertical */
    '.nv-sd{top:0;right:0;transform:scale(-1)}',        /* los dos ejes */
    '.nv-id{bottom:0;right:0;transform:scaleX(-1)}',    /* volteo horizontal */
    /* En móvil los adornos de arriba tapaban el logo y el botón del
       menú. Abajo no hay nada que tapar, así que ahí se quedan. */
    '@media (max-width:700px){.nv-si,.nv-sd{display:none}}',

    /* ── Nieve ───────────────────────────────────────── */
    '.nv-capa{position:fixed;inset:0;pointer-events:none;z-index:898;overflow:hidden}',
    '.nv-c{position:absolute;top:-30px;will-change:transform,opacity;opacity:0}',
    quieto ? '.nv-c{display:none}' : '.nv-c{animation:nvCae linear infinite}',
    '@keyframes nvCae{0%{transform:translate(0,0) rotate(0deg);opacity:0}',
      '8%{opacity:var(--op)}92%{opacity:var(--op)}',
      '100%{transform:translate(var(--deriva),104vh) rotate(260deg);opacity:0}}'
  ].join('');

  // Copo dibujado: tres brazos girados 60° con sus ramitas.
  function copo(px) {
    var r = '';
    for (var a = 0; a < 180; a += 60) {
      r += '<g transform="rotate(' + a + ' 12 12)">' +
             '<line x1="12" y1="2" x2="12" y2="22"/>' +
             '<line x1="12" y1="6"  x2="8.5"  y2="9"/>' +
             '<line x1="12" y1="6"  x2="15.5" y2="9"/>' +
             '<line x1="12" y1="18" x2="8.5"  y2="15"/>' +
             '<line x1="12" y1="18" x2="15.5" y2="15"/></g>';
    }
    return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" ' +
           'stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">' +
           r + '</svg>';
  }

  // Los dos clásicos de Navidad más los de la marca. CAMBIAR por los
  // de la web destino dejando el rojo y el verde.
  var COLORES = ['#D33A2C', '#E8B04B', '#F2EDE6', '#C8722A', '#2E8B57'];

  function pintaGuirnalda(g) {
    var w = g.clientWidth || window.innerWidth;
    var paso = window.innerWidth < 900 ? 54 : 72;
    var curvas = Math.max(4, Math.round(w / paso));
    var ancho = w / curvas;
    var d = 'M0 3';
    g.innerHTML = '';
    for (var i = 0; i < curvas; i++) {
      var x0 = i * ancho;
      // Cada tramo baja y vuelve a subir: el cable no es una recta.
      d += 'Q' + (x0 + ancho / 2).toFixed(1) + ' 27 ' + (x0 + ancho).toFixed(1) + ' 3';
      var b = document.createElement('span');
      b.className = 'nv-luz';
      // Cada bombilla con su retardo, su duración y su inclinación:
      // si parpadean todas igual, parece un cartel de neón averiado.
      b.style.cssText =
        '--x:' + (x0 + ancho / 2).toFixed(1) + 'px;--y:19px;' +
        '--c:' + COLORES[i % COLORES.length] + ';' +
        '--r:' + (-(Math.random() * 2.2)).toFixed(2) + 's;' +
        '--dur:' + (1.1 + Math.random() * 1.1).toFixed(2) + 's;' +
        '--g:' + (Math.random() * 18 - 9).toFixed(0) + 'deg';
      g.appendChild(b);
    }
    g.insertAdjacentHTML('afterbegin',
      '<svg class="cable" viewBox="0 0 ' + w + ' 30" preserveAspectRatio="none">' +
      '<path d="' + d + '" fill="none" stroke="#1E5C3A" stroke-width="2.5" stroke-linecap="round"/></svg>');
  }

  function arranca() {
    var e = document.createElement('style'); e.textContent = CSS;
    document.head.appendChild(e);

    // ── Guirnalda ──
    var g = document.createElement('div');
    g.className = 'nv-g';
    g.setAttribute('aria-hidden', 'true');
    document.body.appendChild(g);
    pintaGuirnalda(g);
    // Al cambiar el ancho hay que recalcular las curvas del cable,
    // o se estiran y dejan de coincidir con las bombillas.
    var t;
    window.addEventListener('resize', function () {
      clearTimeout(t); t = setTimeout(function () { pintaGuirnalda(g); }, 200);
    });

    // ── Esquinas ── (clase de posición, nombre del archivo)
    [['nv-si', 'corner-13'], ['nv-sd', 'corner-10'], ['nv-id', 'decoration-25']]
      .forEach(function (par) {
        var img = document.createElement('img');
        img.className = 'nv-esq ' + par[0];
        img.src = 'img/navidad/' + par[1] + '.svg';   // ← AJUSTAR RUTA
        img.alt = '';
        img.setAttribute('aria-hidden', 'true');
        document.body.appendChild(img);
      });

    // ── Nieve ──
    if (quieto) return;
    var capa = document.createElement('div');
    capa.className = 'nv-capa';
    capa.setAttribute('aria-hidden', 'true');
    var cuantos = window.innerWidth < 700 ? 18 : 34;
    for (var i = 0; i < cuantos; i++) {
      var c = document.createElement('div');
      c.className = 'nv-c';
      c.innerHTML = copo((9 + Math.random() * 11).toFixed(0));  // 9–20 px
      c.style.left = (Math.random() * 100).toFixed(1) + '%';
      c.style.setProperty('--deriva', (Math.random() * 140 - 70).toFixed(0) + 'px');
      c.style.setProperty('--op', (0.45 + Math.random() * 0.45).toFixed(2));
      c.style.animationDuration = (10 + Math.random() * 12).toFixed(1) + 's';
      // Retardo negativo: al cargar la página ya hay copos a media caída
      // en vez de empezar todos juntos desde arriba.
      c.style.animationDelay = (-Math.random() * 22).toFixed(1) + 's';
      capa.appendChild(c);
    }
    document.body.appendChild(capa);
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', arranca);
  else arranca();
})();
```

---

## 4. Cursor temático

Va en el CSS global, no en el JS. La clase `.es-navidad` la pone el bloque de
arriba, así que el cursor navideño desaparece solo cuando caduca la capa.

```css
/* Solo en ratón: en táctil no hay cursor que cambiar. El punto activo
   va en el centro del dibujo (14 14), que es donde la gente apunta
   cuando el cursor no tiene pico. Relleno claro con contorno negro
   para que se vea sobre fondo oscuro y sobre tarjetas claras. */
@media (hover: hover) and (pointer: fine) {
  body {
    cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cg fill='%23F2EDE6' stroke='%230D0B09' stroke-width='1.6'%3E%3Cellipse cx='14' cy='19.4' rx='6.4' ry='5'/%3E%3Cellipse cx='7.6' cy='11.6' rx='2.6' ry='3.3' transform='rotate(-20 7.6 11.6)'/%3E%3Cellipse cx='12.2' cy='8.4' rx='2.6' ry='3.5'/%3E%3Cellipse cx='17.2' cy='8.6' rx='2.6' ry='3.5' transform='rotate(10 17.2 8.6)'/%3E%3Cellipse cx='21.4' cy='12' rx='2.6' ry='3.3' transform='rotate(22 21.4 12)'/%3E%3C/g%3E%3C/svg%3E") 14 14, auto;
  }
  /* En lo pulsable, el mismo dibujo en color de acento: si todo lleva
     el mismo cursor se pierde la señal de «aquí se hace clic». */
  a, button, summary, label, [role="button"],
  input[type="submit"], input[type="button"] {
    cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cg fill='%23E0571A' stroke='%230D0B09' stroke-width='1.6'%3E%3Cellipse cx='14' cy='19.4' rx='6.4' ry='5'/%3E%3Cellipse cx='7.6' cy='11.6' rx='2.6' ry='3.3' transform='rotate(-20 7.6 11.6)'/%3E%3Cellipse cx='12.2' cy='8.4' rx='2.6' ry='3.5'/%3E%3Cellipse cx='17.2' cy='8.6' rx='2.6' ry='3.5' transform='rotate(10 17.2 8.6)'/%3E%3Cellipse cx='21.4' cy='12' rx='2.6' ry='3.3' transform='rotate(22 21.4 12)'/%3E%3C/g%3E%3C/svg%3E") 14 14, pointer;
  }
  /* Los campos de texto conservan su barra: ahí dice dónde vas a
     escribir y quitarla es un estorbo. */
  input:not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]),
  textarea { cursor: text; }
  select { cursor: pointer; }

  /* Navidad: gorro. La borla hace de punta visible arriba a la derecha. */
  .es-navidad body {
    cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cg stroke='%230D0B09' stroke-width='1.5' stroke-linejoin='round'%3E%3Cpath d='M5 17.6C5 9 10 4 16 4c4.4 0 7.2 3 7.2 6.6 0 2-1.2 3.8-2.8 4.8L5 17.6Z' fill='%23D33A2C'/%3E%3Crect x='3' y='16.2' width='18' height='6.4' rx='3.2' fill='%23F2EDE6'/%3E%3Ccircle cx='23.2' cy='10.7' r='3.1' fill='%23F2EDE6'/%3E%3C/g%3E%3C/svg%3E") 14 14, auto;
  }
  .es-navidad a, .es-navidad button, .es-navidad summary, .es-navidad label,
  .es-navidad [role="button"] {
    cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cg stroke='%230D0B09' stroke-width='1.5' stroke-linejoin='round'%3E%3Cpath d='M5 17.6C5 9 10 4 16 4c4.4 0 7.2 3 7.2 6.6 0 2-1.2 3.8-2.8 4.8L5 17.6Z' fill='%23E0571A'/%3E%3Crect x='3' y='16.2' width='18' height='6.4' rx='3.2' fill='%23F2EDE6'/%3E%3Ccircle cx='23.2' cy='10.7' r='3.1' fill='%23F2A65A'/%3E%3C/g%3E%3C/svg%3E") 14 14, pointer;
  }
}
```

Si la web destino no es de perros, cambiad la huella por lo que toque y dejad
el gorro. El tamaño máximo real de un cursor es 128 px, pero por encima de
32 px el sistema lo ignora en algunos navegadores: 28 px es lo seguro.

---

## 5. Los SVG de las esquinas — leer antes de copiar

Los tres adornos de esquina de mayarottweiler.com (`corner-13`, `corner-10`,
`decoration-25`) **son de zooasis.org**, cedidos por la agencia que lleva esa
web con permiso expreso del 23-11-2026 **para esa web**.

**Ese permiso no cubre un tercer sitio.** Para la web nueva, o se pide permiso
otra vez, o se usan otros. Opciones limpias:

- Iconos SVG de licencia libre (acebo, ramas de abeto, bastones de caramelo),
  comprobando la licencia de cada uno.
- Dibujarlos a medida: son formas planas, salen en un rato.

Detalle a tener en cuenta sea cual sea el origen: **los adornos tienen que
estar dibujados para una esquina concreta** y el resto se consiguen volteando
con `scaleX` / `scaleY` / `scale(-1)`. Si se mete un dibujo pensado para otra
orientación, el borde recto queda a la vista en mitad de la página.

> Aviso: en la web de referencia, `decoration-27.svg` devuelve HTML en vez de
> un SVG. Esa ruta está rota en origen; no perdáis el tiempo con ella.

---

## 6. Los seis fallos que ya cometí

Para no repetirlos:

1. **Copos de 2–6 px al 50 % de opacidad: invisibles** sobre fondo oscuro.
   Ahora van de 9 a 20 px y son copos dibujados, no puntos.
2. **Bombillas circulares sobre un cable recto: parecen un collar barato.**
   La forma importa: óvalo con el culo ancho (`border-radius: 50% 50% 50% 50% /
   58% 58% 42% 42%`), casquillo dorado y cable con curvas `Q`.
3. **Parpadeo solo en opacidad: parece un interruptor.** Hay que animar también
   el `box-shadow`, y con `alternate` para que no dé el salto al reiniciar.
4. **Adornos de esquina con `z-index` por encima del nav:** tapan el logo y el
   botón del menú. Van por debajo y asoman por detrás.
5. **Adornos de arriba en móvil:** sobran. Se ocultan por debajo de 700 px.
6. **No verificar cómo se ve antes de publicar.** Dos de los fallos anteriores
   llegaron a producción por mirar solo si el recurso cargaba. Hay que abrirlo
   y mirarlo.

---

## 7. Cómo comprobar que está bien

- Abrir la web y **mirarla**, no solo comprobar que los archivos cargan.
- Que la guirnalda quede justo bajo el nav y las bombillas coincidan con los
  puntos bajos del cable. Redimensionar la ventana y volver a mirar.
- Que los adornos de esquina no tengan ningún borde recto a la vista.
- Que en móvil no tapen el logo ni el botón del menú.
- Que no haya desbordamiento horizontal: `document.documentElement.scrollWidth
  - document.documentElement.clientWidth` tiene que dar **0**.
- Con `prefers-reduced-motion: reduce` activado, que no caiga nieve ni
  parpadeen las luces.
- Cero errores de consola.
- **Safari de iPhone aparte:** los cursores SVG y los elementos `fixed` dan
  guerra ahí. Probarlo en un iPhone de verdad, no solo en el emulador.
- Si el sitio cachea con `?v=`, subir la versión de los archivos tocados en
  **todas** las páginas, o el cambio no llega a los navegadores.
