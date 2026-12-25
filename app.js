// CGE 2.0-M · app del teléfono. Teléfono → nube (Supabase) → laptop (CGE ejecuta con Alción) → aprobar aquí.
// Aquí NO hay claves: solo la clave publicable (pública por diseño) y la sesión del propietario. La seguridad está en
// las reglas por filas del proyecto: solo las dos cuentas de la lista pueden leer o escribir.
'use strict';
const CFG = { url: 'https://muxzwxtrvlsokndzhsrd.supabase.co', clave: 'sb_publishable_5Az97KHtk8f-LelGdB2aog_qeB739pq' };
// 2.0.49 (10-dic, «se quedó pegado en el fondo»): un pedido a la nube que no contesta se corta a los 20 s. Antes, con
// una red que se traga los paquetes, la sesión esperaba para siempre y la app quedaba solo con el fondo.
const ESPERA_NUBE = 20000;
function fetchConTiempo(url, op = {}) {
  if (op.signal || !/\/(auth|rest)\/v1\//.test(String((url && url.url) || url))) return fetch(url, op);
  const c = new AbortController(), t = setTimeout(() => c.abort(), ESPERA_NUBE);
  return fetch(url, { ...op, signal: c.signal }).finally(() => clearTimeout(t))
    .catch(e => { if (!S.usuario) sinNube('sin-red'); throw e; });   // al arrancar: lo dice al primer intento fallido
}
const sb = supabase.createClient(CFG.url, CFG.clave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, global: { fetch: fetchConTiempo } });
const CAP = window.Capacitor;
const P = (CAP && CAP.Plugins) || {};
const NATIVO = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { negocios: [], negocio: localStorage.getItem('negocio') || '', vista: 'ordenes', usuario: null, canal: null, porVoz: false };

function toast(t) { try { Sonidos.por(t); } catch (e) { } const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 3200); }
function hace(f) {
  if (!f) return ''; const s = (Date.now() - new Date(f).getTime()) / 1000;
  if (s < 60) return 'hace un momento'; if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`; return new Date(f).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}
const nombreNegocio = id => (S.negocios.find(n => n.id === id) || {}).nombre || id;
const num = v => v == null ? '—' : Number(v).toLocaleString('es');

// Datos de la conversación y utilidades compartidas con la computadora.
/* CONVERSACIONES-COMUN */
const PASOS_PIEZA = ['aprobar el guion', 'aprobar la pieza', 'aprobar la miniatura', 'aprobar el copy', 'programar', 'publicar'];
const planoUI = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const partesUI = [/\bguion\b/, /\b(video|pieza|reel|carrusel|historia|imagen)\b/, /\b(miniatura|portada)\b/, /\b(copy|texto de la publicacion)\b/];
function parteUI(titulo) {
  const t = planoUI(String(titulo || '').split(' · ').at(-1));
  return [2, 3, 0, 1].find(i => partesUI[i].test(t));
}
function resumirConversacion(hilo, ordenes, solicitudes) {
  const raiz = ordenes.find(o => o.id === hilo) || ordenes.at(-1);
  const titulo = String(raiz.titulo || raiz.texto || 'Tema').trim().replace(/^✓\s*/, '').slice(0, 120);
  const formato = /\b(reel|carrusel|historia|imagen|video|publicacion|post|short)\b/;
  const tipo = planoUI(titulo).match(formato)?.[0] || planoUI(raiz.texto).match(formato)?.[0];
  const esPieza = !!(tipo || raiz.tipo === 'produccion' || ordenes.some(o => /^(avance|propuesta de programacion) de la pieza/.test(planoUI(o.texto))));
  const ultimo = ordenes.reduce((a, b) => fechaNovedad(b) > fechaNovedad(a) ? b : a);
  const hechos = new Set();
  for (const o of ordenes) {
    const texto = planoUI(o.texto), respuesta = planoUI(o.respuesta), motivo = planoUI(o.motivo);
    const aprobado = /^(avance|propuesta de programacion) de la pieza/.test(texto) &&
      texto.match(/aprobado\s+\d\s*\/\s*3\s*:\s*([^.;]+)[.;]/)?.[1];
    if (aprobado) [1, 2, 3].forEach(i => { if (partesUI[i].test(aprobado)) hechos.add(i); });
    if (o.estado !== 'lista') continue;
    const confirmacion = /\b(?:no|sin|falta|pendiente|aun|todavia)\b[^.!\n]{0,45}\b(?:aprobad[oa]|programad[oa]|publicad[oa])\b/;
    if (!confirmacion.test(respuesta)) partesUI.forEach((p, i) => {
      if (respuesta.split(/[.!?;\n]/).some(s => p.test(s) && /\baprobad[oa]s?\b/.test(s))) hechos.add(i);
    });
    const prueba = respuesta + '\n' + motivo;
    if (prueba.split(/[.!?;\n]/).some(s => !confirmacion.test(s) && /\b(publicad[oa]s?|se publico|publicacion confirmada)\b/.test(s))) hechos.add(5);
    if (Number(o.etapa) >= 3 && prueba.split(/[.!?;\n]/).some(s => !confirmacion.test(s) && /\b(programad[oa]s?|programacion confirmada|agendad[oa]s?)\b/.test(s))) hechos.add(4);
    const aprobacion = texto.match(/^el propietario aprobo la pieza\s+«([^»]+)»/);
    if (aprobacion && Number(o.etapa) >= 2) hechos.add(parteUI(aprobacion[1]) ?? 1);
  }
  if (hechos.has(5)) PASOS_PIEZA.forEach((_, i) => hechos.add(i));
  else if (hechos.has(4)) [0, 1, 2, 3].forEach(i => hechos.add(i));
  else if ([1, 2, 3].every(i => hechos.has(i))) hechos.add(0);
  const pendientes = solicitudes.filter(s => s.clase === 'validar');
  pendientes.forEach(s => { const i = parteUI(s.titulo); if (i !== undefined) hechos.delete(i); });
  if (solicitudes.length && hechos.size === PASOS_PIEZA.length) hechos.delete(5);
  const pasos = esPieza ? PASOS_PIEZA : ['recibir respuesta'];
  const faltan = esPieza ? pasos.filter((_, i) => !hechos.has(i)) :
    ultimo.estado === 'lista' && !solicitudes.length ? [] : pasos;
  const rotulo = { video: 'Video', publicacion: 'Publicación', post: 'Publicación' }[tipo] ||
    (tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1) : 'Pieza');
  const nombre = esPieza && !new RegExp('^(?:' + (tipo || 'pieza') + ')\\b').test(planoUI(titulo))
    ? rotulo + ' ' + (titulo.match(/«[^»]+»/)?.[0] || titulo) : titulo;
  return { nombre, ultimo, faltan, porcentaje: Math.round(100 * (pasos.length - faltan.length) / pasos.length) };
}
function fechaNovedad(o) {
  return o.respondida || o.creado || o.terminada || o.creada || '';
}
function agruparConversaciones(ordenes, solicitudes) {
  const grupos = new Map(), referencias = new Map(ordenes.map(o => [o.id, o]));
  const grupo = (hilo, negocio) => {
    if (!hilo || !negocio) return null;
    const k = JSON.stringify([negocio, hilo]);
    if (!grupos.has(k)) grupos.set(k, { hilo, negocio, ordenes: [], solicitudes: [] });
    return grupos.get(k);
  };
  for (const o of ordenes) {
    if (esResolutor(o)) continue;
    grupo(o.hilo || o.id, o.negocio)?.ordenes.push(o);
  }
  for (const s of solicitudes) {
    const o = referencias.get(s.orden);
    if (o && o.negocio !== s.negocio) continue;
    grupo(o?.hilo || o?.id || s.orden, s.negocio)?.solicitudes.push(s);
  }
  return [...grupos.values()].map(g => {
    g.ordenes.sort((a, b) => String(b.creada || '').localeCompare(a.creada || '') || b.id.localeCompare(a.id));
    g.solicitudes.sort((a, b) => (parteUI(a.titulo) ?? 4) - (parteUI(b.titulo) ?? 4) ||
      fechaNovedad(a).localeCompare(fechaNovedad(b)));
    return { ...g, novedad: [...g.ordenes, ...g.solicitudes].sort((a, b) => fechaNovedad(b).localeCompare(fechaNovedad(a)))[0] };
  }).sort((a, b) => fechaNovedad(b.novedad).localeCompare(fechaNovedad(a.novedad)));
}
function filaConversacion(g, cliente) {
  const r = resumirConversacion(g.hilo, g.ordenes.length ? g.ordenes : [g.novedad], g.solicitudes);
  const n = r.faltan.length;
  const estado = g.solicitudes.length ? 'Espera tu revisión' : estadoOrden(r.ultimo);
  const novedad = g.novedad.clase ? g.novedad.titulo : g.novedad.respuesta || g.novedad.motivo || g.novedad.paso || g.novedad.texto;
  return `<button class="card conversacion-fila" data-conversacion="${h(g.hilo)}" data-cliente="${h(g.negocio)}">
    <b>${h(r.nombre)} · ${h(r.faltan[0] || 'completado')} · ${h(cliente)}</b>
    <span class="muted">${h(estado)}${novedad ? ' · ' + h(String(novedad).replace(/\s+/g, ' ').slice(0, 150)) : ''}</span>
    <progress max="100" value="${r.porcentaje}" aria-label="Avance"></progress>
    <small>${r.porcentaje} % · ${n === 1 ? 'queda 1 paso' : 'quedan ' + n + ' pasos'}</small></button>`;
}
function miniaturaPlantilla(video, nombre) {
  return video ? `<video aria-hidden="true" src="${h(video)}#t=1" preload="metadata" muted playsinline></video>` :
    `<span class="muted">${h(nombre ? 'Sin muestra' : '')}</span>`;
}
const UNA_HORA_UI = 3600000;
const PREFIJO_BORRADOR = 'cge-borrador:';
const CAMPOS_BORRADOR = 'textarea:not([readonly]),input:not([type]),input[type="text"],input[type="url"],input[type="search"]';
function claveCampo(campo) {
  if (!campo?.matches(CAMPOS_BORRADOR) || !campo.closest('#main,#vista,dialog,[data-card],.permiso')) return '';
  if (/(?:token|clave|secret|credencial|password|eq-codigo)/i.test(campo.id)) return '';
  const permiso = campo.closest('[data-card],.permiso');
  const nombre = campo.dataset.borradorId || campo.dataset.txt || campo.dataset.comT ||
    (permiso ? permiso.dataset.card || permiso.dataset.dest : campo.id || campo.name);
  return nombre ? PREFIJO_BORRADOR + JSON.stringify(campo.dataset.borradorId || permiso ? [ambitoBorrador()[0], campo.dataset.borradorId || 'permiso:' + nombre] :
    [...ambitoBorrador(), campo.dataset.txt ? 'chat' : permiso ? 'permiso' : 'campo', nombre]) : '';
}
function leerCampo(clave) {
  try {
    const dato = JSON.parse(localStorage.getItem(clave));
    if (!dato) return null;
    if (Date.now() - dato.fecha > 7 * 24 * UNA_HORA_UI) { localStorage.removeItem(clave); return null; }
    return dato.valor;
  } catch (e) { return null; }
}
function marcarBorrador(campo, tiene) {
  campo.toggleAttribute('data-es-borrador', tiene);
  if (tiene) {
    campo.title = 'Borrador';
    campo.setAttribute('aria-description', 'Borrador guardado en este dispositivo');
  } else if (campo.title === 'Borrador') {
    campo.removeAttribute('title');
    campo.removeAttribute('aria-description');
  }
}
function crecerCaja(campo) {
  if (!campo.matches('.caja-crece') || !campo.getClientRects().length) return;
  campo.style.height = 'auto';
  campo.style.height = Math.min(campo.scrollHeight + 2, 140) + 'px';
}
function restaurarCampo(campo) {
  const clave = claveCampo(campo);
  if (!clave || campo.dataset.claveBorrador === clave) return;
  campo.dataset.claveBorrador = clave;
  const valor = leerCampo(clave);
  if (valor !== null) campo.value = valor;
  marcarBorrador(campo, valor !== null);
  crecerCaja(campo);
}
function guardarCampo(campo) {
  const clave = claveCampo(campo);
  if (!clave) return;
  campo.dataset.claveBorrador = clave;
  const tiene = !!campo.value && campo.value !== campo.defaultValue;
  try {
    if (tiene) localStorage.setItem(clave, JSON.stringify({ valor: campo.value, fecha: Date.now() }));
    else localStorage.removeItem(clave);
  } catch (e) {}
  marcarBorrador(campo, tiene);
  crecerCaja(campo);
}
function alEnviarCampos(...campos) {
  const copias = campos.filter(Boolean).map(c => [c, c.value, claveCampo(c)]);
  return () => {
    for (const [campo, valor, clave] of copias) {
      try { if (clave && leerCampo(clave) === valor) localStorage.removeItem(clave); } catch (e) {}
      const actual = campo.isConnected ? campo :
        [...document.querySelectorAll(CAMPOS_BORRADOR)].find(c => clave && claveCampo(c) === clave);
      if (actual?.value === valor && claveCampo(actual) === clave) { actual.value = ''; marcarBorrador(actual, false); crecerCaja(actual); }
    }
  };
}
function iniciarBorradores() {
  document.addEventListener('input', e => { if (e.target.matches(CAMPOS_BORRADOR)) guardarCampo(e.target); });
  document.addEventListener('focusin', e => { if (e.target.matches(CAMPOS_BORRADOR)) { restaurarCampo(e.target); crecerCaja(e.target); } });
  new MutationObserver(cambios => {
    for (const cambio of cambios) for (const nodo of cambio.addedNodes) {
      if (nodo.nodeType !== 1) continue;
      if (nodo.matches(CAMPOS_BORRADOR)) restaurarCampo(nodo);
      nodo.querySelectorAll(CAMPOS_BORRADOR).forEach(restaurarCampo);
    }
  }).observe(document.body, { childList: true, subtree: true });
}
function cajaCambio(id, mensaje, enviar) {
  const ventana = document.createElement('dialog');
  ventana.className = 'dialogo-respuesta';
  ventana.innerHTML = `<form><label for="nota-cambio">${h(mensaje)}</label>
    <textarea class="caja-crece" rows="3" id="nota-cambio" data-borrador-id="${h(id)}" placeholder="Escribe tu respuesta…"></textarea>
    <div class="acciones-respuesta"><button class="ghost" type="button" data-cerrar>Volver</button>${microfonoRespuesta()}
    <button class="btn" type="submit">Enviar</button></div></form>`;
  document.body.append(ventana);
  const campo = ventana.querySelector('textarea'), boton = ventana.querySelector('[type=submit]');
  ventana.addEventListener('close', () => ventana.remove(), { once: true });
  ventana.querySelector('[data-cerrar]').onclick = () => ventana.close();
  activarMicrofonoRespuesta(ventana, campo);
  ventana.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const nota = campo.value.trim();
    if (!nota || boton.disabled) return;
    const limpiar = alEnviarCampos(campo);
    boton.disabled = true;
    try {
      if (await enviar(nota)) { limpiar(); ventana.close(); }
    } finally { boton.disabled = false; }
  };
  ventana.showModal();
  restaurarCampo(campo);
  crecerCaja(campo);
}
/* FIN-CONVERSACIONES-COMUN */

const ambitoBorrador = () => [S.usuario?.id || '', S.negocio];
const microfonoRespuesta = () => '<button class="mic" type="button" data-dictar aria-label="Dictar">🎙</button>';
function activarMicrofonoRespuesta(zona, campo) {
  const boton = zona.querySelector('[data-dictar]');
  if (boton) boton.onclick = () => dictar(campo, boton);
}
iniciarBorradores();
// 2.1 (E5): en la app de Android el teclado puede achicar la página entera (no solo lo visible): entonces innerHeight
// baja junto con visualViewport y la cuenta de abajo da 0. Se guarda el alto sin teclado (sin nada para escribir con el
// foco) y, si mientras escribes la página quedó 120 px o más baja, el teclado está abierto: la barra de abajo se esconde.
let altoSinTeclado = innerHeight;
const campoDeTexto = e => !!e && (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !/^(button|checkbox|radio|file|range|submit)$/i.test(e.type)) || e.isContentEditable);
addEventListener('resize', () => { if (!campoDeTexto(document.activeElement)) altoSinTeclado = innerHeight; ajustarTeclado(); });
addEventListener('orientationchange', () => { altoSinTeclado = 0; setTimeout(() => { altoSinTeclado = innerHeight; ajustarTeclado(); }, 400); });
function ajustarTeclado() {
  const vv = window.visualViewport;
  const campo = document.activeElement;
  const raiz = document.documentElement;
  if (!vv || !campo?.closest('.chat-compositor,.dialogo-respuesta,.caja-orden,[data-form-nota]')) {
    raiz.style.removeProperty('--teclado');
    raiz.removeAttribute('data-teclado');
    return;
  }
  const alto = Math.max(0, innerHeight - vv.height - vv.offsetTop);
  const encogida = altoSinTeclado > 0 && altoSinTeclado - innerHeight >= 120;
  raiz.style.setProperty('--teclado', alto + 'px');
  raiz.toggleAttribute('data-teclado', alto > 0 || encogida);
  const caja = campo.closest('.caja-orden,[data-form-nota]');
  if (caja && caja.getBoundingClientRect().bottom > vv.offsetTop + vv.height - 8) caja.scrollIntoView({ block: 'end' });
}
window.visualViewport?.addEventListener('resize', ajustarTeclado);
window.visualViewport?.addEventListener('scroll', ajustarTeclado);
document.addEventListener('focusin', ajustarTeclado);
document.addEventListener('focusout', () => requestAnimationFrame(ajustarTeclado));

// ---------- Entrar ----------
// 2.0.49: «Conectando con la nube…» si tarda, y si la nube no contesta, lo dice con «Reintentar» (la sesión sigue
// guardada). Antes no se veía nada más que el fondo, y sin red mostraba «Entrar» como si se hubiera cerrado la sesión.
const errorDeRed = e => !!e && (e.name === 'AuthRetryableFetchError' || e.name === 'AbortError' || e.status === 0 ||
  /fetch|network|red|abort|tiempo|timed? ?out|load failed/i.test(String(e.message || e)));
function sinNube(modo) {
  const p = $('#sin-nube'); if (!p) return;
  p.hidden = !modo;
  if (!modo) return;
  $('#sn-texto').textContent = modo === 'sin-red'
    ? 'No logro conectar con la nube. Revisa que el teléfono tenga internet (wifi o datos) y que una VPN no esté bloqueando esta app, y toca «Reintentar». Tu sesión sigue guardada.'
    : 'Conectando con la nube…';
  $('#sn-reintentar').hidden = modo !== 'sin-red';
}
$('#sn-reintentar').onclick = () => location.reload();
async function iniciar() {
  await enlaceListo;          // 2.1 (E4): si se llegó por el enlace del correo, primero se pone esa sesión
  const aviso = setTimeout(() => { if ($('#sin-nube').hidden) sinNube('conectando'); }, 1500);
  let r;
  try {
    r = await Promise.race([sb.auth.getSession(),
      new Promise((_, no) => setTimeout(() => no(new Error('tiempo de espera')), ESPERA_NUBE + 15000))]);
  } catch (e) { clearTimeout(aviso); arrancado = true; return sinNube('sin-red'); }
  clearTimeout(aviso); arrancado = true;
  const { data, error } = r || {};
  if (data && data.session) { sinNube(null); return abrir(data.session.user); }
  if (errorDeRed(error)) return sinNube('sin-red');
  sinNube(null);
  $('#entrar').hidden = false;
}
$('#f-entrar').onsubmit = async e => {
  e.preventDefault(); $('#e-entrar').textContent = '';
  const { data, error } = await sb.auth.signInWithPassword({ email: $('#correo').value.trim(), password: $('#clave').value });
  if (error) { $('#e-entrar').textContent = 'No se pudo entrar: revisa el correo y la contraseña.'; return; }
  if ((localStorage.getItem(ALTA_PENDIENTE) || '') === String(data.user.email || '').toLowerCase()) { localStorage.setItem(ACCESO_LISTO, '1'); localStorage.removeItem(ALTA_PENDIENTE); }
  $('#entrar').hidden = true; abrir(data.user);
};

// ---------- 2.0.16: ¿olvidaste tu contraseña? (sin pasar por nadie) ----------
$('#b-olvide').onclick = async () => {
  const err = $('#e-entrar'); err.className = 'bad'; err.textContent = '';
  const correo = ($('#correo').value || prompt('Escribe tu correo:') || '').trim().toLowerCase();
  if (!correo) return;
  const { error } = await sb.auth.resetPasswordForEmail(correo, { redirectTo: WEB });
  err.className = error ? 'bad' : 'ok';
  err.textContent = error ? 'No se pudo enviar: ' + errorNube(error)
    // 2.0.49 (Raúl, 10-dic: «el botón de recuperar contraseña no envía correo, es falso»): la nube responde «listo»
    // también cuando ese correo no tiene cuenta (por seguridad no lo dice), así que el aviso lo explica
    : 'Listo. Si ese correo tiene una cuenta en Alción, te llega un correo en unos minutos (mira también en Spam o Promociones). '
      + 'Ábrelo en este mismo teléfono y toca el enlace: aquí eliges tu contraseña nueva. Si no llega, tu cuenta usa otro correo: '
      + 'prueba con el que usaste al entrar la primera vez.';
};
// 2.1 (E4, encargo: «el enlace del correo abre la app; al entrar, ¡Listo, ya tienes acceso!»). El correo de la
// invitación vuelve a Alción con la sesión en el enlace: se entra ahí mismo, sin escribir otra vez correo y contraseña.
// En Android el enlace se abre en el navegador: «Abrir Alción» le pasa la sesión a la app instalada (alcion://acceso).
// (2.0.31 decía «Tu correo quedó confirmado. Entra con tu correo y tu contraseña».)
const ACCESO_LISTO = 'cge-acceso-listo', ALTA_PENDIENTE = 'cge-alta-pendiente';
let enlaceListo = Promise.resolve(null), enlaceUsado = '', arrancado = false;
function sesionDelEnlace(texto) {
  const p = new URLSearchParams(String(texto || '').replace(/^[#?]/, ''));
  return p.get('access_token') ? { access_token: p.get('access_token'), refresh_token: p.get('refresh_token') || '' } : null;
}
async function ponerSesionDelEnlace(t) {
  try {
    const { data, error } = await sb.auth.setSession(t);
    if (!error && data && data.session) { localStorage.setItem(ACCESO_LISTO, '1'); localStorage.removeItem(ALTA_PENDIENTE); return data.session; }
  } catch (e) { }
  const aviso = $('#e-entrar'); aviso.className = 'bad';
  aviso.textContent = 'El enlace venció o ya se usó. Entra con tu correo y tu contraseña, o toca «¿Olvidaste tu contraseña?».';
  return null;
}
function accesoListo(usuario) {
  const v = document.createElement('div');
  v.className = 'acceso-listo'; v.setAttribute('role', 'status');
  v.innerHTML = `<i aria-hidden="true">✓</i><div><b>¡Listo, ya tienes acceso!</b><small>${h(usuario && usuario.email ? 'Entraste como ' + usuario.email : 'Bienvenido a Alción')}</small></div>`;
  document.body.append(v);
  try { Sonidos.sonar('positivo'); } catch (e) { }
  setTimeout(() => { v.classList.add('sale'); setTimeout(() => v.remove(), 400); }, 4600);
}
if (/type=signup|error_code=/.test(location.hash)) {
  const hash = location.hash.slice(1), t = /type=signup/.test(hash) ? sesionDelEnlace(hash) : null, aviso = $('#e-entrar');
  history.replaceState(null, '', location.pathname);
  if (t && !NATIVO && /android/i.test(navigator.userAgent)) {
    const app = `intent://acceso?${hash}#Intent;scheme=alcion;package=lab.cognisium.alcion;S.browser_fallback_url=${encodeURIComponent(location.origin + location.pathname)};end`;
    const caja = document.createElement('div');          // en lugar del formulario de entrar: no hay que bajar a buscarlo
    caja.className = 'card enlace-app'; caja.id = 'enlace-app';
    caja.innerHTML = `<b>¡Listo, tu correo quedó confirmado!</b><p class="peq">Toca «Abrir Alción» y entras directo a la app.</p>
      <a class="btn" id="e-abrir-app" href="${h(app)}">Abrir Alción</a><button type="button" class="ghost peq" id="e-aqui">Entrar aquí, en el navegador</button>`;
    $('#f-entrar').before(caja); $('#f-entrar').hidden = true; $('#b-invitacion').hidden = true;
    $('#e-aqui').onclick = async () => {
      caja.remove(); $('#f-entrar').hidden = false; $('#b-invitacion').hidden = false;
      const s = await ponerSesionDelEnlace(t); if (s && !S.usuario) { $('#entrar').hidden = true; abrir(s.user); }
    };
  } else if (t) enlaceListo = ponerSesionDelEnlace(t);
  else if (/type=signup/.test(hash)) { aviso.className = 'ok'; aviso.textContent = 'Tu correo quedó confirmado. Entra con tu correo y tu contraseña.'; }
  else { aviso.className = 'bad'; aviso.textContent = 'El enlace venció o ya se usó. Prueba a entrar con tu correo y contraseña, o toca «¿Olvidaste tu contraseña?».'; }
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
  if (error) { err.textContent = 'No se pudo guardar: ' + errorNube(error); return; }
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
  if (data.session) { localStorage.setItem(ACCESO_LISTO, '1'); $('#entrar').hidden = true; return abrir(data.user); }
  // 2.0.15: si la cuenta ya quedó confirmada, entra directo; si no, explica qué hacer
  const e2 = await sb.auth.signInWithPassword({ email: correo, password: $('#i-clave').value });
  if (!e2.error && e2.data.session) { localStorage.setItem(ACCESO_LISTO, '1'); $('#entrar').hidden = true; return abrir(e2.data.user); }
  localStorage.setItem(ALTA_PENDIENTE, correo);
  err.className = 'ok';
  err.textContent = 'Tu acceso quedó creado. Te llegó un correo para confirmar: ábrelo en este mismo teléfono y toca el enlace. Te trae de vuelta a Alción y entras directo.';
};

// ---------- 2.0.13: quién soy (fundador, admin o colaborador) y qué puedo hacer en cada negocio ----------
async function cargarPerfil() {
  // 2.0.40 (anexo B, 10): si no se puede leer el perfil, NUNCA se supone fundador. Se reintenta dos veces y, si sigue
  // fallando, la app no muestra nada hasta saber quién eres (pantalla con «Reintentar»).
  S.yo = { rol: 'sin_perfil', legado: false, permisos: {}, correos: {} };
  let data = null, error = null;
  for (const espera of [0, 1500, 4000]) {
    if (espera) await new Promise(r => setTimeout(r, espera));
    try { ({ data, error } = await sb.from('miembros').select('id,rol,cuenta,estado').eq('user_id', S.usuario.id)); }
    catch (e) { error = e; }
    if (!error) break;
  }
  if (error) return;
  if (!data || !data.length) { S.yo = { rol: 'sin_acceso', motivo: 'sin_cuenta', legado: false, permisos: {}, correos: {} }; return; }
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
}
const esAdmin = () => ['fundador', 'admin'].includes((S.yo || {}).rol);
// 2.0.40 (arreglo 9): una versión de Maya está «publicada» solo con la confirmación de la laptop (accion.resultado)
function estadoPublicacion(x) {
  const r = (x.accion || {}).resultado;
  if (r === 'publicada') return '✓ Publicada: la laptop lo confirmó';
  if (r === 'error') return '⚠ No se publicó: mira la respuesta de Maya';
  if (x.ejecutada) return Date.now() - new Date(x.ejecutada) > 4 * 36e5 ? '✓ Aprobada · sin confirmación de la laptop: mira la respuesta de Maya' : '⏳ Aprobada · publicando (la laptop avisa al terminar)';
  return '✓ Aprobada · lista para publicar';
}
function puede(permiso, negocio) {
  if (esAdmin()) return true;
  return ((S.yo.permisos || {})[negocio || S.negocio] || []).includes(permiso);
}
// 2.0.40 (arreglos 4 y 5): las funciones de la nube ya responden en español; aquí solo se traduce lo que no viene de ellas.
// 2.0.40 (5.3, punto 6): ningún error sale en inglés ni con códigos: se dice en español y qué hacer.
// Los motivos que escribe la nube (RAISE en SQL, código P0001) ya vienen en español y se muestran tal cual.
function errorNube(error) {
  const m = String((error && (error.message || error.msg || error.error_description)) || error || ''), c = String((error && error.code) || '');
  if (c === 'PGRST202' || /could not find the function/i.test(m)) return 'Falta actualizar la nube a la 2.0.40: avísale al administrador.';
  if (/exceed_\w*quota|service for this project is restricted/i.test(m)) return 'La nube está bloqueada: se acabaron los datos gratis del mes. Vuelve sola cuando se renueve el mes. Lo tuyo está guardado.';
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed|timed? ?out/i.test(m)) return 'No hay conexión con la nube: revisa internet y vuelve a intentarlo.';
  if (/invalid login credentials/i.test(m)) return 'El correo o la contraseña no coinciden: revísalos o toca «¿Olvidaste tu contraseña?».';
  if (/jwt|refresh.token|session.(expired|missing|not found)|not authenticated/i.test(m)) return 'Tu sesión venció: toca Ajustes ⚙ › Salir y vuelve a entrar con tu correo y tu contraseña.';
  if (/should be different from the old/i.test(m)) return 'La contraseña nueva tiene que ser distinta de la anterior.';
  if (/password should|weak.password|password is too/i.test(m)) return 'Esa contraseña es muy corta o fácil: usa al menos 10 caracteres, con letras y números.';
  if (/rate limit|too many|for security purposes/i.test(m)) return 'Hubo demasiados intentos seguidos: espera un minuto y vuelve a intentarlo.';
  if (c === '42501' || /permission denied|row-level security|unauthorized|not allowed/i.test(m)) return 'No tienes permiso para hacer eso en este negocio: pídeselo al administrador.';
  if (/payload too large|maximum allowed size|exceeded the maximum/i.test(m)) return 'Es muy pesado para subirlo desde aquí: pásalo por Drive.';
  if (c === '23505' || /duplicate key|already exists/i.test(m)) return 'Eso ya estaba hecho: no se repitió.';
  if (/^2[23]/.test(c) || /violates|invalid input/i.test(m)) return 'Falta un dato o no es válido: revisa lo que escribiste y vuelve a intentarlo.';
  const ingles = /\b(the|is|are|was|not|found|rows?|failed|error|invalid|key|returned|with|for|cannot|unable)\b/i;
  if (m && (c === 'P0001' || (/[áéíóúñ¿¡]|^(no|ya|falta|solo|esa|ese|hay|la|el|tu) /i.test(m) && !/[{}<>]/.test(m) && !ingles.test(m)))) return m.slice(0, 240);
  return 'La nube no respondió bien: vuelve a intentarlo en un minuto. Si se repite, avísale al administrador.';
}
// El micrófono y el dictado: lo que dice el teléfono, en español y con qué hacer.
function errorMicrofono(e) {
  const m = String((e && (e.error || e.name || e.message)) || e || '');
  if (/not.?allowed|permission|denied|security/i.test(m)) return 'dale permiso al micrófono en los ajustes del teléfono (Aplicaciones › Alción › Permisos).';
  if (/no.?speech|aborted/i.test(m)) return 'no te escuché. Toca el micrófono y habla cerca del teléfono.';
  if (/network/i.test(m)) return 'el dictado necesita internet. Revisa la conexión o escribe el texto.';
  if (/not.?found|audio.?capture|no microphone/i.test(m)) return 'el teléfono no encontró el micrófono. Escribe el texto.';
  return 'vuelve a intentarlo o escribe el texto.';
}
const NOMBRE_ROL = { fundador: 'Fundador', admin: 'Administrador', colaborador: 'Colaborador', taller: 'Computadora (taller)' };
const PERMISOS = [
  ['ordenar', 'Pedir cosas a Alción', 'Crea órdenes y elige propuestas para producir.'],
  ['subir', 'Subir material', 'Fotos, videos y notas de voz para el cliente.'],
  ['programar', 'Programar lo aprobado', 'Solo lo que el administrador ya aprobó.'],
  ['meta', 'Ver el gasto de Meta', 'Inversión y costo por resultado de los anuncios.'],
  ['aprobar', 'Aprobar en tu nombre', 'Publicar y pagar algo adicional. Normalmente solo el administrador.']];

