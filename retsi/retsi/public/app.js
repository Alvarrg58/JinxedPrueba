// Cliente de Retsi. Sin frameworks: un WebSocket, un render por fase, sonidos y efectos.
import { sfx } from './sfx.js';
import * as fx from './fx.js';
import { montarLaterales } from './rails.js';
import { renderAvatar, aleatorio, normalizar, CATEGORIAS, PALETAS } from './avatar.js';

const RAREZAS = ['Común', 'Poco común', 'Rara', 'Épica', 'Primordial'];
const PUNTOS = [1000, 2000, 3000, 5000, 8000];
const COLORES = ['#ff7a59', '#4aa8ff', '#3ddc97', '#b36bff', '#ffc43d', '#ff6b81', '#2ec4b6', '#f78fb3', '#9e7bff', '#7bd389'];
const SESION = 'nj:sesion';
const APODO = 'nj:apodo';
const AVATAR = 'nj:avatar';

const $app = document.getElementById('app');
const $net = document.getElementById('net');
const $roomChip = document.getElementById('room-chip');
const $toast = document.getElementById('toast');
const $mute = document.getElementById('mute');
const $volume = document.getElementById('volume');

let ws = null;
let reintentos = 0;
let pendiente = null;     // mensaje a enviar en cuanto abra la conexión
let estado = null;        // último room_state
let anterior = null;      // el room_state de antes, para detectar cambios (quién entra, quién acierta…)
let offset = 0;           // reloj del servidor − reloj local
let vista = '';           // clave de la pantalla pintada (fase + ronda)
let timers = [];          // temporizadores de la pantalla actual
let cid = 0;

// ---------- utilidades ----------

function h(tag, props = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const hijo of hijos.flat()) {
    if (hijo == null || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return el;
}

const fmt = n => Math.round(n).toLocaleString('es-ES');
const ahora = () => Date.now() + offset;
const yo = () => estado?.players.find(p => p.id === estado.meId);
const soyHost = () => estado && estado.hostId === estado.meId;

function later(fn, ms) { const t = setTimeout(fn, ms); timers.push(t); return t; }
function every(fn, ms) { const t = setInterval(fn, ms); timers.push(t); return t; }
function limpiarTimers() { timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; }

function color(id) {
  let x = 0;
  for (const c of id) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return COLORES[x % COLORES.length];
}

// Cabeza del avatar para listas; si el jugador no tiene avatar, la inicial.
function avatar(p) {
  if (p.avatar) {
    const el = h('span', { class: 'avatar has-svg', style: `background:${color(p.id)}` });
    el.innerHTML = renderAvatar(p.avatar, { vista: 'cabeza', titulo: p.name });
    return el;
  }
  return h('span', { class: 'avatar', style: `background:${color(p.id)}` }, p.name.slice(0, 1).toUpperCase());
}
// Avatar de cuerpo entero.
function cuerpo(av, { clase = '', titulo = '' } = {}) {
  const el = h('div', { class: `body-avatar ${clase}` });
  el.innerHTML = renderAvatar(av, { titulo });
  return el;
}

function leerAvatar() {
  try {
    const a = JSON.parse(localStorage.getItem(AVATAR));
    if (a) return normalizar(a);
  } catch {}
  const nuevo = aleatorio();
  guardarAvatar(nuevo);
  return nuevo;
}
function guardarAvatar(a) { try { localStorage.setItem(AVATAR, JSON.stringify(a)); } catch {} }

function chip(texto, rareza, extra = {}) {
  const clases = ['chip', `r${rareza}`, extra.jinx && 'jinx', extra.best && 'best', extra.pop && 'pop', extra.clase].filter(Boolean).join(' ');
  return h('span', { class: clases, title: extra.title || RAREZAS[rareza], style: extra.style },
    texto, extra.pts != null ? h('span', { class: 'pts' }, extra.pts) : null);
}

function toast(msg, tipo = '') {
  $toast.textContent = msg;
  $toast.className = `toast ${tipo}`;
  $toast.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { $toast.hidden = true; }, 3500);
}

function leerSesion() {
  try { return JSON.parse(localStorage.getItem(SESION)); } catch { return null; }
}
function guardarSesion(s) {
  try { s ? localStorage.setItem(SESION, JSON.stringify(s)) : localStorage.removeItem(SESION); } catch {}
}
function leerApodo() { try { return localStorage.getItem(APODO) || ''; } catch { return ''; } }
function guardarApodo(n) { try { localStorage.setItem(APODO, n); } catch {} }

function codigoDeUrl() {
  const q = new URLSearchParams(location.search).get('sala');
  const m = location.pathname.match(/^\/sala\/([A-Za-z]{5})/);
  return (q || (m && m[1]) || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
}

// ---------- sonido: botón de silencio y volumen ----------

function pintarSonido() {
  $mute.textContent = sfx.muted || sfx.volume === 0 ? '🔇' : sfx.volume < 0.4 ? '🔉' : '🔊';
  $mute.setAttribute('aria-label', sfx.muted ? 'Activar sonido' : 'Silenciar sonido');
  $volume.value = sfx.volume;
}
$mute.addEventListener('click', () => { sfx.setMuted(!sfx.muted); pintarSonido(); if (!sfx.muted) setTimeout(() => sfx.click(), 30); });
$volume.addEventListener('input', () => { sfx.setVolume(Number($volume.value)); if (sfx.muted && sfx.volume > 0) sfx.setMuted(false); pintarSonido(); });
$volume.addEventListener('change', () => sfx.pop(4));
pintarSonido();

// Todos los botones: onda, «pop» y un tic suave al pasar el ratón por encima.
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.btn, .icon-btn');
  if (!b || b.disabled) return;
  fx.ripple(b, e);
  if (b.id !== 'mute') sfx.click();
});
document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return;
  const b = e.target.closest('.btn');
  if (b && !b.disabled && !b.contains(e.relatedTarget)) sfx.hover();
});
document.addEventListener('change', e => { if (e.target.matches('select')) sfx.select(); });

// ---------- conexión ----------

function conectar() {
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  ws = new WebSocket(url);
  $net.className = 'net';
  ws.addEventListener('open', () => {
    reintentos = 0;
    $net.className = 'net on';
    const s = leerSesion();
    if (pendiente) { enviar(pendiente); pendiente = null; }
    else if (s && s.code) enviar({ t: 'join_room', code: s.code, playerId: s.playerId, token: s.token, avatar: leerAvatar() });
  });
  ws.addEventListener('message', ev => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    recibir(msg);
  });
  ws.addEventListener('close', ev => {
    $net.className = 'net off';
    if (ev.code === 4000) { otraPestana(); return; }
    const espera = Math.min(8000, 500 * 2 ** reintentos++);
    setTimeout(conectar, espera);
  });
}

