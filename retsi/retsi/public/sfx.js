// Efectos de sonido sintetizados con Web Audio: no hay archivos de audio que descargar ni licencias.
// Cada función crea sus osciladores al momento; todo pasa por un compresor para que nada sature.

const PREF = 'nj:sonido';
let ctx = null;
let master = null;
let noiseBuf = null;
let volumen = 0.8;
let silencio = false;
try {
  const g = JSON.parse(localStorage.getItem(PREF) || '{}');
  if (typeof g.volumen === 'number') volumen = g.volumen;
  silencio = !!g.silencio;
} catch {}

function guardar() {
  try { localStorage.setItem(PREF, JSON.stringify({ volumen, silencio })); } catch {}
}

// Los navegadores solo dejan sonar audio tras un gesto del usuario: se crea en el primer clic o tecla.
function asegurar() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    master = ctx.createGain();
    master.gain.value = silencio ? 0 : volumen;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, asegurar, { capture: true, passive: true }));

const listo = () => ctx && ctx.state === 'running' && !silencio;
const rnd = (a, b) => a + Math.random() * (b - a);
const nota = n => 440 * 2 ** ((n - 69) / 12); // número MIDI → Hz

// Envolvente rápida: ataque corto y caída exponencial.
function env(g, t, pico, ataque, caida) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(pico, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ataque + caida);
}

function osc(tipo, freq, t, dur, pico, destino = master, { ataque = 0.005, glide = null, detune = 0 } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
  o.detune.value = detune;
  env(g, t, pico, ataque, dur);
  o.connect(g).connect(destino);
  o.start(t);
  o.stop(t + ataque + dur + 0.05);
  return o;
}

function ruido(t, dur, pico, { tipo = 'bandpass', freq = 3000, q = 1, hasta = null, ataque = 0.002 } = {}) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  s.playbackRate.value = rnd(0.9, 1.1);
  const f = ctx.createBiquadFilter();
  f.type = tipo;
  f.frequency.setValueAtTime(freq, t);
  if (hasta) f.frequency.exponentialRampToValueAtTime(hasta, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t, pico, ataque, dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, rnd(0, 0.5));
  s.stop(t + ataque + dur + 0.05);
}

// Campanita con brillo: fundamental + armónico suave.
function campana(freq, t, dur, pico) {
  osc('sine', freq, t, dur, pico);
  osc('triangle', freq * 2, t, dur * 0.6, pico * 0.35);
  osc('sine', freq * 3.01, t, dur * 0.3, pico * 0.12);
}

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];