async function abrir(usuario) {
  S.usuario = usuario; $('#app').hidden = false;
  await cargarPerfil();
  if (S.yo.rol === 'sin_perfil') {
    $('#vista').innerHTML = '<p class="vacio">No pude leer tu perfil: no hay conexión o la nube no respondió. Por seguridad no muestro nada hasta saber quién eres.</p><div class="fila" style="justify-content:center"><button class="btn" id="perfil-reintentar">Reintentar</button></div>';
    $('#perfil-reintentar').onclick = () => abrir(usuario); return;
  }
  if (S.yo.rol === 'sin_acceso') { $('#vista').innerHTML = `<p class="vacio">${S.yo.motivo === 'sin_cuenta' ? 'Tu usuario todavía no tiene acceso a ningún negocio. Habla con el administrador de tu cuenta.' : 'Tu acceso está pausado. Habla con el administrador de tu cuenta.'}</p>`; return; }
  await cargarNegocios(); escucharCambios(); await pedirPermisoAvisos(); registrarPush(); revisarCompartido(); limpiarAvisos();
  Guia.esperar(iniciarGuia());   // 2.1 (E5): antes de la primera guía, saber si ya conoce la app (sin bienvenida)
  mostrar(S.vista); estadoLaptop(); insignia(); revisarVersion(); revisarEsquema();
  Guia.saludo();   // 2.1 (E4): «¡Hola! Qué bueno verte…», una vez al día
  Guia.novedadesVersion(VERSION_APP);   // 2.1.5: después de actualizar, la tarjeta con lo nuevo (una vez)
  if (localStorage.getItem(ACCESO_LISTO)) { localStorage.removeItem(ACCESO_LISTO); accesoListo(usuario); }   // 2.1 (E4): la primera entrada
  if (P.LocalNotifications && P.LocalNotifications.addListener && !S.oyeAvisos) {   // 2.0.21: tocar el aviso lleva al lugar exacto
    S.oyeAvisos = true;
    P.LocalNotifications.addListener('localNotificationActionPerformed', a => irA(a && a.notification && a.notification.extra && a.notification.extra.destino));
  } setInterval(() => { estadoLaptop(); insignia(); }, 30000);
  setInterval(revisarVersion, 6 * 3600 * 1000);
}

async function cargarNegocios() {
  let r;
  try {
    r = await sb.from('negocios').select('id,nombre,color,fases').order('orden');
    if (r.error) r = await sb.from('negocios').select('id,nombre,color').order('orden');   // nube sin cge_221
  } catch (e) { r = { data: null, error: e }; }
  // Revisión Codex (T11): si la nube no respondió, no se borra la lista ni se dice «Sin negocios todavía»: la pantalla lo
  // dice con «Reintentar» y se vuelve a intentar solo al volver a la app o a la red.
  S.negociosFallo = !!r.error;
  if (r.error) {
    if (!S.negocios.length) $('#negocio').innerHTML = '<option value="">No pude cargar tus negocios</option>';
    else toast('No pude actualizar tus negocios: ' + errorNube(r.error));
    return false;
  }
  const data = r.data;
  S.negocios = data || [];
  if (!S.negocios.find(n => n.id === S.negocio)) S.negocio = (S.negocios[0] || {}).id || '';
  $('#negocio').innerHTML = (S.negocios.map(n => `<option value="${h(n.id)}">${h(n.nombre)}</option>`).join('') || '<option value="">Sin negocios todavía</option>')
    + (esAdmin() ? '<option value="__nuevo">＋ Nuevo cliente…</option>' : '');   // 2.0.13: crear negocios es del administrador
  $('#negocio').value = S.negocio; pintarClientePill();
  return true;
}
function falloNegocios() {
  $('#vista').innerHTML = '<p class="vacio">No pude cargar tus negocios: no hay conexión o la nube no respondió. Lo intento otra vez solo cuando vuelva la conexión.</p><div class="fila" style="justify-content:center"><button class="btn" id="neg-reintentar">Reintentar</button></div>';
  $('#neg-reintentar').onclick = reintentarNegocios;
}
async function reintentarNegocios() {
  if (await cargarNegocios()) mostrar(S.vista);
}
window.addEventListener('online', () => { if (S.usuario && S.negociosFallo) reintentarNegocios(); });
// 2.0.34 (Raúl): campana arriba: avisa que hay algo en OTRO cliente y al tocarla deja elegir cuál abrir.
function cambiarNegocio(id) {
  if (!S.negocios.find(n => n.id === id)) return;
  S.negocio = id; localStorage.setItem('negocio', id); $('#negocio').value = id; $('#vista').innerHTML = ''; mostrar(S.vista); campana(); estadoLaptop().catch(() => { });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-cambiar-neg]'); if (b) { const l = $('#camp-lista'); if (l) l.hidden = true; cambiarNegocio(b.dataset.cambiarNeg); } });
async function campana() {
  const c = $('#campana'), l = $('#camp-lista'); if (!c || !S.usuario) return;
  try {
    const [ap, rs] = await Promise.all([sb.from('aprobaciones').select('negocio').eq('estado', 'esperando'),
      sb.from('resultados').select('negocio').eq('estado', 'por_aprobar').limit(200)]);
    const cuenta = {};
    const todos = {};
    for (const x of [...(ap.data || []), ...(rs.data || [])]) if (x.negocio) todos[x.negocio] = (todos[x.negocio] || 0) + 1;
    S.esperaPorCliente = todos; pintarClientePill();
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
  S.negocio = e.target.value; localStorage.setItem('negocio', S.negocio); $('#vista').innerHTML = ''; mostrar(S.vista); campana(); estadoLaptop().catch(() => { });
};
$('#campana').onclick = () => { const l = $('#camp-lista'); l.hidden = !l.hidden; };
// 2.1 (E2, Raúl: «cuando despliego para elegir un cliente se ve muy básico»): la lista nativa queda escondida (la usan
// los avisos y las pruebas) y arriba se ve una píldora con el color del cliente. Al tocarla sube una hoja con cada cliente,
// su color y lo que te espera en él.
function pintarClientePill() {
  const sel = $('#negocio'); if (!sel) return;
  let b = $('#cliente-pill');
  if (!b) {
    b = document.createElement('button'); b.id = 'cliente-pill'; b.className = 'cliente-pill'; b.type = 'button';
    b.setAttribute('aria-haspopup', 'dialog'); sel.after(b); sel.classList.add('sel-oculto'); sel.tabIndex = -1;
    b.onclick = abrirClientes;
  }
  const n = S.negocios.find(x => x.id === S.negocio), otros = Object.entries(S.esperaPorCliente || {}).filter(([id]) => id !== S.negocio && S.negocios.some(x => x.id === id)).reduce((a, [, v]) => a + v, 0);
  b.style.setProperty('--c', n ? colorNeg(n.id) : 'var(--muted)');
  b.innerHTML = `<i class="cp-punto"></i><span class="cp-nom">${h(n ? n.nombre : (S.negociosFallo ? 'Sin conexión' : 'Elegir cliente'))}</span>${otros ? `<span class="cp-otros" title="Te esperan en otros clientes">${otros}</span>` : ''}<span class="cp-flecha">▾</span>`;
  b.setAttribute('aria-label', 'Cliente: ' + (n ? n.nombre : 'ninguno') + (otros ? `, ${otros} te esperan en otros clientes` : ''));
}
function abrirClientes() {
  refrescarNegocios();
  let d = $('#d-clientes');
  if (!d) { d = document.createElement('dialog'); d.id = 'd-clientes'; d.className = 'hoja'; document.body.append(d);
    d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  const espera = S.esperaPorCliente || {};
  d.innerHTML = `<div class="hoja-asa"></div><div class="hoja-t">Clientes</div><div class="hoja-lista">`
    + S.negocios.map(n => `<button class="hoja-cli${n.id === S.negocio ? ' on' : ''}" data-elegir="${h(n.id)}" style="--c:${colorNeg(n.id)}"><i class="cp-punto"></i><span class="hc-nom">${h(n.nombre)}</span>${espera[n.id] ? `<span class="hc-esp">${espera[n.id]} te ${espera[n.id] === 1 ? 'espera' : 'esperan'}</span>` : ''}${n.id === S.negocio ? '<span class="hc-ok">✓</span>' : ''}</button>`).join('')
    + `</div>${esAdmin() ? '<button class="hoja-nuevo" data-elegir="__nuevo">＋ Nuevo cliente</button>' : ''}`;
  d.querySelectorAll('[data-elegir]').forEach(b => b.onclick = () => {
    d.close(); const sel = $('#negocio'), id = b.dataset.elegir;
    if (id !== '__nuevo' && id === S.negocio) return;
    if (id === '__nuevo') { sel.insertAdjacentHTML('beforeend', sel.querySelector('[value="__nuevo"]') ? '' : '<option value="__nuevo"></option>'); }
    sel.value = id; sel.dispatchEvent(new Event('change'));
    pintarClientePill();
  });
  d.showModal();
}
// 2.0.54 (Raúl, 11-dic): el selector no se quedaba viejo: se refresca al tocarlo y al volver a la app.
let negociosLeidos = 0;
function refrescarNegocios() { if (Date.now() - negociosLeidos < 15000) return; negociosLeidos = Date.now(); cargarNegocios().catch(() => { }); }
$('#negocio').addEventListener('pointerdown', refrescarNegocios);
$('#negocio').addEventListener('focus', refrescarNegocios);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refrescarNegocios(); });
function altaEnviada(nombre, id) {
  let d = $('#alta-ok'); if (!d) { d = document.createElement('dialog'); d.id = 'alta-ok'; document.body.append(d); }
  d.innerHTML = `<h2>✨ El cliente «${h(nombre)}» se comenzó a crear</h2>
    <p>${S.laptopViva ? 'Alción está armando su carpeta y su brief en la computadora. Tarda unos minutos.' : 'Se crea en cuanto se prenda la computadora.'}</p>
    <p class="muted">Cuando esté listo te aviso y aparece solo en la lista de clientes de arriba. Si no lo ves, toca la lista o cierra y abre la app.</p>
    <div class="fila" style="margin-top:12px"><button class="btn" id="alta-ok-b">Entendido</button></div>`;
  $('#alta-ok-b').onclick = () => d.close(); d.showModal();
  // Si el aviso en vivo no llega (app en segundo plano), se revisa cada 30 s hasta 15 min.
  let n = 0; const t = setInterval(async () => {
    if (++n > 30) return clearInterval(t);
    const { data } = await sb.from('altas').select('estado,negocio').eq('id', id).maybeSingle();
    if (data && ['lista', 'error'].includes(data.estado)) { clearInterval(t); negociosLeidos = 0; await cargarNegocios(); if (data.estado === 'lista' && data.negocio && S.negocios.find(x => x.id === data.negocio)) { S.negocio = data.negocio; localStorage.setItem('negocio', S.negocio); $('#negocio').value = S.negocio; } }
  }, 30000);
}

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
  const borradores = new Map();
  const leer = () => ['nombre', 'vende', 'publico', 'lugar', 'enlace', 'nota'].forEach(k => {
    const campo = $('#a-' + k);
    if (campo) { A[k] = campo.value.trim(); borradores.set(k, alEnviarCampos(campo)); }
  });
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
      if (error) { b.disabled = false; b.textContent = 'Crear cliente'; return toast('No se pudo enviar: ' + errorNube(error)); }
      borradores.forEach(limpiar => limpiar());
      S.altaPendiente = data.id; d.close();
      altaEnviada(A.nombre, data.id);
    };
  };
  pintar(); d.showModal();
}

// 2.0.38 (Raúl): de 8 p. m. a 2 a. m., aviso fijo arriba: dejar la computadora prendida y qué se va a producir.
async function pintarNoche() {
  const b = $('#noche'); if (!b) return;
  const d = new Date(), hora = d.getHours(), dia = new Date(d.getTime() - 3 * 3600000).toDateString();
  if ((hora < 20 && hora >= 2) || localStorage.getItem('noche-lista') === dia) { b.hidden = true; return; }
  const [o, e] = await Promise.all([sb.from('ordenes').select('negocio,titulo,texto,urgente,creada,programada_para').in('estado', ['nueva', 'en_cola', 'en_curso']).limit(60), leerEquipo().then(data => ({ data }))]);
  const huecos = ((e.data || {}).uso || {}).huecos || {}, falta = x => huecos[x.negocio] ?? 99;
  const lista = [...new Set((o.data || []).filter(x => !x.programada_para || new Date(x.programada_para) <= d)
    .sort((x, y) => (y.urgente ? 1 : 0) - (x.urgente ? 1 : 0) || falta(x) - falta(y) || String(x.creada).localeCompare(String(y.creada)))
    .map(x => `${nombreNegocio(x.negocio)}: ${x.titulo || tituloCorto(x.texto)}`))];
  if (!lista.length) { b.hidden = true; return; }
  const uso = (((e.data || {}).uso || {}).cinco_horas || {}).uso || 0, caben = Math.max(1, Math.floor(Math.max(0, 85 - uso) / 12));
  const li = a => '<ul>' + a.slice(0, 3).map(x => `<li>${h(x)}</li>`).join('') + (a.length > 3 ? `<li>y ${a.length - 3} más</li>` : '') + '</ul>';
  b.hidden = false;
  // 2.1 (E2): una sola línea fina; el plan de la noche se despliega al tocarla
  b.innerHTML = `<details class="noche-d"><summary>🌙 <b>Esta noche</b> deja la computadora prendida · ${lista.length} en producción</summary><div class="peq">${li(lista.slice(0, caben))}${lista.length > caben ? 'Si alcanza el uso:' + li(lista.slice(caben)) : ''}</div></details><button class="rap si" id="noche-ok">Listo</button>`;
  $('#noche-ok').onclick = () => { localStorage.setItem('noche-lista', dia); b.hidden = true; };
}
// 2.0.40 (punto 16): con varias computadoras, el teléfono muestra la que atiende el negocio elegido: la que lo
// nombra en `negocios`; si ninguna lo nombra (nube sin esa columna o computadora 2.0.39), la de siempre («laptop»);
// si tampoco está, la que dio señal más reciente. La nube solo deja ver las computadoras de la propia cuenta.
function equipoDe(filas, negocio) {
  const f = filas || [];
  return f.find(x => Array.isArray(x.negocios) && x.negocios.includes(negocio))
    || f.find(x => x.id === 'laptop')
    || f.slice().sort((x, y) => String(y.ultima_senal || '').localeCompare(String(x.ultima_senal || '')))[0] || null;
}
async function leerEquipo() {
  const { data } = await sb.from('equipos').select('*');
  return equipoDe(data, S.negocio);
}
async function estadoLaptop() {
  pintarNoche().catch(() => { });
  const data = await leerEquipo();
  const e = $('#laptop');
  if (!data) { e.innerHTML = '<span class="chip-largo">Laptop sin conectar</span><span class="chip-corto">Sin conectar</span>'; e.className = 'chip warn'; return; }
  const viva = (Date.now() - new Date(data.ultima_senal).getTime()) < 120000;
  const est = viva ? (data.estado === 'trabajando' ? 'trabajando' : 'lista') : 'apagada';
  // 2.1 (revisión E5): en un teléfono angosto dice solo el estado («Apagada»), así el nombre del cliente sale entero
  e.innerHTML = `<span class="chip-largo">Laptop ${est}</span><span class="chip-corto">${est[0].toUpperCase() + est.slice(1)}</span>`;
  e.className = 'chip ' + (viva ? 'ok' : 'warn');
  e.title = viva ? (data.detalle || '') : `Última señal ${hace(data.ultima_senal)}. Tus órdenes esperan y se hacen al prenderla.`;
  S.laptopViva = viva; S.equipo = data;
  const b = data.bateria || {}, u = data.uso || {}, c = u.cinco_horas || {}, w = u.semanal || {};
  const partes = [];
  if (b.porcentaje != null) partes.push(`<span class="${b.porcentaje <= 20 && !b.cargando ? 'bad' : ''}">🔋 ${b.porcentaje} %${b.cargando ? ' ⚡' : (b.minutos ? ` · ${Math.floor(b.minutos / 60)} h ${b.minutos % 60} min` : '')}</span>`);
  if (c.uso != null) partes.push(`<span class="${c.uso >= 60 ? 'warn' : ''}">Sesión 5 h: ${c.uso} %${c.renueva ? ' · renueva ' + new Date(c.renueva * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : ''}</span>`);
  if (w.uso != null) partes.push(`<span class="${w.uso >= 85 ? 'warn' : ''}">Semana: ${w.uso} %</span>`);
  const edadUso = u.fecha ? (Date.now() - new Date(u.fecha).getTime()) / 60000 : null;
  if (partes.length && edadUso != null && edadUso > 30) partes.push(`<span class="muted">uso medido ${hace(u.fecha)}</span>`);   // 2.1: solo si es viejo (fila corta)
  let gas = ''; try { gas = gastoHTML(await leerGasto()); } catch (e) { }
  if (gas) partes.unshift(gas);
  $('#estado-laptop').innerHTML = viva ? partes.join(' · ') : (gas ? gas + ' · ' : '') + `<span class="warn">Laptop apagada desde ${hace(data.ultima_senal)}${b.porcentaje != null ? ` (tenía ${b.porcentaje} % de batería${b.cargando ? ', enchufada' : ''})` : ''}. Tus órdenes esperan.</span>`;
}

// ---------- Navegación ----------
// 2.0.54 (Raúl, 11-dic: «quiero solo ver Órdenes»): Hoy, Bandeja y Conversaciones ya no son pestañas; todo vive en Órdenes.
document.querySelectorAll('nav button').forEach(b => b.onclick = () => b.dataset.v === 'ordenes' && S.vista === 'ordenes' && S.chat ? cerrarChat() : mostrar(b.dataset.v));
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ir]'); if (b) { e.preventDefault(); try { irA(JSON.parse(b.dataset.ir)); } catch (x) { } } });
$('#b-ajustes').onclick = () => mostrar('ajustes');   // 2.0.11: tuerca siempre a mano
// 2.1 (E1): cambio de pestaña con movimiento. Lo de antes se apaga en 110 ms (solo opacidad) y lo nuevo entra desde el lado
// de la pestaña, con las primeras tarjetas escalonadas. Volver a pintar la MISMA pestaña no se anima (los refrescos no destellan).
// La caja de escribir (.caja-orden) es fija dentro de #vista: nunca se mueve #vista ni lo que la contiene, solo lo demás.
const ORDEN_PESTANAS = ['inicio', 'ordenes', 'calendario', 'metricas', 'capturar', 'bandeja', 'ajustes', 'usuarios', 'plataforma'];
const TITULOS = { inicio: 'Alción propone', ordenes: 'Órdenes', calendario: 'Calendario', metricas: 'Crecimiento', capturar: 'Agregar', bandeja: 'Historial', ajustes: 'Ajustes', usuarios: 'Usuarios', plataforma: 'Plataforma' };
const SEL_ENTRA = '.card,.kpi,details,h2,.vacio,.tema-fila';
const conMovimiento = () => !document.documentElement.classList.contains('sin-mov');
function mostrar(v) {
  if (!S.yo || ['sin_perfil', 'sin_acceso'].includes(S.yo.rol)) return;   // 2.0.40: sin perfil no se abre ninguna pantalla
  if (S.negociosFallo && !S.negocios.length) return falloNegocios();       // revisión Codex (T11)
  pintarClientePill();
  if (S.vista === 'capturar' && v !== 'capturar') S.salioDeAgregar = Date.now();
  if (v === 'capturar' && S.salioDeAgregar && Date.now() - S.salioDeAgregar >= UNA_HORA_UI) { S.agregarQue = 'material'; S.salioDeAgregar = 0; }
  if (v === 'conversaciones') v = 'ordenes';
  if (v !== 'conversaciones' || S.vista !== v) S.conversacion = null;
  const antes = S.vista, vista = $('#vista'), cambia = v !== antes && vista.childElementCount > 0;
  S.vista = v; document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  moverPastilla();
  const pintar = () => Promise.resolve(({ conversaciones: () => vConversaciones(), inicio: vInicio, ordenes: vOrdenes, calendario: vCalendario, metricas: vMetricas, bandeja: vBandeja, capturar: vCapturar,
     ajustes: vAjustes, usuarios: vUsuarios, plataforma: S.yo.rol === 'fundador' ? vPlataforma : vAjustes }[v] || vOrdenes)())
    .finally(() => { if (S.vista === v) guiaSeccion(v); });   // 2.1 (E5): la guía de la sección, ya pintada la pantalla
  const tok = S.tokVista = (S.tokVista || 0) + 1;   // un toque rápido después gana: lo que quedó atrás ya no pinta
  if (!cambia || !conMovimiento()) { ponerTitulo(v, false); limpiarSaliendo(); return pintar(); }
  const pos = x => Math.max(0, ORDEN_PESTANAS.indexOf(x));
  $('#app').style.setProperty('--dx', Math.sign(pos(v) - pos(antes)));
  [...vista.children, $('#titulo-vista')].forEach(e => e.classList.add('saliendo'));
  return new Promise(r => setTimeout(r, 110)).then(() => {
    if (tok !== S.tokVista) return;
    ponerTitulo(v, true); vigilarEntrada();
    return Promise.resolve(pintar()).finally(limpiarSaliendo);
  });
}
function ponerTitulo(v, anima) {
  const t = $('#titulo-vista'); if (!t) return;
  t.textContent = TITULOS[v] || ''; t.hidden = v === 'ordenes' && !!S.chat; t.classList.remove('saliendo', 'esc-in');
  if (anima && conMovimiento()) { t.style.setProperty('--i', 0); void t.offsetWidth; t.classList.add('esc-in'); }
}
// lo que quedó con «saliendo» porque la pantalla nueva solo cambió una parte (p. ej. volver rápido a Órdenes) vuelve a verse
// 2.1 (E4): la pista escrita (y la voz) de la primera vez en cada lugar; las demás pantallas se explican solas.
// 2.1 (E5, sugerencia de Luis): cada sección tiene su guía corta; sale la primera vez que llegas y cuando esa sección cambia
const SECCION_DE = { ordenes: 'ordenes', inicio: 'hoy', calendario: 'calendario', metricas: 'metricas', capturar: 'material', ajustes: 'ajustes' };
// 2.1 (revisión E5): la guía pregunta si la persona sigue en esa sección; si ya se fue, no sale ni se gasta
function guiaSeccion(v) { if (SECCION_DE[v] && typeof Guia === 'object') Guia.seccion(SECCION_DE[v], () => S.vista === v); }
function limpiarSaliendo() { document.querySelectorAll('#vista .saliendo, #titulo-vista.saliendo').forEach(e => e.classList.remove('saliendo')); }
// durante 1,5 s después del cambio, cada cosa nueva que se pinta en #vista entra escalonada (máximo 10 a la vista)
let vigiaEntrada = null;
function vigilarEntrada() {
  if (vigiaEntrada) { vigiaEntrada.obs.disconnect(); clearTimeout(vigiaEntrada.fin); }
  const vista = $('#vista');
  const obs = new MutationObserver(() => { limpiarSaliendo(); entrada(vista); });
  obs.observe(vista, { childList: true, subtree: true });
  vigiaEntrada = { obs, fin: setTimeout(() => { obs.disconnect(); vigiaEntrada = null; limpiarSaliendo(); }, 1500) };
}
function entrada(vista) {
  const alto = innerHeight + 40;
  const nuevos = [...vista.querySelectorAll(':scope > *, ' + SEL_ENTRA)].filter(e => {
    if (e.dataset.entro || e.classList.contains('caja-orden') || e.querySelector('.caja-orden')) return false;
    if (e.id === 'o-chat') return true;           // el chat entra entero (se ve desde abajo, por eso no se escalona)
    if (e.closest('#o-chat')) return false;
    return e.matches(SEL_ENTRA) ? !e.parentElement.closest(SEL_ENTRA) : !e.querySelector(SEL_ENTRA);
  });
  const arriba = nuevos.map(e => e.getBoundingClientRect().top < alto);   // primero se lee todo, después se escribe
  let n = 0;
  nuevos.forEach((e, k) => {
    e.dataset.entro = '1';
    if (n >= 10 || !arriba[k]) return;   // lo de más abajo aparece sin animar
    e.style.setProperty('--i', n++); e.classList.add('esc-in');
  });
  const caja = vista.querySelector(':scope > .caja-orden:not([data-entro])');
  if (caja) { caja.dataset.entro = '1'; caja.classList.add('aparece-in'); }   // la caja fija solo se aclara (opacidad), no se mueve
}
document.addEventListener('animationend', e => { if (e.animationName === 'entra' || e.animationName === 'aparece') e.target.classList.remove('esc-in', 'aparece-in'); });
// la pastilla de la barra de abajo se desliza hasta la pestaña elegida (solo transform)
function moverPastilla() {
  const nav = document.querySelector('nav'), p = nav && nav.querySelector('.pastilla'); if (!p) return;
  const on = nav.querySelector('button.on:not([hidden])');
  nav.classList.toggle('con-pastilla', !!on && on.offsetWidth > 0); if (!on || !on.offsetWidth) return;
  p.style.setProperty('--pw', on.offsetWidth + 'px'); p.style.setProperty('--px', on.offsetLeft + 'px');
}
addEventListener('resize', moverPastilla);

let revisionConversaciones = 0;
async function vConversaciones() {
  const revision = ++revisionConversaciones, tema = S.conversacion, vista = $('#vista');
  if (!$('#conversaciones')) vista.innerHTML = '<section id="conversaciones"><p class="vacio">Cargando conversaciones…</p></section>';
  const zona = $('#conversaciones');
  const vigente = () => S.vista === 'conversaciones' && revision === revisionConversaciones && zona.isConnected;
  try {
    const clientes = tema ? [tema.negocio] : S.negocios.map(n => n.id);
    if (!clientes.length) { zona.innerHTML = '<h2>Conversaciones</h2><p class="vacio">Todavía no hay clientes.</p>'; return; }
    const [ordenes, recientes, permisos, resultados, pagina] = await Promise.all([
      tema ? Promise.resolve({ data: [] }) : sb.from('ordenes').select('*').in('negocio', clientes).order('creada', { ascending: false }).limit(200),
      tema ? Promise.resolve({ data: [] }) : sb.from('ordenes').select('*').in('negocio', clientes).in('estado', ['lista', 'error']).order('terminada', { ascending: false, nullsFirst: false }).limit(20),
      sb.from('aprobaciones').select('*').in('negocio', clientes).eq('estado', 'esperando'),
      sb.from('resultados').select('*').in('negocio', clientes).eq('estado', 'por_aprobar').limit(40),
      tema ? consultarTema(tema.hilo, tema.negocio) : null
    ]);
    if (!vigente()) return;
    const error = ordenes.error || recientes.error || permisos.error || resultados.error;
    if (error) throw error;
    const filas = new Map((pagina ? turnosDelTema({ ...pagina, previas: tema.previas }) :
      [...ordenes.data, ...recientes.data]).map(o => [o.id, o]));
    const solicitudes = [
      ...permisos.data.map(a => ({ ...a, clase: 'permiso' })),
      ...resultados.data.map(r => ({ ...r, clase: 'validar', orden: r.orden_id }))
    ].filter(s => s.orden);
    const faltan = [...new Set(solicitudes.map(s => s.orden).filter(id => !filas.has(id)))];
    if (faltan.length) {
      const extra = await sb.from('ordenes').select('*').in('negocio', clientes).in('id', faltan);
      if (extra.error) throw extra.error;
      for (const o of extra.data) filas.set(o.id, o);
    }
    if (!vigente()) return;
    const grupos = agruparConversaciones([...filas.values()], solicitudes);
    if (!tema) {
      pintarSin(zona, '<h2>Conversaciones</h2>' + (grupos.map(g => filaConversacion(g, nombreNegocio(g.negocio))).join('') ||
        '<p class="vacio">Todavía no hay conversaciones.</p>'));
      zona.querySelectorAll('[data-conversacion]').forEach(b => b.onclick = () => {
        S.conversacion = { hilo: b.dataset.conversacion, negocio: b.dataset.cliente, bajar: true };
        vConversaciones();
      });
      return;
    }
    const grupo = grupos.find(g => g.hilo === (pagina?.k || tema.hilo) && g.negocio === tema.negocio);
    if (!pagina || !grupo?.ordenes.length) throw new Error('No encontré este tema.');
    tema.hilo = pagina.k;
    const r = resumirConversacion(grupo.hilo, grupo.ordenes, grupo.solicitudes);
    const turnos = turnosDelTema({ ...pagina, previas: tema.previas });
    const pendientes = grupo.solicitudes.filter(s => s.clase !== 'permiso' || puede('aprobar', s.negocio));
    const primera = pendientes[0];
    const archivos = primera?.clase === 'validar' ? await vistaArchivos(primera.archivos || []) : '';
    if (!vigente()) return;
    pintarSin(zona, `<button class="ghost" id="t-todas">← Todas</button><h2>${h(r.nombre)} · ${h(nombreNegocio(tema.negocio))}</h2>
      ${(tema.mas ?? pagina.mas) ? '<button class="ghost" id="t-anteriores">Ver mensajes anteriores</button>' : ''}
      <div id="t-mensajes">${unirPartesUI(turnos).slice().reverse().map(o => `<div class="burbuja-yo" data-k="yo-${h(o.id)}">${h(o.texto)}<div class="muted peq">${hace(o.creada)}</div></div>
        <div class="burbuja-al" data-k="al-${h(o.id)}">${avisoEspera(o)}${o.respuesta ? mdLigero(o.respuesta) : ''}</div>`).join('')}</div>
      <div class="chat-compositor" data-k="${h(tema.hilo)}">
        ${primera ? `<details class="solicitudes-tema" data-k="solicitudes"><summary>${pendientes.length === 1 ? 'Tienes 1 solicitud pendiente' : 'Tienes ' + pendientes.length + ' solicitudes pendientes'}</summary>
          ${primera.clase === 'permiso' ? tarjetaPermiso(primera, true) : `<div class="card" data-k="r-${h(primera.id)}"><b>${h(primera.titulo)}</b>${primera.detalle ? mdLigero(primera.detalle) : ''}${archivos}
            ${puede('aprobar', tema.negocio) ? `<div class="fila"><button class="btn" data-rv="${h(primera.id)}" data-d="me_gusta">Sí, aprobar</button>
            <button class="ghost" data-rv="${h(primera.id)}" data-d="cambiar">Cambiar</button><button class="ghost" data-rv="${h(primera.id)}" data-d="no">No</button></div>` : '<p class="muted">Lo revisa el administrador.</p>'}</div>`}</details>` : ''}
        ${puede('ordenar', tema.negocio) ? `<div class="orden"><textarea class="caja-crece" id="t-texto" rows="2" data-borrador-id="${h(JSON.stringify(['tema', tema.negocio, tema.hilo]))}" placeholder="Escribe en este tema…"></textarea>
          <div class="o-botones">${microfonoRespuesta()}<button class="btn" id="t-enviar">Enviar</button></div></div>` : ''}</div>`);
    $('#t-todas').onclick = () => { S.conversacion = null; window.scrollTo(0, 0); vConversaciones(); };
    if ($('#t-anteriores')) $('#t-anteriores').onclick = async e => {
      const boton = e.currentTarget; boton.disabled = true;
      try {
        const anterior = await consultarTema(tema.hilo, tema.negocio, (tema.previas || pagina.ordenes).at(-1));
        tema.previas = [...(tema.previas || []), ...anterior.ordenes]; tema.mas = anterior.mas;
        if (vigente()) vConversaciones();
      } catch (e) { toast(errorNube(e)); } finally { boton.disabled = false; }
    };
    const campo = $('#t-texto');
    if (campo) {
      activarMicrofonoRespuesta(zona, campo);
      $('#t-enviar').onclick = async e => {
        const texto = campo.value.trim(), boton = e.currentTarget, limpiar = alEnviarCampos(campo);
        if (!texto) return toast('Escribe o dicta tu mensaje.');
        // 2.0.56 (buzón bc66dcde): el estado de envío vive fuera del botón; un refresco que lo redibuje ya no permite
        // pulsar otra vez y mandar el mensaje dos veces.
        if (S.enviandoTema) return;
        S.enviandoTema = true; boton.disabled = true;
        try {
          const { error } = await enviarOrden(texto, { negocio: tema.negocio, hilo: tema.hilo, titulo: r.nombre.slice(0, 120) });
          if (error) return toast(errorNube(error));
          limpiar(); S.porVoz = false;
          if (S.conversacion === tema) { tema.bajar = true; vConversaciones(); }
        } catch (e) { toast(errorNube(e)); } finally { S.enviandoTema = false; boton.disabled = false; }
      };
    }
    activarDecisiones();
    enlazarValidaciones(zona, vConversaciones);
    marcarTurnosVistos(turnos);
    if (tema.bajar) {
      tema.bajar = false;
      requestAnimationFrame(() => { if (vigente()) $('#t-mensajes')?.lastElementChild?.scrollIntoView({ block: 'end' }); });
    }
  } catch (e) {
    if (!vigente() || tema && $('#t-texto')?.dataset.borradorId === JSON.stringify(['tema', tema.negocio, tema.hilo])) return;
    zona.innerHTML = `${tema ? '<button class="ghost" id="t-todas">← Todas</button>' : '<h2>Conversaciones</h2>'}
      <p class="vacio">No pude cargar la conversación. <button class="ghost" id="t-reintentar">Reintentar</button></p>`;
    $('#t-reintentar').onclick = vConversaciones;
    if (tema) $('#t-todas').onclick = () => { S.conversacion = null; vConversaciones(); };
  }
}