function enviar(msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  else pendiente = msg;
}

function salirAInicio(msg) {
  guardarSesion(null);
  anterior = estado = null;
  history.replaceState(null, '', '/');
  pintar();
  if (msg) toast(msg, 'error');
}

function recibir(msg) {
  switch (msg.t) {
    case 'welcome':
      guardarSesion({ code: msg.code, playerId: msg.playerId, token: msg.token });
      history.replaceState(null, '', `/?sala=${msg.code}`);
      break;
    case 'room_state':
      offset = msg.serverNow - Date.now();
      anterior = estado;
      estado = msg;
      sonidosDeCambios();
      pintar();
      break;
    case 'answer_feedback':
      feedback(msg);
      break;
    case 'error':
      if (msg.code === 'no_room' || msg.code === 'expired') salirAInicio(msg.msg);
      else { toast(msg.msg, 'error'); sfx.invalid(); }
      break;
    case 'kicked':
      salirAInicio('El anfitrión te ha sacado de la sala.');
      break;
    default:
      break;
  }
}

// Sonidos que dependen de lo que cambia entre dos estados: alguien entra o sale, un rival acierta.
let ultimoRival = 0;
function sonidosDeCambios() {
  if (!anterior || !estado || anterior.code !== estado.code) return;
  const antes = new Map(anterior.players.map(p => [p.id, p]));
  const ahoraIds = new Set(estado.players.map(p => p.id));
  if (estado.players.some(p => !antes.has(p.id))) sfx.join();
  else if (anterior.players.some(p => !ahoraIds.has(p.id))) sfx.leave();
  if (estado.phase === 'playing') {
    for (const p of estado.players) {
      const a = antes.get(p.id);
      if (p.id !== estado.meId && a && p.count > a.count && Date.now() - ultimoRival > 120) {
        ultimoRival = Date.now();
        sfx.rival();
      }
    }
  }
}

// ---------- pantallas ----------

// Resumen de lo que se ve de cada jugador, para no repintar listas que no han cambiado.
function firmaJugadores(modo) {
  return estado.hostId + '|' + estado.players.map(p => [
    p.id, p.name, p.connected ? 1 : 0, JSON.stringify(p.avatar),
    modo === 'ronda' ? `${p.count}.${p.done ? 1 : 0}.${p.active ? 1 : 0}` : '',
  ].join(':')).join(',');
}

const actualizar = new Set();
function alActualizar(fn) { actualizar.clear(); actualizar.add(fn); fn(); }

const PANTALLAS = {
  home: () => pantallaInicio(),
  lobby: () => pantallaSala(),
  intro: () => pantallaIntro(),
  playing: () => pantallaRonda(),
  reveal: () => pantallaResultados(),
  podium: () => pantallaPodio(),
};

function pintar() {
  const fase = estado ? estado.phase : 'home';
  const clave = estado ? `${fase}:${estado.round?.n ?? 0}` : 'home';
  $roomChip.hidden = !estado;
  document.getElementById('leave').hidden = !estado;
  document.body.dataset.fase = estado ? estado.phase : 'home';
  if (estado) $roomChip.textContent = estado.code;
  if (clave !== vista) {
    const faseAntes = vista.split(':')[0];
    vista = clave;
    actualizar.clear();
    const construir = () => {
      limpiarTimers();
      $app.replaceChildren();
      fx.bump($app, 'enter');
      const f = estado ? estado.phase : 'home';
      (PANTALLAS[f] || PANTALLAS.home)();
    };
    // Transición: la pantalla nueva entra con un fundido suave (sin cortinilla).
    const cambioDeFase = faseAntes && faseAntes !== fase && !(faseAntes === 'intro' && fase === 'playing');
    document.body.classList.remove('hurry', 'on-fire');
    if (fase === 'reveal' && faseAntes === 'playing') sfx.timeUp();
    else if (cambioDeFase) sfx.whoosh(fase !== 'lobby');
    if (fase === 'playing' && faseAntes === 'intro') { sfx.slam(); sfx.count(0); setTimeout(() => fx.slam('¡YA!'), 30); }
    construir();
    return;
  }
  actualizar.forEach(fn => fn());
}

function pantallaInicio() {
  const codigo = codigoDeUrl();
  const apodo = h('input', { class: 'input', maxlength: 16, placeholder: 'Tu apodo', value: leerApodo(), autocomplete: 'nickname' });
  const sala = h('input', { class: 'input code-input', maxlength: 5, placeholder: 'CÓDIGO', value: codigo, autocomplete: 'off' });
  teclado(apodo);
  teclado(sala);
  const nombre = () => {
    const n = apodo.value.trim();
    if (n.length < 2) { toast('Escribe un apodo de al menos 2 letras.', 'error'); sfx.invalid(); fx.bump(apodo, 'shake'); apodo.focus(); return null; }
    guardarApodo(n);
    return n;
  };
  const crear = () => { const n = nombre(); if (n) enviar({ t: 'create_room', name: n, avatar: leerAvatar() }); };
  const unirse = () => {
    const n = nombre(); if (!n) return;
    const c = sala.value.trim().toUpperCase();
    if (c.length !== 5) { toast('El código de sala tiene 5 letras.', 'error'); sfx.invalid(); fx.bump(sala, 'shake'); sala.focus(); return; }
    enviar({ t: 'join_room', code: c, name: n, avatar: leerAvatar() });
  };
  sala.addEventListener('keydown', e => { if (e.key === 'Enter') unirse(); });
  apodo.addEventListener('keydown', e => { if (e.key === 'Enter') (codigo ? unirse : crear)(); });

  const titulo = h('h1', { class: 'title-anim' });
  '¿Cuántas se te ocurren en 30 segundos?'.split(' ').forEach((w, i) => {
    titulo.append(h('span', { class: 'word', style: `animation-delay:${i * 70}ms` }, w), ' ');
  });

  $app.append(h('section', { class: 'home' },
    h('div', { class: 'pitch stack' },
      titulo,
      h('p', { class: 'fade-up', style: 'animation-delay:450ms' }, 'Sale una consigna y todos escribís a la vez. Cuanto más rara la respuesta, más puntos… pero si otro pone la misma, ¡Jinx! y os repartís los puntos.'),
      h('div', { class: 'rarity-legend' }, RAREZAS.map((r, i) => {
        const c = chip(r, i, { pts: fmt(PUNTOS[i]), clase: 'drop-in', style: `animation-delay:${600 + i * 90}ms` });
        c.addEventListener('pointerenter', () => sfx.pop(i * 2));
        c.addEventListener('click', () => { sfx.valid(i); fx.burst(c, { color: fx.colorRareza(i), n: 8 + i * 4 }); });
        return c;
      })),
    ),
    h('div', { class: 'card stack fade-up', style: 'animation-delay:200ms' },
      tarjetaAvatar(),
      h('div', {}, h('label', { for: 'apodo' }, 'Apodo'), apodo),
      codigo
        ? [h('div', {}, h('label', {}, 'Sala'), sala), h('button', { class: 'btn big', onclick: unirse }, 'Entrar en la sala'), h('div', { class: 'or' }, 'o'), h('button', { class: 'btn secondary', onclick: crear }, 'Crear una sala nueva')]
        : [h('button', { class: 'btn big', onclick: crear }, 'Crear sala'), h('div', { class: 'or' }, 'o únete con un código'), h('div', { class: 'row' }, h('div', { style: 'flex:1' }, sala), h('button', { class: 'btn secondary', onclick: unirse }, 'Unirse'))],
    ),
  ));
  if (!apodo.value) apodo.focus();
  else if (codigo) apodo.select();
}

