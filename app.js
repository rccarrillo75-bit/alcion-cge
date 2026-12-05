// CGE 2.0-M · app del teléfono. Teléfono → nube (Supabase) → laptop (CGE ejecuta con Alción) → aprobar aquí.
// Aquí NO hay claves: solo la clave publicable (pública por diseño) y la sesión del propietario. La seguridad está en
// las reglas por filas del proyecto: solo las dos cuentas de la lista pueden leer o escribir.
'use strict';
const CFG = { url: 'https://bpfguyblnughopmrfyqn.supabase.co', clave: 'sb_publishable_mhAAtqKjpYlHtBlwETIzUw_YCixU7r5' };
const sb = supabase.createClient(CFG.url, CFG.clave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
const CAP = window.Capacitor;
const P = (CAP && CAP.Plugins) || {};
const NATIVO = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { negocios: [], negocio: localStorage.getItem('negocio') || '', vista: 'inicio', usuario: null, canal: null, porVoz: false };

function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 3200); }
function hace(f) {
  if (!f) return ''; const s = (Date.now() - new Date(f).getTime()) / 1000;
  if (s < 60) return 'hace un momento'; if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`; return new Date(f).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}
const nombreNegocio = id => (S.negocios.find(n => n.id === id) || {}).nombre || id;
const num = v => v == null ? '—' : Number(v).toLocaleString('es');

// ---------- Entrar ----------
async function iniciar() {
  const { data } = await sb.auth.getSession();
  if (data.session) return abrir(data.session.user);
  $('#entrar').hidden = false;
}
$('#f-entrar').onsubmit = async e => {
  e.preventDefault(); $('#e-entrar').textContent = '';
  const { data, error } = await sb.auth.signInWithPassword({ email: $('#correo').value.trim(), password: $('#clave').value });
  if (error) { $('#e-entrar').textContent = 'No se pudo entrar: revisa el correo y la contraseña.'; return; }
  $('#entrar').hidden = true; abrir(data.user);
};

async function abrir(usuario) {
  S.usuario = usuario; $('#app').hidden = false;
  await cargarNegocios(); escucharCambios(); pedirPermisoAvisos(); revisarCompartido();
  mostrar(S.vista); estadoLaptop(); insignia(); revisarVersion(); setTimeout(iniciarGuia, 900); setInterval(() => { estadoLaptop(); insignia(); }, 30000);
  setInterval(revisarVersion, 6 * 3600 * 1000);
}

async function cargarNegocios() {
  const { data } = await sb.from('negocios').select('id,nombre').order('orden');
  S.negocios = data || [];
  if (!S.negocios.find(n => n.id === S.negocio)) S.negocio = (S.negocios[0] || {}).id || '';
  $('#negocio').innerHTML = (S.negocios.map(n => `<option value="${h(n.id)}">${h(n.nombre)}</option>`).join('') || '<option value="">Sin negocios todavía</option>')
    + '<option value="__nuevo">＋ Nuevo cliente…</option>';
  $('#negocio').value = S.negocio;
}
$('#negocio').onchange = e => {
  if (e.target.value === '__nuevo') { e.target.value = S.negocio; return nuevoCliente(); }
  S.negocio = e.target.value; localStorage.setItem('negocio', S.negocio); mostrar(S.vista);
};

// ---------- Nuevo cliente (2.0.9): 4 pasos cortos; la laptop arma carpetas, brief y criterios ----------
function nuevoCliente() {
  const d = $('#d-alta'), A = { redes: ['Instagram', 'Facebook'], logo: 'no_se' };
  const REDES = ['Instagram', 'Facebook', 'TikTok', 'YouTube', 'Threads', 'Google'];
  const PASOS = [
    () => `<label>Nombre del negocio</label><input id="a-nombre" value="${h(A.nombre || '')}" placeholder="Ej.: Óptica Vista Clara">
      <label>¿Qué vende?</label><div class="orden"><textarea id="a-vende" rows="2" placeholder="Ej.: lentes y exámenes de la vista">${h(A.vende || '')}</textarea><button class="mic" data-mic="a-vende">🎙</button></div>`,
    () => `<label>¿A quién le vende?</label><div class="orden"><textarea id="a-publico" rows="2" placeholder="Ej.: familias y adultos mayores">${h(A.publico || '')}</textarea><button class="mic" data-mic="a-publico">🎙</button></div>
      <label>¿Dónde está su público?</label><input id="a-lugar" value="${h(A.lugar || '')}" placeholder="Ej.: Caracas, Venezuela · Florida, EE. UU.">`,
    () => `<label>Enlace de su web o red principal</label><input id="a-enlace" type="url" value="${h(A.enlace || 'https://')}" placeholder="https://instagram.com/…">
      <label>Redes que usa</label><div class="chips">${REDES.map(r => `<button class="ghost${A.redes.includes(r) ? ' on' : ''}" data-red="${r}">${r}</button>`).join('')}</div>`,
    () => `<label>¿Tiene logo e identidad visual?</label><div class="chips">${[['si', 'Sí'], ['no', 'No'], ['no_se', 'No sé']].map(([k, t]) => `<button class="ghost${A.logo === k ? ' on' : ''}" data-logo="${k}">${t}</button>`).join('')}</div>
      <label>Algo más que deba saber Alción (opcional)</label><div class="orden"><textarea id="a-nota" rows="2" placeholder="Ej.: ya es cliente, la carpeta se llama…; el dueño sale en los videos">${h(A.nota || '')}</textarea><button class="mic" data-mic="a-nota">🎙</button></div>`];
  let paso = 0;
  const leer = () => ['nombre', 'vende', 'publico', 'lugar', 'enlace', 'nota'].forEach(k => { const e = $('#a-' + k); if (e) A[k] = e.value.trim(); });
  const valida = () => {
    if (paso === 0 && (!A.nombre || A.nombre.length < 2 || !A.vende)) return 'Escribe el nombre y qué vende.';
    if (paso === 1 && (!A.publico || !A.lugar)) return 'Escribe a quién le vende y dónde está su público.';
    if (paso === 2 && !/^https:\/\/\S+\.\S+/.test(A.enlace || '')) return 'Pon un enlace que empiece por https:// (su Instagram sirve).';
    return '';
  };
  const pintar = () => {
    d.innerHTML = `<h2>Nuevo cliente</h2><div class="muted peq">Paso ${paso + 1} de ${PASOS.length} · la laptop arma su carpeta, el brief y los criterios de contenido</div>
      <div class="pasos">${PASOS.map((_, i) => `<span class="${i <= paso ? 'on' : ''}"></span>`).join('')}</div>${PASOS[paso]()}
      <div class="fila" style="margin-top:14px"><button class="ghost" id="a-atras">${paso ? 'Atrás' : 'Cancelar'}</button><button class="btn" id="a-sig">${paso === PASOS.length - 1 ? 'Crear cliente' : 'Siguiente'}</button></div>`;
    d.querySelectorAll('[data-mic]').forEach(b => b.onclick = () => dictar($('#' + b.dataset.mic), b));
    d.querySelectorAll('[data-red]').forEach(b => b.onclick = () => { const r = b.dataset.red; A.redes = A.redes.includes(r) ? A.redes.filter(x => x !== r) : A.redes.concat(r); b.classList.toggle('on'); });
    d.querySelectorAll('[data-logo]').forEach(b => b.onclick = () => { A.logo = b.dataset.logo; d.querySelectorAll('[data-logo]').forEach(x => x.classList.toggle('on', x === b)); });
    $('#a-atras').onclick = () => { leer(); if (!paso) return d.close(); paso--; pintar(); };
    $('#a-sig').onclick = async () => {
      leer(); const err = valida(); if (err) return toast(err);
      if (paso < PASOS.length - 1) { paso++; return pintar(); }
      const b = $('#a-sig'); b.disabled = true; b.textContent = 'Enviando…';
      const { data, error } = await sb.from('altas').insert({ datos: A }).select().single();
      if (error) { b.disabled = false; b.textContent = 'Crear cliente'; return toast('No se pudo enviar: ' + error.message); }
      S.altaPendiente = data.id; d.close();
      toast(S.laptopViva ? 'Listo: la laptop está creando la carpeta y el brief. Te aviso al terminar.' : 'Guardado: se crea cuando prendas la laptop.');
    };
  };
  pintar(); d.showModal();
}

async function estadoLaptop() {
  const { data } = await sb.from('equipos').select('*').eq('id', 'laptop').maybeSingle();
  const e = $('#laptop');
  if (!data) { e.textContent = 'Laptop sin conectar'; e.className = 'chip warn'; return; }
  const viva = (Date.now() - new Date(data.ultima_senal).getTime()) < 120000;
  e.textContent = viva ? (data.estado === 'trabajando' ? 'Laptop trabajando' : 'Laptop lista') : 'Laptop apagada';
  e.className = 'chip ' + (viva ? 'ok' : 'warn');
  e.title = viva ? (data.detalle || '') : `Última señal ${hace(data.ultima_senal)}. Tus órdenes esperan y se hacen al prenderla.`;
  S.laptopViva = viva; S.equipo = data;
  const b = data.bateria || {}, u = data.uso || {}, c = u.cinco_horas || {}, w = u.semanal || {};
  const partes = [];
  if (b.porcentaje != null) partes.push(`<span class="${b.porcentaje <= 20 && !b.cargando ? 'bad' : ''}">🔋 ${b.porcentaje} %${b.cargando ? ' ⚡' : (b.minutos ? ` · ${Math.floor(b.minutos / 60)} h ${b.minutos % 60} min` : '')}</span>`);
  if (c.uso != null) partes.push(`<span class="${c.uso >= 60 ? 'warn' : ''}">Sesión 5 h: ${c.uso} %${c.renueva ? ' · renueva ' + new Date(c.renueva * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : ''}</span>`);
  if (w.uso != null) partes.push(`<span class="${w.uso >= 85 ? 'warn' : ''}">Semana: ${w.uso} %</span>`);
  const edadUso = u.fecha ? (Date.now() - new Date(u.fecha).getTime()) / 60000 : null;
  if (partes.length && edadUso != null) partes.push(`<span class="muted">uso medido ${hace(u.fecha)}</span>`);
  $('#estado-laptop').innerHTML = viva ? partes.join(' · ') : `<span class="warn">Laptop apagada desde ${hace(data.ultima_senal)}${b.porcentaje != null ? ` (tenía ${b.porcentaje} % de batería${b.cargando ? ', enchufada' : ''})` : ''}. Tus órdenes esperan.</span>`;
}

// ---------- Navegación ----------
document.querySelectorAll('nav button').forEach(b => b.onclick = () => mostrar(b.dataset.v));
$('#b-ajustes').onclick = () => mostrar('ajustes');   // 2.0.11: tuerca siempre a mano
function mostrar(v) {
  S.vista = v; document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  ({ inicio: vInicio, ordenes: vOrdenes, metricas: vMetricas, bandeja: vBandeja, capturar: vCapturar, ajustes: vAjustes }[v] || vInicio)();
}

// ---------- Hoy: orden + lo que espera tu sí ----------
function cajaOrden() {
  return `<div class="card"><div class="orden"><textarea id="o-texto" rows="2" placeholder="Dile a Alción: «haz…», «corrige…»"></textarea>
    <button class="mic" id="o-mic" aria-label="Dictar">🎙</button></div>
    <div class="fila" style="margin-top:8px"><span class="muted peq" id="o-para">Para ${h(nombreNegocio(S.negocio))}</span><button class="btn" id="o-enviar" style="flex:none">Enviar</button></div></div>`;
}
function activarOrden(despues) {
  $('#o-mic').onclick = () => dictar($('#o-texto'), $('#o-mic'));
  $('#o-texto').oninput = () => { if (!$('#o-texto').value) S.porVoz = false; };
  $('#o-enviar').onclick = async () => {
    const texto = $('#o-texto').value.trim(); if (!texto) return toast('Escribe o dicta la orden.');
    if (!S.negocio) return toast('Elige un negocio arriba.');
    $('#o-enviar').disabled = true;
    const { error } = await sb.from('ordenes').insert({ negocio: S.negocio, texto, origen: S.porVoz ? 'voz' : 'texto', creado_por: S.usuario.id });
    $('#o-enviar').disabled = false;
    if (error) return toast('No se envió: ' + error.message);
    $('#o-texto').value = ''; S.porVoz = false;
    toast(S.laptopViva ? 'Enviada: la laptop la toma en segundos.' : 'Enviada: la laptop la hará al prenderse.');
    despues && despues();
  };
}

async function vInicio() {
  const m = $('#vista');
  m.innerHTML = cajaOrden() + '<div id="i-espera"><p class="vacio">Cargando…</p></div>';
  activarOrden(vInicio);
  const [ap, rs, oc, pr] = await Promise.all([
    sb.from('aprobaciones').select('*').eq('estado', 'esperando').order('creada', { ascending: false }),
    sb.from('resultados').select('*').eq('estado', 'por_aprobar').order('creado', { ascending: false }).limit(20),
    sb.from('ordenes').select('*').in('estado', ['nueva', 'en_cola', 'en_curso']).order('creada', { ascending: true }),
    sb.from('propuestas').select('*').eq('estado', 'por_decidir').eq('negocio', S.negocio).order('creado', { ascending: false }).limit(12)]);
  let html = '';
  if ((ap.data || []).length) html += '<h2>Alción pide tu sí</h2>' + ap.data.map(tarjetaPermiso).join('');
  if ((oc.data || []).length) html += '<h2>Trabajando y en cola</h2>' + oc.data.map(tarjetaOrden).join('');
  html += '<h2>Para validar</h2>' + ((rs.data || []).length ? (await Promise.all(rs.data.map(tarjetaResultado))).join('') : '<p class="vacio">Nada por validar. Cuando Alción termine algo, aparece aquí con su vista previa.</p>');
  if ((pr.data || []).length) html += `<h2>Alción propone · tú decides</h2><p class="muted peq">«Me gusta» la convierte en encargo para producir; no publica nada.</p>` + pr.data.map(tarjetaPropuesta).join('');
  html += `<div class="fila" style="margin-top:14px"><button class="ghost" id="i-ajustes">Ajustes de la app</button></div>`;
  if (!$('#i-espera')) return;               // cambiaste de pantalla mientras cargaba
  $('#i-espera').innerHTML = html;
  $('#i-ajustes').onclick = () => mostrar('ajustes');
  activarDecisiones();
}

const INFO_ESTRELLAS = '✦ Alción lo entendió y lo tiene en su lista · ✦✦ hecho y aprobado, falta programar · ✦✦✦ programado: completo.';
function estrellas(n) { return `<span class="estrellas" title="${INFO_ESTRELLAS}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">✦</i>`).join('')}</span>`; }
function tituloCorto(t) {
  const m = String(t || '').match(/^(?:Corrige|El propietario aprobó la pieza)\s+«([^»]{3,100})»/);
  if (m) return m[1];
  const w = String(t || '').trim().split(/\s+/); return w.slice(0, 7).join(' ') + (w.length > 7 ? '…' : '');
}
function colorHilo(k) { let x = 0; for (const c of String(k)) x = (x * 31 + c.charCodeAt(0)) % 360; return `hsl(${x} 55% 62%)`; }
function tarjetaOrden(o) {
  const estado = o.estado === 'en_curso' ? `<span class="ok">Trabajando:</span> ${h(o.paso || 'Alción trabaja')}`
    : o.estado === 'en_cola' ? `<span class="warn">En cola:</span> ${h(o.motivo || 'espera su turno')}`
      : (S.laptopViva ? 'Recibida: la laptop la ordena por prioridad en segundos' : 'Espera a que prendas la laptop');
  return `<div class="card hilo-card" style="--c:${colorHilo(o.hilo || o.id)}">${o.titulo ? `<div class="hilo-tit">${estrellas(o.etapa || 0)}<span>${h(o.titulo)}</span></div>` : ''}<div class="tit">${h(o.texto.slice(0, 220))}</div>
    <div class="muted peq">${h(nombreNegocio(o.negocio))} · ${o.tipo === 'produccion' ? 'producción' : o.tipo === 'rapida' ? 'consulta rápida' : ''}${o.urgente ? ' · urgente' : ''} · ${hace(o.creada)}</div>
    <div class="peq" style="margin-top:6px">${estado}</div>
    ${o.estado === 'en_cola' && !o.urgente ? `<div class="fila" style="margin-top:8px"><button class="ghost" data-cancelar="${o.id}">Cancelar</button><button class="btn" data-ahora="${o.id}">Hacer ahora</button></div>` : ''}</div>`;
}

function tarjetaPropuesta(p) {
  return `<div class="card"><div class="tit">${h(p.titulo)}</div>
    <div class="muted peq">${h([p.formato, p.red, p.fecha_sugerida].filter(Boolean).join(' · '))}</div>
    ${p.gancho ? `<div style="margin-top:6px">«${h(p.gancho)}»</div>` : ''}
    ${p.idea ? `<div class="peq" style="margin-top:4px">${h(p.idea)}</div>` : ''}
    ${p.efemeride ? `<div class="muted peq">🎄 ${h(p.efemeride)}</div>` : ''}
    ${p.por_que ? `<div class="muted peq">Por qué: ${h(p.por_que)}</div>` : ''}
    <div class="fila" style="margin-top:8px"><button class="ghost" data-prop="${h(p.id)}" data-d="no">No</button><button class="ghost" data-prop="${h(p.id)}" data-d="cambiar">Cambiar</button><button class="btn" data-prop="${h(p.id)}" data-d="me_gusta">Me gusta</button></div></div>`;
}

function tarjetaPermiso(a) {
  const cmd = a.detalle || '';
  return `<div class="card permiso"><div class="peq muted">${h(nombreNegocio(a.negocio))} · ${hace(a.creada)}</div>
    <div class="tit" style="margin-top:2px">${h(a.que_hace || a.titulo)}</div>
    <div class="peq"><span class="warn">Pide tu sí porque es:</span> ${h(a.categoria || '')}</div>
    ${cmd ? `<details class="peq" style="margin-top:6px"><summary class="muted">Ver exactamente qué va a hacer</summary><div style="white-space:pre-wrap;word-break:break-all;margin-top:6px">${h(cmd).slice(0, 1200)}</div></details>` : ''}
    <div class="fila" style="margin-top:10px"><button class="ghost" data-permiso="${a.id}" data-si="0">No</button><button class="ghost" data-responder="${a.id}">Responder</button><button class="btn" data-permiso="${a.id}" data-si="1">Sí</button></div></div>`;
}

async function vistaArchivos(archivos) {
  const subidos = (archivos || []).filter(a => a.subido);
  const urls = await Promise.all(subidos.map(async a => {
    const { data } = await sb.storage.from('vistas').createSignedUrl(a.ruta, 3600); return { ...a, url: data && data.signedUrl };
  }));
  const imgs = urls.filter(a => (a.tipo || '').startsWith('image/'));
  let html = '';
  if (imgs.length > 1) html += `<div class="carrusel">${imgs.map(a => `<img src="${h(a.url)}" alt="${h(a.nombre)}">`).join('')}</div>`;
  else if (imgs.length) html += `<img class="media" src="${h(imgs[0].url)}" alt="${h(imgs[0].nombre)}">`;
  for (const a of urls) {
    const t = a.tipo || '';
    if (t.startsWith('video/')) html += `<video class="media" src="${h(a.url)}" controls playsinline preload="metadata"></video>`;
    else if (t.startsWith('audio/')) html += `<audio src="${h(a.url)}" controls style="width:100%"></audio>`;
    else if (!t.startsWith('image/')) html += `<div class="peq"><a href="${h(a.url)}" target="_blank" style="color:var(--acc)">Abrir ${h(a.nombre)}</a></div>`;
  }
  const faltan = (archivos || []).filter(a => !a.subido);
  if (faltan.length) html += `<div class="muted peq">${faltan.map(a => `${h(a.nombre)} (${h(a.motivo)}, está en la laptop)`).join(' · ')}</div>`;
  return html;
}

async function tarjetaResultado(r) {
  return `<div class="card"><div class="tit">${h(r.titulo)}</div><div class="muted peq">${h(nombreNegocio(r.negocio))} · ${h(r.tipo)} · ${hace(r.creado)}</div>
    ${r.detalle ? `<div class="peq" style="margin-top:6px;white-space:pre-wrap">${h(r.detalle)}</div>` : ''}
    ${await vistaArchivos(r.archivos)}
    <div class="fila" style="margin-top:8px"><button class="ghost" data-res="${r.id}" data-d="no">No</button><button class="ghost" data-res="${r.id}" data-d="cambiar">Cambiar</button><button class="btn" data-res="${r.id}" data-d="me_gusta">Me gusta</button></div></div>`;
}

function activarDecisiones() {
  document.querySelectorAll('[data-responder]').forEach(b => b.onclick = async () => {
    const nota = prompt('Escríbele a Alción qué quieres en vez de eso (por ejemplo: «busca las fotos de noviembre, cuando se operó los dientes»):');
    if (!nota) return;
    const { data, error } = await sb.from('aprobaciones').update({ estado: 'rechazada', nota, respondida: new Date().toISOString(), quien: 'teléfono' })
      .eq('id', b.dataset.responder).eq('estado', 'esperando').select();
    if (error) return toast(error.message);
    toast(data.length ? 'Listo: Alción lo hace como le dijiste.' : 'Esa solicitud ya no estaba esperando.'); mostrar(S.vista);
  });
  document.querySelectorAll('[data-ahora]').forEach(b => b.onclick = async () => {
    await sb.from('ordenes').update({ urgente: true, motivo: 'Pediste hacerla ahora: va primero.' }).eq('id', b.dataset.ahora);
    toast('Va primero. Si tu sesión de 5 horas está al límite, igual espera a que se renueve.'); mostrar(S.vista);
  });
  document.querySelectorAll('[data-cancelar]').forEach(b => b.onclick = async () => {
    await sb.from('ordenes').update({ estado: 'cancelada' }).eq('id', b.dataset.cancelar).in('estado', ['nueva', 'en_cola']); mostrar(S.vista);
  });
  document.querySelectorAll('[data-prop]').forEach(b => b.onclick = async () => {
    let nota = null;
    if (b.dataset.d === 'cambiar') { nota = prompt('¿Qué le cambiarías?'); if (!nota) return; }
    const { error } = await sb.from('propuestas').update({ estado: b.dataset.d, nota, decidido: new Date().toISOString() }).eq('id', b.dataset.prop).eq('estado', 'por_decidir');
    if (error) return toast(error.message);
    toast({ me_gusta: 'Quedó como encargo. No se publica nada sin tu sí.', cambiar: 'Alción la rehace.', no: 'Descartada.' }[b.dataset.d]); mostrar(S.vista);
  });
  document.querySelectorAll('[data-permiso]').forEach(b => b.onclick = async () => {
    const si = b.dataset.si === '1';
    if (si && !confirm('¿Apruebas que Alción lo haga?')) return;
    const { data, error } = await sb.from('aprobaciones').update({ estado: si ? 'aprobada' : 'rechazada', respondida: new Date().toISOString(), quien: 'teléfono' })
      .eq('id', b.dataset.permiso).eq('estado', 'esperando').select();
    if (error) return toast(error.message);
    toast(!data.length ? 'Esa solicitud ya no estaba esperando.' : si ? 'Aprobado: Alción sigue.' : 'Rechazado: Alción no lo hará.');
    vInicio();
  });
  document.querySelectorAll('[data-res]').forEach(b => b.onclick = async () => {
    let comentario = null;
    if (b.dataset.d === 'cambiar') { comentario = prompt('¿Qué cambio quieres? Alción lo corrige.'); if (!comentario) return; }
    const { error } = await sb.from('resultados').update({ estado: b.dataset.d, comentario, decidido: new Date().toISOString() }).eq('id', b.dataset.res);
    if (error) return toast(error.message);
    toast({ me_gusta: 'Aprobado. Nada se publica sin tu sí aparte.', cambiar: 'Alción lo corrige y te avisa.', no: 'Descartado.' }[b.dataset.d]);
    vInicio();
  });
}

// ---------- Órdenes (conversación por negocio) ----------
async function vOrdenes() {
  const m = $('#vista'); m.innerHTML = cajaOrden() + '<div id="o-lista"></div>'; activarOrden(vOrdenes);
  const { data } = await sb.from('ordenes').select('*').eq('negocio', S.negocio).order('creada', { ascending: false }).limit(30);
  if (!$('#o-lista')) return;
  // 2.0.9: las órdenes de un mismo tema van juntas, con su título, su color y sus estrellas
  const grupos = new Map();
  (data || []).forEach(o => { const k = o.hilo || o.id; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(o); });
  const burbuja = o => `<div class="burbuja-yo">${o.origen === 'voz' ? '🎙 ' : ''}${h(o.texto)}<div class="muted peq">${hace(o.creada)}</div></div>
    <div class="burbuja-al">${o.estado === 'lista' || o.estado === 'error' ? `<div class="respuesta">${h(o.respuesta)}</div>`
      : `<span class="muted">${o.estado === 'nueva' ? 'Recibida…' : o.estado === 'en_cola' ? '⏸ En cola: ' + h(o.motivo || '') : o.estado === 'cancelada' ? 'Cancelada' : h(o.paso || 'Alción trabaja…')}</span>
         ${['nueva', 'en_cola'].includes(o.estado) ? `<div class="fila" style="margin-top:8px"><button class="ghost" data-cancelar="${o.id}">Cancelar</button>${o.urgente ? '' : `<button class="btn" data-ahora="${o.id}">Hacer ahora</button>`}</div>` : ''}`}</div>`;
  // 2.0.11: cada tema cerrado como un chat (título, estrellas, en qué va); al tocarlo se despliega la conversación
  // 2.0.12 (pedido de Raúl): arriba lo que falta; abajo, en «Listo», lo que cerró el circuito (✦✦✦: programado, o
  // la consulta o corrección ya hecha). Un tema listo vuelve arriba si se le escribe algo nuevo.
  const etapaDe = os => Math.max(...os.map(o => Math.max(o.etapa || 0, o.estado === 'lista' ? 1 : 0)));
  const vivoDe = os => ['nueva', 'en_cola', 'en_curso'].includes(os[0].estado);
  const entradas = [...grupos.entries()];
  const listos = entradas.filter(([, os]) => etapaDe(os) >= 3 && !vivoDe(os)), abiertos = entradas.filter(e => !listos.includes(e));
  const pintar = lista => lista.map(([k, os], i) => {
    const raiz = os.find(o => o.id === k) || os[os.length - 1];
    const titulo = raiz.titulo || os.find(o => o.titulo)?.titulo || tituloCorto(raiz.texto);
    const etapa = Math.max(...os.map(o => Math.max(o.etapa || 0, o.estado === 'lista' ? 1 : 0)));
    const ult = os[0], vivo = ['nueva', 'en_cola', 'en_curso'].includes(ult.estado);
    const enQue = vivo ? (ult.estado === 'en_curso' ? 'Alción trabaja' : 'En cola') : ['Recibida', 'Entendida', 'Aprobada · falta programar', 'Programada'][etapa];
    return `<details class="hilo" style="--c:${colorHilo(k)}" ${vivo ? 'open' : ''}><summary class="hilo-tit">${estrellas(etapa)}<span>${h(titulo)}</span><small class="muted">${h(enQue)} · ${hace(ult.creada)}${os.length > 1 ? ` · ${os.length} mensajes` : ''}</small></summary>
      ${os.slice().reverse().map(burbuja).join('')}</details>`;
  }).join('');
  $('#o-lista').innerHTML = `<p class="muted peq" style="margin:4px 2px 8px">✦ entendido · ✦✦ hecho y aprobado · ✦✦✦ programado o terminado</p>`
    + (abiertos.length ? pintar(abiertos) : (entradas.length ? '<p class="vacio">Nada pendiente: todo está listo.</p>' : '<p class="vacio">Todavía no hay órdenes para este negocio.</p>'))
    + (listos.length ? `<h2 style="margin-top:22px">✔ Listo (${listos.length})</h2><div class="listos">${pintar(listos)}</div>` : '');
  activarDecisiones();
}

// ---------- Métricas ----------
async function vMetricas() {
  const m = $('#vista'); m.innerHTML = '<p class="vacio">Cargando métricas…</p>';
  const [{ data }, { data: aprob }] = await Promise.all([
    sb.from('metricas').select('*').order('fecha', { ascending: false }).limit(60),
    sb.from('ordenes').select('id,hilo,titulo,texto,etapa,negocio,creada').gte('etapa', 2).order('creada', { ascending: false }).limit(200)]);
  const ult = {}; (data || []).forEach(r => { if (!ult[r.negocio]) ult[r.negocio] = r; });
  // 2.0.11: lo aprobado que falta programar = temas cuya etapa máxima es ✦✦ (aprobado), por negocio
  const porProgramar = neg => {
    const g = new Map();
    (aprob || []).filter(o => o.negocio === neg).forEach(o => { const k = o.hilo || o.id; const x = g.get(k); if (!x || (o.etapa || 0) > x.etapa) g.set(k, { etapa: o.etapa || 0, titulo: o.titulo || (x && x.titulo) || tituloCorto(o.texto) }); else if (!x.titulo && o.titulo) x.titulo = o.titulo; });
    return [...g.values()].filter(x => x.etapa === 2);
  };
  const d = (ult[S.negocio] || {}).datos;
  const todos = Object.values(ult).map(r => r.datos);
  const suma = k => todos.reduce((a, x) => a + (Number(x[k]) || 0), 0);
  const gasto = todos.reduce((a, x) => a + ((x.meta || {}).gasto_usd || 0), 0), res = todos.reduce((a, x) => a + ((x.meta || {}).resultados || 0), 0);
  let html = `<h2>${h(nombreNegocio(S.negocio))}</h2>`;
  { // 2.0.11 · Agenda: programado y por programar, cerrada; se abre al tocarla
    const ag = (d && d.agenda) || {}, pp = porProgramar(S.negocio);
    const fecha = f => new Date(f.length > 10 ? f + 'Z' : f + 'T12:00:00Z').toLocaleString('es', { weekday: 'short', day: 'numeric', month: 'short', hour: f.length > 10 ? '2-digit' : undefined, minute: f.length > 10 ? '2-digit' : undefined });
    html += `<details class="card agenda" id="m-agenda"><summary><span class="ag-n"><b>${ag.programadas_7d != null ? ag.programadas_7d : '—'}</b><small>programadas<br>7 días</small></span>
      <span class="ag-n ${pp.length ? 'warn' : ''}"><b>${pp.length}</b><small>aprobadas sin<br>programar</small></span><span class="ag-ver">Ver ▾</span></summary>
      ${ag.falta ? `<p class="peq warn" style="margin:10px 0 0">⚠ ${h(ag.falta)}</p>` : ''}
      ${pp.length ? `<div class="ag-t">Por programar</div>${pp.map(x => `<div class="ag-i">✦✦ ${h(x.titulo)}</div>`).join('')}` : ''}
      <div class="ag-t">Programado${ag.hasta ? ` (hasta ${h(fecha(ag.hasta))})` : ''}</div>
      ${(ag.proximas || []).map(x => `<div class="ag-i"><b>${h(fecha(x.fecha))}</b> · ${h(x.redes.join(', '))}<div class="muted peq">${h(x.texto)}</div></div>`).join('') || '<div class="muted peq">Nada programado en GoHighLevel.</div>'}
      ${ag.programadas_14d != null ? `<div class="muted peq" style="margin-top:6px">${ag.programadas_14d} piezas en 14 días (cada pieza cuenta una vez aunque vaya a varias redes).</div>` : ''}</details>`;
  }
  if (!d) html += '<p class="vacio">Sin métricas todavía. La laptop las sube cuando lee GoHighLevel y Meta.</p>';
  else {
    const crec = d.crecimiento_pct != null ? `${d.crecimiento_pct > 0 ? '+' : ''}${d.crecimiento_pct}%` : `+${num(d.seguidores_nuevos)}`;
    html += `<div class="kpis">
      <div class="kpi"><span>Crecimiento</span><b>${crec}</b><span>${d.crecimiento_pct != null ? 'seguidores nuevos vs. semana anterior' : 'seguidores nuevos · ' + h(d.periodo || '')}</span></div>
      <div class="kpi"><span>Alcance y vistas</span><b>${num(d.alcance)}</b><span>${h(d.periodo || '')}</span></div>
      <div class="kpi"><span>Comentarios</span><b>${num(d.comentarios)}</b><span>${num(d.me_gusta)} me gusta</span></div>
      <div class="kpi"><span>Conversaciones</span><b>${num(d.conversaciones_30d)}</b><span>${d.conversaciones_cambio_pct != null ? (d.conversaciones_cambio_pct > 0 ? '+' : '') + d.conversaciones_cambio_pct + '% vs. mes anterior' : 'últimos 30 días'}</span></div>
      <div class="kpi"><span>Costo por resultado</span><b>${d.meta && d.meta.costo_por_resultado != null ? 'US$' + d.meta.costo_por_resultado : '—'}</b><span>${d.meta ? h(d.meta.tipo_resultado || '') + ' · ' + num(d.meta.resultados) : 'sin campañas leídas'}</span></div>
      <div class="kpi"><span>Inversión Meta</span><b>${d.meta ? 'US$' + num(d.meta.gasto_usd) : '—'}</b><span>${d.meta ? h(d.meta.desde) + ' a ' + h(d.meta.hasta) : ''}</span></div></div>`;
    const redes = Object.entries(d.por_red || {}).filter(([, v]) => v.vistas);
    const max = Math.max(1, ...redes.map(([, v]) => v.vistas));
    if (redes.length) html += '<h2>Vistas por red</h2><div class="card">' + redes.map(([r, v]) => `<div class="barra"><span class="n">${h(r)}</span><span class="b" style="width:${Math.round(v.vistas * 60 / max)}%"></span><span>${num(v.vistas)}</span></div>`).join('') + '</div>';
    const mp = d.mejor_publicacion;
    const desglose = x => x.puntaje != null ? `💬 ${num(x.comentarios)} · ♥ ${num(x.me_gusta)} · ↗ ${num(x.compartidos)}` : `${num(x.interacciones)} interacciones`;
    if (mp && (mp.por_formato || []).length) html += `<h2>Lo mejor de cada formato · 30 días</h2><div class="card">${mp.por_formato.map(x => `<div class="ag-i"><b>Mejor ${h(x.formato.toLowerCase())}</b> · ${h(x.red)} · ${h(x.fecha)}<div class="peq">${h(x.texto.slice(0, 110))}</div><div class="muted peq">${desglose(x)} · entre ${num(x.comparadas)} de su tipo</div></div>`).join('')}
      <details class="peq" style="margin-top:8px"><summary class="muted">Cómo se elige · la mejor de cada red</summary><p class="muted" style="margin:6px 0">${h(mp.criterio)}</p>
        ${(mp.por_red || []).map(x => `<div class="ag-i"><b>${h(x.red)}</b>${x.formato ? ' · ' + h(x.formato) : ''} · ${desglose(x)}<div class="muted">${h(x.texto.slice(0, 90))}</div></div>`).join('')}
        ${(mp.sin_datos || []).length ? `<p class="muted" style="margin:6px 0 0">GoHighLevel no informa interacciones de ${h(mp.sin_datos.join(', '))}: sus comentarios no entran en la comparación.</p>` : ''}</details></div>`;
    else if (mp) html += `<h2>Mejor publicación · 30 días</h2><div class="card"><div class="peq">${h(mp.texto)}</div><div class="muted peq">${h(mp.red)} · ${h(mp.fecha)} · ${desglose(mp)}</div></div>`;
    if ((d.sugerencias || []).length) html += `<h2>Optimizaciones sugeridas</h2><div class="card">${d.sugerencias.map(s => `<div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)"><span style="font-size:20px">${{ conectar: '🔗', publicar: '📅', repartir: '⚖️', probar: '🌱', medir: '📊' }[s.tipo] || '💡'}</span><span>${h(s.texto)}</span></div>`).join('')}
      <div class="fila" style="margin-top:10px"><button class="ghost" id="m-sug">Que Alción me ayude con esto</button></div></div>`;
    html += `<p class="muted peq">Fuentes: ${h((d.fuentes || []).join(' · '))}. Actualizado ${hace(ult[S.negocio].actualizado)}.</p>`;
  }
  html += `<h2>Toda la agencia</h2><div class="kpis">
    <div class="kpi"><span>Seguidores nuevos</span><b>${num(suma('seguidores_nuevos'))}</b><span>${todos.length} negocios</span></div>
    <div class="kpi"><span>Alcance y vistas</span><b>${num(suma('alcance'))}</b><span>últimos 7 días</span></div>
    <div class="kpi"><span>Conversaciones</span><b>${num(suma('conversaciones_30d'))}</b><span>30 días</span></div>
    <div class="kpi"><span>Costo por resultado</span><b>${res ? 'US$' + (gasto / res).toFixed(2) : '—'}</b><span>US$${num(Math.round(gasto))} invertidos</span></div></div>`;
  m.innerHTML = html;
  const bs = $('#m-sug');
  if (bs) bs.onclick = async () => {
    const lista = (d.sugerencias || []).map(s => '- ' + s.texto).join('\n');
    const { error } = await sb.from('ordenes').insert({ negocio: S.negocio, origen: 'texto', creado_por: S.usuario.id,
      texto: `Revisa estas optimizaciones sugeridas para mejores resultados y dime en pocas líneas cuál conviene primero, qué haces tú y qué tengo que hacer yo (por ejemplo, conectar o iniciar sesión en alguna red). No publiques ni conectes nada sin mi sí.\n${lista}` });
    toast(error ? error.message : 'Enviado a Alción: te responde en Órdenes.');
  };
}

// ---------- Bandeja de comentarios y mensajes ----------
async function vBandeja() {
  const m = $('#vista'); m.innerHTML = '<p class="vacio">Cargando…</p>';
  const [com, ap, hr, hs, ho] = await Promise.all([
    sb.from('comentarios').select('*').eq('negocio', S.negocio).in('estado', ['nuevo', 'aprobada', 'error']).order('publicado', { ascending: false }).limit(40),
    sb.from('aprobaciones').select('*').eq('estado', 'esperando').order('creada', { ascending: false }),
    sb.from('aprobaciones').select('id,negocio,que_hace,titulo,estado,respondida,quien,nota').neq('estado', 'esperando').order('respondida', { ascending: false }).limit(15),
    sb.from('resultados').select('id,negocio,titulo,estado,decidido,creado').order('creado', { ascending: false }).limit(15),
    sb.from('ordenes').select('id,negocio,texto,titulo,respuesta,estado,terminada,creada').order('creada', { ascending: false }).limit(60)]);
  // 2.0.12 (pedido de Raúl): después de «Sí», saber en qué terminó. El permiso se pidió dentro de la orden que Alción
  // estaba haciendo en ese negocio a esa hora; su estado dice si la tarea se terminó.
  const finDe = a => {
    const t = new Date(a.respondida).getTime();
    const o = (ho.data || []).filter(o => o.negocio === a.negocio && new Date(o.creada).getTime() <= t && (!o.terminada || new Date(o.terminada).getTime() >= t - 60000))
      .sort((x, y) => new Date(y.creada) - new Date(x.creada))[0];
    if (!o) return null;
    if (o.estado === 'lista') return `✔ Tarea terminada: ${(o.titulo || o.respuesta || o.texto || '').split('**').join('').slice(0, 110)}`;
    if (o.estado === 'error') return `⚠️ La tarea no se pudo terminar: ${(o.respuesta || '').slice(0, 110)}`;
    if (o.estado === 'cancelada') return '· La tarea se canceló';
    return '⏳ Alción sigue con la tarea…';
  };
  const hist = [
    ...(hr.data || []).map(a => ({ f: a.respondida, t: `${{ aprobada: '✅ Aprobaste', rechazada: a.nota ? '💬 Respondiste' : '⛔ Rechazaste', vencida: '⌛ Sin respuesta', cancelada: '· Cancelada' }[a.estado] || a.estado}: ${a.que_hace || a.titulo}${a.nota ? ` («${a.nota}»)` : ''}`, n: a.negocio, fin: a.estado === 'aprobada' ? finDe(a) : null })),
    ...(hs.data || []).map(r => ({ f: r.decidido || r.creado, t: `${{ por_aprobar: '🖼️ Para validar', me_gusta: '👍 Te gustó', cambiar: '✏️ Pediste cambios', no: '👎 Descartaste' }[r.estado]}: ${r.titulo}`, n: r.negocio })),
    ...(ho.data || []).filter(o => ['lista', 'error', 'cancelada'].includes(o.estado)).slice(0, 15).map(o => ({ f: o.terminada || o.creada, t: `${{ lista: '✔️ Orden lista', error: '⚠️ No se pudo', cancelada: '· Cancelaste' }[o.estado]}: ${o.texto.slice(0, 90)}`, n: o.negocio }))]
    .filter(x => x.f).sort((a, b) => new Date(b.f) - new Date(a.f)).slice(0, 30);
  const data = com.data;
  m.innerHTML = `<h2>Alción te pide (${(ap.data || []).length})</h2>` + ((ap.data || []).map(tarjetaPermiso).join('') || '<p class="vacio">Nada esperando tu sí.</p>')
    + (() => {   // 2.0.8: solo los 3 últimos a la vista; el resto, plegado (pedido de Raúl)
      const fila = x => `<div class="peq" style="padding:6px 0;border-bottom:1px solid var(--line)">${h(x.t)}${x.fin ? `<div class="${x.fin.startsWith('⚠') ? 'warn' : x.fin.startsWith('✔') ? 'ok' : 'muted'}">${h(x.fin)}</div>` : ''}<div class="muted">${h(nombreNegocio(x.n))} · ${hace(x.f)}</div></div>`;
      if (!hist.length) return `<h2>Historial</h2><div class="card"><span class="muted">Sin movimientos todavía.</span></div>`;
      return `<h2>Historial</h2><div class="card">${hist.slice(0, 3).map(fila).join('')}${hist.length > 3
        ? `<details class="plegado"><summary>Ver todo el historial (${hist.length - 3} más)</summary>${hist.slice(3).map(fila).join('')}</details>` : ''}</div>`;
    })()
    + `<h2>Comentarios y mensajes de ${h(nombreNegocio(S.negocio))}</h2>` + ((data || []).map(c => `<div class="card"><div class="tit">${h(c.autor || 'Alguien')} <span class="muted peq">· ${h(c.red || '')} · ${hace(c.publicado)}</span></div>
    <div>${h(c.texto)}</div>${c.enlace ? `<div class="peq"><a href="${h(c.enlace)}" target="_blank" style="color:var(--acc)">Ver publicación</a></div>` : ''}
    ${c.estado === 'aprobada' ? `<div class="muted peq" style="margin-top:6px">Respuesta aprobada: «${h(c.respuesta)}». Se envía desde la laptop.</div>` :
      `<textarea rows="2" id="r-${h(c.id)}" style="margin-top:8px">${h(c.respuesta_sugerida || '')}</textarea>
      <div class="fila" style="margin-top:6px"><button class="ghost" data-ign="${h(c.id)}">Ignorar</button><button class="btn" data-resp="${h(c.id)}">Aprobar respuesta</button></div>`}</div>`).join('')
    || '<p class="vacio">Todavía no llegan comentarios aquí: la lectura de comentarios de GoHighLevel y Meta es la próxima entrega. Responder siempre pedirá tu aprobación.</p>');
  activarDecisiones();
  document.querySelectorAll('[data-resp]').forEach(b => b.onclick = async () => {
    const t = document.getElementById('r-' + b.dataset.resp).value.trim(); if (!t) return toast('Escribe la respuesta.');
    if (!confirm('¿Apruebas enviar esta respuesta?')) return;
    await sb.from('comentarios').update({ respuesta: t, estado: 'aprobada', decidido: new Date().toISOString() }).eq('id', b.dataset.resp); vBandeja();
  });
  document.querySelectorAll('[data-ign]').forEach(b => b.onclick = async () => {
    await sb.from('comentarios').update({ estado: 'ignorada', decidido: new Date().toISOString() }).eq('id', b.dataset.ign); vBandeja();
  });
}

// ---------- Capturar material (va a la carpeta del cliente en la laptop) ----------
async function vCapturar() {
  const m = $('#vista');
  m.innerHTML = `<h2>Material para ${h(nombreNegocio(S.negocio))}</h2><div class="card">
    <div class="fila"><button class="btn" id="m-foto">📷 Foto o video</button><button class="ghost" id="m-archivo">Elegir archivo</button></div>
    <div class="fila" style="margin-top:8px"><button class="ghost" id="m-voz">🎙 Nota de voz</button></div>
    <textarea id="m-nota" rows="2" style="margin-top:8px" placeholder="Nota para Alción (opcional)"></textarea>
    <input type="file" id="m-in-cam" accept="image/*,video/*" capture="environment" hidden>
    <input type="file" id="m-in" accept="image/*,video/*,audio/*,application/pdf" multiple hidden>
    <p class="muted peq">Llega a la carpeta del cliente en la laptop (MATERIAL-DESDE-TELEFONO). Hasta 48 MB por archivo.</p></div>
    <h2>Enviado</h2><div id="m-lista"></div>`;
  $('#m-foto').onclick = () => $('#m-in-cam').click();
  $('#m-archivo').onclick = () => $('#m-in').click();
  const subirTodos = async files => { for (const f of files) await subirMaterial(f, f.name, $('#m-nota').value); $('#m-nota').value = ''; listaCapturas(); };
  $('#m-in-cam').onchange = e => subirTodos(e.target.files);
  $('#m-in').onchange = e => subirTodos(e.target.files);
  $('#m-voz').onclick = () => notaDeVoz($('#m-voz'), blob => subirMaterial(blob, `nota-de-voz-${Date.now()}.webm`, $('#m-nota').value).then(listaCapturas));
  listaCapturas();
}
async function listaCapturas() {
  const { data } = await sb.from('capturas').select('*').eq('negocio', S.negocio).order('creado', { ascending: false }).limit(15);
  const e = $('#m-lista'); if (!e) return;
  e.innerHTML = (data || []).map(c => `<div class="card peq"><b>${h(c.nombre)}</b> · ${hace(c.creado)}<br><span class="${c.estado === 'en_laptop' ? 'ok' : c.estado === 'error' ? 'bad' : 'muted'}">${{ subida: 'En la nube: baja a la laptop al prenderla', en_laptop: 'En la carpeta del cliente', error: 'Error al bajar' }[c.estado]}</span></div>`).join('') || '<p class="vacio">Nada enviado todavía.</p>';
}
async function subirMaterial(archivo, nombre, nota, negocio) {
  negocio = negocio || S.negocio;
  if (archivo.size > 48 * 1024 * 1024) { toast(`${nombre} pesa más de 48 MB: pásalo por Drive.`); return false; }
  const limpio = String(nombre || 'archivo').replace(/[^\w.-]+/g, '-').slice(-90);
  const ruta = `${negocio}/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}-${limpio}`;
  toast('Subiendo ' + nombre + '…');
  const up = await sb.storage.from('material').upload(ruta, archivo, { contentType: archivo.type || 'application/octet-stream' });
  if (up.error) { toast('No se subió: ' + up.error.message); return false; }
  const { error } = await sb.from('capturas').insert({ negocio, ruta, nombre, tipo: archivo.type || null, nota: nota || null, creado_por: S.usuario.id });
  if (error) { toast('No se registró: ' + error.message); return false; }
  toast('Listo: ' + nombre + ' va para la laptop.'); return true;
}

async function notaDeVoz(btn, listo) {
  if (btn._rec) { btn._rec.stop(); return; }
  try {
    const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(flujo); const trozos = [];
    rec.ondataavailable = e => trozos.push(e.data);
    rec.onstop = () => { flujo.getTracks().forEach(t => t.stop()); btn._rec = null; btn.textContent = '🎙 Nota de voz'; btn.classList.remove('on'); listo(new Blob(trozos, { type: rec.mimeType || 'audio/webm' })); };
    rec.start(); btn._rec = rec; btn.textContent = '■ Detener y enviar'; btn.classList.add('on');
  } catch (e) { toast('Sin acceso al micrófono: ' + e.message); }
}

// ---------- Dictado ----------
async function dictar(caja, btn) {
  const poner = t => { if (t) { caja.value += (caja.value ? ' ' : '') + t; S.porVoz = true; } };
  try {
    if (P.SpeechRecognition) {
      // 2.0.7: sin la ventana de Google (en Android reciente no devolvía el texto). Se escucha dentro de la app y el
      // texto aparece en vivo en la caja; un segundo toque al micrófono termina.
      const SR = P.SpeechRecognition;
      if (S.dictando) { S.dictando = false; await SR.stop().catch(() => {}); return; }
      const disp = await SR.available();
      if (!disp.available) return toast('El reconocimiento de voz de Google no está disponible en este teléfono.');
      const perm = await SR.requestPermissions();
      if (perm && perm.speechRecognition && perm.speechRecognition !== 'granted') return toast('Permite el micrófono para dictar.');
      const base = caja.value, sep = base ? ' ' : '';
      let ultimo = '';
      const fin = async () => {
        if (!btn.classList.contains('on')) return;
        S.dictando = false; btn.classList.remove('on');
        await SR.removeAllListeners().catch(() => {});
        caja.value = base + (ultimo ? sep + ultimo : ''); if (ultimo) S.porVoz = true;
        if (!ultimo) toast('No te escuché. Toca el micrófono y habla cerca del teléfono.');
      };
      await SR.removeAllListeners().catch(() => {});
      await SR.addListener('partialResults', d => {
        const t = (d.matches || [])[0];
        if (t) { ultimo = t; caja.value = base + sep + t; }
      });
      await SR.addListener('listeningState', d => { if (d.status === 'stopped') fin(); });
      S.dictando = true; btn.classList.add('on');
      toast('Te escucho… toca el micrófono otra vez para terminar.');
      const r = await SR.start({ language: 'es-MX', maxResults: 1, partialResults: true, popup: false });
      if (r && r.matches && r.matches[0]) { ultimo = r.matches[0]; fin(); }
      setTimeout(() => { if (S.dictando) SR.stop().catch(() => {}).finally(fin); }, 60000);
      return;
    }
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return toast('Usa el micrófono del teclado para dictar.');
    const rec = new R(); rec.lang = 'es-MX'; rec.interimResults = false;
    btn.classList.add('on'); rec.onresult = e => poner(e.results[0][0].transcript);
    rec.onend = () => btn.classList.remove('on'); rec.start();
  } catch (e) { btn.classList.remove('on'); toast('No se pudo dictar: ' + (e.message || e)); }
}

// ---------- Ajustes ----------
function vAjustes() {
  $('#vista').innerHTML = `<h2>Correcciones y cambios de la app</h2><div class="card">
      <p class="peq muted" style="margin-top:0">Ideas, cambios o errores de esta app o de CGE (no de un cliente). Llegan directo al constructor, que las aprueba y las convierte en una versión nueva. Aquí ves en qué va cada una.</p>
      <div class="orden"><textarea id="m-texto" rows="3" placeholder="Ej.: quiero crear un cliente nuevo hablando"></textarea><button class="mic" id="m-mic" aria-label="Dictar">🎙</button></div>
      <input type="file" id="m-foto" accept="image/*" multiple hidden><div id="m-fotos" class="m-fotos"></div>
      <div class="fila" style="margin-top:8px"><button class="ghost" id="m-adjuntar">📷 Adjuntar captura</button><button class="btn" id="m-enviar">Enviar al buzón</button></div>
      <div id="m-lista" style="margin-top:10px"><span class="muted peq">Cargando…</span></div></div>
    <h2>Recorridos</h2><div class="card"><p class="peq muted" style="margin-top:0">Te muestro la app paso a paso: toca aquí, mira allá.</p>
      <div class="fila"><button class="ghost" id="g-ver">Recorrido completo</button><button class="ghost" id="g-nov">Novedades de esta versión</button></div></div>
    <h2>Cuenta</h2><div class="card"><div class="peq muted">Sesión: ${h(S.usuario.email)}</div>
    <input id="a-clave" type="password" placeholder="Contraseña nueva (mínimo 10 caracteres)" style="margin-top:10px">
    <div class="fila" style="margin-top:8px"><button class="btn" id="a-cambiar">Cambiar contraseña</button></div></div>
    <div class="card"><div class="fila"><button class="ghost" id="a-avisos">Probar aviso</button><button class="ghost" id="a-salir">Salir</button></div></div>
    <h2>Cómo funciona</h2><div class="card peq">
      <p style="margin-top:0">Esta app es tu <b>control remoto</b>: Alción no vive en el teléfono. Tus órdenes viajan a la nube y la <b>laptop</b> las recoge y las hace con Alción. Luego te devuelve el resultado aquí.</p>
      <p>No necesitas tener Claude abierto en el teléfono. Sí necesitas la laptop prendida con CGE abierto (o en la bandeja). Si está apagada, tus órdenes esperan y se hacen al prenderla.</p>
      <p style="margin-bottom:0">Las órdenes grandes (videos, carruseles) se ponen <b>en cola por prioridad</b>: primero lo que vence antes y el negocio con menos publicaciones programadas. Si tu sesión de 5 horas de Claude va alta, Alción espera a que se renueve. «Hacer ahora» la adelanta.</p></div>
    <p class="muted peq">Nada se publica, gasta ni envía sin tu sí. Las claves de las herramientas viven solo en la laptop.</p>`;
  $('#a-cambiar').onclick = async () => {
    const c = $('#a-clave').value; if (c.length < 10) return toast('Mínimo 10 caracteres.');
    const { error } = await sb.auth.updateUser({ password: c }); toast(error ? error.message : 'Contraseña cambiada.'); $('#a-clave').value = '';
  };
  $('#a-avisos').onclick = () => avisar('CGE', 'Así te llegarán los avisos de Alción.');
  $('#g-ver').onclick = () => Guia.correr(GUIA.bienvenida, mostrar, 'Recorrido');
  $('#g-nov').onclick = async () => { const v = await versionApp(); Guia.correr(GUIA.novedades[v] || GUIA.novedades[GUIA_VERSION], mostrar, 'Novedades ' + v); };
  $('#m-mic').onclick = () => dictar($('#m-texto'), $('#m-mic'));
  S.mFotos = [];
  const pintarFotos = () => { $('#m-fotos').innerHTML = S.mFotos.map((f, i) => `<span class="m-foto"><img src="${URL.createObjectURL(f)}" alt=""><button data-q="${i}" aria-label="Quitar">✕</button></span>`).join('');
    $('#m-fotos').querySelectorAll('[data-q]').forEach(b => b.onclick = () => { S.mFotos.splice(+b.dataset.q, 1); pintarFotos(); }); };
  $('#m-adjuntar').onclick = () => $('#m-foto').click();
  $('#m-foto').onchange = e => { S.mFotos = S.mFotos.concat([...e.target.files]).slice(0, 5); e.target.value = ''; pintarFotos();
    if (S.mFotos.length) toast('Captura lista. Escribe qué hay que cambiar en ella.'); };
  $('#m-enviar').onclick = async () => {
    const t = $('#m-texto').value.trim(); if (!t) return toast('Escribe o dicta la mejora (la captura sola no basta).');
    const b = $('#m-enviar'); b.disabled = true; b.textContent = 'Enviando…';
    try {
      const id = crypto.randomUUID(), rutas = [];
      for (const [i, f] of S.mFotos.entries()) {
        const ruta = `mejoras/${id}/${i + 1}.${(f.name.split('.').pop() || 'jpg').toLowerCase().slice(0, 5)}`;
        const up = await sb.storage.from('material').upload(ruta, f, { contentType: f.type || 'image/jpeg' });
        if (up.error) throw up.error;
        rutas.push(ruta);
      }
      const { error } = await sb.from('mejoras').insert({ id, texto: t, origen: 'telefono', negocio: S.negocio || null, capturas: rutas });
      if (error) throw error;
      $('#m-texto').value = ''; S.mFotos = []; pintarFotos();
      toast('Enviada al buzón de mejoras' + (rutas.length ? ` con ${rutas.length} captura(s)` : '') + '. Te aviso cuando esté en una versión.'); listaMejoras();
    } catch (e) { toast('No se pudo enviar: ' + (e.message || e)); }
    finally { b.disabled = false; b.textContent = 'Enviar al buzón'; }
  };
  listaMejoras();
  $('#a-salir').onclick = async () => { await sb.auth.signOut(); location.reload(); };
}

const ESTADO_MEJORA = { nueva: 'Enviada', recibida: 'Recibida',en_construccion: 'En construcción', hecha: 'Hecha', descartada: 'No se hará' };
async function listaMejoras() {
  const { data } = await sb.from('mejoras').select('*').order('creada', { ascending: false }).limit(20);
  const e = $('#m-lista'); if (!e) return;
  const tarjeta = m => `<div class="mejora"><span class="chip ${m.estado === 'hecha' ? 'ok' : m.estado === 'descartada' ? 'warn' : ''}">${h(ESTADO_MEJORA[m.estado] || m.estado)}${m.version ? ' · ' + h(m.version) : ''}</span>
    <span class="peq muted"> ${h({ telefono: 'Pedida por ti (fundador) desde el teléfono', computadora: 'Pedida por ti (fundador) desde la computadora', alcion: 'Pedida por ti a Alción en el chat de un cliente' }[m.origen] || '')} · ${hace(m.creada)}</span>
    <div>${h(m.texto.slice(0, 220))}${(m.capturas || []).length ? ` <span class="peq muted">· 📷 ${m.capturas.length}</span>` : ''}</div>${m.respuesta ? `<div class="peq muted">${h(m.respuesta)}</div>` : ''}</div>`;
  // 2.0.8: a la vista solo lo que está en camino; lo hecho o descartado queda plegado
  const cerrada = m => ['hecha', 'descartada'].includes(m.estado);
  const abiertas = (data || []).filter(m => !cerrada(m)), cerradas = (data || []).filter(cerrada);
  e.innerHTML = (abiertas.map(tarjeta).join('') || '<span class="muted peq">Nada pendiente: todo lo que pediste está hecho.</span>')
    + (cerradas.length ? `<details class="plegado"><summary>Hechas (${cerradas.length})</summary>${cerradas.map(tarjeta).join('')}</details>` : '');
}

// ---------- Recorridos guiados (2.0.8) ----------
async function versionApp() {
  if (NATIVO && P.App) { try { return (await P.App.getInfo()).version || GUIA_VERSION; } catch (e) { } }
  return GUIA_VERSION;
}
async function iniciarGuia() {
  if (S.guiando) return; S.guiando = true;
  try {
    const actual = await versionApp();
    let visto = localStorage.getItem('guia-vista');
    if (!visto && localStorage.getItem('aviso-version') !== null) visto = '2.0.6';   // ya la usaba antes de los recorridos
    if (!visto) await Guia.correr(GUIA.bienvenida, mostrar, 'Bienvenida');
    else if (Guia.cmp(actual, visto) > 0) {
      const pasos = Guia.novedadesDesde(visto, actual);
      if (pasos.length) await Guia.correr(pasos, mostrar, 'Novedades ' + actual);
    }
    localStorage.setItem('guia-vista', actual);
    mostrar('inicio');
  } finally { S.guiando = false; }
}

// ---------- Avisos (en vivo) ----------
async function pedirPermisoAvisos() {
  try {
    if (P.LocalNotifications) await P.LocalNotifications.requestPermissions();
    else if (window.Notification && Notification.permission === 'default') await Notification.requestPermission();
  } catch (e) { }
}
let idAviso = 1;
function avisar(titulo, cuerpo) {
  try {
    if (P.LocalNotifications) return P.LocalNotifications.schedule({ notifications: [{ id: idAviso++, title: titulo, body: cuerpo }] });
    if (window.Notification && Notification.permission === 'granted') return new Notification(titulo, { body: cuerpo });
  } catch (e) { }
  toast(titulo + ': ' + cuerpo);
}
function escucharCambios() {
  if (S.canal) return;
  S.canal = sb.channel('cge')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'resultados' }, p => { avisar('Alción terminó', `${p.new.titulo} · valídalo`); refrescar(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'aprobaciones' }, p => { avisar(`Alción pide tu sí · ${nombreNegocio(p.new.negocio)}`, p.new.que_hace || p.new.titulo); refrescar(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'altas' }, async p => {
      if (!['lista', 'error'].includes(p.new.estado)) return;
      avisar(p.new.estado === 'lista' ? 'Cliente creado' : 'No se pudo crear el cliente', p.new.respuesta || '');
      if (p.new.estado === 'lista') { await cargarNegocios(); if (p.new.negocio) { S.negocio = p.new.negocio; localStorage.setItem('negocio', S.negocio); $('#negocio').value = S.negocio; mostrar('ordenes'); } }
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'mejoras' }, p => { if (p.new.estado === 'hecha') avisar('Mejora lista', `${p.new.texto.slice(0, 80)}${p.new.version ? ' · versión ' + p.new.version : ''}`); if (S.vista === 'ajustes') listaMejoras(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'propuestas' }, p => { avisar(`Nueva propuesta · ${nombreNegocio(p.new.negocio)}`, p.new.titulo); refrescar(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'equipos' }, () => estadoLaptop())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ordenes' }, p => {
      if (p.new.estado === 'lista' && p.old.estado !== 'lista') avisar('Orden lista', p.new.texto.slice(0, 90));
      if (p.new.estado === 'error' && p.old.estado !== 'error') avisar('No se pudo hacer', p.new.texto.slice(0, 90));
      refrescar();
    }).subscribe();
}
let tRefresco; function refrescar() { clearTimeout(tRefresco); tRefresco = setTimeout(() => { insignia(); if (['inicio', 'ordenes', 'bandeja'].includes(S.vista)) mostrar(S.vista); }, 600); }
async function insignia() {
  const { count } = await sb.from('aprobaciones').select('id', { count: 'exact', head: true }).eq('estado', 'esperando');
  const b = document.querySelector('nav button[data-v=bandeja]');
  let i = b.querySelector('.insignia'); if (!i) { i = document.createElement('b'); i.className = 'insignia'; b.appendChild(i); }
  i.textContent = count || ''; i.hidden = !count;
}

// ---------- «Compartir con Alción» desde Instagram, TikTok, la galería… ----------
async function revisarCompartido() {
  if (!P.Compartido) return;
  try { const d = await P.Compartido.leer(); if (d && (d.texto || (d.archivos || []).length)) abrirCompartir(d); } catch (e) { }
  P.Compartido.addListener('compartido', d => abrirCompartir(d));
}
function abrirCompartir(d) {
  const dlg = $('#d-compartir'); let elegido = S.negocio;
  const que = [d.texto ? d.texto.slice(0, 200) : '', ...(d.archivos || []).map(a => a.nombre)].filter(Boolean).join(' · ');
  $('#c-que').textContent = que || 'Contenido compartido';
  $('#c-clientes').innerHTML = S.negocios.map(n => `<button class="ghost${n.id === elegido ? ' on' : ''}" data-cli="${h(n.id)}">${h(n.nombre)}</button>`).join('');
  document.querySelectorAll('[data-cli]').forEach(b => b.onclick = () => { elegido = b.dataset.cli; document.querySelectorAll('[data-cli]').forEach(x => x.classList.toggle('on', x === b)); });
  $('#c-nota').value = '';
  const guardar = async analizar => {
    $('#c-guardar').disabled = $('#c-analizar').disabled = true;
    try {
      const nota = $('#c-nota').value.trim();
      const notaCompleta = [d.texto, nota].filter(Boolean).join('\n\nNota: ');
      let ok = true;
      for (const a of d.archivos || []) {
        const blob = await (await fetch(CAP.convertFileSrc(a.ruta))).blob();
        ok = (await subirMaterial(new File([blob], a.nombre, { type: a.tipo || blob.type }), a.nombre, notaCompleta, elegido)) && ok;
      }
      if (d.texto && !(d.archivos || []).length) {
        const txt = new File([`Compartido desde el teléfono (${new Date().toLocaleString('es')})\n\n${d.texto}\n${nota ? '\nNota: ' + nota + '\n' : ''}`], 'compartido.txt', { type: 'text/plain' });
        ok = await subirMaterial(txt, 'compartido-' + Date.now() + '.txt', notaCompleta, elegido);
      }
      if (ok && analizar) {
        await sb.from('ordenes').insert({ negocio: elegido, origen: 'texto', creado_por: S.usuario.id,
          texto: `Te compartí desde el teléfono: ${que}${nota ? '. Nota: ' + nota : ''}. Está en la carpeta del cliente (MATERIAL-DESDE-TELEFONO). Analízalo para este negocio: qué es, por qué funciona (gancho, ritmo, formato, sonido) y cómo lo usaríamos con nuestra voz. Guárdalo como referencia.` });
      }
      if (ok) toast(analizar ? 'Guardado: Alción lo analiza.' : 'Guardado en la carpeta del cliente.');
      dlg.close();
    } catch (e) { toast('No se pudo guardar: ' + e.message); }
    $('#c-guardar').disabled = $('#c-analizar').disabled = false;
  };
  $('#c-guardar').onclick = () => guardar(false);
  $('#c-analizar').onclick = () => guardar(true);
  $('#c-cancelar').onclick = () => dlg.close();
  if (!dlg.open) dlg.showModal();
}

// ---------- Actualizaciones de la app (aviso + instalar, sin buscar archivos) ----------
async function revisarVersion() {
  if (!NATIVO || !P.App) return;
  try {
    const info = await P.App.getInfo();
    const { data } = await sb.from('app_version').select('*').eq('id', 1).maybeSingle();
    if (!data || data.codigo <= Number(info.build || 0)) { S.nuevaVersion = null; return; }
    S.nuevaVersion = data;
    if (localStorage.getItem('aviso-version') !== String(data.codigo)) {
      localStorage.setItem('aviso-version', String(data.codigo));
      avisar('Nueva versión de Alción', `${data.version} lista: ábrela y toca «Instalar».`);
    }
    mostrarBannerVersion();
  } catch (e) { }
}
function mostrarBannerVersion() {
  const d = S.nuevaVersion; let b = $('#banner-version');
  if (!d) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'banner-version'; b.className = 'card'; b.style.margin = '10px 12px 0'; $('#estado-laptop').parentElement.after(b); }
  b.innerHTML = `<div class="tit">Nueva versión ${h(d.version)}</div>${d.notas ? `<div class="peq muted">${h(d.notas)}</div>` : ''}
    <div class="fila" style="margin-top:8px"><button class="btn" id="v-instalar">Instalar</button></div>
    <div class="peq muted" style="margin-top:6px">Se descarga y Android te pregunta si instalar. Se instala encima: no pierdes nada.</div>`;
  $('#v-instalar').onclick = async () => {
    const { data, error } = await sb.storage.from('app').createSignedUrl(d.ruta, 3600);
    if (error) return toast('No se pudo preparar la descarga: ' + error.message);
    if (P.Browser) await P.Browser.open({ url: data.signedUrl }); else window.open(data.signedUrl, '_system');
  };
}

// ---------- Botón atrás y vuelta a la app ----------
if (P.App) {
  P.App.addListener('backButton', () => {
    const d = document.querySelector('dialog[open]'); if (d) return d.close();
    if (S.vista !== 'inicio') return mostrar('inicio'); P.App.minimizeApp();
  });
  P.App.addListener('resume', () => { if (S.usuario) { estadoLaptop(); insignia(); revisarVersion(); mostrar(S.vista); } });
}
if ('serviceWorker' in navigator && !NATIVO && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
iniciar();
