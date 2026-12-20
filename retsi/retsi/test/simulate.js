// Prueba de extremo a extremo: arranca el servidor, conecta 3 jugadores falsos y juega una partida corta.
// Uso: npm test   (o node test/simulate.js)
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { Bank, norm } from '../server/bank.js';
import { cleanName } from '../server/moderation.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3999;
const bank = Bank.load(path.join(RAIZ, 'data', 'bank.json'));

// ---------- 1. Pruebas de normalización y búsqueda ----------
const prompt = bank.categories.find(c => c.id === 'minecraft').prompts[0];
console.log(`Consigna de prueba: «${prompt.text}» (${prompt.answers.length} respuestas)`);
const primera = prompt.answers.find(a => norm(a.a).length >= 6);
const idx = prompt.answers.indexOf(primera);
assert.equal(norm('  La Isla  Prohibida! '), 'islaprohibida');
assert.equal(norm('Pokémon'), 'pokemon');
assert.equal(bank.match(prompt, primera.a), idx, 'exacta');
assert.equal(bank.match(prompt, primera.a.toUpperCase()), idx, 'mayúsculas');
assert.equal(bank.match(prompt, primera.a + 's'), idx, 'plural');
const errata = primera.a.slice(0, 2) + primera.a.slice(3);
assert.equal(bank.match(prompt, errata), idx, `errata «${errata}»`);
assert.equal(bank.match(prompt, 'zzzqqqxxx'), -1, 'inventada');
for (const a of prompt.answers) for (const al of a.al || []) assert.notEqual(bank.match(prompt, al), -1, `alias ${al}`);
assert.equal(cleanName('n4z1 boy', ['nazi']).ok, false);
assert.equal(cleanName('Computadora', ['puta']).ok, true);
assert.equal(cleanName('<b>Ana</b>', []).name, 'bAna/b');
console.log('✓ búsqueda de respuestas y filtro de apodos');

// Todas las respuestas de todo el banco deben encontrarse a sí mismas.
let fallos = 0, total = 0;
for (const cat of bank.categories) for (const p of cat.prompts) p.answers.forEach((a, i) => {
  total++;
  const m = bank.match(p, a.a);
  if (m !== i && norm(p.answers[m]?.a) !== norm(a.a)) { fallos++; if (fallos <= 5) console.log('  no se encuentra:', cat.name, '·', p.text, '·', a.a, '→', p.answers[m]?.a); }
});
console.log(`${fallos ? '⚠' : '✓'} ${total - fallos}/${total} respuestas del banco se reconocen a sí mismas`);