// Sonido de teclado mecánico en un campo de texto, también con teclados de móvil.
function teclado(input) {
  input.addEventListener('input', e => {
    const tipo = e.inputType || '';
    if (tipo.startsWith('delete')) sfx.key('back');
    else if (e.data === ' ') sfx.key('space');
    else sfx.key();
    fx.bump(input, 'key-bump');
  });
}

function listaJugadores(opciones = {}) {
  const ul = h('ul', { class: 'players' });
  const jugadores = [...estado.players];
  if (opciones.orden) jugadores.sort((a, b) => b.score - a.score);
  const antes = new Map((anterior?.players || []).map(p => [p.id, p]));
  for (const p of jugadores) {
    const nuevo = anterior && !antes.has(p.id);
    const cuenta = opciones.contador ? h('span', { class: 'count', title: 'Respuestas válidas' }, p.count) : null;
    if (cuenta && antes.get(p.id) && p.count > antes.get(p.id).count) requestAnimationFrame(() => fx.bump(cuenta, 'count-bump'));
    ul.append(h('li', { class: `player${p.connected ? '' : ' off'}${nuevo ? ' slide-in' : ''}${opciones.contador && !p.active ? ' idle' : ''}`, 'data-id': p.id },
      avatar(p),
      h('span', { class: 'name' }, p.name, p.id === estado.meId ? h('span', { class: 'tag' }, ' (tú)') : null),
      p.id === estado.hostId ? h('span', { title: 'Anfitrión', class: 'crown' }, '👑') : null,
      !p.connected ? h('span', { class: 'tag' }, 'reconectando…') : null,
      cuenta,
      opciones.contador && p.done ? h('span', { class: 'done pop', title: '¡Ya terminó!' }, '✓') : null,
      opciones.puntos ? h('span', { class: 'score', 'data-score': p.id }, fmt(opciones.puntosDesde?.get(p.id) ?? p.score)) : null,
      opciones.echar && soyHost() && p.id !== estado.meId
        ? h('button', { class: 'btn small ghost', title: `Sacar a ${p.name}`, onclick: async () => { if (await confirmar(`¿Sacar a ${p.name} de la sala?`, { ok: 'Sacar', peligro: true })) enviar({ t: 'kick_player', playerId: p.id }); } }, '✕')
        : null,
    ));
  }
  return ul;
}

function pantallaSala() {
  const enlace = `${location.origin}/?sala=${estado.code}`;
  const jugadores = h('div');
  const ajustes = h('div', { class: 'settings' });
  const pie = h('div', { class: 'row' });
  const copiar = async e => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(enlace); toast('Enlace copiado. ¡Pásaselo a tus amigos!'); sfx.done(); fx.burst(b, { color: ['#fff', '#9e7bff'], n: 10 }); }
    catch { prompt('Copia este enlace:', enlace); }
  };
  const salir = () => abandonar();
  const codigo = h('div', { class: 'code-big' }, [...estado.code].map((l, i) => h('span', { class: 'letter', style: `animation-delay:${i * 80}ms` }, l)));
  later(() => [...codigo.children].forEach((_, i) => later(() => sfx.pop(i * 2), i * 80)), 50);

  const escena = h('div', { class: 'card stage-card' });
  $app.append(escena);
  $app.append(h('section', { class: 'lobby' },
    h('div', { class: 'card stack' },
      h('h3', {}, 'Código de la sala'),
      codigo,
      h('div', { class: 'row' }, h('button', { class: 'btn secondary', onclick: copiar }, 'Copiar enlace de invitación'), h('button', { class: 'btn ghost', onclick: salir }, 'Salir')),
      h('h3', { style: 'margin-top:10px' }, 'Jugadores'),
      jugadores,
    ),
    h('div', { class: 'card stack' },
      h('h2', {}, 'Ajustes de la partida'),
      ajustes,
      h('p', { class: 'muted', style: 'margin:0' }, 'Valen tildes, mayúsculas, plurales y una letra mal puesta. Las respuestas inválidas no restan.'),
      pie,
    ),
  ));

  alActualizar(() => {
    const s = estado.settings;
    // Solo se repintan el escenario y la lista si ha cambiado algo de los jugadores.
    const firma = firmaJugadores('lobby');
    if (firma !== escena.dataset.firma) {
      escena.dataset.firma = firma;
      escena.replaceChildren(escenario());
      jugadores.replaceChildren(listaJugadores({ echar: true }), h('p', { class: 'muted' }, `${estado.players.length} de 20 jugadores`));
    }
    const cats = estado.categories || [];
    const mandar = cambios => enviar({ t: 'update_settings', ...s, ...cambios });
    const chips = selectorCategorias(cats, s.categories, soyHost() ? lista => mandar({ categories: lista }) : null);
    if (soyHost()) {
      const sel = (opciones, valor, cambio) => h('select', { onchange: e => cambio(e.target.value) }, opciones.map(([v, t]) => h('option', { value: v, selected: String(v) === String(valor) }, t)));
      ajustes.replaceChildren(
        chips,
        h('div', {}, h('label', {}, 'Rondas'), sel(estado.options.rounds.map(n => [n, `${n} rondas`]), s.rounds, v => mandar({ rounds: Number(v) }))),
        h('div', {}, h('label', {}, 'Tiempo por ronda'), sel(estado.options.times.map(n => [n, `${n} segundos`]), s.roundTime, v => mandar({ roundTime: Number(v) }))),
      );
      pie.replaceChildren(h('button', { class: 'btn gold big pulse', onclick: () => enviar({ t: 'start_match' }) }, estado.players.length > 1 ? '¡Empezar partida!' : 'Empezar (aún estás solo)'));
    } else {
      const val = (txt, k) => {
        const el = h('div', { class: 'setting-value' }, txt);
        if (anterior?.settings && anterior.settings[k] !== s[k]) requestAnimationFrame(() => { fx.bump(el, 'flash-bg'); sfx.select(); });
        return el;
      };
      ajustes.replaceChildren(
        chips,
        h('div', {}, h('label', {}, 'Rondas'), val(s.rounds, 'rounds')),
        h('div', {}, h('label', {}, 'Tiempo por ronda'), val(`${s.roundTime} s`, 'roundTime')),
      );
      const host = estado.players.find(p => p.id === estado.hostId);
      pie.replaceChildren(h('p', { class: 'muted waiting' }, `Esperando a que ${host ? host.name : 'el anfitrión'} empiece la partida`, h('span', { class: 'dots' }, h('i'), h('i'), h('i'))));
    }
  });
}