// ---------- 2.0.31: refrescar sin saltos (Raúl: «escribo en una tarjeta y la pantalla salta») ----------
// Solo se cambia lo que cambió: lo que estás escribiendo, el scroll, lo abierto y los videos quedan como están.
const escribiendo = n => (n.tagName === 'TEXTAREA' || n.tagName === 'INPUT') && (n === document.activeElement || n.value !== n.defaultValue);
const claveNodo = n => n.nodeType === 1 ? (n.dataset.dest || n.dataset.k || n.dataset.neg || n.id || '') : '';
// 2.0.40 (punto 14 · buzón 1da2589b): el mismo archivo no se recarga, salvo un video o audio que todavía no empezó: ese
// toma el enlace nuevo, porque el enlace firmado vence en 1 hora y el viejo daría error al tocar ▶.
const medioSinEmpezar = o => (o.tagName === 'VIDEO' || o.tagName === 'AUDIO') && o.paused && !o.currentTime && !o.readyState;
const conservarSrc = (o, antes, nuevo) => !!antes && antes.split('?')[0] === String(nuevo).split('?')[0] && !medioSinEmpezar(o);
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
          if (a.name === 'src' && conservarSrc(o, antes, a.value)) return;   // mismo archivo: no se recarga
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
function ponerCaja() {
  const caja = $('#vista .caja-orden'), campo = $('#o-texto'), clave = claveBorrador();
  if (!caja || (campo === document.activeElement && campo.dataset.borrador === clave)) return;
  const t = document.createElement('div'); t.innerHTML = cajaOrden();
  if (t.firstElementChild) morph(caja, t.firstElementChild);
}

