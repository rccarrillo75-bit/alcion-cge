// CGE 2.0.40 (5.3) · Tema del teléfono: «Del sistema», «Claro» u «Oscuro», como en la computadora.
// Se carga en <head> antes de pintar, para que no destelle el tema equivocado. Lo elegido queda en este teléfono.
(function () {
  var CLAVE = 'cge-tema', claro = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function elegido() { try { var t = localStorage.getItem(CLAVE); return t === 'claro' || t === 'oscuro' ? t : 'sistema'; } catch (e) { return 'sistema'; } }
  function aplicar() { var t = elegido(); document.documentElement.dataset.theme = t === 'sistema' ? (claro && claro.matches ? 'claro' : 'oscuro') : t; }
  function poner(t) { try { if (t === 'claro' || t === 'oscuro') localStorage.setItem(CLAVE, t); else localStorage.removeItem(CLAVE); } catch (e) { } aplicar(); }
  if (claro) { if (claro.addEventListener) claro.addEventListener('change', aplicar); else if (claro.addListener) claro.addListener(aplicar); }
  aplicar();
  window.Tema = { elegido: elegido, poner: poner, aplicar: aplicar };
})();