function pantallaIntro() {
  const r = estado.round;
  const cuenta = h('div', { class: 'count' }, '3');
  $app.append(h('section', { class: 'intro' },
    h('div', { class: 'stack', style: 'align-items:center' },
      h('h3', { class: 'fade-up' }, `Ronda ${r.n} de ${r.total}`),
      h('span', { class: 'category-pill drop-in', style: 'animation-delay:120ms' }, r.category),
      h('h1', { class: 'prompt-reveal', style: 'max-width:20ch' }, r.prompt),
      cuenta,
    ),
  ));
  let ultimo = null;
  const tic = () => {
    const n = Math.max(1, Math.ceil((r.startsAt - ahora()) / 1000));
    if (n !== ultimo) {
      ultimo = n;
      cuenta.textContent = n;
      fx.bump(cuenta, 'count-pop');
      sfx.count(n);
    }
  };
  tic();
  every(tic, 100);
}

let combo = 0;
let ultimoAcierto = 0;
let validosRonda = 0;
const HITOS = { 5: '¡5 RESPUESTAS!', 10: '¡10! IMPARABLE', 15: '¡15! BESTIAL', 20: '¡20! LEYENDA', 25: '¡25! DIOS DEL TECLADO', 30: '¡30! ¿ERES HUMANO?' };

function pantallaRonda() {
  const r = estado.round;
  const barra = h('div');
  const timer = h('div', { class: 'timer', style: 'flex:1' }, barra);
  const segundos = h('span', { class: 'timer-text' });
  const input = h('input', { class: 'input', maxlength: 60, placeholder: 'Escribe una respuesta y pulsa Intro', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'send' });
  const form = h('form', { class: 'answer-form' }, input, h('button', { class: 'btn', type: 'submit' }, 'Enviar'));
  const aviso = h('div', { class: 'feedback' });
  const comboEl = h('div', { class: 'combo', hidden: true });
  const mias = h('div', { class: 'my-answers' });
  const lado = h('div');
  const terminado = h('button', { class: 'btn secondary', onclick: () => { enviar({ t: 'mark_done' }); sfx.done(); } }, '¡Ya terminé!');
  const resumen = h('span', { class: 'muted' });
  const puntos = h('strong', { class: 'my-points' }, '0');
  combo = 0;
  validosRonda = 0;
  teclado(input);

  form.addEventListener('submit', e => {
    e.preventDefault();
    const texto = input.value.trim();
    if (!texto) return;
    sfx.key('enter');
    enviar({ t: 'submit_answer', text: texto, cid: ++cid });
    input.value = '';
    input.focus();
  });

  $app.append(h('section', { class: 'play' },
    h('div', { class: 'card stack' },
      h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', { class: 'category-pill' }, r.category), h('h3', {}, `Ronda ${r.n} de ${r.total}`)),
      h('div', { class: 'prompt zoom-in' }, r.prompt),
      h('div', { class: 'row' }, timer, segundos),
      form,
      h('div', { class: 'feedback-row' }, aviso, comboEl),
      h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', {}, resumen, ' ', puntos), terminado),
      mias,
    ),
    h('aside', { class: 'card stack' }, h('h3', {}, 'Jugadores'), lado),
  ));
  input.focus();
  pantallaRonda.refs = { aviso, form, input, mias, comboEl, puntos };

  const total = r.endsAt - r.startsAt;
  let ultimoSeg = null;
  const tic = () => {
    const quedan = Math.max(0, r.endsAt - ahora());
    barra.style.transform = `scaleX(${quedan / total})`;
    timer.classList.toggle('low', quedan < 5000);
    const s = Math.ceil(quedan / 1000);
    if (s !== ultimoSeg) {
      ultimoSeg = s;
      segundos.textContent = s;
      if (s <= 5 && s > 0) {
        sfx.tick(s <= 3);
        sfx.heartbeat();
        fx.bump(segundos, 'count-pop');
        segundos.classList.add('urgent');
        document.body.classList.add('hurry');
      }
    }
    if (quedan <= 0) input.disabled = true;
  };
  tic();
  every(tic, 50);

  let vistas = 0;
  alActualizar(() => {
    const lista = estado.me?.answers || [];
    if (lista.length !== vistas) {
      mias.replaceChildren(...lista.map((a, i) => chip(a.answer, a.rarity, { pop: i >= vistas, pts: fmt(PUNTOS[a.rarity]) })).reverse());
      vistas = lista.length;
    }
    const posibles = lista.reduce((t, a) => t + PUNTOS[a.rarity], 0);
    resumen.textContent = lista.length ? `${lista.length} válidas · hasta` : 'Escribe todas las que se te ocurran';
    puntos.hidden = !lista.length;
    const previo = Number(puntos.dataset.v || 0);
    if (posibles !== previo) { puntos.dataset.v = posibles; fx.countUp(puntos, previo, posibles, 400, null, { sufijo: ' pts' }); fx.bump(puntos, 'bump'); }
    const me = yo();
    terminado.disabled = !!me?.done;
    terminado.textContent = me?.done ? 'Esperando al resto…' : '¡Ya terminé!';
    const firma = firmaJugadores('ronda');
    if (firma !== lado.dataset.firma) {
      lado.dataset.firma = firma;
      lado.replaceChildren(listaJugadores({ contador: true }));
    }
  });
}

