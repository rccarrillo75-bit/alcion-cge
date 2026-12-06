// CGE 2.0.8 · Recorridos guiados (pedido de Raúl, 2026-12-05).
// «Bienvenida»: recorrido completo la primera vez que alguien abre la app.
// «Novedades»: al llegar una versión con cosas nuevas, 2 a 5 pasos de «toca aquí, mira allá».
// REGLA DEL CONSTRUCTOR: cada versión con algo visible nuevo agrega aquí sus pasos (GUIA.novedades['x.y.z']).
const GUIA_VERSION = '2.0.21';
const GUIA = {
  bienvenida: [
    { titulo: 'Te doy la bienvenida', texto: 'Esta app es tu <b>control remoto</b>. Alción, tu directora de crecimiento, trabaja en la laptop: investiga, crea y programa el contenido de tus negocios. Te muestro todo en un minuto.' },
    { v: 'inicio', sel: '#negocio', titulo: 'Elige el negocio', texto: 'Cada negocio tiene su espacio, su contenido y sus métricas. Todo lo que pidas va al negocio elegido aquí.' },
    { v: 'inicio', sel: '#o-texto', titulo: 'Pídele algo a Alción', texto: 'Escribe lo que necesitas: «haz el carrusel del martes», «¿cómo vamos esta semana?».' },
    { v: 'inicio', sel: '#o-mic', titulo: 'O díctalo', texto: 'Toca el micrófono y habla: el texto aparece en vivo. Otro toque termina.' },
    { v: 'inicio', sel: '#laptop', titulo: 'Estado de la laptop', texto: 'Aquí ves si la laptop está lista o trabajando. Debajo, la batería y el uso de tu plan de Claude, con la hora del dato.' },
    { v: 'inicio', sel: 'nav [data-v="ordenes"]', titulo: 'Órdenes', texto: 'En qué va cada pedido. Si espera, te dice por qué (prioridad, sesión de Claude, batería) y puedes adelantarlo con «Hacer ahora».' },
    { v: 'inicio', sel: 'nav [data-v="bandeja"]', titulo: 'Bandeja', texto: 'Lo que Alción te pide aprobar (publicar, gastar, enviar) y el historial. Cada pieza se aprueba sola: Me gusta, Cambiar o No.' },
    { v: 'inicio', sel: 'nav [data-v="metricas"]', titulo: 'Métricas', texto: 'Arriba, «Cómo vamos»: cómo va el negocio, por qué y qué hace Alción esta semana. Debajo, los números grandes y el detalle plegado.' },
    { v: 'inicio', sel: 'nav [data-v="capturar"]', titulo: 'Material', texto: 'Sube fotos y videos para un cliente. También desde cualquier app: Compartir → «Alción».' },
    { v: 'inicio', sel: '#b-ajustes', titulo: 'Ajustes ⚙', texto: 'Mejoras de la app, contraseña, cómo funciona y estos recorridos para verlos otra vez.' },
    { titulo: 'Tú decides', texto: 'Nada se publica, gasta ni envía sin tu sí. Las claves de las herramientas viven solo en la laptop, nunca en el teléfono.' },
  ],
  novedades: {
    '2.0.7': [
      { v: 'inicio', sel: '#i-ajustes', titulo: 'Paso 1 · Toca «Ajustes de la app»', texto: 'Ahí está lo nuevo: el buzón de mejoras.' },
      { v: 'ajustes', sel: '#m-texto', titulo: 'Paso 2 · Correcciones y cambios', texto: 'Escribe una idea o un error de la app, no de un cliente. Llega directo al constructor.' },
      { v: 'ajustes', sel: '#m-mic', titulo: 'Paso 3 · O díctala', texto: 'El micrófono ya escribe en vivo lo que dices. Otro toque termina.' },
      { v: 'ajustes', sel: '#m-enviar', titulo: 'Paso 4 · Envíala', texto: 'Debajo ves en qué va cada una: recibida, en construcción o hecha, con su versión.' },
      { v: 'inicio', sel: '#estado-laptop', titulo: 'Batería y plan de Claude al día', texto: 'Con la hora del dato. Si la laptop tiene poca batería y no está cargando, la producción espera.' },
      { titulo: 'Cada pieza se aprueba sola', texto: 'Si Alción entrega un video y un carrusel, te llegan por separado. Un «Me gusta» al video lo manda a programar sin esperar las imágenes.' },
    ],
    '2.0.8': [
      { v: 'ajustes', sel: '#m-adjuntar', titulo: 'Captura en las mejoras', texto: 'Toca «Adjuntar captura» y elige el pantallazo: así se entiende exacto qué botón o pantalla dices. Escribe también qué cambiar.' },
      { v: 'ajustes', sel: '#g-ver', titulo: 'Recorridos', texto: 'Desde ahora, cada versión nueva te muestra lo que cambió, paso a paso. Aquí vuelves a verlos cuando quieras.' },
    ],
    '2.0.9': [
      { v: 'inicio', sel: '#negocio', titulo: 'Paso 1 · Nuevo cliente desde aquí', texto: 'Abre la lista de negocios y elige «＋ Nuevo cliente…». Son 4 pasos cortos; la laptop crea su carpeta completa, el brief y los criterios de contenido, y Alción te pregunta lo que falte.' },
      { v: 'ordenes', sel: '.hilo-tit', titulo: 'Paso 2 · Órdenes con título y estrellas', texto: 'Todo lo de un mismo tema va junto y con su color. ✦ entendido · ✦✦ hecho y aprobado · ✦✦✦ programado. Toca ⓘ para recordarlo.' },
      { v: 'inicio', sel: '#estado-laptop', titulo: 'Paso 3 · Reserva de sesión', texto: 'Sobre 85 % de tu sesión de 5 horas no empieza producción pesada; sobre 95 % guarda la reserva para que los avisos y buzones sigan vivos.' },
    ],
    '2.0.11': [
      { v: 'inicio', sel: '#b-ajustes', titulo: 'Paso 1 · La tuerca ⚙', texto: 'Ajustes ahora está siempre aquí, a la derecha del estado de la laptop, en cualquier pantalla.' },
      { v: 'metricas', sel: '#m-agenda', titulo: 'Paso 2 · Programado y por programar', texto: 'En Métricas, arriba: cuántas piezas hay programadas en 7 días y cuántas aprobaste y falta programar. Tócalo para ver la lista y fechas.' },
      { v: 'ordenes', sel: 'details.hilo', titulo: 'Paso 3 · Temas como chats', texto: 'Cada pedido queda cerrado con su título, sus estrellas y en qué va. Tócalo para abrir la conversación.' },
      { v: 'metricas', sel: '#m-agenda', titulo: 'Paso 4 · Mejor publicación más justa', texto: 'Abajo, la mejor de 30 días ahora cuenta comentarios y compartidos (valen 3) y me gusta (1), con la mejor de cada red y por qué.' },
    ],
    '2.0.12': [
      { v: 'ordenes', sel: '#o-lista', titulo: 'Paso 1 · Arriba lo pendiente, abajo lo listo', texto: 'Lo que espera algo queda arriba. Lo que cerró el circuito (✦✦✦ programado, o la consulta o corrección hecha) baja a «✔ Listo», solo con su nombre.' },
      { v: 'bandeja', sel: '#vista', titulo: 'Paso 2 · ¿En qué terminó lo que aprobaste?', texto: 'En el historial, debajo de cada «Aprobaste» ves si la tarea se terminó, si sigue o si no se pudo.' },
      { v: 'metricas', sel: '#vista', titulo: 'Paso 3 · Lo mejor de cada formato', texto: 'Mejor reel, mejor carrusel, mejor imagen…: cada pieza se compara solo con las de su tipo.' },
    ],
    '2.0.13': [
      { v: 'inicio', sel: '#b-ajustes', titulo: 'Paso 1 · Usuarios', texto: 'En Ajustes ⚙ → «Usuarios y permisos» invitas a tu equipo: eliges el rol, los negocios que ve y qué puede hacer. Te doy un código para enviarle por WhatsApp.' },
      { v: 'ordenes', sel: '#o-lista', titulo: 'Paso 2 · Quién pidió, quién vio', texto: 'Cada orden dice quién la pidió y cuántos la vieron. Lo que aprueba o rechaza cada uno queda en «Quién hizo qué».' },
      { v: 'metricas', sel: '#vista', titulo: 'Paso 3 · Publicaciones nativas y empuje', texto: 'Ahora cuentan también las publicaciones hechas directo en Facebook e Instagram, y ves qué día el algoritmo empujó. Si GoHighLevel no responde, arriba lo dice en grande.' },
      { v: 'bandeja', sel: '#vista', titulo: 'Paso 4 · Revisor del día', texto: 'Cada noche (21:00) un revisor comprueba que lo «listo» esté de verdad: si no, lo reabre y te deja una línea 🔎 aquí. También limpia versiones viejas de lo ya publicado.' },
      { v: 'ajustes', sel: '#a-presupuesto', titulo: 'Paso 5 · Presupuesto de investigación', texto: 'Cuánto lleva gastado cada cliente este mes en Tavily y Apify, frente al tope del plan.' },
    ],
    '2.0.14': [
      { v: 'metricas', sel: '#m-detalle', titulo: 'Paso 1 · El embudo decide el formato', texto: 'Reels para atraer gente nueva, carruseles para mantener e historias para convertir. Aquí ves cuántas piezas de cada parte hubo esta semana y qué falta.' },
      { v: 'metricas', sel: '#m-detalle', titulo: 'Paso 2 · Escalera de niveles', texto: 'Una línea por formato: en qué nivel va y su récord. Tócala para ver el camino de pieza en pieza y qué cambio la hizo subir. Si una tanda no supera el récord, no se baja: se prueba otro ángulo.' },
      { v: 'metricas', sel: '#m-detalle', titulo: 'Paso 3 · Barra de crecimiento', texto: 'Cada criterio frente al mes anterior, cada formato con el suyo: ↑ subió, ↓ bajó. Cuantas más barras arriba, mejor va el negocio.' },
      { v: 'metricas', sel: '#m-detalle', titulo: 'Paso 4 · Criterios y «sin dato»', texto: 'Hook, retención, guardados, texto leído, llamado a la acción e historias. Si una red no da un dato, lo dice y explica cómo conseguirlo: nunca se inventa.' },
      { titulo: 'Paso 5 · Ficha de cada pieza y pruebas A/B', texto: 'Alción guarda una ficha de cada pieza (hook, copy, llamado) y la evalúa antes de mostrártela: nada sale «en automático». Cada 15 días te propone una prueba A/B de un video, cambiando una sola cosa.' },
    ],
    '2.0.15': [
      { v: 'metricas', sel: '#m-como', titulo: 'Paso 1 · Cómo vamos', texto: 'Arriba, en tres líneas: cómo va el negocio, por qué y qué hace Alción esta semana. El detalle queda plegado: lo analiza Alción, no tú. Cada vez que abres Métricas, la laptop trae datos frescos.' },
      { v: 'ordenes', sel: '#o-lista', titulo: 'Paso 2 · Seguir un tema', texto: '«↩ Responder» escribe dentro de ese mismo tema, como en WhatsApp. «¿Qué pasó?» pregunta en qué va, y «Termínalo» le pide a Alción llevarlo hasta el final.' },
      { v: 'ordenes', sel: '#o-enviar', titulo: 'Paso 3 · Enviar, siempre en su lugar', texto: 'El botón de enviar quedó fijo debajo del micrófono. Arriba ves a quién le hablas y en qué tema.' },
      { v: 'bandeja', sel: '#vista', titulo: 'Paso 4 · Menos preguntas', texto: 'Leer y verificar ya no piden tu sí, y un sí para publicar vale para toda esa tarea. Si algo no se puede (como la encuesta de una historia), Alción hace lo posible y te dice cómo completarlo.' },
      { titulo: 'Paso 5 · Correcciones que se resuelven solas', texto: 'Cada corrección que mandes la revisa primero Alción: si es interna, la resuelve; si es del programa, te da una salida para mientras tanto y la pasa al constructor. Si eres fundador, en Bandeja tienes «Resolver ya».' },
    ],
    '2.0.16': [
      { v: 'ordenes', sel: '#o-lista', titulo: 'Ver en Drive', texto: 'Cuando apruebas una pieza, Alción la guarda en la carpeta del cliente y te deja el botón «Ver en Drive ↗» en su respuesta.' },
      { titulo: '«Resolver ya» funciona siempre', texto: 'Antes solo llegaba el primer pedido. Ahora cada toque llega a la laptop, igual que «datos frescos» en Métricas y el revisor de cada noche. Y si alguien olvida su contraseña, la cambia solo desde la entrada.' },
    ],
    '2.0.17': [
      { v: 'ordenes', sel: '#o-lista', titulo: 'Sin parpadeos', texto: 'Mientras Alción trabaja ves tres puntitos suaves y el paso en que va. La pantalla ya no se borra y redibuja: lo que tenías abierto sigue abierto y lo que escribes no se pierde.' },
    ],
    '2.0.18': [
      { v: 'hoy', sel: '#i-espera', titulo: 'Paso 1 · Miniatura a la vista', texto: 'En «Alción propone», si la idea trae miniatura o boceto, la ves en la tarjeta antes de dar «Me gusta». Si todavía es solo una idea, la tarjeta te lo dice.' },
      { v: 'ordenes', sel: '#o-lista', titulo: 'Paso 2 · Cada tema con su memoria', texto: 'Alción recuerda cada tema por separado: con «↩ Responder» sigue donde quedó, con un resumen de lo hecho, y gasta mucho menos de tu plan por orden.' },
      { v: 'ajustes', sel: '#a-uso', titulo: 'Paso 3 · Cuánto gasta cada orden', texto: 'En Ajustes ves el promedio de uso por orden de esta semana frente a la anterior.' },
    ],
    '2.0.19': [
      { v: 'metricas', sel: '#m-afuera', titulo: 'Paso 1 · Afuera', texto: 'En Métricas, «Afuera» trae lo que Alción encontró de la competencia, lo que buscan las personas, las tendencias y tu lugar, convertido en criterios de crecimiento.' },
      { titulo: 'Paso 2 · Lunes y jueves', texto: 'El análisis se repite solo los lunes y los jueves. Cada cliente nuevo arranca con su análisis base, después del alta.' },
      { v: 'ordenes', sel: '#o-lista', titulo: 'Paso 3 · Primero la base', texto: 'El análisis base va primero en la cola. Mientras falta, el contenido igual sale, marcado con fiabilidad baja.' },
    ],
    '2.0.20': [
      { v: 'metricas', sel: '#m-afuera', titulo: 'Los mejores videos de la competencia', texto: 'En «Afuera», lo primero son los mejores videos de cada competidor: hook, primeros 3 segundos, duración, tema, música, momentos de retención y lo que dice la gente en los comentarios. De ahí salen los criterios de tu contenido.' },
    ],
    '2.0.21': [
      { v: 'inicio', sel: '#i-espera', titulo: 'Paso 1 · Hoy por cliente', texto: 'Hoy muestra una franja por cliente, con su color fijo y cuántas cosas tiene: para validar, pidiendo tu sí o trabajando. La barra de color de cada tarjeta es el cliente. Toca la franja para plegarla.' },
      { v: 'inicio', sel: '#i-espera', titulo: 'Paso 2 · Solo lo que necesita algo de ti', texto: 'Lo aprobado que espera turno ya no te pide nada: vive en Órdenes con su rótulo «Aprobado · en cola · sigue a las…». Un tema con ✦✦✦ está completo y sale de Hoy.' },
      { v: 'ordenes', sel: '#o-lista', titulo: 'Paso 3 · Títulos al día y temas que se cierran solos', texto: 'El título de cada tema dice cómo va AHORA. Cuando se cumple, se cierra; si hay un paso siguiente, nace una tarea nueva. Lo pospuesto se cierra y vuelve solo el día que dijiste. Lo que se hace por fuera (en el chat de Claude) también se cierra solo, con la prueba.' },
      { titulo: 'Paso 4 · Avisos que llevan al lugar exacto', texto: 'Al tocar un aviso, Alción abre la pantalla, el cliente y la tarjeta exacta. Si ya se resolvió, te dice «Esto ya quedó listo».' },
    ],
  },
};

