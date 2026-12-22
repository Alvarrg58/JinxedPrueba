// Salas y partidas. El servidor es la única fuente de verdad: fases, tiempo y puntos.
import { randomBytes, randomInt } from 'node:crypto';
import { RARITY_POINTS, RARITY_NAMES } from './bank.js';
import { cleanName } from './moderation.js';
import { normalizar as normalizarAvatar } from '../public/avatar.js';

export const CONFIG = {
  introMs: 4000,          // cuenta atrás antes de cada ronda
  revealMs: 25000,        // tiempo en la pantalla de resultados antes de seguir solo
  revealMinMs: Number(process.env.REVEAL_MIN_MS ?? 7000),     // el anfitrión no puede pasar de ronda antes de esto (para que dé tiempo a mirar)
  graceMs: 90000,         // tiempo para reconectar antes de sacar a un jugador
  emptyRoomMs: 10 * 60000,
  maxPlayers: 20,
  bestBonus: 500,
  maxAnswersPerRound: 150,
  maxAnswerLength: 60,
  roundsOptions: [3, 5, 8, 10],
  timeOptions: [20, 30, 45, 60],
};

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin I ni O para no confundir con 1 y 0

function nuevoCodigo(existe) {
  for (;;) {
    let c = '';
    for (let i = 0; i < 5; i++) c += LETRAS[randomInt(LETRAS.length)];
    if (!existe(c)) return c;
  }
}