function feedback(msg) {
  const refs = pantallaRonda.refs;
  if (!refs || !refs.aviso.isConnected) return;
  const { aviso, form, input, comboEl } = refs;
  const textos = {
    valid: [`✓ ${msg.answer} · ${RAREZAS[msg.rarity]}`, 'ok'],
    invalid: [`✗ «${msg.text}» no está en la lista`, 'bad'],
    repeated: [`Ya tenías ${msg.answer}`, 'warn'],
    late: ['Se acabó el tiempo', 'warn'],
    limit: ['Has llegado al máximo de respuestas', 'warn'],
  };
  const [texto, clase] = textos[msg.status] || ['', ''];
  aviso.textContent = texto;
  aviso.className = `feedback ${clase}`;
  fx.bump(aviso, 'feedback-pop');

  if (msg.status === 'valid') {
    const t = Date.now();
    combo = t - ultimoAcierto < 5000 ? combo + 1 : 0;
    ultimoAcierto = t;
    const r = msg.rarity;
    sfx.valid(r, combo);
    const rect = input.getBoundingClientRect();
    // Los puntos salen por encima de la barra, nunca sobre lo que estás escribiendo.
    const origen = { x: rect.left + Math.min(rect.width - 60, 80 + msg.answer.length * 9), y: rect.top - 8 };
    fx.floatText(origen, `+${fmt(PUNTOS[r])}`, { color: fx.colorRareza(r), grande: r === 4 });
    fx.burst(origen, { color: [fx.colorRareza(r), '#fff'], n: 6 + r * 6, fuerza: 0.7 + r * 0.3, forma: r >= 3 ? 'star' : 'dot' });
    fx.bump(form, 'glow-ok');
    form.style.setProperty('--glow', fx.colorRareza(r));
    if (r === 3) { fx.flash('#b36bff', 0.25); fx.shake(undefined, false); fx.announce('¡ÉPICA!', { color: '#b36bff', sub: msg.answer }); }
    if (r === 4) {
      fx.flash('#ffc43d', 0.45);
      fx.shake(undefined, true);
      fx.announce('¡PRIMORDIAL!', { color: '#ffc43d', sub: msg.answer });
    }
    validosRonda++;
    if (HITOS[validosRonda]) {
      const nivel = validosRonda / 5;
      setTimeout(() => { fx.announce(HITOS[validosRonda] ?? HITOS[nivel * 5], { color: ['#3ddc97', '#4aa8ff', '#b36bff', '#ffc43d', '#ff6b81', '#ffc43d'][nivel - 1] }); sfx.milestone(nivel); mascota?.hype(nivel >= 2); }, 180);
    }
    if (r >= 3) mascota?.hype(r === 4);
    if (combo === 3) { sfx.fire(); fx.announce('🔥 EN RACHA', { color: '#ff7a59' }); }
    if (combo >= 3) document.body.classList.add('on-fire');
    if (combo >= 2) {
      comboEl.hidden = false;
      comboEl.textContent = `×${combo + 1} combo`;
      comboEl.className = `combo lvl${Math.min(4, Math.floor(combo / 2))}`;
      fx.bump(comboEl, 'combo-pop');
      clearTimeout(feedback.ct);
      feedback.ct = setTimeout(() => { comboEl.hidden = true; document.body.classList.remove('on-fire'); }, 5000);
    }
  } else if (msg.status === 'invalid') {
    sfx.invalid();
    combo = 0;
    comboEl.hidden = true;
    document.body.classList.remove('on-fire');
    fx.bump(form, 'shake');
    fx.bump(form, 'glow-bad');
  } else if (msg.status === 'repeated') {
    sfx.repeated();
    fx.bump(form, 'nudge');
    const ya = [...refs.mias.children].find(c => c.firstChild?.textContent === msg.answer);
    if (ya) fx.bump(ya, 'wiggle');
  }
}

function pantallaResultados() {
  const rv = estado.reveal;
  const r = estado.round;
  const filas = h('div', { class: 'stack' });
  const marcadorAntes = new Map(estado.players.map(p => {
    const fila = rv.rows.find(x => x.id === p.id);
    return [p.id, p.score - (fila?.roundPoints || 0)];
  }));
  let delay = 300;
  let sonidos = 0;
  let jinxSonados = 0;
  const ganancias = [];
  for (const fila of rv.rows) {
    const p = estado.players.find(x => x.id === fila.id) || { id: fila.id, name: fila.name };
    const ganancia = h('span', { class: 'gain' }, '+0');
    const filaDelay = delay;
    const chips = fila.items.map((it, i) => {
      const d = filaDelay + 250 + i * 90;
      const c = chip(it.answer, it.rarity, {
        pts: fmt(it.points), jinx: it.jinx.length > 0, best: it.best, clase: 'reveal-chip', style: `animation-delay:${d}ms`,
        title: it.jinx.length ? `¡Jinx con ${it.jinx.join(', ')}! Puntos repartidos` : `${RAREZAS[it.rarity]} · única`,
      });
      if (sonidos < 36) { const k = sonidos++; later(() => sfx.pop(k % 14), d); }
      if (it.jinx.length && jinxSonados < 3) {
        jinxSonados++;
        later(() => { sfx.jinx(); fx.floatText(c, '¡Jinx!', { color: '#ff6b81' }); }, d + 60);
      }
      return c;
    });
    const fin = filaDelay + 250 + fila.items.length * 90;
    ganancias.push([ganancia, fila.roundPoints, fin]);
    filas.append(h('div', { class: 'result-row slide-up', style: `animation-delay:${filaDelay}ms` },
      h('div', { class: 'head' },
        h('div', { class: 'row' }, avatar(p), h('strong', {}, fila.name), h('span', { class: 'muted' }, `${fila.items.length} ${fila.items.length === 1 ? 'respuesta' : 'respuestas'}`)),
        ganancia,
      ),
      fila.items.length
        ? h('div', { class: 'chips' }, chips, fila.bonus ? chip('Mejor jugada', 4, { pts: `+${fila.bonus}`, clase: 'reveal-chip', style: `animation-delay:${fin}ms` }) : null)
        : h('span', { class: 'muted' }, 'Ninguna respuesta válida esta ronda'),
    ));
    delay = Math.min(fin + 150, delay + 1600);
  }
  const finChips = Math.max(...ganancias.map(g => g[2]), 600);
  for (const [el, pts, d] of ganancias) later(() => { fx.countUp(el, 0, pts, 700, i => i % 3 === 0 && sfx.coin(i), { prefijo: '+' }); fx.bump(el, 'bump'); }, d);

  const siguiente = h('button', { class: 'btn gold', onclick: () => enviar({ t: 'next_round' }) });
  const espera = h('span', { class: 'muted' });
  const banner = rv.best
    ? h('div', { class: 'best-banner row hidden-until' }, h('span', { class: 'star-spin' }, '⭐'), h('span', {}, h('strong', {}, 'Mejor jugada: '), `${rv.best.name} con `), chip(rv.best.answer, rv.best.rarity), h('span', { class: 'muted' }, '+500 pts de bonus'))
    : h('div', { class: 'best-banner hidden-until' }, 'Esta ronda nadie ha conseguido una respuesta única. ¡Todo Jinx!');
  later(() => {
    banner.classList.add('show');
    if (rv.best) { sfx.best(); fx.burst(banner.querySelector('.star-spin') || banner, { color: ['#ffc43d', '#fff'], n: 22, fuerza: 1.4, forma: 'star' }); }
    else sfx.jinx();
  }, finChips + 200);

  const clasificacion = h('div', { class: 'card stack' }, h('h3', {}, 'Clasificación'), listaJugadores({ puntos: true, orden: true, puntosDesde: marcadorAntes }));
  later(() => {
    clasificacion.querySelectorAll('[data-score]').forEach(el => {
      const id = el.dataset.score;
      const p = estado.players.find(x => x.id === id);
      if (p) fx.countUp(el, marcadorAntes.get(id) ?? p.score, p.score, 1000);
    });
    // ¿Quién sube y quién baja? Flechas en la clasificación y aviso si adelantas a alguien.
    const orden = m => [...estado.players].sort((x, y) => (m(y) - m(x)) || x.name.localeCompare(y.name)).map(x => x.id);
    const antes = orden(x => marcadorAntes.get(x.id) ?? 0);
    const ahora = orden(x => x.score);
    if (r.n > 1) clasificacion.querySelectorAll('.player').forEach(li => {
      const id = li.dataset.id;
      const delta = antes.indexOf(id) - ahora.indexOf(id);
      if (delta) li.append(h('span', { class: `rank-delta ${delta > 0 ? 'up' : 'down'}` }, `${delta > 0 ? '▲' : '▼'}${Math.abs(delta)}`));
    });
    const mio = estado.meId;
    const d = antes.indexOf(mio) - ahora.indexOf(mio);
    if (r.n > 1 && d > 0) {
      const adelantados = antes.slice(ahora.indexOf(mio), antes.indexOf(mio)).filter(x => x !== mio).map(x => estado.players.find(p => p.id === x)?.name).filter(Boolean);
      later(() => {
        sfx.rankUp();
        fx.announce(ahora.indexOf(mio) === 0 ? '👑 ¡VAS PRIMERO!' : `▲ PUESTO ${ahora.indexOf(mio) + 1}`, { color: '#3ddc97', sub: adelantados.length ? `Adelantas a ${adelantados.join(', ')}` : '' });
        mascota?.hype(true);
      }, 900);
    } else if (r.n > 1 && d < 0) later(() => sfx.rankDown(), 900);
  }, finChips + 400);

  $app.append(h('section', { class: 'stack' },
    h('div', { class: 'row', style: 'justify-content:space-between' },
      h('div', { class: 'stack', style: 'gap:6px' }, h('h3', {}, `Resultados · ronda ${r.n} de ${r.total}`), h('h2', {}, r.prompt)),
      h('div', { class: 'row' }, espera, soyHost() ? siguiente : null),
    ),
    banner,
    h('div', { class: 'reveal-grid' },
      filas,
      h('aside', { class: 'stack' },
        clasificacion,
        rv.missed.length ? h('div', { class: 'card stack fade-up', style: `animation-delay:${finChips + 600}ms` },
          h('h3', {}, 'Nadie dijo…'),
          h('div', { class: 'chips row' }, rv.missed.map(m => chip(m.answer, m.rarity))),
          h('span', { class: 'muted' }, `${fmt(rv.totalAnswers)} respuestas válidas en total`),
        ) : null,
      ),
    ),
  ));
  const ultima = r.n >= r.total;
  const tic = () => {
    const s = Math.max(0, Math.ceil((rv.endsAt - ahora()) / 1000));
    const bloqueo = Math.max(0, Math.ceil(((rv.nextAt ?? 0) - ahora()) / 1000));
    siguiente.disabled = bloqueo > 0;
    siguiente.textContent = bloqueo > 0 ? `${ultima ? 'Ver el podio' : 'Siguiente ronda'} (${bloqueo})` : ultima ? 'Ver el podio' : 'Siguiente ronda';
    espera.textContent = `${ultima ? 'Podio' : 'Siguiente ronda'} en ${s} s`;
  };
  tic();
  every(tic, 250);
}

