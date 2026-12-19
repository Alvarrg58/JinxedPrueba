// Cliente de Nuestro Jinxed. Sin frameworks: un WebSocket y un render por fase.
const RAREZAS = ['Común', 'Poco común', 'Rara', 'Épica', 'Primordial'];
const PUNTOS = [1000, 2000, 3000, 5000, 8000];
const COLORES = ['#ff7a59', '#4aa8ff', '#3ddc97', '#b36bff', '#ffc43d', '#ff6b81', '#2ec4b6', '#f78fb3', '#9e7bff', '#7bd389'];
const SESION = 'nj:sesion';
const APODO = 'nj:apodo';

const $app = document.getElementById('app');
const $net = document.getElementById('net');
const $roomChip = document.getElementById('room-chip');
const $toast = document.getElementById('toast');

let ws = null;
let reintentos = 0;
let pendiente = null;     // mensaje a enviar en cuanto abra la conexión
let estado = null;        // último room_state
let offset = 0;           // reloj del servidor − reloj local
let vista = '';           // clave de la pantalla pintada (fase + ronda)
let reloj = null;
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

const fmt = n => n.toLocaleString('es-ES');
const ahora = () => Date.now() + offset;
const yo = () => estado?.players.find(p => p.id === estado.meId);
const soyHost = () => estado && estado.hostId === estado.meId;

function color(id) {
  let x = 0;
  for (const c of id) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return COLORES[x % COLORES.length];
}

function avatar(p) {
  return h('span', { class: 'avatar', style: `background:${color(p.id)}` }, p.name.slice(0, 1).toUpperCase());
}

function chip(texto, rareza, extra = {}) {
  const clases = ['chip', `r${rareza}`, extra.jinx && 'jinx', extra.best && 'best', extra.pop && 'pop'].filter(Boolean).join(' ');
  return h('span', { class: clases, title: extra.title || RAREZAS[rareza] },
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
    else if (s && s.code) enviar({ t: 'join_room', code: s.code, playerId: s.playerId, token: s.token });
  });
  ws.addEventListener('message', ev => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    recibir(msg);
  });
  ws.addEventListener('close', ev => {
    $net.className = 'net off';
    if (ev.code === 4000) { toast('Has abierto la partida en otra pestaña.', 'error'); return; }
    if (ev.code === 4001) return;
    const espera = Math.min(8000, 500 * 2 ** reintentos++);
    setTimeout(conectar, espera);
  });
}

function enviar(msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  else pendiente = msg;
}

function recibir(msg) {
  switch (msg.t) {
    case 'welcome':
      guardarSesion({ code: msg.code, playerId: msg.playerId, token: msg.token });
      history.replaceState(null, '', `/?sala=${msg.code}`);
      break;
    case 'room_state':
      offset = msg.serverNow - Date.now();
      estado = msg;
      pintar();
      break;
    case 'answer_feedback':
      feedback(msg);
      break;
    case 'error':
      if (msg.code === 'no_room' || msg.code === 'expired') {
        guardarSesion(null);
        estado = null;
        vista = '';
        pintar();
      }
      toast(msg.msg, 'error');
      break;
    case 'kicked':
      guardarSesion(null);
      estado = null;
      vista = '';
      history.replaceState(null, '', '/');
      pintar();
      toast('El anfitrión te ha sacado de la sala.', 'error');
      break;
    default:
      break;
  }
}

// ---------- pantallas ----------

function pintar() {
  const clave = estado ? `${estado.phase}:${estado.round?.n ?? 0}` : 'home';
  $roomChip.hidden = !estado;
  if (estado) $roomChip.textContent = estado.code;
  if (clave !== vista) {
    vista = clave;
    clearInterval(reloj);
    $app.replaceChildren();
    const fase = estado ? estado.phase : 'home';
    ({ home: pantallaInicio, lobby: pantallaSala, intro: pantallaIntro, playing: pantallaRonda, reveal: pantallaResultados, podium: pantallaPodio }[fase] || pantallaInicio)();
  }
  actualizar.forEach(fn => fn());
}
const actualizar = new Set();
function alActualizar(fn) { actualizar.clear(); actualizar.add(fn); fn(); }