// ---------- Hoy: orden + lo que espera tu sí ----------
function cajaOrden() {
  if (!puede('ordenar')) return `<div class="card peq muted">Puedes ver ${h(nombreNegocio(S.negocio))}. Para pedirle cosas a Alción, el administrador debe darte el permiso «Pedir cosas a Alción».</div>`;
  // 2.0.15 (pedido de Raúl): una línea dice a quién le hablas y en qué tema; Enviar fijo debajo del micrófono
  const r = S.respondiendo && S.respondiendo.negocio === S.negocio ? S.respondiendo : null;
  const fijo = r && r.fijo;
  return `<div class="card caja-orden${fijo ? ' en-chat' : ''}">${fijo ? '' : `<div class="o-contexto peq" id="o-para">Para <b>Alción</b> · ${h(nombreNegocio(S.negocio))}${r ? `<span class="o-resp">↩ Respondiendo a «${h(r.titulo)}» <button class="x" id="o-noresp" aria-label="Quitar">✕</button></span>` : ''}</div>`}
    <div class="orden"><textarea id="o-texto" class="caja-crece" rows="1" placeholder="${fijo ? (r.permiso ? '«Sí», «no» o escribe a Alción…' : 'Escribe a Alción…') : r ? (r.permiso ? '«Sí», «no» o tu respuesta…' : 'Tu respuesta para ese tema…') : 'Pídele algo a Alción…'}"></textarea>
    <div class="o-botones"><button class="mic" id="o-mic" aria-label="Dictar">🎙</button><button class="btn enviar" id="o-enviar" aria-label="Enviar">➤</button></div></div></div>`;
}
const enviosOrden = new Map();
function claveBorrador() {
  const hilo = S.respondiendo?.negocio === S.negocio ? S.respondiendo.hilo : '';
  return JSON.stringify([S.usuario?.id, S.negocio, hilo]);
}
// 2.1 (4660dff2): la nube guarda hasta 4000 caracteres por orden. Un mensaje más largo se manda en partes marcadas
// «⟦parte 2/3 · abc12345⟧» y la computadora (ciclo_vida.unir_partes) las junta en UNA sola orden; aquí también se ven juntas.
const MAX_PARTE = 3800, PARTE_UI = /^⟦parte (\d+)\/(\d+) · ([0-9a-f]{8})⟧\n?/;
function partirTexto(texto, max = MAX_PARTE) {
  const partes = [];
  let resto = String(texto);
  while (resto.length > max) {
    const v = resto.slice(0, max);
    let corte = Math.max(v.lastIndexOf('\n\n'), v.lastIndexOf('\n'), v.lastIndexOf('. '), v.lastIndexOf(' '));
    if (corte < max * 0.5) corte = max - 1;
    partes.push(resto.slice(0, corte + 1)); resto = resto.slice(corte + 1);
  }
  if (resto) partes.push(resto);
  return partes;
}
function unirPartesUI(lista) {
  const g = new Map();
  (lista || []).forEach(o => { const m = PARTE_UI.exec(String(o.texto || '')); if (m) { const k = o.negocio + m[3]; if (!g.has(k)) g.set(k, []); g.get(k).push([+m[1], o]); } });
  const fuera = new Set(), cabeza = new Map();
  g.forEach(ps => { ps.sort((a, b) => a[0] - b[0]); cabeza.set(ps[0][1].id, { ...ps[0][1], texto: ps.map(p => String(p[1].texto).replace(PARTE_UI, '')).join('') }); ps.slice(1).forEach(p => fuera.add(p[1].id)); });
  return (lista || []).filter(o => !fuera.has(o.id)).map(o => cabeza.get(o.id) || o);
}
const gruposLargos = new Map();
async function enviarOrden(texto, extra) {
  if (String(texto).length > 4000) {
    const partes = partirTexto(texto);
    if (!gruposLargos.has(texto)) gruposLargos.set(texto, Array.from(globalThis.crypto?.getRandomValues?.(new Uint8Array(4)) || [1, 2, 3, 4], b => b.toString(16).padStart(2, '0')).join(''));
    const grupo = gruposLargos.get(texto);
    for (let i = 0; i < partes.length; i++) {
      const res = await enviarOrdenUna(`⟦parte ${i + 1}/${partes.length} · ${grupo}⟧\n${partes[i]}`, extra);
      if (res.error) return res;
    }
    gruposLargos.delete(texto);
    return { error: null };
  }
  return enviarOrdenUna(texto, extra);
}
async function enviarOrdenUna(texto, extra) {
  const r = S.respondiendo && S.respondiendo.negocio === S.negocio ? S.respondiendo : null;
  const fila = { negocio: S.negocio, texto, origen: S.porVoz ? 'voz' : 'texto', creado_por: S.usuario.id, ...(r ? { hilo: r.hilo, titulo: r.titulo.slice(0, 120) } : {}), ...(extra || {}) };
  const llave = JSON.stringify(fila);
  if (!enviosOrden.has(llave)) enviosOrden.set(llave, globalThis.crypto?.randomUUID?.());
  const id = enviosOrden.get(llave);
  const result = await (id ? sb.from('ordenes').upsert({ ...fila, id }, { onConflict: 'id', ignoreDuplicates: true })
    : sb.from('ordenes').insert(fila));
  if (!result.error) enviosOrden.delete(llave);
  return result;
}
function activarOrden(despues) {
  if (!$('#o-mic')) return;
  $('#o-mic').onclick = () => dictar($('#o-texto'), $('#o-mic'));
  const entrada = $('#o-texto'), clave = claveBorrador();
  if (entrada.dataset.borrador !== clave) {
    entrada.dataset.borrador = clave;
    entrada.dataset.borradorId = JSON.stringify(['tema', S.negocio, S.respondiendo?.hilo || 'nuevo']);
    entrada.value = '';
    restaurarCampo(entrada);
  }
  entrada.oninput = () => {
    if (!entrada.value) S.porVoz = false;
  };
  if ($('#o-noresp')) $('#o-noresp').onclick = () => { S.respondiendo = null; despues && despues(); };
  $('#o-enviar').onclick = async () => {
    const campo = $('#o-texto'), boton = $('#o-enviar'), negocio = S.negocio, respuesta = S.respondiendo;
    const texto = campo.value.trim(), limpiar = alEnviarCampos(campo); if (!texto) return toast('Escribe o dicta la orden.');
    if (!S.negocio) return toast('Elige un negocio arriba.');
    $('#o-enviar').disabled = true;
    const { error } = await enviarOrden(texto);
    boton.disabled = false;
    if (error) return toast('No se envió: ' + errorNube(error));
    limpiar();
    if (campo !== $('#o-texto') || negocio !== S.negocio || respuesta !== S.respondiendo) return;
    S.porVoz = false;
    if (!respuesta?.fijo || !S.laptopViva) toast(respuesta?.fijo ? 'Enviado. La laptop lo hace al prenderse.' : (respuesta ? 'Respuesta enviada a ese tema. ' : '') + (S.laptopViva ? 'La laptop la toma en segundos.' : 'La laptop la hará al prenderse.'));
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
// 2.0.40 (6.1, sí de Raúl del 9-dic): la ruta de crecimiento, con 4 escalones. Hasta la 2.0.39 eran «fases» (1 guiones,
// 2 creativos, 3 libre, 4 autonomía): una fase sin escalón pasa sin subir (1 y 2 → 2, 3 → 3, 4 → 4).
const NOM_ESCALON = { 1: 'Entender', 2: 'Crear con revisión', 3: 'Crear con confianza', 4: 'Piloto con muestra' };
const DE_FASE = { 1: 2, 2: 2, 3: 3, 4: 4 };
function rotuloEscalon(e) { return `Escalón ${e} · ${NOM_ESCALON[e] || ''}`; }
function escalonDe(v) { return Number(v && v.escalon) || DE_FASE[Number(v && v.fase)] || 2; }
// 2.0.40 (arreglo 12): la confianza se cuenta por formato (reel con reel): su escalón y cuántas lleva seguidas.
const NOM_FORMATO = { reel: 'Reel', carrusel: 'Carrusel', historia: 'Historia', imagen: 'Imagen', texto: 'Texto' };
const ORDEN_FORMATO = Object.keys(NOM_FORMATO);
// 2.0.40 (6.1): la ruta vive en la tabla `ruta`: la computadora cuenta y escribe, y aquí solo se muestra («todos» es la
// fila del negocio: escalón 1 mientras no se aprueba «valida lo que entendí»). Sin la tabla (la nube todavía sin el
// tiempo 2) o sin filas de ese negocio, se lee lo que la computadora publica en negocios.fases.
function detalleFases(n) {
  const filas = Array.isArray(S.ruta) ? S.ruta.filter(f => f.negocio === (n && n.id)) : [];
  const todos = filas.find(f => f.formato === 'todos');
  if (todos && Number(todos.escalon) === 1) return `${rotuloEscalon(1)}: ${(todos.evidencia || {}).falta || 'falta que apruebes «valida lo que entendí»'}`;
  if (filas.length) return filas.filter(f => NOM_FORMATO[f.formato])
    .sort((a, b) => ORDEN_FORMATO.indexOf(a.formato) - ORDEN_FORMATO.indexOf(b.formato))
    .map(f => `${NOM_FORMATO[f.formato]}: ${rotuloEscalon(Number(f.escalon))}${(f.evidencia || {}).falta ? ', ' + f.evidencia.falta : ''}`).join(' · ');
  const c = ((n && n.fases) || {})._conteo || {};
  return Object.entries(c).filter(([k]) => NOM_FORMATO[k]).map(([k, v]) => {
    const e = escalonDe(v);
    const cuenta = v && v.propuesta ? 'lista para subir: te pide tu sí' : e >= 4 ? 'el más alto' : `${Number(v && v.aprobadas) || 0} de ${Number(v && v.para_subir) || 5} seguidas`;
    return `${NOM_FORMATO[k]}: ${rotuloEscalon(e)}, ${cuenta}`;
  }).join(' · ');
}
// 2.0.44 (Raúl: «Hoy no funciona, solo sale Cargando»): la etiqueta de cada cliente en Hoy. La 2.0.40 cambió las fases
// por escalones y borró rotuloFase, pero Hoy la seguía llamando: con cualquier cliente que mostrar, Hoy se caía y quedaba
// en «Cargando…». Dice lo mismo que la computadora (fases.resumen): el escalón 1 si todavía no se entendió al cliente; si
// no, el más bajo de sus formatos (el más cauteloso); sin formatos todavía, el 2.
function rotuloRuta(n) {
  const filas = Array.isArray(S.ruta) ? S.ruta.filter(f => f.negocio === (n && n.id)) : [];
  const todos = filas.find(f => f.formato === 'todos');
  if (todos && Number(todos.escalon) === 1) return rotuloEscalon(1);
  let es = filas.filter(f => NOM_FORMATO[f.formato]).map(f => Number(f.escalon)).filter(Boolean);
  if (!es.length) es = Object.entries(((n && n.fases) || {})._conteo || {}).filter(([k]) => NOM_FORMATO[k]).map(([, v]) => escalonDe(v));
  return rotuloEscalon(es.length ? Math.min(...es) : 2);
}
const INFO_BARRA = 'Barra de color = cliente. ✦ entendido · ✦✦ hecho y aprobado, falta programar · ✦✦✦ completo (sale de Hoy).';
// 2.0.44: si Hoy no se puede dibujar, lo dice con «Reintentar» en vez de quedarse en «Cargando…» para siempre.
async function pintarInicio() {
  try { await pintarHoy(); }
  catch (e) {
    console.error('Hoy', e);
    const esp = $('#i-espera'); if (!esp) return;
    esp.innerHTML = '<p class="vacio">No pude mostrar Hoy. Toca «Reintentar». Si vuelve a pasar, avísanos con una captura.</p><div class="fila" style="justify-content:center"><button class="btn" id="i-reintentar">Reintentar</button></div>';
    $('#i-reintentar').onclick = () => { esp.innerHTML = '<p class="vacio">Cargando…</p>'; pintarInicio(); };
  }
}
async function pintarHoy() {
  const [ap, rs, oc, pr, ru] = await Promise.all([
    sb.from('aprobaciones').select('*').eq('estado', 'esperando').order('creada', { ascending: false }),
    sb.from('resultados').select('*').eq('estado', 'por_aprobar').order('creado', { ascending: false }).limit(40),
    sb.from('ordenes').select('*').or('estado.in.(nueva,en_curso),and(estado.eq.en_cola,clase.eq.conocer_cliente)').order('creada', { ascending: true }),
    sb.from('propuestas').select('*').eq('estado', 'por_decidir').order('creado', { ascending: false }).limit(30),
    sb.from('ruta').select('negocio,formato,escalon,evidencia')]);
  S.ruta = ru.error ? null : (ru.data || []);          // 2.0.40 (6.1): la ruta de crecimiento, al día cada vez
  if (oc.error && /clase/.test(oc.error.message)) {
    const previo = await sb.from('ordenes').select('*').in('estado', ['nueva', 'en_curso']).order('creada', { ascending: true });
    oc.data = previo.data;
  }
  if (!ap.error) {
    const ids = new Set((ap.data || []).map(a=>a.id));
    for (const id of permisosMostrados.keys()) if (!ids.has(id)) permisoTerminado(id);
  }
  const de = (r, id) => (r.data || []).filter(x => x.negocio === id);
  for (const [id, a] of permisosRecientes) if (a.hasta < Date.now()) permisosRecientes.delete(id);
  const plegados = new Set(JSON.parse(localStorage.getItem('hoy-plegados') || '[]'));
  const decididas = [...permisosRecientes.values()];
  const grupos = S.negocios.map(n => ({ n, ap: de(ap, n.id), decididas: decididas.filter(a => a.negocio === n.id), rs: de(rs, n.id), oc: de(oc, n.id).filter(o => !esResolutor(o)), pr: de(pr, n.id) }))
    .filter(g => g.n.id === S.negocio || g.ap.length + g.rs.length + g.oc.length + g.pr.length + g.decididas.length)
    .sort((a, b) => (b.n.id === S.negocio) - (a.n.id === S.negocio) || (b.ap.length * 100 + b.rs.length * 10 + b.pr.length) - (a.ap.length * 100 + a.rs.length * 10 + a.pr.length));
  // 2.0.34 (Raúl): el cliente en el que estás va ABIERTO arriba (aunque no tenga nada); los demás, CERRADOS abajo con su señal.
  let html = '';
  if (grupos.length) html += `<details class="info-hoy"><summary>ⓘ <span class="muted peq">Cómo leer esta pantalla</span></summary><p class="peq">${INFO_BARRA}</p></details>`;
  let otrosTit = false;
  for (const g of grupos) {
    const actual = g.n.id === S.negocio;
    if (!actual && !otrosTit) { html += '<h2 class="otros-tit">Otros clientes</h2>'; otrosTit = true; }
    const cuenta = [g.ap.length && `${g.ap.length} pide${g.ap.length > 1 ? 'n' : ''} tu sí`, g.rs.length && `${g.rs.length} para validar`,
      g.oc.length && `${g.oc.length} trabajando`, g.pr.length && `${g.pr.length} propuesta${g.pr.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
    let dentro = actual && !cuenta ? `<p class="vacio">No hay tareas pendientes hoy para ${h(g.n.nombre)}: nada por aprobar, validar ni en ejecución.</p>` : '';
    const fd = detalleFases(g.n);
    if (fd) dentro = `<p class="muted peq" data-fases>Ruta de crecimiento: ${h(fd)}</p>` + dentro;
    if (g.ap.length) dentro += '<h3>Alción pide tu sí</h3>' + g.ap.map(tarjetaPermiso).join('');
    dentro += g.decididas.map(tarjetaPermiso).join('');
    if (g.rs.length) dentro += '<h3>Para validar</h3>' + (await Promise.all(g.rs.map(tarjetaResultado))).join('');
    if (g.oc.length) dentro += '<h3>Trabajando</h3>' + g.oc.map(tarjetaOrden).join('');
    if (g.pr.length) dentro += `<h3>Alción propone · tú decides</h3><p class="muted peq">«Me gusta» la convierte en encargo para producir; no publica nada.</p>` + (await Promise.all(g.pr.map(tarjetaPropuesta))).join('');
    html += `<details class="franja" data-neg="${h(g.n.id)}" style="--c:${colorNeg(g.n.id)}" ${actual ? 'open' : ''}>
      <summary><span class="f-barra"></span><span class="f-nom">${h(g.n.nombre)}</span><small class="${actual ? 'muted' : 'senal'}">${actual ? h(cuenta || 'nada pendiente') : '● ' + h(cuenta)}</small><small class="chip">${h(rotuloRuta(g.n))}</small></summary>${dentro}</details>`;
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
  enlazarValidaciones(document, vInicio);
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
// 2.0.53 (Raúl, 10-dic): mientras Alción no contesta, un aviso automático (el único permitido) que da certeza de que
// el mensaje llegó y de que ella lo va a responder. La respuesta en sí siempre la escribe Alción.
function avisoEspera(o) {
  if (o.respuesta || !['nueva', 'en_cola', 'en_curso'].includes(o.estado)) { const e = estadoOrden(o); return e ? `<div class="peq muted" style="margin-bottom:4px">${h(e)}</div>` : ''; }
  // 2.1.2 (Raúl, 15-dic): como WhatsApp, sin frases hechas: ✓ enviado · ✓✓ recibido por Alción · tres puntos = trabajando
  const t = o.estado === 'nueva' ? '<span class="tick" title="Enviado">✓</span>'
    : o.estado === 'en_cola' ? `<span class="tick ok" title="Recibido">✓✓</span> <span class="muted">${h(rotuloCola(o))}</span>`
    : `<span class="pensando"><i></i><i></i><i></i></span>${o.paso ? ` <span class="muted">${h(o.paso)}</span>` : ''}`;
  return `<div class="peq">${t}</div>`;
}
function rotuloCola(o) {
  const aprobado = /^El propietario aprobó/.test(o.texto || '');
  const m = String(o.motivo || 'espera su turno').replace(/^En cola\s*·\s*/, '');
  const fecha = o.programada_para || o.programada;
  return (aprobado ? 'Aprobado · en cola · ' : 'En cola · ') + m + (fecha ? ' · ' + new Date(fecha).toLocaleString('es') : ' · sin hora confirmada');
}
function accionesCola(o) {
  if (!['nueva', 'en_cola'].includes(o.estado)) return '';
  // 2.0.40 (arreglo 5): solo a quien puede: con «Pedir cosas a Alción» en ese negocio o si la pidió esa persona
  if (!(puede('ordenar', o.negocio) || (S.usuario && o.creado_por === S.usuario.id))) return '';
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
    try { const url = await Consumo.enlace(sb, p.imagen); if (url) img = `<img class="media" src="${h(url)}" alt="Miniatura de ${h(p.titulo)}" style="margin-top:8px">`; } catch (e) { }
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

const permisosMostrados = new Map(), notasPermisos = new Set(), permisosRecientes = new Map();
// 2.0.46 (Raúl: «en el chat ella sí explica, pero se aprueba en la notificación y uno no sabe a qué chat pertenece»):
// la computadora manda delante del detalle el tema y lo que Alción escribió en el chat antes de pedir el sí.
function partesPermiso(detalle) {
  let d = String(detalle || ''), tema = '', dice = '';
  const fin = d.indexOf('---FIN---\n');
  if (/^---(TEMA|DICE)---\n/.test(d) && fin >= 0) {
    const cab = d.slice(0, fin); d = d.slice(fin + 10);
    const t = cab.match(/---TEMA---\n([\s\S]*?)\n(?:---DICE---\n|$)/); if (t) tema = t[1].trim();
    const s = cab.match(/---DICE---\n([\s\S]*)$/); if (s) dice = s[1].trim();
  }
  const p = d.split('\n---COMANDO---\n');
  return { tema, dice, explica: p.length > 1 ? p[0] : '', cmd: p.length > 1 ? p[1] : p[0] };
}
function tarjetaPermiso(a, enTema = false) {
  if (a.estado === 'esperando') permisosMostrados.set(a.id, a);
  // 2.0.32 (Raúl): «más detalles» = qué va a pasar y qué afecta, en palabras; el comando técnico queda aparte
  const { tema, dice, explica, cmd } = partesPermiso(a.detalle);
  return `<div class="card permiso" data-dest="a${h(a.id)}"><div class="peq muted">${h(nombreNegocio(a.negocio))} · ${hace(a.creada)}</div>
    ${tema ? `<div class="peq" style="margin-top:2px">Tema: «${h(tema)}»</div>` : ''}
    <div class="tit" style="margin-top:2px">${h(a.que_hace || a.titulo)}</div>
    ${dice ? `<div class="peq muted" style="margin-top:8px">Alción te dice:</div><div style="white-space:pre-wrap;font-size:15px;line-height:1.45;max-height:12em;overflow:auto;border-left:3px solid var(--acento,#7fd1c7);padding:4px 0 4px 10px;margin-top:4px">${h(dice)}</div>` : ''}
    ${explica || !dice ? `<div class="peq" style="margin-top:6px"><span class="warn">Pide tu sí porque es:</span> ${h(a.categoria || '')}</div>` : ''}
    ${explica ? `<details style="margin-top:8px"><summary>Ver qué va a hacer y por qué</summary><div style="margin-top:6px;white-space:pre-wrap;font-size:16px;line-height:1.5">${h(explica)}</div></details>` : ''}
    ${cmd ? `<details class="peq" style="margin-top:6px"><summary class="muted">Ver lo que se va a ejecutar (técnico)</summary><div style="white-space:pre-wrap;word-break:break-all;margin-top:6px">${h(cmd).slice(0, 1200)}</div></details>` : ''}
    ${a.orden && !enTema ? `<button class="ghost" data-responder-permiso='${h(JSON.stringify({orden:a.orden,negocio:a.negocio,titulo:tema||a.que_hace||''}))}'>↩ Responder en el chat</button>` : ''}
    ${enTema && a.estado === 'esperando' ? '<p class="peq muted" style="margin-top:6px">Escribe «sí», «no» o «no, …» aquí abajo.</p>' : ''}
    ${a.estado === 'esperando' ? (a.orden ? '' : '<p class="peq muted">Respóndela en Órdenes, en el chat de su tema.</p>') : '<p class="muted" role="status">Esta solicitud ya tiene una decisión.</p>'}</div>`;
}

// 2.0.40 (punto 14 · buzón 1da2589b: «el visor da error, titila, se detiene y se cierra»). Con la app abierta más de
// una hora, o al volver a ella, el video pedía un enlace vencido, daba error y se cambiaba por el aviso; el refresco
// siguiente volvía a poner el video y el error se repetía: titilaba. Ahora un error pide un enlace nuevo y lo intenta
// una vez más; si igual falla, queda el aviso fijo (también en los refrescos) con «Abrir el video aparte».
const AVISO_VIDEO = 'Este video no se puede ver dentro de la app. Ábrelo aparte con el enlace de abajo.';
const videosFallidos = new Set();
// Revisión Codex (T10): un corte de red no deja el aviso toda la sesión: «Volver a intentar», o al volver la conexión,
// quita la marca y el refresco vuelve a poner el video con un enlace nuevo. «Abrir el video aparte» pide el enlace al
// tocarlo, porque el que se puso al pintar la tarjeta vence en 1 hora.
function reintentarVideo(ruta) { videosFallidos.delete(ruta); refrescar(); }
window.addEventListener('online', () => { if (videosFallidos.size) { videosFallidos.clear(); refrescar(); } });
// Revisión independiente (7): en el navegador del iPhone (Safari) una ventana que se abre después de esperar el enlace
// se bloquea. Se abre vacía en el mismo toque y después se le pone el enlace; en la app instalada lo abre el navegador
// del sistema (P.Browser), que no tiene ese bloqueo.
async function abrirVideo(ev, a) {
  if (ev && ev.preventDefault) ev.preventDefault();
  const w = P.Browser ? null : window.open('', '_blank');
  if (w) { try { w.opener = null; } catch (e) { } }
  let url = '';
  try { url = await Consumo.enlace(sb, a.dataset.abrir); } catch (e) { }
  if (!url) { if (w) w.close(); toast('No pude abrir el video: revisa la conexión y vuelve a tocar «Abrir el video aparte».'); return ''; }
  if (P.Browser) await P.Browser.open({ url });
  else if (w) w.location.href = url;
  else window.location.href = url;          // si igual la bloqueó, se abre en esta misma pestaña
  return url;
}
// 2.1.8: cuenta lo que pesa el video la primera vez que se mira (después sale de la memoria del teléfono)
function contarVideo(v) { const aviso = Consumo.video(v.dataset.ruta, v.dataset.tamano); if (aviso) toast(aviso); }
async function videoFallo(v) {
  if (!v || v.isConnected === false) return '';
  const ruta = (v.dataset && v.dataset.ruta) || '';
  if (ruta && !v.dataset.reintento) {
    v.dataset.reintento = '1';
    try {
      Consumo.olvidar(ruta);                    // 2.1.8: el enlace recordado pudo vencer; se pide uno nuevo
      const url = await Consumo.enlace(sb, ruta);
      if (url) { v.src = url; v.load(); return 'reintento'; }
    } catch (e) { }
  }
  if (ruta) videosFallidos.add(ruta);
  const p = document.createElement('p'); p.className = 'peq warn'; p.textContent = AVISO_VIDEO;
  if (ruta) { const b = document.createElement('button'); b.className = 'ghost'; b.textContent = 'Volver a intentar'; b.onclick = () => reintentarVideo(ruta); p.append(' ', b); }
  v.replaceWith(p);
  return 'aviso';
}

async function vistaArchivos(archivos) {
  const subidos = (archivos || []).filter(a => a.subido);
  // 2.1.8: el enlace se recuerda (el teléfono no vuelve a bajar lo que ya tiene) y los videos en Cloudflare van directo
  const directos = subidos.map(a => Consumo.recordar(a));
  const firmados = await Consumo.enlaces(sb, subidos.filter((a, i) => !directos[i]).map(a => a.ruta));
  const urls = subidos.map((a, i) => ({ ...a, directo: !!directos[i], url: directos[i] || firmados[a.ruta] }));
  const imgs = urls.filter(a => (a.tipo || '').startsWith('image/'));
  let html = '';
  // 2.0.55 (Raúl, 11-dic): un carrusel es UNA pieza; cada lámina lleva su número para decir «la 3 no me gusta».
  if (imgs.length > 1) html += `<div class="peq muted">Carrusel de ${imgs.length} láminas · desliza para verlas en orden</div><div class="carrusel">${imgs.map((a, i) => `<figure class="lam"><img src="${h(a.url)}" alt="${h(a.nombre)}"><figcaption>${i + 1}/${imgs.length}</figcaption></figure>`).join('')}</div>`;
  else if (imgs.length) html += `<img class="media" src="${h(imgs[0].url)}" alt="${h(imgs[0].nombre)}">`;
  for (const a of urls) {
    const t = a.tipo || '';
    if (t.startsWith('video/') && !a.directo && Consumo.frenado()) html += `<p class="peq warn">🎬 ${h(a.nombre)}: este teléfono ya usó casi todos sus datos del mes en la nube. Mira este video en la computadora.</p>`;
    else if (t.startsWith('video/')) html += (videosFallidos.has(a.ruta) ? `<p class="peq warn">${h(AVISO_VIDEO)} <button class="ghost" data-video="${h(a.ruta)}" onclick="reintentarVideo(this.dataset.video)">Volver a intentar</button></p>`
      : `<video class="media" src="${h(a.url)}" data-ruta="${h(a.ruta)}" data-tamano="${+a.tamano || 0}" onplay="contarVideo(this)" controls playsinline preload="none" poster="${h(a.miniatura_r2 || '')}" onerror="videoFallo(this)"></video>`)
      + `<div class="peq"><a href="${h(a.url)}" data-abrir="${h(a.ruta)}" onclick="abrirVideo(event, this)" target="_blank" rel="noopener" style="color:var(--acc)">▶ Abrir el video aparte</a>${a.drive ? ` · <a class="ver-drive" href="${h(a.drive)}" target="_blank" rel="noopener">Abrir en Drive ↗</a>` : ''}</div>`;
    else if (t.startsWith('audio/')) html += `<audio src="${h(a.url)}" controls style="width:100%"></audio>`;
    // 2.1.3 (Raúl, 15-dic: «el guion se ve en letras chiquitísimas»): un guion o copy (.md / .txt) se lee aquí mismo,
    // con letra normal y líneas que bajan según la pantalla, no como archivo crudo.
    else if (/\.(md|txt)$/i.test(a.nombre || a.ruta || '') || /^text\//.test(t)) {
      let txt = ''; try { const r = await fetch(a.url); if (r.ok) txt = await r.text(); } catch (e) { }
      html += txt ? `<div class="doc-leer"><div class="peq muted">📄 ${h(a.nombre)}</div><div style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:16px;line-height:1.6;max-height:70vh;overflow:auto;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.04)">${mdLigero(txt.slice(0, 30000))}</div></div>`
        : `<div class="peq"><a href="${h(a.url)}" target="_blank" style="color:var(--acc)">Abrir ${h(a.nombre)}</a></div>`;
    }
    else if (!t.startsWith('image/')) html += `<div class="peq"><a href="${h(a.url)}" target="_blank" style="color:var(--acc)">Abrir ${h(a.nombre)}</a></div>`;
  }
  const faltan = (archivos || []).filter(a => !a.subido);
  // 2.1.8: sin vista en Cloudflare (pausa, sin servidor o muy pesado), la pieza se abre en Drive
  if (faltan.length) html += faltan.map(a => `<div class="peq">🎬 ${h(a.nombre)} · ${a.drive ? `<a class="ver-drive" href="${h(a.drive)}" target="_blank" rel="noopener">Abrir en Drive ↗</a>` : `<span class="muted">${h(a.motivo || 'está en la laptop')}</span>`}</div>`).join('');
  return html;
}

async function tarjetaResultado(r) {
  return `<div class="card" data-dest="r${h(r.id)}"><div class="tit">${h(r.titulo)}</div><div class="muted peq">${h(nombreNegocio(r.negocio))} · ${h(r.tipo)} · ${hace(r.creado)}</div>
    ${r.detalle ? `<div style="margin-top:8px;white-space:pre-wrap;font-size:16px;line-height:1.55;max-height:60vh;overflow:auto">${mdLigero(r.detalle)}</div>` : ''}
    ${await vistaArchivos(r.archivos)}
    ${r.estado === 'por_aprobar' && r.orden_id ? `<button class="rap" data-responder-permiso='${h(JSON.stringify({ orden: r.orden_id, negocio: r.negocio, titulo: r.titulo || '' }))}'>↩ Responder en el chat</button>`
      : r.estado === 'por_aprobar' ? '<div class="peq muted" style="margin-top:8px">Respóndela en Órdenes, en el chat de su tema.</div>' : ''}</div>`;
}

function permisoTerminado(id) {
  const a = permisosMostrados.get(id);
  if (!a) return;
  permisosRecientes.set(id, { ...a, estado: 'decidida', hasta: Date.now() + 60000 });
  notasPermisos.delete(id); permisosMostrados.delete(id);
  const d = document.querySelector(`.permiso[data-dest="a${CSS.escape(id)}"]`);
  if (!d) return;
  d.querySelector('[data-form-nota]')?.remove();
  const fila = d.querySelector('[data-decision]');
  if (fila) { fila.textContent = 'Esta solicitud ya tiene una decisión.'; fila.setAttribute('role', 'status'); }
}
function activarDecisiones() {
  document.querySelectorAll('[data-nota="abrir"]').forEach(b => b.onclick = () => {
    const card = b.closest('.permiso'), form = card.querySelector('[data-form-nota]');
    const campo = form.querySelector('textarea');
    notasPermisos.add(card.dataset.dest.slice(1)); form.hidden = false; activarMicrofonoRespuesta(form, campo); campo.focus();
  });
  // 2.0.40 (arreglo 5): por una función de la nube que revisa el permiso; el aviso sale solo si de verdad se hizo
  document.querySelectorAll('[data-ahora]').forEach(b => b.onclick = async () => {
    if (b.disabled) return; b.disabled = true;
    const { error } = await sb.rpc('orden_hacer_ahora', { p_orden: b.dataset.ahora });
    if (error) { b.disabled = false; return toast(errorNube(error)); }
    toast('Va primero. Si tu sesión de 5 horas está al límite, igual espera a que se renueve.'); mostrar(S.vista);
  });
  document.querySelectorAll('[data-cancelar]').forEach(b => b.onclick = async () => {
    if (b.disabled) return; b.disabled = true;
    const { error } = await sb.rpc('orden_cancelar', { p_orden: b.dataset.cancelar });
    if (error) { b.disabled = false; return toast(errorNube(error)); }
    toast('Cancelada: Alción no la hace.'); mostrar(S.vista);
  });
  document.querySelectorAll('[data-prop]').forEach(b => b.onclick = async () => {
    const enviar = async nota => {
      if (b.disabled) return false;
      b.disabled = true;
      try {
        const { error } = await sb.from('propuestas').update({ estado: b.dataset.d, nota, decidido: new Date().toISOString() }).eq('id', b.dataset.prop).eq('estado', 'por_decidir');
        if (error) { toast(errorNube(error)); return false; }
        toast({ me_gusta: 'Quedó como encargo. No se publica nada sin tu sí.', cambiar: 'Alción la rehace.', no: 'Descartada.' }[b.dataset.d]);
        mostrar(S.vista); return true;
      } finally { b.disabled = false; }
    };
    if (b.dataset.d === 'cambiar') cajaCambio('propuesta:' + b.dataset.prop, '¿Qué le cambiarías a esta propuesta?', enviar);
    else await enviar(null);
  });
  // 2.0.48 (Raúl: «que lo pueda responder en órdenes también, porque solo sale aprobar»): desde Hoy o el aviso, el
  // tema de la tarjeta se abre en Órdenes con la caja lista para escribir «sí», «no» o lo que quieras decirle.
  document.querySelectorAll('[data-responder-permiso]').forEach(b => b.onclick = async () => {
    const d = JSON.parse(b.dataset.responderPermiso);
    let hilo = d.orden;
    try { const { data } = await sb.from('ordenes').select('id,hilo').eq('id', d.orden).maybeSingle(); if (data) hilo = data.hilo || data.id; } catch (e) { }
    S.respondiendo = { hilo, titulo: d.titulo || 'este tema', negocio: d.negocio, permiso: true };
    await irA({ vista: 'ordenes', negocio: d.negocio, id: 'o' + hilo });
    const t = $('#o-texto'); if (t) { t.focus(); t.scrollIntoView({ block: 'center' }); }
  });
  document.querySelectorAll('[data-permiso]').forEach(b => b.onclick = async () => {
    const card = b.closest('.permiso'), si = b.dataset.si === '1', id = b.dataset.permiso;
    const campo = card.querySelector('textarea');
    const limpiar = campo?.dataset?.claveBorrador ? alEnviarCampos(campo) : null;
    const nota = b.dataset.nota === 'enviar' ? campo.value.trim() : null;
    if (b.dataset.nota === 'enviar' && !nota) return toast('Escribe tu nota.');
    if (si && !card.hasAttribute('data-sin-confirmar') && !confirm('¿Apruebas que Alción lo haga?')) return;
    const botones = card.querySelectorAll('button'); botones.forEach(x => x.disabled = true);
    const { data, error } = await sb.from('aprobaciones').update({ estado: si ? 'aprobada' : 'rechazada', nota,
      respondida: new Date().toISOString(), quien: 'teléfono' }).eq('id', id).eq('estado', 'esperando').select();
    if (error) { botones.forEach(x => x.disabled = false); return toast(errorNube(error)); }
    limpiar?.(); permisoTerminado(id);
    // Revisión Codex (N2/T8): «en el mismo tema» solo si la nube creó el turno con la nota (tiempo 2)
    toast(!data.length ? 'Esa solicitud ya tenía una decisión.' : nota ? (data[0].orden_respuesta ? 'Tu nota llegó a Alción en el mismo tema. Esta acción no se hace.'
      : 'Tu nota llegó a Alción con el rechazo. Esta acción no se hace.')
      : si ? 'Aprobado: Alción sigue.' : 'Rechazado: Alción no lo hará.');
    refrescar();
  });
}
function enlazarValidaciones(zona, despues) {
  zona.querySelectorAll('[data-rv],[data-res]').forEach(b => b.onclick = async e => {
    e.preventDefault();
    const id = b.dataset.rv || b.dataset.res, estado = b.dataset.d;
    const enviar = async comentario => {
      if (b.disabled) return false;
      const botones = [...b.parentElement.querySelectorAll('button')];
      botones.forEach(x => x.disabled = true);
      try {
        const { data, error } = await sb.from('resultados').update({ estado, comentario, decidido: new Date().toISOString() })
          .eq('id', id).eq('estado', 'por_aprobar').select('id');
        if (error) { toast(errorNube(error)); return false; }
        toast(data.length ? { me_gusta: 'Aprobado.', cambiar: 'Alción lo corrige y te avisa.', no: 'Descartado.' }[estado] : 'Esa validación ya tenía una decisión.');
        despues(); return true;
      } catch (e) { toast(errorNube(e)); return false; }
      finally { botones.forEach(x => x.disabled = false); }
    };
    if (estado === 'cambiar') cajaCambio('validar:' + id, '¿Qué cambio quieres? Alción lo corrige en este tema.', enviar);
    else await enviar(null);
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
  firma: os => { const u = os.find(x => x.estado==='lista'&&x.respuesta); return u ? u.id + ':' + String(u.respuesta).length : ''; },
  nuevo(k, os) { const f = this.firma(os); return !!f && this.leer('temas-vistos')[k] !== f; },
  visto(k, f) { const v = this.leer('temas-vistos'); delete v[k]; v[k] = f; this.guardar('temas-vistos', v); },
  // 2.1.3 (Raúl, 15-dic: «se me va para arriba, para abajo»): cada tema se ordena por la fecha en que apareció; nada se mueve solo
  nacio(k, f) { const v = this.leer('temas-nacio'); if (!v[k] && f) { v[k] = f; localStorage.setItem('temas-nacio', JSON.stringify(Object.fromEntries(Object.entries(v).slice(-800)))); } return v[k] || f || ''; },
  limpias() { try { return new Set(JSON.parse(localStorage.getItem('temas-limpias')) || []); } catch (e) { return new Set(); } },
  limpiar(ks) { const s = this.limpias(); ks.forEach(k => s.add(k)); localStorage.setItem('temas-limpias', JSON.stringify([...s].slice(-1500))); },
  irA(d) { const x = d.querySelector('[data-aqui]') || [...d.querySelectorAll('.burbuja-al,.burb-al')].pop(); if (x) { x.style.scrollMarginTop = '120px'; x.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
};
const paginasTema = new Map(), temasAbiertos = new Map(), turnosVistos = new Set();
let revisionTemas = 0;
function estadoOrden(o, nueva = false) {
  if (o.estado === 'nueva') return 'Recibida';
  if (o.estado === 'en_cola') return rotuloCola(o);
  if (o.estado === 'en_curso') return 'En curso' + (o.paso ? ' · ' + o.paso : '');
  if (o.estado === 'error') return 'Error';
  if (o.estado === 'cancelada') return 'Cancelada' + (o.motivo ? ' · ' + o.motivo : '');
  return nueva ? 'Respuesta nueva' : '';   // 2.0.54 (Raúl): sin «Respondida» pegado al mensaje
}
async function consultarTema(id, negocio, antes) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const turno = await sb.from('ordenes').select('*').eq('negocio', negocio).eq('id', id).maybeSingle();
  if (turno.error) throw turno.error;
  if (!turno.data) return null;
  const k = turno.data.hilo || id;
  let consulta = sb.from('ordenes').select('*').eq('negocio', negocio).eq('hilo', k).order('creada', {ascending:false})
    .order('id', {ascending:false}).limit(21);
  if (antes) consulta = consulta.or(`creada.lt.${antes.creada},and(creada.eq.${antes.creada},id.lt.${antes.id})`);
  const [filas, raiz] = await Promise.all([consulta, k === id ? turno : sb.from('ordenes').select('*').eq('negocio', negocio).eq('id', k).maybeSingle()]);
  if (filas.error || raiz.error) throw filas.error || raiz.error;
  return { k, raiz: raiz.data, turno: turno.data, ordenes: filas.data.slice(0,20), mas: filas.data.length > 20 };
}
function turnosDelTema(p) {
  return [...new Map([p.raiz,p.turno,...(p.fijados||[]),...(p.previas||[]),...p.ordenes].filter(Boolean).map(o=>[o.id,o])).values()]
    .sort((a,b)=>b.creada.localeCompare(a.creada)||b.id.localeCompare(a.id));
}
function marcarTurnosVistos(os) {
  if (S.yo.legado) return;
  const ids = os.filter(o => o.respuesta && !turnosVistos.has(o.id)).map(o => o.id);
  if (!ids.length) return;
  ids.forEach(id => turnosVistos.add(id));
  sb.rpc('marcar_vistas', { p_ids: ids }).then(({error}) => { if (error) ids.forEach(id=>turnosVistos.delete(id)); },
    () => ids.forEach(id=>turnosVistos.delete(id)));
}
// ---------- Órdenes 2.1 (encargo 2.1, etapa E2) ----------
// Raúl (11-dic): una lista FINA de chats con los temas de TODOS los clientes mezclados, cada uno con su color, como en la
// 2.0.50-53 («lanzaditas, flaquitas»). Al tocar uno se abre su chat, como WhatsApp, con «← Órdenes» siempre visible.
// Lo que espera tu sí (solo producción y programación) es una pregunta amable DENTRO del chat, de una en una («1 de 3»),
// con respuestas rápidas chicas; al responder, la pregunta y tu respuesta quedan en la conversación.
async function vOrdenes() {
  const m = $('#vista');
  if (S.chat && (S.chat.negocio !== S.negocio || !S.negocios.some(n => n.id === S.chat.negocio))) S.chat = null;   // cambió el cliente de arriba
  if (S.chat && S.destino?.vista === 'ordenes' && S.destino.id && S.destino.id !== 'o' + S.chat.k) S.chat = null;   // un aviso lleva a otro tema
  if (S.chat) S.respondiendo = { hilo: S.chat.k, titulo: S.chat.titulo, negocio: S.chat.negocio, permiso: !!S.chat.pide, fijo: true };
  else if (S.respondiendo && S.respondiendo.fijo) S.respondiendo = null;
  const t = $('#titulo-vista'); if (t) t.hidden = !!S.chat;
  const modo = S.chat ? 'chat:' + S.chat.k : 'lista', primera = m.dataset.modo !== modo || !$(S.chat ? '#o-chat' : '#o-lista');
  if (primera) {
    m.dataset.modo = modo;
    m.innerHTML = S.chat
      ? `<div class="barra-chat"><button class="atras" id="o-atras">← Órdenes</button><div class="bc-tit"><div class="bc-t">${h(S.chat.titulo)}</div><div class="bc-s" style="--c:${colorNeg(S.chat.negocio)}">${h(nombreNegocio(S.chat.negocio))}</div></div></div>${cajaOrden()}<div id="o-chat"><p class="vacio">Cargando…</p></div>`
      : `<div id="o-otros"></div>${cajaOrden()}<div id="o-lista"><p class="vacio">Cargando…</p></div>`;
    if (S.chat) $('#o-atras').onclick = cerrarChat;
  } else ponerCaja();
  activarOrden(vOrdenes);
  if (S.chat) { ajustarBarraChat(); return pintarChat(primera); }
  pintarOtros().catch(() => { });
  await pintarOrdenes();
}
function ajustarBarraChat() { const c = $('.cabeza'); if (c) document.documentElement.style.setProperty('--alto-cabeza', c.offsetHeight + 'px'); }
// entrar y salir del chat con el mismo movimiento que las pestañas: entra desde la derecha, vuelve desde la izquierda
function cambiarModoOrdenes(dx, hacer) {
  const vista = $('#vista');
  if (!conMovimiento() || S.vista !== 'ordenes') { hacer(); return vOrdenes(); }
  const tok = S.tokVista = (S.tokVista || 0) + 1;
  $('#app').style.setProperty('--dx', dx);
  [...vista.children, $('#titulo-vista')].forEach(e => e && e.classList.add('saliendo'));
  return new Promise(r => setTimeout(r, 110)).then(() => {
    if (tok !== S.tokVista) return;
    hacer(); ponerTitulo('ordenes', true); vigilarEntrada();
    return Promise.resolve(vOrdenes()).finally(limpiarSaliendo);
  });
}
function abrirChat(k, negocio, titulo, pide) {
  if (negocio && negocio !== S.negocio) { S.negocio = negocio; localStorage.setItem('negocio', negocio); $('#negocio').value = negocio; pintarClientePill(); campana(); }
  S.listaScroll = scrollY;
  return cambiarModoOrdenes(1, () => { S.chat = { k, negocio: negocio || S.negocio, titulo: titulo || 'Tema', pide: pide || 0 }; Temas.tocar(k, true); temasAbiertos.set(k, S.chat.negocio); });
}
function cerrarChat() {
  const y = S.listaScroll || 0;
  return Promise.resolve(cambiarModoOrdenes(-1, () => { S.chat = null; })).then(() => scrollTo(0, y));
}
// lo de arriba de la lista: las ideas que propone Alción y lo que pregunta sin tema (raro, pero nada queda escondido)
async function pintarOtros() {
  const z = $('#o-otros'); if (!z) return;
  const ids = S.negocios.map(n => n.id);
  const [pr, sueltos] = await Promise.all([
    sb.from('propuestas').select('negocio').eq('estado', 'por_decidir').in('negocio', ids).limit(100),
    sb.from('aprobaciones').select('*').eq('estado', 'esperando').in('negocio', ids).is('orden', null).order('creada', { ascending: true })]);
  if (z !== $('#o-otros') || S.chat) return;
  const n = (pr.data || []).length;
  pintarSin(z, (n ? `<button class="chip-idea" data-ver-ideas>💡 Alción te propone ${n} ${n === 1 ? 'idea' : 'ideas'}</button>` : '')
    // 2.1 (revisión E5, decisión 3): de una en una; «1 de N» avisa que vienen más
    + (((sueltos && sueltos.data) || []).length ? preguntaPermiso(sueltos.data[0], 1, sueltos.data.length, true) : ''));
  activarDecisiones();
  const bp = z.querySelector('[data-ver-ideas]'); if (bp) bp.onclick = () => mostrar('inicio');
}
// una línea de texto llano para la vista previa de la fila (sin negritas, viñetas ni títulos)
function vistaPrevia(t) { return String(t || '').replace(/[*#`>_]+/g, '').replace(/^\s*[-•]\s*/gm, '').replace(/\s+/g, ' ').trim().slice(0, 110); }
async function pintarOrdenes() {
  const lista = $('#o-lista'), rev = ++revisionTemas, ids = S.negocios.map(n => n.id);
  if (!lista) return;
  if (!ids.length) { lista.innerHTML = '<p class="vacio">Todavía no hay clientes.</p>'; return; }
  const destino = S.destino?.vista === 'ordenes' ? S.destino : null;
  const [ultimas, validacion, recientes, esperan] = await Promise.all([
    sb.from('ordenes').select('*').in('negocio', ids).order('creada', {ascending:false}).order('id', {ascending:false}).limit(60),
    sb.from('resultados').select('id,titulo,orden_id,negocio').in('negocio', ids).eq('estado','por_aprobar').limit(80),
    sb.from('ordenes').select('*').in('negocio', ids).in('estado',['lista','error']).order('terminada',{ascending:false,nullsFirst:false}).limit(30),
    sb.from('aprobaciones').select('*').in('negocio', ids).eq('estado','esperando').order('creada',{ascending:false})]);
  const vigente = () => lista === $('#o-lista') && !S.chat && rev === revisionTemas;
  if (!vigente()) return;
  if (ultimas.error) { if (!lista.querySelector('.tema-fila')) lista.textContent = 'No pude cargar las órdenes.'; return; }
  const porValidar = validacion.data || [], permisos = esperan && !esperan.error ? (esperan.data || []) : [];
  const filas = [...new Map([...(recientes.data||[]),...(ultimas.data||[])].map(o=>[o.id,o])).values()]
    .sort((a,b)=>b.creada.localeCompare(a.creada)||b.id.localeCompare(a.id));
  const referencias = new Map(filas.map(o=>[o.id,o]));
  const destinoId = destino && (destino.turno || (destino.id?.startsWith('o') ? destino.id.slice(1) : null)
    || (destino.id?.startsWith('a') ? permisos.find(a => a.id === destino.id.slice(1))?.orden : null)
    || (destino.id?.startsWith('r') ? porValidar.find(r => r.id === destino.id.slice(1))?.orden_id : null));
  const faltan = [...new Set([...porValidar.map(r=>r.orden_id), ...permisos.map(a=>a.orden), destinoId].filter(id=>id&&!referencias.has(id)))];
  if (faltan.length) {
    const {data} = await sb.from('ordenes').select('id,hilo,negocio,titulo').in('id', faltan);
    for (const o of data || []) referencias.set(o.id,o);
  }
  if (!vigente()) return;
  const temaDe = id => { const o = referencias.get(id); return o ? (o.hilo || o.id) : null; };
  const pend = new Map();
  for (const id of [...porValidar.map(r => r.orden_id), ...permisos.map(a => a.orden)]) { const k = temaDe(id); if (k) pend.set(k, (pend.get(k) || 0) + 1); }
  // un aviso que lleva a un tema lo abre directo (el chat), con el turno marcado
  if (destinoId && temaDe(destinoId)) {
    const k = temaDe(destinoId), o = referencias.get(k) || referencias.get(destinoId);
    destino.id = 'o' + k; if (destinoId !== k) destino.turno = destinoId;
    return abrirChat(k, o.negocio, o.titulo || tituloCorto(o.texto || ''), pend.get(k) || 0);
  }
  const grupos = new Map();
  for (const o of filas.filter(o=>!esResolutor(o))) { const k=o.hilo||o.id; if(!grupos.has(k))grupos.set(k,[]); grupos.get(k).push(o); }
  const etapaDe = os => Math.max(...os.map(o => Math.max(o.etapa || 0, o.estado === 'lista' ? 1 : 0)));
  const temas = [...grupos.entries()].map(([k, os]) => {
    const raiz = os.find(o => o.id === k) || os[os.length - 1], ult = turnoVivo(os), pide = pend.get(k) || 0;
    const titulo = raiz.titulo || os.find(o => o.titulo)?.titulo || tituloCorto(raiz.texto);
    const vivo = ['nueva', 'en_cola', 'en_curso'].includes(ult.estado);
    let av = null; try { av = resumirConversacion(k, os, Array.from({ length: pide }, () => ({ clase: 'permiso' }))); } catch (e) { }
    const conRespuesta = os.find(o => o.respuesta);
    const linea = vivo && !pide ? (estadoOrden(ult) || 'En curso') : conRespuesta ? vistaPrevia(conRespuesta.respuesta) : vistaPrevia(ult.texto);
    const cuando = os.reduce((x, o) => [o.creada, o.terminada].filter(Boolean).reduce((a, b) => a > b ? a : b, x), '');
    const nace = Temas.nacio(k, os.reduce((x, o) => !x || o.creada < x ? o.creada : x, ''));
    return { k, negocio: raiz.negocio || ult.negocio, titulo, pide, vivo, linea, cuando, nace, nuevo: Temas.nuevo(k, os),
             av: av && av.porcentaje != null ? av.porcentaje : etapaDe(os) * 33, listo: etapaDe(os) >= 3 && !vivo && !pide,
             interno: temaInterno(k, os, pide), estado: estadoTema(ult, etapaDe(os), pide), pedido: vivo && !pide ? ultimoPedido(os) : '' };
  }).sort((a, b) => b.nace.localeCompare(a.nace));
  S.pendientesPorCliente = {};
  for (const t of temas) if (t.pide) S.pendientesPorCliente[t.negocio] = (S.pendientesPorCliente[t.negocio] || 0) + t.pide;
  // cada fila es un tema (data-k), con su barra de avance abajo (encargo 2.1: «barra de avance y lo terminado plegado»)
  const fila = t => `<button class="tema-fila${t.pide ? ' pide' : ''}${t.nuevo ? ' nuevo' : ''}" data-tema="${h(t.k)}" data-neg="${h(t.negocio)}" data-tit="${h(t.titulo)}" data-pide="${t.pide}" data-k="${h(t.k)}" data-dest="o${h(t.k)}" style="--c:${colorNeg(t.negocio)}">`
    + `<span class="tf-l1"><span class="tf-tit">${h(t.titulo)}</span><span class="tf-hora">${t.cuando ? h(hace(t.cuando)) : ''}</span></span>`
    + `<span class="tf-l2"><b>${h(nombreNegocio(t.negocio))}</b><span class="tf-txt">· ${t.estado ? `<b>${h(t.estado)}</b> · ` : ''}${h(t.pedido)}${h(t.linea)}</span>${t.pide ? `<span class="tf-pide">${t.pide} te ${t.pide === 1 ? 'espera' : 'esperan'}</span>` : t.vivo ? '<span class="punto-vivo"></span>' : ''}</span>`
    + (t.listo ? '' : `<span class="tf-av" style="--p:${Math.max(0.04, Math.min(100, t.av) / 100)}"></span>`) + '</button>';
  // 2.1.3 (Raúl, 15-dic): arriba SOLO el cliente elegido (sus pendientes y, plegados, sus terminados); abajo «Otros
  // clientes», cada uno cerrado con lo que le espera. Tocar un tema de otro cliente lo abre y cambia el cliente.
  const mios = temas.filter(t => t.negocio === S.negocio && !t.interno), limpias = Temas.limpias();
  const internos = temas.filter(t => t.negocio === S.negocio && t.interno);
  const abiertos = mios.filter(t => !t.listo), listos = mios.filter(t => t.listo && !limpias.has(t.k));
  const otros = S.negocios.filter(n => n.id !== S.negocio).map(n => ({ n, ts: temas.filter(t => t.negocio === n.id && !t.listo && !t.interno) })).filter(x => x.ts.length);
  const abiertosOtros = new Set([...lista.querySelectorAll('details.otro-cli[open]')].map(d => d.dataset.neg));
  const terminadasAbierta = lista.querySelector('details.terminadas:not([data-internos])')?.open ? ' open' : '';
  const internosAbiertos = lista.querySelector('details[data-internos]')?.open ? ' open' : '';
  pintarSin($('#o-lista'), `<div class="peq muted" style="margin:4px 2px 6px">Pendientes · <b style="color:${colorNeg(S.negocio)}">${h(nombreNegocio(S.negocio))}</b></div>`
    + (abiertos.length ? abiertos.map(fila).join('') : `<p class="vacio">${mios.length ? 'Nada pendiente en este cliente.' : (puede('ordenar') ? 'Todavía no hay órdenes de este cliente. Escríbele a Alción aquí abajo.' : 'Todavía no hay órdenes.')}</p>`)
    + (listos.length ? `<details class="terminadas"${terminadasAbierta}><summary>Terminados (${listos.length}) ›</summary><button class="ghost chico" id="o-limpiar" style="margin:6px 0">🧹 Limpiar terminados</button>${listos.map(fila).join('')}</details>` : '')
    + (internos.length ? `<details class="terminadas" data-internos${internosAbiertos}><summary>Lo que hizo CGE solo (${internos.length}) ›</summary><p class="peq muted" style="margin:6px 2px">Revisiones y tareas internas. No son pedidos tuyos ni tienes que responder.</p>${internos.map(fila).join('')}</details>` : '')
    + (otros.length ? `<div class="peq muted" style="margin:18px 2px 6px">Otros clientes</div>` + otros.map(({ n, ts }) => {
        const esperan = ts.reduce((s, t) => s + t.pide, 0);
        return `<details class="card otro-cli" data-neg="${h(n.id)}"${abiertosOtros.has(n.id) ? ' open' : ''} style="padding:10px 12px"><summary style="display:flex;gap:8px;align-items:center"><b style="flex:1;color:${colorNeg(n.id)}">${h(n.nombre)}</b><span class="peq muted">${ts.length} pendiente${ts.length === 1 ? '' : 's'}</span>${esperan ? `<span class="tf-pide">${esperan} te ${esperan === 1 ? 'espera' : 'esperan'}</span>` : ''}</summary>`
          + `${ts.map(fila).join('')}<button class="btn chico" data-cambiar-neg="${h(n.id)}" style="margin-top:8px">Trabajar en ${h(n.nombre)}</button></details>`;
      }).join('') : ''));
  { const l = $('#o-limpiar'); if (l) l.onclick = e => { e.preventDefault(); Temas.limpiar(listos.map(t => t.k)); pintarOrdenes(); }; }
  lista.querySelectorAll('[data-tema]').forEach(b => b.onclick = () => abrirChat(b.dataset.tema, b.dataset.neg, b.dataset.tit, Number(b.dataset.pide) || 0));
}
// ---------- el chat de un tema ----------
const piezasChat = new Map();
function preguntaValidacion(r, n, total) {
  const cab = `${total > 1 ? `<span class="pq-n">${n} de ${total}</span>` : ''}`;
  // 2.1.8 (Raúl, 22-dic: «nada de tarjetas ni botones… que yo le diga sí, no, y sea conversación fluida»)
  const botones = puede('aprobar', r.negocio)
    ? `<p class="pq-ayuda">Respóndeme aquí abajo con tus palabras: «sí», «no» o qué le cambiarías.${total > 1 ? ' Puedes responder todas juntas: «sí, no, sí».' : ''}</p>`
    : `<p class="peq muted">La aprobación es del administrador: ya le llegó. Si quieres un cambio, escríbelo aquí abajo.</p>`;
  return `<div class="burbuja-al pregunta aprob" data-aqui data-dest="r${h(r.id)}">${cab}<div class="pq-t">¿Te gusta <b>${h(r.titulo || 'esta pieza')}</b>?</div>
    ${r.detalle ? `<div class="respuesta pq-detalle">${mdLigero(r.detalle)}</div>` : ''}<div class="pq-pieza" data-pieza="${h(r.id)}"></div>${botones}</div>`;
}
function preguntaPermiso(a, n, total, suelta = false) {
  if (a.estado === 'esperando') permisosMostrados.set(a.id, a);
  const { tema, dice, explica, cmd } = partesPermiso(a.detalle), que = (a.categoria || '') + ' ' + (a.que_hace || ''), publicar = /publica|programa/i.test(que);
  // plata, envíos y anuncios conservan el «¿seguro?» del teléfono; lo demás se responde con un toque
  const delicado = /gast|dinero|pago|presupuesto|envi|correo|campa|anunci/i.test(que);
  return `<div class="burbuja-al pregunta permiso aprob" data-aqui data-dest="a${h(a.id)}"${delicado ? '' : ' data-sin-confirmar'}>${suelta ? `<span class="pq-n">Alción te pregunta · ${h(nombreNegocio(a.negocio))}${total > 1 ? ` · ${n} de ${total}` : ''}</span>${tema ? `<div class="peq muted">Tema: «${h(tema)}»</div>` : ''}` : total > 1 ? `<span class="pq-n">${n} de ${total}</span>` : ''}
    <div class="pq-t">${dice ? mdLigero(dice) : `¿Le doy? <b>${h(a.que_hace || a.titulo || '')}</b>`}</div>${dice && a.que_hace ? `<div class="peq muted">${h(a.que_hace)}</div>` : ''}
    ${explica || cmd ? `<details class="pq-mas"><summary>Qué va a hacer</summary>${explica ? `<div class="peq" style="white-space:pre-wrap">${h(explica)}</div>` : ''}${cmd ? `<details class="peq"><summary class="muted">Ver lo que se va a ejecutar (técnico)</summary><div style="white-space:pre-wrap;word-break:break-all">${h(cmd).slice(0, 1200)}</div></details>` : ''}</details>` : ''}
    <p class="pq-ayuda">${suelta ? 'Ábrelo en su chat y respóndeme' : 'Respóndeme aquí abajo'}: «sí», «no» o «no, …» con lo que prefieras${publicar ? ' (por ejemplo «no, mejor el jueves a las 7»)' : ''}.</p>${suelta && a.orden ? `<button class="rap" data-responder-permiso='${h(JSON.stringify({ orden: a.orden, negocio: a.negocio, titulo: tema || a.que_hace || '' }))}'>↩ Responder en el chat</button>` : ''}</div>`;
}
const RESPUESTA_DADA = { me_gusta: 'Sí', cambiar: 'Sí, con cambios', no: 'No', aprobada: 'Sí, adelante', rechazada: 'No' };
async function pintarChat(primera) {
  const c = S.chat, zona = $('#o-chat'), rev = ++revisionTemas; if (!zona || !c) return;
  const vigente = () => S.chat === c && zona === $('#o-chat') && rev === revisionTemas;
  let p = null, rs = { data: [] }, ap = { data: [] };
  try {
    [p, rs, ap] = await Promise.all([consultarTema(c.k, c.negocio),
      sb.from('resultados').select('*').eq('negocio', c.negocio).order('creado', { ascending: false }).limit(120),
      sb.from('aprobaciones').select('*').eq('negocio', c.negocio).order('creada', { ascending: false }).limit(120)]);
  } catch (e) { if (vigente()) zona.innerHTML = `<p class="vacio">No pude abrir este tema: ${h(errorNube(e))}</p>`; return; }
  if (!vigente()) return;
  if (!p) { zona.innerHTML = '<p class="vacio">No encontré este tema. Vuelve a Órdenes.</p>'; return; }
  const previa = paginasTema.get(p.k) || {};
  p.previas = previa.previas; p.masPrevias = previa.masPrevias; p.fijados = previa.fijados || [];
  const d = S.destino?.vista === 'ordenes' && S.destino.turno ? S.destino.turno : null;
  if (d && !turnosDelTema(p).some(o => o.id === d)) { const { data } = await sb.from('ordenes').select('*').eq('id', d).maybeSingle(); if (data) p.fijados = [...p.fijados, data]; }
  paginasTema.set(p.k, p);
  const os = turnosDelTema(p), ids = new Set(os.map(o => o.id));
  // lo que no está entre los turnos cargados se busca por su tema (puede venir de un turno más viejo)
  const delTema = x => x && (ids.has(x) || x === c.k);
  const sueltas = [...new Set([...(rs.data || []).map(r => r.orden_id), ...(ap.data || []).map(a => a.orden)].filter(x => x && !ids.has(x)))];
  const hiloDe = new Map();
  if (sueltas.length) { const { data } = await sb.from('ordenes').select('id,hilo').in('id', sueltas); for (const o of data || []) hiloDe.set(o.id, o.hilo || o.id); }
  if (!vigente()) return;
  const esDelTema = x => delTema(x) || hiloDe.get(x) === c.k;
  const res = (rs.data || []).filter(r => esDelTema(r.orden_id)), apr = (ap.data || []).filter(a => esDelTema(a.orden));
  const valida = res.filter(r => r.estado === 'por_aprobar'), pide = apr.filter(a => a.estado === 'esperando');
  c.pide = valida.length + pide.length;
  if (S.respondiendo && S.respondiendo.fijo) S.respondiendo.permiso = !!pide.length;
  if (primera || Temas.nuevo(c.k, os)) { Temas.visto(c.k, Temas.firma(os)); marcarTurnosVistos(os); }
  // la conversación en orden: tus mensajes, lo que contestó Alción y las preguntas ya respondidas, con tu respuesta
  const quien = o => o.origen === 'revisor' ? '🔎 revisor del día' : (o.creado_por && o.creado_por !== S.usuario.id && S.yo.correos[o.creado_por]) ? 'pidió ' + S.yo.correos[o.creado_por] : '';
  const items = [];
  const explicacion = explicacionAutomatica(os);
  if (explicacion) items.push(['', `<div class="nota-auto peq" data-k="explica-auto">ℹ️ ${h(explicacion)}</div>`]);
  for (const o of unirPartesUI(os)) {
    // 2.1.2 (Raúl, 15-dic): lo que el sistema escribe solo (al aprobar, reabrir, etc.) ya no parece un mensaje tuyo
    if (esAutomatica(o)) items.push([o.creada, `<div class="nota-auto muted peq" data-dest="t${h(o.id)}">⚙ Automático · ${h(resumenAutomatica(o))} · ${hace(o.creada)}</div>`]);
    else items.push([o.creada, `<div class="burbuja-yo" data-dest="t${h(o.id)}">${o.origen==='voz'?'🎙 ':''}${h(o.texto)}<span class="msg-hora">${hace(o.creada)}${quien(o) ? ' · ' + h(quien(o)) : ''}</span></div>`]);
    const resp = avisoEspera(o) + (o.respuesta ? `<div class="respuesta">${mdLigero(o.respuesta)}</div>` : '') + accionesCola(o);
    if (resp) items.push([o.terminada || o.creada, `<div class="burbuja-al" data-k="respuesta-${h(o.id)}">${resp}</div>`]);
  }
  for (const r of res.filter(r => r.estado !== 'por_aprobar')) {
    piezasChat.set(r.id, r.archivos);
    items.push([r.creado, `<div class="burbuja-al ya aprob" data-dest="r${h(r.id)}">¿Te gusta <b>${h(r.titulo || 'esta pieza')}</b>?${(r.archivos || []).some(x => x.subido) ? `<details class="ver-pieza" data-pieza-ver="${h(r.id)}"><summary>Ver la pieza</summary><div></div></details>` : ''}</div>`]);
    if (RESPUESTA_DADA[r.estado]) items.push([r.decidido || r.creado, `<div class="burbuja-yo aprob-resp">${h(RESPUESTA_DADA[r.estado])}${r.comentario ? ': ' + h(r.comentario) : ''}</div>`]);
  }
  for (const a of apr.filter(a => a.estado !== 'esperando')) {
    const { dice } = partesPermiso(a.detalle);
    items.push([a.creada, `<div class="burbuja-al ya aprob" data-dest="a${h(a.id)}">${dice ? h(vistaPrevia(dice)) : h(a.que_hace || a.titulo || '')}</div>`]);
    const dijo = a.estado === 'aprobada' && /publica|programa/i.test((a.categoria || '') + ' ' + (a.que_hace || '')) ? 'Sí, ese día' : RESPUESTA_DADA[a.estado];
    if (dijo) items.push([a.respondida || a.creada, `<div class="burbuja-yo aprob-resp">${h(dijo)}${a.nota ? ': ' + h(a.nota) : ''}</div>`]);
  }
  items.sort((x, y) => String(x[0] || '').localeCompare(String(y[0] || '')));
  // lo que espera tu sí va al final, de una en una: al responder aparece la siguiente
  const preguntas = [...valida.map(r => ['v', r]), ...pide.map(a => ['p', a])], total = preguntas.length;
  let pregunta = '';
  if (total) { const [tipo, x] = preguntas[0]; pregunta = tipo === 'v' ? preguntaValidacion(x, 1, total) : preguntaPermiso(x, 1, total); }
  const cerca = innerHeight + scrollY >= document.documentElement.scrollHeight - 160;
  const anteriores = (p.masPrevias ?? p.mas) ? `<button class="rap ver-antes" data-anteriores="${h(c.k)}">Ver mensajes anteriores</button>` : '';
  const atajos = puede('ordenar', c.negocio) && !total && !explicacion ? `<div class="acciones-chat"><button class="rap" data-rapido="que" data-hilo="${h(c.k)}" data-tit="${h(c.titulo)}">¿En qué va?</button><button class="rap" data-rapido="termina" data-hilo="${h(c.k)}" data-tit="${h(c.titulo)}">Termínalo</button></div>` : '';
  // 2.1.3 (Raúl, 15-dic: «tengo que tener un botón que me diga terminar este chat»): siempre a mano, con su motivo
  // 2.1 (cd6428ea): en un chat automático que ya terminó no hay nada que terminar ni preguntar
  const yaTermino = !!explicacion && chatYaTermino(os);
  const terminar = puede('ordenar', c.negocio) && !yaTermino ? `<details class="cerrar-chat"><summary class="rap">Terminar este chat</summary><div class="rapidas" style="margin-top:6px">${[['hecho', '✔ Terminado'], ['no_funciono', 'No funcionó'], ['incompleto', 'Quedó incompleto'], ['no_se_puede', 'No se va a poder'], ['no_vigente', 'Ya no está vigente']].map(([m, x]) => `<button class="rap" data-cerrar-mot="${m}">${x}</button>`).join('')}</div></details>` : '';
  pintarSin(zona, anteriores + items.map(x => x[1]).join('') + pregunta + atajos + terminar);
  zona.querySelectorAll('[data-cerrar-mot]').forEach(b => b.onclick = async () => {
    const MOT = { hecho: 'Terminado', no_funciono: 'No funcionó', incompleto: 'Quedó incompleto', no_se_puede: 'No se va a poder hacer', no_vigente: 'Ya no está vigente' };
    b.disabled = true;
    const filtro = `id.eq.${c.k},hilo.eq.${c.k}`;
    const r1 = await sb.from('ordenes').update({ estado: 'cancelada', motivo: `Cerrado por el propietario: ${MOT[b.dataset.cerrarMot]}.` }).or(filtro).in('estado', ['nueva', 'en_cola']);
    const r2 = await sb.from('ordenes').update({ etapa: 3 }).or(filtro);
    if (r1.error || r2.error) { b.disabled = false; return toast('No se pudo terminar: ' + errorNube(r1.error || r2.error)); }
    toast('Chat terminado: ' + MOT[b.dataset.cerrarMot].toLowerCase() + '.'); cerrarChat();
  });
  // la pieza que se pregunta se ve grande dentro del chat (carrusel deslizable con «3/6», video o imagen)
  if (total && preguntas[0][0] === 'v') {
    const r = preguntas[0][1], caja = zona.querySelector(`[data-pieza="${CSS.escape(r.id)}"]`);
    if (caja && caja.dataset.lista !== '1') { caja.dataset.lista = '1'; caja.innerHTML = await vistaArchivos(r.archivos); activarCarruseles(caja); }
  }
  zona.querySelectorAll('[data-pieza-ver]').forEach(dt => dt.ontoggle = async () => {
    const div = dt.querySelector('div'); if (!dt.open || div.dataset.lista) return;
    div.dataset.lista = '1'; div.innerHTML = await vistaArchivos(piezasChat.get(dt.dataset.piezaVer)); activarCarruseles(div);
  });
  zona.querySelectorAll('[data-anteriores]').forEach(b => b.onclick = async () => {
    const q = paginasTema.get(c.k), ultimo = (q.previas?.length ? q.previas : q.ordenes).at(-1);
    b.disabled = true; const y = document.documentElement.scrollHeight - scrollY;
    try { const ant = await consultarTema(c.k, c.negocio, ultimo), actual = paginasTema.get(c.k); actual.previas = [...(actual.previas || []), ...ant.ordenes]; actual.masPrevias = ant.mas;
      await pintarChat(false); scrollTo(0, document.documentElement.scrollHeight - y);
    } catch (e) { toast(errorNube(e)); } finally { b.disabled = false; }
  });
  zona.querySelectorAll('[data-rapido]').forEach(b => b.onclick = async e => {
    e.preventDefault();
    const t = b.dataset.tit;
    const texto = b.dataset.rapido === 'que'
      ? `¿Qué pasó con «${t}»? Dime en qué va, qué falta y quién lo tiene que hacer. Si te toca a ti, hazlo.`
      : `Termina «${t}» hasta el final. Lo que falte, hazlo tú; si algo no se puede como se pidió, haz la parte posible y dime cómo completar el resto.`;
    b.disabled = true;
    const { error } = await enviarOrden(texto, { hilo: b.dataset.hilo, titulo: t.slice(0, 120) });
    b.disabled = false;
    if (error) return toast('No se envió: ' + errorNube(error));
    toast(b.dataset.rapido === 'que' ? 'Le pregunté a Alción por ese tema.' : 'Alción lo termina y te avisa.');
    vOrdenes();
  });
  activarDecisiones();
  enlazarValidaciones(zona, vOrdenes);
  const destinoTurno = S.destino?.vista === 'ordenes' && S.destino.id === 'o' + c.k;
  // un aviso que trae a este tema marca el turno pedido (o lo que te espera, o lo último) y se resalta solo eso
  if (destinoTurno) {
    const blanco = (S.destino.turno && zona.querySelector(`[data-dest="t${CSS.escape(S.destino.turno)}"]`)) || zona.querySelector('[data-aqui]')
      || [...zona.querySelectorAll('.burbuja-al,.burbuja-yo')].pop();
    if (blanco) blanco.dataset.dest = 'o' + c.k;
  }
  if (!destinoTurno && (primera || cerca)) { scrollTo(0, document.documentElement.scrollHeight); zona.querySelectorAll('img').forEach(i => i.complete || i.addEventListener('load', () => { if (S.chat === c && innerHeight + scrollY >= document.documentElement.scrollHeight - 400) scrollTo(0, document.documentElement.scrollHeight); }, { once: true })); }
}
// carrusel: «3/6» siempre visible, puntos que siguen a la lámina y la lámina centrada al deslizar
function activarCarruseles(raiz) {
  raiz.querySelectorAll('.carrusel').forEach(car => {
    const lams = [...car.querySelectorAll('.lam')]; if (lams.length < 2 || car.dataset.vivo) return;
    car.dataset.vivo = '1';
    const puntos = document.createElement('div'); puntos.className = 'puntos-car';
    puntos.innerHTML = lams.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('');
    car.after(puntos);
    let marco = 0;
    car.addEventListener('scroll', () => { cancelAnimationFrame(marco); marco = requestAnimationFrame(() => {
      const i = Math.round(car.scrollLeft / Math.max(1, lams[0].offsetWidth + 8));
      puntos.querySelectorAll('i').forEach((p, k) => p.classList.toggle('on', k === Math.min(i, lams.length - 1)));
    }); }, { passive: true });
  });
}
const esResolutor = o => String(o.titulo || '').startsWith('Resolutor');   // 2.0.21: también la de procesos y la que ejecuta
// 2.0.15: negritas y listas simples en las respuestas (antes se veían los ** sin formato)
// 2.0.54 (Raúl, 11-dic: «todo corrido pegado»): párrafos, viñetas, títulos y negritas siempre, en cualquier burbuja.
function mdLigero(t) {
  return h(String(t || '').trim()).replace(/\*\*([^*\n]{1,200})\*\*/g, '<b>$1</b>').replace(/(^|\n)#{1,4} ([^\n]+)/g, '$1<b class="md-t">$2</b>')
    .replace(/(^|\n)\s*[-•*] /g, '$1• ').replace(/`([^`\n]{1,120})`/g, '<code>$1</code>')
    .replace(/(https:\/\/(?:drive|docs)\.google\.com\/[^\s<&]+)/g, '<a href="$1" target="_blank" rel="noopener" style="color:var(--acc)">Ver en Drive ↗</a>')
    .replace(/\n{2,}/g, '<span class="md-p"></span>').replace(/\n/g, '<br>');
}

// 2.1 (E3): la pantalla Crecimiento vive en crecimiento.js (la misma en la computadora, dentro de cge.html).
// 2.1 (E3): la barrita de gasto. Solo quien tiene el permiso «meta»; el dato real es la última semana leída de Meta
// (nunca un «$0 de hoy» inventado). Tocarla lleva a Crecimiento.
async function leerGasto() {
  if (S.yo.legado || !S.negocio || !puede('meta', S.negocio)) return null;
  const k = S.negocio, cache = (S.gastoCache = S.gastoCache || {})[k];
  if (cache && Date.now() - cache.t < 600000) return cache.d;
  const { data, error } = await sb.from('metricas_meta').select('datos,fecha').eq('negocio', k).order('fecha', { ascending: false }).limit(1);
  const d = !error && data && data[0] ? data[0].datos : null;
  S.gastoCache[k] = { t: Date.now(), d };
  return d;
}
function gastoHTML(d) {
  if (!d || d.gasto_usd == null) return '';
  const rango = d.desde && d.hasta ? `${fechaCrec(d.desde)}–${fechaCrec(d.hasta)}` : '';
  return `<span class="gasto-mini" data-ir='{"vista":"metricas"}' role="button" title="Lo invertido en anuncios de Meta en la última semana leída">📣 Anuncios US$${num(Math.round(d.gasto_usd))}${rango ? ' (' + h(rango) + ')' : ''}</span>`;
}

// ---------- Métricas ----------
async function vMetricas() {
  const m = $('#vista'); m.innerHTML = '<p class="vacio">Cargando métricas…</p>';
  if (S.negocio && !S.yo.legado) sb.rpc('pedir_metricas', { p_negocio: S.negocio }).then(() => {}, () => {});   // 2.0.15: datos frescos al abrir
  try { await vMetricasPintar(m); } catch (e) {
    m.innerHTML = `<p class="vacio">Una parte de Métricas no se pudo mostrar. Ya quedó anotado para el constructor; vuelve a intentarlo en un momento.</p>`;
    try { await sb.from('mejoras').insert({ texto: 'Métricas no se dibujó en el teléfono: ' + String(e.message || e).slice(0, 300), origen: 'telefono', tipo: 'error', estado: 'nueva', autor: S.usuario.id, negocio: S.negocio }); } catch (x) { }
  }
}
async function vMetricasPintar(m) {
  const verMeta = !S.yo.legado ? S.negocios.some(n => puede('meta', n.id)) : true;
  const [{ data }, mm] = await Promise.all([
    sb.from('metricas').select('*').order('fecha', { ascending: false }).limit(60),
    // 2.0.13: el gasto de Meta vive aparte y solo lo leen el administrador y quien tenga el permiso «meta»
    !S.yo.legado && verMeta ? sb.from('metricas_meta').select('*').order('fecha', { ascending: false }).limit(60) : Promise.resolve({ data: [] })]);
  const ult = {}; (data || []).forEach(r => { if (!ult[r.negocio]) ult[r.negocio] = r; });
  const metaDe = {}; ((mm && mm.data) || []).forEach(r => { if (!metaDe[r.negocio]) metaDe[r.negocio] = r.datos; });
  Object.values(ult).forEach(r => { if (!r.datos.meta && metaDe[r.negocio]) r.datos = { ...r.datos, meta: metaDe[r.negocio] }; if (!puede('meta', r.negocio)) r.datos = { ...r.datos, meta: null }; });
  const d = (ult[S.negocio] || {}).datos;
  const todos = Object.values(ult).map(r => r.datos);
  const suma = k => todos.reduce((a, x) => a + (Number(x[k]) || 0), 0);
  const gasto = todos.reduce((a, x) => a + ((x.meta || {}).gasto_usd || 0), 0), res = todos.reduce((a, x) => a + ((x.meta || {}).resultados || 0), 0);
  // 2.1 (E3): con «crecimiento» la pantalla es Crecimiento; lo de antes queda plegado debajo (reel con reel).
  const c = d && d.crecimiento;
  let html = c ? '' : `<h2>${h(nombreNegocio(S.negocio))}</h2>`, cvH = '', scH = '', aeH = '', viejo = '';
  { // 2.0.15 · Cómo vamos: lo primero y lo único que hace falta leer (el detalle queda plegado más abajo)
    const cv = d && d.como_vamos;
    if (cv) cvH = `<div class="card como-vamos ${h(cv.semaforo)}" id="m-como"><div class="cv-tit"><span class="semaforo"></span><b>Cómo vamos</b><small class="muted"> · actualizado ${hace((ult[S.negocio] || {}).actualizado)}</small></div>${cv.lineas.map(l => `<p>${h(l)}</p>`).join('')}</div>`;
  }
  { // 2.0.13: nunca un diagnóstico sin avisar que no se pudo verificar
    const sc = d && d.sin_conexion;
    if (sc) scH = `<div class="card sin-conexion"><b>⚠ ${h(sc.texto)}</b><div class="peq">Lo de abajo puede estar desactualizado: no se pudo comprobar hoy. ${h(sc.detalle || '')}</div></div>`;
  }
  { // 2.0.19 · Afuera → 2.1: «Ideas que tomamos de otros». La competencia nunca se compara con nosotros.
    const ae = d && d.analisis_externo;
    if (ae && !ae.base) aeH = `<div class="card sin-conexion" id="m-afuera"><b>💡 Ideas que tomamos de otros: falta el primer estudio</b><div class="peq">Primero se estudia la competencia, lo que buscan las personas, las tendencias y el lugar. Va primero en la cola${ae.encargado ? ' (ya está encargado en la laptop)' : ''}; mientras tanto el contenido sale igual, marcado con fiabilidad baja (−50 a −70 %).</div></div>`;
    else if (ae && ae.base) aeH = `<details class="card" id="m-afuera"><summary><b>💡 Ideas que tomamos de otros</b> <small class="muted">· ${ae.tipo === 'base' ? 'análisis base' : 'ronda'} ${hace(ae.ultimo)} · ${h(ae.dias || 'lunes y jueves')}</small> <span class="ag-ver">Ver ▾</span></summary><div class="peq" style="white-space:pre-wrap;margin-top:8px">${mdLigero(ae.texto || '')}</div></details>`;
  }
  if (!d) viejo += '<p class="vacio">Sin métricas todavía. La laptop las sube cuando lee GoHighLevel y Meta.</p>';
  else {
    const crec = d.crecimiento_pct != null ? `${d.crecimiento_pct > 0 ? '+' : ''}${d.crecimiento_pct}%` : `+${num(d.seguidores_nuevos)}`;
    viejo += `<div class="kpis">
      <div class="kpi"><span>Crecimiento</span><b>${crec}</b><span>${d.crecimiento_pct != null ? 'seguidores nuevos vs. semana anterior' : 'seguidores nuevos' + (d.periodo ? ' · ' + h(d.periodo) : '')}</span></div>
      <div class="kpi"><span>Alcance y vistas</span><b>${num(d.alcance)}</b><span>${h(d.periodo || '')}</span></div>
      <div class="kpi"><span>Comentarios</span><b>${num(d.comentarios)}</b><span>${num(d.me_gusta)} me gusta</span></div>
      <div class="kpi"><span>Conversaciones</span><b>${num(d.conversaciones_30d)}</b><span>${d.conversaciones_cambio_pct != null ? (d.conversaciones_cambio_pct > 0 ? '+' : '') + d.conversaciones_cambio_pct + '% vs. mes anterior' : 'últimos 30 días'}</span></div>
      ${puede('meta') ? `<div class="kpi"><span>Costo por resultado</span><b>${d.meta && d.meta.costo_por_resultado != null ? 'US$' + num(d.meta.costo_por_resultado) : '—'}</b><span>${d.meta ? h(d.meta.tipo_resultado || '') + ' · ' + num(d.meta.resultados) : 'sin campañas leídas'}</span></div>
      <div class="kpi"><span>Inversión Meta</span><b>${d.meta ? 'US$' + num(d.meta.gasto_usd) : '—'}</b><span>${d.meta && d.meta.desde ? h(fechaEs(d.meta.desde) + '–' + fechaEs(d.meta.hasta)) : ''}</span></div>` : ''}</div>`;
    if (d.empuje && (d.empuje.picos || []).length) viejo += `<div class="card peq">🚀 <b>El algoritmo empujó</b> el ${d.empuje.picos.map(p => `${h(p.dia)} (${num(p.impresiones)} vistas)`).join(', ')}: más del doble del promedio diario (${num(d.empuje.promedio_diario)}).</div>`;
    const redes = Object.entries(d.por_red || {}).filter(([, v]) => v.vistas);
    const max = Math.max(1, ...redes.map(([, v]) => v.vistas));
    if (redes.length) viejo += '<h2>Vistas por red</h2><div class="card">' + redes.map(([r, v]) => `<div class="barra"><span class="n">${h(nombreRed(r))}</span><span class="b" style="width:${Math.round(v.vistas * 60 / max)}%"></span><span>${num(v.vistas)}</span></div>`).join('') + '</div>';
    // 2.0.40 (sección 6, punto 3): seguidores nuevos por semana y por red, guardados en la nube (igual que la computadora)
    const hs = (d.historia_seguidores || []).slice(-8).reverse(), ss = d.seguidores_semana;
    if (hs.length) {
      const rs = [...new Set(hs.flatMap(s => Object.keys(s.por_red || {})))].sort();
      const nr = r => ({ tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn' })[r] || r;
      const dm = f => f ? new Date(f + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'short' }) : '';
      viejo += `<h2>Seguidores nuevos por semana</h2><div class="card" id="m-semanas"><table style="width:100%;border-collapse:collapse;font-size:14px"><tr><th style="text-align:left">Semana</th><th>Total</th>${rs.map(r => `<th>${h(nr(r))}</th>`).join('')}</tr>${hs.map(s => `<tr><td>del ${h(dm(s.lunes))}</td><td style="text-align:center"><b>${num(s.total)}</b></td>${rs.map(r => `<td style="text-align:center">${num((s.por_red || {})[r])}</td>`).join('')}</tr>`).join('')}</table><div class="muted peq">Cada semana guarda su última lectura de 7 días en la nube.${ss ? ` Frente a los 7 días anteriores: ${ss.cambio > 0 ? '+' : ''}${ss.cambio}.` : ' La diferencia aparece cuando haya una lectura de hace una semana.'}</div></div>`;
    }
    const mp = d.mejor_publicacion;
    const desglose = x => x.puntaje != null ? `💬 ${num(x.comentarios)} · ♥ ${num(x.me_gusta)} · ↗ ${num(x.compartidos)}` : `${num(x.interacciones)} interacciones`;
    if (mp && (mp.por_formato || []).length) viejo += `<h2>Lo mejor de cada formato · 30 días</h2><div class="card">${mp.por_formato.map(x => `<div class="ag-i"><b>Mejor ${h(String(x.formato || 'publicación').toLowerCase())}</b> · ${h(nombreRed(x.red))} · ${h(fechaEs(x.fecha))}<div class="peq">${h(x.texto.slice(0, 110))}</div><div class="muted peq">${desglose(x)} · entre ${num(x.comparadas)} de su tipo</div></div>`).join('')}
      <details class="peq" style="margin-top:8px"><summary class="muted">Cómo se elige · la mejor de cada red</summary><p class="muted" style="margin:6px 0">${h(mp.criterio)}</p>
        ${(mp.por_red || []).map(x => `<div class="ag-i"><b>${h(x.red)}</b>${x.formato ? ' · ' + h(x.formato) : ''} · ${desglose(x)}<div class="muted">${h(x.texto.slice(0, 90))}</div></div>`).join('')}
        ${(mp.sin_datos || []).length ? `<p class="muted" style="margin:6px 0 0">GoHighLevel no informa interacciones de ${h(mp.sin_datos.join(', '))}: sus comentarios no entran en la comparación.</p>` : ''}</details></div>`;
    else if (mp && mp.sin_detalle) viejo += `<h2>Lo mejor de cada formato · 30 días</h2><div class="card peq">${h(mp.texto)}</div>`;
    else if (mp) viejo += `<h2>Mejor publicación · 30 días</h2><div class="card"><div class="peq">${h(mp.texto)}</div><div class="muted peq">${h(mp.red)} · ${h(mp.fecha)} · ${desglose(mp)}</div></div>`;
    if (d.medicion) { try { viejo += `<details class="card detalle-med" id="m-detalle"><summary><b>Detalle del crecimiento</b> <span class="muted peq">· embudo, escalera de niveles, barra y criterios (lo analiza Alción)</span></summary>${pintarMedicion(d.medicion)}</details>`; } catch (e) { viejo += `<p class="muted peq">El detalle no se pudo mostrar.</p>`; } }
    if ((d.sugerencias || []).length) viejo += `<h2>Optimizaciones sugeridas</h2><div class="card">${d.sugerencias.map(s => `<div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)"><span style="font-size:20px">${{ conectar: '🔗', publicar: '📅', repartir: '⚖️', probar: '🌱', medir: '📊' }[s.tipo] || '💡'}</span><span>${h(s.texto)}</span></div>`).join('')}
      <div class="fila" style="margin-top:10px"><button class="ghost" id="m-sug">Que Alción me ayude con esto</button></div></div>`;
    if (d.vistas_por_publicacion && !d.vistas_por_publicacion.disponible) viejo += `<details class="peq card"><summary class="muted">¿Y las vistas de cada publicación?</summary><p class="muted" style="margin:6px 0">${h(d.vistas_por_publicacion.por_que)}</p><p class="muted" style="margin:0">${h(d.vistas_por_publicacion.senal)}</p></details>`;
    viejo += `<p class="muted peq">${(d.fuentes || []).length ? 'Fuentes: ' + h(d.fuentes.join(' · ')) + '. ' : ''}Actualizado ${hace(ult[S.negocio].actualizado)}.</p>`;
  }
  const agencia = `<h2>Toda la agencia</h2><div class="kpis">
    <div class="kpi"><span>Seguidores nuevos</span><b>${num(suma('seguidores_nuevos'))}</b><span>${todos.length} negocios</span></div>
    <div class="kpi"><span>Alcance y vistas</span><b>${num(suma('alcance'))}</b><span>últimos 7 días</span></div>
    <div class="kpi"><span>Conversaciones</span><b>${num(suma('conversaciones_30d'))}</b><span>30 días</span></div>
    ${verMeta ? `<div class="kpi"><span>Costo por resultado</span><b>${res ? 'US$' + (gasto / res).toFixed(2) : '—'}</b><span>US$${num(Math.round(gasto))} invertidos</span></div>` : ''}</div>`;
  if (c) html += scH + pintarCrecimiento(c) + aeH
    + `<details class="card plegado" id="m-mas"><summary><b>Vistas, seguidores y lo mejor de cada formato</b> <span class="ag-ver">Ver ▾</span></summary>${cvH}${viejo}</details>`
    + `<details class="card plegado" id="m-agencia"><summary><b>Toda la agencia</b> <span class="ag-ver">Ver ▾</span></summary>${agencia}</details>`;
  else html += cvH + scH + aeH + viejo + agencia;
  m.innerHTML = html;
  if (c) { animarCrecimiento(m); Guia.crecimientoActualizado(huellaCrecimiento(c), S.negocio); }   // 2.1 (E4): la voz, solo el día que llega una semana nueva
  const bs = $('#m-sug');
  if (bs) bs.onclick = async () => {
    const lista = (d.sugerencias || []).map(s => '- ' + s.texto).join('\n');
    const { error } = await sb.from('ordenes').insert({ negocio: S.negocio, origen: 'texto', creado_por: S.usuario.id,
      texto: `Revisa estas optimizaciones sugeridas para mejores resultados y dime en pocas líneas cuál conviene primero, qué haces tú y qué tengo que hacer yo (por ejemplo, conectar o iniciar sesión en alguna red). No publiques ni conectes nada sin mi sí.\n${lista}` });
    toast(error ? errorNube(error) : 'Enviado a Alción: te responde en Órdenes.');
  };
}

// ---------- 2.0.40 (5.3): Calendario, con el mismo nombre y lo mismo que en la computadora ----------
// Reúne lo que antes estaba dentro de Métricas: en producción, lo aprobado por programar, lo programado y lo publicado.
// Lo aprobado que falta programar = temas cuya etapa máxima es ✦✦ (aprobado) en este negocio (2.0.11).
function porProgramarDe(aprob, neg) {
  const g = new Map();
  (aprob || []).filter(o => o.negocio === neg).forEach(o => { const k = o.hilo || o.id; const x = g.get(k); if (!x || (o.etapa || 0) > x.etapa) g.set(k, { tema: k, etapa: o.etapa || 0, titulo: o.titulo || (x && x.titulo) || tituloCorto(o.texto) }); else if (!x.titulo && o.titulo) x.titulo = o.titulo; });
  return [...g.values()].filter(x => x.etapa === 2);
}
async function vCalendario() {
  const m = $('#vista'); if (!$('#cal')) m.innerHTML = '<div id="cal"><p class="vacio">Cargando calendario…</p></div>';
  const neg = S.negocio;
  const [met, ap, pr] = await Promise.all([
    sb.from('metricas').select('negocio,datos,actualizado').eq('negocio', neg).order('fecha', { ascending: false }).limit(1),
    sb.from('ordenes').select('id,hilo,titulo,texto,etapa,negocio,creada').eq('negocio', neg).gte('etapa', 2).order('creada', { ascending: false }).limit(200),
    sb.from('ordenes').select('*').eq('negocio', neg).in('estado', ['nueva', 'en_cola', 'en_curso']).order('creada', { ascending: false }).limit(20)]);
  const caja = $('#cal'); if (!caja || S.vista !== 'calendario' || S.negocio !== neg) return;
  const error = met.error || ap.error || pr.error;
  if (error) { caja.innerHTML = `<p class="vacio">${h(errorNube(error))}</p>`; return; }
  const fila = (met.data || [])[0], d = (fila && fila.datos) || {}, ag = d.agenda || {}, pp = porProgramarDe(ap.data, neg);
  // 2.1 (E4): la semana deslizable con cada publicación (calendario.js, la misma pantalla de la computadora). Hasta que
  // la computadora lea GoHighLevel con la 2.1, las piezas salen de las próximas (sin archivos).
  const piezas = ag.piezas || (ag.proximas || []).map(p => ({ fecha: p.fecha, estado: 'programada', redes: p.redes, formato: p.tipo === 'story' ? 'historia' : null, texto: p.texto }));
  let html = fila ? `<div class="card cal-card">${pintarCalendario(piezas)}</div>` : '<p class="vacio">Lo programado y lo publicado llegan cuando la computadora lee GoHighLevel.</p>';
  if (pp.length) html += `<h2>Por programar</h2><div class="card">${pp.map(x => `<div class="ag-i">✦ ${h(x.titulo)}${puede('programar') || puede('ordenar') ? ` <button class="ghost peq" data-programar="${h(x.tema)}">Programar</button>` : ''}</div>`).join('')}</div>`;
  if (ag.falta) html += `<p class="peq warn" style="margin:8px 4px">${h(ag.falta)}</p>`;
  html += `<details class="card plegado"><summary><b>En producción</b> <span class="muted peq">· ${(pr.data || []).length}</span></summary>${(pr.data || []).map(o => `<div class="ag-i"><b>${h(o.titulo || tituloCorto(o.texto))}</b><div class="muted peq">${h(estadoOrden(o))}</div></div>`).join('') || '<div class="muted peq">Nada en producción.</div>'}</details>`;
  const resumen = [ag.programadas_7d != null ? `${ag.programadas_7d} programadas en 7 días` : '',
    ag.publicadas_7d ? 'publicado en 7 días: ' + Object.entries(ag.publicadas_7d).map(([r, n]) => `${r} ${n}`).join(' · ') : '',
    d.nativas ? `${d.nativas.total} hechas directo en la red` : ''].filter(Boolean).join(' · ');
  if (fila) html += `<p class="muted peq" style="margin:8px 4px">${h(resumen)}${resumen ? ' · ' : ''}actualizado ${hace(fila.actualizado)}.</p>`;
  pintarSin(caja, html);
  activarCalendario(caja, piezas);
  // 2.0.40 (arreglo 4): el pedido nace en la nube (programar_pieza), que revisa el permiso, que la pieza esté aprobada
  // y que no haya otro pedido abierto en ese tema. Sirve con «Programar lo aprobado» o con «Pedir cosas a Alción».
  document.querySelectorAll('[data-programar]').forEach(b => b.onclick = async e => {
    e.preventDefault(); if (b.disabled) return; b.disabled = true;
    const { error } = await sb.rpc('programar_pieza', { p_tema: b.dataset.programar });
    if (error) { b.disabled = false; return toast(errorNube(error)); }
    b.textContent = 'Pedido ✓';
    toast('Enviado: Alción la programa en su fecha. Solo lo aprobado.');
  });
}

// ---------- Bandeja de comentarios y mensajes ----------
// 2.0.21: una línea de la Bandeja que pide algo de Raúl lleva al lugar exacto donde se arregla ([destino:{…}]).
function destinoEn(t) { const m = String(t || '').match(/\[destino:(\{.*?\})\]/); if (!m) return null; try { return JSON.parse(m[1]); } catch (e) { return null; } }
function sinDestino(t) { return String(t || '').replace(/\s*\[destino:\{.*?\}\]/, ''); }
async function vBandeja() {
  const m = $('#vista'); if (!$('#b-lista')) m.innerHTML = '<div id="b-lista"><p class="vacio">Cargando…</p></div>';
  const [com, ap, hr, hs, ho] = await Promise.all([
    // 2.0.40 (arreglo 7): también las enviadas de los últimos 3 días, para ver que salieron y a qué hora
    sb.from('comentarios').select('*').eq('negocio', S.negocio).or(`estado.in.(nuevo,aprobada,error),and(estado.eq.enviada,decidido.gte.${new Date(Date.now() - 3 * 864e5).toISOString()})`).order('publicado', { ascending: false }).limit(40),
    sb.from('aprobaciones').select('*').eq('estado', 'esperando').order('creada', { ascending: false }),
    sb.from('aprobaciones').select('*').neq('estado', 'esperando').order('respondida', { ascending: false }).limit(15),
    sb.from('resultados').select('id,negocio,titulo,estado,decidido,creado').order('creado', { ascending: false }).limit(15),
    sb.from('ordenes').select('id,negocio,hilo,texto,titulo,respuesta,estado,terminada,creada,origen').order('creada', { ascending: false }).limit(60)]);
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
      dest: o.origen === 'revisor' ? destinoEn(o.respuesta) : {vista:'ordenes',negocio:o.negocio,id:'o'+(o.hilo||o.id),turno:o.id},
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
  pintarSin(caja, `<h2>Alción te pide en ${h(nombreNegocio(S.negocio))} (${mias.length})</h2>` + avisoFuera + (mias.map(tarjetaPermiso).join('') || '<p class="vacio">Nada esperando tu sí en este cliente.</p>') + [...permisosRecientes.values()].filter(a => a.negocio === S.negocio && a.hasta >= Date.now()).map(tarjetaPermiso).join('') + corrPlegadas
    + (() => {   // 2.0.8: solo los 3 últimos a la vista; el resto, plegado (pedido de Raúl)
      hist.splice(0, hist.length, ...hist.filter(x => !x.n || x.n === S.negocio));   // 2.0.34: historial del cliente elegido
      const fila = x => `<div class="peq" style="padding:6px 0;border-bottom:1px solid var(--line)">${h(x.t)}${x.dest ? ` <button class="ghost chico" data-ir='${h(JSON.stringify(x.dest))}'>${x.dest.vista==='ordenes'?'Abrir tema':'Arreglarlo'} ›</button>` : ''}${x.fin ? `<div class="${x.fin.startsWith('⚠') ? 'warn' : x.fin.startsWith('✔') ? 'ok' : 'muted'}">${h(x.fin)}</div>` : ''}<div class="muted">${h(nombreNegocio(x.n))} · ${hace(x.f)}</div></div>`;
      if (!hist.length) return `<h2>Historial</h2><div class="card"><span class="muted">Sin movimientos todavía.</span></div>`;
      return `<h2>Historial</h2><div class="card">${hist.slice(0, 3).map(fila).join('')}${hist.length > 3
        ? `<details class="plegado"><summary>Ver todo el historial (${hist.length - 3} más)</summary>${hist.slice(3).map(fila).join('')}</details>` : ''}</div>`;
    })()
    + `<h2>Comentarios y mensajes de ${h(nombreNegocio(S.negocio))}</h2>` + ((data || []).map(c => `<div class="card"><div class="tit">${h(c.autor || 'Alguien')} <span class="muted peq">· ${h(c.red || '')} · ${hace(c.publicado)}</span></div>
    <div>${h(c.texto)}</div>${c.enlace ? `<div class="peq"><a href="${h(c.enlace)}" target="_blank" style="color:var(--acc)">Ver publicación</a></div>` : ''}
    ${c.estado === 'aprobada' ? `<div class="muted peq" style="margin-top:6px">Respuesta aprobada: «${h(c.respuesta)}». La laptop la envía en unos minutos y te avisa.</div>` :
      c.estado === 'enviada' ? `<div class="peq ok" style="margin-top:6px">✓ ${c.respuesta ? `Respuesta enviada: «${h(c.respuesta)}». ` : ''}${h(c.detalle_envio || '')}</div>` :
      (c.estado === 'error' ? `<div class="peq warn" style="margin-top:6px">⚠ No se envió: ${h(c.detalle_envio || 'sin detalle')}</div>` : '') +
      (!puede('aprobar', c.negocio) ? `<div class="muted peq" style="margin-top:6px">Responder es enviar: lo aprueba el administrador.</div>` : `<textarea rows="2" maxlength="2000" id="r-${h(c.id)}" style="margin-top:8px">${h(c.respuesta || c.respuesta_sugerida || '')}</textarea>
      <div class="fila" style="margin-top:6px"><button class="ghost" data-ign="${h(c.id)}">Ignorar</button><button class="btn" data-resp="${h(c.id)}">${c.estado === 'error' ? 'Aprobar de nuevo' : 'Aprobar respuesta'}</button></div>`)}</div>`).join('')
    || '<p class="vacio">No hay comentarios nuevos. Llegan solos del Instagram de cada negocio que tiene su app de Meta conectada; responder siempre pide tu aprobación.</p>'));
  activarResolver(vBandeja);
  activarDecisiones();
  // 2.0.40 (arreglo 7): aprobar es el sí para ENVIAR esa respuesta (no se pide otra vez). Se comprueba que quedó.
  document.querySelectorAll('[data-resp]').forEach(b => b.onclick = async () => {
     const campo = document.getElementById('r-' + b.dataset.resp), t = campo.value.trim(), limpiar = alEnviarCampos(campo);
     if (!t) return toast('Escribe la respuesta.');
    if (t.length > 2000) return toast('La respuesta es muy larga: máximo 2.000 caracteres.');
    if (!confirm('¿Apruebas enviar esta respuesta?')) return;
    if (b.disabled) return; b.disabled = true;
    const { data, error } = await sb.from('comentarios').update({ respuesta: t, estado: 'aprobada', decidido: new Date().toISOString(), decidido_por: S.usuario.id })
      .eq('id', b.dataset.resp).in('estado', ['nuevo', 'error']).select('id');
    if (error) { b.disabled = false; return toast(errorNube(error)); }
     limpiar(); toast(data && data.length ? 'Aprobada: la laptop la envía en unos minutos y te avisa.' : 'Ese comentario ya tenía una decisión.'); vBandeja();
  });
  document.querySelectorAll('[data-ign]').forEach(b => b.onclick = async () => {
    if (b.disabled) return; b.disabled = true;
    const { data, error } = await sb.from('comentarios').update({ estado: 'ignorada', decidido: new Date().toISOString(), decidido_por: S.usuario.id })
      .eq('id', b.dataset.ign).in('estado', ['nuevo', 'error']).select('id');
    if (error) { b.disabled = false; return toast(errorNube(error)); }
    toast(data && data.length ? 'Ignorado: no se responde.' : 'Ese comentario ya tenía una decisión.'); vBandeja();
  });
}

// ---------- Agregar (2.0.46): material, libros y competidores en un solo lugar ----------
// Raúl (10-dic): «agregué el libro Yo Soy Tu Ser y no sé dónde decirle»; «no sé dónde agregar las competencias, no sé
// dónde se ven las que están»; «si quiero quitar un competidor que no me guste, tampoco puedo». Antes esta pestaña solo
// subía material para piezas y la única forma de marcar un competidor era escribir «[COMPETIDOR]» en la nota.
const MARCA_REF = '[REFERENCIA]', MARCA_COMP = '[COMPETIDOR]', MARCA_QUITAR = '[QUITAR COMPETIDOR]';
const marcaDe = n => { const t = String(n || '').trimStart().toUpperCase(); return [MARCA_QUITAR, MARCA_REF, MARCA_COMP].find(m => t.startsWith(m)) || null; };
async function vCapturar() {
  const m = $('#vista');
  if (!puede('subir')) { m.innerHTML = `<h2>Agregar a ${h(nombreNegocio(S.negocio))}</h2><div class="card peq muted">Para agregar material, libros o competidores a este negocio, el administrador debe darte el permiso «Subir material».</div>`; return; }
  const que = S.agregarQue || 'material';
  // 2.1 (E4): el cliente se elige ahí mismo («Para»), con su color; tocar otro cambia el cliente de toda la app.
  m.innerHTML = `<h2>Agregar a ${h(nombreNegocio(S.negocio))}</h2>
    <div class="card">${agPara(S.negocios.map(n => ({ id: n.id, nombre: n.nombre, color: colorNeg(n.id) })), S.negocio)}<p class="peq muted" style="margin-top:0">¿Qué quieres agregar?</p>
    <div class="ag-tabs" role="tablist">${[['material', 'Material'], ['libro', 'Libro'], ['competidor', 'Competidor'], ['enlace', 'Enlace'], ['plantillas', 'Estilos']].map(([k, t]) =>
      `<button type="button" role="tab" aria-selected="${k === que}" class="ag-tab" data-ag="${k}">${t}</button>`).join('')}</div>
    <div id="ag-cuerpo" style="margin-top:10px"></div></div>
    <h2>Competidores</h2><div id="ag-comp"><p class="vacio">Cargando…</p></div>
    <h2>Libros y documentos</h2><div id="ag-libros"><p class="vacio">Cargando…</p></div>
    <h2>Enviado</h2><div id="m-lista"></div>`;
  m.querySelectorAll('[data-ag]').forEach(b => b.onclick = () => { S.agregarQue = b.dataset.ag; vCapturar(); });
  m.querySelectorAll('[data-para]').forEach(b => b.onclick = () => { if (b.dataset.para !== S.negocio) cambiarNegocio(b.dataset.para); });
  const c = $('#ag-cuerpo');
  if (que === 'enlace') {
    c.innerHTML = `<p class="peq" style="margin-top:0">Un video, una página o algo que viste y quieres que Alción conozca para este cliente.</p>
      <input id="ag-url" placeholder="https://…" style="width:100%" inputmode="url" autocapitalize="off">
      <textarea id="ag-url-nota" rows="2" style="margin-top:8px" placeholder="¿Qué quieres que haga con él? (opcional)"></textarea>
      <div class="fila" style="margin-top:8px"><button class="btn" id="ag-url-btn">🔗 Enviar el enlace</button></div>`;
    $('#ag-url-btn').onclick = async () => {
      const url = $('#ag-url').value.trim(), nota = $('#ag-url-nota').value.trim();
      if (!/^https?:\/\/\S+\.\S+/.test(url)) return toast('Pega el enlace completo (empieza con https://).');
      const { error } = await sb.from('capturas').insert({ negocio: S.negocio, ruta: `${S.negocio}/pedido/${crypto.randomUUID()}`, nombre: 'Enlace: ' + url.slice(0, 80), tipo: null, nota: ('Enlace para analizar: ' + url + (nota ? ' · ' + nota : '')).slice(0, 2000), creado_por: S.usuario.id });
      if (error) return toast('No se pudo enviar: ' + errorNube(error));
      toast('Enlace enviado a Alción.'); $('#ag-url').value = ''; $('#ag-url-nota').value = ''; listaCapturas();
    };
    listasAgregar(); listaCapturas(); return;
  }
  if (que === 'plantillas') { plantillasTel(c); listasAgregar(); listaCapturas(); return; }
  if (que === 'material') {
    c.innerHTML = `<p class="peq" style="margin-top:0">Fotos, videos o audios para las piezas de este cliente.</p>
      <div class="fila"><button class="btn" id="m-foto">📷 Foto o video</button><button class="ghost" id="m-archivo">Elegir archivo</button></div>
      <div class="fila" style="margin-top:8px"><button class="ghost" id="m-voz">🎙 Nota de voz</button></div>
      <textarea id="m-nota" rows="2" style="margin-top:8px" placeholder="Nota para Alción (opcional)"></textarea>
      <input type="file" id="m-in-cam" accept="image/*,video/*" capture="environment" hidden>
      <input type="file" id="m-in" accept="image/*,video/*,audio/*,application/pdf" multiple hidden>
      <div id="m-subidas" class="sube-lista" aria-live="polite"></div>
      <button class="btn" id="m-enviar" style="margin-top:8px;width:100%" hidden>Enviar</button>
      <p class="muted peq">Llega a la carpeta del cliente en la computadora (MATERIAL-DESDE-TELEFONO) y entra al plan. Hasta 48 MB por archivo.</p>`;
    $('#m-foto').onclick = () => $('#m-in-cam').click();
    $('#m-archivo').onclick = () => $('#m-in').click();
    // 2.1 (E4): cada archivo con su miniatura y su barra de avance; van uno detrás de otro al cliente elegido al tocar.
    // 2.1.11 (Raúl y Roxana, 23-dic: «la imagen se carga, pero el texto nunca sale como enviado»): la foto se subía apenas
    // se elegía, con la nota vacía; lo que se escribía después no se mandaba nunca. Ahora la foto queda lista, se escribe
    // la nota (antes o después) y todo sale junto con «Enviar».
    let pendientes = [];
    const subirTodos = async () => {
      const campo = $('#m-nota'), nota = campo.value, limpiar = alEnviarCampos(campo), neg = S.negocio;
      const lista = pendientes; pendientes = []; $('#m-enviar').hidden = true;
      let total = 0;
      for (const [f, fila] of lista) if (await subirMaterial(f, f.name, nota, neg, fila)) total++;
      if (total && total === lista.length) limpiar();
      if (total) toast(total === 1 ? `Listo: entra al plan de ${nombreNegocio(neg)}.` : `Listo: ${total} archivos entran al plan de ${nombreNegocio(neg)}.`);
      listaCapturas();
    };
    const tomar = e => {
      const fs = [...(e.target.files || [])]; e.target.value = '';
      if (!fs.length) return;
      fs.forEach(f => { const fila = agFila(f, f.name); fila.el.querySelector('.sube-est').textContent = 'Lista: escribe la nota y toca Enviar'; $('#m-subidas').append(fila.el); pendientes.push([f, fila]); });
      $('#m-enviar').hidden = false; $('#m-enviar').textContent = pendientes.length > 1 ? `Enviar ${pendientes.length} archivos` : 'Enviar';
      $('#m-nota').focus();
    };
    $('#m-enviar').onclick = () => { if (pendientes.length) subirTodos(); };
    $('#m-in-cam').onchange = tomar;
    $('#m-in').onchange = tomar;
    $('#m-voz').onclick = () => notaDeVoz($('#m-voz'), async blob => {
      const campo = c.querySelector('#m-nota'), limpiar = alEnviarCampos(campo), nombre = `nota-de-voz-${Date.now()}.webm`, fila = agFila(blob, 'Nota de voz');
      c.querySelector('#m-subidas').append(fila.el);
      if (await subirMaterial(blob, nombre, campo.value, S.negocio, fila)) limpiar();
      listaCapturas();
    });
  } else if (que === 'libro') {
    c.innerHTML = `<p class="peq" style="margin-top:0">Un libro o documento de consulta. Alción lo usa <b>solo para lo que escribas aquí</b> y solo cuando tú se lo pidas: no cambia las fuentes ni las reglas de siempre del cliente.</p>
      <label for="ag-uso">¿Para qué se usa? (obligatorio)</label>
      <textarea id="ag-uso" rows="2" maxlength="400" placeholder="Ej.: Solo para explicar la paz."></textarea>
      <div class="fila" style="margin-top:8px"><button class="btn" id="ag-libro">📚 Elegir el archivo y enviar</button></div>
      <input type="file" id="ag-in-libro" accept=".pdf,.doc,.docx,.epub,.txt,.md,.rtf,application/pdf" hidden>
      <div id="m-subidas" class="sube-lista" aria-live="polite"></div>
      <p class="muted peq">Queda en la carpeta del cliente, en «Referencias de consulta», con su uso anotado. Hasta 48 MB.</p>`;
    $('#ag-libro').onclick = () => { if (!$('#ag-uso').value.trim()) { toast('Primero escribe para qué se usa.'); $('#ag-uso').focus(); return; } $('#ag-in-libro').click(); };
    $('#ag-in-libro').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      const campo = $('#ag-uso'), limpiar = alEnviarCampos(campo), fila = agFila(f, f.name);
      $('#m-subidas').append(fila.el);
      if (await subirMaterial(f, f.name, `${MARCA_REF} uso: ${campo.value.trim()}`, S.negocio, fila)) { limpiar(); toast(`Listo: «${f.name}» queda como libro de consulta de ${nombreNegocio(S.negocio)}, con su uso.`); listasAgregar(); listaCapturas(); }
    };
  } else {
    c.innerHTML = `<p class="peq" style="margin-top:0">Una cuenta que hace lo mismo que este cliente. Entra a la lista de abajo y a los análisis de los lunes y jueves.</p>
      <label for="ag-enlace">Enlace del perfil</label>
      <input id="ag-enlace" type="url" inputmode="url" autocomplete="off" placeholder="https://www.tiktok.com/@cuenta">
      <label for="ag-nombre">Nombre (opcional)</label>
      <input id="ag-nombre" maxlength="100" placeholder="Ej.: Cambio evolutivo">
      <label for="ag-porque">¿Por qué? (opcional)</label>
      <input id="ag-porque" maxlength="200" placeholder="Ej.: hace lo mismo en videos cortos">
      <div class="fila" style="margin-top:8px"><button class="btn" id="ag-comp-btn">🎯 Agregar competidor</button></div>
      <p class="muted peq">Sirve el enlace del perfil de TikTok, Instagram, YouTube o Facebook, o su página web. El enlace de un video solo sirve si escribes también el nombre.</p>`;
    $('#ag-comp-btn').onclick = async () => {
      const enlace = $('#ag-enlace').value.trim(), nombre = $('#ag-nombre').value.trim(), porque = $('#ag-porque').value.trim();
      if (!/^https:\/\/\S+\.\S+/.test(enlace)) { toast(enlace.startsWith('@') ? 'Pega el enlace completo del perfil (https://…).' : 'Pega el enlace del perfil (empieza con https://).'); $('#ag-enlace').focus(); return; }
      const limpiar = alEnviarCampos($('#ag-enlace'), $('#ag-nombre'), $('#ag-porque'));
      if (await pedidoCompetidor(`${MARCA_COMP} ${enlace}${nombre || porque ? ' · ' + nombre : ''}${porque ? ' · ' + porque : ''}`, nombre || enlace)) {
        limpiar(); toast('Listo: se suma a la lista en cuanto la computadora lo lea.'); listasAgregar(); listaCapturas();
      }
    };
  }
  listasAgregar(); listaCapturas();
}
// 2.0.51 (Raúl, 10-dic): galería de plantillas de video. Agregar un estilo suma una OPCIÓN adicional de diseño al
// cliente: no cambia su identidad, sus reglas ni su manual. La lista llega con la lectura de la computadora; agregar o
// quitar viaja como un pedido (igual que los competidores). Las muestras en video se ven en la computadora.
const PL_EMB = { atraer: 'Reel · atraer', mantener: 'Carrusel · mantener', convertir: 'Historia · convertir' };
async function plantillasTel(c) {
  const neg = S.negocio;
  c.innerHTML = '<p class="vacio">Cargando la galería…</p>';
  const met = await sb.from('metricas').select('datos').eq('negocio', neg).order('fecha', { ascending: false }).limit(1);
  if (!c.isConnected || S.negocio !== neg || S.agregarQue !== 'plantillas') return;
  const datos = (((met.data || [])[0] || {}).datos || {}).plantillas;
  if (!Array.isArray(datos)) { c.innerHTML = '<p class="vacio">La galería llega con la próxima lectura de la computadora.</p>'; return; }
  const L = datos.filter(p => p.id !== 'cierre-pasito-a-pasito');
  const mias = L.filter(p => p.en_cliente);
  // 2.0.51 (Raúl, 10-dic): el video se ve abierto; viene de la nube en versión liviana y solo se baja al reproducirlo.
  const urls = {};
  try {
    const rutas = L.map(p => p.video).filter(Boolean);
    if (rutas.length && !Consumo.frenado()) Object.assign(urls, await Consumo.enlaces(sb, rutas));
  } catch (e) { }
  if (!c.isConnected || S.negocio !== neg || S.agregarQue !== 'plantillas') return;
  c.innerHTML = `<p class="peq" style="margin-top:0">Estilos de video para proponer. Mira el video y elige por estilo. Agregar uno suma una <b>opción adicional</b> de diseño: no cambia la identidad, las reglas ni el manual del cliente. «Qué va a copiar Alción» trae el detalle.</p>
    <p class="peq"><b>Estilos de este cliente (${mias.length}):</b> ${mias.map(p => h(p.nombre)).join(' · ') || 'ninguno todavía'}</p>
    <div class="galeria-plantillas">${L.map(p => agMiniEstilo(p, urls[p.video])).join('')}</div>`;
  // 2.1 (E4): la ficha se abre grande desde la miniatura tocada (agAgrandar), con el video arriba.
  const ficha = p => `${urls[p.video] ? `<video src="${h(urls[p.video])}" controls playsinline preload="metadata"></video>` : '<p class="muted">El video llega en la próxima lectura de la computadora.</p>'}
      <h3>${h(p.nombre)}</h3><p class="pl-meta">${p.nueva ? 'Nuevo · ' : ''}${p.en_cliente ? 'Ya es de este cliente · ' : ''}${p.formato === 'vertical' ? '📱 ' : ''}${h(p.categoria || '')}${(p.embudo || []).map(e => ' · ' + h(PL_EMB[e] || e)).join('')} · ${h(p.fiabilidad || '')}${p.material ? ' · ' + h({ 'sin-grabar': 'no grabas nada', 'algo-grabado': 'algo grabado tuyo', 'grabado-cliente': 'se graba contigo' }[p.material] || '') : ''}</p>
      <div class="pl-acciones">${p.en_cliente ? `<button class="ghost" data-pl-q="${h(p.id)}">Quitar de este cliente</button>` : `<button class="btn" data-pl-a="${h(p.id)}">Agregar a este cliente</button>`}</div>
       <details style="margin-top:6px"><summary>Qué va a copiar Alción</summary>${[['Lo que se ve', p.que_veo], ['Para qué sirve', p.objetivo], ['Qué necesito de ti', p.necesita], ['Estructura', p.estructura], ['Sonido', p.sonido], ['Para qué negocios', p.negocios], ['Receta', p.receta]].filter(x => x[1]).map(([k, v]) => `<p style="margin:6px 0"><b>${k}:</b> ${h(v)}</p>`).join('')}${p.fuente ? `<p style="margin:6px 0"><b>Referencia:</b> <a href="${h(p.fuente)}" target="_blank" rel="noopener">${h(p.fuente_nombre || 'ver el original')}</a></p>` : ''}</details>`;
  const pedir = async (b, quitar) => {
    const id = quitar ? b.dataset.plQ : b.dataset.plA, p = L.find(x => x.id === id) || {};
    if (quitar && !confirm(`¿Quitar «${p.nombre || id}» de las opciones de diseño de este cliente? Su estilo propio no cambia.`)) return;
    b.disabled = true;
    const { error } = await sb.from('capturas').insert({ negocio: neg, ruta: `${neg}/pedido/${crypto.randomUUID()}`, nombre: (quitar ? 'Quitar estilo: ' : 'Estilo: ') + String(p.nombre || id).slice(0, 90), tipo: null, nota: `${quitar ? '[QUITAR PLANTILLA]' : '[PLANTILLA]'} ${id}`, creado_por: S.usuario.id });
    if (error) { toast('No se pudo enviar: ' + errorNube(error)); b.disabled = false; return; }
    toast(quitar ? 'Listo: sale de este cliente en cuanto la computadora lo lea.' : 'Listo: queda como estilo adicional en cuanto la computadora lo lea.'); b.textContent = 'Enviado'; listaCapturas();
  };
  c.querySelectorAll('.galeria-plantillas [data-plantilla]').forEach(b => b.onclick = () => {
    const d = agAgrandar(b, ficha(L.find(p => p.id === b.dataset.plantilla)));
    d.querySelectorAll('[data-pl-a],[data-pl-q]').forEach(x => x.onclick = () => pedir(x, x.hasAttribute('data-pl-q')));
    d.querySelector('video')?.play().catch(() => {});
  });
}
async function pedidoCompetidor(nota, nombre, negocio) {
  negocio = negocio || S.negocio;
  const { error } = await sb.from('capturas').insert({ negocio, ruta: `${negocio}/pedido/${crypto.randomUUID()}`, nombre: (marcaDe(nota) === MARCA_QUITAR ? 'Quitar competidor: ' : 'Competidor: ') + String(nombre || '').slice(0, 90), tipo: null, nota: nota.slice(0, 2000), creado_por: S.usuario.id });
  if (error) { toast('No se pudo enviar: ' + errorNube(error)); return false; }
  return true;
}
async function listasAgregar() {
  const neg = S.negocio;
  const [met, caps] = await Promise.all([
    sb.from('metricas').select('datos,actualizado').eq('negocio', neg).order('fecha', { ascending: false }).limit(1),
    sb.from('capturas').select('nombre,nota,estado,ruta_local,creado').eq('negocio', neg).eq('estado', 'subida').order('creado', { ascending: false }).limit(30)]);
  if (S.negocio !== neg) return;
  const d = ((met.data || [])[0] || {}).datos || {};
  const enCamino = (caps.data || []).filter(x => marcaDe(x.nota));
  const comp = Array.isArray(d.competidores) ? d.competidores : null, libros = Array.isArray(d.referencias) ? d.referencias : null;
  const ec = $('#ag-comp');
  if (ec) {
    const quitando = new Set(enCamino.filter(x => marcaDe(x.nota) === MARCA_QUITAR).map(x => x.nota.slice(MARCA_QUITAR.length).trim().split(' · ')[0]));
    const pend = enCamino.filter(x => marcaDe(x.nota) === MARCA_COMP).map(x => `<div class="card peq muted">⏳ ${h(x.nombre)} · se suma en cuanto la computadora lo lea</div>`).join('');
    const rol = c => c.tipo === 'directo' ? 'Directo' : `Secundario${c.rol ? ' · ' + ({ regional: 'regional', referente: 'referente', otro_idioma: 'otro idioma' }[c.rol] || c.rol) : ''}`;
    ec.innerHTML = pend + (comp === null ? '<p class="vacio">La lista llega con la próxima lectura de la computadora.</p>' : comp.length ? comp.map(c => {
      const clave = c.enlace || c.nombre, yendo = quitando.has(clave);
      return `<div class="card peq fila" style="justify-content:space-between;align-items:center"><div><b>${h(c.nombre || c.enlace)}</b> <span class="muted">· ${h(rol(c))}</span>${c.enlace ? `<br><a href="${h(c.enlace)}" target="_blank" rel="noopener">${h(c.enlace.replace(/^https:\/\/(www\.)?/, '').slice(0, 48))}</a>` : ''}</div>
        ${yendo ? '<span class="muted">Quitando…</span>' : `<button class="ghost" data-quitar="${h(clave)}" data-nombre="${h(c.nombre || '')}">Quitar</button>`}</div>`;
    }).join('') : '<p class="vacio">Todavía no hay competidores. Agrégalos arriba.</p>');
    ec.querySelectorAll('[data-quitar]').forEach(b => b.onclick = async () => {
      if (!confirm(`¿Quitar «${b.dataset.nombre || b.dataset.quitar}» de los competidores? No vuelve a entrar en los análisis.`)) return;
      b.disabled = true;
      if (await pedidoCompetidor(`${MARCA_QUITAR} ${b.dataset.quitar}${b.dataset.nombre ? ' · ' + b.dataset.nombre : ''}`, b.dataset.nombre || b.dataset.quitar)) { toast('Listo: sale de la lista en cuanto la computadora lo lea.'); listasAgregar(); listaCapturas(); }
      else b.disabled = false;
    });
  }
  const el = $('#ag-libros');
  if (el) {
    const pend = enCamino.filter(x => marcaDe(x.nota) === MARCA_REF).map(x => `<div class="card peq muted">⏳ ${h(x.nombre)} · se registra en cuanto la computadora lo baje</div>`).join('');
    el.innerHTML = pend + (libros === null ? '<p class="vacio">La lista llega con la próxima lectura de la computadora.</p>' : libros.length ? libros.map(r =>
      `<div class="card peq"><b>📚 ${h(r.nombre)}</b> · ${h(r.fecha || '')}<br><span class="muted">Uso: ${h(r.uso)}</span></div>`).join('') : '<p class="vacio">Ningún libro ni documento de consulta todavía.</p>');
  }
}
async function listaCapturas() {
  const { data } = await sb.from('capturas').select('*').eq('negocio', S.negocio).order('creado', { ascending: false }).limit(15);
  const e = $('#m-lista'); if (!e) return;
  const estado = c => {
    const m = marcaDe(c.nota);
    if (c.estado === 'error') return `Error: ${c.ruta_local || 'no se pudo'}`;
    if (m === MARCA_COMP || m === MARCA_QUITAR) return c.estado === 'en_laptop' ? (c.ruta_local || 'Hecho') : 'En camino a la computadora';
    if (m === MARCA_REF) return c.estado === 'en_laptop' ? 'Registrado con su uso en la carpeta del cliente' : 'En camino a la computadora';
    return { subida: 'Ya está · entra al plan en cuanto la computadora lo baje', en_laptop: 'Ya está en el plan y en la carpeta del cliente' }[c.estado] || c.estado;
  };
  e.innerHTML = (data || []).map(c => `<div class="card peq"><b>${h(c.nombre)}</b> · ${hace(c.creado)}<br><span class="${c.estado === 'en_laptop' ? 'ok' : c.estado === 'error' ? 'bad' : 'muted'}">${h(estado(c))}</span></div>`).join('') || '<p class="vacio">Nada enviado todavía.</p>';
}
// 2.1 (E4): con «fila» (agregar.js) el avance se ve en la barra del archivo y los avisos van en la fila, no en un toast.
async function subirMaterial(archivo, nombre, nota, negocio, fila) {
  negocio = negocio || S.negocio;
  const decir = (largo, corto) => { if (fila) fila.fallo(corto || largo); else toast(largo); };
  if (archivo.size > 48 * 1024 * 1024) { decir(`${nombre} pesa más de 48 MB: pásalo por Drive.`, 'Pesa más de 48 MB: pásalo por Drive'); return false; }
  const limpio = String(nombre || 'archivo').replace(/[^\w.-]+/g, '-').slice(-90);
  const ruta = `${negocio}/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}-${limpio}`;
  const up = await subirAlMaterial(ruta, archivo, fila);
  if (up.error) { decir('No se subió ' + nombre + ': ' + errorNube(up.error), 'No se subió: ' + errorNube(up.error)); return false; }
  if (fila) fila.avance(1);
  const { error } = await sb.from('capturas').insert({ negocio, ruta, nombre, tipo: archivo.type || null, nota: nota || null, creado_por: S.usuario.id });
  if (error) { decir('No se registró ' + nombre + ': ' + errorNube(error), 'No se registró: ' + errorNube(error)); return false; }
  const ref = marcaDe(nota) === MARCA_REF;
  if (fila) fila.listo(ref ? 'Listo · libro de consulta, con su uso' : 'Listo · entra al plan');
  else toast(ref ? `Listo: «${nombre}» queda como libro de consulta de ${nombreNegocio(negocio)}, con su uso.` : 'Listo, ya está: ' + nombre + ' entra al plan de ' + nombreNegocio(negocio) + '.');
  return true;
}
// La misma subida que sb.storage (misma dirección, misma sesión y mismas reglas de la nube), por XMLHttpRequest para
// contar el avance. Si no hay sesión o la dirección no está, o la conexión se corta antes de responder, va por
// sb.storage como siempre, con la barra sin medida.
async function subirAlMaterial(ruta, archivo, fila) {
  const tipo = archivo.type || 'application/octet-stream';
  let sesion = null;
  if (fila && typeof sb.supabaseUrl === 'string' && sb.supabaseKey) { try { sesion = (await sb.auth.getSession()).data.session; } catch (e) { sesion = null; } }
  if (sesion && sesion.access_token) {
    fila.avance(0);
    const base = String(sb.storageUrl || sb.supabaseUrl.replace(/\/+$/, '') + '/storage/v1').replace(/\/+$/, '');
    const r = await agSubirXHR(`${base}/object/material/${ruta.split('/').map(encodeURIComponent).join('/')}`,
      { Authorization: 'Bearer ' + sesion.access_token, apikey: sb.supabaseKey, 'x-upsert': 'false', 'Content-Type': tipo }, archivo, p => fila.avance(p));
    if (r.ok) return { error: null };
    // la nube respondió con un error: va con sus propios datos a errorNube, que lo dice en español (como sb.storage)
    if (r.status) return { error: Object.assign({ message: 'HTTP ' + r.status, statusCode: String(r.status) }, r.json && typeof r.json === 'object' ? r.json : {}) };
  }
  if (fila) fila.avance(null); else toast('Subiendo ' + (archivo.name || 'el archivo') + '…');
  return sb.storage.from('material').upload(ruta, archivo, { contentType: tipo });
}

async function notaDeVoz(btn, listo) {
  if (btn._rec) { btn._rec.stop(); return; }
  try {
    const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(flujo); const trozos = [];
    rec.ondataavailable = e => trozos.push(e.data);
    rec.onstop = () => { flujo.getTracks().forEach(t => t.stop()); btn._rec = null; btn.textContent = '🎙 Nota de voz'; btn.classList.remove('on'); listo(new Blob(trozos, { type: rec.mimeType || 'audio/webm' })); };
    rec.start(); btn._rec = rec; btn.textContent = '■ Detener y enviar'; btn.classList.add('on');
  } catch (e) { toast('Sin acceso al micrófono: ' + errorMicrofono(e)); }
}

// ---------- Dictado ----------
async function dictar(caja, btn) {
  const avisar = () => caja.isConnected && caja.dispatchEvent(new Event('input', { bubbles: true }));
  const poner = t => { if (t) { caja.value += (caja.value ? ' ' : '') + t; S.porVoz = true; avisar(); } };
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
        caja.value = base + (ultimo ? sep + ultimo : ''); if (ultimo) { S.porVoz = true; avisar(); }
        if (!ultimo) toast('No te escuché. Toca el micrófono y habla cerca del teléfono.');
      };
      await SR.removeAllListeners().catch(() => {});
      await SR.addListener('partialResults', d => {
        const t = (d.matches || [])[0];
        if (t) { ultimo = t; caja.value = base + sep + t; avisar(); }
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
  } catch (e) { btn.classList.remove('on'); toast('No se pudo dictar: ' + errorMicrofono(e)); }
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
  // 2.0.40 (5.3): Plataforma vive en Ajustes, como en la computadora (solo fundadores); la barra queda con los mismos nombres
  $('#vista').innerHTML = `${S.yo.rol === 'fundador' ? `<h2>Plataforma</h2><div class="card"><p class="peq muted" style="margin-top:0">Maya, la constructora: su chat, las cuentas y las correcciones de toda la plataforma. Solo para fundadores.</p>
      <div class="fila"><button class="btn" id="a-plataforma">✧ Abrir Plataforma</button><button class="ghost" id="a-bandeja">Historial de correcciones y avisos</button></div></div>` : ''}
    <h2>Correcciones y cambios de la app</h2><div class="card">
      <p class="peq muted" style="margin-top:0">Ideas, cambios o errores de esta app o de CGE (no de un cliente). Llegan directo al constructor, que las aprueba y las convierte en una versión nueva. Aquí ves en qué va cada una.</p>
      <div class="orden"><textarea id="m-texto" rows="3" placeholder="Ej.: quiero crear un cliente nuevo hablando"></textarea><button class="mic" id="m-mic" aria-label="Dictar">🎙</button></div>
      <input type="file" id="m-foto" accept="image/*" multiple hidden><div id="m-fotos" class="m-fotos"></div>
      <div class="fila" style="margin-top:8px"><button class="ghost" id="m-adjuntar">📷 Adjuntar captura</button><button class="btn" id="m-enviar">Enviar al buzón</button></div>
      <div id="m-lista" style="margin-top:10px"><span class="muted peq">Cargando…</span></div></div>
    ${esAdmin() ? `<h2>Usuarios</h2><div class="card"><p class="peq muted" style="margin-top:0">Invita a tu equipo (por ejemplo, tu Community Manager), elige qué negocios ve y qué puede hacer. Quién pidió, quién vio y quién aprobó queda registrado.</p>
      ${S.yo.legado ? '<p class="peq warn">Falta actualizar la nube para usar usuarios: avísale al administrador. Cuando esté, este botón funciona.</p>' : ''}
      <div class="fila"><button class="btn" id="a-usuarios"${S.yo.legado ? ' disabled' : ''}>Usuarios y permisos</button></div></div>` : ''}
    ${esAdmin() ? `<h2>Uso de Alción por orden</h2><div class="card peq" id="a-uso">${usoPorOrden((S.equipo && S.equipo.uso || {}).por_orden)}</div>` : ''}
    ${esAdmin() ? `<h2>Presupuesto de investigación</h2><div class="card" id="a-presupuesto"><span class="muted peq">Cargando…</span></div>` : ''}
    <h2>Versión</h2><div class="card" id="a-version">Tienes la versión <b>${h(VERSION_APP)}</b>.</div>
    <h2>Guías</h2><div class="card"><p class="peq muted" style="margin-top:0">Cada sección te explica lo suyo la primera vez que entras, y otra vez cuando cambia. Aquí puedes verlas de nuevo.</p>
      <div class="fila"><button class="ghost" id="g-ver">Ver todas las guías</button><button class="ghost" id="g-nov">Lo nuevo de esta versión</button><a class="ghost" href="instalacion.html" target="_blank" rel="noopener" style="display:inline-block;text-decoration:none;text-align:center">Guía de instalación</a></div></div>
    <h2>Apariencia</h2><div class="card"><label for="a-tema" class="peq muted">Tema (como en la computadora)</label>
      <select id="a-tema" style="margin-top:6px"><option value="sistema">Del sistema</option><option value="claro">Claro</option><option value="oscuro">Oscuro</option></select>
      <div class="fila" style="margin-top:10px"><button class="ghost" id="a-mov">Movimiento: ${Tema.movimiento() ? 'sí' : 'no'}</button><button class="ghost" id="a-voz">Voz de Alción: ${Guia.vozActiva() ? 'sí' : 'no'}</button></div>
      <p class="peq muted" style="margin:6px 2px 0">Movimiento: transiciones suaves, la aurora del fondo y los brillos; si el teléfono va lento, apágalo. Voz: te saludo al entrar y te hablo la primera vez que llegas a un lugar, nunca en los chats.</p></div>
    <h2>Cuenta</h2><div class="card"><div class="peq muted">Sesión: ${h(S.usuario.email)}</div>
    <input id="a-clave" type="password" placeholder="Contraseña nueva (mínimo 10 caracteres)" style="margin-top:10px">
    <div class="fila" style="margin-top:8px"><button class="btn" id="a-cambiar">Cambiar contraseña</button></div></div>
    <div class="card"><div class="fila"><button class="ghost" id="a-avisos">Probar aviso</button><button class="ghost" id="a-sonido">Sonidos: ${Sonidos.activo() ? 'sí' : 'no'}</button><button class="ghost" id="a-salir">Salir</button></div></div>
    <h2>Cómo funciona</h2><div class="card peq">
      <p style="margin-top:0">Esta app es tu <b>control remoto</b>: Alción no vive en el teléfono. Tus órdenes viajan a la nube y la <b>laptop</b> las recoge y las hace con Alción. Luego te devuelve el resultado aquí.</p>
      <p>No necesitas tener Claude abierto en el teléfono. Sí necesitas la laptop prendida con CGE abierto (o en la bandeja). Si está apagada, tus órdenes esperan y se hacen al prenderla.</p>
      <p style="margin-bottom:0">Las órdenes grandes (videos, carruseles) se ponen <b>en cola por prioridad</b>: primero lo que vence antes y el negocio con menos publicaciones programadas. Si tu sesión de 5 horas de Claude va alta, Alción espera a que se renueve. «Hacer ahora» la adelanta.</p>
      <p class="peq" style="margin-bottom:0"><b>Cómo leer «Alción propone»:</b> ${INFO_BARRA} Lo aprobado que espera turno no te pide nada: vive en Órdenes con su rótulo «Aprobado · en cola · sigue a las…». Lo pospuesto vuelve solo el día que dijiste.</p></div>
    <p class="muted peq">Nada se publica, gasta ni envía sin tu sí. Las claves de las herramientas viven solo en la laptop.</p>`;
  const apl = $('#a-plataforma'); if (apl) apl.onclick = () => mostrar('plataforma');
  const abd = $('#a-bandeja'); if (abd) abd.onclick = () => mostrar('bandeja');   // 2.0.54: Bandeja ya no es pestaña
  const ate = $('#a-tema'); ate.value = Tema.elegido(); ate.onchange = e => Tema.poner(e.target.value);   // 2.0.40 (5.3)
  $('#a-mov').onclick = e => { Tema.ponerMovimiento(!Tema.movimiento()); e.target.textContent = 'Movimiento: ' + (Tema.movimiento() ? 'sí' : 'no'); };   // 2.1 (E1)
  $('#a-voz').onclick = e => { Guia.ponerVoz(!Guia.vozActiva()); e.target.textContent = 'Voz de Alción: ' + (Guia.vozActiva() ? 'sí' : 'no'); if (Guia.vozActiva()) Guia.voz('ajustes'); };   // 2.1 (E4)
  $('#a-cambiar').onclick = async () => {
    const c = $('#a-clave').value; if (c.length < 10) return toast('Mínimo 10 caracteres.');
    const { error } = await sb.auth.updateUser({ password: c }); toast(error ? errorNube(error) : 'Contraseña cambiada.'); $('#a-clave').value = '';
  };
  $('#a-sonido').onclick = e => { Sonidos.poner(!Sonidos.activo()); e.target.textContent = 'Sonidos: ' + (Sonidos.activo() ? 'sí' : 'no'); };
  $('#a-avisos').onclick = () => avisar('CGE', `Así te llegarán los avisos de Alción (${new Date().toLocaleTimeString()}).`);
  $('#g-ver').onclick = () => Guia.todas(mostrar);
  $('#g-nov').onclick = () => Guia.novedadesVersion(VERSION_APP, true);
  $('#m-mic').onclick = () => dictar($('#m-texto'), $('#m-mic'));
  S.mFotos = [];
  const pintarFotos = () => { $('#m-fotos').innerHTML = S.mFotos.map((f, i) => `<span class="m-foto"><img src="${URL.createObjectURL(f)}" alt=""><button data-q="${i}" aria-label="Quitar">✕</button></span>`).join('');
    $('#m-fotos').querySelectorAll('[data-q]').forEach(b => b.onclick = () => { S.mFotos.splice(+b.dataset.q, 1); pintarFotos(); }); };
  $('#m-adjuntar').onclick = () => $('#m-foto').click();
  $('#m-foto').onchange = e => { S.mFotos = S.mFotos.concat([...e.target.files]).slice(0, 5); e.target.value = ''; pintarFotos();
    if (S.mFotos.length) toast('Captura lista. Escribe qué hay que cambiar en ella.'); };
  $('#m-enviar').onclick = async () => {
    const campo = $('#m-texto'), t = campo.value.trim(), limpiar = alEnviarCampos(campo);
    if (!t) return toast('Escribe o dicta la mejora (la captura sola no basta).');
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
      limpiar(); S.mFotos = []; pintarFotos();
      toast('Enviada al buzón de mejoras' + (rutas.length ? ` con ${rutas.length} captura(s)` : '') + '. Te aviso cuando esté en una versión.'); listaMejoras();
    } catch (e) { toast('No se pudo enviar: ' + errorNube(e)); }
    finally { b.disabled = false; b.textContent = 'Enviar al buzón'; }
  };
  listaMejoras();
  if ($('#a-usuarios')) $('#a-usuarios').onclick = () => mostrar('usuarios');
  if ($('#a-presupuesto')) pintarPresupuesto();
  $('#a-salir').onclick = async () => { await olvidarPush(); Consumo.olvidarTodo(); await sb.auth.signOut(); location.reload(); };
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
    <details class="peq" style="margin-top:6px"><summary class="muted">Cómo se sube</summary><p class="muted" style="margin:6px 0">${h(md.escalera_regla || 'Nivel 1: la mejor de su formato en 30 días. Alción crea una tanda de 3 o 4 piezas inspiradas en ella, cambiando una sola cosa. A los 7 a 10 días, si la mejor de la tanda supera al récord, se sube; si no, se prueba otro ángulo y no se baja.')} ${h(md.puntaje || '')}</p></details></div>`;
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
const DESCARGAS = WEB + 'descargas.html';   // 2.0.40 (punto 12): la página fija con la última versión de cada app
// 2.0.40 (6.2): la misma línea que la computadora (preparar.resumen_equipo): «Computadora de Luis: 6 de 8 listos; falta Meta».
function resumenEquipo(f) {
  const r = (f && f.preparacion) || {}, quien = r.persona || f.nombre || f.id || 'esta computadora';
  const n = f.id === 'laptop' && !r.persona ? 'La computadora de siempre' : 'Computadora de ' + quien;
  if (!r.total) return n + ': todavía no se revisó con «Preparar este equipo».';
  const fa = r.falta || [];
  if (!fa.length) return `${n}: lista (${r.listos} de ${r.total}).`;
  return `${n}: ${r.listos} de ${r.total} listos; falta ${fa.slice(0, 4).join(', ')}${fa.length > 4 ? '…' : ''}.`;
}
async function vUsuarios() {
  const m = $('#vista');
  if (!esAdmin() || S.yo.legado) { m.innerHTML = '<p class="vacio">Solo el administrador de la cuenta gestiona usuarios.</p>'; return; }
  m.innerHTML = '<p class="vacio">Cargando usuarios…</p>';
  const [mi, inv, mn, cu, au, vie, eq] = await Promise.all([
    sb.from('miembros').select('id,user_id,correo,rol,estado,cuenta,creado').eq('cuenta', S.yo.cuenta).order('creado'),
    sb.from('invitaciones').select('*').eq('cuenta', S.yo.cuenta).is('usada', null).is('anulada', null).order('creada', { ascending: false }),
    sb.from('miembro_negocios').select('*'),
    sb.from('cuentas').select('*').eq('id', S.yo.cuenta).maybeSingle(),
    sb.from('auditoria').select('*').eq('cuenta', S.yo.cuenta).order('cuando', { ascending: false }).limit(20),
    sb.from('invitaciones').select('*').eq('cuenta', S.yo.cuenta).is('usada', null).order('creada', { ascending: false }).limit(30),
    sb.from('equipos').select('*').eq('cuenta', S.yo.cuenta).order('ultima_senal', { ascending: false })]);
  const equipos = eq.data || [], prendida = q => q.ultima_senal && Date.now() - new Date(q.ultima_senal) < 15 * 60 * 1000;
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
    ${equipos.length ? `<h2>Computadoras</h2><div class="card" id="u-equipos">${equipos.map(q => `<div class="peq" style="padding:6px 0;border-bottom:1px solid var(--line)"><b>${h(resumenEquipo(q))}</b>
      <div class="muted">${h(q.nombre || q.id)}${q.version ? ' · versión ' + h(q.version) : ''} · ${prendida(q) ? 'prendida ahora' : 'última señal ' + h(new Date(q.ultima_senal).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</div></div>`).join('')}</div>` : ''}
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
    const { error } = await sb.rpc('quitar_acceso', { p_miembro: b.dataset.uQuitar }); toast(error ? errorNube(error) : 'Acceso quitado.'); vUsuarios();
  });
  document.querySelectorAll('[data-u-devolver]').forEach(b => b.onclick = async () => {
    const { error } = await sb.rpc('devolver_acceso', { p_miembro: b.dataset.uDevolver });
    toast(error ? errorNube(error) : 'Acceso devuelto. Revisa sus negocios y permisos con «Cambiar permisos».'); vUsuarios();
  });
  document.querySelectorAll('[data-i-anular]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Anular la invitación? El código deja de servir.')) return;
    const { error } = await sb.rpc('anular_invitacion', { p_id: b.dataset.iAnular }); toast(error ? errorNube(error) : 'Invitación anulada.'); vUsuarios();
  });
  document.querySelectorAll('[data-i-reinvitar]').forEach(b => b.onclick = async () => {
    const i = vencidas.find(x => x.id === b.dataset.iReinvitar); b.disabled = true;
    const { data, error } = await sb.rpc('invitar', { p_correo: i.correo, p_cuenta: S.yo.cuenta, p_rol: i.rol, p_negocios: i.negocios || [], p_permisos: i.permisos || [] });
    b.disabled = false; if (error) return toast(errorNube(error));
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
    ['admin', 'Administrador', 'Lo mismo que tú en esta cuenta: crea usuarios y negocios, aprueba publicar y pagar algo adicional.']]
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
        b.disabled = false; if (error) return toast(errorNube(error));
        d.close(); toast('Permisos guardados. Se aplican al instante.'); return vUsuarios();
      }
      const { data, error } = await sb.rpc('invitar', { p_correo: A.correo, p_cuenta: S.yo.cuenta, p_rol: A.rol,
        p_negocios: A.rol === 'colaborador' ? A.negocios : [], p_permisos: A.rol === 'colaborador' ? A.permisos : [] });
      b.disabled = false; if (error) return toast(errorNube(error));
      d.close(); vUsuarios();
      if (data.ya_tenia_usuario) toast(`${A.correo} ya tenía acceso a Alción: quedó agregado a tu cuenta.`);
      else compartirInvitacion(cuenta, A.correo, data.codigo, A.rol);
    };
  };
  const leer = () => { const c = $('#u-correo'); if (c) A.correo = c.value.trim().toLowerCase(); };
  pintar(); if (!d.open) d.showModal();
}

// 2.0.42: se llama GUIA_INSTALACION porque GUIA ya es de guia.js; los scripts comparten nombres y uno repetido no deja arrancar la app
const GUIA_INSTALACION = WEB + 'instalacion.html';   // 2.0.41: la guía paso a paso del administrador
// 2.0.44 (Raúl: «creo que sigo en la 40»): la versión de esta app, a la vista en Ajustes. Se sube con las demás al armar
// cada versión; test_etapa_2044_version_visible la compara con updater.VERSION.
const VERSION_APP = '2.1.16';
const ROLES_QUE_INSTALAN = ['fundador', 'admin', 'taller'];   // instalan la computadora, así que siguen la guía
function textoInvitacion(cuenta, correo, codigo, rol) {
  const cabeza = `Te invito a Alción (Cognisium Growth Engine) en ${cuenta.nombre || 'mi agencia'}, como ${(NOMBRE_ROL[rol] || rol).toLowerCase()}.\n\n`;
  if (ROLES_QUE_INSTALAN.includes(rol)) return cabeza + `CÓMO INSTALARLA\n`
    + `Sigue la guía paso a paso: te lleva de la mano en tu computadora con Windows (y en tu teléfono, si lo usas), sin escribir comandos: ${GUIA_INSTALACION}\n`
    + `Ábrela primero en la computadora: ahí descargas Cognisium para Windows y después un QR te pasa al teléfono.\n\n`
    + `CÓMO ENTRAR\n`
    + `La primera vez que la app te pida tu cuenta (en la computadora, en «Preparar este equipo»; en el teléfono, con «Tengo invitación»), escribe este mismo correo: ${correo}, este código: ${codigo} y una contraseña nueva.\n`
    + `Si te llega un correo de confirmación, ábrelo y toca el enlace (si después ves una página de error, no pasa nada: ya quedó confirmado).\n\n`
    + `El código vence en 7 días.`;
  // 2.1 (E4, encargo: «la invitación dice "te dieron acceso como usuario" y no ofrece la app de computadora»)
  return `Te dieron acceso como usuario a Alción (Cognisium Growth Engine) en ${cuenta.nombre || 'mi agencia'}.\n\n`
    + `CÓMO TENER LA APP EN TU TELÉFONO\n`
    + `Todo está aquí, siempre en su última versión: ${DESCARGAS}?para=usuario\n`
    + `• Android: toca «Descargar Alción para Android», abre el archivo y toca Instalar; si te pregunta por «apps desconocidas», dale permiso solo a esa vez.\n`
    + `• iPhone: abre ${WEB} en Safari, toca Compartir (el cuadrito con la flecha) → «Añadir a pantalla de inicio» → Añadir.\n\n`
    + `CÓMO ENTRAR\n1) Abre la app y toca «Tengo invitación».\n`
    + `2) Escribe este mismo correo: ${correo}, este código: ${codigo} y una contraseña nueva.\n`
    + `3) Te llega un correo para confirmar: ábrelo en el mismo teléfono y toca el enlace. Te trae de vuelta a Alción y entras directo.\n\nEl código vence en 7 días.`;
}
async function compartirInvitacion(cuenta, correo, codigo, rol) {
  const texto = textoInvitacion(cuenta, correo, codigo, rol);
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
  if (pl.error || !pl.data) { m.innerHTML = `<p class="vacio">No se pudo leer la plataforma${pl.error ? ': ' + h(errorNube(pl.error)) : ''}. Vuelve a abrirla desde Ajustes.</p>`; return; }
  const cuentas = pl.data.cuentas || [], nombre = id => (cuentas.find(c => c.id === id) || {}).nombre || '—';
  const abiertas = (me.data || []).filter(x => !['hecha', 'descartada'].includes(x.estado)), hechas = (me.data || []).filter(x => ['hecha', 'descartada'].includes(x.estado));
  const fila = x => `<div class="mejora"><span class="chip ${x.estado === 'hecha' ? 'ok' : x.prioridad === 'urgente' ? 'bad' : ''}">${x.prioridad === 'urgente' && x.estado !== 'hecha' ? '⚡ ' : ''}${h(ESTADO_MEJORA[x.estado] || x.estado)}${x.version ? ' · ' + h(x.version) : ''}</span>
    <span class="peq muted"> ${h(nombre(x.cuenta))} · ${h(String(S.yo.correos[x.autor] || x.origen).endsWith('.invalid') ? 'la laptop (automático)' : S.yo.correos[x.autor] || x.origen)} · ${hace(x.creada)}</span><div>${h(x.texto.slice(0, 220))}</div>
    ${x.respuesta ? `<div class="peq muted">${mdLigero(x.respuesta.slice(0, 500))}</div>` : ''}
    ${!['hecha', 'descartada'].includes(x.estado) ? `<div class="fila" style="margin-top:6px"><button class="ghost" data-descartar="${x.id}">No se hará</button><button class="btn" data-resolver="${x.id}">${x.resolver_pedido ? 'Pedido ✓ · otra vez' : 'Resolver ya'}</button></div>` : ''}</div>`;
  const fd = await chatFundadores();
  m.innerHTML = `<div class="fila"><button class="ghost" id="pl-volver">← Ajustes</button></div><h2>Plataforma</h2>${fd}<p class="peq muted">Fundadores: ${h((pl.data.fundadores || []).join(', '))} (máximo 3).</p>
    ${cuentas.map(c => `<div class="card"><div class="tit">${h(c.nombre)} <span class="chip ${c.estado === 'activa' ? 'ok' : 'warn'}">${h(c.estado)}</span></div>
      <div class="peq muted">${h(c.tipo)} · plan ${h(c.plan)} · ${c.miembros + c.invitaciones} de ${c.asientos} asientos (${c.invitaciones} invitaciones) · ${c.negocios} negocios</div>
      <div class="peq">${c.correcciones_abiertas} correcciones abiertas</div></div>`).join('')}
    <h2>Correcciones de todas las cuentas</h2><div class="card">${abiertas.map(fila).join('') || '<span class="muted peq">Nada pendiente.</span>'}
      ${hechas.length ? `<details class="plegado"><summary>Hechas (${hechas.length})</summary>${hechas.map(fila).join('')}</details>` : ''}</div>
    <p class="peq muted">Pagos y suscripciones irán en una web aparte; la estructura (plan, asientos, estado) ya está lista.</p>`;
  $('#pl-volver').onclick = () => mostrar('ajustes');
  activarResolver(vPlataforma);
  activarChatFundadores(vPlataforma);
}
// ---------- 2.0.35: Maya (chat interno oculto; solo fundadores) ----------
async function chatFundadores() {
  const { data, error } = await sb.from('fundadora').select('*').order('creada', { ascending: false }).limit(40);
  if (error) return `<div class="card fd"><div class="tit">✦ Maya · la constructora</div><p class="peq muted">Falta actualizar la nube para el chat de Maya: avísale al administrador.</p></div>`;
  escucharFundadora();
  const estado = x => x.estado === 'en_curso' ? ' · trabajando…' : x.estado === 'nueva' ? ' · en espera' : x.estado === 'error' ? ' · no se pudo' : '';
  const accion = x => !(x.accion && x.accion.tipo === 'publicar') ? '' : x.decision
    ? `<div class="peq">${x.decision === 'si' ? estadoPublicacion(x) : '✗ No por ahora'}</div>`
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
    const campo = $('#fd-texto'), t = campo.value.trim(), limpiar = alEnviarCampos(campo); if (!t) return;
    b.disabled = true;
    const { error } = await sb.from('fundadora').insert({ rol: 'fundador', texto: t, estado: 'nueva', autor: S.usuario.id, autor_nombre: (S.usuario.email || 'Fundador').split('@')[0] });
    b.disabled = false;
    if (error) return toast('No se pudo: ' + errorNube(error));
    limpiar(); toast('Enviado: Maya lo toma en la laptop.'); despues && despues();
  };
  const c = $('#fd-cerrar');
  if (c) c.onclick = async () => {
    if (!confirm('Se guarda un resumen y la conversación se borra para siempre. ¿Cerrar el tema?')) return;
    const { error } = await sb.from('fundadora').insert({ rol: 'fundador', texto: 'Cerrar este tema', estado: 'nueva', accion: { tipo: 'cerrar' }, autor: S.usuario.id, autor_nombre: (S.usuario.email || 'Fundador').split('@')[0] });
    toast(error ? 'No se pudo: ' + errorNube(error) : 'Maya guarda el resumen y borra la conversación.'); despues && despues();
  };
  document.querySelectorAll('[data-fd-si],[data-fd-no]').forEach(x => x.onclick = async () => {
    const si = !!x.dataset.fdSi, id = x.dataset.fdSi || x.dataset.fdNo;
    if (si && !confirm('¿Publicar esta versión en la computadora, el teléfono y la web?')) return;
    const { error } = await sb.from('fundadora').update({ decision: si ? 'si' : 'no', decidida_por: S.usuario.id, decidida: new Date().toISOString() }).eq('id', id);
    toast(error ? 'No se pudo: ' + errorNube(error) : si ? 'Listo: Alción la publica ahora.' : 'Anotado: no se publica.'); despues && despues();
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
    toast(error ? 'No se pudo: ' + errorNube(error) : 'Pedido: Alción lo revisa ya y, si es del programa, va primero al constructor.');
    despues && despues();
  });
  document.querySelectorAll('[data-descartar]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Marcar que no se hará?')) return;
    const { error } = await sb.rpc('descartar_mejora', { p_id: b.dataset.descartar });
    toast(error ? 'No se pudo: ' + errorNube(error) : 'Marcada como «no se hará».');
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
// 2.1 (E5, sugerencia de Luis): sin recorrido largo al abrir. Solo se anota si la persona ya conocía la app (entonces
// no ve la bienvenida); cada sección se explica sola cuando llega a ella (guiaSeccion), sin sacarla de donde está.
async function iniciarGuia() {
  const visto = localStorage.getItem('guia-vista') || (localStorage.getItem('aviso-version') !== null ? '2.0.6' : null);
  Guia.conoce = () => !!visto;
  localStorage.setItem('guia-vista', await versionApp());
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
      irA(d && d.vista ? d : { vista: 'ordenes' });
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
// 2.0.48 (Raúl: «las notificaciones no llevan el mensaje del chat»): el aviso es Alción hablando; el tema va en el título
function textoPermiso(a) { const { dice } = partesPermiso(a.detalle); return dice ? extracto(dice, 240) : `¿Me das el sí para ${String(a.que_hace || a.titulo || 'seguir').replace(/^./, c => c.toLowerCase())}?`; }
function tituloPermiso(a) { const { tema } = partesPermiso(a.detalle); return `Alción · ${tema || nombreNegocio(a.negocio)}`.slice(0, 90); }
function extracto(t, n = 160) {
  const s = String(t || '').split('\n').filter(l => l.trim() && !/^\s*(t[ií]tulo|cierre|siguiente)\s*:/i.test(l)).join(' ')
    .replace(/\*\*|__|`/g, '').replace(/(^|\s)#+\s/g, ' ').replace(/(^|\s)[-•]\s/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;
}
// 2.0.40 (punto 4 · buzón 13a33efd): una entrega con los mismos archivos que ya viste no vuelve a avisar; la tarjeta
// dice «sin cambios desde el …» (la computadora compara la huella de cada archivo).
function sinCambios(r) { const a = (Array.isArray(r && r.archivos) ? r.archivos : []).filter(x => x && x.subido); return a.length > 0 && a.every(x => x.igual_desde); }
function textoResultado(r) { return `Mira «${r.titulo}»${r.tipo ? ` (${r.tipo})` : ''} y di Me gusta, Cambiar o No. No se publica sin tu sí aparte.`; }
// 3cd85685 / eafe08a6: los avisos de un mismo cliente (los que traen «tema · cliente») son UNA sola notificación: comparten
// id (la nueva reemplaza a la anterior) y el título lleva el contador, «Discípulos de Cristo: 7 novedades».
const GRUPOS_AVISO = {};
function agruparAviso(titulo, cuerpo, ahora = Date.now()) {
  const i = String(titulo).lastIndexOf(' · ');
  if (i < 0) return null;
  const cliente = String(titulo).slice(i + 3).trim(); if (!cliente) return null;
  const g = GRUPOS_AVISO[cliente], vivo = g && ahora - g.t < 10800000;
  const n = vivo ? g.n + 1 : 1, id = vivo ? g.id : idAviso++;
  GRUPOS_AVISO[cliente] = { id, n, t: ahora };
  return n < 2 ? { id, n, titulo, cuerpo } : { id, n, titulo: `${cliente}: ${n} novedades`, cuerpo: `${titulo}: ${cuerpo}` };
}
// 2.1.2: texto que el sistema crea solo (aprobaciones, reaperturas): se muestra como nota automática, sin burbuja tuya.
const AUTO_RE = /^\s*(El propietario aprobó|Pieza aprobada:|↑ Reabierta por el revisor|↻ Alción sigue sola|⏳ Alción responde mientras espera|Propuesta de programación de la pieza|Avance de la pieza)|\(Nace de «/;
// 2.1.7 (68d5a831): el «Cambiar» de una tarjeta ya se ve en el chat con lo que escribiste; la orden «Corrige «…» según lo que
// pidió el propietario…» que la laptop crea para Alción repetía tu mensaje entero, con el correo de la laptop como autor.
const CORRECCION_RE = /^\s*Corrige «[^\n]{0,400}?» según lo que pidió el propietario/;   // el título puede traer «» propios
function esCorreccion(o) { return CORRECCION_RE.test(String((o && o.texto) || '')); }
function esAutomatica(o) { return o.origen === 'revisor' || AUTO_RE.test(String(o.texto || '')) || esCorreccion(o); }
// 2.1 (2324f0b4: «No entiendo qué es este chat»): un hilo que el sistema abrió solo dice en una frase qué es y que no hay
// que responder. Solo si TODO el hilo es automático: en cuanto el propietario escribe algo, ya es una conversación.
// 2.1.13 (Raúl, 24-dic: «hay 4 órdenes cerradas y una activa, y no sé qué significa lo demás»): lo que CGE hace solo no es una
// orden tuya. Un chat es interno si lo abrió el sistema y en él nunca escribió una persona.
const INTERNO_RE = /^(Revisor del día|Revisor: casos dudosos|Revisión nocturna de publicaciones|Guardar la línea editorial aprobada|Limpieza$|Motor de Alción$)/;
// el turno que manda es el que está andando, aunque después haya un acuse ya respondido (A&A salía en «Terminados» mientras
// Alción trabajaba en su video)
function turnoVivo(l) {
  return l.find(o => o.estado === 'en_curso') || l.find(o => ['nueva', 'en_cola'].includes(o.estado)) || l[0];
}
function temaInterno(k, os, pide) {
  const l = (os || []).filter(Boolean);
  const raiz = l.find(o => o.id === k);   // lista corta: «Falta algo tuyo» o «Acceso a…» sí son para el propietario
  return !pide && !!raiz && INTERNO_RE.test(String(raiz.titulo || '')) && l.every(o => o.origen === 'revisor' || AUTO_RE.test(String(o.texto || '')));
}
// el título del chat no cambia nunca (Raúl, 15-dic); en qué va lo dice esta palabra
function estadoTema(ult, etapa, pide) {
  if (pide) return 'Espera tu respuesta';
  if (ult.estado === 'en_curso') return 'Haciéndolo';
  if (ult.estado === 'nueva') return 'Recibida';
  if (ult.estado === 'en_cola') return String(ult.texto || '').startsWith('↻') ? 'Alción vuelve sola' : 'En cola';
  if (ult.estado === 'error') return 'No se pudo';
  if (ult.estado === 'cancelada') return 'Cancelada';
  return etapa >= 3 ? 'Listo' : '';
}
function ultimoPedido(os) {
  const o = os.find(x => x.id !== (x.hilo || x.id) && !esAutomatica(x));
  return o ? `«${vistaPrevia(o.texto).slice(0, 70)}» · ` : '';
}
function chatYaTermino(ordenes) {   // 2.1 (cd6428ea): todas sus órdenes ya están en un estado final
  const l = (ordenes || []).filter(Boolean);
  return l.length > 0 && l.every(o => ['lista', 'cancelada', 'error'].includes(o.estado));
}
function explicacionAutomatica(ordenes) {
  const l = unirPartesUI((ordenes || []).filter(Boolean));
  if (!l.length || !l.every(esAutomatica) || l.some(esCorreccion)) return '';
  const t = String(l[0].titulo || '').trim();
  if (l.every(o => o.origen === 'revisor')) return `Revisión automática${t ? ' · ' + t : ''}: la hizo Alción sola. No hace falta que respondas.`;
  if (l.some(o => /^\s*(El propietario aprobó|Pieza aprobada:)/.test(String(o.texto || '')))) return 'Aprobaste una pieza y Alción siguió sola con lo que toca. No hace falta que respondas.';
  return 'Este chat lo abrió el sistema solo. No hace falta que respondas, salvo que quieras cambiar algo.';
}
function resumenAutomatica(o) {
  const t = String(o.texto || ''), m = t.match(/«([^»]{1,90})»/);
  // 2.1.7 (c0971989): la instrucción larga que la laptop le escribe a Alción (con rutas de archivos) no se copia al chat
  const pieza = t.match(/^\s*(Propuesta de programación|Avance) de la pieza «([^\n]{0,200}?)»: aprobado (\d)\/3/);
  if (pieza) return pieza[1] === 'Avance' ? `«${pieza[2].slice(0, 70)}»: ${pieza[3]} de 3 partes aprobadas, Alción sigue con la que falta`
    : `«${pieza[2].slice(0, 70)}» aprobada (3 de 3): Alción propone el día de publicación`;
  if (esCorreccion(o)) { const c = t.match(/^\s*Corrige «([^\n]{0,400}?)» según/); return 'tu cambio' + (c ? ' en «' + c[1].slice(0, 90) + '»' : '') + ' ya está con Alción'; }
  if (/^\s*Pieza aprobada/.test(t) || /^\s*El propietario aprobó/.test(t)) return 'aprobaste' + (m ? ' «' + m[1] + '»' : '') + ' y Alción sigue con lo que toca';
  return t.replace(/\s+/g, ' ').slice(0, 90);
}
// 2.1.2 (Raúl, 15-dic): suenan y avisan SOLO los avisos que necesitan algo de ti; el resto queda como mensaje en pantalla, sin sonido.
const AVISO_IMPORTANTE = /^(Alción pide tu sí|Valida una pieza|Nueva propuesta|Listo ·|No se pudo)/;
function avisar(titulo, cuerpo, clave, destino) {
  if (yaAvisado(titulo + '|' + cuerpo)) return;
  if (!AVISO_IMPORTANTE.test(titulo)) { toast(titulo + ': ' + cuerpo); return; }
  // 2.0.36: en segundo plano, lo que la laptop ya avisa por Firebase no se repite aquí
  if (S.enFondo && S.pushListo && /^(Alción pide tu sí|Valida una pieza|Nueva propuesta|Listo ·|No se pudo|Cliente creado|Maya)/.test(titulo)) return;
  try { Sonidos.sonar(/no se pudo|error|fall/i.test(titulo) ? 'negativo' : (/lista|creado|aprobad/i.test(titulo) ? 'positivo' : 'aviso')); } catch (e) { }
  try {
    const grupo = agruparAviso(titulo, cuerpo);
    if (grupo) { titulo = grupo.titulo; cuerpo = grupo.cuerpo; }
    if (P.LocalNotifications) { const id = grupo ? grupo.id : idAviso++; if (clave && (!grupo || grupo.n < 2)) AVISOS[clave] = id; return P.LocalNotifications.schedule({ notifications: [{ id, channelId: 'alcion-galactico', title: titulo, body: cuerpo, extra: { destino: destino || null } }] }); }
    if (window.Notification && Notification.permission === 'granted') { const n = new Notification(titulo, { body: cuerpo, tag: grupo ? 'cge-' + grupo.id : undefined }); n.onclick = () => { window.focus(); irA(destino); n.close(); }; return n; }
  } catch (e) { }
  toast(titulo + ': ' + cuerpo);
}
async function irA(d) {
  if (!d || !d.vista) return;
  // 2.1 (E5): Hoy ya no es una pestaña. Un aviso de «valida una pieza» (r…) o de «pide tu sí» (a…) abre el chat de su
  // tema en Órdenes, también si lo manda una computadora con una versión anterior (su destino dice «inicio»).
  if (d.vista === 'inicio' && /^[ar]/.test(String(d.id || ''))) d = Object.assign({}, d, { vista: 'ordenes' });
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
        const turno = d.turno && el.querySelector(`[data-dest="t${CSS.escape(d.turno)}"]`);
        (turno || el).scrollIntoView({ behavior: 'smooth', block: 'center' }); S.destino = null; return;
      }
      await new Promise(r => setTimeout(r, 200));
    }
    S.destino = null;
    const linea = await resumenDestino(d);
    const v = $('#vista'); if (v) v.insertAdjacentHTML('afterbegin', `<div class="card listo-ya"><b>${ d.vista === 'ordenes' ? 'No pude abrir ese tema.' : 'Esta tarjeta ya no está pendiente.' }</b>${linea ? `<div class="peq muted">${h(linea)}</div>` : ''}</div>`);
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
// 2.0.40 (punto 13 · buzón c95ab915): el aviso se borra solo cuando la tarea que pedía ya se hizo, la haga quien la
// haga (aquí, en la computadora o en otro teléfono). Se revisan los avisos que siguen en la barra del teléfono: los de
// Firebase traen de etiqueta el id de su destino (nube.avisar_telefono) y los de la app lo llevan en extra.destino.
const PENDIENTE_AVISO = { a: ['aprobaciones', 'esperando'], r: ['resultados', 'por_aprobar'], p: ['propuestas', 'por_decidir'] };
function claveAviso(n) {
  let d = n && n.extra && n.extra.destino;
  if (!d && n && n.data && n.data.destino) { try { d = JSON.parse(n.data.destino); } catch (e) { } }
  const k = String((d && d.id) || (n && n.tag) || '');
  // Revisión Codex (T9): cada tipo tiene su forma de id. Aprobaciones: 12 hex. Resultados: su uuid (aviso del
  // teléfono) o su origen_id de 12 hex (aviso de la computadora). Propuestas: «negocio:mensaje:índice».
  const forma = { a: /^([0-9a-f]{12}|[0-9a-f-]{36})$/i, r: /^([0-9a-f]{12}|[0-9a-f-]{36})$/i, p: /^[\w-]{1,120}:\d+:\d+$/ }[k[0]];
  return PENDIENTE_AVISO[k[0]] && forma && forma.test(k.slice(1)) ? k : '';
}
async function avisosHechos(claves) {
  const hechas = new Set(), por = {};
  for (const k of claves) {
    const col = k[0] === 'r' && k.length === 13 ? 'origen_id' : 'id';   // el aviso de la computadora trae origen_id
    (por[k[0] + col] = por[k[0] + col] || { l: k[0], col, ids: [] }).ids.push(k.slice(1));
  }
  for (const { l, col, ids } of Object.values(por)) {
    const [tabla, pendiente] = PENDIENTE_AVISO[l];
    const { data, error } = await sb.from(tabla).select(col + ',estado').in(col, ids);
    if (error) continue;                                  // sin respuesta de la nube no se borra nada
    const vivos = new Set((data || []).filter(x => x.estado === pendiente).map(x => x[col]));
    ids.filter(id => !vivos.has(id)).forEach(id => hechas.add(l + id));
  }
  return hechas;
}
let limpiandoAvisos = null, limpiarOtraVez = false;
async function limpiarAvisos() {
  if (!S.usuario) return;
  if (limpiandoAvisos) { limpiarOtraVez = true; return limpiandoAvisos; }
  limpiandoAvisos = (async () => {
    for (const PL of [P.PushNotifications, P.LocalNotifications]) {
      try {
        if (!PL || !PL.getDeliveredNotifications || !PL.removeDeliveredNotifications) continue;
        const { notifications = [] } = await PL.getDeliveredNotifications();
        const claves = [...new Set(notifications.map(claveAviso).filter(Boolean))];
        if (!claves.length) continue;
        const hechas = await avisosHechos(claves);
        const quitar = notifications.filter(n => hechas.has(claveAviso(n)));
        if (quitar.length) await PL.removeDeliveredNotifications({ notifications: quitar });
      } catch (e) { }
    }
  })();
  try { await limpiandoAvisos; } finally { limpiandoAvisos = null; }
  if (limpiarOtraVez) { limpiarOtraVez = false; return limpiarAvisos(); }
}
function quitarAviso(clave) {
  const id = AVISOS[clave]; if (!id) return; delete AVISOS[clave];
  try { if (P.LocalNotifications) P.LocalNotifications.cancel({ notifications: [{ id }] }); } catch (e) { }
}
function escucharCambios() {
  if (S.canal) return;
  S.canal = sb.channel('cge')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'resultados' }, p => { if (!sinCambios(p.new)) avisar(`Valida una pieza · ${nombreNegocio(p.new.negocio)}`, textoResultado(p.new), 'r' + p.new.id, { vista: 'inicio', negocio: p.new.negocio, id: 'r' + p.new.id }); refrescar(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'resultados' }, p => { if (p.new.estado !== 'por_aprobar') { quitarAviso('r' + p.new.id); limpiarAvisos(); } })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'aprobaciones' }, p => { if (p.new.estado !== 'esperando') { quitarAviso('a' + p.new.id); permisoTerminado(p.new.id); limpiarAvisos(); } refrescar(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'aprobaciones' }, p => { avisar(tituloPermiso(p.new), textoPermiso(p.new), 'a' + p.new.id, { vista: 'inicio', negocio: p.new.negocio, id: 'a' + p.new.id }); refrescar(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'altas' }, async p => {
      if (!['lista', 'error'].includes(p.new.estado)) return;
      avisar(p.new.estado === 'lista' ? 'Cliente creado' : 'No se pudo crear el cliente', p.new.respuesta || '');
      if (p.new.estado === 'lista') { await cargarNegocios(); if (p.new.negocio) { S.negocio = p.new.negocio; localStorage.setItem('negocio', S.negocio); $('#negocio').value = S.negocio; mostrar('ordenes'); } }
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'mejoras' }, p => { if (S.yo.rol === 'fundador' && p.new.prioridad === 'urgente' && p.old.prioridad !== 'urgente') avisar('Corrección urgente', p.new.texto.slice(0, 90)); if (p.new.estado === 'hecha') avisar('Mejora lista', `${p.new.texto.slice(0, 80)}${p.new.version ? ' · versión ' + p.new.version : ''}`); if (S.vista === 'ajustes') listaMejoras(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'propuestas' }, p => { avisar(`Nueva propuesta · ${nombreNegocio(p.new.negocio)}`, p.new.titulo, null, { vista: 'inicio', negocio: p.new.negocio, id: 'p' + p.new.id }); refrescar(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'propuestas' }, p => { if (p.new.estado !== 'por_decidir') limpiarAvisos(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'equipos' }, () => estadoLaptop())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ordenes' }, p => {
      const dest = { vista: 'ordenes', negocio: p.new.negocio, id: 'o' + (p.new.hilo || p.new.id), turno: p.new.id };
      if (p.new.origen !== 'revisor' && !esResolutor(p.new)) {
        // 2.0.48: el aviso trae lo que Alción respondió, no solo el título del pedido
        if (p.new.estado === 'lista' && p.old.estado !== 'lista') avisar(`Listo · ${nombreNegocio(p.new.negocio)}`, `«${p.new.titulo || tituloCorto(p.new.texto)}»${p.new.respuesta ? ' · Alción: ' + extracto(p.new.respuesta, 200) : ''}`, null, dest);
        if (p.new.estado === 'error' && p.old.estado !== 'error') avisar(`No se pudo (Alción lo reintenta solo) · ${nombreNegocio(p.new.negocio)}`, p.new.titulo || tituloCorto(p.new.texto), null, dest);
      }
      refrescar();
    }).subscribe();
}
// 2.0.34 (Plataforma: «al corregir una palabra con el subrayado rojo se cierra el teclado»): mientras escribes, la
// pantalla NO se redibuja; se espera a que sueltes el cuadro de texto.
function tecleando() { const a = document.activeElement; return !!(a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(button|checkbox|radio|file)$/.test(a.type)) || a.isContentEditable)); }
document.addEventListener('focusout', () => { if (S.refrescoPendiente) { S.refrescoPendiente = false; setTimeout(refrescar, 300); } });
let tRefresco; function refrescar() { clearTimeout(tRefresco); tRefresco = setTimeout(() => { insignia(); if (Guia.ocupada()) { tRefresco = setTimeout(refrescar, 2500); return; } if (tecleando() || $('.dialogo-respuesta[open]')) { S.refrescoPendiente = true; return; } if (S.vista === 'conversaciones') vConversaciones(); else if (S.vista === 'calendario') vCalendario(); else if (S.vista === 'ordenes' && $('#o-lista')) pintarOrdenes(); else if (S.vista === 'ordenes' && $('#o-chat')) pintarChat(false); else if (S.vista === 'inicio' && $('#i-espera')) pintarInicio(); else if (S.vista === 'bandeja' && $('#b-lista')) vBandeja(); }, 600); }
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
  const dlg = $('#d-compartir'); let elegido = S.negocio, ocupado = false;
  const subidos = new Set();   // 2.0.40: en un reintento no se sube dos veces lo que ya subió
  const que = [d.texto ? d.texto.slice(0, 200) : '', ...(d.archivos || []).map(a => a.nombre)].filter(Boolean).join(' · ');
  $('#c-que').textContent = que || 'Contenido compartido';
  $('#c-clientes').innerHTML = S.negocios.map(n => `<button class="ghost${n.id === elegido ? ' on' : ''}" data-cli="${h(n.id)}">${h(n.nombre)}</button>`).join('');
  document.querySelectorAll('[data-cli]').forEach(b => b.onclick = () => { if (ocupado) return; elegido = b.dataset.cli; subidos.clear(); document.querySelectorAll('[data-cli]').forEach(x => x.classList.toggle('on', x === b)); });
  $('#c-nota').value = ''; $('#c-competidora').checked = false;
  // 2.0.40 (arreglo 6): primero el permiso; después cada paso se comprueba y el aviso dice lo que de verdad pasó.
  // Si algo no se subió, el diálogo queda abierto para reintentar (sin volver a subir lo que ya subió).
  // Revisión Codex (T2): el cliente se fija al empezar y sus botones se apagan mientras sube; si no, tocar otro
  // cliente a mitad de camino mandaba el resto de los archivos y la orden a ese otro cliente.
  const apagar = v => { ocupado = v; $('#c-guardar').disabled = $('#c-analizar').disabled = v;
                        document.querySelectorAll('[data-cli]').forEach(x => { x.disabled = v; }); };
  const guardar = async analizar => {
    if (ocupado) return;
    const destino = elegido, cliente = nombreNegocio(destino);
    if (!puede('subir', destino)) return toast(`Para guardar material necesitas el permiso «Subir material» en ${cliente}.`);
    if (analizar && !puede('ordenar', destino)) return toast(`Para que Alción lo analice necesitas el permiso «Pedir cosas a Alción» en ${cliente}. Puedes guardarlo sin análisis.`);
    apagar(true);
    try {
      const nota = ($('#c-nota').value.trim() + ($('#c-competidora').checked ? ' [COMPETIDOR]' : '')).trim();
      const notaCompleta = [d.texto, nota].filter(Boolean).join('\n\nNota: ');
      let ok = true;
      for (const a of d.archivos || []) {
        if (subidos.has(a.ruta)) continue;
        const blob = await (await fetch(CAP.convertFileSrc(a.ruta))).blob();
        if (await subirMaterial(new File([blob], a.nombre, { type: a.tipo || blob.type }), a.nombre, notaCompleta, destino)) subidos.add(a.ruta); else ok = false;
      }
      if (d.texto && !(d.archivos || []).length && !subidos.has('texto')) {
        const txt = new File([`Compartido desde el teléfono (${new Date().toLocaleString('es')})\n\n${d.texto}\n${nota ? '\nNota: ' + nota + '\n' : ''}`], 'compartido.txt', { type: 'text/plain' });
        if (await subirMaterial(txt, 'compartido-' + Date.now() + '.txt', notaCompleta, destino)) subidos.add('texto'); else ok = false;
      }
      if (!ok) return;   // subirMaterial ya dijo qué no se subió
      if (analizar) {
        const { data, error } = await sb.from('ordenes').insert({ negocio: destino, origen: 'texto', creado_por: S.usuario.id,
          titulo: ('Analizar lo compartido: ' + (que || 'contenido')).slice(0, 120),
          texto: `Te compartí desde el teléfono: ${que}${nota ? '. Nota: ' + nota : ''}. Está en la carpeta del cliente (MATERIAL-DESDE-TELEFONO). Analízalo para este negocio: qué es, por qué funciona (gancho, ritmo, formato, sonido) y cómo lo usaríamos con nuestra voz. Guárdalo como referencia.`.slice(0, 4000) }).select('id').single();
        if (error || !data) { toast('Se guardó, pero el análisis no se pidió. ' + errorNube(error)); dlg.close(); return; }
      }
      toast(analizar ? 'Guardado: Alción lo analiza. Lo ves en Órdenes.' : `Guardado en la carpeta de ${cliente}.`);
      dlg.close();
    } catch (e) { toast('No se pudo guardar: ' + errorNube(e)); }
    finally { apagar(false); }
  };
  $('#c-guardar').onclick = () => guardar(false);
  $('#c-analizar').onclick = () => guardar(true);
  $('#c-cancelar').onclick = () => dlg.close();
  if (!dlg.open) dlg.showModal();
}

// ---------- 2.0.40 (sección 4, tiempo 2, punto 7): ¿la nube y esta app tienen la misma versión? ----------
// La misma regla que nube.aviso_esquema en la computadora; cge_2040_lote1.sql (tiempo 2) deja la nube en esta versión.
const ESQUEMA_ESPERADO = '2.0.40';
function versionNum(v) { const p = String(v == null ? '' : v).trim().split('.').map(Number); return p.some(x => !Number.isInteger(x)) ? [0] : p; }
function versionMenor(a, b) {
  const x = versionNum(a), y = versionNum(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0; }
  return false;
}
function avisoEsquema(fila, versionApp, esperado = ESQUEMA_ESPERADO) {
  if (!fila) return `La nube es anterior a la ${esperado} y esta app la necesita. Falta actualizar la nube: hasta entonces, algunas funciones nuevas no van a andar.`;
  const nube = String(fila.version || ''), minima = String(fila.app_minima || '');
  if (minima && versionMenor(versionApp, minima)) return `Esta app es la ${versionApp} y la nube ya pide la ${minima} o más nueva. Actualízala antes de seguir: con una versión vieja, algunas cosas pueden quedar a medias.`;
  if (versionMenor(nube, esperado)) return `La nube está en la ${nube || 'versión anterior'} y esta app espera la ${esperado}. Falta actualizar la nube: hasta entonces, algunas funciones nuevas no van a andar.`;
  return '';
}
async function revisarEsquema() {
  try {
    const { data, error } = await sb.from('esquema_version').select('version,app_minima').limit(1);
    if (error) {
      if (!/PGRST205|42P01|esquema_version/.test(`${error.code || ''} ${error.message || ''}`)) return;   // sin red: no se sabe
      S.avisoEsquema = avisoEsquema(null, GUIA_VERSION);
    } else S.avisoEsquema = avisoEsquema((data || [])[0] || null, GUIA_VERSION);
  } catch (e) { return; }
  mostrarBannerEsquema();
}
function mostrarBannerEsquema() {
  let b = $('#banner-esquema');
  if (!S.avisoEsquema) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'banner-esquema'; b.className = 'card'; b.style.margin = '10px 12px 0'; $('#estado-laptop').parentElement.after(b); }
  b.innerHTML = `<div class="tit">Versión de la nube</div><div class="peq muted">${h(S.avisoEsquema)}</div>`;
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
    if (error) return toast('No se pudo preparar la descarga: ' + errorNube(error));
    if (P.Browser) await P.Browser.open({ url: data.signedUrl }); else window.open(data.signedUrl, '_system');
  };
}

// ---------- Botón atrás y vuelta a la app ----------
if (P.App) {
  P.App.addListener('backButton', () => {
    const d = document.querySelector('dialog[open]'); if (d) return d.close();
    if (S.vista === 'conversaciones' && S.conversacion) { S.conversacion = null; return vConversaciones(); }
    if ($('#d-clientes')?.open) return $('#d-clientes').close();
    if (S.vista === 'ordenes' && S.chat) return cerrarChat();
    if (S.vista !== 'ordenes') return mostrar('ordenes'); P.App.minimizeApp();
  });
  P.App.addListener('pause', () => { S.enFondo = true; });
  P.App.addListener('resume', () => { S.enFondo = false; if (S.usuario) { estadoLaptop(); insignia(); revisarVersion(); revisarEsquema(); limpiarAvisos(); if (S.negociosFallo) reintentarNegocios(); if (![...document.querySelectorAll('#vista textarea, #vista input')].some(escribiendo)) mostrar(S.vista); } });
}
// 2.1 (E4): «Abrir Alción» (la página del enlace del correo, en Android) abre alcion://acceso?access_token=…: la sesión
// entra a la app instalada. Al arrancar la trae getLaunchUrl; con la app abierta, appUrlOpen. Cada enlace sirve una vez.
function enlaceNativo(url) {
  url = String(url || '');
  if (!/^alcion:\/\/acceso/i.test(url) || url === enlaceUsado) return null;
  enlaceUsado = url;
  return sesionDelEnlace((url.split('?')[1] || '').split('#')[0]);
}
if (NATIVO && P.App) {
  if (P.App.getLaunchUrl) enlaceListo = Promise.race([P.App.getLaunchUrl(), new Promise(r => setTimeout(r, 1500))])
    .then(r => { const t = enlaceNativo(r && r.url); return t ? ponerSesionDelEnlace(t) : null; }).catch(() => null);
  P.App.addListener('appUrlOpen', async e => {
    const t = enlaceNativo(e && e.url); if (!t) return;
    const s = await ponerSesionDelEnlace(t); if (!s) return;
    if (S.usuario) { if (S.usuario.id !== s.user.id) location.reload(); return; }
    if (arrancado) { $('#entrar').hidden = true; abrir(s.user); }      // si no, iniciar() la encuentra y entra
  });
}
if ('serviceWorker' in navigator && !NATIVO && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
iniciar();