function pantallaPodio() {
  const { ranking, awards } = estado.podium;
  const orden = [1, 0, 2]; // plata, oro, bronce
  const tiempos = { 2: 500, 1: 1300, 0: 2500 }; // bronce, plata y por último el oro
  const lugares = orden.map(i => {
    const p = ranking[i];
    if (!p) return h('div', { class: 'step' });
    const pos = i + 1;
    const d = tiempos[i];
    later(() => { sfx.pop(pos === 1 ? 12 : pos === 2 ? 8 : 4); }, d);
    const jugador = estado.players.find(x => x.id === p.id);
    return h('div', { class: `step p${pos} rise`, style: `animation-delay:${d}ms` },
      jugador?.avatar ? cuerpo(jugador.avatar, { clase: pos === 1 ? 'winner' : 'idle', titulo: p.name }) : null,
      h('div', { class: 'who' }, pos === 1 ? h('span', { class: 'crown-drop', style: `animation-delay:${d + 400}ms` }, '👑 ') : null, p.name),
      h('div', { class: 'muted' }, `${fmt(p.score)} pts`),
      h('div', { class: 'block' }, pos),
    );
  });
  const titulo = h('h1', { class: 'center hidden-until' }, ranking[0] ? `¡${ranking[0].name} gana!` : 'Fin de la partida');
  sfx.drumroll(2.4);
  later(() => {
    sfx.fanfare();
    fx.confetti();
    fx.flash('#ffc43d', 0.3);
    titulo.classList.add('show');
    const oro = $app.querySelector('.step.p1');
    if (oro) fx.burst(oro, { color: ['#ffc43d', '#fff', '#ff6b81'], n: 30, fuerza: 2, forma: 'star' });
  }, 2500);

  $app.append(h('section', { class: 'stack' },
    titulo,
    h('div', { class: 'podium' }, lugares),
    h('div', { class: 'awards' }, awards.map((a, i) => {
      const d = 3200 + i * 220;
      later(() => sfx.pop(6 + i * 2), d);
      const jug = estado.players.find(x => x.id === a.id);
      return h('div', { class: 'award flip-in', style: `animation-delay:${d}ms` }, h('div', { class: 't' }, a.title), h('div', { class: 'n row', style: 'gap:8px' }, jug ? avatar(jug) : null, a.name), h('div', { class: 'muted' }, a.detail));
    })),
    ranking.length > 3 ? h('div', { class: 'card stack fade-up', style: 'animation-delay:4200ms' }, h('h3', {}, 'Clasificación completa'),
      h('ol', { class: 'players', style: 'padding:0' }, ranking.map((p, i) => h('li', { class: 'player' }, h('strong', {}, `${i + 1}.`), h('span', { class: 'name' }, p.name), h('span', { class: 'score' }, fmt(p.score)))))) : null,
    h('div', { class: 'row fade-up', style: 'justify-content:center;animation-delay:3800ms' },
      soyHost() ? h('button', { class: 'btn gold big pulse', onclick: () => enviar({ t: 'play_again' }) }, 'Jugar otra vez') : h('p', { class: 'muted' }, 'El anfitrión puede empezar otra partida.')),
  ));
}


