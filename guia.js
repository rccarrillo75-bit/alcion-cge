// CGE · Recorridos guiados (2.0.8, pedido de Raúl, 2026-12-05). 2.0.40 (arreglo 11): UNA SOLA GUÍA para la computadora
// y el teléfono. Este archivo es la fuente: el teléfono lo carga tal cual y la computadora lo lleva dentro de cge.html,
// copiado por codigo/herramientas/sincronizar_recorridos.py (la prueba test_etapa_2040_guia falla si quedan distintos).
// «Bienvenida»: recorrido completo la primera vez que alguien abre la app.
// «Novedades»: al llegar una versión con cosas nuevas, 2 a 6 pasos de «toca aquí, mira allá».
// Cada paso usa los nombres comunes de los lugares (hoy, ordenes, calendario, metricas, bandeja, material, ajustes).
// Si el lugar o el texto cambian entre los dos lados, van como { pc: …, tel: … }; «solo: 'pc'» o «solo: 'tel'» deja el
// paso en un solo lado. La computadora declara CGE_LADO = 'pc' antes de este archivo; el teléfono no declara nada.
// REGLA DEL CONSTRUCTOR: cada versión con algo visible nuevo sube GUIA_VERSION y agrega aquí sus pasos
// (GUIA.novedades['x.y.z']). Las novedades anteriores a la 2.0.40 se quitaron: hablaban de pantallas que la 2.0.40
// cambió; quien llegue desde cualquier versión vieja ve las de la 2.0.40, que muestran la app como es hoy.
const GUIA_VERSION = '2.0.51';
const GUIA = {
  bienvenida: [
    { titulo: 'Te doy la bienvenida', texto: 'Alción, tu directora de crecimiento, investiga, crea y programa el contenido de tus negocios. La computadora y el teléfono tienen los mismos lugares: te muestro dónde está cada cosa en un minuto.' },
    { v: 'hoy', sel: { pc: '#brand-select', tel: '#negocio' }, titulo: 'Elige el negocio', texto: 'Cada negocio tiene su espacio, su contenido y sus métricas. Todo lo que pidas va al negocio elegido aquí.' },
    { v: 'hoy', sel: { pc: '#tab-hoy', tel: 'nav [data-v="inicio"]' }, titulo: 'Hoy', texto: 'Lo que te espera: piezas para aprobar (cada una por separado), propuestas y cómo va la semana.' },
    { v: 'hoy', sel: { pc: '#q-hoy', tel: '#o-texto' }, titulo: 'Pídele algo a Alción', texto: 'Escribe lo que necesitas: «haz el carrusel del martes», «¿cómo vamos esta semana?».' },
    { solo: 'tel', v: 'hoy', sel: '#o-mic', titulo: 'O díctalo', texto: 'Toca el micrófono y habla: el texto aparece en vivo. Otro toque termina.' },
    { solo: 'tel', v: 'hoy', sel: '#laptop', titulo: 'Estado de la laptop', texto: 'Aquí ves si la laptop está lista o trabajando. Debajo, la batería y el uso de tu plan de Claude, con la hora del dato.' },
    { v: 'hoy', sel: { pc: '#tab-ordenes', tel: 'nav [data-v="ordenes"]' }, titulo: 'Órdenes', texto: { pc: 'Cada tema es un chat con Alción: ves en qué va y, si espera, por qué; con «Hacer ahora» lo adelantas. Arriba, «Conversación libre» para hablar sin tema.', tel: 'Cada tema es un chat con Alción: ves en qué va y, si espera, por qué (prioridad, sesión de Claude, batería); con «Hacer ahora» lo adelantas.' } },
    { v: 'hoy', sel: { pc: '#tab-calendario', tel: 'nav [data-v="calendario"]' }, titulo: 'Calendario', texto: 'Lo que está en producción, lo aprobado que falta programar, los próximos 14 días y lo publicado.' },
    { v: 'hoy', sel: { pc: '#tab-metricas', tel: 'nav [data-v="metricas"]' }, titulo: 'Métricas', texto: 'Arriba, «Cómo vamos»: cómo va el negocio, por qué y qué hace Alción esta semana. Debajo, lo mejor de cada formato y el detalle plegado.' },
    { v: 'hoy', sel: { pc: '#tab-bandeja', tel: 'nav [data-v="bandeja"]' }, titulo: 'Bandeja', texto: 'Lo que Alción te pide aprobar (publicar, gastar, enviar), los comentarios por responder y las correcciones de la app.' },
    { v: 'hoy', sel: { pc: '#tab-material', tel: 'nav [data-v="capturar"]' }, titulo: 'Agregar', texto: { pc: 'Material para las piezas, libros o documentos de consulta (con para qué se usan) y competidores: agregas, ves lo que ya está y quitas lo que no te sirve. Lo mismo en el teléfono.', tel: 'Material, libros o documentos (con para qué se usan) y competidores: agregas, ves lo que ya está y quitas lo que no te sirve. También desde cualquier app: Compartir → «Alción».' } },
    { v: 'hoy', sel: { pc: '#tab-ajustes', tel: '#b-ajustes' }, titulo: 'Ajustes ⚙', texto: 'Clientes, conexiones, usuarios, uso, el tema claro u oscuro, la guía y estos recorridos para verlos otra vez.' },
    { titulo: 'Tú decides', texto: 'Nada se publica, gasta ni envía sin tu sí: Alción te muestra una tarjeta y apruebas con un toque. Las claves de las herramientas se guardan cifradas en la computadora, nunca en el teléfono.' },
  ],
  novedades: {
    '2.0.51': [
      { v: 'material', sel: { pc: '#tab-material', tel: 'nav [data-v="capturar"]' }, titulo: 'Plantillas de video', texto: 'En Agregar hay una pestaña nueva, «🎬 Plantillas»: una galería de estilos de video (deporte, pódcast, cine, tecnología, negocios, hechos con IA…), cada uno con su muestra y con lo que Alción ve y sabe hacer.' },
      { titulo: 'Un estilo más, no otra marca', texto: '«Agregar a este cliente» suma ese estilo como opción adicional: Alción puede usarlo y proponerlo, pero la identidad, las reglas y el manual del cliente siguen mandando. Lo quitas con un toque.' },
      { v: 'bandeja', sel: { pc: '#tab-bandeja', tel: 'nav [data-v="bandeja"]' }, titulo: 'Estilos nuevos cada mes', texto: 'El día 1 de cada mes Alción busca formatos nuevos y los suma a la galería. Te llegan a la Bandeja como noticias para revisar, y en Hoy queda una sola sugerencia.' },
    ],
    '2.0.40': [
      { v: 'hoy', sel: { pc: '#tab-hoy', tel: 'nav [data-v="inicio"]' }, titulo: 'Los mismos 7 lugares', texto: 'La computadora y el teléfono tienen ahora los mismos lugares, con los mismos nombres: Hoy, Órdenes, Calendario, Métricas, Bandeja, Material y Ajustes.' },
      { v: 'hoy', sel: { pc: '#tab-calendario', tel: 'nav [data-v="calendario"]' }, titulo: 'Calendario', texto: { pc: 'Lo que está en producción, lo aprobado que falta programar, los próximos 14 días y lo publicado. Antes se llamaba «Contenido».', tel: 'Lo que está en producción, lo aprobado que falta programar, los próximos 14 días y lo publicado. «Programar» pasó de Métricas a aquí.' } },
      { solo: 'pc', v: 'bandeja', sel: '#bj-comentarios', titulo: 'Comentarios por responder', texto: 'La Bandeja de la computadora también trae los comentarios de tus redes con la respuesta que propone Alción. Aprobar es tu sí para enviarla.' },
      { solo: 'pc', v: 'material', sel: '#mt-zona', titulo: 'Material desde la computadora', texto: 'Arrastra aquí fotos y videos, o elígelos: llegan al cliente igual que desde el teléfono. Hasta 48 MB; lo más pesado, por Drive.' },
      { solo: 'pc', v: 'ajustes/usuarios', sel: '#us', titulo: 'Usuarios y permisos', texto: 'Invitas a tu equipo y eliges qué puede hacer cada persona, ahora también desde la computadora.' },
      { solo: 'pc', v: 'ajustes/avanzado', sel: '#eq-rev', titulo: 'Revisar este equipo', texto: 'Revisa qué le falta a esta computadora, lo instala con un solo sí y prueba de verdad que todo funcione. Tú solo inicias sesión en tus cuentas. La primera vez se abre sola.' },
      { solo: 'pc', v: 'ajustes/conexiones', sel: '#tel-qr', titulo: 'El teléfono con un QR', texto: 'Escanea este QR con el teléfono: abre la página con la última versión de Alción (Android y iPhone) y de Cognisium para la computadora. También copias el mensaje o lo mandas por WhatsApp.' },
      { v: { pc: 'ajustes/usuarios', tel: 'usuarios' }, sel: { pc: '#us-eq', tel: '#u-equipos' }, titulo: 'Tus computadoras', texto: 'En Usuarios ves cada computadora de la cuenta y qué le falta, por ejemplo: «Computadora de Luis: 6 de 8 listos; falta Meta».' },
      { v: { pc: 'ajustes/avanzado', tel: 'ajustes' }, sel: { pc: '#th', tel: '#a-tema' }, titulo: 'Claro u oscuro', texto: { pc: 'El tema: el del sistema, claro u oscuro. Es el mismo diseño del teléfono, y el claro ahora tiene buen contraste.', tel: 'Ahora también en el teléfono eliges el tema: el del sistema, claro u oscuro. El claro tiene buen contraste.' } },
      { titulo: 'Ruta de crecimiento', texto: { pc: 'Cada formato (reel, carrusel, historia, imagen y texto) tiene su escalón: 1 Entender, 2 Crear con revisión, 3 Crear con confianza y 4 Piloto con muestra. Cada validación cuenta una sola vez y en su formato. Los informes no cuentan. Con 5 piezas seguidas aprobadas sin cambios, Alción te pide tu sí para subir ese formato y desde ahí te pide revisar menos. La ves en Hoy y en Ajustes › Clientes.', tel: 'Cada formato (reel, carrusel, historia, imagen y texto) tiene su escalón: 1 Entender, 2 Crear con revisión, 3 Crear con confianza y 4 Piloto con muestra. Cada validación cuenta una sola vez y en su formato. Los informes no cuentan. Con 5 piezas seguidas aprobadas sin cambios, Alción te pide tu sí para subir ese formato y desde ahí te pide revisar menos. La ves en Hoy, dentro de cada cliente.' } },
      { titulo: 'Todo en su lugar', texto: { pc: 'La vista clásica y la avanzada ya no existen: lo que tenían está en estos 7 lugares. Y si algo falla, el aviso lo dice en español y te dice qué hacer.', tel: 'Plataforma, para los fundadores, ahora está dentro de Ajustes. Y si algo falla, el aviso lo dice en español y te dice qué hacer.' } },
    ],
  },
};

