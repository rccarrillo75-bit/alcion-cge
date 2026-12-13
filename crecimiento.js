// 2.1 (E3) · Crecimiento: la cuenta contra su propia historia; la competencia solo como «ideas que tomamos».
// UN solo archivo para el teléfono (index.html lo carga antes de app.js) y la computadora (herramientas/sincronizar_crecimiento.py
// lo copia dentro de cge.html, entre sus marcas de inicio y fin de CRECIMIENTO). Usa solo h() y conMovimiento(), que tienen las dos.
// Los datos los calcula la laptop (codigo/fase1/crecimiento.py) y suben con las métricas. Nada se inventa: lo que falta
// sale como «sin dato». El movimiento es solo transform y opacidad (la curva se descubre, las marcas aparecen).
const TIPO_COLOR = { Hook: '#7fd1c7', Guion: '#b9a8ff', Copy: '#7fb4ff', 'Diseño': '#f49ac1', 'Música': '#ffcf70', Horario: '#6fd39a', Algoritmo: '#ff9f6e' };
const TIPO_LETRA = { Hook: 'H', Guion: 'G', Copy: 'C', 'Diseño': 'D', 'Música': 'M', Horario: 'Ho', Algoritmo: 'A' };
const fechaCrec = f => f ? new Date(String(f).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '') : '';
const pctEs = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('es', { maximumFractionDigits: 1 }) + ' %';
const ALG_ICONO = { empujo: '🚀', freno: '✋', seguidores: '👥', normal: '〰', sin_dato: '…' };
// 2.1 (E5): las redes con su nombre de siempre y las fechas en español, en Crecimiento y en Métricas
const nombreRed = r => ({ tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn', gmb: 'Google', google: 'Google', threads: 'Threads', pinterest: 'Pinterest' })[String(r || '').toLowerCase()] || String(r || '');
const fechaEs = f => /^\d{4}-\d\d-\d\d/.test(String(f || '')) ? fechaCrec(f) : String(f || '');

function curvaSVG(cv, inicio, ancho) {
  const pts = (cv.puntos || []).filter(p => typeof p.valor === 'number' && p.fecha);
  if (pts.length < 2) return '';
  const pr = (cv.proyeccion || []).filter(p => typeof p.valor === 'number' && p.fecha);
  const W = ancho || 320, H = 156;   // la computadora pide un lienzo más ancho: la letra queda del mismo tamaño
  const L = 10, R = 14, T = 30, B = 22;
  const t = f => new Date(String(f).slice(0, 10) + 'T12:00:00Z').getTime();
  const todo = pts.concat(pr), t0 = t(pts[0].fecha), t1 = t(todo[todo.length - 1].fecha);
  const ymax = Math.max(1, ...todo.map(p => p.valor)) * 1.1;
  const X = f => L + (t(f) - t0) / Math.max(1, t1 - t0) * (W - L - R);
  const Y = v => T + (1 - v / ymax) * (H - T - B);
  const xy = p => `${X(p.fecha).toFixed(1)},${Y(p.valor).toFixed(1)}`;
  const ult = pts[pts.length - 1];
  const linea = pts.map((p, i) => (i ? 'L' : 'M') + xy(p)).join(' ');
  const area = `${linea} L${X(ult.fecha).toFixed(1)},${H - B} L${X(pts[0].fecha).toFixed(1)},${H - B} Z`;
  const proy = pr.length ? `M${xy(ult)} ` + pr.map(p => 'L' + xy(p)).join(' ') : '';
  const enCurva = f => {                       // el valor de la curva en una fecha, para poner la marca encima
    const x = t(f);
    if (x <= t(todo[0].fecha)) return todo[0].valor;
    for (let i = 1; i < todo.length; i++) {
      const a = t(todo[i - 1].fecha), b = t(todo[i].fecha);
      if (x <= b) return todo[i - 1].valor + (x - a) / Math.max(1, b - a) * (todo[i].valor - todo[i - 1].valor);
    }
    return todo[todo.length - 1].valor;
  };
  // Las marcas van en una fila arriba (no se pisan: mínimo 16 px entre una y otra) con una línea fina hasta la curva.
  const ms = (cv.marcas || []).filter(m => m.fecha && t(m.fecha) >= t0 && t(m.fecha) <= t1).slice(-12)
    .map(m => ({ ...m, cx: X(m.fecha), cy: Y(enCurva(m.fecha)) })).sort((a, b) => a.cx - b.cx);
  ms.forEach((m, i) => { m.bx = Math.max(m.cx, i ? ms[i - 1].bx + 16 : 9); });
  for (let i = ms.length - 1; i >= 0; i--) ms[i].bx = Math.min(ms[i].bx, i < ms.length - 1 ? ms[i + 1].bx - 16 : W - 9);
  const xi = inicio && t(inicio) >= t0 && t(inicio) <= t1 ? X(inicio) : null;
  const etqs = [[X(pts[0].fecha), fechaCrec(pts[0].fecha), 'start'], [X(ult.fecha), fechaCrec(ult.fecha), 'middle']]
    .filter(([x]) => xi == null || Math.abs(x - xi) > 46);
  return `<svg class="cc" viewBox="0 0 ${W} ${H}" role="img" aria-label="${h(cv.metrica || 'Curva')}">
    <defs><linearGradient id="cc-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.34"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient>
      <clipPath id="cc-clip"><rect class="cc-revela" x="0" y="0" width="${W}" height="${H}"/></clipPath></defs>
    <line class="cc-base" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
    ${xi != null ? `<line class="cc-empezamos" x1="${xi.toFixed(1)}" x2="${xi.toFixed(1)}" y1="${T - 6}" y2="${H - B}"/><text class="cc-et cc-et-emp" x="${xi.toFixed(1)}" y="${H - 7}" text-anchor="middle">Empezamos · ${h(fechaCrec(inicio))}</text>` : ''}
    <g clip-path="url(#cc-clip)"><path class="cc-area" d="${area}" fill="url(#cc-g)"/><path class="cc-linea" d="${linea}"/>
      ${pts.map(p => `<circle class="cc-punto" cx="${X(p.fecha).toFixed(1)}" cy="${Y(p.valor).toFixed(1)}" r="2.2"/>`).join('')}</g>
    ${proy ? `<path class="cc-proy" d="${proy}"/>` : ''}
    <circle class="cc-ult" cx="${X(ult.fecha).toFixed(1)}" cy="${Y(ult.valor).toFixed(1)}" r="3.6"/>
    ${etqs.map(([x, s, a]) => `<text class="cc-et" x="${x.toFixed(1)}" y="${H - 7}" text-anchor="${a}">${h(s)}</text>`).join('')}
    ${ms.map((m, i) => `<g class="cc-m" style="--i:${i}" tabindex="0" role="button" data-tipo="${h(m.tipo)}" data-fecha="${h(m.fecha)}" data-texto="${h(m.texto || '')}" data-pieza="${h(m.pieza || '')}" aria-label="${h(m.tipo + ': ' + (m.texto || ''))}">
      <line class="cc-tallo" x1="${m.bx.toFixed(1)}" y1="17" x2="${m.cx.toFixed(1)}" y2="${(m.cy - 3).toFixed(1)}" style="stroke:${TIPO_COLOR[m.tipo] || '#b9a8ff'}"/>
      <circle cx="${m.cx.toFixed(1)}" cy="${m.cy.toFixed(1)}" r="2.6" style="fill:${TIPO_COLOR[m.tipo] || '#b9a8ff'}"/>
      <circle class="cc-insignia" cx="${m.bx.toFixed(1)}" cy="10" r="7.5" style="fill:${TIPO_COLOR[m.tipo] || '#b9a8ff'}"/>
      <text class="cc-letra" x="${m.bx.toFixed(1)}" y="12.8" text-anchor="middle">${h(TIPO_LETRA[m.tipo] || '•')}</text></g>`).join('')}
  </svg>`;
}

function pintarCrecimiento(c, op = {}) {
  const t = c.titular, cv = c.curva || {};
  let x = '';
  // 1. El titular: la cuenta contra su propia historia (también la de antes de empezar)
  if (t) x += `<div class="card crec-hero" id="m-crec"><div class="ch-et">Contra tu propia historia${c.empezamos ? ` · empezamos el ${h(fechaCrec(c.empezamos))}` : ''}</div>
    <div class="ch-fila"><span class="ch-num ${h(t.signo || '')}" data-valor="${t.valor_pct == null ? '' : t.valor_pct}">${t.valor_pct == null ? '—' : pctEs(t.valor_pct)}</span>
      <span class="ch-txt"><b>${h(t.texto)}</b><small>${h(t.base || '')}</small></span></div>
    ${t.confianza ? `<div class="ch-conf">Confianza ${h(t.confianza)} · ${h(t.metrica || '')}</div>` : ''}</div>`;
  else x += `<div class="card crec-hero" id="m-crec"><div class="ch-et">Contra tu propia historia</div><div class="ch-txt"><b>Todavía no hay historia suficiente para comparar</b><small>Sale sola cuando la laptop junte 2 semanas de lecturas.</small></div></div>`;
  // 2. La curva con «Empezamos», la proyección y una marca por cada mejora
  const svg = curvaSVG(cv, c.empezamos, op.ancho);
  if (svg) {
    const sec = cv.secundaria && (cv.secundaria.puntos || []).length >= 2 ? cv.secundaria : null;
    x += `<h2>Tu curva</h2><div class="card crec-curva" id="m-curva"><div class="cc-tit">${h(cv.metrica ? cv.metrica.charAt(0).toUpperCase() + cv.metrica.slice(1) : '')}</div>${svg}
      <div class="cc-ley"><span><i class="l-real"></i>real</span>${(cv.proyeccion || []).length ? '<span><i class="l-proy"></i>si seguimos así</span>' : ''}${[...new Set((cv.marcas || []).map(m => m.tipo))].map(k => `<span><i class="l-m" style="background:${TIPO_COLOR[k] || '#b9a8ff'}"></i>${h(k)}</span>`).join('')}</div>
      <div class="cc-nota" id="cc-nota">${(cv.marcas || []).length ? 'Toca una marca para ver qué mejoramos ese día.' : 'Las marcas aparecen sobre la curva con cada mejora que anote Alción.'}</div>
      ${sec ? `<div class="cc-sec">Seguidores nuevos por semana: ${sec.puntos.slice(-4).map(p => `<b>${Number(p.valor).toLocaleString('es')}</b> <small>(${h(fechaCrec(p.fecha))})</small>`).join(' → ')}</div>` : ''}</div>`;
  }
  // 3. El resumen de Alción en 3 líneas
  if ((c.resumen || []).length) x += `<div class="card crec-res" id="m-resumen"><div class="ch-et">✦ Alción, en 3 líneas</div>${c.resumen.slice(0, 3).map(l => `<p>${h(l)}</p>`).join('')}</div>`;
  // 4. Qué nos hizo crecer: cada mejora contra su mismo formato de antes (reel con reel), con impacto y confianza
  const qn = c.que_nos_hizo_crecer || [];
  if (qn.length) x += `<h2>Qué nos hizo crecer</h2><div class="card lista-fina" id="m-que">${qn.map(m => `<div class="qn-fila"><span class="tipo-pt" style="--t:${TIPO_COLOR[m.tipo] || '#b9a8ff'}">${h(m.tipo)}</span><span class="qn-tx">${h(m.texto || '')}</span>${m.impacto_pct != null
      ? `<span class="qn-imp ${m.impacto_pct >= 0 ? 'sube' : 'baja'}"><b>${pctEs(m.impacto_pct)}</b><small>confianza ${h(m.confianza || 'baja')}</small></span>`
      : `<span class="qn-imp midiendo"><b>midiendo</b><small>${m.midiendo ? `${m.midiendo} pieza${m.midiendo === 1 ? '' : 's'} por cumplir 7 días` : 'faltan piezas'}</small></span>`}</div>`).join('')}
    <div class="qn-pie">Cada pieza se compara con las de su mismo formato antes de empezar, a los 7 días de publicada.</div></div>`;
  // 5. Dónde estamos más fuertes
  if ((c.fuertes || []).length) x += `<h2>Dónde estamos más fuertes</h2><div class="card lista-fina" id="m-fuertes">${c.fuertes.map(f => `<div class="fu-fila"><span class="fu-ic">★</span><span>${h(f.texto)}</span></div>`).join('')}</div>`;
  // 6. Cómo nos trató el algoritmo, pieza por pieza
  const al = c.algoritmo || [];
  if (al.length) {
    const fila = a => `<${a.enlace ? `a href="${h(a.enlace)}" target="_blank" rel="noopener"` : 'div'} class="alg-fila ${h(a.veredicto || '')}"><span class="alg-ic">${ALG_ICONO[a.veredicto] || '·'}</span><span class="alg-t"><b>${h(a.pieza || 'Pieza')}</b><small>${h([a.formato, a.red, fechaCrec(a.fecha)].filter(Boolean).join(' · '))}</small><span>${h(a.texto || '')}${a.confianza ? ` <i>· confianza ${h(a.confianza)}</i>` : ''}</span></span></${a.enlace ? 'a' : 'div'}>`;
    x += `<h2>Cómo nos trató el algoritmo</h2><div class="card lista-fina" id="m-algoritmo">${al.slice(0, 4).map(fila).join('')}${al.length > 4 ? `<details class="alg-mas"><summary>Ver ${al.length - 4} más</summary>${al.slice(4).map(fila).join('')}</details>` : ''}</div>`;
  }
  if ((c.sin_dato || []).length) x += `<div class="crec-sin">${c.sin_dato.map(s => `<p>ⓘ ${h(s)}</p>`).join('')}</div>`;
  return x;
}

// 2.1 (E4): la huella de la curva (última semana y su valor). Cambia solo cuando llega una semana nueva, no cada día:
// con ella la voz dice «Tu crecimiento se actualizó» solo ese día (Guia.crecimientoActualizado).
function huellaCrecimiento(c) {
  const p = c && c.curva && c.curva.puntos, u = p && p.length ? p[p.length - 1] : null;
  return u ? u.fecha + '·' + u.valor : null;
}
function animarCrecimiento(raiz) {
  const curva = raiz.querySelector('#m-curva');
  if (curva) curva.addEventListener('click', e => {
    const g = e.target.closest && e.target.closest('.cc-m'); if (!g) return;
    const m = g.dataset;
    curva.querySelectorAll('.cc-m.on').forEach(z => z.classList.remove('on')); g.classList.add('on');
    curva.querySelector('#cc-nota').innerHTML = `<b style="color:${TIPO_COLOR[m.tipo] || 'var(--violeta)'}">${h(m.tipo)}</b> · ${h(fechaCrec(m.fecha))} · ${h(m.texto || '')}${m.pieza ? ` <span class="muted">(${h(m.pieza)})</span>` : ''}`;
  });
  if (!conMovimiento()) return;
  const svg = raiz.querySelector('svg.cc'); if (svg) svg.classList.add('anima');
  const n = raiz.querySelector('.ch-num'), v = n && parseFloat(n.dataset.valor);
  if (n && isFinite(v) && v !== 0) {
    const t0 = performance.now(), dur = 900;
    const paso = ahora => { const k = Math.min(1, (ahora - t0) / dur), e = 1 - Math.pow(1 - k, 3); n.textContent = pctEs(Math.round(v * e * 10) / 10); if (k < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }
}