const Guia = (() => {
  const st = document.createElement('style');
  st.textContent = `.guia-velo{position:fixed;inset:0;z-index:9998;background:rgba(4,8,14,.66)}
.guia-luz{position:fixed;z-index:9999;border-radius:12px;box-shadow:0 0 0 9999px rgba(4,8,14,.66),0 0 0 3px #7fd1c7,0 0 26px #7fd1c7;pointer-events:none;transition:all .25s}
.guia-card{position:fixed;z-index:10000;width:min(360px,92vw);background:#14202a;color:#e9f1f4;border:1px solid #7fd1c7;border-radius:14px;padding:16px 18px;box-shadow:0 10px 40px rgba(0,0,0,.5);font:16px/1.45 system-ui,sans-serif}
.guia-card .gp{font-size:12px;color:#7fd1c7;letter-spacing:.05em;text-transform:uppercase}
.guia-card h3{margin:4px 0 6px;font-size:19px}.guia-card p{margin:0 0 14px}
.guia-card .gb{display:flex;gap:8px;justify-content:flex-end}
.guia-card button{border-radius:12px;padding:11px 16px;font:inherit;border:1px solid #7fd1c7;background:transparent;color:#e9f1f4;cursor:pointer}
.guia-card button.g1{background:#7fd1c7;color:#08221f;font-weight:600}.guia-card button.g0{border-color:transparent;opacity:.75}`;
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
  function novedadesDesde(vista, actual) {
    return Object.keys(GUIA.novedades).filter(v => cmp(v, vista) > 0 && cmp(v, actual) <= 0).sort(cmp).flatMap(v => GUIA.novedades[v]);
  }
  async function correr(pasos, ir, nombre) {
    if (!pasos || !pasos.length) return;
    const velo = document.createElement('div'), luz = document.createElement('div'), card = document.createElement('div');
    velo.className = 'guia-velo'; luz.className = 'guia-luz'; card.className = 'guia-card';
    document.body.append(velo, luz, card);
    try {
      for (let i = 0; i < pasos.length; i++) {
        const p = pasos[i];
        if (p.v && ir) { await ir(p.v); await dormir(150); }
        const e = p.sel ? await buscar(p.sel) : null;
        card.innerHTML = `<div class="gp">${nombre} · ${i + 1} de ${pasos.length}</div><h3>${p.titulo}</h3><p>${p.texto}</p>
          <div class="gb"><button class="g0">Saltar</button>${i ? '<button class="g2">Atrás</button>' : ''}<button class="g1">${i === pasos.length - 1 ? 'Listo' : 'Siguiente'}</button></div>`;
        const ch = card.offsetHeight || 190, cw = card.offsetWidth || 340;
        if (e) {
          e.scrollIntoView({ block: 'center' }); await dormir(120);
          const r = e.getBoundingClientRect();
          velo.style.display = 'none';
          luz.style.cssText = `display:block;left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px`;
          const abajo = r.bottom + 16 + ch < innerHeight;
          card.style.top = Math.min(innerHeight - ch - 10, abajo ? r.bottom + 16 : Math.max(10, r.top - 16 - ch)) + 'px';
          card.style.left = Math.min(Math.max(10, r.left + r.width / 2 - cw / 2), innerWidth - cw - 10) + 'px';
        } else {
          luz.style.display = 'none'; velo.style.display = 'block';
          card.style.top = Math.max(10, (innerHeight - ch) / 2) + 'px'; card.style.left = (innerWidth - cw) / 2 + 'px';
        }
        const r = await new Promise(res => {
          card.querySelector('.g1').onclick = () => res(1);
          card.querySelector('.g0').onclick = () => res(0);
          const b = card.querySelector('.g2'); if (b) b.onclick = () => res(-1);
        });
        if (r === 0) break;
        if (r === -1) i -= 2;
      }
    } finally { velo.remove(); luz.remove(); card.remove(); }
  }
  return { correr, novedadesDesde, cmp };
})();