export const sfx = {
  get muted() { return silencio; },
  get volume() { return volumen; },
  setMuted(v) {
    silencio = v;
    guardar();
    if (master) master.gain.setTargetAtTime(v ? 0 : volumen, ctx.currentTime, 0.02);
  },
  setVolume(v) {
    volumen = Math.max(0, Math.min(1, v));
    guardar();
    if (master && !silencio) master.gain.setTargetAtTime(volumen, ctx.currentTime, 0.02);
  },

  // Tecla mecánica: clac agudo + golpe grave, con variación para que no suene a máquina.
  key(tipo = 'normal') {
    if (!listo()) return;
    const t = ctx.currentTime;
    if (tipo === 'space' || tipo === 'enter') {
      ruido(t, 0.05, 0.5, { freq: rnd(1400, 1800), q: 1.2 });
      osc('sine', rnd(110, 130), t, 0.07, 0.5, master, { glide: 70 });
      ruido(t + 0.035, 0.03, 0.18, { freq: 2600, q: 2 });
      return;
    }
    const f = tipo === 'back' ? rnd(2000, 2400) : rnd(2900, 4200);
    ruido(t, 0.022, 0.55, { freq: f, q: 2.2 });
    osc('sine', rnd(170, 230), t, 0.035, 0.32, master, { glide: 110 });
    ruido(t + rnd(0.028, 0.04), 0.018, 0.14, { freq: f * 0.8, q: 3 }); // retorno de la tecla
  },

  // Botón: «pop» redondo.
  click() {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('sine', 720, t, 0.09, 0.45, master, { glide: 320 });
    ruido(t, 0.015, 0.2, { freq: 5000, q: 1 });
  },
  hover() {
    if (!listo()) return;
    osc('sine', 1300, ctx.currentTime, 0.03, 0.05);
  },
  select() {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('triangle', nota(76), t, 0.06, 0.25);
    osc('triangle', nota(83), t + 0.05, 0.08, 0.22);
  },

  // Respuesta válida: más notas y más brillo cuanto más rara. El combo sube el tono.
  valid(rareza = 0, combo = 0) {
    if (!listo()) return;
    const t = ctx.currentTime;
    const base = 72 + Math.min(combo, 10); // sube un semitono por respuesta seguida
    const notas = [[0], [0, 7], [0, 4, 7], [0, 4, 7, 12], [0, 4, 7, 12, 16, 19, 24]][rareza];
    const paso = rareza >= 4 ? 0.055 : 0.065;
    notas.forEach((n, i) => campana(nota(base + n), t + i * paso, 0.35 + rareza * 0.08, 0.32 - i * 0.015));
    ruido(t, 0.03, 0.15, { freq: 6000, q: 0.8 });
    if (rareza >= 3) {
      // brillo: chispas agudas aleatorias
      for (let i = 0; i < 6 + rareza * 3; i++) osc('sine', rnd(2500, 6000), t + 0.1 + i * 0.035, 0.08, 0.05);
      osc('sine', nota(base - 24), t, 0.5, 0.35, master, { glide: nota(base - 12) });
    }
    if (rareza === 4) {
      ruido(t, 0.6, 0.18, { tipo: 'highpass', freq: 3000, hasta: 9000, ataque: 0.05 });
      osc('sawtooth', nota(base - 12), t + 0.3, 0.6, 0.06);
    }
  },
  invalid() {
    if (!listo()) return;
    const t = ctx.currentTime;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 600;
    f.connect(master);
    osc('square', 150, t, 0.16, 0.22, f, { glide: 85 });
    osc('sine', 75, t, 0.18, 0.35, master);
  },
  repeated() {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('triangle', 420, t, 0.06, 0.25);
    osc('triangle', 420, t + 0.09, 0.06, 0.2);
  },
  // Otro jugador ha acertado una: tic muy suave, como un rival tecleando.
  rival() {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('sine', rnd(900, 1200), t, 0.04, 0.06);
  },
  done() {
    if (!listo()) return;
    const t = ctx.currentTime;
    campana(nota(79), t, 0.2, 0.25);
    campana(nota(84), t + 0.09, 0.3, 0.25);
  },

  // Cuenta atrás 3, 2, 1… ¡YA!
  count(n) {
    if (!listo()) return;
    const t = ctx.currentTime;
    if (n > 0) {
      osc('square', nota(69), t, 0.12, 0.12);
      osc('sine', nota(69), t, 0.25, 0.3);
    } else {
      [0, 4, 7, 12].forEach(k => osc('sawtooth', nota(81 + k), t, 0.5, 0.06));
      osc('sine', nota(93), t, 0.6, 0.3);
      ruido(t, 0.4, 0.25, { tipo: 'highpass', freq: 2000, hasta: 8000 });
    }
  },
  // Reloj en los últimos segundos.
  tick(urgente = false) {
    if (!listo()) return;
    const t = ctx.currentTime;
    ruido(t, 0.02, urgente ? 0.45 : 0.3, { freq: urgente ? 2600 : 1800, q: 6 });
    osc('sine', urgente ? 1050 : 800, t, 0.04, urgente ? 0.2 : 0.12);
  },
  timeUp() {
    if (!listo()) return;
    const t = ctx.currentTime;
    [79, 76, 72, 67].forEach((n, i) => osc('triangle', nota(n), t + i * 0.08, 0.25, 0.25));
    osc('sine', 98, t, 0.6, 0.4, master, { glide: 55 });
  },
  // Transición entre pantallas.
  whoosh(sube = true) {
    if (!listo()) return;
    const t = ctx.currentTime;
    ruido(t, 0.45, 0.4, { tipo: 'bandpass', freq: sube ? 300 : 4000, hasta: sube ? 4000 : 300, q: 1.4, ataque: 0.12 });
  },
  // Chip que aparece en los resultados: escala ascendente.
  pop(i = 0) {
    if (!listo()) return;
    const t = ctx.currentTime;
    const n = 67 + PENTA[Math.min(i, PENTA.length - 1)];
    osc('sine', nota(n), t, 0.12, 0.22, master, { glide: nota(n) * 1.02 });
    osc('triangle', nota(n + 12), t, 0.05, 0.08);
  },
  // ¡Jinx!: «boing» que baja y rebota.
  jinx() {
    if (!listo()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(180, t + 0.35);
    lfo.frequency.value = 18; lg.gain.value = 25;
    lfo.connect(lg).connect(o.frequency);
    env(g, t, 0.3, 0.01, 0.4);
    o.connect(g).connect(master);
    o.start(t); lfo.start(t); o.stop(t + 0.5); lfo.stop(t + 0.5);
  },
  // Contador de puntos subiendo.
  coin(i = 0) {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('square', nota(88 + (i % 5)), t, 0.03, 0.05);
  },
  best() {
    if (!listo()) return;
    const t = ctx.currentTime;
    [[72, 0], [76, 0.1], [79, 0.2], [84, 0.32]].forEach(([n, d]) => {
      osc('sawtooth', nota(n), t + d, 0.3, 0.07, master, { detune: -6 });
      osc('sawtooth', nota(n), t + d, 0.3, 0.07, master, { detune: 6 });
      campana(nota(n + 12), t + d, 0.3, 0.12);
    });
    for (let i = 0; i < 10; i++) osc('sine', rnd(3000, 7000), t + 0.35 + i * 0.03, 0.08, 0.05);
  },
  join() {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('sine', 330, t, 0.15, 0.3, master, { glide: 880 });
    osc('sine', 660, t + 0.06, 0.12, 0.15, master, { glide: 1320 });
  },
  leave() {
    if (!listo()) return;
    osc('sine', 700, ctx.currentTime, 0.2, 0.2, master, { glide: 250 });
  },
  // Redoble antes del podio.
  drumroll(segundos = 2) {
    if (!listo()) return;
    const t = ctx.currentTime;
    const n = Math.floor(segundos * 22);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      ruido(t + i / 22, 0.05, 0.1 + k * 0.3, { freq: 900 + k * 600, q: 0.8 });
    }
  },

  // ---------- v0.4: más sonidos ----------
  // Racha en llamas: barrido ascendente con chispas.
  fire() {
    if (!listo()) return;
    const t = ctx.currentTime;
    ruido(t, 0.5, 0.35, { tipo: 'bandpass', freq: 400, hasta: 3000, q: 0.8, ataque: 0.05 });
    [60, 64, 67, 72, 76].forEach((n, i) => osc('sawtooth', nota(n + 12), t + i * 0.04, 0.18, 0.05));
  },
  // Hito (5, 10, 15… respuestas): golpe + acorde brillante.
  milestone(nivel = 1) {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('sine', 70, t, 0.35, 0.6, master, { glide: 40 });
    ruido(t, 0.25, 0.4, { tipo: 'highpass', freq: 3000, ataque: 0.005 });
    const base = 72 + Math.min(nivel, 4) * 2;
    [0, 4, 7, 12, 16].forEach((k, i) => campana(nota(base + k), t + 0.05 + i * 0.05, 0.5, 0.18));
  },
  // Latido en los últimos segundos.
  heartbeat() {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('sine', 62, t, 0.12, 0.7, master, { glide: 45 });
    osc('sine', 55, t + 0.16, 0.14, 0.55, master, { glide: 40 });
  },
  // ¡YA!: golpe grave con platillo.
  slam() {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('sine', 110, t, 0.5, 0.8, master, { glide: 35 });
    osc('square', 55, t, 0.2, 0.2, master);
    ruido(t, 0.6, 0.45, { tipo: 'highpass', freq: 2500, ataque: 0.003 });
  },
  rankUp() {
    if (!listo()) return;
    const t = ctx.currentTime;
    [72, 76, 79, 84, 88].forEach((n, i) => osc('square', nota(n), t + i * 0.045, 0.09, 0.07));
    campana(nota(96), t + 0.24, 0.4, 0.2);
  },
  rankDown() {
    if (!listo()) return;
    const t = ctx.currentTime;
    [76, 72, 67].forEach((n, i) => osc('triangle', nota(n), t + i * 0.07, 0.12, 0.15));
  },
  // Tragaperras
  lever() {
    if (!listo()) return;
    const t = ctx.currentTime;
    ruido(t, 0.08, 0.5, { freq: 900, q: 2 });
    osc('sine', 300, t, 0.15, 0.3, master, { glide: 120 });
    ruido(t + 0.12, 0.05, 0.35, { freq: 2500, q: 4 });
  },
  reelTick() {
    if (!listo()) return;
    ruido(ctx.currentTime, 0.015, 0.18, { freq: rnd(3000, 4500), q: 8 });
  },
  reelStop(i = 0) {
    if (!listo()) return;
    const t = ctx.currentTime;
    osc('sine', 160 - i * 15, t, 0.1, 0.5, master, { glide: 80 });
    ruido(t, 0.04, 0.4, { freq: 1500, q: 2 });
  },
  coins(n = 8) {
    if (!listo()) return;
    const t = ctx.currentTime;
    for (let i = 0; i < n; i++) {
      const d = t + i * 0.055 + rnd(0, 0.02);
      osc('square', nota(rnd(86, 96) | 0), d, 0.06, 0.06);
      osc('sine', nota(rnd(94, 100) | 0), d + 0.02, 0.08, 0.08);
    }
  },
  jackpot() {
    if (!listo()) return;
    const t = ctx.currentTime;
    const mel = [72, 76, 79, 84, 79, 84, 88, 91];
    mel.forEach((n, i) => { osc('square', nota(n), t + i * 0.09, 0.12, 0.08); campana(nota(n + 12), t + i * 0.09, 0.2, 0.1); });
    this.coins(20);
    ruido(t + 0.7, 0.8, 0.25, { tipo: 'highpass', freq: 5000 });
  },
  // Perro: ladrido corto sintetizado.
  woof() {
    if (!listo()) return;
    const t = ctx.currentTime;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.5; f.connect(master);
    osc('sawtooth', 420, t, 0.12, 0.4, f, { glide: 230 });
    osc('square', 210, t, 0.1, 0.15, f, { glide: 140 });
    ruido(t, 0.08, 0.2, { freq: 1200, q: 1 });
  },
  // Fanfarria del podio.
  fanfare() {
    if (!listo()) return;
    const t = ctx.currentTime;
    const acordes = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [72, 76, 79, 84]];
    const tiempos = [0, 0.22, 0.44, 0.7];
    acordes.forEach((ac, i) => ac.forEach(n => {
      const dur = i === 3 ? 1.4 : 0.22;
      osc('sawtooth', nota(n), t + tiempos[i], dur, 0.05, master, { detune: rnd(-8, 8), ataque: 0.02 });
      osc('square', nota(n), t + tiempos[i], dur, 0.025, master, { ataque: 0.02 });
    }));
    osc('sine', nota(36), t + 0.7, 1.4, 0.4);
    ruido(t + 0.7, 1.2, 0.3, { tipo: 'highpass', freq: 5000, ataque: 0.01 }); // platillo
    for (let i = 0; i < 20; i++) osc('sine', rnd(2500, 7000), t + 0.75 + i * 0.05, 0.1, 0.05);
  },
};
