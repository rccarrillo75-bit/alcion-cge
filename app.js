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

function toast(t) { try { Sonidos.por(t); } catch (e) { } const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 3200); }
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

// ---------- 2.0.16: ¿olvidaste tu contraseña? (sin pasar por nadie) ----------
$('#b-olvide').onclick = async () => {
  const err = $('#e-entrar'); err.className = 'bad'; err.textContent = '';
  const correo = ($('#correo').value || prompt('Escribe tu correo:') || '').trim().toLowerCase();
  if (!correo) return;
  const { error } = await sb.auth.resetPasswordForEmail(correo, { redirectTo: WEB });
  err.className = error ? 'bad' : 'ok';
  err.textContent = error ? 'No se pudo enviar: ' + error.message
    : 'Te enviamos un correo. Ábrelo en este mismo teléfono y toca el enlace: aquí podrás elegir tu contraseña nueva.';
};
// 2.0.31: al confirmar el correo de la invitación, la página dice qué hacer en vez de quedarse muda
if (/type=signup|error_code=/.test(location.hash)) {
  const ok = /type=signup/.test(location.hash), aviso = $('#e-entrar');
  aviso.className = ok ? 'ok' : 'bad';
  aviso.textContent = ok ? 'Tu correo quedó confirmado. Entra con tu correo y tu contraseña.'
    : 'El enlace venció o ya se usó. Prueba a entrar con tu correo y contraseña, o toca «¿Olvidaste tu contraseña?».';
  history.replaceState(null, '', location.pathname);
}
// El enlace del correo vuelve a la app con #type=recovery: se abre la sesión y se pide la contraseña nueva
(async () => {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('type') !== 'recovery' || !p.get('access_token')) return;
  const { error } = await sb.auth.setSession({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token') || '' });
  history.replaceState(null, '', location.pathname);
  if (error) { $('#e-entrar').textContent = 'El enlace venció o ya se usó: pide otro con «¿Olvidaste tu contraseña?».'; return; }
  $('#f-entrar').hidden = true; $('#f-invitacion').hidden = true; $('#b-invitacion').hidden = true; $('#f-nueva').hidden = false;
})();
$('#f-nueva').onsubmit = async e => {
  e.preventDefault(); const err = $('#e-nueva'); err.textContent = '';
  if ($('#n-clave').value !== $('#n-clave2').value) { err.textContent = 'Las dos contraseñas no son iguales.'; return; }
  const { data, error } = await sb.auth.updateUser({ password: $('#n-clave').value });
  if (error) { err.textContent = 'No se pudo guardar: ' + error.message; return; }
  $('#entrar').hidden = true; abrir(data.user);
};

// ---------- 2.0.13: tengo invitación (alta cerrada: solo con el correo y el código que dio el administrador) ----------
$('#b-invitacion').onclick = () => { $('#f-invitacion').hidden = !$('#f-invitacion').hidden; $('#f-entrar').hidden = !$('#f-invitacion').hidden; };
$('#f-invitacion').onsubmit = async e => {
  e.preventDefault(); const err = $('#e-invitacion'); err.textContent = '';
  const correo = $('#i-correo').value.trim().toLowerCase(), codigo = $('#i-codigo').value.trim().toUpperCase();
  if ($('#i-clave').value !== $('#i-clave2').value) { err.textContent = 'Las dos contraseñas no son iguales.'; return; }
  const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Creando…';
  const { data, error } = await sb.auth.signUp({ email: correo, password: $('#i-clave').value, options: { data: { codigo }, emailRedirectTo: WEB } });
  b.disabled = false; b.textContent = 'Crear mi acceso';
  if (error) { err.textContent = 'No se pudo: revisa que el correo y el código sean exactamente los de la invitación y que no haya vencido (dura 7 días). Si ya tenías acceso, entra con tu contraseña.'; return; }
  if (data.session) { $('#entrar').hidden = true; return abrir(data.user); }
  // 2.0.15: si la cuenta ya quedó confirmada, entra directo; si no, explica qué hacer (y que el error del enlace no importa)
  const e2 = await sb.auth.signInWithPassword({ email: correo, password: $('#i-clave').value });
  if (!e2.error && e2.data.session) { $('#entrar').hidden = true; return abrir(e2.data.user); }
  err.className = 'ok';
  err.textContent = 'Tu acceso quedó creado. Abre el correo que te llegó y toca el enlace para confirmar. Si después ves una página de error, no pasa nada: ya quedó confirmado. Vuelve aquí y entra con tu correo y tu contraseña.';
};

// ---------- 2.0.13: quién soy (fundador, admin o colaborador) y qué puedo hacer en cada negocio ----------
async function cargarPerfil() {
  S.yo = { rol: 'fundador', legado: true, permisos: {}, correos: {} };      // nube sin la migración 2.0.13: como antes
  const { data, error } = await sb.from('miembros').select('id,rol,cuenta,estado').eq('user_id', S.usuario.id);
  if (error || !data || !data.length) return;
  const orden = { fundador: 0, admin: 1, colaborador: 2, taller: 3 };
  const m = data.filter(x => x.estado === 'activo').sort((a, b) => (orden[a.rol] ?? 9) - (orden[b.rol] ?? 9))[0];
  if (!m) { S.yo = { rol: 'sin_acceso', legado: false, permisos: {}, correos: {} }; return; }
  S.yo = { rol: m.rol, id: m.id, cuenta: m.cuenta, legado: false, permisos: {}, correos: {} };
  if (m.rol === 'colaborador') {
    const { data: mn } = await sb.from('miembro_negocios').select('negocio,permisos').eq('miembro', m.id);
    (mn || []).forEach(x => { S.yo.permisos[x.negocio] = x.permisos || []; });
  } else {
    const { data: gente } = await sb.from('miembros').select('user_id,correo');
    (gente || []).forEach(x => { S.yo.correos[x.user_id] = x.correo; });
  }
  $('#nav-plataforma').hidden = m.rol !== 'fundador';
}
const esAdmin = () => ['fundador', 'admin'].includes((S.yo || {}).rol);
function puede(permiso, negocio) {
  if (esAdmin()) return true;
  return ((S.yo.permisos || {})[negocio || S.negocio] || []).includes(permiso);
}
const NOMBRE_ROL = { fundador: 'Fundador', admin: 'Administrador', colaborador: 'Colaborador', taller: 'Laptop (taller)' };
const PERMISOS = [
  ['ordenar', 'Pedir cosas a Alción', 'Crea órdenes y elige propuestas para producir.'],
  ['subir', 'Subir material', 'Fotos, videos y notas de voz para el cliente.'],
  ['programar', 'Programar lo aprobado', 'Solo lo que el administrador ya aprobó.'],
  ['meta', 'Ver el gasto de Meta', 'Inversión y costo por resultado de los anuncios.'],
  ['aprobar', 'Aprobar en tu nombre', 'Publicar, gastar y enviar. Normalmente solo el administrador.']];

async function abrir(usuario) {
  S.usuario = usuario; $('#app').hidden = false;
  await cargarPerfil();
  if (S.yo.rol === 'sin_acceso') { $('#vista').innerHTML = '<p class="vacio">Tu acceso está pausado. Habla con el administrador de tu cuenta.</p>'; return; }
  await cargarNegocios(); escucharCambios(); await pedirPermisoAvisos(); registrarPush(); revisarCompartido();
  mostrar(S.vista); estadoLaptop(); insignia(); revisarVersion(); setTimeout(iniciarGuia, 900);
  if (P.LocalNotifications && P.LocalNotifications.addListener && !S.oyeAvisos) {   // 2.0.21: tocar el aviso lleva al lugar exacto
    S.oyeAvisos = true;
    P.LocalNotifications.addListener('localNotificationActionPerformed', a => irA(a && a.notification && a.notification.extra && a.notification.extra.destino));
  } setInterval(() => { estadoLaptop(); insignia(); }, 30000);
  setInterval(revisarVersion, 6 * 3600 * 1000);
}

async function cargarNegocios() {
  let { data, error } = await sb.from('negocios').select('id,nombre,color,fases').order('orden');
  if (error) ({ data } = await sb.from('negocios').select('id,nombre,color').order('orden'));   // nube sin cge_221
  S.negocios = data || [];
  if (!S.negocios.find(n => n.id === S.negocio)) S.negocio = (S.negocios[0] || {}).id || '';
  $('#negocio').innerHTML = (S.negocios.map(n => `<option value="${h(n.id)}">${h(n.nombre)}</option>`).join('') || '<option value="">Sin negocios todavía</option>')
    + (esAdmin() ? '<option value="__nuevo">＋ Nuevo cliente…</option>' : '');   // 2.0.13: crear negocios es del administrador
  $('#negocio').value = S.negocio;
}
// 2.0.34 (Raúl): campana arriba: avisa que hay algo en OTRO cliente y al tocarla deja elegir cuál abrir.
function cambiarNegocio(id) {
  if (!S.negocios.find(n => n.id === id)) return;
  S.negocio = id; localStorage.setItem('negocio', id); $('#negocio').value = id; $('#vista').innerHTML = ''; mostrar(S.vista); campana();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-cambiar-neg]'); if (b) { const l = $('#camp-lista'); if (l) l.hidden = true; cambiarNegocio(b.dataset.cambiarNeg); } });
async function campana() {
  const c = $('#campana'), l = $('#camp-lista'); if (!c || !S.usuario) return;
  try {
    const [ap, rs] = await Promise.all([sb.from('aprobaciones').select('negocio').eq('estado', 'esperando'),
      sb.from('resultados').select('negocio').eq('estado', 'por_aprobar').limit(200)]);
    const cuenta = {};
    for (const x of [...(ap.data || []), ...(rs.data || [])]) if (x.negocio && x.negocio !== S.negocio) cuenta[x.negocio] = (cuenta[x.negocio] || 0) + 1;
    const ids = Object.keys(cuenta).filter(id => S.negocios.find(n => n.id === id)), total = ids.reduce((a, id) => a + cuenta[id], 0);
    c.hidden = !total; c.textContent = `🔔 ${total}`; c.title = 'Hay cosas esperando en otros clientes';
    l.innerHTML = `<div class="peq muted" style="padding:4px 8px">Esperando en otros clientes</div>` + ids.map(id => `<button class="camp-item" data-cambiar-neg="${h(id)}" style="--c:${colorNeg(id)}"><b>${h(nombreNegocio(id))}</b><span>${cuenta[id]}</span></button>`).join('');
    if (!total) l.hidden = true;
  } catch (e) { }
}
setInterval(campana, 20000);
$('#negocio').onchange = e => {
  if (e.target.value === '__nuevo') { e.target.value = S.negocio; return nuevoCliente(); }
  S.negocio = e.target.value; localStorage.setItem('negocio', S.negocio); $('#vista').innerHTML = ''; mostrar(S.vista); campana();
};
$('#campana').onclick = () => { const l = $('#camp-lista'); l.hidden = !l.hidden; };

// ---------- Nuevo cliente (2.0.9): 4 pasos cortos; la laptop arma carpetas, brief y criterios ----------
function nuevoCliente() {
  const usados = S.negocios.map(n => (n.color || '').toLowerCase());
  const d = $('#d-alta'), A = { redes: ['Instagram', 'Facebook'], logo: 'no_se', color: PALETA.find(c => !usados.includes(c)) || PALETA[0] };
  const REDES = ['Instagram', 'Facebook', 'TikTok', 'YouTube', 'Threads', 'Google'];
  const PASOS = [
    () => `<label>Nombre del negocio</label><input id="a-nombre" value="${h(A.nombre || '')}" placeholder="Ej.: Óptica Vista Clara">
      <label>¿Qué vende?</label><div class="orden"><textarea id="a-vende" rows="2" placeholder="Ej.: lentes y exámenes de la vista">${h(A.vende || '')}</textarea><button class="mic" data-mic="a-vende">🎙</button></div>`,
    () => `<label>¿A quién le vende?</label><div class="orden"><textarea id="a-publico" rows="2" placeholder="Ej.: familias y adultos mayores">${h(A.publico || '')}</textarea><button class="mic" data-mic="a-publico">🎙</button></div>
      <label>¿Dónde está su público?</label><input id="a-lugar" value="${h(A.lugar || '')}" placeholder="Ej.: Caracas, Venezuela · Florida, EE. UU.">`,
    () => `<label>Enlace de su web o red principal</label><input id="a-enlace" type="url" value="${h(A.enlace || 'https://')}" placeholder="https://instagram.com/…">
      <label>Redes que usa</label><div class="chips">${REDES.map(r => `<button class="ghost${A.redes.includes(r) ? ' on' : ''}" data-red="${r}">${r}</button>`).join('')}</div>`,
    () => `<label>¿Tiene logo e identidad visual?</label><div class="chips">${[['si', 'Sí'], ['no', 'No'], ['no_se', 'No sé']].map(([k, t]) => `<button class="ghost${A.logo === k ? ' on' : ''}" data-logo="${k}">${t}</button>`).join('')}</div>
      <label>Su color en Hoy (fijo, para reconocerlo de un vistazo)</label><div class="chips">${PALETA.map(c => `<button class="color-chip${A.color === c ? ' on' : ''}" data-color="${c}" style="--c:${c}" aria-label="Color ${c}"></button>`).join('')}</div>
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
    d.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { A.color = b.dataset.color; d.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('on', x === b)); });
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

// 2.0.38 (Raúl): de 8 p. m. a 2 a. m., aviso fijo arriba: dejar la computadora prendida y qué se va a producir.
async function pintarNoche() {
  const b = $('#noche'); if (!b) return;
  const d = new Date(), hora = d.getHours(), dia = new Date(d.getTime() - 3 * 3600000).toDateString();
  if ((hora < 20 && hora >= 2) || localStorage.getItem('noche-lista') === dia) { b.hidden = true; return; }
  const [o, e] = await Promise.all([sb.from('ordenes').select('negocio,titulo,texto,urgente,creada,programada_para').in('estado', ['nueva', 'en_cola', 'en_curso']).limit(60), sb.from('equipos').select('uso').eq('id', 'laptop').maybeSingle()]);
  const huecos = ((e.data || {}).uso || {}).huecos || {}, falta = x => huecos[x.negocio] ?? 99;
  const lista = [...new Set((o.data || []).filter(x => !x.programada_para || new Date(x.programada_para) <= d)
    .sort((x, y) => (y.urgente ? 1 : 0) - (x.urgente ? 1 : 0) || falta(x) - falta(y) || String(x.creada).localeCompare(String(y.creada)))
    .map(x => `${nombreNegocio(x.negocio)}: ${x.titulo || tituloCorto(x.texto)}`))];
  if (!lista.length) { b.hidden = true; return; }
  const uso = (((e.data || {}).uso || {}).cinco_horas || {}).uso || 0, caben = Math.max(1, Math.floor(Math.max(0, 85 - uso) / 12));
  const li = a => '<ul>' + a.slice(0, 3).map(x => `<li>${h(x)}</li>`).join('') + (a.length > 3 ? `<li>y ${a.length - 3} más</li>` : '') + '</ul>';
  b.hidden = false;
  b.innerHTML = `<b>🌙 Deja la computadora prendida y conectada para que la producción siga.</b><div class="peq">Planificado esta noche:${li(lista.slice(0, caben))}${lista.length > caben ? 'Si alcanza el uso:' + li(lista.slice(caben)) : ''}</div><button class="btn" id="noche-ok">Listo, la dejo prendida</button>`;
  $('#noche-ok').onclick = () => { localStorage.setItem('noche-lista', dia); b.hidden = true; };
}
async function estadoLaptop() {
  pintarNoche().catch(() => { });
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
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ir]'); if (b) { e.preventDefault(); try { irA(JSON.parse(b.dataset.ir)); } catch (x) { } } });
$('#b-ajustes').onclick = () => mostrar('ajustes');   // 2.0.11: tuerca siempre a mano
function mostrar(v) {
  S.vista = v; document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  return ({ inicio: vInicio, ordenes: vOrdenes, metricas: vMetricas, bandeja: vBandeja, capturar: vCapturar, ajustes: vAjustes,
     usuarios: vUsuarios, plataforma: vPlataforma }[v] || vInicio)();
}

// ---------- 2.0.31: refrescar sin saltos (Raúl: «escribo en una tarjeta y la pantalla salta») ----------
// Solo se cambia lo que cambió: lo que estás escribiendo, el scroll, lo abierto y los videos quedan como están.
const escribiendo = n => (n.tagName === 'TEXTAREA' || n.tagName === 'INPUT') && (n === document.activeElement || n.value !== n.defaultValue);
const claveNodo = n => n.nodeType === 1 ? (n.dataset.dest || n.dataset.k || n.dataset.neg || n.id || '') : '';
function morph(viejo, nuevo) {
  const libres = [...viejo.childNodes];
  [...nuevo.childNodes].forEach((n, i) => {
    const k = claveNodo(n);
    const j = libres.findIndex(o => o.nodeName === n.nodeName && claveNodo(o) === k);
    let o = n;
    if (j >= 0) {
      o = libres.splice(j, 1)[0];
      if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; }
      else if (!o.isEqualNode(n) && !escribiendo(o)) {
        [...o.attributes].forEach(a => { if (!n.hasAttribute(a.name) && !(a.name === 'open' && o.tagName === 'DETAILS')) o.removeAttribute(a.name); });
        [...n.attributes].forEach(a => {
          const antes = o.getAttribute(a.name);
          if (a.name === 'open' && o.tagName === 'DETAILS') return;
          if (a.name === 'src' && antes && antes.split('?')[0] === a.value.split('?')[0]) return;   // mismo archivo: no se recarga
          if (antes !== a.value) o.setAttribute(a.name, a.value);
        });
        if (o.tagName === 'TEXTAREA') o.value = n.value; else morph(o, n);
      }
    }
    if (viejo.childNodes[i] !== o) viejo.insertBefore(o, viejo.childNodes[i] || null);
  });
  libres.forEach(o => { if (o.nodeType === 1 && [o, ...o.querySelectorAll('textarea,input')].some(escribiendo)) return; o.remove(); });
}
function pintarSin(el, html) { const t = document.createElement('div'); t.innerHTML = html; morph(el, t); }
function ponerCaja() { const c = $('#vista .caja-orden'); if (!c || (tecleando() && c.contains(document.activeElement))) return; const t = document.createElement('div'); t.innerHTML = cajaOrden(); if (t.firstElementChild) morph(c, t.firstElementChild); }

// ---------- Hoy: orden + lo que espera tu sí ----------
function cajaOrden() {
  if (!puede('ordenar')) return `<div class="card peq muted">Puedes ver ${h(nombreNegocio(S.negocio))}. Para pedirle cosas a Alción, el administrador debe darte el permiso «Pedir cosas a Alción».</div>`;
  // 2.0.15 (pedido de Raúl): una línea dice a quién le hablas y en qué tema; Enviar fijo debajo del micrófono
  const r = S.respondiendo && S.respondiendo.negocio === S.negocio ? S.respondiendo : null;
  return `<div class="card caja-orden"><div class="o-contexto peq" id="o-para">Para <b>Alción</b> · ${h(nombreNegocio(S.negocio))}${r ? `<span class="o-resp">↩ Respondiendo a «${h(r.titulo)}» <button class="x" id="o-noresp" aria-label="Quitar">✕</button></span>` : ''}</div>
    <div class="orden"><textarea id="o-texto" rows="2" placeholder="${r ? 'Escribe tu respuesta para ese tema…' : 'Dile a Alción: «haz…», «corrige…»'}"></textarea>
    <div class="o-botones"><button class="mic" id="o-mic" aria-label="Dictar">🎙</button><button class="btn enviar" id="o-enviar" aria-label="Enviar">➤</button></div></div></div>`;
}
async function enviarOrden(texto, extra) {
  const r = S.respondiendo && S.respondiendo.negocio === S.negocio ? S.respondiendo : null;
  const fila = { negocio: S.negocio, texto, origen: S.porVoz ? 'voz' : 'texto', creado_por: S.usuario.id, ...(r ? { hilo: r.hilo, titulo: r.titulo.slice(0, 120) } : {}), ...(extra || {}) };
  return sb.from('ordenes').insert(fila);
}
function activarOrden(despues) {
  if (!$('#o-mic')) return;
  $('#o-mic').onclick = () => dictar($('#o-texto'), $('#o-mic'));
  $('#o-texto').oninput = () => { if (!$('#o-texto').value) S.porVoz = false; };
  if ($('#o-noresp')) $('#o-noresp').onclick = () => { S.respondiendo = null; despues && despues(); };
  $('#o-enviar').onclick = async () => {
    const texto = $('#o-texto').value.trim(); if (!texto) return toast('Escribe o dicta la orden.');
    if (!S.negocio) return toast('Elige un negocio arriba.');
    $('#o-enviar').disabled = true;
    const { error } = await enviarOrden(texto);
    $('#o-enviar').disabled = false;
    if (error) return toast('No se envió: ' + error.message);
    $('#o-texto').value = ''; S.porVoz = false;
    toast((S.respondiendo ? 'Respuesta enviada a ese tema. ' : '') + (S.laptopViva ? 'La laptop la toma en segundos.' : 'La laptop la hará al prenderse.'));
    S.respondiendo = null;
    despues && despues();
  };
}

async function vInicio() {
  const m = $('#vista');
  if ($('#i-espera')) ponerCaja(); else m.innerHTML = cajaOrden() + '<div id="i-espera"><p class="vacio">Cargando…</p></div>';
  activarOrden(vInicio);
  await pintarInicio();
}
// 2.0.21 (Raúl: «si sumo todos los clientes van a ser 100 tareas»): Hoy agrupado por cliente. Una franja por cliente,
// con su color FIJO, su nombre completo y el contador; plegable y ordenada por urgencia. Hoy muestra SOLO lo que necesita
// algo de Raúl o está en marcha: lo aprobado que espera turno vive en Órdenes.
const PALETA = ['#4f8ef7', '#e8873a', '#3fb27f', '#d65a9c', '#9b6bdf', '#e0b43c', '#3bb8c4', '#e25d5d'];
function colorNeg(id) {
  const i = S.negocios.findIndex(n => n.id === id), n = S.negocios[i];
  return (n && /^#[0-9a-f]{6}$/i.test(n.color || '') && n.color) || PALETA[Math.max(0, i) % PALETA.length];
}
const NOM_FASE = { 1: 'guiones', 2: 'creativos', 3: 'libre', 4: 'autonomía con muestra' };
function rotuloFase(n) { const v = Object.values((n && n.fases) || {}).map(Number).filter(Boolean); const f = v.length ? Math.min(...v) : 1; return `Fase ${f} · ${NOM_FASE[f] || ''}`; }
const INFO_BARRA = 'Barra de color = cliente. ✦ entendido · ✦✦ hecho y aprobado, falta programar · ✦✦✦ completo (sale de Hoy).';
async function pintarInicio() {
  const [ap, rs, oc, pr] = await Promise.all([
    sb.from('aprobaciones').select('*').eq('estado', 'esperando').order('creada', { ascending: false }),
    sb.from('resultados').select('*').eq('estado', 'por_aprobar').order('creado', { ascending: false }).limit(40),
    sb.from('ordenes').select('*').in('estado', ['nueva', 'en_curso']).order('creada', { ascending: true }),
    sb.from('propuestas').select('*').eq('estado', 'por_decidir').order('creado', { ascending: false }).limit(30)]);
  const de = (r, id) => (r.data || []).filter(x => x.negocio === id);
  const plegados = new Set(JSON.parse(localStorage.getItem('hoy-plegados') || '[]'));
  const grupos = S.negocios.map(n => ({ n, ap: de(ap, n.id), rs: de(rs, n.id), oc: de(oc, n.id).filter(o => !esResolutor(o)), pr: de(pr, n.id) }))
    .filter(g => g.n.id === S.negocio || g.ap.length + g.rs.length + g.oc.length + g.pr.length)
    .sort((a, b) => (b.n.id === S.negocio) - (a.n.id === S.negocio) || (b.ap.length * 100 + b.rs.length * 10 + b.pr.length) - (a.ap.length * 100 + a.rs.length * 10 + a.pr.length));
  // 2.0.34 (Raúl): el cliente en el que estás va ABIERTO arriba (aunque no tenga nada); los demás, CERRADOS abajo con su señal.
  let html = '';
  if (grupos.length) html += `<details class="info-hoy"><summary>ⓘ <span class="muted peq">Cómo leer Hoy</span></summary><p class="peq">${INFO_BARRA}</p></details>`;
  let otrosTit = false;
  for (const g of grupos) {
    const actual = g.n.id === S.negocio;
    if (!actual && !otrosTit) { html += '<h2 class="otros-tit">Otros clientes</h2>'; otrosTit = true; }
    const cuenta = [g.ap.length && `${g.ap.length} pide${g.ap.length > 1 ? 'n' : ''} tu sí`, g.rs.length && `${g.rs.length} para validar`,
      g.oc.length && `${g.oc.length} trabajando`, g.pr.length && `${g.pr.length} propuesta${g.pr.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
    let dentro = actual && !cuenta ? `<p class="vacio">No hay tareas pendientes hoy para ${h(g.n.nombre)}: nada por aprobar, validar ni en ejecución.</p>` : '';
    if (g.ap.length) dentro += '<h3>Alción pide tu sí</h3>' + g.ap.map(tarjetaPermiso).join('');
    if (g.rs.length) dentro += '<h3>Para validar</h3>' + (await Promise.all(g.rs.map(tarjetaResultado))).join('');
    if (g.oc.length) dentro += '<h3>Trabajando</h3>' + g.oc.map(tarjetaOrden).join('');
    if (g.pr.length) dentro += `<h3>Alción propone · tú decides</h3><p class="muted peq">«Me gusta» la convierte en encargo para producir; no publica nada.</p>` + (await Promise.all(g.pr.map(tarjetaPropuesta))).join('');
    html += `<details class="franja" data-neg="${h(g.n.id)}" style="--c:${colorNeg(g.n.id)}" ${actual ? 'open' : ''}>
      <summary><span class="f-barra"></span><span class="f-nom">${h(g.n.nombre)}</span><small class="${actual ? 'muted' : 'senal'}">${actual ? h(cuenta || 'nada pendiente') : '● ' + h(cuenta)}</small><small class="chip">${h(rotuloFase(g.n))}</small></summary>${dentro}</details>`;
  }
  if (!grupos.length) html += '<p class="vacio">Nada necesita algo de ti ahora. Lo aprobado que espera turno sigue solo en Órdenes.</p>';
  setTimeout(campana, 0);
  html += `<div class="fila" style="margin-top:14px"><button class="ghost" id="i-ajustes">Ajustes de la app</button></div>`;
  if (!$('#i-espera')) return;               // cambiaste de pantalla mientras cargaba
  pintarSin($('#i-espera'), html);
  $('#i-ajustes').onclick = () => mostrar('ajustes');
  document.querySelectorAll('details.franja').forEach(d => d.ontoggle = () => {
    const s = new Set(JSON.parse(localStorage.getItem('hoy-plegados') || '[]'));
    d.open ? s.delete(d.dataset.neg) : s.add(d.dataset.neg); localStorage.setItem('hoy-plegados', JSON.stringify([...s]));
  });
  activarDecisiones();
  if (S.destino) resaltar(S.destino);
}

const INFO_ESTRELLAS = '✦ Alción lo entendió y lo tiene en su lista · ✦✦ hecho y aprobado, falta programar · ✦✦✦ programado: completo.';
function estrellas(n) { return `<span class="estrellas" title="${INFO_ESTRELLAS}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">✦</i>`).join('')}</span>`; }
function tituloCorto(t) {
  const m = String(t || '').match(/^(?:Corrige|El propietario aprobó la pieza)\s+«([^»]{3,100})»/);
  if (m) return m[1];
  const w = String(t || '').trim().split(/\s+/); return w.slice(0, 7).join(' ') + (w.length > 7 ? '…' : '');
}
// 2.0.21: lo aprobado que espera turno no le pide nada a Raúl: un rótulo que dice cuándo sigue; «Hacer ahora» chico y
// opcional; «Cancelar» dentro de «⋯».
function rotuloCola(o) {
  const aprobado = /^El propietario aprobó/.test(o.texto || '');
  const m = String(o.motivo || 'espera su turno').replace(/^En cola\s*·\s*/, '');
  return (aprobado ? 'Aprobado · en cola · ' : 'En cola · ') + m;
}
function accionesCola(o) {
  if (!['nueva', 'en_cola'].includes(o.estado)) return '';
  return `<div class="fila cola-acc">${o.urgente ? '' : `<button class="ghost chico" data-ahora="${o.id}">Hacer ahora</button>`}<details class="menu-mas"><summary aria-label="Más opciones">⋯</summary><button class="ghost chico" data-cancelar="${o.id}">Cancelar</button></details></div>`;
}
function tarjetaOrden(o) {
  const estado = o.estado === 'en_curso' ? `<span class="ok">Trabajando:</span> ${h(o.paso || 'Alción trabaja')}`
    : o.estado === 'en_cola' ? `<span class="muted">${h(rotuloCola(o))}</span>`
      : (S.laptopViva ? 'Recibida: la laptop la ordena por prioridad en segundos' : 'Espera a que prendas la laptop');
  return `<div class="card hilo-card" data-dest="o${h(o.hilo || o.id)}" style="--c:${colorNeg(o.negocio)}">${o.titulo ? `<div class="hilo-tit">${estrellas(o.etapa || 0)}<span>${h(o.titulo)}</span></div>` : ''}<div class="tit">${h(o.texto.slice(0, 220))}</div>
    <div class="muted peq">${h(nombreNegocio(o.negocio))} · ${o.tipo === 'produccion' ? 'producción' : o.tipo === 'rapida' ? 'consulta rápida' : ''}${o.urgente ? ' · urgente' : ''} · ${hace(o.creada)}</div>
    <div class="peq" style="margin-top:6px">${o.estado === 'en_curso' ? '<span class="pensando"><i></i><i></i><i></i></span> ' : ''}${estado}</div>
    ${accionesCola(o)}</div>`;
}

// 2.0.18 (Raúl: «no me muestra la miniatura»): si la propuesta trae miniatura o boceto, se ve antes de decidir.
async function tarjetaPropuesta(p) {
  let img = '';
  if (p.imagen) {
    try { const { data } = await sb.storage.from('vistas').createSignedUrl(p.imagen, 3600); if (data && data.signedUrl) img = `<img class="media" src="${h(data.signedUrl)}" alt="Miniatura de ${h(p.titulo)}" style="margin-top:8px">`; } catch (e) { }
  }
  return `<div class="card" data-dest="p${h(p.id)}"><div class="tit">${h(p.titulo)}</div>${img}
    <div class="muted peq">${h([p.formato, p.red, p.fecha_sugerida].filter(Boolean).join(' · '))}</div>
    ${p.gancho ? `<div style="margin-top:6px">«${h(p.gancho)}»</div>` : ''}
    ${p.idea ? `<div class="peq" style="margin-top:4px">${h(p.idea)}</div>` : ''}
    ${p.efemeride ? `<div class="muted peq">🎄 ${h(p.efemeride)}</div>` : ''}
    ${p.por_que ? `<div class="muted peq">Por qué: ${h(p.por_que)}</div>` : ''}
    ${img ? '' : '<div class="muted peq">Es una idea: todavía no tiene imagen. Con «Me gusta», Alción la produce y te la muestra en «Para validar».</div>'}
    ${!puede('ordenar', p.negocio) ? '' : `<div class="fila" style="margin-top:8px"><button class="ghost" data-prop="${h(p.id)}" data-d="no">No</button><button class="ghost" data-prop="${h(p.id)}" data-d="cambiar">Cambiar</button><button class="btn" data-prop="${h(p.id)}" data-d="me_gusta">Me gusta</button></div>`}</div>`;
}

function tarjetaPermiso(a) {
  // 2.0.32 (Raúl): «más detalles» = qué va a pasar y qué afecta, en palabras; el comando técnico queda aparte
  const partes = String(a.detalle || '').split('\n---COMANDO---\n'), explica = partes.length > 1 ? partes[0] : '', cmd = partes.length > 1 ? partes[1] : partes[0];
  return `<div class="card permiso" data-dest="a${h(a.id)}"><div class="peq muted">${h(nombreNegocio(a.negocio))} · ${hace(a.creada)}</div>
    <div class="tit" style="margin-top:2px">${h(a.que_hace || a.titulo)}</div>
    <div class="peq"><span class="warn">Pide tu sí porque es:</span> ${h(a.categoria || '')}</div>
    ${explica ? `<details style="margin-top:8px"><summary>Ver qué va a hacer y por qué</summary><div style="margin-top:6px;white-space:pre-wrap;font-size:16px;line-height:1.5">${h(explica)}</div></details>` : ''}
    ${cmd ? `<details class="peq" style="margin-top:6px"><summary class="muted">Ver el comando técnico</summary><div style="white-space:pre-wrap;word-break:break-all;margin-top:6px">${h(cmd).slice(0, 1200)}</div></details>` : ''}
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
    if (t.startsWith('video/')) html += `<video class="media" src="${h(a.url)}" controls playsinline preload="none" poster="" onerror="this.outerHTML='<p class=&quot;peq warn&quot;>Este video no se puede ver dentro de la app.</p>'"></video><div class="peq"><a href="${h(a.url)}" target="_blank" rel="noopener" style="color:var(--acc)">▶ Abrir el video aparte</a></div>`;
    else if (t.startsWith('audio/')) html += `<audio src="${h(a.url)}" controls style="width:100%"></audio>`;
    else if (!t.startsWith('image/')) html += `<div class="peq"><a href="${h(a.url)}" target="_blank" style="color:var(--acc)">Abrir ${h(a.nombre)}</a></div>`;
  }
  const faltan = (archivos || []).filter(a => !a.subido);
  if (faltan.length) html += `<div class="muted peq">${faltan.map(a => `${h(a.nombre)} (${h(a.motivo)}, está en la laptop)`).join(' · ')}</div>`;
  return html;
}