const Guia = (() => {
  const LADO = (typeof CGE_LADO === 'string' && CGE_LADO) || 'tel';
  const VISTA_TEL = { hoy: 'inicio', material: 'capturar' };      // los nombres internos del teléfono
  const deLado = x => (x && typeof x === 'object') ? x[LADO] : x;
  function paso(p) {
    let v = deLado(p.v);
    if (LADO === 'tel' && v) v = VISTA_TEL[v] || v;
    return { v: v || null, sel: deLado(p.sel) || null, titulo: deLado(p.titulo), texto: deLado(p.texto) };
  }
  const pasosDe = lista => (lista || []).filter(p => !p.solo || p.solo === LADO).map(paso);
  const st = document.createElement('style');
  st.textContent = `.guia-velo{position:fixed;inset:0;z-index:9998;background:rgba(4,8,14,.66)}
.guia-luz{position:fixed;z-index:9999;border-radius:12px;box-shadow:0 0 0 9999px rgba(4,8,14,.66),0 0 0 3px var(--accent,#7fd1c7),0 0 26px var(--accent,#7fd1c7);pointer-events:none;transition:all .25s}
.guia-card{position:fixed;z-index:10000;width:min(360px,92vw);max-height:calc(100vh - 20px);overflow:auto;background:var(--panel,#14202a);color:var(--text,#e9f1f4);border:1px solid var(--accent,#7fd1c7);border-radius:14px;padding:16px 18px;box-shadow:0 10px 40px rgba(0,0,0,.5);font:${LADO === 'pc' ? 15 : 16}px/1.45 var(--letra,system-ui,sans-serif)}
.guia-card .gp{font-size:12px;color:var(--accent,#7fd1c7);letter-spacing:.05em;text-transform:uppercase}
.guia-card h3{margin:4px 0 6px;font-size:19px}.guia-card p{margin:0 0 14px;max-height:calc(100vh - 190px);overflow-y:auto}
.guia-card .gb{display:flex;gap:8px;justify-content:flex-end}
.guia-card button{border-radius:12px;padding:11px 16px;font:inherit;border:1px solid var(--accent,#7fd1c7);background:transparent;color:var(--text,#e9f1f4);cursor:pointer}
.guia-card button.g1{background:var(--accent,#7fd1c7);color:var(--accent-texto,#08221f);font-weight:600}.guia-card button.g0{border-color:transparent;opacity:.75}`;
  document.head.appendChild(st);
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  async function buscar(sel) {
    for (let i = 0; i < 30; i++) {
      const e = sel && document.querySelector(sel);
      if (e && e.getBoundingClientRect().width) return e;
      await dormir(100);
    }
    return null;
  }
  const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  // 2.0.40 (punto 11, buzón ed5d8253: «el paso 8 se quedó abajo y no sé qué dice ni qué botón darle»): la tarjeta queda
  // siempre entera dentro de la pantalla, aunque el texto sea largo o la pantalla baja: nunca arriba de 10 px ni abajo
  // del borde. r = el rectángulo del lugar señalado (o null), ch × cw = la tarjeta, W × H = la pantalla visible.
  function lugarTarjeta(r, ch, cw, W, H) {
    let top;
    if (!r) top = (H - ch) / 2;
    else if (r.bottom + 16 + ch <= H - 10) top = r.bottom + 16;
    else top = r.top - 16 - ch;
    const left = r ? r.left + r.width / 2 - cw / 2 : (W - cw) / 2;
    return { top: Math.round(Math.max(10, Math.min(top, H - ch - 10))),
             left: Math.round(Math.max(10, Math.min(left, W - cw - 10))) };
  }
  function novedadesDesde(vista, actual) {
    return Object.keys(GUIA.novedades).filter(v => cmp(v, vista) > 0 && cmp(v, actual) <= 0).sort(cmp).flatMap(v => GUIA.novedades[v]);
  }
  async function correr(lista, ir, nombre) {
    const pasos = pasosDe(lista);
    if (!pasos.length) return;
    const velo = document.createElement('div'), luz = document.createElement('div'), card = document.createElement('div');
    velo.className = 'guia-velo'; luz.className = 'guia-luz'; card.className = 'guia-card';
    document.body.append(velo, luz, card);
    // La luz y la tarjeta se vuelven a colocar si el lugar se mueve después (llegan datos, gira el teléfono, se abre el
    // teclado, se desplaza la pantalla) o si la vista lo vuelve a dibujar.
    let e = null, sel = null;
    const vv = typeof visualViewport === 'object' && visualViewport ? visualViewport : null;
    const colocar = () => {
      if (e && e.isConnected === false && sel) e = document.querySelector(sel);
      let r = e ? e.getBoundingClientRect() : null;
      if (r && !r.width && !r.height) r = null;
      if (r) {
        velo.style.display = 'none';
        luz.style.cssText = `display:block;left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px`;
      } else { luz.style.display = 'none'; velo.style.display = 'block'; }
      const H = Math.min(innerHeight, (vv && vv.height) || innerHeight), W = Math.min(innerWidth, (vv && vv.width) || innerWidth);
      const pos = lugarTarjeta(r, card.offsetHeight || 190, card.offsetWidth || 340, W, H);
      card.style.top = pos.top + 'px'; card.style.left = pos.left + 'px';
    };
    addEventListener('resize', colocar); addEventListener('scroll', colocar, true);
    if (vv) vv.addEventListener('resize', colocar);
    try {
      for (let i = 0; i < pasos.length; i++) {
        const p = pasos[i];
        if (p.v && ir) { await ir(p.v); await dormir(150); }
        sel = p.sel; e = p.sel ? await buscar(p.sel) : null;
        card.innerHTML = `<div class="gp">${nombre} · ${i + 1} de ${pasos.length}</div><h3>${p.titulo}</h3><p>${p.texto}</p>
          <div class="gb"><button class="g0">Saltar</button>${i ? '<button class="g2">Atrás</button>' : ''}<button class="g1">${i === pasos.length - 1 ? 'Listo' : 'Siguiente'}</button></div>`;
        if (e) { e.scrollIntoView({ block: 'center' }); await dormir(120); }
        colocar();
        const otraVez = setTimeout(colocar, 400);
        const r = await new Promise(res => {
          card.querySelector('.g1').onclick = () => res(1);
          card.querySelector('.g0').onclick = () => res(0);
          const b = card.querySelector('.g2'); if (b) b.onclick = () => res(-1);
        });
        clearTimeout(otraVez);
        if (r === 0) break;
        if (r === -1) i -= 2;
      }
    } finally {
      removeEventListener('resize', colocar); removeEventListener('scroll', colocar, true);
      if (vv) vv.removeEventListener('resize', colocar);
      velo.remove(); luz.remove(); card.remove();
    }
  }
  return { correr, novedadesDesde, cmp, pasosDe, lugarTarjeta, LADO };
})();