// ---------- avatar: tarjeta de inicio y editor ----------

function tarjetaAvatar() {
  const caja = h('div', { class: 'avatar-card' });
  const pintarla = () => {
    const prev = cuerpo(leerAvatar(), { clase: 'idle' });
    caja.replaceChildren(
      h('button', { class: 'avatar-stage', type: 'button', title: 'Personalizar avatar', onclick: () => abrirEditor(pintarla) }, prev),
      h('div', { class: 'stack', style: 'gap:8px' },
        h('label', {}, 'Tu personaje'),
        h('button', { class: 'btn secondary', type: 'button', onclick: () => abrirEditor(pintarla) }, '✏️ Personalizar'),
        h('button', { class: 'btn ghost small', type: 'button', onclick: e => {
          guardarAvatar(aleatorio());
          sfx.whoosh(); setTimeout(() => sfx.valid(2), 120);
          pintarla();
          fx.burst(caja.querySelector('.avatar-stage'), { color: ['#ffc43d', '#9e7bff', '#3ddc97'], n: 16, forma: 'star' });
        } }, '🎲 Al azar'),
      ),
    );
  };
  pintarla();
  return caja;
}

const COLORES_CAT = {
  piel: [], pelo: ['colorPelo'], ojos: ['color2'], boca: [], cara: ['colorPelo', 'color2'], orejas: ['colorPelo', 'color2'],
  cabeza: ['color1', 'color2'], ropa: ['color1', 'color2'], piernas: ['color1', 'color2'], calzado: ['color2'],
  espalda: ['color1', 'color2'], objeto: ['color2'], mascota: ['color1', 'color2', 'colorPelo'],
};
const NOMBRE_COLOR = { colorPelo: 'Color de pelo', color1: 'Color principal', color2: 'Color de acento' };
const PALETA_DE = { colorPelo: PALETAS.pelo, color1: PALETAS.ropa, color2: PALETAS.ropa };
const ICONO_CAT = { piel: '🎨', pelo: '💇', ojos: '👀', boca: '👄', cara: '🥸', orejas: '🧝', cabeza: '🎩', ropa: '🛡️', piernas: '👖', calzado: '🥾', espalda: '🪽', objeto: '⚔️', mascota: '🐉' };