function pantallaInicio() {
  actualizar.clear();
  const codigo = codigoDeUrl();
  const apodo = h('input', { class: 'input', maxlength: 16, placeholder: 'Tu apodo', value: leerApodo(), autocomplete: 'nickname' });
  const sala = h('input', { class: 'input code-input', maxlength: 5, placeholder: 'CÓDIGO', value: codigo, autocomplete: 'off' });
  const nombre = () => {
    const n = apodo.value.trim();
    if (n.length < 2) { toast('Escribe un apodo de al menos 2 letras.', 'error'); apodo.focus(); return null; }
    guardarApodo(n);
    return n;
  };
  const crear = () => { const n = nombre(); if (n) enviar({ t: 'create_room', name: n }); };
  const unirse = () => {
    const n = nombre(); if (!n) return;
    const c = sala.value.trim().toUpperCase();
    if (c.length !== 5) { toast('El código de sala tiene 5 letras.', 'error'); sala.focus(); return; }
    enviar({ t: 'join_room', code: c, name: n });
  };
  sala.addEventListener('keydown', e => { if (e.key === 'Enter') unirse(); });
  apodo.addEventListener('keydown', e => { if (e.key === 'Enter') (codigo ? unirse : crear)(); });

  $app.append(h('section', { class: 'home' },
    h('div', { class: 'pitch stack' },
      h('h1', {}, '¿Cuántas se te ocurren en 30 segundos?'),
      h('p', {}, 'Sale una consigna y todos escribís a la vez. Cuanto más rara la respuesta, más puntos… pero si otro pone la misma, ¡Jinx! y os repartís los puntos.'),
      h('div', { class: 'rarity-legend' }, RAREZAS.map((r, i) => chip(r, i, { pts: fmt(PUNTOS[i]) }))),
    ),
    h('div', { class: 'card stack' },
      h('div', {}, h('label', { for: 'apodo' }, 'Apodo'), apodo),
      codigo
        ? [h('div', {}, h('label', {}, 'Sala'), sala), h('button', { class: 'btn big', onclick: unirse }, 'Entrar en la sala'), h('div', { class: 'or' }, 'o'), h('button', { class: 'btn secondary', onclick: crear }, 'Crear una sala nueva')]
        : [h('button', { class: 'btn big', onclick: crear }, 'Crear sala'), h('div', { class: 'or' }, 'o únete con un código'), h('div', { class: 'row' }, h('div', { style: 'flex:1' }, sala), h('button', { class: 'btn secondary', onclick: unirse }, 'Unirse'))],
    ),
  ));
  if (!apodo.value) apodo.focus();
  else if (codigo) apodo.select();
}

