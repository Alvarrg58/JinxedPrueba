// Efectos visuales: ondas en botones, partículas, textos flotantes, destellos, temblor, confeti y contadores.
export const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const COLORES_RAREZA = ['#b0b7c3', '#4cd07d', '#4aa8ff', '#b36bff', '#ffc43d'];

let capa = null;
function overlay() {
  if (!capa) {
    capa = document.createElement('div');
    capa.className = 'fx-layer';
    document.body.append(capa);
  }
  return capa;
}

// Onda al pulsar un botón.
export function ripple(boton, ev) {
  const r = boton.getBoundingClientRect();
  const d = Math.max(r.width, r.height) * 2;
  const s = document.createElement('span');
  s.className = 'ripple';
  s.style.width = s.style.height = `${d}px`;
  s.style.left = `${(ev.clientX ?? r.left + r.width / 2) - r.left - d / 2}px`;
  s.style.top = `${(ev.clientY ?? r.top + r.height / 2) - r.top - d / 2}px`;
  boton.append(s);
  setTimeout(() => s.remove(), 600);
}

// Explosión de partículas desde un punto (o desde el centro de un elemento).
let particulasVivas = 0;
const MAX_PARTICULAS = 90;
export function burst(origen, { color = '#ffd54a', n = 14, fuerza = 1, forma = 'dot' } = {}) {
  if (reducido()) return;
  n = Math.min(n, MAX_PARTICULAS - particulasVivas);
  if (n <= 0) return;
  particulasVivas += n;
  setTimeout(() => { particulasVivas -= n; }, 1000);
  const { x, y } = punto(origen);
  const cap = overlay();
  const colores = Array.isArray(color) ? color : [color];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('span');
    p.className = `particle ${forma}`;
    const ang = (Math.PI * 2 * i) / n + Math.random() * 0.6;
    const dist = (40 + Math.random() * 60) * fuerza;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = colores[i % colores.length];
    p.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(ang) * dist - 20 * fuerza}px`);
    p.style.setProperty('--s', (0.6 + Math.random() * 0.9).toFixed(2));
    p.style.animationDuration = `${500 + Math.random() * 400}ms`;
    cap.append(p);
    setTimeout(() => p.remove(), 1000);
  }
}

// Texto que sube y se desvanece («+3000», «¡Jinx!»…).
export function floatText(origen, texto, { color = '#fff', grande = false } = {}) {
  const { x, y } = punto(origen);
  const el = document.createElement('span');
  el.className = `float-text${grande ? ' big' : ''}`;
  el.textContent = texto;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.color = color;
  overlay().append(el);
  setTimeout(() => el.remove(), 1300);
}

// Destello de color sobre toda la pantalla.
export function flash(color = '#ffc43d', fuerza = 0.35) {
  if (reducido()) return;
  const el = document.createElement('div');
  el.className = 'flash';
  el.style.background = `radial-gradient(circle at 50% 40%, ${color}, transparent 70%)`;
  el.style.setProperty('--o', fuerza);
  overlay().append(el);
  setTimeout(() => el.remove(), 700);
}

// Temblor de pantalla.
export function shake(el = document.getElementById('app'), fuerte = false) {
  if (reducido()) return;
  reiniciarClase(el, fuerte ? 'screen-shake-strong' : 'screen-shake', ['screen-shake', 'screen-shake-strong']);
}

// Vuelve a lanzar una animación CSS sin forzar un recálculo del diseño (nada de offsetWidth).
function reiniciarClase(el, clase, quitar = [clase]) {
  el.classList.remove(...quitar);
  requestAnimationFrame(() => {
    el.classList.add(clase);
    const fin = e => { if (e.target === el || !el.contains(e.target)) { el.classList.remove(clase); el.removeEventListener('animationend', fin); } };
    el.addEventListener('animationend', fin);
  });
}

// Rebote breve de un elemento.
export function bump(el, clase = 'bump') {
  if (el) reiniciarClase(el, clase);
}

// Número que sube poco a poco hasta su valor (marcadores).
export function countUp(el, desde, hasta, ms = 900, alTic, { prefijo = '', sufijo = '' } = {}) {
  const ini = performance.now();
  const fmt = n => prefijo + Math.round(n).toLocaleString('es-ES') + sufijo;
  let tics = 0;
  if (reducido() || desde === hasta) { el.textContent = fmt(hasta); return; }
  const paso = ahora => {
    const k = Math.min(1, (ahora - ini) / ms);
    const e = 1 - (1 - k) ** 3;
    el.textContent = fmt(desde + (hasta - desde) * e);
    const t = Math.floor(k * 12);
    if (t > tics) { tics = t; alTic?.(t); }
    if (k < 1 && el.isConnected) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

// Confeti con canvas.
export function confetti({ duracion = 4000, cantidad = 180 } = {}) {
  if (reducido()) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = innerWidth * dpr;
  c.height = innerHeight * dpr;
  overlay().append(c);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  const colores = ['#ffc43d', '#ff6b81', '#4aa8ff', '#3ddc97', '#b36bff', '#ffffff'];
  const ps = Array.from({ length: cantidad }, (_, i) => {
    const izq = i % 2 === 0;
    return {
      x: izq ? -10 : innerWidth + 10,
      y: innerHeight * (0.55 + Math.random() * 0.3),
      vx: (izq ? 1 : -1) * (6 + Math.random() * 9),
      vy: -(10 + Math.random() * 10),
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 10,
      c: colores[i % colores.length],
    };
  });
  const ini = performance.now();
  const frame = ahora => {
    const t = ahora - ini;
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) {
      p.vy += 0.35;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.r);
      g.globalAlpha = Math.max(0, 1 - Math.max(0, t - duracion + 800) / 800);
      g.fillStyle = p.c;
      g.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1);
      g.restore();
    }
    if (t < duracion) requestAnimationFrame(frame);
    else c.remove();
  };
  requestAnimationFrame(frame);
}

export const colorRareza = r => COLORES_RAREZA[r] ?? '#fff';

function punto(origen) {
  if (origen && typeof origen.x === 'number') return origen;
  const r = origen.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

// Anuncio grande en el centro de la pantalla («¡10 RESPUESTAS!», «¡YA!»…).
// Los anuncios se ponen en cola para que no se pisen unos a otros.
let colaHasta = 0;
export function announce(texto, opciones = {}) {
  const ahora = performance.now();
  const espera = Math.max(0, colaHasta - ahora);
  colaHasta = ahora + espera + 700;
  if (espera > 2500) return; // si hay demasiados en cola, se descarta
  setTimeout(() => mostrarAnuncio(texto, opciones), espera);
}
// Zona donde colocar los anuncios sin tapar la barra de escribir: el hueco libre más grande
// por encima o por debajo de ella. Fuera de la ronda, un poco por encima del centro.
export function zonaLibre() {
  const vh = window.visualViewport?.height ?? innerHeight;
  const form = document.querySelector('.answer-form');
  if (!form) return { y: vh * 0.4, alto: vh * 0.5 };
  const cabecera = document.querySelector('.top')?.getBoundingClientRect().bottom ?? 60;
  const r = form.getBoundingClientRect();
  const arriba = { y: (cabecera + r.top) / 2, alto: r.top - cabecera };
  const desde = r.bottom + 40; // deja sitio a la línea de «✓ respuesta»
  const abajo = { y: desde + Math.min(vh - desde, 320) / 2, alto: vh - desde };
  return abajo.alto >= arriba.alto ? abajo : arriba;
}

let anuncioActual = null;
function mostrarAnuncio(texto, { color = '#ffc43d', sub = '' } = {}) {
  if (anuncioActual?.isConnected) {
    const viejo = anuncioActual;
    viejo.classList.add('leaving');
    setTimeout(() => viejo.remove(), 160);
  }
  const el = document.createElement('div');
  anuncioActual = el;
  const zona = zonaLibre();
  el.style.top = `${zona.y}px`;
  if (zona.alto < 170) el.classList.add('compact');
  el.className = 'announce';
  el.style.setProperty('--c', color);
  el.innerHTML = '';
  const t = document.createElement('div');
  t.className = 'announce-text';
  t.textContent = texto;
  el.append(t);
  if (sub) { const s = document.createElement('div'); s.className = 'announce-sub'; s.textContent = sub; el.append(s); }
  overlay().append(el);
  setTimeout(() => el.remove(), 1500);
}

// Golpe con onda expansiva (inicio de ronda).
export function slam(texto = '¡YA!') {
  const cap = overlay();
  if (!reducido()) {
    for (let i = 0; i < 2; i++) {
      const r = document.createElement('div');
      r.className = 'shockwave';
      r.style.top = `${zonaLibre().y}px`;
      r.style.animationDelay = `${i * 120}ms`;
      cap.append(r);
      setTimeout(() => r.remove(), 900);
    }
  }
  announce(texto, { color: '#ffc43d' });
  shake(undefined, true);
}
