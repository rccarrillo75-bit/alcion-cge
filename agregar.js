// 2.1 (E4 del encargo, Raúl 12-dic): «Agregar» — cada foto o video que sube muestra su miniatura y una barra de avance,
// el cliente se elige ahí mismo y la galería de estilos es una cuadrícula de 3 que se agranda al tocar.
// Lo mismo en el teléfono y en la computadora: este archivo se copia tal cual dentro de cge.html
// (entre las marcas AGREGAR y FIN-AGREGAR) con codigo/herramientas/sincronizar_crecimiento.py. Usa solo h() y conMovimiento(),
// que existen en los dos lados. El movimiento es solo transform y opacity; con «Movimiento» apagado no se anima nada.
function agTam(b) {
  b = Number(b) || 0;
  if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + ' KB';
  return (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0).replace('.', ',') + ' MB';
}
// Una fila por archivo: miniatura (la foto o el primer cuadro del video, del propio archivo: nada se sube para verla),
// nombre, peso y la barra. avance(p) con p de 0 a 1; avance(null) = sin medida (la barra corre sola).
function agFila(archivo, nombre) {
  const el = document.createElement('div'), tipo = String((archivo && archivo.type) || '');
  el.className = 'sube-fila';
  let url = '';
  try { if (/^(image|video)\//.test(tipo) && typeof URL !== 'undefined' && URL.createObjectURL) url = URL.createObjectURL(archivo); } catch (e) { url = ''; }
  const mini = url ? (tipo.startsWith('image/') ? `<img src="${h(url)}" alt="">` : `<video src="${h(url)}#t=0.5" muted playsinline preload="metadata" aria-hidden="true"></video>`)
    : `<span aria-hidden="true">${tipo.startsWith('audio/') ? '🎙' : tipo === 'application/pdf' ? '📄' : '📎'}</span>`;
  el.innerHTML = `<div class="sube-mini">${mini}</div><div class="sube-txt"><b>${h(nombre || 'archivo')}</b>`
    + `<small><span>${agTam(archivo && archivo.size)}</span> · <span class="sube-est">En espera</span></small>`
    + `<div class="sube-barra" role="progressbar" aria-label="Avance de ${h(nombre || 'archivo')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div></div>`;
  const medio = el.querySelector('.sube-mini img,.sube-mini video');
  if (medio) medio.addEventListener('error', () => { const s = document.createElement('span'); s.setAttribute('aria-hidden', 'true'); s.textContent = tipo.startsWith('video/') ? '🎬' : '🖼'; medio.replaceWith(s); }, { once: true });
  const barra = el.querySelector('.sube-barra'), raya = barra.querySelector('i'), est = el.querySelector('.sube-est');
  const poner = p => {
    p = Math.max(0, Math.min(1, Number(p) || 0));
    raya.style.transform = 'scaleX(' + p + ')'; barra.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  };
  return {
    el,
    avance(p) {
      if (p === null || p === undefined) { barra.classList.add('indet'); est.textContent = 'Subiendo…'; return; }
      barra.classList.remove('indet'); poner(p); est.textContent = p >= 1 ? 'Registrando…' : `Subiendo · ${Math.round(p * 100)} %`;
    },
    listo(texto) { barra.classList.remove('indet'); poner(1); el.classList.add('ok'); est.textContent = texto || 'Listo'; },
    fallo(texto) { barra.classList.remove('indet'); el.classList.add('mal'); est.textContent = texto || 'No se subió'; }
  };
}
// Sube con XMLHttpRequest porque fetch no cuenta lo que va subiendo. Devuelve { ok, status, json } y nunca lanza.
function agSubirXHR(url, cabeceras, cuerpo, alAvanzar) {
  return new Promise(resolver => {
    let x;
    try { x = new XMLHttpRequest(); x.open('POST', url); } catch (e) { resolver({ ok: false, status: 0, json: {} }); return; }
    Object.entries(cabeceras || {}).forEach(([k, v]) => { if (v !== undefined && v !== null) x.setRequestHeader(k, String(v)); });
    if (x.upload && alAvanzar) x.upload.onprogress = e => { if (e.lengthComputable && e.total) alAvanzar(e.loaded / e.total); };
    x.onload = () => {
      let json = {};
      try { json = JSON.parse(x.responseText || '{}') || {}; } catch (e) { json = {}; }
      resolver({ ok: x.status >= 200 && x.status < 300, status: x.status, json });
    };
    x.onerror = x.ontimeout = x.onabort = () => resolver({ ok: false, status: 0, json: {} });
    try { x.send(cuerpo); } catch (e) { resolver({ ok: false, status: 0, json: {} }); }
  });
}
// «¿Para qué cliente?»: botones redondos con el color de cada cliente. Con un solo cliente no se muestra.
function agPara(lista, elegido) {
  if (!Array.isArray(lista) || lista.length < 2) return '';
  return `<div class="ag-para" role="radiogroup" aria-label="¿Para qué cliente?"><span class="ag-para-t">Para</span>`
    + lista.map(n => `<button type="button" role="radio" aria-checked="${n.id === elegido}" class="ag-cli${n.id === elegido ? ' on' : ''}" data-para="${h(n.id)}" style="--c:${h(n.color || 'var(--accent)')}"><i aria-hidden="true"></i>${h(n.nombre || n.id)}</button>`).join('')
    + '</div>';
}
// Una miniatura de la galería: vertical, con el video en su primer segundo, el sello (✓ en este cliente, «Nuevo») y el nombre.
function agMiniEstilo(p, video) {
  const sello = p.en_cliente ? '<em class="pl-sello" title="Ya es de este cliente">✓</em>' : p.nueva ? '<em class="pl-sello nuevo">Nuevo</em>' : '';
  return `<button type="button" class="ghost mini-plantilla" data-plantilla="${h(p.id)}">`
    + (video ? `<video aria-hidden="true" src="${h(video)}#t=1" preload="metadata" muted playsinline></video>` : '<span class="muted">Sin muestra</span>')
    + `${sello}<span class="pl-nom">${h(p.nombre || p.id)}</span></button>`;
}
// La galería: la miniatura tocada crece hasta la ficha grande (una hoja abajo en el teléfono, centrada en la computadora).
// Devuelve el <dialog> para enlazar sus botones. Al cerrar, se encoge hacia la miniatura y el foco vuelve a ella.
function agAgrandar(desde, html, alCerrar) {
  const vieja = document.getElementById('pl-hoja');
  if (vieja) { try { vieja.close(); } catch (e) { } vieja.remove(); }
  const d = document.createElement('dialog');
  d.id = 'pl-hoja'; d.className = 'pl-hoja';
  d.innerHTML = `<button type="button" class="pl-cerrar" aria-label="Cerrar">✕</button><div class="pl-cuerpo">${html}</div>`;
  document.body.appendChild(d);
  d.showModal();
  const mover = !!(desde && desde.isConnected && conMovimiento() && d.animate);
  const desdeAqui = () => {
    const a = desde.getBoundingClientRect(), b = d.getBoundingClientRect();
    if (!a.width || !b.width) return null;
    const s = Math.max(0.15, Math.min(1, a.width / b.width));
    return `translate(${Math.round(a.left + a.width / 2 - (b.left + b.width / 2))}px,${Math.round(a.top + a.height / 2 - (b.top + b.height / 2))}px) scale(${s.toFixed(3)})`;
  };
  if (mover) { const t = desdeAqui(); if (t) d.animate([{ transform: t, opacity: 0.25 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  let cerrando = false;
  const cerrar = () => {
    if (cerrando) return; cerrando = true;
    d.querySelectorAll('video').forEach(v => { try { v.pause(); } catch (e) { } });
    const t = desde && desde.isConnected && conMovimiento() && d.animate ? desdeAqui() : null;
    if (!t) { d.close(); return; }
    const an = d.animate([{ transform: 'none', opacity: 1 }, { transform: t, opacity: 0 }], { duration: 200, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
    an.onfinish = an.oncancel = () => d.close();
  };
  d.querySelector('.pl-cerrar').onclick = cerrar;
  d.addEventListener('click', e => { if (e.target === d) cerrar(); });
  d.addEventListener('cancel', e => { e.preventDefault(); cerrar(); });
  d.addEventListener('close', () => {
    d.remove();
    if (desde && desde.isConnected) { try { desde.focus({ preventScroll: true }); } catch (e) { } }
    if (alCerrar) alCerrar();
  });
  d.cerrar = cerrar;
  return d;
}
