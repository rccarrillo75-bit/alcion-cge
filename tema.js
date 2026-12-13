// CGE 2.0.40 (5.3) · Tema del teléfono: «Del sistema», «Claro» u «Oscuro», como en la computadora.
// Se carga en <head> antes de pintar, para que no destelle el tema equivocado. Lo elegido queda en este teléfono.
// 2.1 (E1): «Movimiento» (transiciones, aurora y brillos) encendido por defecto, aunque el sistema pida menos movimiento
// (pedido de Raúl: la laptop tiene las animaciones de Windows apagadas). Apagado pone html.sin-mov y diseno.css lo quieta todo.
(function () {
  var CLAVE = 'cge-tema', CLAVE_MOV = 'cge-movimiento', claro = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function elegido() { try { var t = localStorage.getItem(CLAVE); return t === 'claro' || t === 'oscuro' ? t : 'sistema'; } catch (e) { return 'sistema'; } }
  function aplicar() { var t = elegido(); document.documentElement.dataset.theme = t === 'sistema' ? (claro && claro.matches ? 'claro' : 'oscuro') : t; }
  function poner(t) { try { if (t === 'claro' || t === 'oscuro') localStorage.setItem(CLAVE, t); else localStorage.removeItem(CLAVE); } catch (e) { } aplicar(); }
  function movimiento() { try { return localStorage.getItem(CLAVE_MOV) !== 'no'; } catch (e) { return true; } }
  function aplicarMov() { var cl = document.documentElement.classList; if (cl) cl.toggle('sin-mov', !movimiento()); }
  function ponerMovimiento(si) { try { if (si) localStorage.removeItem(CLAVE_MOV); else localStorage.setItem(CLAVE_MOV, 'no'); } catch (e) { } aplicarMov(); }
  if (claro) { if (claro.addEventListener) claro.addEventListener('change', aplicar); else if (claro.addListener) claro.addListener(aplicar); }
  aplicar(); aplicarMov();
  window.Tema = { elegido: elegido, poner: poner, aplicar: aplicar, movimiento: movimiento, ponerMovimiento: ponerMovimiento };
})();