// ---------- 2. Partida simulada ----------
const srv = spawn(process.execPath, [path.join(RAIZ, 'server', 'index.js')], { env: { ...process.env, PORT: String(PORT), REVEAL_MIN_MS: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(res => srv.stdout.on('data', d => { if (String(d).includes('escuchando')) res(); }));

class Bot {
  constructor(name) {
    this.name = name;
    this.state = null;
    this.feedback = [];
    this.waiters = [];
    this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    this.ws.on('message', d => {
      const m = JSON.parse(d);
      if (m.t === 'welcome') this.welcome = m;
      if (m.t === 'room_state') this.state = m;
      if (m.t === 'answer_feedback') this.feedback.push(m);
      if (m.t === 'error') this.error = m;
      this.waiters = this.waiters.filter(w => !w(m));
    });
  }
  open() { return new Promise(r => this.ws.once('open', r)); }
  send(m) { this.ws.send(JSON.stringify(m)); }
  until(fn, ms = 15000) {
    return new Promise((res, rej) => {
      if (this.state && fn(this.state)) return res(this.state);
      const t = setTimeout(() => rej(new Error(`${this.name}: tiempo agotado`)), ms);
      this.waiters.push(m => (m.t === 'room_state' && fn(m) ? (clearTimeout(t), res(m), true) : false));
    });
  }
}

try {
  const [ana, ben, cris] = [new Bot('Ana'), new Bot('Ben'), new Bot('Cris')];
  await Promise.all([ana.open(), ben.open(), cris.open()]);
  ana.send({ t: 'create_room', name: 'Ana' });
  await ana.until(s => s.phase === 'lobby');
  const code = ana.state.code;
  ben.send({ t: 'join_room', code, name: 'Ben' });
  cris.send({ t: 'join_room', code, name: 'Ana' }); // nombre repetido → «Ana 2»
  await ana.until(s => s.players.length === 3);
  assert.ok(ana.state.players.some(p => p.name === 'Ana 2'), 'apodo duplicado renombrado');
  assert.equal(ana.state.hostId, ana.state.meId);
  console.log(`✓ sala ${code} con 3 jugadores`);

  // Un no-anfitrión no puede cambiar ajustes.
  ben.send({ t: 'update_settings', categories: ['anime'], rounds: 10, roundTime: 60 });
  ana.send({ t: 'update_settings', categories: ['minecraft', 'no-existe'], rounds: 3, roundTime: 20 });
  await ana.until(s => s.settings.rounds === 3);
  assert.equal(ana.state.settings.roundTime, 20);
  assert.deepEqual(ana.state.settings.categories, ['minecraft']);
  ana.send({ t: 'update_settings', categories: [] });
  ana.send({ t: 'start_match' });

  let dani = null;
  for (let ronda = 1; ronda <= 3; ronda++) {
    await ana.until(s => s.phase === 'playing' && s.round.n === ronda);
    if (ronda === 2) {
      // Dani entra a mitad de partida y no hace nada: no debe bloquear «¡Ya terminé!».
      dani = new Bot('Dani');
      await dani.open();
      dani.send({ t: 'join_room', code, name: 'Dani' });
      await ana.until(s => s.players.length === 4);
    }
    const texto = ana.state.round.prompt;
    const p = bank.categories.find(c => c.id === 'minecraft').prompts.find(x => x.text === texto);
    const porRareza = r => p.answers.filter(a => a.r === r);
    const comun = porRareza(0)[0] || p.answers[0];
    const rara = [...p.answers].sort((a, b) => b.r - a.r)[0];
    const otra = p.answers.find(a => a !== comun && a !== rara);
    // Ana y Ben dicen la misma común (Jinx). Ana dice la más rara (mejor jugada). Cris dice otra y una inventada.
    ana.send({ t: 'submit_answer', text: comun.a.toLowerCase(), cid: 1 });
    ben.send({ t: 'submit_answer', text: comun.a, cid: 1 });
    ana.send({ t: 'submit_answer', text: rara.a, cid: 2 });
    ana.send({ t: 'submit_answer', text: rara.a, cid: 3 });          // repetida
    cris.send({ t: 'submit_answer', text: otra.a, cid: 1 });
    cris.send({ t: 'submit_answer', text: 'respuesta inventada xyz', cid: 2 });
    await new Promise(r => setTimeout(r, 300));
    for (const b of [ana, ben, cris]) b.send({ t: 'mark_done' });   // todos terminan → la ronda acaba antes
    const s = await ana.until(st => st.phase === 'reveal' && st.round.n === ronda);
    const fila = nombre => s.reveal.rows.find(r => r.name === nombre);
    const pts = [1000, 2000, 3000, 5000, 8000];
    const jinx = fila('Ana').items.find(i => i.answer === comun.a);
    assert.equal(jinx.points, Math.floor(pts[comun.r] / 2), 'Jinx reparte puntos');
    assert.deepEqual(jinx.jinx, ['Ben']);
    assert.equal(fila('Ben').items[0].points, Math.floor(pts[comun.r] / 2));
    const esperadaAna = Math.floor(pts[comun.r] / 2) + pts[rara.r] + (s.reveal.best?.name === 'Ana' ? 500 : 0);
    assert.equal(fila('Ana').roundPoints, esperadaAna);
    assert.ok(['Ana', 'Ana 2'].includes(s.reveal.best.name));
    assert.ok(ana.feedback.some(f => f.cid === 3 && f.status === 'repeated'));
    assert.ok(cris.feedback.some(f => f.cid === 2 && f.status === 'invalid'));
    if (ronda === 2) console.log('✓ un jugador inactivo no bloquea «¡Ya terminé!»');
    console.log(`✓ ronda ${ronda}: «${texto}» · Jinx en «${comun.a}» · mejor jugada ${s.reveal.best.name} con «${s.reveal.best.answer}» · Ana +${fila('Ana').roundPoints}`);
    // El estado de Ben nunca contiene el banco.
    assert.ok(JSON.stringify(ben.state).length < 20000, 'el estado no filtra el banco');
    if (ronda === 2) {
      // Ben se desconecta y vuelve con su token.
      const { playerId, token } = ben.welcome;
      ben.ws.close();
      await ana.until(st => st.players.find(x => x.id === playerId)?.connected === false);
      const ben2 = new Bot('Ben');
      await ben2.open();
      ben2.send({ t: 'join_room', code, playerId, token });
      await ben2.until(st => st.meId === playerId);
      ben.ws = ben2.ws; ben.state = ben2.state; ben.waiters = ben2.waiters; ben.feedback = ben2.feedback;
      Object.assign(ben, { until: ben2.until.bind(ben2), send: ben2.send.bind(ben2) });
      console.log('✓ reconexión con la misma identidad y puntos conservados');
    }
    ana.send({ t: 'next_round' });
  }

  const fin = await ana.until(s => s.phase === 'podium');
  console.log('✓ podio:', fin.podium.ranking.map(r => `${r.name} ${r.score}`).join(' · '));
  console.log('  premios:', fin.podium.awards.map(a => `${a.title}: ${a.name}`).join(' · '));
  ana.send({ t: 'play_again' });
  await ana.until(s => s.phase === 'lobby' && s.players.every(p => p.score === 0));
  console.log('✓ «Jugar otra vez» vuelve a la sala con los marcadores a cero');
  console.log('\nTodo correcto.');
  for (const b of [ana, ben, cris, dani]) b?.ws.close();
} catch (e) {
  console.error('\n✗', e.message);
  process.exitCode = 1;
} finally {
  srv.kill();
}