function barajar(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function enviar(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

class Player {
  constructor(name, avatar) {
    this.avatar = normalizarAvatar(avatar);
    this.id = randomBytes(6).toString('hex');
    this.token = randomBytes(16).toString('hex');
    this.name = name;
    this.ws = null;
    this.connected = false;
    this.leftAt = 0;
    this.resetGame();
  }
  resetGame() {
    this.score = 0;
    this.done = false;
    this.activeRound = 0; // última ronda en la que envió algo o pulsó «¡Ya terminé!»
    this.stats = { jinxed: 0, unique: 0, sent: 0, best: null };
  }
}

class Room {
  constructor(lobby, code) {
    this.lobby = lobby;
    this.bank = lobby.bank;
    this.code = code;
    this.players = new Map();
    this.hostId = null;
    this.phase = 'lobby';
    this.settings = { categories: this.bank.categories.map(c => c.id), rounds: 5, roundTime: 30 };
    this.plan = [];
    this.round = null;
    this.reveal = null;
    this.podium = null;
    this.timer = null;
    this.emptySince = Date.now();
  }

  // ---------- jugadores ----------

  join(player, ws) {
    if (!this.players.has(player.id)) {
      this.players.set(player.id, player);
      if (this.phase !== 'lobby') player.done = false;
    }
    player.ws = ws;
    player.connected = true;
    player.leftAt = 0;
    this.emptySince = null;
    if (!this.hostId || !this.players.get(this.hostId)?.connected) this.hostId = player.id;
    this.broadcast();
  }

  disconnect(player) {
    player.connected = false;
    player.ws = null;
    player.leftAt = Date.now();
    if (this.hostId === player.id) this.pickHost();
    if (![...this.players.values()].some(p => p.connected)) this.emptySince = Date.now();
    this.checkAllDone();
    this.broadcast();
  }

  remove(playerId) {
    this.players.delete(playerId);
    if (this.hostId === playerId) this.pickHost();
    if (this.players.size === 0) this.emptySince = Date.now();
    this.checkAllDone();
    this.broadcast();
  }

  pickHost() {
    const siguiente = [...this.players.values()].find(p => p.connected);
    this.hostId = siguiente ? siguiente.id : null;
  }

  uniqueName(name, exceptId) {
    const usados = new Set([...this.players.values()].filter(p => p.id !== exceptId).map(p => p.name.toLowerCase()));
    if (!usados.has(name.toLowerCase())) return name;
    for (let i = 2; ; i++) {
      const candidato = `${name.slice(0, 13)} ${i}`;
      if (!usados.has(candidato.toLowerCase())) return candidato;
    }
  }

  // Limpieza periódica: saca a quien lleva mucho desconectado.
  tick(now) {
    for (const p of [...this.players.values()]) {
      if (!p.connected && p.leftAt && now - p.leftAt > CONFIG.graceMs) this.remove(p.id);
    }
  }

  // ---------- mensajes ----------

  handle(player, msg) {
    const esHost = player.id === this.hostId;
    switch (msg.t) {
      case 'update_avatar':
        player.avatar = normalizarAvatar(msg.avatar);
        this.broadcast();
        break;
      case 'update_settings':
        if (esHost && this.phase === 'lobby') this.updateSettings(msg);
        break;
      case 'start_match':
        if (esHost && this.phase === 'lobby') this.startMatch();
        break;
      case 'submit_answer':
        this.submit(player, msg);
        break;
      case 'mark_done':
        if (this.phase === 'playing') {
          player.done = true;
          player.activeRound = this.round.n;
          this.checkAllDone();
          this.broadcast();
        }
        break;
      case 'next_round':
        if (esHost && this.phase === 'reveal' && Date.now() >= this.reveal.nextAt) this.advance();
        break;
      case 'play_again':
        if (esHost && this.phase === 'podium') this.backToLobby();
        break;
      case 'kick_player':
        if (esHost && msg.playerId !== player.id && this.players.has(msg.playerId)) {
          const echado = this.players.get(msg.playerId);
          enviar(echado.ws, { t: 'kicked' });
          this.lobby.detach(echado);
          this.remove(echado.id);
        }
        break;
      default:
        break;
    }
  }

  updateSettings(msg) {
    // Varias categorías a la vez: una lista de ids válidos, nunca vacía.
    const validas = this.bank.categories.map(c => c.id);
    if (Array.isArray(msg.categories)) {
      const elegidas = validas.filter(id => msg.categories.includes(id));
      if (elegidas.length) this.settings.categories = elegidas;
    }
    if (CONFIG.roundsOptions.includes(msg.rounds)) this.settings.rounds = msg.rounds;
    if (CONFIG.timeOptions.includes(msg.roundTime)) this.settings.roundTime = msg.roundTime;
    this.broadcast();
  }

  // ---------- partida ----------

  startMatch() {
    // Se reparten las rondas entre las categorías elegidas, por turnos y en orden aleatorio,
    // para que no salgan tres seguidas de la misma.
    const cats = this.bank.categories.filter(c => this.settings.categories.includes(c.id));
    const mazos = barajar(cats).map(cat => barajar(cat.prompts).map(prompt => ({ cat, prompt })));
    this.plan = [];
    while (this.plan.length < this.settings.rounds && mazos.some(m => m.length)) {
      for (const m of barajar(mazos)) if (m.length && this.plan.length < this.settings.rounds) this.plan.push(m.pop());
    }
    for (const p of this.players.values()) {
      p.resetGame();
      if (p.connected) p.activeRound = 1; // en la primera ronda cuentan todos los que están
    }
    this.podium = null;
    this.startRound(1);
  }

  startRound(n) {
    clearTimeout(this.timer);
    const { cat, prompt } = this.plan[n - 1];
    const now = Date.now();
    const startsAt = now + CONFIG.introMs;
    this.round = {
      n,
      total: this.plan.length,
      cat,
      prompt,
      startsAt,
      endsAt: startsAt + this.settings.roundTime * 1000,
      subs: new Map(), // playerId → [{ idx, at }]
    };
    this.reveal = null;
    for (const p of this.players.values()) p.done = false;
    this.phase = 'intro';
    this.timer = setTimeout(() => this.beginPlaying(), CONFIG.introMs);
    this.broadcast();
  }

  beginPlaying() {
    this.phase = 'playing';
    this.timer = setTimeout(() => this.endRound(), this.round.endsAt - Date.now());
    this.broadcast();
  }

  submit(player, msg) {
    const r = this.round;
    const cid = msg.cid;
    const texto = String(msg.text ?? '').slice(0, CONFIG.maxAnswerLength).trim();
    if (this.phase !== 'playing' || !r || Date.now() > r.endsAt + 750) {
      return enviar(player.ws, { t: 'answer_feedback', cid, status: 'late', text: texto });
    }
    if (!texto) return;
    player.activeRound = r.n;
    const lista = r.subs.get(player.id) || [];
    if (lista.length >= CONFIG.maxAnswersPerRound) {
      return enviar(player.ws, { t: 'answer_feedback', cid, status: 'limit', text: texto });
    }
    const idx = this.bank.match(r.prompt, texto);
    if (idx === -1) {
      return enviar(player.ws, { t: 'answer_feedback', cid, status: 'invalid', text: texto });
    }
    const ans = r.prompt.answers[idx];
    if (lista.some(s => s.idx === idx)) {
      return enviar(player.ws, { t: 'answer_feedback', cid, status: 'repeated', text: texto, answer: ans.a, rarity: ans.r });
    }
    lista.push({ idx, at: Date.now() });
    r.subs.set(player.id, lista);
    enviar(player.ws, { t: 'answer_feedback', cid, status: 'valid', text: texto, answer: ans.a, rarity: ans.r });
    this.broadcastSoon(); // los demás ven cuántas respuestas lleva cada uno (agrupado)
  }

  // ¿Juega de verdad? Conectado y con actividad en esta ronda o en la anterior.
  // Así, alguien que se ha ido a por un vaso de agua no bloquea «¡Ya terminé!».
  isActive(p) {
    return p.connected && this.round && p.activeRound >= this.round.n - 1;
  }

  checkAllDone() {
    if (this.phase !== 'playing') return;
    const activos = [...this.players.values()].filter(p => this.isActive(p));
    if (activos.length > 0 && activos.every(p => p.done)) this.endRound();
  }

  endRound() {
    if (this.phase !== 'playing') return;
    clearTimeout(this.timer);
    const r = this.round;
    const answers = r.prompt.answers;

    // ¿Quién dio cada respuesta? (para el Jinx)
    const quien = new Map();
    for (const [pid, lista] of r.subs) {
      for (const s of lista) {
        if (!quien.has(s.idx)) quien.set(s.idx, []);
        quien.get(s.idx).push(pid);
      }
    }

    // Mejor jugada: la respuesta más valiosa que solo dio una persona (empate → la primera en llegar).
    let best = null;
    for (const [pid, lista] of r.subs) {
      for (const s of lista) {
        if (quien.get(s.idx).length !== 1) continue;
        const base = RARITY_POINTS[answers[s.idx].r];
        if (!best || base > best.base || (base === best.base && s.at < best.at)) {
          best = { pid, idx: s.idx, base, at: s.at };
        }
      }
    }

    const filas = [];
    for (const p of this.players.values()) {
      const lista = r.subs.get(p.id) || [];
      const items = lista.map(s => {
        const a = answers[s.idx];
        const comparten = quien.get(s.idx);
        const points = Math.floor(RARITY_POINTS[a.r] / comparten.length);
        return {
          answer: a.a,
          rarity: a.r,
          points,
          jinx: comparten.filter(id => id !== p.id).map(id => this.players.get(id)?.name ?? '—'),
          best: !!best && best.pid === p.id && best.idx === s.idx,
        };
      }).sort((x, y) => y.points - x.points);
      const bonus = best && best.pid === p.id ? CONFIG.bestBonus : 0;
      const roundPoints = items.reduce((t, it) => t + it.points, 0) + bonus;
      p.score += roundPoints;
      p.stats.sent += items.length;
      for (const it of items) {
        if (it.jinx.length) p.stats.jinxed++;
        else p.stats.unique++;
        if (!p.stats.best || it.points > p.stats.best.points) p.stats.best = { answer: it.answer, rarity: it.rarity, points: it.points };
      }
      filas.push({ id: p.id, name: p.name, items, bonus, roundPoints });
    }
    filas.sort((a, b) => b.roundPoints - a.roundPoints);

    // Unas cuantas respuestas raras que nadie dijo, para aprender.
    const nadie = barajar(answers.map((a, i) => ({ ...a, i })).filter(a => a.r >= 2 && !quien.has(a.i)))
      .sort((a, b) => b.r - a.r)
      .slice(0, 6)
      .map(a => ({ answer: a.a, rarity: a.r }));

    this.reveal = {
      rows: filas,
      best: best ? { name: this.players.get(best.pid)?.name, answer: answers[best.idx].a, rarity: answers[best.idx].r } : null,
      missed: nadie,
      totalAnswers: answers.length,
      endsAt: Date.now() + CONFIG.revealMs,
      nextAt: Date.now() + CONFIG.revealMinMs,
    };
    this.phase = 'reveal';
    this.timer = setTimeout(() => this.advance(), CONFIG.revealMs);
    this.broadcast();
  }

  advance() {
    clearTimeout(this.timer);
    if (this.round && this.round.n < this.plan.length) this.startRound(this.round.n + 1);
    else this.finish();
  }

  finish() {
    const jugadores = [...this.players.values()];
    const ranking = jugadores
      .map(p => ({ id: p.id, name: p.name, score: p.score }))
      .sort((a, b) => b.score - a.score);
    const premio = (titulo, fn, formato) => {
      const mejor = jugadores
        .map(p => ({ p, v: fn(p) }))
        .filter(x => x.v && (typeof x.v === 'number' ? x.v > 0 : true))
        .sort((a, b) => (typeof b.v === 'number' ? b.v - a.v : b.v.points - a.v.points))[0];
      return mejor ? { title: titulo, id: mejor.p.id, name: mejor.p.name, detail: formato(mejor.v) } : null;
    };
    const awards = [
      premio('Mejor respuesta', p => p.stats.best, v => `${v.answer} · ${RARITY_NAMES[v.rarity]} · ${v.points.toLocaleString('es-ES')} pts`),
      premio('Más respuestas únicas', p => p.stats.unique, v => `${v} ${v === 1 ? 'respuesta' : 'respuestas'} sin Jinx`),
      premio('Más veces Jinxed', p => p.stats.jinxed, v => `${v} ${v === 1 ? 'respuesta compartida' : 'respuestas compartidas'}`),
      premio('Más respuestas válidas', p => p.stats.sent, v => `${v} ${v === 1 ? 'respuesta' : 'respuestas'}`),
    ].filter(Boolean);
    this.podium = { ranking, awards };
    this.phase = 'podium';
    this.round = null;
    this.reveal = null;
    this.broadcast();
  }

  backToLobby() {
    clearTimeout(this.timer);
    for (const p of this.players.values()) p.resetGame();
    this.phase = 'lobby';
    this.round = null;
    this.reveal = null;
    this.podium = null;
    this.broadcast();
  }

  // ---------- estado para los clientes ----------

  // Parte del estado que es igual para todos. Se serializa una sola vez por envío.
  sharedState() {
    const r = this.round;
    const s = {
      t: 'room_state',
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      serverNow: Date.now(),
      settings: this.settings,
      players: [...this.players.values()].map(p => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        score: p.score,
        connected: p.connected,
        done: p.done,
        active: this.phase === 'playing' ? !!this.isActive(p) : true,
        count: r ? (r.subs.get(p.id)?.length ?? 0) : 0,
      })),
    };
    if (this.phase === 'lobby') {
      s.categories = this.bank.publicCategories();
      s.options = { rounds: CONFIG.roundsOptions, times: CONFIG.timeOptions };
    }
    if (r) {
      s.round = { n: r.n, total: r.total, category: r.cat.name, prompt: r.prompt.text, startsAt: r.startsAt, endsAt: r.endsAt };
    }
    if (this.reveal) s.reveal = this.reveal;
    if (this.podium) s.podium = this.podium;
    return s;
  }

  // Lo que solo ve cada jugador: sus respuestas de la ronda.
  meFor(player) {
    const r = this.round;
    if (!r) return null;
    const mias = r.subs.get(player.id) || [];
    return { answers: mias.map(x => ({ answer: r.prompt.answers[x.idx].a, rarity: r.prompt.answers[x.idx].r })) };
  }

  stateFor(player) {
    const me = this.meFor(player);
    return { ...this.sharedState(), meId: player.id, ...(me ? { me } : {}) };
  }

  broadcast() {
    clearTimeout(this.pendiente);
    this.pendiente = null;
    const base = JSON.stringify(this.sharedState()).slice(0, -1);
    for (const p of this.players.values()) {
      if (!p.connected || !p.ws || p.ws.readyState !== 1) continue;
      const me = this.meFor(p);
      p.ws.send(`${base},"meId":${JSON.stringify(p.id)}${me ? `,"me":${JSON.stringify(me)}` : ''}}`);
    }
  }

  // Agrupa varios cambios seguidos (muchas respuestas a la vez) en un solo envío.
  broadcastSoon() {
    if (this.pendiente) return;
    this.pendiente = setTimeout(() => this.broadcast(), 60);
  }

  destroy() {
    clearTimeout(this.timer);
    clearTimeout(this.pendiente);
  }
}

