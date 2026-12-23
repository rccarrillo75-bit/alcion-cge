// 2.1.8 · Datos de la nube (Supabase, plan gratis: 5 GB al mes). El 18-dic bloqueó a CGE por pasarse del tope, y lo que más
// pesaba eran los videos: cada vez que se abría uno, el teléfono lo bajaba entero otra vez.
// 1) El enlace de cada archivo se recuerda 6 días, así el teléfono reconoce el video y no lo baja de nuevo.
// 2) Si el video está en Cloudflare R2 (url_r2), se abre de ahí y no gasta.
// 3) Este teléfono cuenta lo que baja: avisa al 50 % de su parte (2,5 GB) y al 80 % deja de bajar videos de Supabase.
const Consumo = (() => {
  const PARTE = 2.5e9, AVISO = .5, FRENO = .8, DIA = 864e5, R2 = new Map();
  const leer = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
  const poner = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const mes = () => new Date().toISOString().slice(0, 7);
  const datos = () => { const d = leer('cge-consumo'); return d.mes === mes() ? d : { mes: mes(), bytes: 0, vistos: {} }; };
  const parte = () => (datos().bytes || 0) / PARTE;
  const deR2 = a => (a && a.url_r2 && Date.parse(a.r2_vence || '') > Date.now() + 6e4) ? a.url_r2 : '';
  return {
    parte, frenado: () => parte() >= FRENO, deR2, recordar: a => { const u = deR2(a); if (u) R2.set(a.ruta, a); return u; },
    sumar(n) { // devuelve el aviso que toca, o ''
      const d = datos(), antes = d.bytes / PARTE; d.bytes += n || 0; poner('cge-consumo', d); const p = d.bytes / PARTE;
      const gb = (d.bytes / 1e9).toFixed(1).replace('.', ',');
      if (antes < FRENO && p >= FRENO) return `Este teléfono ya usó ${gb} de sus 2,5 GB del mes en la nube. Hasta que se renueve, los videos se miran en la computadora.`;
      if (antes < AVISO && p >= AVISO) return `Este teléfono ya usó ${gb} de sus 2,5 GB del mes en la nube.`;
      return '';
    },
    video(ruta, tamano) { // se cuenta una vez por semana: después sale de la memoria del teléfono
      if (R2.has(ruta)) return '';
      const d = datos(); d.vistos = d.vistos || {};
      if (Date.now() - (d.vistos[ruta] || 0) < 6 * DIA) return '';
      d.vistos[ruta] = Date.now(); poner('cge-consumo', d); return this.sumar(+tamano || 8e6);
    },
    async enlace(sb, ruta) {
      const u = deR2(R2.get(ruta)); if (u) return u;
      return (await this.enlaces(sb, [ruta]))[ruta] || '';
    },
    async enlaces(sb, rutas) {
      const g = leer('cge-enlaces'), ahora = Date.now(), salida = {};
      for (const k of Object.keys(g)) if (g[k][1] < ahora) delete g[k];
      const faltan = [...new Set(rutas)].filter(r => r && !g[r]);
      if (faltan.length) {
        let data = [];       // sin red: la pantalla se dibuja igual y el video dice que no se pudo abrir
        try { ({ data } = await sb.storage.from('vistas').createSignedUrls(faltan, 7 * 86400)); } catch (e) { }
        (data || []).forEach(d => { if (d && d.signedUrl) g[d.path] = [d.signedUrl, ahora + 6 * DIA]; });
        poner('cge-enlaces', g);
      }
      for (const r of rutas) if (g[r]) salida[r] = g[r][0];
      return salida;
    },
    olvidar(ruta) { const g = leer('cge-enlaces'); delete g[ruta]; poner('cge-enlaces', g); R2.delete(ruta); },
    olvidarTodo: () => { try { localStorage.removeItem('cge-enlaces'); } catch (e) { } R2.clear(); }
  };
})();
if (typeof module !== 'undefined') module.exports = Consumo;
