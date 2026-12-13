// CGE 2.1 (E4) · Calendario: UNA sola pantalla para el teléfono y la computadora (encargo 2.1; propuesta: «semana
// deslizable, miniaturas de cada pieza, red y estado por color»; la pista: «toca una fila para ver los detalles»).
// El teléfono carga este archivo antes de app.js; la computadora lo lleva dentro de cge.html entre sus marcas de inicio
// y fin de CALENDARIO, copiado por codigo/herramientas/sincronizar_crecimiento.py (la prueba falla si quedan distintos).
// Los datos salen de metricas_nube.piezas_calendario (lectura de GoHighLevel): cada publicación una vez aunque vaya a
// varias redes, de 7 días atrás a 21 adelante, con su hora en UTC («AAAA-MM-DDTHH:MM»), que aquí se pasa a la hora local.
// Nada se inventa: sin archivo no hay vista previa. Usa solo h() y conMovimiento(), que existen en los dos lados.
const CAL_ESTADO = {
  programada: { t: 'Programada', c: '#7fb4ff' },
  publicada: { t: 'Publicada', c: '#6fd39a' },
  fallida: { t: 'No salió', c: '#ff8a8a' },
};
const CAL_FORMATO = { reel: 'Reel', video_largo: 'Video largo', carrusel: 'Carrusel', imagen: 'Imagen', texto: 'Texto', historia: 'Historia' };
const calUrl = u => typeof u === 'string' && /^https:\/\//i.test(u) ? u : '';
function calFecha(f) {
  const s = String(f || '');
  return new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? s + ':00Z' : s);
}
const calDia = d => d.toLocaleDateString('sv');            // AAAA-MM-DD en la hora local
const calHora = d => d.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
const calNombreDia = k => { const t = new Date(k + 'T12:00:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1); };
function calTitulo(p) {
  const t = String(p.texto || '').split(/\n|(?<=[.!?])\s/)[0].trim();
  return t ? (t.length > 70 ? t.slice(0, 69) + '…' : t) : (CAL_FORMATO[p.formato] || 'Publicación');
}
// La miniatura: la de GoHighLevel, la de su primer archivo, la foto, o el primer segundo del video.
function calMini(p) {
  const m = (p.medios || [])[0] || {};
  const img = calUrl(p.miniatura) || calUrl(m.miniatura) || (m.tipo === 'imagen' ? calUrl(m.url) : '');
  if (img) return `<img src="${h(img)}" loading="lazy" alt="" onerror="this.replaceWith(document.createTextNode('·'))">`;
  if (m.tipo === 'video' && calUrl(m.url)) return `<video src="${h(calUrl(m.url))}#t=0.5" preload="metadata" muted playsinline aria-hidden="true"></video>`;
  return `<i>${{ historia: '◔', carrusel: '▦', texto: '¶' }[p.formato] || '▶'}</i>`;
}
function calOrdenadas(piezas) {
  return (piezas || []).map(p => ({ ...p, _d: calFecha(p.fecha) })).filter(p => !isNaN(p._d)).sort((a, b) => a._d - b._d);
}
function calFilas(lista) {
  if (!lista.length) return '<p class="cal-vacio">Nada este día.</p>';
  return lista.map(p => {
    const e = CAL_ESTADO[p.estado] || CAL_ESTADO.programada;
    return `<button type="button" class="cal-fila" data-cal="${h(p._i)}" style="--c:${e.c}">
      <span class="cal-mini">${calMini(p)}</span>
      <span class="cal-txt"><b>${h(calTitulo(p))}</b><small>${h([calHora(p._d), CAL_FORMATO[p.formato], (p.redes || []).join(' · ')].filter(Boolean).join(' · '))}</small></span>
      <span class="cal-est">${h(e.t)}</span></button>`;
  }).join('');
}
// op.hoy (AAAA-MM-DD, para probar), op.atras / op.adelante (días de la semana deslizable).
function pintarCalendario(piezas, op = {}) {
  const lista = calOrdenadas(piezas).map((p, i) => ({ ...p, _i: i }));
  const hoy = op.hoy || calDia(new Date()), base = new Date(hoy + 'T12:00:00');
  const porDia = new Map();
  for (const p of lista) { const d = calDia(p._d); if (!porDia.has(d)) porDia.set(d, []); porDia.get(d).push(p); }
  const dias = [];
  for (let i = -(op.atras ?? 7); i <= (op.adelante ?? 20); i++) { const d = new Date(base); d.setDate(d.getDate() + i); dias.push(d); }
  // El día elegido: hoy si tiene algo; si no, el próximo con algo; si no, hoy.
  const elegido = porDia.has(hoy) ? hoy : (dias.map(calDia).find(d => d > hoy && porDia.has(d)) || hoy);
  const chips = dias.map(d => {
    const k = calDia(d), ps = porDia.get(k) || [];
    const pts = ps.slice(0, 4).map(p => `<i style="--c:${(CAL_ESTADO[p.estado] || CAL_ESTADO.programada).c}"></i>`).join('');
    return `<button type="button" class="cal-dia${k === hoy ? ' hoy' : ''}${k === elegido ? ' on' : ''}${ps.length ? '' : ' vacio'}" data-dia="${k}" role="tab" aria-selected="${k === elegido}"
      aria-label="${h(d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }))}: ${ps.length} ${ps.length === 1 ? 'publicación' : 'publicaciones'}">
      <small>${h(d.toLocaleDateString('es', { weekday: 'short' }).replace('.', ''))}</small><b>${d.getDate()}</b><span class="cal-pts">${pts}</span></button>`;
  }).join('');
  const ley = Object.values(CAL_ESTADO).map(e => `<span><i style="--c:${e.c}"></i>${e.t}</span>`).join('');
  return `<section class="cal" data-elegido="${elegido}">
    <div class="cal-cab"><b class="cal-nombre">${h(calNombreDia(elegido))}</b><span class="cal-ley">${ley}</span></div>
    <div class="cal-semana" role="tablist" aria-label="Días">${chips}</div>
    <div class="cal-lista" role="tabpanel">${calFilas(porDia.get(elegido) || [])}</div>
    ${lista.length ? '' : '<p class="cal-vacio">Todavía no hay publicaciones leídas de GoHighLevel en estas semanas.</p>'}
  </section>`;
}
// La hoja con la pieza: archivos (carrusel deslizable con «1/6» y puntos, video o foto), el texto completo, las redes,
// cómo le fue si ya salió y, si no salió, por qué. Cada archivo se puede abrir aparte.
function calHoja(p) {
  const e = CAL_ESTADO[p.estado] || CAL_ESTADO.programada, ms = (p.medios || []).filter(m => calUrl(m.url));
  const medio = m => m.tipo === 'video'
    ? `<video src="${h(calUrl(m.url))}" controls playsinline preload="metadata"${calUrl(m.miniatura) ? ` poster="${h(m.miniatura)}"` : ''}></video>`
    : `<img src="${h(calUrl(m.url))}" alt="" loading="lazy">`;
  const vista = !ms.length ? '<p class="cal-vacio">GoHighLevel no trae el archivo de esta publicación.</p>'
    : ms.length === 1 ? `<div class="cal-medio">${medio(ms[0])}</div>`
    : `<div class="cal-car">${ms.map(m => `<div class="cal-lam">${medio(m)}</div>`).join('')}</div>
       <div class="cal-car-pie"><span class="cal-n">1/${ms.length}</span><span class="cal-puntos">${ms.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</span></div>`;
  const it = p.interacciones || {};
  const num = p.estado === 'publicada' && (it.like || it.comment || it.share)
    ? `<p class="cal-num">♥ ${it.like || 0} · 💬 ${it.comment || 0} · ↗ ${it.share || 0}</p>` : '';
  return `<div class="cal-asa"></div>
    <div class="cal-h-cab"><span class="cal-est" style="--c:${e.c}">${h(e.t)}</span><button type="button" class="cal-cerrar" aria-label="Cerrar">✕</button></div>
    <h3>${h(calTitulo(p))}</h3>
    <p class="cal-meta">${h([p._d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }), calHora(p._d), CAL_FORMATO[p.formato], (p.redes || []).join(' · ')].filter(Boolean).join(' · '))}</p>
    ${vista}${num}
    ${p.estado === 'fallida' && p.motivo ? `<p class="cal-motivo">${h(p.motivo)}</p>` : ''}
    ${p.texto ? `<p class="cal-texto">${h(p.texto)}</p>` : ''}
    ${ms.length ? `<div class="cal-enlaces">${ms.map((m, i) => `<a href="${h(calUrl(m.url))}" target="_blank" rel="noopener noreferrer">${m.tipo === 'video' ? 'Abrir el video' : ms.length > 1 ? 'Abrir la lámina ' + (i + 1) : 'Abrir la imagen'}</a>`).join('')}</div>` : ''}`;
}
function activarCalendario(raiz, piezas) {
  const cal = raiz && raiz.querySelector('.cal');
  if (!cal) return;
  const lista = calOrdenadas(piezas).map((p, i) => ({ ...p, _i: i }));
  const semana = cal.querySelector('.cal-semana');
  const centrar = suave => { const on = semana.querySelector('.cal-dia.on'); if (on) semana.scrollTo({ left: on.offsetLeft - semana.clientWidth / 2 + on.offsetWidth / 2, behavior: suave && conMovimiento() ? 'smooth' : 'auto' }); };
  centrar(false);
  semana.addEventListener('click', ev => {
    const b = ev.target.closest('.cal-dia'); if (!b) return;
    semana.querySelectorAll('.cal-dia').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    const k = b.dataset.dia; cal.dataset.elegido = k;
    cal.querySelector('.cal-nombre').textContent = calNombreDia(k);
    const caja = cal.querySelector('.cal-lista');
    caja.innerHTML = calFilas(lista.filter(p => calDia(p._d) === k));
    if (conMovimiento()) { caja.classList.remove('cal-entra'); void caja.offsetWidth; caja.classList.add('cal-entra'); }
    centrar(true);
  });
  cal.querySelector('.cal-lista').addEventListener('click', ev => {
    const f = ev.target.closest('.cal-fila'); if (!f) return;
    const p = lista[Number(f.dataset.cal)]; if (p) abrirPiezaCal(p);
  });
}
function abrirPiezaCal(p) {
  let d = document.getElementById('cal-hoja');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'cal-hoja'; d.className = 'cal-hoja'; document.body.append(d);
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('.cal-cerrar')) d.close(); });
    d.addEventListener('close', () => d.querySelectorAll('video').forEach(v => v.pause()));
  }
  d.innerHTML = calHoja(p);
  const car = d.querySelector('.cal-car');
  if (car) {
    const lams = [...car.children], n = d.querySelector('.cal-n'), pts = [...d.querySelectorAll('.cal-puntos i')];
    let marco = 0;
    car.addEventListener('scroll', () => { cancelAnimationFrame(marco); marco = requestAnimationFrame(() => {
      const i = Math.min(lams.length - 1, Math.round(car.scrollLeft / Math.max(1, lams[0].offsetWidth)));
      n.textContent = `${i + 1}/${lams.length}`; pts.forEach((x, k) => x.classList.toggle('on', k === i));
    }); }, { passive: true });
  }
  if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
}