// Gestiona conexiones y salas.
export class Lobby {
  constructor(bank, blocklist) {
    this.bank = bank;
    this.blocklist = blocklist;
    this.rooms = new Map();
    setInterval(() => this.cleanup(), 15000).unref();
  }

  connect(ws) {
    const conn = { ws, player: null, room: null, tokens: 20, last: Date.now() };
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', data => {
      // Límite sencillo: 20 mensajes por segundo como máximo.
      const now = Date.now();
      conn.tokens = Math.min(20, conn.tokens + ((now - conn.last) / 1000) * 20);
      conn.last = now;
      if (conn.tokens < 1) return;
      conn.tokens -= 1;
      let msg;
      try { msg = JSON.parse(data); } catch { return; }
      if (!msg || typeof msg.t !== 'string') return;
      this.onMessage(conn, msg);
    });
    ws.on('close', () => {
      if (conn.player && conn.room && conn.player.ws === ws) conn.room.disconnect(conn.player);
    });
  }

  onMessage(conn, msg) {
    if (msg.t === 'ping') return enviar(conn.ws, { t: 'pong', t0: msg.t0, now: Date.now() });
    if (msg.t === 'create_room') return this.create(conn, msg);
    if (msg.t === 'join_room') return this.join(conn, msg);
    if (msg.t === 'leave') {
      if (conn.player && conn.room) {
        conn.room.remove(conn.player.id);
        conn.player = null;
        conn.room = null;
      }
      return;
    }
    if (conn.player && conn.room) conn.room.handle(conn.player, msg);
  }

  create(conn, msg) {
    const limpio = cleanName(msg.name, this.blocklist);
    if (!limpio.ok) return enviar(conn.ws, { t: 'error', msg: limpio.error });
    const code = nuevoCodigo(c => this.rooms.has(c));
    const room = new Room(this, code);
    this.rooms.set(code, room);
    const player = new Player(limpio.name, msg.avatar);
    this.bind(conn, room, player);
  }

  join(conn, msg) {
    const code = String(msg.code ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
    const room = this.rooms.get(code);
    if (!room) return enviar(conn.ws, { t: 'error', msg: 'No existe ninguna sala con ese código.', code: 'no_room' });

    // ¿Reconexión con la misma identidad?
    const previo = msg.playerId && room.players.get(msg.playerId);
    if (previo && previo.token === msg.token) {
      if (msg.avatar) previo.avatar = normalizarAvatar(msg.avatar);
      if (previo.ws && previo.ws !== conn.ws) previo.ws.close(4000, 'Abierto en otra pestaña');
      return this.bind(conn, room, previo);
    }
    if (msg.playerId && !previo && !msg.name) {
      return enviar(conn.ws, { t: 'error', msg: 'Has salido de la sala. Vuelve a entrar con tu apodo.', code: 'expired' });
    }

    const limpio = cleanName(msg.name, this.blocklist);
    if (!limpio.ok) return enviar(conn.ws, { t: 'error', msg: limpio.error });
    if (room.players.size >= CONFIG.maxPlayers) return enviar(conn.ws, { t: 'error', msg: 'La sala está llena.' });
    const player = new Player(room.uniqueName(limpio.name), msg.avatar);
    this.bind(conn, room, player);
  }

  bind(conn, room, player) {
    conn.player = player;
    conn.room = room;
    enviar(conn.ws, { t: 'welcome', code: room.code, playerId: player.id, token: player.token, name: player.name });
    room.join(player, conn.ws);
  }

  detach(player) {
    if (player.ws) player.ws.close(4001, 'Expulsado');
  }

  cleanup() {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      room.tick(now);
      if (room.emptySince && now - room.emptySince > CONFIG.emptyRoomMs) {
        room.destroy();
        this.rooms.delete(code);
      }
    }
  }
}