async function tarjetaResultado(r) {
  return `<div class="card" data-dest="r${h(r.id)}"><div class="tit">${h(r.titulo)}</div><div class="muted peq">${h(nombreNegocio(r.negocio))} · ${h(r.tipo)} · ${hace(r.creado)}</div>
    ${r.detalle ? `<div style="margin-top:8px;white-space:pre-wrap;font-size:16px;line-height:1.55;max-height:60vh;overflow:auto">${h(r.detalle)}</div>` : ''}
    ${await vistaArchivos(r.archivos)}
    ${puede('aprobar', r.negocio)
      ? `<div class="fila" style="margin-top:8px"><button class="ghost" data-res="${r.id}" data-d="no">No</button><button class="ghost" data-res="${r.id}" data-d="cambiar">Cambiar</button><button class="btn" data-res="${r.id}" data-d="me_gusta">Me gusta</button></div>`
      : `<div class="peq muted" style="margin-top:8px">La aprobación es del administrador: ya le llegó a su Bandeja.</div>${puede('ordenar', r.negocio) ? `<div class="fila" style="margin-top:6px"><button class="ghost" data-res="${r.id}" data-d="cambiar">Pedir un cambio</button></div>` : ''}`}</div>`;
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
// 2.0.38 (Raúl): los temas salen CERRADOS; el que tocas se queda como lo dejaste (8 horas sin volver y se cierra solo).
// Se abre solo lo que espera tu validación, y «● nuevo» marca lo que tiene respuesta sin ver.
const Temas = {
  leer: n => { try { return JSON.parse(localStorage.getItem(n)) || {}; } catch (e) { return {}; } },
  guardar: (n, v) => localStorage.setItem(n, JSON.stringify(Object.fromEntries(Object.entries(v).slice(-300)))),
  abierto(k, urgente) {
    const a = this.leer('temas-abiertos'), e = a[k];
    if (!e || Date.now() - e.t > 8 * 3600000) return !!urgente;
    e.t = Date.now(); this.guardar('temas-abiertos', a); return !!e.o;
  },
  tocar(k, o) { const a = this.leer('temas-abiertos'); delete a[k]; a[k] = { o, t: Date.now() }; this.guardar('temas-abiertos', a); },
  firma: os => { const u = os.find(x => x.respuesta); return u ? u.id + ':' + String(u.respuesta).length : ''; },
  iniciar(lista) { if (!localStorage.getItem('temas-vistos')) this.guardar('temas-vistos', Object.fromEntries(lista.map(([k, os]) => [k, this.firma(os)]))); },
  nuevo(k, os) { const f = this.firma(os); return !!f && this.leer('temas-vistos')[k] !== f; },
  visto(k, f) { const v = this.leer('temas-vistos'); delete v[k]; v[k] = f; this.guardar('temas-vistos', v); },
  irA(d) { const x = d.querySelector('[data-aqui]') || [...d.querySelectorAll('.burbuja-al,.burb-al')].pop(); if (x) { x.style.scrollMarginTop = '120px'; x.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
  activar(selector) {
    document.querySelectorAll(selector).forEach(d => {
      const s = d.querySelector('summary');
      if (d.open) this.visto(d.dataset.k, d.dataset.f);
      s.onclick = () => {
        const abre = !d.open; this.tocar(d.dataset.k, abre);
        if (abre) { this.visto(d.dataset.k, d.dataset.f); const n = s.querySelector('.nuevo'); if (n) n.remove(); setTimeout(() => this.irA(d), 60); }
      };
    });
  },
};
async function vOrdenes() {
  const m = $('#vista'), primera = !$('#o-lista'); if (!primera) ponerCaja(); else m.innerHTML = cajaOrden() + '<div id="o-lista"><p class="vacio">Cargando…</p></div>'; activarOrden(vOrdenes);
  await pintarOrdenes();
  const urgente = primera && !S.destino && document.querySelector('#o-lista details.hilo[open] [data-aqui]');
  if (urgente) Temas.irA(urgente.closest('details'));
}
// 2.0.17 (Raúl: «titila mientras piensa, parece un error»): al refrescar solo se reemplaza la lista, ya cargada,
// y los temas abiertos siguen abiertos. Antes se borraba y redibujaba toda la pantalla cada 8 segundos.
async function pintarOrdenes() {
  // 2.0.32 (Raúl): lo que espera validación se ve y se decide dentro de su tema, no solo en Hoy
  const [{ data }, { data: porValidar }] = await Promise.all([
    sb.from('ordenes').select('*').eq('negocio', S.negocio).order('creada', { ascending: false }).limit(30),
    sb.from('resultados').select('id,titulo,orden_id').eq('negocio', S.negocio).eq('estado', 'por_aprobar').limit(40)]);
  if (!$('#o-lista')) return;
  // 2.0.9: las órdenes de un mismo tema van juntas, con su título, su color y sus estrellas
  const grupos = new Map();
  (data || []).filter(o => !esResolutor(o)).forEach(o => { const k = o.hilo || o.id; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(o); });
  // 2.0.13: quién pidió y quién lo vio (lo marca la base al abrir esta pantalla)
  if (!S.yo.legado && (data || []).length) sb.rpc('marcar_vistas', { p_ids: data.map(o => o.id) }).then(() => {}, () => {});
  const quien = o => o.origen === 'revisor' ? '🔎 revisor del día' : (o.creado_por && o.creado_por !== S.usuario.id && S.yo.correos[o.creado_por]) ? 'pidió ' + S.yo.correos[o.creado_por] : '';
  const vistos = o => (o.vista_por || []).filter(u => u !== o.creado_por).length;
  const burbuja = o => `<div class="burbuja-yo">${o.origen === 'voz' ? '🎙 ' : ''}${h(o.texto)}<div class="muted peq">${hace(o.creada)}${quien(o) ? ' · ' + h(quien(o)) : ''}${vistos(o) ? ` · visto por ${vistos(o)}` : ''}</div></div>
    <div class="burbuja-al">${o.estado === 'lista' || o.estado === 'error' ? `<div class="respuesta">${mdLigero(o.respuesta)}</div>`
      : `<span class="muted">${o.estado === 'nueva' ? 'Recibida…' : o.estado === 'en_cola' ? '⏸ ' + h(rotuloCola(o)) : o.estado === 'cancelada' ? 'Cancelada' + (o.motivo ? ' · ' + h(o.motivo) : '') : `<span class="pensando"><i></i><i></i><i></i></span> ${h(o.paso || 'Alción está pensando')}`}</span>
         ${accionesCola(o)}`}</div>`;
  // 2.0.11: cada tema cerrado como un chat (título, estrellas, en qué va); al tocarlo se despliega la conversación
  // 2.0.12 (pedido de Raúl): arriba lo que falta; abajo, en «Listo», lo que cerró el circuito (✦✦✦: programado, o
  // la consulta o corrección ya hecha). Un tema listo vuelve arriba si se le escribe algo nuevo.
  const etapaDe = os => Math.max(...os.map(o => Math.max(o.etapa || 0, o.estado === 'lista' ? 1 : 0)));
  const vivoDe = os => ['nueva', 'en_cola', 'en_curso'].includes(os[0].estado);
  const entradas = [...grupos.entries()];
  Temas.iniciar(entradas);
  const listos = entradas.filter(([, os]) => etapaDe(os) >= 3 && !vivoDe(os)), abiertos = entradas.filter(e => !listos.includes(e));
  const pintar = lista => lista.map(([k, os], i) => {
    const raiz = os.find(o => o.id === k) || os[os.length - 1];
    const titulo = raiz.titulo || os.find(o => o.titulo)?.titulo || tituloCorto(raiz.texto);
    const etapa = Math.max(...os.map(o => Math.max(o.etapa || 0, o.estado === 'lista' ? 1 : 0)));
    const ult = os[0], vivo = ['nueva', 'en_cola', 'en_curso'].includes(ult.estado);
    const enQue = vivo ? (ult.estado === 'en_curso' ? 'Alción trabaja' : 'En cola') : ['Recibida', 'Entendida', 'Aprobada · falta programar', 'Programada'][etapa];
    return `<details class="hilo" data-k="${h(k)}" data-f="${h(Temas.firma(os))}" data-dest="o${h(k)}" style="--c:${colorNeg(S.negocio)}" ${Temas.abierto(k, (porValidar || []).some(r => os.some(o => o.id === r.orden_id))) ? 'open' : ''}><summary class="hilo-tit">${estrellas(etapa)}<span>${h(titulo)}${Temas.nuevo(k, os) ? '<b class="nuevo" style="color:#f2c46d;font-size:13px"> ● nuevo</b>' : ''}</span><small class="muted">${h(enQue)} · ${hace(ult.creada)}${os.length > 1 ? ` · ${os.length} mensajes` : ''}</small></summary>
      ${os.slice().reverse().map(burbuja).join('')}
      ${(porValidar || []).filter(r => os.some(o => o.id === r.orden_id)).map(r => `<div class="card" data-aqui style="border:1px solid var(--warn,#e6b84c);margin-top:10px"><b>Espera tu validación:</b> ${h(r.titulo || '')}<div class="fila" style="margin-top:8px"><button class="ghost" data-rv="${r.id}" data-d="no">No</button><button class="ghost" data-rv="${r.id}" data-d="cambiar">Cambiar</button><button class="btn" data-rv="${r.id}" data-d="me_gusta">Me gusta</button></div></div>`).join('')}
      ${puede('ordenar') ? `<div class="fila acciones-hilo"><button class="ghost" data-responder-hilo="${h(k)}" data-tit="${h(titulo)}">↩ Responder</button><button class="ghost" data-rapido="que" data-hilo="${h(k)}" data-tit="${h(titulo)}">¿Qué pasó?</button><button class="ghost" data-rapido="termina" data-hilo="${h(k)}" data-tit="${h(titulo)}">Termínalo</button></div>` : ''}</details>`;
  }).join('');
  pintarSin($('#o-lista'), `<p class="muted peq" style="margin:4px 2px 8px">✦ entendido · ✦✦ hecho y aprobado · ✦✦✦ programado o terminado</p>`
    + (abiertos.length ? pintar(abiertos) : (entradas.length ? '<p class="vacio">Nada pendiente: todo está listo.</p>' : '<p class="vacio">Todavía no hay órdenes para este negocio.</p>'))
    + (listos.length ? `<h2 style="margin-top:22px">✔ Listo (${listos.length})</h2><div class="listos">${pintar(listos)}</div>` : ''));
  Temas.activar('#o-lista details.hilo');
  document.querySelectorAll('[data-rv]').forEach(b => b.onclick = async e => {
    e.preventDefault();
    let comentario = null;
    if (b.dataset.d === 'cambiar') { comentario = prompt('¿Qué cambio quieres? Alción lo corrige en este tema.'); if (!comentario) return; }
    const { error } = await sb.from('resultados').update({ estado: b.dataset.d, comentario, decidido: new Date().toISOString() }).eq('id', b.dataset.rv).eq('estado', 'por_aprobar');
    if (error) return toast(error.message);
    toast({ me_gusta: 'Aprobado. Nada se publica sin tu sí aparte.', cambiar: 'Alción lo corrige y te avisa.', no: 'Descartado.' }[b.dataset.d]);
    vOrdenes();
  });
  document.querySelectorAll('[data-responder-hilo]').forEach(b => b.onclick = e => {
    e.preventDefault();
    S.respondiendo = { hilo: b.dataset.responderHilo, titulo: b.dataset.tit, negocio: S.negocio };
    vOrdenes().then(() => { const t = $('#o-texto'); if (t) { t.focus(); t.scrollIntoView({ block: 'center' }); } });
  });
  document.querySelectorAll('[data-rapido]').forEach(b => b.onclick = async e => {
    e.preventDefault();
    const t = b.dataset.tit;
    const texto = b.dataset.rapido === 'que'
      ? `¿Qué pasó con «${t}»? Dime en qué va, qué falta y quién lo tiene que hacer. Si te toca a ti, hazlo.`
      : `Termina «${t}» hasta el final. Lo que falte, hazlo tú; si algo no se puede como se pidió, haz la parte posible y dime cómo completar el resto.`;
    S.respondiendo = { hilo: b.dataset.hilo, titulo: t, negocio: S.negocio };
    b.disabled = true;
    const { error } = await enviarOrden(texto);
    S.respondiendo = null;
    if (error) return toast('No se envió: ' + error.message);
    toast(b.dataset.rapido === 'que' ? 'Le pregunté a Alción por ese tema.' : 'Alción lo termina y te avisa.');
    vOrdenes();
  });
  activarDecisiones();
}
const esResolutor = o => String(o.titulo || '').startsWith('Resolutor');   // 2.0.21: también la de procesos y la que ejecuta
// 2.0.15: negritas y listas simples en las respuestas (antes se veían los ** sin formato)
function mdLigero(t) {
  return h(t).replace(/\*\*([^*\n]{1,200})\*\*/g, '<b>$1</b>').replace(/(^|\n)[-•] /g, '$1• ').replace(/`([^`\n]{1,120})`/g, '<code>$1</code>')
    .replace(/(https:\/\/(?:drive|docs)\.google\.com\/[^\s<&]+)/g, '<a href="$1" target="_blank" rel="noopener" style="color:var(--acc)">Ver en Drive ↗</a>');
}

// ---------- Métricas ----------
async function vMetricas() {
  const m = $('#vista'); m.innerHTML = '<p class="vacio">Cargando métricas…</p>';
  if (S.negocio && !S.yo.legado) sb.rpc('pedir_metricas', { p_negocio: S.negocio }).then(() => {}, () => {});   // 2.0.15: datos frescos al abrir
  try { await vMetricasPintar(m); } catch (e) {
    m.innerHTML = `<p class="vacio">Una parte de Métricas falló al dibujarse (${h(e.message || e)}). Ya quedó anotado para el constructor; vuelve a intentarlo en un momento.</p>`;
    try { await sb.from('mejoras').insert({ texto: 'Métricas no se dibujó en el teléfono: ' + String(e.message || e).slice(0, 300), origen: 'telefono', tipo: 'error', estado: 'nueva', autor: S.usuario.id, negocio: S.negocio }); } catch (x) { }
  }
}
async function vMetricasPintar(m) {
  const verMeta = !S.yo.legado ? S.negocios.some(n => puede('meta', n.id)) : true;
  const [{ data }, { data: aprob }, mm] = await Promise.all([
    sb.from('metricas').select('*').order('fecha', { ascending: false }).limit(60),
    sb.from('ordenes').select('id,hilo,titulo,texto,etapa,negocio,creada').gte('etapa', 2).order('creada', { ascending: false }).limit(200),
    // 2.0.13: el gasto de Meta vive aparte y solo lo leen el administrador y quien tenga el permiso «meta»
    !S.yo.legado && verMeta ? sb.from('metricas_meta').select('*').order('fecha', { ascending: false }).limit(60) : Promise.resolve({ data: [] })]);
  const ult = {}; (data || []).forEach(r => { if (!ult[r.negocio]) ult[r.negocio] = r; });
  const metaDe = {}; ((mm && mm.data) || []).forEach(r => { if (!metaDe[r.negocio]) metaDe[r.negocio] = r.datos; });
  Object.values(ult).forEach(r => { if (!r.datos.meta && metaDe[r.negocio]) r.datos = { ...r.datos, meta: metaDe[r.negocio] }; if (!puede('meta', r.negocio)) r.datos = { ...r.datos, meta: null }; });
  // 2.0.11: lo aprobado que falta programar = temas cuya etapa máxima es ✦✦ (aprobado), por negocio
  const porProgramar = neg => {
    const g = new Map();   // (porProgramar)
    (aprob || []).filter(o => o.negocio === neg).forEach(o => { const k = o.hilo || o.id; const x = g.get(k); if (!x || (o.etapa || 0) > x.etapa) g.set(k, { etapa: o.etapa || 0, titulo: o.titulo || (x && x.titulo) || tituloCorto(o.texto) }); else if (!x.titulo && o.titulo) x.titulo = o.titulo; });
    return [...g.values()].filter(x => x.etapa === 2);
  };
  const d = (ult[S.negocio] || {}).datos;
  const todos = Object.values(ult).map(r => r.datos);
  const suma = k => todos.reduce((a, x) => a + (Number(x[k]) || 0), 0);
  const gasto = todos.reduce((a, x) => a + ((x.meta || {}).gasto_usd || 0), 0), res = todos.reduce((a, x) => a + ((x.meta || {}).resultados || 0), 0);
  let html = `<h2>${h(nombreNegocio(S.negocio))}</h2>`;
  { // 2.0.15 · Cómo vamos: lo primero y lo único que hace falta leer (el detalle queda plegado más abajo)
    const cv = d && d.como_vamos;
    if (cv) html += `<div class="card como-vamos ${h(cv.semaforo)}" id="m-como"><div class="cv-tit"><span class="semaforo"></span><b>Cómo vamos</b><small class="muted"> · actualizado ${hace((ult[S.negocio] || {}).actualizado)}</small></div>${cv.lineas.map(l => `<p>${h(l)}</p>`).join('')}</div>`;
  }
  { // 2.0.13: nunca un diagnóstico sin avisar que no se pudo verificar
    const sc = d && d.sin_conexion;
    if (sc) html += `<div class="card sin-conexion"><b>⚠ ${h(sc.texto)}</b><div class="peq">Lo de abajo puede estar desactualizado: no se pudo comprobar hoy. ${h(sc.detalle || '')}</div></div>`;
  }
  { // 2.0.19 · Afuera: análisis externo (base y rondas de lunes y jueves). Sin base no se crea contenido.
    const ae = d && d.analisis_externo;
    if (ae && !ae.base) html += `<div class="card sin-conexion" id="m-afuera"><b>🔎 Afuera: falta el análisis base</b><div class="peq">Primero se estudia la competencia, lo que buscan las personas, las tendencias y el lugar. Va primero en la cola${ae.encargado ? ' (ya está encargado en la laptop)' : ''}; mientras tanto el contenido sale igual, marcado con fiabilidad baja (−50 a −70 %).</div></div>`;
    else if (ae && ae.base) html += `<details class="card" id="m-afuera"><summary><b>🔎 Afuera</b> <small class="muted">· ${ae.tipo === 'base' ? 'análisis base' : 'ronda'} ${hace(ae.ultimo)} · lunes y jueves</small> <span class="ag-ver">Ver ▾</span></summary><div class="peq" style="white-space:pre-wrap;margin-top:8px">${mdLigero(ae.texto || '')}</div></details>`;
  }
  { // 2.0.11 · Agenda: programado y por programar, cerrada; se abre al tocarla
    const ag = (d && d.agenda) || {}, pp = porProgramar(S.negocio);
    const fecha = f => new Date(f.length > 10 ? f + 'Z' : f + 'T12:00:00Z').toLocaleString('es', { weekday: 'short', day: 'numeric', month: 'short', hour: f.length > 10 ? '2-digit' : undefined, minute: f.length > 10 ? '2-digit' : undefined });
    html += `<details class="card agenda" id="m-agenda"><summary><span class="ag-n"><b>${ag.programadas_7d != null ? ag.programadas_7d : '—'}</b><small>programadas<br>7 días</small></span>
      <span class="ag-n ${pp.length ? 'warn' : ''}"><b>${pp.length}</b><small>aprobadas sin<br>programar</small></span><span class="ag-ver">Ver ▾</span></summary>
      ${ag.falta ? `<p class="peq warn" style="margin:10px 0 0">⚠ ${h(ag.falta)}</p>` : ''}
      ${pp.length ? `<div class="ag-t">Por programar</div>${pp.map(x => `<div class="ag-i">✦✦ ${h(x.titulo)}${puede('programar') && !esAdmin() ? ` <button class="ghost peq" data-programar="${h(x.titulo)}">Programar</button>` : ''}</div>`).join('')}` : ''}
      ${ag.publicadas_7d ? `<div class="ag-t">Publicado en 7 días</div><div class="ag-i">${Object.entries(ag.publicadas_7d).map(([r, n]) => `${h(r)}: <b>${n}</b>`).join(' · ')}${d.nativas ? `<div class="muted peq">Incluye ${d.nativas.total} hechas directo en la red (nativas).</div>` : ''}</div>` : ''}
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
      ${puede('meta') ? `<div class="kpi"><span>Costo por resultado</span><b>${d.meta && d.meta.costo_por_resultado != null ? 'US$' + d.meta.costo_por_resultado : '—'}</b><span>${d.meta ? h(d.meta.tipo_resultado || '') + ' · ' + num(d.meta.resultados) : 'sin campañas leídas'}</span></div>
      <div class="kpi"><span>Inversión Meta</span><b>${d.meta ? 'US$' + num(d.meta.gasto_usd) : '—'}</b><span>${d.meta ? h(d.meta.desde) + ' a ' + h(d.meta.hasta) : ''}</span></div>` : ''}</div>`;
    if (d.empuje && (d.empuje.picos || []).length) html += `<div class="card peq">🚀 <b>El algoritmo empujó</b> el ${d.empuje.picos.map(p => `${h(p.dia)} (${num(p.impresiones)} vistas)`).join(', ')}: más del doble del promedio diario (${num(d.empuje.promedio_diario)}).</div>`;
    const redes = Object.entries(d.por_red || {}).filter(([, v]) => v.vistas);
    const max = Math.max(1, ...redes.map(([, v]) => v.vistas));
    if (redes.length) html += '<h2>Vistas por red</h2><div class="card">' + redes.map(([r, v]) => `<div class="barra"><span class="n">${h(r)}</span><span class="b" style="width:${Math.round(v.vistas * 60 / max)}%"></span><span>${num(v.vistas)}</span></div>`).join('') + '</div>';
    const mp = d.mejor_publicacion;
    const desglose = x => x.puntaje != null ? `💬 ${num(x.comentarios)} · ♥ ${num(x.me_gusta)} · ↗ ${num(x.compartidos)}` : `${num(x.interacciones)} interacciones`;
    if (mp && (mp.por_formato || []).length) html += `<h2>Lo mejor de cada formato · 30 días</h2><div class="card">${mp.por_formato.map(x => `<div class="ag-i"><b>Mejor ${h(String(x.formato || 'publicación').toLowerCase())}</b> · ${h(x.red)} · ${h(x.fecha)}<div class="peq">${h(x.texto.slice(0, 110))}</div><div class="muted peq">${desglose(x)} · entre ${num(x.comparadas)} de su tipo</div></div>`).join('')}
      <details class="peq" style="margin-top:8px"><summary class="muted">Cómo se elige · la mejor de cada red</summary><p class="muted" style="margin:6px 0">${h(mp.criterio)}</p>
        ${(mp.por_red || []).map(x => `<div class="ag-i"><b>${h(x.red)}</b>${x.formato ? ' · ' + h(x.formato) : ''} · ${desglose(x)}<div class="muted">${h(x.texto.slice(0, 90))}</div></div>`).join('')}
        ${(mp.sin_datos || []).length ? `<p class="muted" style="margin:6px 0 0">GoHighLevel no informa interacciones de ${h(mp.sin_datos.join(', '))}: sus comentarios no entran en la comparación.</p>` : ''}</details></div>`;
    else if (mp && mp.sin_detalle) html += `<h2>Lo mejor de cada formato · 30 días</h2><div class="card peq">${h(mp.texto)}</div>`;
    else if (mp) html += `<h2>Mejor publicación · 30 días</h2><div class="card"><div class="peq">${h(mp.texto)}</div><div class="muted peq">${h(mp.red)} · ${h(mp.fecha)} · ${desglose(mp)}</div></div>`;
    if (d.medicion) { try { html += `<details class="card detalle-med" id="m-detalle"><summary><b>Detalle del crecimiento</b> <span class="muted peq">· embudo, escalera de niveles, barra y criterios (lo analiza Alción)</span></summary>${pintarMedicion(d.medicion)}</details>`; } catch (e) { html += `<p class="muted peq">El detalle no se pudo mostrar (${h(e.message)}).</p>`; } }
    if ((d.sugerencias || []).length) html += `<h2>Optimizaciones sugeridas</h2><div class="card">${d.sugerencias.map(s => `<div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)"><span style="font-size:20px">${{ conectar: '🔗', publicar: '📅', repartir: '⚖️', probar: '🌱', medir: '📊' }[s.tipo] || '💡'}</span><span>${h(s.texto)}</span></div>`).join('')}
      <div class="fila" style="margin-top:10px"><button class="ghost" id="m-sug">Que Alción me ayude con esto</button></div></div>`;
    if (d.vistas_por_publicacion && !d.vistas_por_publicacion.disponible) html += `<details class="peq card"><summary class="muted">¿Y las vistas de cada publicación?</summary><p class="muted" style="margin:6px 0">${h(d.vistas_por_publicacion.por_que)}</p><p class="muted" style="margin:0">${h(d.vistas_por_publicacion.senal)}</p></details>`;
    html += `<p class="muted peq">Fuentes: ${h((d.fuentes || []).join(' · '))}. Actualizado ${hace(ult[S.negocio].actualizado)}.</p>`;
  }
  html += `<h2>Toda la agencia</h2><div class="kpis">
    <div class="kpi"><span>Seguidores nuevos</span><b>${num(suma('seguidores_nuevos'))}</b><span>${todos.length} negocios</span></div>
    <div class="kpi"><span>Alcance y vistas</span><b>${num(suma('alcance'))}</b><span>últimos 7 días</span></div>
    <div class="kpi"><span>Conversaciones</span><b>${num(suma('conversaciones_30d'))}</b><span>30 días</span></div>
    ${verMeta ? `<div class="kpi"><span>Costo por resultado</span><b>${res ? 'US$' + (gasto / res).toFixed(2) : '—'}</b><span>US$${num(Math.round(gasto))} invertidos</span></div>` : ''}</div>`;
  m.innerHTML = html;
  document.querySelectorAll('[data-programar]').forEach(b => b.onclick = async e => {
    e.preventDefault();
    const { error } = await sb.from('ordenes').insert({ negocio: S.negocio, origen: 'texto', creado_por: S.usuario.id, titulo: b.dataset.programar.slice(0, 120),
      texto: `Programa en GoHighLevel la pieza ya aprobada por el administrador «${b.dataset.programar}», en su fecha de la parrilla o en el próximo hueco bueno. Solo lo aprobado: si no está aprobada, no la programes y avísame.` });
    toast(error ? error.message : 'Enviado: Alción la programa (lo aprobado por el administrador).');
  });
  const bs = $('#m-sug');
  if (bs) bs.onclick = async () => {
    const lista = (d.sugerencias || []).map(s => '- ' + s.texto).join('\n');
    const { error } = await sb.from('ordenes').insert({ negocio: S.negocio, origen: 'texto', creado_por: S.usuario.id,
      texto: `Revisa estas optimizaciones sugeridas para mejores resultados y dime en pocas líneas cuál conviene primero, qué haces tú y qué tengo que hacer yo (por ejemplo, conectar o iniciar sesión en alguna red). No publiques ni conectes nada sin mi sí.\n${lista}` });
    toast(error ? error.message : 'Enviado a Alción: te responde en Órdenes.');
  };
}

// ---------- Bandeja de comentarios y mensajes ----------
// 2.0.21: una línea de la Bandeja que pide algo de Raúl lleva al lugar exacto donde se arregla ([destino:{…}]).
function destinoEn(t) { const m = String(t || '').match(/\[destino:(\{.*?\})\]/); if (!m) return null; try { return JSON.parse(m[1]); } catch (e) { return null; } }
function sinDestino(t) { return String(t || '').replace(/\s*\[destino:\{.*?\}\]/, ''); }
async function vBandeja() {
  const m = $('#vista'); if (!$('#b-lista')) m.innerHTML = '<div id="b-lista"><p class="vacio">Cargando…</p></div>';
  const [com, ap, hr, hs, ho] = await Promise.all([
    sb.from('comentarios').select('*').eq('negocio', S.negocio).in('estado', ['nuevo', 'aprobada', 'error']).order('publicado', { ascending: false }).limit(40),
    sb.from('aprobaciones').select('*').eq('estado', 'esperando').order('creada', { ascending: false }),
    sb.from('aprobaciones').select('*').neq('estado', 'esperando').order('respondida', { ascending: false }).limit(15),
    sb.from('resultados').select('id,negocio,titulo,estado,decidido,creado').order('creado', { ascending: false }).limit(15),
    sb.from('ordenes').select('id,negocio,texto,titulo,respuesta,estado,terminada,creada,origen').order('creada', { ascending: false }).limit(60)]);
  // 2.0.12 (pedido de Raúl): después de «Sí», saber en qué terminó. El permiso se pidió dentro de la orden que Alción
  // estaba haciendo en ese negocio a esa hora; su estado dice si la tarea se terminó.
  const finDe = a => {
    const t = new Date(a.respondida).getTime();
    const o = a.orden ? (ho.data || []).find(x => x.id === a.orden) : (ho.data || []).filter(o => o.negocio === a.negocio && new Date(o.creada).getTime() <= t && (!o.terminada || new Date(o.terminada).getTime() >= t - 60000))
      .sort((x, y) => new Date(y.creada) - new Date(x.creada))[0];   // (sin `orden`: se deduce por negocio y hora)
    if (!o) return null;
    if (o.estado === 'lista') return `✔ Tarea terminada: ${(o.titulo || o.respuesta || o.texto || '').split('**').join('').slice(0, 110)}`;
    if (o.estado === 'error') return `⚠️ La tarea no se pudo terminar: ${(o.respuesta || '').slice(0, 110)}`;
    if (o.estado === 'cancelada') return '· La tarea se canceló';
    return '⏳ Alción sigue con la tarea…';
  };
  const hist = [
    ...(hr.data || []).map(a => ({ f: a.respondida, t: `${{ aprobada: '✅ Aprobaste', rechazada: a.nota ? '💬 Respondiste' : '⛔ Rechazaste', vencida: '⌛ Sin respuesta', cancelada: '· Cancelada' }[a.estado] || a.estado}: ${a.que_hace || a.titulo}${a.nota ? ` («${a.nota}»)` : ''}`, n: a.negocio, fin: a.estado === 'aprobada' ? finDe(a) : null })),
    ...(hs.data || []).map(r => ({ f: r.decidido || r.creado, t: `${{ por_aprobar: '🖼️ Para validar', me_gusta: '👍 Te gustó', cambiar: '✏️ Pediste cambios', no: '👎 Descartaste' }[r.estado]}: ${r.titulo}`, n: r.negocio })),
    ...(ho.data || []).filter(o => ['lista', 'error', 'cancelada'].includes(o.estado)).slice(0, 15).map(o => ({ f: o.terminada || o.creada,
      dest: o.origen === 'revisor' ? destinoEn(o.respuesta) : null,
      t: o.origen === 'revisor' && o.estado === 'lista' && o.respuesta ? `🔎 ${sinDestino(o.respuesta).slice(0, 260)}`
        : `${{ lista: '✔️ Orden lista', error: '⚠️ No se pudo', cancelada: '· Cancelaste' }[o.estado]}: ${o.texto.slice(0, 90)}`, n: o.negocio }))]
    .filter(x => x.f).sort((a, b) => new Date(b.f) - new Date(a.f)).slice(0, 30);
  const data = com.data;
  const corr = await correccionesFundador();             // 2.0.15: el fundador las ve y ordena resolver
  const caja = $('#b-lista'); if (!caja) return;
  // 2.0.33 (Raúl: «las 12 correcciones arriba y lo que me pide abajo está al revés»): primero lo que espera tu sí;
  // las correcciones de la app (para el constructor) van plegadas más abajo
  const corrPlegadas = corr ? `<details class="plegado" style="margin-top:14px"><summary>Correcciones de la app para el constructor (toca para ver)</summary>${corr}</details>` : '';
  // 2.0.34 (Raúl: «estoy en Discípulos y la bandeja me muestra Aquí Contigo»): aquí solo el cliente elegido; lo de otros, en un aviso.
  const mias = (ap.data || []).filter(a => !a.negocio || a.negocio === S.negocio), fuera = (ap.data || []).filter(a => a.negocio && a.negocio !== S.negocio);
  const avisoFuera = fuera.length ? `<div class="card aviso-otros"><b>🔔 En otros clientes:</b> ${[...new Set(fuera.map(a => a.negocio))].map(n => `<button class="ghost chico" data-cambiar-neg="${h(n)}">${h(nombreNegocio(n))} (${fuera.filter(a => a.negocio === n).length})</button>`).join(' ')}<div class="peq muted">Toca uno para abrir ese cliente y decidir allí.</div></div>` : '';
  pintarSin(caja, `<h2>Alción te pide en ${h(nombreNegocio(S.negocio))} (${mias.length})</h2>` + avisoFuera + (mias.map(tarjetaPermiso).join('') || '<p class="vacio">Nada esperando tu sí en este cliente.</p>') + corrPlegadas
    + (() => {   // 2.0.8: solo los 3 últimos a la vista; el resto, plegado (pedido de Raúl)
      hist.splice(0, hist.length, ...hist.filter(x => !x.n || x.n === S.negocio));   // 2.0.34: historial del cliente elegido
      const fila = x => `<div class="peq" style="padding:6px 0;border-bottom:1px solid var(--line)">${h(x.t)}${x.dest ? ` <button class="ghost chico" data-ir='${h(JSON.stringify(x.dest))}'>Arreglarlo ›</button>` : ''}${x.fin ? `<div class="${x.fin.startsWith('⚠') ? 'warn' : x.fin.startsWith('✔') ? 'ok' : 'muted'}">${h(x.fin)}</div>` : ''}<div class="muted">${h(nombreNegocio(x.n))} · ${hace(x.f)}</div></div>`;
      if (!hist.length) return `<h2>Historial</h2><div class="card"><span class="muted">Sin movimientos todavía.</span></div>`;
      return `<h2>Historial</h2><div class="card">${hist.slice(0, 3).map(fila).join('')}${hist.length > 3
        ? `<details class="plegado"><summary>Ver todo el historial (${hist.length - 3} más)</summary>${hist.slice(3).map(fila).join('')}</details>` : ''}</div>`;
    })()
    + `<h2>Comentarios y mensajes de ${h(nombreNegocio(S.negocio))}</h2>` + ((data || []).map(c => `<div class="card"><div class="tit">${h(c.autor || 'Alguien')} <span class="muted peq">· ${h(c.red || '')} · ${hace(c.publicado)}</span></div>
    <div>${h(c.texto)}</div>${c.enlace ? `<div class="peq"><a href="${h(c.enlace)}" target="_blank" style="color:var(--acc)">Ver publicación</a></div>` : ''}
    ${c.estado === 'aprobada' ? `<div class="muted peq" style="margin-top:6px">Respuesta aprobada: «${h(c.respuesta)}». Se envía desde la laptop.</div>` :
      !puede('aprobar', c.negocio) ? `<div class="muted peq" style="margin-top:6px">Responder es enviar: lo aprueba el administrador.</div>` : `<textarea rows="2" id="r-${h(c.id)}" style="margin-top:8px">${h(c.respuesta_sugerida || '')}</textarea>
      <div class="fila" style="margin-top:6px"><button class="ghost" data-ign="${h(c.id)}">Ignorar</button><button class="btn" data-resp="${h(c.id)}">Aprobar respuesta</button></div>`}</div>`).join('')
    || '<p class="vacio">Todavía no llegan comentarios aquí: la lectura de comentarios de GoHighLevel y Meta es la próxima entrega. Responder siempre pedirá tu aprobación.</p>'));
  activarResolver(vBandeja);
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
  if (!puede('subir')) { m.innerHTML = `<h2>Material para ${h(nombreNegocio(S.negocio))}</h2><div class="card peq muted">Para subir material a este negocio, el administrador debe darte el permiso «Subir material».</div>`; return; }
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
  e.innerHTML = (data || []).map(c => `<div class="card peq"><b>${h(c.nombre)}</b> · ${hace(c.creado)}<br><span class="${c.estado === 'en_laptop' ? 'ok' : c.estado === 'error' ? 'bad' : 'muted'}">${{ subida: 'Ya está · entra al plan en cuanto la computadora lo baje', en_laptop: 'Ya está en el plan y en la carpeta del cliente', error: 'Error al bajar' }[c.estado]}</span></div>`).join('') || '<p class="vacio">Nada enviado todavía.</p>';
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
  toast('Listo, ya está: ' + nombre + ' entra al plan de ' + nombreNegocio(negocio) + '.'); return true;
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
// 2.0.18: promedio de tokens leídos por orden (7 días frente a la semana anterior), medido en la laptop.
function milesTok(n) { return n == null ? '—' : n >= 1e6 ? (n / 1e6).toLocaleString('es', { maximumFractionDigits: 1 }) + ' M' : Math.round(n / 1000).toLocaleString('es') + ' mil'; }
function usoPorOrden(u) {
  if (!u || u.promedio_7d == null) return '<span class="muted">Se mide cuando la laptop haga órdenes esta semana.</span>';
  const c = u.cambio_pct;
  return `Esta semana: <b>${milesTok(u.promedio_7d)}</b> por orden (${u.ordenes_7d} órdenes)` +
    (u.promedio_semana_anterior != null ? ` · semana anterior: ${milesTok(u.promedio_semana_anterior)} (${u.ordenes_semana_anterior})` : '') +
    (c != null ? ` · <span class="${c <= 0 ? 'ok' : 'warn'}">${c > 0 ? '+' : ''}${c} %</span>` : '') +
    '<div class="muted" style="margin-top:4px">Es lo que Alción lee de tu plan de Claude en cada orden. Menos es mejor, con la misma calidad.</div>';
}
function vAjustes() {
  $('#vista').innerHTML = `<h2>Correcciones y cambios de la app</h2><div class="card">
      <p class="peq muted" style="margin-top:0">Ideas, cambios o errores de esta app o de CGE (no de un cliente). Llegan directo al constructor, que las aprueba y las convierte en una versión nueva. Aquí ves en qué va cada una.</p>
      <div class="orden"><textarea id="m-texto" rows="3" placeholder="Ej.: quiero crear un cliente nuevo hablando"></textarea><button class="mic" id="m-mic" aria-label="Dictar">🎙</button></div>
      <input type="file" id="m-foto" accept="image/*" multiple hidden><div id="m-fotos" class="m-fotos"></div>
      <div class="fila" style="margin-top:8px"><button class="ghost" id="m-adjuntar">📷 Adjuntar captura</button><button class="btn" id="m-enviar">Enviar al buzón</button></div>
      <div id="m-lista" style="margin-top:10px"><span class="muted peq">Cargando…</span></div></div>
    ${esAdmin() ? `<h2>Usuarios</h2><div class="card"><p class="peq muted" style="margin-top:0">Invita a tu equipo (por ejemplo, tu Community Manager), elige qué negocios ve y qué puede hacer. Quién pidió, quién vio y quién aprobó queda registrado.</p>
      ${S.yo.legado ? '<p class="peq warn">Falta activar los usuarios en la nube (migración 2.0.13). Cuando esté, este botón funciona.</p>' : ''}
      <div class="fila"><button class="btn" id="a-usuarios"${S.yo.legado ? ' disabled' : ''}>Usuarios y permisos</button></div></div>` : ''}
    ${esAdmin() ? `<h2>Uso de Alción por orden</h2><div class="card peq" id="a-uso">${usoPorOrden((S.equipo && S.equipo.uso || {}).por_orden)}</div>` : ''}
    ${esAdmin() ? `<h2>Presupuesto de investigación</h2><div class="card" id="a-presupuesto"><span class="muted peq">Cargando…</span></div>` : ''}
    <h2>Recorridos</h2><div class="card"><p class="peq muted" style="margin-top:0">Te muestro la app paso a paso: toca aquí, mira allá.</p>
      <div class="fila"><button class="ghost" id="g-ver">Recorrido completo</button><button class="ghost" id="g-nov">Novedades de esta versión</button><a class="ghost" href="instalacion.html" target="_blank" rel="noopener" style="display:inline-block;text-decoration:none;text-align:center">Guía de instalación</a></div></div>
    <h2>Cuenta</h2><div class="card"><div class="peq muted">Sesión: ${h(S.usuario.email)}</div>
    <input id="a-clave" type="password" placeholder="Contraseña nueva (mínimo 10 caracteres)" style="margin-top:10px">
    <div class="fila" style="margin-top:8px"><button class="btn" id="a-cambiar">Cambiar contraseña</button></div></div>
    <div class="card"><div class="fila"><button class="ghost" id="a-avisos">Probar aviso</button><button class="ghost" id="a-sonido">Sonidos: ${Sonidos.activo() ? 'sí' : 'no'}</button><button class="ghost" id="a-salir">Salir</button></div></div>
    <h2>Cómo funciona</h2><div class="card peq">
      <p style="margin-top:0">Esta app es tu <b>control remoto</b>: Alción no vive en el teléfono. Tus órdenes viajan a la nube y la <b>laptop</b> las recoge y las hace con Alción. Luego te devuelve el resultado aquí.</p>
      <p>No necesitas tener Claude abierto en el teléfono. Sí necesitas la laptop prendida con CGE abierto (o en la bandeja). Si está apagada, tus órdenes esperan y se hacen al prenderla.</p>
      <p style="margin-bottom:0">Las órdenes grandes (videos, carruseles) se ponen <b>en cola por prioridad</b>: primero lo que vence antes y el negocio con menos publicaciones programadas. Si tu sesión de 5 horas de Claude va alta, Alción espera a que se renueve. «Hacer ahora» la adelanta.</p>
      <p class="peq" style="margin-bottom:0"><b>Cómo leer Hoy (2.0.21):</b> ${INFO_BARRA} Lo aprobado que espera turno no te pide nada: vive en Órdenes con su rótulo «Aprobado · en cola · sigue a las…». Lo pospuesto vuelve solo el día que dijiste.</p></div>
    <p class="muted peq">Nada se publica, gasta ni envía sin tu sí. Las claves de las herramientas viven solo en la laptop.</p>`;
  $('#a-cambiar').onclick = async () => {
    const c = $('#a-clave').value; if (c.length < 10) return toast('Mínimo 10 caracteres.');
    const { error } = await sb.auth.updateUser({ password: c }); toast(error ? error.message : 'Contraseña cambiada.'); $('#a-clave').value = '';
  };
  $('#a-sonido').onclick = e => { Sonidos.poner(!Sonidos.activo()); e.target.textContent = 'Sonidos: ' + (Sonidos.activo() ? 'sí' : 'no'); };
  $('#a-avisos').onclick = () => avisar('CGE', `Así te llegarán los avisos de Alción (${new Date().toLocaleTimeString()}).`);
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
  if ($('#a-usuarios')) $('#a-usuarios').onclick = () => mostrar('usuarios');
  if ($('#a-presupuesto')) pintarPresupuesto();
  $('#a-salir').onclick = async () => { await olvidarPush(); await sb.auth.signOut(); location.reload(); };
}

// ---------- 2.0.14: embudo, escalera de niveles, barra de crecimiento y criterios (nada se inventa: «sin dato») ----------
function pintarMedicion(md) {
  const NF = { reel: 'Reels', carrusel: 'Carruseles', imagen: 'Imágenes', historia: 'Historias', texto: 'Textos' };
  const OBJ = { atraer: '🧲 Atraer', mantener: '🤝 Mantener', convertir: '💬 Convertir' };
  const val = v => v == null ? '—' : (Math.abs(v) >= 100 ? num(Math.round(v)) : String(Math.round(v * 10) / 10).replace('.', ','));
  const e = md.embudo || { cuenta: {} };
  let x = `<h2>Embudo de la semana</h2><div class="card" id="m-embudo"><div class="kpis emb">${['atraer', 'mantener', 'convertir'].map(o =>
    `<div class="kpi"><span>${OBJ[o]}</span><b class="${(e.cuenta || {})[o] ? '' : 'warn'}">${(e.cuenta || {})[o] || 0}</b><span>${h(((e.embudo || {})[o] || {}).formato || '')}</span></div>`).join('')}</div>
    <p class="peq" style="margin:8px 0 0">${h(e.texto || '')}</p></div>`;
  x += `<h2>Escalera de niveles</h2><div class="card" id="m-escalera">${(md.escalera || []).map(s => `<details class="esc"><summary><span class="esc-n">${s.nivel || '–'}</span> ${h(s.linea)}</summary>
    ${(s.camino || []).length ? s.camino.slice().reverse().map(c => `<div class="ag-i"><b>Nivel ${c.nivel}</b> · ${h(c.fecha)} · ${h(c.red || '')}<div class="peq">${c.enlace ? `<a href="${h(c.enlace)}" target="_blank">${h(c.texto)}</a>` : h(c.texto)}</div><div class="muted peq">Subió por: ${h(c.por_que || '')} · puntaje ${val(c.puntaje)}</div></div>`).join('') : '<div class="muted peq">Todavía sin camino.</div>'}
    ${(s.intentos || []).map(i => `<div class="muted peq">↺ ${h(i.fecha)}: ${h(i.resultado)}</div>`).join('')}</details>`).join('')}
    <details class="peq" style="margin-top:6px"><summary class="muted">Cómo se sube</summary><p class="muted" style="margin:6px 0">Nivel 1: la mejor de su formato en 30 días. Alción crea una tanda de 3 o 4 piezas inspiradas en ella, cambiando una sola cosa. A los 7 a 10 días, si la mejor de la tanda supera al récord, se sube; si no, se prueba otro ángulo y no se baja. ${h(md.puntaje || '')}</p></details></div>`;
  const b = md.barra || { lineas: [] };
  x += `<h2>Barra de crecimiento</h2><div class="card" id="m-barra"><p class="peq" style="margin:0 0 6px"><b class="ok">${b.arriba || 0} ↑</b> · <b class="bad">${b.abajo || 0} ↓</b> · ${h(b.texto || '')}</p>
    ${(b.lineas || []).map(l => `<div class="ag-i peq"><b class="${l.flecha === '↑' ? 'ok' : l.flecha === '↓' ? 'bad' : 'muted'}">${l.flecha}</b> ${h(NF[l.formato] || l.formato)} · ${h(l.nombre)}: <b>${val(l.actual)}</b> <span class="muted">(antes ${val(l.anterior)}${l.cambio_pct != null ? `, ${l.cambio_pct > 0 ? '+' : ''}${val(l.cambio_pct)} %` : ''}${l.nota ? ' · ' + h(l.nota) : ''})</span></div>`).join('') || '<div class="muted peq">Sin dos meses de datos todavía.</div>'}</div>`;
  if ((md.empuja || []).length) x += `<div class="card peq">🚀 <b>El algoritmo empuja</b>: ${md.empuja.map(p => `«${h(p.texto)}» (${num(p.vistas)} vistas)`).join(' · ')}. Repetir y variar ese tipo de pieza.</div>`;
  if ((md.aprendizajes || []).length) x += `<h2>Lo que aprendimos</h2><div class="card">${md.aprendizajes.map(a => `<div class="ag-i peq">💡 ${h(a.texto)}</div>`).join('')}</div>`;
  const fi = md.fichas || {};
  x += `<h2>Criterios por formato</h2><div class="card" id="m-criterios"><p class="muted peq" style="margin:0 0 6px">${h(md.regla || '')} Fichas: ${fi.con_ficha_30d || 0} de ${fi.piezas_30d || 0} piezas de 30 días${fi.en_automatico ? ` · <span class="warn">${fi.en_automatico} en automático</span>` : ''}.</p>
    ${(md.criterios || []).map(c => `<details class="peq"><summary><b>${h(c.nombre)}</b> · ${OBJ[c.objetivo] || ''} · ${c.piezas_30d} piezas</summary>
      ${c.criterios.map(k => `<div class="ag-i">${h(k.nombre)}: ${k.sin_dato ? `<span class="warn">sin dato</span><div class="muted">${h(k.como_conseguirlo || '')}</div>` : `<b>${val(k.valor)}</b> <span class="muted">promedio · ${h(k.fuente)}</span>`}</div>`).join('')}</details>`).join('')}
    ${(md.fuentes || []).length ? `<details class="peq"><summary class="muted">De dónde sale cada dato</summary>${md.fuentes.map(f => `<div class="ag-i"><b>${h(f.fuente)}</b> · ${h(f.estado)}${f.da ? `<div class="muted">Da: ${h(f.da)}</div>` : ''}${f.no_da ? `<div class="muted">No da: ${h(f.no_da)}</div>` : ''}</div>`).join('')}</details>` : ''}
    ${md.ab ? `<p class="muted peq" style="margin:8px 0 0">🧪 ${h(md.ab.texto)}${md.ab.ultima_propuesta ? ' Última propuesta: ' + h(md.ab.ultima_propuesta.slice(0, 10)) + '.' : ''}</p>` : ''}</div>`;
  return x;
}

// ---------- 2.0.13: presupuesto de investigación por cliente (Tavily 1.000 créditos y Apify USD 5 al mes) ----------
async function pintarPresupuesto() {
  const { data } = await sb.from('metricas').select('negocio,datos,fecha').order('fecha', { ascending: false }).limit(30);
  const ult = {}; (data || []).forEach(r => { if (!ult[r.negocio] && r.datos && r.datos.presupuesto) ult[r.negocio] = r.datos.presupuesto; });
  const e = $('#a-presupuesto'); if (!e) return;
  const filas = Object.entries(ult);
  if (!filas.length) { e.innerHTML = '<span class="muted peq">Todavía sin datos: la laptop los sube con las métricas.</span>'; return; }
  const p0 = filas[0][1], topes = p0.topes || { tavily: 1000, apify: 5 };
  const barra = (v, tope, txt) => `<div class="barra"><span class="n">${txt}</span><span class="b" style="width:${Math.min(60, Math.round((v || 0) * 60 / tope))}%;${(v || 0) > tope * .8 ? 'background:var(--warn)' : ''}"></span><span>${txt.startsWith('Apify') ? 'US$' + (v || 0).toFixed(2) : num(v || 0)}</span></div>`;
  e.innerHTML = `<p class="peq muted" style="margin-top:0">Lo gastado en ${h(p0.mes)}. Topes del mes para toda la agencia: Tavily ${num(topes.tavily)} créditos · Apify US$${topes.apify}.</p>
    ${barra(p0.total.tavily, topes.tavily, 'Tavily (total)')}${barra(p0.total.apify, topes.apify, 'Apify (total)')}
    ${filas.map(([neg, p]) => `<div class="ag-t">${h(nombreNegocio(neg))}</div>${barra(p.negocio.tavily, topes.tavily, 'Tavily')}${barra(p.negocio.apify, topes.apify, 'Apify')}`).join('')}
    <p class="peq muted" style="margin-bottom:0">${h(p0.nota || '')}</p>`;
}

// ---------- 2.0.13: Ajustes → Usuarios (invitar, ver estado, cambiar permisos, quitar acceso) ----------
const WEB = 'https://rccarrillo75-bit.github.io/alcion-cge/';
async function vUsuarios() {
  const m = $('#vista');
  if (!esAdmin() || S.yo.legado) { m.innerHTML = '<p class="vacio">Solo el administrador de la cuenta gestiona usuarios.</p>'; return; }
  m.innerHTML = '<p class="vacio">Cargando usuarios…</p>';
  const [mi, inv, mn, cu, au, vie] = await Promise.all([
    sb.from('miembros').select('id,user_id,correo,rol,estado,cuenta,creado').eq('cuenta', S.yo.cuenta).order('creado'),
    sb.from('invitaciones').select('*').eq('cuenta', S.yo.cuenta).is('usada', null).is('anulada', null).order('creada', { ascending: false }),
    sb.from('miembro_negocios').select('*'),
    sb.from('cuentas').select('*').eq('id', S.yo.cuenta).maybeSingle(),
    sb.from('auditoria').select('*').eq('cuenta', S.yo.cuenta).order('cuando', { ascending: false }).limit(20),
    sb.from('invitaciones').select('*').eq('cuenta', S.yo.cuenta).is('usada', null).order('creada', { ascending: false }).limit(30)]);
  const cuenta = cu.data || {};
  const gente = (mi.data || []).filter(x => x.rol !== 'taller');
  const pend = (inv.data || []).filter(i => new Date(i.vence) > new Date());
  const activosCorreo = new Set((mi.data || []).filter(x => x.estado === 'activo').map(x => (x.correo || '').toLowerCase()));
  const vistos = new Set(pend.map(i => i.correo.toLowerCase()));
  const vencidas = (vie.data || []).filter(i => { const c = i.correo.toLowerCase(); if (vistos.has(c) || activosCorreo.has(c)) return false; vistos.add(c); return true; }).slice(0, 8);
  const permisosDe = id => (mn.data || []).filter(x => x.miembro === id);
  const usados = gente.filter(g => g.estado === 'activo').length + pend.length;
  const etiquetas = ps => ps.map(p => (PERMISOS.find(x => x[0] === p) || [p, p])[1]).join(' · ') || 'solo ver';
  m.innerHTML = `<h2>Usuarios de ${h(cuenta.nombre || 'tu cuenta')}</h2>
    <div class="card peq"><b>${usados} de ${cuenta.asientos || '—'} asientos</b> · plan ${h(cuenta.plan || '—')} · cuenta ${h(cuenta.estado || '—')}</div>
    <div class="fila" style="margin:4px 0 10px"><button class="btn" id="u-invitar">＋ Invitar a alguien</button></div>
    ${gente.map(g => `<div class="card"><div class="tit">${h(g.correo)}${g.user_id === S.usuario.id ? ' <span class="muted peq">(tú)</span>' : ''}</div>
      <div class="peq"><span class="chip ${g.estado === 'activo' ? 'ok' : 'warn'}">${h(NOMBRE_ROL[g.rol] || g.rol)}${g.estado !== 'activo' ? ' · sin acceso' : ''}</span></div>
      ${g.rol === 'colaborador' ? permisosDe(g.id).map(x => `<div class="peq" style="margin-top:6px"><b>${h(nombreNegocio(x.negocio))}</b>: <span class="muted">${h(etiquetas(x.permisos))}</span></div>`).join('') || '<div class="peq muted">Sin negocios asignados.</div>' : ''}
      ${['fundador', 'taller'].includes(g.rol) || g.user_id === S.usuario.id ? '' : `<div class="fila" style="margin-top:8px">${g.estado === 'activo'
        ? `<button class="ghost" data-u-quitar="${g.id}">Quitar acceso</button><button class="ghost" data-u-editar="${g.id}">Cambiar permisos</button>`
        : `<button class="ghost" data-u-devolver="${g.id}">Devolver acceso</button>`}</div>`}</div>`).join('')}
    ${pend.length ? `<h2>Invitaciones pendientes</h2>${pend.map(i => `<div class="card"><div class="tit">${h(i.correo)}</div>
      <div class="peq muted">${h(NOMBRE_ROL[i.rol])} · vence ${new Date(i.vence).toLocaleDateString('es', { day: 'numeric', month: 'short' })}${i.rol === 'colaborador' ? ' · ' + h(i.negocios.map(nombreNegocio).join(', ')) : ''}</div>
      <div class="peq" style="margin-top:6px">Código: <b style="letter-spacing:.15em">${h(i.codigo)}</b></div>
      <div class="fila" style="margin-top:8px"><button class="ghost" data-i-anular="${i.id}">Anular</button><button class="btn" data-i-compartir="${i.id}">Enviar de nuevo</button></div></div>`).join('')}` : ''}
    ${vencidas.length ? `<h2>Invitaciones vencidas o anuladas</h2>${vencidas.map(i => `<div class="card"><div class="tit">${h(i.correo)}</div>
      <div class="peq muted">${h(NOMBRE_ROL[i.rol] || i.rol)} · ${i.anulada ? 'anulada' : 'venció'} el ${new Date(i.anulada || i.vence).toLocaleDateString('es', { day: 'numeric', month: 'short' })}${i.rol === 'colaborador' ? ' · ' + h((i.negocios || []).map(nombreNegocio).join(', ')) : ''}</div>
      <div class="fila" style="margin-top:8px"><button class="btn" data-i-reinvitar="${i.id}">Volver a invitar (código nuevo)</button></div></div>`).join('')}` : ''}
    <h2>Quién hizo qué</h2><div class="card">${(au.data || []).map(a => `<div class="peq" style="padding:5px 0;border-bottom:1px solid var(--line)">${h(a.quien_correo || 'la laptop')} ${h(a.que)}${a.sobre ? ' · ' + h(a.sobre.includes('@') ? a.sobre : nombreNegocio(a.sobre)) : ''}${a.detalle && a.detalle.titulo ? ` «${h(a.detalle.titulo.slice(0, 70))}»` : ''}<div class="muted">${hace(a.cuando)}</div></div>`).join('') || '<span class="muted peq">Sin movimientos todavía.</span>'}</div>
    <div class="fila" style="margin-top:12px"><button class="ghost" id="u-volver">← Ajustes</button></div>`;
  $('#u-volver').onclick = () => mostrar('ajustes');
  $('#u-invitar').onclick = () => formularioUsuario(cuenta);
  document.querySelectorAll('[data-u-editar]').forEach(b => b.onclick = () => {
    const g = gente.find(x => x.id === b.dataset.uEditar); const ps = permisosDe(g.id);
    formularioUsuario(cuenta, { miembro: g.id, correo: g.correo, rol: g.rol, negocios: ps.map(x => x.negocio), permisos: (ps[0] || {}).permisos || [] });
  });
  document.querySelectorAll('[data-u-quitar]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Quitarle el acceso? Deja de ver todo al instante. Lo que hizo queda en el historial.')) return;
    const { error } = await sb.rpc('quitar_acceso', { p_miembro: b.dataset.uQuitar }); toast(error ? error.message : 'Acceso quitado.'); vUsuarios();
  });
  document.querySelectorAll('[data-u-devolver]').forEach(b => b.onclick = async () => {
    const { error } = await sb.rpc('devolver_acceso', { p_miembro: b.dataset.uDevolver });
    toast(error ? error.message : 'Acceso devuelto. Revisa sus negocios y permisos con «Cambiar permisos».'); vUsuarios();
  });
  document.querySelectorAll('[data-i-anular]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Anular la invitación? El código deja de servir.')) return;
    const { error } = await sb.rpc('anular_invitacion', { p_id: b.dataset.iAnular }); toast(error ? error.message : 'Invitación anulada.'); vUsuarios();
  });
  document.querySelectorAll('[data-i-reinvitar]').forEach(b => b.onclick = async () => {
    const i = vencidas.find(x => x.id === b.dataset.iReinvitar); b.disabled = true;
    const { data, error } = await sb.rpc('invitar', { p_correo: i.correo, p_cuenta: S.yo.cuenta, p_rol: i.rol, p_negocios: i.negocios || [], p_permisos: i.permisos || [] });
    b.disabled = false; if (error) return toast(error.message);
    if (data && data.ya_tenia_usuario) { toast(`${i.correo} ya tenía acceso a Alción: quedó agregado a tu cuenta.`); return vUsuarios(); }
    compartirInvitacion(cuenta, i.correo, data.codigo, i.rol); vUsuarios();
  });
  document.querySelectorAll('[data-i-compartir]').forEach(b => b.onclick = () => {
    const i = pend.find(x => x.id === b.dataset.iCompartir); compartirInvitacion(cuenta, i.correo, i.codigo, i.rol);
  });
}

function formularioUsuario(cuenta, editar) {
  const d = $('#d-alta'), A = editar ? { ...editar } : { rol: 'colaborador', negocios: S.negocio ? [S.negocio] : [], permisos: ['ordenar', 'subir'] };
  const roles = [['colaborador', 'Colaborador', 'Ve solo los negocios que elijas; su trabajo te llega para aprobar.'],
    ['admin', 'Administrador', 'Lo mismo que tú en esta cuenta: crea usuarios y negocios, aprueba publicar, gastar y enviar.']]
    .concat(S.yo.rol === 'fundador' && !editar ? [['fundador', 'Fundador', 'Ve todas las cuentas de la plataforma. Máximo 3.']] : []);
  const pintar = () => {
    d.innerHTML = `<h2>${editar ? 'Permisos de ' + h(A.correo) : 'Invitar a alguien'}</h2>
      ${editar ? '' : `<label>Correo</label><input id="u-correo" type="email" value="${h(A.correo || '')}" placeholder="correo@ejemplo.com">`}
      <label>Rol</label><div class="lista-clientes">${roles.map(([k, t, x]) => `<button class="ghost${A.rol === k ? ' on' : ''}" data-rol="${k}" style="text-align:left"><b>${t}</b><div class="peq muted">${x}</div></button>`).join('')}</div>
      ${A.rol === 'colaborador' ? `<label>Negocios que ve</label><div class="chips">${S.negocios.map(n => `<button class="ghost${A.negocios.includes(n.id) ? ' on' : ''}" data-neg="${h(n.id)}">${h(n.nombre)}</button>`).join('')}</div>
        <label>Qué puede hacer</label>${PERMISOS.map(([k, t, x]) => `<label class="permiso-op"><input type="checkbox" data-perm="${k}"${A.permisos.includes(k) ? ' checked' : ''}> <span><b>${t}</b><br><span class="peq muted">${x}</span></span></label>`).join('')}
        <p class="peq muted">Sin marcar nada, solo mira. Nunca puede cambiar la estrategia de crecimiento (competencia, métricas internas, cliente ideal, identidad).</p>` : ''}
      <div class="fila" style="margin-top:14px"><button class="ghost" id="u-cancelar">Cancelar</button><button class="btn" id="u-ok">${editar ? 'Guardar' : 'Crear invitación'}</button></div>`;
    d.querySelectorAll('[data-rol]').forEach(b => b.onclick = () => { leer(); A.rol = b.dataset.rol; pintar(); });
    d.querySelectorAll('[data-neg]').forEach(b => b.onclick = () => { const n = b.dataset.neg; A.negocios = A.negocios.includes(n) ? A.negocios.filter(x => x !== n) : A.negocios.concat(n); b.classList.toggle('on'); });
    d.querySelectorAll('[data-perm]').forEach(c => c.onchange = () => { A.permisos = [...d.querySelectorAll('[data-perm]:checked')].map(x => x.dataset.perm); });
    $('#u-cancelar').onclick = () => d.close();
    $('#u-ok').onclick = async () => {
      leer();
      if (!editar && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(A.correo || '')) return toast('Escribe un correo válido.');
      if (A.rol === 'colaborador' && !A.negocios.length) return toast('Elige al menos un negocio.');
      const b = $('#u-ok'); b.disabled = true;
      if (editar) {
        const { error } = await sb.rpc('cambiar_acceso', { p_miembro: A.miembro, p_rol: A.rol, p_negocios: A.rol === 'colaborador' ? A.negocios : [], p_permisos: A.rol === 'colaborador' ? A.permisos : [] });
        b.disabled = false; if (error) return toast(error.message);
        d.close(); toast('Permisos guardados. Se aplican al instante.'); return vUsuarios();
      }
      const { data, error } = await sb.rpc('invitar', { p_correo: A.correo, p_cuenta: S.yo.cuenta, p_rol: A.rol,
        p_negocios: A.rol === 'colaborador' ? A.negocios : [], p_permisos: A.rol === 'colaborador' ? A.permisos : [] });
      b.disabled = false; if (error) return toast(error.message);
      d.close(); vUsuarios();
      if (data.ya_tenia_usuario) toast(`${A.correo} ya tenía acceso a Alción: quedó agregado a tu cuenta.`);
      else compartirInvitacion(cuenta, A.correo, data.codigo, A.rol);
    };
  };
  const leer = () => { const c = $('#u-correo'); if (c) A.correo = c.value.trim().toLowerCase(); };
  pintar(); if (!d.open) d.showModal();
}

async function compartirInvitacion(cuenta, correo, codigo, rol) {
  const texto = `Te invito a Alción (Cognisium Growth Engine) en ${cuenta.nombre || 'mi agencia'}, como ${(NOMBRE_ROL[rol] || rol).toLowerCase()}.\n\n`
    + `CÓMO TENER LA APP\n`
    + `• iPhone: abre ${WEB} en Safari, toca Compartir (el cuadrito con la flecha) → «Añadir a pantalla de inicio» → Añadir.\n`
    + `• Android: te mando aparte el archivo Alcion-CGE.apk; ábrelo, toca Instalar y, si te pregunta por «apps desconocidas», dale permiso solo a esa vez.\n`
    + `• Computadora: abre ${WEB} en el navegador; no hay que instalar nada.\n\n`
    + `CÓMO ENTRAR\n1) Abre la app y toca «Tengo invitación».\n`
    + `2) Escribe este mismo correo: ${correo}, este código: ${codigo} y una contraseña nueva.\n`
    + `3) Te llega un correo de confirmación: ábrelo en el mismo teléfono y toca el enlace (si después ves una página de error, no pasa nada: ya quedó confirmado). Vuelve a la app y entra con tu correo y contraseña.\n\nEl código vence en 7 días.`;
  const d = $('#d-alta');
  d.innerHTML = `<h2>Invitación lista</h2><p class="peq">Envíale este mensaje a <b>${h(correo)}</b> por WhatsApp o correo. Sin el código no puede entrar.</p>
    <div class="card peq" style="white-space:pre-wrap">${h(texto)}</div>
    <div class="fila" style="margin-top:12px"><button class="ghost" id="ci-copiar">Copiar</button><button class="ghost" id="ci-wa">WhatsApp</button><button class="btn" id="ci-compartir">Compartir</button></div>
    <div class="fila" style="margin-top:8px"><button class="ghost" id="ci-cerrar">Cerrar</button></div>`;
  $('#ci-copiar').onclick = async () => { try { await navigator.clipboard.writeText(texto); toast('Copiado.'); } catch (e) { toast('No se pudo copiar: mantén presionado el texto.'); } };
  $('#ci-wa').onclick = () => { const u = 'https://wa.me/?text=' + encodeURIComponent(texto); if (P.Browser) P.Browser.open({ url: u }); else window.open(u, '_blank'); };
  $('#ci-compartir').onclick = async () => {
    try { if (P.Share) await P.Share.share({ title: 'Invitación a Alción', text: texto }); else if (navigator.share) await navigator.share({ title: 'Invitación a Alción', text: texto }); else { await navigator.clipboard.writeText(texto); toast('Copiado: pégalo donde quieras.'); } } catch (e) { }
  };
  $('#ci-cerrar').onclick = () => d.close();
  if (!d.open) d.showModal();
}

// ---------- 2.0.13: pestaña Plataforma (solo fundadores): cuentas, asientos y todas las correcciones ----------
async function vPlataforma() {
  const m = $('#vista');
  if (S.yo.rol !== 'fundador') { m.innerHTML = '<p class="vacio">Solo para fundadores.</p>'; return; }
  m.innerHTML = '<p class="vacio">Cargando la plataforma…</p>';
  const [pl, me] = await Promise.all([sb.rpc('plataforma'), sb.from('mejoras').select('*').order('creada', { ascending: false }).limit(60)]);
  if (pl.error || !pl.data) { m.innerHTML = `<p class="vacio">No se pudo leer la plataforma${pl.error ? ': ' + h(pl.error.message) : ''}. Vuelve a abrir la pestaña.</p>`; return; }
  const cuentas = pl.data.cuentas || [], nombre = id => (cuentas.find(c => c.id === id) || {}).nombre || '—';
  const abiertas = (me.data || []).filter(x => !['hecha', 'descartada'].includes(x.estado)), hechas = (me.data || []).filter(x => ['hecha', 'descartada'].includes(x.estado));
  const fila = x => `<div class="mejora"><span class="chip ${x.estado === 'hecha' ? 'ok' : x.prioridad === 'urgente' ? 'bad' : ''}">${x.prioridad === 'urgente' && x.estado !== 'hecha' ? '⚡ ' : ''}${h(ESTADO_MEJORA[x.estado] || x.estado)}${x.version ? ' · ' + h(x.version) : ''}</span>
    <span class="peq muted"> ${h(nombre(x.cuenta))} · ${h(String(S.yo.correos[x.autor] || x.origen).endsWith('.invalid') ? 'la laptop (automático)' : S.yo.correos[x.autor] || x.origen)} · ${hace(x.creada)}</span><div>${h(x.texto.slice(0, 220))}</div>
    ${x.respuesta ? `<div class="peq muted">${mdLigero(x.respuesta.slice(0, 500))}</div>` : ''}
    ${!['hecha', 'descartada'].includes(x.estado) ? `<div class="fila" style="margin-top:6px"><button class="ghost" data-descartar="${x.id}">No se hará</button><button class="btn" data-resolver="${x.id}">${x.resolver_pedido ? 'Pedido ✓ · otra vez' : 'Resolver ya'}</button></div>` : ''}</div>`;
  const fd = await chatFundadores();
  m.innerHTML = `<h2>Plataforma</h2>${fd}<p class="peq muted">Fundadores: ${h((pl.data.fundadores || []).join(', '))} (máximo 3).</p>
    ${cuentas.map(c => `<div class="card"><div class="tit">${h(c.nombre)} <span class="chip ${c.estado === 'activa' ? 'ok' : 'warn'}">${h(c.estado)}</span></div>
      <div class="peq muted">${h(c.tipo)} · plan ${h(c.plan)} · ${c.miembros + c.invitaciones} de ${c.asientos} asientos (${c.invitaciones} invitaciones) · ${c.negocios} negocios</div>
      <div class="peq">${c.correcciones_abiertas} correcciones abiertas</div></div>`).join('')}
    <h2>Correcciones de todas las cuentas</h2><div class="card">${abiertas.map(fila).join('') || '<span class="muted peq">Nada pendiente.</span>'}
      ${hechas.length ? `<details class="plegado"><summary>Hechas (${hechas.length})</summary>${hechas.map(fila).join('')}</details>` : ''}</div>
    <p class="peq muted">Pagos y suscripciones irán en una web aparte; la estructura (plan, asientos, estado) ya está lista.</p>`;
  activarResolver(vPlataforma);
  activarChatFundadores(vPlataforma);
}
// ---------- 2.0.35: Maya (chat interno oculto; solo fundadores) ----------
async function chatFundadores() {
  const { data, error } = await sb.from('fundadora').select('*').order('creada', { ascending: false }).limit(40);
  if (error) return `<div class="card fd"><div class="tit">✦ Maya · la constructora</div><p class="peq muted">Falta activar el chat en la nube (migración cge_235 en Supabase).</p></div>`;
  escucharFundadora();
  const estado = x => x.estado === 'en_curso' ? ' · trabajando…' : x.estado === 'nueva' ? ' · en espera' : x.estado === 'error' ? ' · no se pudo' : '';
  const accion = x => !(x.accion && x.accion.tipo === 'publicar') ? '' : x.decision
    ? `<div class="peq">${x.decision === 'si' ? (x.ejecutada ? '✓ Aprobada · publicando o publicada' : '✓ Aprobada · empieza en un momento') : '✗ No por ahora'}</div>`
    : `<div class="fila" style="margin-top:6px"><button class="ghost" data-fd-no="${x.id}">No por ahora</button><button class="btn" data-fd-si="${x.id}">Sí, publícala ${h(x.accion.version)}</button></div>`;
  const burb = x => `<div class="fd-msg fd-${h(x.rol)}"><div class="peq muted">${h(x.autor_nombre || x.rol)} · ${hace(x.creada)}${estado(x)}</div>
    <div>${mdLigero(String(x.texto).slice(0, 4000))}</div>${x.paso && x.estado === 'en_curso' ? `<div class="peq muted">${h(x.paso)}</div>` : ''}${accion(x)}</div>`;
  const esResumen = x => x.accion && x.accion.tipo === 'resumen';
  const resumenes = (data || []).filter(esResumen), vivos = (data || []).filter(x => !esResumen(x));
  return `<div class="card fd"><div class="tit">✦ Maya · la constructora <span class="chip">solo fundadores</span></div>
    <p class="peq muted">Su chat interno y la constructora de la plataforma: conoce toda la app, corrige con pruebas, toma sola los pedidos de Plataforma y publica solo con su sí.</p>
    ${resumenes.length ? `<details class="plegado"><summary>Temas cerrados (${resumenes.length})</summary>${resumenes.map(burb).join('')}</details>` : ''}
    <div id="fd-lista" class="fd-lista">${vivos.slice().reverse().map(burb).join('') || '<span class="peq muted">Escríbele lo que necesiten de la app.</span>'}</div>
    ${vivos.length ? '<button class="ghost" id="fd-cerrar">Tema resuelto: cerrar</button>' : ''}
    <div class="fila" style="margin-top:8px"><textarea id="fd-texto" rows="2" placeholder="Pídele algo a Maya…" style="flex:1"></textarea><button class="btn" id="fd-enviar">Enviar</button></div></div>`;
}
function activarChatFundadores(despues) {
  const b = $('#fd-enviar');
  if (b) b.onclick = async () => {
    const t = $('#fd-texto').value.trim(); if (!t) return;
    b.disabled = true;
    const { error } = await sb.from('fundadora').insert({ rol: 'fundador', texto: t, estado: 'nueva', autor: S.usuario.id, autor_nombre: (S.usuario.email || 'Fundador').split('@')[0] });
    b.disabled = false;
    if (error) return toast('No se pudo: ' + error.message);
    $('#fd-texto').value = ''; toast('Enviado: Maya lo toma en la laptop.'); despues && despues();
  };
  const c = $('#fd-cerrar');
  if (c) c.onclick = async () => {
    if (!confirm('Se guarda un resumen y la conversación se borra para siempre. ¿Cerrar el tema?')) return;
    const { error } = await sb.from('fundadora').insert({ rol: 'fundador', texto: 'Cerrar este tema', estado: 'nueva', accion: { tipo: 'cerrar' }, autor: S.usuario.id, autor_nombre: (S.usuario.email || 'Fundador').split('@')[0] });
    toast(error ? 'No se pudo: ' + error.message : 'Maya guarda el resumen y borra la conversación.'); despues && despues();
  };
  document.querySelectorAll('[data-fd-si],[data-fd-no]').forEach(x => x.onclick = async () => {
    const si = !!x.dataset.fdSi, id = x.dataset.fdSi || x.dataset.fdNo;
    if (si && !confirm('¿Publicar esta versión en la computadora, el teléfono y la web?')) return;
    const { error } = await sb.from('fundadora').update({ decision: si ? 'si' : 'no', decidida_por: S.usuario.id, decidida: new Date().toISOString() }).eq('id', id);
    toast(error ? 'No se pudo: ' + error.message : si ? 'Listo: Alción la publica ahora.' : 'Anotado: no se publica.'); despues && despues();
  });
  const l = $('#fd-lista'); if (l) l.scrollTop = l.scrollHeight;
}
// canal aparte: si la tabla todavía no existe, no tumba los avisos de siempre
function escucharFundadora() {
  if (S.canalFd || S.yo.rol !== 'fundador') return;
  S.canalFd = sb.channel('cge-fundadora').on('postgres_changes', { event: '*', schema: 'public', table: 'fundadora' }, p => {
    if (p.eventType === 'INSERT' && p.new.rol === 'alcion') avisar('Maya', String(p.new.texto).slice(0, 90), null, { vista: 'plataforma' });
    if (S.vista === 'plataforma' && !tecleando()) vPlataforma();
  }).subscribe();
}
// 2.0.15: «Resolver ya» (fundador): Alción lo vuelve a revisar como urgente y, si es del programa, sube arriba en el buzón del constructor
function activarResolver(despues) {
  document.querySelectorAll('[data-resolver]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const { error } = await sb.rpc('pedir_resolver', { p_id: b.dataset.resolver, p_prioridad: 'urgente' });
    toast(error ? 'No se pudo: ' + error.message : 'Pedido: Alción lo revisa ya y, si es del programa, va primero al constructor.');
    despues && despues();
  });
  document.querySelectorAll('[data-descartar]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Marcar que no se hará?')) return;
    const { error } = await sb.rpc('descartar_mejora', { p_id: b.dataset.descartar });
    toast(error ? 'No se pudo: ' + error.message : 'Marcada como «no se hará».');
    despues && despues();
  });
}
// 2.0.15: en la Bandeja del fundador, las correcciones que esperan, con su botón
async function correccionesFundador() {
  if (S.yo.rol !== 'fundador') return '';
  const { data } = await sb.from('mejoras').select('*').in('estado', ['nueva', 'recibida', 'en_construccion']).order('creada', { ascending: false }).limit(20);
  if (!(data || []).length) return '';
  return `<h2>Correcciones esperando (${data.length})</h2><div class="card">${data.map(x => `<div class="mejora"><span class="chip ${x.prioridad === 'urgente' ? 'bad' : ''}">${x.prioridad === 'urgente' ? '⚡ urgente' : h(ESTADO_MEJORA[x.estado] || x.estado)}</span> <span class="peq muted">${hace(x.creada)}</span>
    <div>${h(x.texto.slice(0, 160))}</div>${x.respuesta ? `<div class="peq muted">${mdLigero(x.respuesta.slice(0, 300))}</div>` : ''}
    <div class="fila" style="margin-top:6px"><button class="ghost" data-descartar="${x.id}">No se hará</button><button class="btn" data-resolver="${x.id}">${x.resolver_pedido ? 'Pedido ✓ · otra vez' : 'Resolver ya'}</button></div></div>`).join('')}</div>`;
}

const ESTADO_MEJORA = { nueva: 'Enviada', recibida: 'Recibida',en_construccion: 'En construcción', hecha: 'Hecha', descartada: 'No se hará' };
async function listaMejoras() {
  const { data } = await sb.from('mejoras').select('*').order('creada', { ascending: false }).limit(20);
  const e = $('#m-lista'); if (!e) return;
  const tarjeta = m => `<div class="mejora"><span class="chip ${m.estado === 'hecha' ? 'ok' : m.estado === 'descartada' ? 'warn' : ''}">${h(ESTADO_MEJORA[m.estado] || m.estado)}${m.version ? ' · ' + h(m.version) : ''}</span>
    <span class="peq muted"> ${h((m.autor && m.autor !== S.usuario.id ? 'Pedida por ' + (S.yo.correos[m.autor] || 'alguien de tu cuenta') : `Pedida por ti (${(NOMBRE_ROL[S.yo.rol] || '').toLowerCase()})`) + ({ telefono: ' desde el teléfono', computadora: ' desde la computadora', alcion: ' a Alción en el chat de un cliente' }[m.origen] || ''))} · ${hace(m.creada)}</span>
    <div>${h(m.texto.slice(0, 220))}${(m.capturas || []).length ? ` <span class="peq muted">· 📷 ${m.capturas.length}</span>` : ''}</div>${m.respuesta ? `<div class="peq muted">${mdLigero(m.respuesta)}</div>` : ''}</div>`;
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
    if (P.LocalNotifications) { await P.LocalNotifications.requestPermissions(); try { await P.LocalNotifications.createChannel({ id: 'alcion-galactico', name: 'Avisos de Alción', description: 'Sonido galáctico de Alción', importance: 4, sound: 'alcion_aviso.wav', vibration: true }); } catch (e) { } }
    else if (window.Notification && Notification.permission === 'default') await Notification.requestPermission();
  } catch (e) { }
}
// 2.0.36: avisos con la app CERRADA (Firebase). El teléfono guarda su «dirección de avisos» en la nube y la laptop
// envía el aviso. Con la app abierta el aviso lo da la propia app (el sistema no muestra el de Firebase); con la app
// en segundo plano y Firebase activo, la app calla para que no suene dos veces.
async function registrarPush() {
  const PN = P.PushNotifications;
  if (!NATIVO || !PN || S.pushIniciado) return;
  S.pushIniciado = true;
  try {
    let st = await PN.checkPermissions();
    if (st.receive === 'prompt' || st.receive === 'prompt-with-rationale') st = await PN.requestPermissions();
    if (st.receive !== 'granted') return;
    PN.addListener('registration', async t => {
      S.pushToken = t && t.value;
      if (!S.pushToken) return;
      const { error } = await sb.rpc('registrar_dispositivo', { p_token: S.pushToken, p_plataforma: 'android' });
      S.pushListo = !error;                  // sin la migración cge_236 sigue todo como antes (avisos en vivo)
    });
    PN.addListener('registrationError', () => { S.pushListo = false; });
    PN.addListener('pushNotificationActionPerformed', a => {
      let d = null; try { d = JSON.parse((a && a.notification && a.notification.data && a.notification.data.destino) || 'null'); } catch (e) { }
      irA(d && d.vista ? d : { vista: 'inicio' });
    });
    await PN.register();
  } catch (e) { S.pushListo = false; }
}
async function olvidarPush() {
  try { if (S.pushToken) await sb.from('dispositivos_push').delete().eq('token', S.pushToken); } catch (e) { }
}
let idAviso = 1;
const AVISOS = {};                         // 2.0.15: clave de la tarea → id del aviso, para quitarlo al resolverse
// 2.0.21: todo aviso lleva su destino {vista, negocio, id}: al tocarlo se abre esa vista, ese cliente y esa tarjeta.
function yaAvisado(k) {                     // 2.0.31: un mismo aviso suena una sola vez cada 12 horas (queda guardado)
  let v = []; try { v = JSON.parse(localStorage.getItem('avisados') || '[]').filter(x => Array.isArray(x) && Date.now() - x[1] < 43200000); } catch (e) { v = []; }
  if (v.some(x => x[0] === k)) return true;
  v.push([k, Date.now()]); localStorage.setItem('avisados', JSON.stringify(v.slice(-300))); return false;
}
function textoPermiso(a) { return `¿Apruebas esto? ${a.que_hace || a.titulo}${a.categoria ? ` (es: ${a.categoria})` : ''}`; }
function textoResultado(r) { return `Mira «${r.titulo}»${r.tipo ? ` (${r.tipo})` : ''} y di Me gusta, Cambiar o No. No se publica sin tu sí aparte.`; }
function avisar(titulo, cuerpo, clave, destino) {
  if (yaAvisado(titulo + '|' + cuerpo)) return;
  // 2.0.36: en segundo plano, lo que la laptop ya avisa por Firebase no se repite aquí
  if (S.enFondo && S.pushListo && /^(Alción pide tu sí|Valida una pieza|Nueva propuesta|Listo ·|No se pudo|Cliente creado|Maya)/.test(titulo)) return;
  try { Sonidos.sonar(/no se pudo|error|fall/i.test(titulo) ? 'negativo' : (/lista|creado|aprobad/i.test(titulo) ? 'positivo' : 'aviso')); } catch (e) { }
  try {
    if (P.LocalNotifications) { const id = idAviso++; if (clave) AVISOS[clave] = id; return P.LocalNotifications.schedule({ notifications: [{ id, channelId: 'alcion-galactico', title: titulo, body: cuerpo, extra: { destino: destino || null } }] }); }
    if (window.Notification && Notification.permission === 'granted') { const n = new Notification(titulo, { body: cuerpo }); n.onclick = () => { window.focus(); irA(destino); n.close(); }; return n; }
  } catch (e) { }
  toast(titulo + ': ' + cuerpo);
}
async function irA(d) {
  if (!d || !d.vista) return;
  if (d.negocio && S.negocios.find(n => n.id === d.negocio) && d.negocio !== S.negocio) { S.negocio = d.negocio; localStorage.setItem('negocio', S.negocio); $('#negocio').value = S.negocio; $('#vista').innerHTML = ''; }
  S.destino = d;
  await mostrar(d.vista);
  resaltar(d);
}
// Abre el cliente y la tarjeta, la resalta y hace scroll hasta ella. Si ya no existe (se resolvió): «Esto ya quedó listo».
async function resaltar(d) {
  if (!d || S.resaltando) return;
  if (!d.id) { S.destino = null; return; }                 // destino de pantalla (por ejemplo Ajustes → Conexiones)
  S.resaltando = true;
  try {
    for (let i = 0; i < 25; i++) {
      const el = d.id && document.querySelector(`[data-dest="${CSS.escape(d.id)}"]`);
      if (el) {
        for (let p = el; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
        if (el.tagName === 'DETAILS') el.open = true;
        el.classList.add('resaltado'); setTimeout(() => el.classList.remove('resaltado'), 3500);
        el.scrollIntoView({ behavior: 'smooth', block: 'center' }); S.destino = null; return;
      }
      await new Promise(r => setTimeout(r, 200));
    }
    S.destino = null;
    const linea = await resumenDestino(d);
    const v = $('#vista'); if (v) v.insertAdjacentHTML('afterbegin', `<div class="card listo-ya"><b>✔ Esto ya quedó listo</b>${linea ? `<div class="peq muted">${h(linea)}</div>` : ''}</div>`);
  } finally { S.resaltando = false; }
}
async function resumenDestino(d) {
  const id = String(d.id || ''), t = { a: 'aprobaciones', r: 'resultados', p: 'propuestas', o: 'ordenes' }[id[0]];
  if (!t) return '';
  try {
    const { data } = await sb.from(t).select('*').eq('id', id.slice(1)).maybeSingle();
    if (!data) return '';
    const est = { aprobada: 'aprobada', rechazada: 'respondida', me_gusta: 'aprobada', cambiar: 'con cambios pedidos', no: 'descartada', lista: 'lista', cancelada: 'cerrada' }[data.estado] || data.estado;
    return `«${(data.titulo || data.que_hace || data.texto || '').slice(0, 90)}» · ${est}`;
  } catch (e) { return ''; }
}
function quitarAviso(clave) {
  const id = AVISOS[clave]; if (!id) return; delete AVISOS[clave];
  try { if (P.LocalNotifications) P.LocalNotifications.cancel({ notifications: [{ id }] }); } catch (e) { }
}
function escucharCambios() {
  if (S.canal) return;
  S.canal = sb.channel('cge')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'resultados' }, p => { avisar(`Valida una pieza · ${nombreNegocio(p.new.negocio)}`, textoResultado(p.new), 'r' + p.new.id, { vista: 'inicio', negocio: p.new.negocio, id: 'r' + p.new.id }); refrescar(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'resultados' }, p => { if (p.new.estado !== 'por_aprobar') quitarAviso('r' + p.new.id); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'aprobaciones' }, p => { if (p.new.estado !== 'esperando') quitarAviso('a' + p.new.id); refrescar(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'aprobaciones' }, p => { avisar(`Alción pide tu sí · ${nombreNegocio(p.new.negocio)}`, textoPermiso(p.new), 'a' + p.new.id, { vista: 'inicio', negocio: p.new.negocio, id: 'a' + p.new.id }); refrescar(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'altas' }, async p => {
      if (!['lista', 'error'].includes(p.new.estado)) return;
      avisar(p.new.estado === 'lista' ? 'Cliente creado' : 'No se pudo crear el cliente', p.new.respuesta || '');
      if (p.new.estado === 'lista') { await cargarNegocios(); if (p.new.negocio) { S.negocio = p.new.negocio; localStorage.setItem('negocio', S.negocio); $('#negocio').value = S.negocio; mostrar('ordenes'); } }
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'mejoras' }, p => { if (S.yo.rol === 'fundador' && p.new.prioridad === 'urgente' && p.old.prioridad !== 'urgente') avisar('Corrección urgente', p.new.texto.slice(0, 90)); if (p.new.estado === 'hecha') avisar('Mejora lista', `${p.new.texto.slice(0, 80)}${p.new.version ? ' · versión ' + p.new.version : ''}`); if (S.vista === 'ajustes') listaMejoras(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'propuestas' }, p => { avisar(`Nueva propuesta · ${nombreNegocio(p.new.negocio)}`, p.new.titulo, null, { vista: 'inicio', negocio: p.new.negocio, id: 'p' + p.new.id }); refrescar(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'equipos' }, () => estadoLaptop())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ordenes' }, p => {
      const dest = { vista: 'ordenes', negocio: p.new.negocio, id: 'o' + (p.new.hilo || p.new.id) };
      if (p.new.origen !== 'revisor' && !esResolutor(p.new)) {
        if (p.new.estado === 'lista' && p.old.estado !== 'lista') avisar(`Listo · ${nombreNegocio(p.new.negocio)}`, p.new.titulo || tituloCorto(p.new.texto), null, dest);
        if (p.new.estado === 'error' && p.old.estado !== 'error') avisar(`No se pudo (Alción lo reintenta solo) · ${nombreNegocio(p.new.negocio)}`, p.new.titulo || tituloCorto(p.new.texto), null, dest);
      }
      refrescar();
    }).subscribe();
}
// 2.0.34 (Plataforma: «al corregir una palabra con el subrayado rojo se cierra el teclado»): mientras escribes, la
// pantalla NO se redibuja; se espera a que sueltes el cuadro de texto.
function tecleando() { const a = document.activeElement; return !!(a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(button|checkbox|radio|file)$/.test(a.type)) || a.isContentEditable)); }
document.addEventListener('focusout', () => { if (S.refrescoPendiente) { S.refrescoPendiente = false; setTimeout(refrescar, 300); } });
let tRefresco; function refrescar() { clearTimeout(tRefresco); tRefresco = setTimeout(() => { insignia(); if (S.guiando) return; if (tecleando()) { S.refrescoPendiente = true; return; } if (S.vista === 'ordenes' && $('#o-lista')) pintarOrdenes(); else if (S.vista === 'inicio' && $('#i-espera')) pintarInicio(); else if (S.vista === 'bandeja' && $('#b-lista')) vBandeja(); }, 600); }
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
  $('#c-nota').value = ''; $('#c-competidora').checked = false;
  const guardar = async analizar => {
    $('#c-guardar').disabled = $('#c-analizar').disabled = true;
    try {
      const nota = ($('#c-nota').value.trim() + ($('#c-competidora').checked ? ' [COMPETIDOR]' : '')).trim();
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
  P.App.addListener('pause', () => { S.enFondo = true; });
  P.App.addListener('resume', () => { S.enFondo = false; if (S.usuario) { estadoLaptop(); insignia(); revisarVersion(); if (![...document.querySelectorAll('#vista textarea, #vista input')].some(escribiendo)) mostrar(S.vista); } });
}
if ('serviceWorker' in navigator && !NATIVO && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
iniciar();
