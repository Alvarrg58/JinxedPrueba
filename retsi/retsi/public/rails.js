// Lateral de la partida: Oscar en 3D posando a la derecha. No influye en la partida.
import { sfx } from './sfx.js';
import * as fx from './fx.js';

// ---------- Oscar ----------
// Primero se ve una imagen ya renderizada de Oscar (12 KB), que se balancea solo con CSS.
// Si el dispositivo tiene aceleración gráfica y pantalla grande, se cambia por el modelo 3D
// (three.js va en un paquete aparte que solo se descarga entonces). En móviles y en equipos
// sin GPU se queda la imagen: se ve igual de bien y no gasta batería.
function hayGpu() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const nombre = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|software|basic render/i.test(nombre);
  } catch { return false; }
}

function montarOscarLateral(raiz) {
  const escenario = document.createElement('div');
  escenario.className = 'oscar';
  const img = new Image();
  img.className = 'oscar-img';
  img.src = '/models/oscar.webp';
  img.alt = 'Oscar posando';
  img.decoding = 'async';
  img.draggable = false;
  escenario.append(img);
  const nombre = document.createElement('div');
  nombre.className = 'oscar-name';
  nombre.textContent = 'Oscar';
  raiz.append(escenario, nombre);

  let modelo = null;
  const alPulsar = () => {
    sfx.whoosh();
    setTimeout(() => sfx.valid(3), 150);
    const r = escenario.getBoundingClientRect();
    fx.burst({ x: r.left + r.width / 2, y: r.top + r.height * 0.3 }, { color: ['#ffc43d', '#ff6b81', '#fff'], n: 18, fuerza: 1.2, forma: 'star' });
  };
  const hypeImagen = (fuerte = false) => fx.bump(img, fuerte ? 'oscar-spin-big' : 'oscar-spin');
  img.addEventListener('click', () => { hypeImagen(true); alPulsar(); });

  const usar3D = !matchMedia('(max-width: 600px), (prefers-reduced-motion: reduce)').matches && hayGpu();
  if (usar3D) {
    const libre = window.requestIdleCallback || (fn => setTimeout(fn, 200));
    const mirar = setInterval(() => {
      if (!raiz.getClientRects().length) return;
      clearInterval(mirar);
      libre(() => import('./oscar3d.bundle.js').then(m => {
        modelo = m.montarOscar(escenario, { alPulsar });
      }).catch(() => {}), { timeout: 2000 });
    }, 500);
  }
  return {
    hype(fuerte = false) {
      if (modelo && escenario.classList.contains('loaded')) modelo.hype(fuerte);
      else hypeImagen(fuerte);
    },
  };
}

// ---------- montaje ----------
export function montarLaterales() {
  const der = document.createElement('aside');
  der.className = 'rail rail-right';
  der.setAttribute('aria-label', 'Oscar');
  document.body.append(der);
  return montarOscarLateral(der);
}