function listaJugadores(opciones = {}) {
  const ul = h('ul', { class: 'players' });
  const jugadores = [...estado.players];
  if (opciones.orden) jugadores.sort((a, b) => b.score - a.score);
  for (const p of jugadores) {
    ul.append(h('li', { class: `player${p.connected ? '' : ' off'}` },
      avatar(p),
      h('span', { class: 'name' }, p.name, p.id === estado.meId ? h('span', { class: 'tag' }, ' (tú)') : null),
      p.id === estado.hostId ? h('span', { title: 'Anfitrión' }, '👑') : null,
      !p.connected ? h('span', { class: 'tag' }, 'reconectando…') : null,
      opciones.contador ? h('span', { class: 'count', title: 'Respuestas válidas' }, p.count) : null,
      opciones.contador && p.done ? h('span', { class: 'done', title: '¡Ya terminó!' }, '✓') : null,
      opciones.puntos ? h('span', { class: 'score' }, fmt(p.score)) : null,
      opciones.echar && soyHost() && p.id !== estado.meId
        ? h('button', { class: 'btn small ghost', title: `Sacar a ${p.name}`, onclick: () => { if (confirm(`¿Sacar a ${p.name} de la sala?`)) enviar({ t: 'kick_player', playerId: p.id }); } }, '✕')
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
  const copiar = async () => {
    try { await navigator.clipboard.writeText(enlace); toast('Enlace copiado. ¡Pásaselo a tus amigos!'); }
    catch { prompt('Copia este enlace:', enlace); }
  };
  const salir = () => { enviar({ t: 'leave' }); guardarSesion(null); estado = null; vista = ''; history.replaceState(null, '', '/'); pintar(); };

  $app.append(h('section', { class: 'lobby' },
    h('div', { class: 'card stack' },
      h('h3', {}, 'Código de la sala'),
      h('div', { class: 'code-big' }, estado.code),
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
    jugadores.replaceChildren(listaJugadores({ echar: true }), h('p', { class: 'muted' }, `${estado.players.length} de 20 jugadores`));
    const cats = estado.categories || [];
    const nombreCat = s.category === 'mix' ? 'Mezcla de todo' : (cats.find(c => c.id === s.category)?.name ?? s.category);
    if (soyHost()) {
      const sel = (opciones, valor, cambio) => {
        const el = h('select', { onchange: e => cambio(e.target.value) }, opciones.map(([v, t]) => h('option', { value: v, selected: String(v) === String(valor) }, t)));
        return el;
      };
      const mandar = cambios => enviar({ t: 'update_settings', ...s, ...cambios });
      ajustes.replaceChildren(
        h('div', {}, h('label', {}, 'Categoría'), sel([['mix', 'Mezcla de todo'], ...cats.map(c => [c.id, c.name])], s.category, v => mandar({ category: v }))),
        h('div', {}, h('label', {}, 'Rondas'), sel(estado.options.rounds.map(n => [n, `${n} rondas`]), s.rounds, v => mandar({ rounds: Number(v) }))),
        h('div', {}, h('label', {}, 'Tiempo por ronda'), sel(estado.options.times.map(n => [n, `${n} segundos`]), s.roundTime, v => mandar({ roundTime: Number(v) }))),
      );
      pie.replaceChildren(h('button', { class: 'btn gold big', onclick: () => enviar({ t: 'start_match' }) }, estado.players.length > 1 ? '¡Empezar partida!' : 'Empezar (aún estás solo)'));
    } else {
      ajustes.replaceChildren(
        h('div', {}, h('label', {}, 'Categoría'), h('div', { class: 'setting-value' }, nombreCat)),
        h('div', {}, h('label', {}, 'Rondas'), h('div', { class: 'setting-value' }, s.rounds)),
        h('div', {}, h('label', {}, 'Tiempo por ronda'), h('div', { class: 'setting-value' }, `${s.roundTime} s`)),
      );
      const host = estado.players.find(p => p.id === estado.hostId);
      pie.replaceChildren(h('p', { class: 'muted' }, `Esperando a que ${host ? host.name : 'el anfitrión'} empiece la partida…`));
    }
  });
}

function pantallaIntro() {
  const r = estado.round;
  const cuenta = h('div', { class: 'count' }, '3');
  $app.append(h('section', { class: 'intro' },
    h('div', { class: 'stack', style: 'align-items:center' },
      h('h3', {}, `Ronda ${r.n} de ${r.total}`),
      h('span', { class: 'category-pill' }, r.category),
      h('h1', { style: 'max-width:20ch' }, r.prompt),
      cuenta,
    ),
  ));
  const tic = () => { cuenta.textContent = Math.max(1, Math.ceil((r.startsAt - ahora()) / 1000)); };
  tic();
  reloj = setInterval(tic, 200);
  actualizar.clear();
}

function pantallaRonda() {
  const r = estado.round;
  const barra = h('div');
  const timer = h('div', { class: 'timer', style: 'flex:1' }, barra);
  const segundos = h('span', { class: 'timer-text' });
  const input = h('input', { class: 'input', maxlength: 60, placeholder: 'Escribe una respuesta y pulsa Intro', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'send' });
  const form = h('form', { class: 'answer-form' }, input, h('button', { class: 'btn', type: 'submit' }, 'Enviar'));
  const aviso = h('div', { class: 'feedback' });
  const mias = h('div', { class: 'my-answers' });
  const lado = h('div');
  const terminado = h('button', { class: 'btn secondary', onclick: () => enviar({ t: 'mark_done' }) }, '¡Ya terminé!');
  const resumen = h('span', { class: 'muted' });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const texto = input.value.trim();
    if (!texto) return;
    enviar({ t: 'submit_answer', text: texto, cid: ++cid });
    input.value = '';
    input.focus();
  });

  $app.append(h('section', { class: 'play' },
    h('div', { class: 'card stack' },
      h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', { class: 'category-pill' }, r.category), h('h3', {}, `Ronda ${r.n} de ${r.total}`)),
      h('div', { class: 'prompt' }, r.prompt),
      h('div', { class: 'row' }, timer, segundos),
      form,
      aviso,
      h('div', { class: 'row', style: 'justify-content:space-between' }, resumen, terminado),
      mias,
    ),
    h('aside', { class: 'card stack' }, h('h3', {}, 'Jugadores'), lado),
  ));
  input.focus();
  pantallaRonda.aviso = aviso;
  pantallaRonda.form = form;

  const total = r.endsAt - r.startsAt;
  const tic = () => {
    const quedan = Math.max(0, r.endsAt - ahora());
    barra.style.width = `${(quedan / total) * 100}%`;
    timer.classList.toggle('low', quedan < 5000);
    segundos.textContent = Math.ceil(quedan / 1000);
    if (quedan <= 0) input.disabled = true;
  };
  tic();
  reloj = setInterval(tic, 100);

  let vistas = 0;
  alActualizar(() => {
    const lista = estado.me?.answers || [];
    if (lista.length !== vistas) {
      mias.replaceChildren(...lista.map((a, i) => chip(a.answer, a.rarity, { pop: i >= vistas })).reverse());
      vistas = lista.length;
    }
    const posibles = lista.reduce((t, a) => t + PUNTOS[a.rarity], 0);
    resumen.textContent = lista.length ? `${lista.length} válidas · hasta ${fmt(posibles)} pts si nadie más las pone` : 'Escribe todas las que se te ocurran';
    const me = yo();
    terminado.disabled = !!me?.done;
    terminado.textContent = me?.done ? 'Esperando al resto…' : '¡Ya terminé!';
    lado.replaceChildren(listaJugadores({ contador: true }));
  });
}

function feedback(msg) {
  const aviso = pantallaRonda.aviso;
  if (!aviso || !aviso.isConnected) return;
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
  if (msg.status === 'invalid') {
    const f = pantallaRonda.form;
    f.classList.remove('shake');
    void f.offsetWidth;
    f.classList.add('shake');
  }
}

function pantallaResultados() {
  const rv = estado.reveal;
  const r = estado.round;
  const filas = h('div', { class: 'stack' });
  for (const fila of rv.rows) {
    const p = estado.players.find(x => x.id === fila.id) || { id: fila.id, name: fila.name };
    filas.append(h('div', { class: 'result-row' },
      h('div', { class: 'head' },
        h('div', { class: 'row' }, avatar(p), h('strong', {}, fila.name), h('span', { class: 'muted' }, `${fila.items.length} respuestas`)),
        h('span', { class: 'gain' }, `+${fmt(fila.roundPoints)}`),
      ),
      fila.items.length
        ? h('div', { class: 'chips' }, fila.items.map(it => chip(it.answer, it.rarity, {
            pts: fmt(it.points), jinx: it.jinx.length > 0, best: it.best,
            title: it.jinx.length ? `¡Jinx con ${it.jinx.join(', ')}! Puntos repartidos` : `${RAREZAS[it.rarity]} · única`,
          })), fila.bonus ? chip('Mejor jugada', 4, { pts: `+${fila.bonus}` }) : null)
        : h('span', { class: 'muted' }, 'Ninguna respuesta válida esta ronda'),
    ));
  }
  const siguiente = h('button', { class: 'btn gold', onclick: () => enviar({ t: 'next_round' }) });
  const espera = h('span', { class: 'muted' });

  $app.append(h('section', { class: 'stack' },
    h('div', { class: 'row', style: 'justify-content:space-between' },
      h('div', { class: 'stack', style: 'gap:6px' }, h('h3', {}, `Resultados · ronda ${r.n} de ${r.total}`), h('h2', {}, r.prompt)),
      h('div', { class: 'row' }, espera, soyHost() ? siguiente : null),
    ),
    rv.best
      ? h('div', { class: 'best-banner row' }, '⭐', h('span', {}, h('strong', {}, 'Mejor jugada: '), `${rv.best.name} con `), chip(rv.best.answer, rv.best.rarity), h('span', { class: 'muted' }, '+500 pts de bonus'))
      : h('div', { class: 'best-banner' }, 'Esta ronda nadie ha conseguido una respuesta única. ¡Todo Jinx!'),
    h('div', { class: 'reveal-grid' },
      filas,
      h('aside', { class: 'stack' },
        h('div', { class: 'card stack' }, h('h3', {}, 'Clasificación'), listaJugadores({ puntos: true, orden: true })),
        rv.missed.length ? h('div', { class: 'card stack' },
          h('h3', {}, 'Nadie dijo…'),
          h('div', { class: 'chips row' }, rv.missed.map(m => chip(m.answer, m.rarity))),
          h('span', { class: 'muted' }, `${fmt(rv.totalAnswers)} respuestas válidas en total`),
        ) : null,
      ),
    ),
  ));
  const tic = () => {
    const s = Math.max(0, Math.ceil((rv.endsAt - ahora()) / 1000));
    const ultima = r.n >= r.total;
    siguiente.textContent = ultima ? 'Ver el podio' : 'Siguiente ronda';
    espera.textContent = `${ultima ? 'Podio' : 'Siguiente ronda'} en ${s} s`;
  };
  tic();
  reloj = setInterval(tic, 250);
  actualizar.clear();
}

function pantallaPodio() {
  const { ranking, awards } = estado.podium;
  const lugares = [1, 0, 2].map(i => ranking[i]).map((p, k) => p ? h('div', { class: `step p${[2, 1, 3][k]}` },
    h('div', { class: 'who' }, p.name),
    h('div', { class: 'muted' }, `${fmt(p.score)} pts`),
    h('div', { class: 'block' }, [2, 1, 3][k]),
  ) : h('div', { class: 'step' }));
  $app.append(h('section', { class: 'stack' },
    h('h1', { class: 'center' }, ranking[0] ? `¡${ranking[0].name} gana!` : 'Fin de la partida'),
    h('div', { class: 'podium' }, lugares),
    h('div', { class: 'awards' }, awards.map(a => h('div', { class: 'award' }, h('div', { class: 't' }, a.title), h('div', { class: 'n' }, a.name), h('div', { class: 'muted' }, a.detail)))),
    ranking.length > 3 ? h('div', { class: 'card stack' }, h('h3', {}, 'Clasificación completa'),
      h('ol', { class: 'players', style: 'padding:0' }, ranking.map((p, i) => h('li', { class: 'player' }, h('strong', {}, `${i + 1}.`), h('span', { class: 'name' }, p.name), h('span', { class: 'score' }, fmt(p.score)))))) : null,
    h('div', { class: 'row', style: 'justify-content:center' },
      soyHost() ? h('button', { class: 'btn gold big', onclick: () => enviar({ t: 'play_again' }) }, 'Jugar otra vez') : h('p', { class: 'muted' }, 'El anfitrión puede empezar otra partida.')),
  ));
  actualizar.clear();
}

// ---------- arranque ----------
pintar();
conectar();