function abrirEditor(alGuardar) {
  let av = { ...leerAvatar() };
  const original = { ...av };
  let cat = CATEGORIAS[0];

  const preview = h('div', { class: 'editor-preview-av' });
  const tabs = h('div', { class: 'editor-tabs', role: 'tablist' });
  const opciones = h('div', { class: 'editor-options' });
  const colores = h('div', { class: 'editor-colors' });

  const pintarPreview = (anim = 'bump') => {
    preview.replaceChildren(cuerpo(av, { clase: 'idle' }));
    if (anim) fx.bump(preview, anim);
  };
  const pintarTabs = () => {
    tabs.replaceChildren(...CATEGORIAS.map(c => h('button', {
      class: `editor-tab${c.id === cat.id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(c.id === cat.id),
      onclick: () => { cat = c; sfx.select(); pintarTabs(); pintarOpciones(); pintarColores(); },
    }, h('span', { class: 'ico' }, ICONO_CAT[c.id] || '•'), c.nombre)));
  };
  const pintarOpciones = () => {
    const vista = cat.vista === 'cabeza' ? 'cabeza' : 'cuerpo';
    opciones.className = `editor-options ${vista}`;
    opciones.replaceChildren(...cat.opciones.map((nombre, i) => {
      const prueba = { ...av, [cat.id]: i };
      const b = h('button', { class: `editor-opt${av[cat.id] === i ? ' on' : ''}`, type: 'button', title: nombre,
        onclick: e => {
          av[cat.id] = i;
          sfx.pop(i);
          pintarPreview('bump');
          pintarOpciones();
          fx.burst(e.currentTarget, { color: ['#fff', '#9e7bff'], n: 8, fuerza: 0.5 });
        } });
      b.innerHTML = renderAvatar(prueba, { vista, titulo: nombre });
      b.append(h('span', { class: 'opt-name' }, nombre));
      return b;
    }));
  };
  const pintarColores = () => {
    const claves = COLORES_CAT[cat.id] || [];
    colores.replaceChildren(...claves.map(k => h('div', { class: 'color-row' },
      h('span', { class: 'muted' }, NOMBRE_COLOR[k]),
      h('div', { class: 'swatches' }, PALETA_DE[k].map((col, i) => h('button', {
        class: `swatch${av[k] === i ? ' on' : ''}`, type: 'button', style: `background:${col}`, 'aria-label': `${NOMBRE_COLOR[k]} ${i + 1}`,
        onclick: () => { av[k] = i; sfx.pop(i + 2); pintarPreview('bump'); pintarColores(); pintarOpciones(); },
      }))),
    )));
  };

  const cerrar = () => { fondo.classList.add('closing'); setTimeout(() => fondo.remove(), 200); document.removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape') { sfx.leave(); cerrar(); } };
  const guardar = () => {
    guardarAvatar(av);
    if (estado) enviar({ t: 'update_avatar', avatar: av });
    sfx.done();
    fx.burst(preview, { color: ['#ffc43d', '#3ddc97', '#9e7bff', '#fff'], n: 24, fuerza: 1.5, forma: 'star' });
    setTimeout(() => { cerrar(); alGuardar?.(); }, 250);
  };
  const azar = () => {
    av = aleatorio();
    sfx.whoosh(); setTimeout(() => sfx.valid(3), 120);
    pintarPreview('spin');
    pintarOpciones(); pintarColores();
  };

  const fondo = h('div', { class: 'modal-back', onclick: e => { if (e.target === fondo) { sfx.leave(); cerrar(); } } },
    h('div', { class: 'modal editor', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Editor de avatar' },
      h('div', { class: 'editor-side' },
        h('h2', {}, 'Tu personaje'),
        preview,
        h('div', { class: 'row', style: 'justify-content:center' },
          h('button', { class: 'btn secondary', type: 'button', onclick: azar }, '🎲 Al azar'),
          h('button', { class: 'btn ghost', type: 'button', onclick: () => { av = { ...original }; sfx.leave(); pintarPreview('bump'); pintarOpciones(); pintarColores(); } }, 'Deshacer'),
        ),
      ),
      h('div', { class: 'editor-main' },
        tabs,
        opciones,
        colores,
        h('div', { class: 'row editor-foot' },
          h('button', { class: 'btn ghost', type: 'button', onclick: () => { sfx.leave(); cerrar(); } }, 'Cancelar'),
          h('button', { class: 'btn gold', type: 'button', onclick: guardar }, 'Guardar personaje'),
        ),
      ),
    ),
  );
  document.body.append(fondo);
  document.addEventListener('keydown', esc);
  sfx.whoosh();
  pintarPreview(null);
  pintarTabs();
  pintarOpciones();
  pintarColores();
}

// Escenario de la sala: todos los personajes de pie, como en la sala de espera de un concurso.
function escenario() {
  const el = h('div', { class: 'stage' });
  const antes = new Set((anterior?.players || []).map(p => p.id));
  for (const p of estado.players) {
    const mio = p.id === estado.meId;
    const fig = h('div', { class: `stage-player${p.connected ? '' : ' off'}${anterior && !antes.has(p.id) ? ' jump-in' : ''}${mio ? ' me' : ''}`,
      title: mio ? 'Toca para editar tu personaje' : p.name,
      onclick: mio ? () => abrirEditor() : null },
      cuerpo(p.avatar, { clase: 'idle', titulo: p.name }),
      h('div', { class: 'stage-name' }, p.id === estado.hostId ? '👑 ' : '', p.name),
      mio ? h('div', { class: 'stage-edit' }, '✏️ Editar') : null,
    );
    fig.style.setProperty('--d', `${(p.id.charCodeAt(0) % 10) * -0.17}s`);
    el.append(fig);
  }
  return el;
}

// ---------- categorías, confirmaciones y salir ----------

const ICONO_CATEGORIA = { minecraft: '⛏️', 'star-wars': '🌌', anime: '🍥', videojuegos: '🎮', superheroes: '🦸', geografia: '🌍', historia: '🏛️', 'videojuegos-rts': '🏰' };

// Fichas de categorías: se pueden marcar varias, nunca ninguna. Sin `cambiar`, solo se muestran.
function selectorCategorias(cats, elegidas, cambiar) {
  const todas = elegidas.length === cats.length;
  const antes = anterior?.settings?.categories;
  const caja = h('div', { class: `cat-picker${cambiar ? '' : ' readonly'}` },
    h('div', { class: 'row', style: 'justify-content:space-between' },
      h('label', { style: 'margin:0' }, `Categorías · ${todas ? 'todas' : `${elegidas.length} de ${cats.length}`}`),
      cambiar ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => { sfx.select(); cambiar(todas ? [cats[0].id] : cats.map(c => c.id)); } }, todas ? 'Quitar todas' : 'Marcar todas') : null,
    ),
  );
  const fichas = h('div', { class: 'cat-chips' });
  cats.forEach((c, i) => {
    const on = elegidas.includes(c.id);
    const cambio = antes && antes.includes(c.id) !== on;
    const b = h('button', {
      class: `cat-chip${on ? ' on' : ''}${cambio ? ' changed' : ''}`, type: 'button', 'aria-pressed': String(on), disabled: !cambiar,
      title: `${c.name} · ${c.prompts} consignas`,
      onclick: e => {
        if (on && elegidas.length === 1) { sfx.invalid(); fx.bump(e.currentTarget, 'shake'); toast('Tiene que quedar al menos una categoría.'); return; }
        const lista = on ? elegidas.filter(x => x !== c.id) : [...elegidas, c.id];
        on ? sfx.leave() : sfx.pop(i + 4);
        if (!on) fx.burst(e.currentTarget, { color: ['#fff', '#ffc43d', '#9e7bff'], n: 10, fuerza: 0.6 });
        cambiar(lista);
      },
    }, h('span', { class: 'cat-ico' }, ICONO_CATEGORIA[c.id] || '✨'), h('span', {}, c.name), on ? h('span', { class: 'cat-check' }, '✓') : null);
    fichas.append(b);
  });
  caja.append(fichas);
  if (!cambiar && antes && antes.join() !== elegidas.join()) sfx.select();
  return caja;
}

// Ventana de confirmación propia (sin el confirm() del navegador).
function confirmar(texto, { ok = 'Sí', cancelar = 'Cancelar', peligro = false, detalle = '' } = {}) {
  return new Promise(resolve => {
    const cerrar = v => { fondo.classList.add('closing'); setTimeout(() => fondo.remove(), 180); document.removeEventListener('keydown', tecla); resolve(v); };
    const tecla = e => { if (e.key === 'Escape') cerrar(false); if (e.key === 'Enter') cerrar(true); };
    const fondo = h('div', { class: 'modal-back', onclick: e => { if (e.target === fondo) cerrar(false); } },
      h('div', { class: 'modal confirm', role: 'alertdialog', 'aria-modal': 'true' },
        h('h2', {}, texto),
        detalle ? h('p', { class: 'muted' }, detalle) : null,
        h('div', { class: 'row', style: 'justify-content:flex-end' },
          h('button', { class: 'btn ghost', type: 'button', onclick: () => { sfx.leave(); cerrar(false); } }, cancelar),
          h('button', { class: `btn ${peligro ? 'danger' : 'gold'}`, type: 'button', onclick: () => cerrar(true) }, ok),
        ),
      ),
    );
    document.body.append(fondo);
    document.addEventListener('keydown', tecla);
    sfx.whoosh();
    fondo.querySelector('.btn:last-child').focus();
  });
}

// Salir de la sala (desde cualquier fase), con confirmación si hay partida en marcha.
async function abandonar() {
  if (!estado) { volverAlInicio(); return; }
  const enPartida = ['intro', 'playing', 'reveal'].includes(estado.phase);
  const ok = await confirmar(enPartida ? '¿Abandonar la partida?' : '¿Salir de la sala?', {
    ok: enPartida ? 'Abandonar' : 'Salir', peligro: true,
    detalle: enPartida ? 'Perderás tus puntos de esta partida. Podrás volver a entrar con el código, pero empezarás de cero.' : 'Podrás volver a entrar con el mismo código.',
  });
  if (!ok) return;
  enviar({ t: 'leave' });
  sfx.leave();
  salirAInicio();
}

function volverAlInicio() {
  history.replaceState(null, '', '/');
  vista = '';
  pintar();
}

// La misma partida se ha abierto en otra pestaña: esta se queda en pausa hasta que el jugador quiera.
function otraPestana() {
  $app.replaceChildren(h('section', { class: 'intro' }, h('div', { class: 'card stack center', style: 'max-width:440px' },
    h('h2', {}, 'Retsi está abierto en otra pestaña'),
    h('p', { class: 'muted' }, 'Solo puedes jugar desde una pestaña a la vez.'),
    h('button', { class: 'btn gold', onclick: () => { vista = ''; conectar(); } }, 'Jugar en esta pestaña'),
  )));
  vista = 'otra';
}

document.getElementById('leave').addEventListener('click', abandonar);
document.querySelector('.logo').addEventListener('click', e => {
  e.preventDefault();
  if (estado) abandonar();
  else volverAlInicio();
});

// ---------- arranque ----------
const mascota = montarLaterales();
pintar();
conectar();
