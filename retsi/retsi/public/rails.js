// Laterales de la partida: a la derecha, Oscar en 3D posando; a la izquierda, una tragaperras
// de fichas de mentira para pasar el rato. Ninguno de los dos influye en la partida.
import { sfx } from './sfx.js';
import * as fx from './fx.js';

// ---------- Oscar ----------
// Modelo 3D de Oscar posando a la derecha. three.js va en un paquete aparte (oscar3d.bundle.js)
// que se descarga solo cuando hace falta, para que la portada cargue rápido.
function montarOscarLateral(raiz) {
  const escenario = document.createElement('div');
  escenario.className = 'oscar';
  const nombre = document.createElement('div');
  nombre.className = 'oscar-name';
  nombre.textContent = 'Oscar';
  raiz.append(escenario, nombre);
  let modelo = null;
  let pendiente = null;
  let cargando = false;
  const cargar = () => {
    if (cargando) return;
    cargando = true;
    import('./oscar3d.bundle.js').then(m => {
      modelo = m.montarOscar(escenario, {
        alPulsar: () => {
          sfx.whoosh();
          setTimeout(() => sfx.valid(3), 150);
          const r = escenario.getBoundingClientRect();
          fx.burst({ x: r.left + r.width / 2, y: r.top + r.height * 0.3 }, { color: ['#ffc43d', '#ff6b81', '#fff'], n: 18, fuerza: 1.2, forma: 'star' });
        },
      });
      if (pendiente != null) { modelo.hype(pendiente); pendiente = null; }
    }).catch(() => { escenario.textContent = 'No se ha podido cargar a Oscar'; });
  };
  // Se carga en cuanto el lateral se ve por primera vez.
  const mirar = setInterval(() => { if (raiz.getClientRects().length) { clearInterval(mirar); cargar(); } }, 500);
  return {
    hype(fuerte = false) {
      if (modelo) modelo.hype(fuerte);
      else pendiente = fuerte;
    },
  };
}

// ---------- tragaperras ----------
const SIMBOLOS = ['🍒', '🍋', '🔔', '⭐', '💎', '🐶', '👾', '7️⃣'];
const PESOS = [22, 20, 16, 13, 9, 8, 7, 5];
const PREMIOS = { '7️⃣': 777, '💎': 300, '🐶': 250, '👾': 200, '⭐': 150, '🔔': 100, '🍋': 80, '🍒': 60 };
const COSTE = 10;
const CLAVE = 'nj:fichas';

function sacar() {
  let r = Math.random() * PESOS.reduce((a, b) => a + b, 0);
  for (let i = 0; i < SIMBOLOS.length; i++) { r -= PESOS[i]; if (r < 0) return SIMBOLOS[i]; }
  return SIMBOLOS[0];
}

function montarTragaperras(raiz, { alTerminar } = {}) {
  let fichas = 100;
  try { const v = Number(localStorage.getItem(CLAVE)); if (Number.isFinite(v) && v >= 0 && localStorage.getItem(CLAVE) !== null) fichas = v; } catch {}
  const guardar = () => { try { localStorage.setItem(CLAVE, String(fichas)); } catch {} };

  const maquina = document.createElement('div');
  maquina.className = 'slot';
  maquina.innerHTML = `
    <div class="slot-lights">${'<i></i>'.repeat(10)}</div>
    <div class="slot-title">RETSI <span>SLOTS</span></div>
    <div class="slot-window">
      ${[0, 1, 2].map(i => `<div class="reel" data-i="${i}"><div class="strip"></div></div>`).join('')}
      <div class="payline"></div>
    </div>
    <div class="slot-msg">¡Tira de la palanca!</div>
    <div class="slot-bottom">
      <div class="slot-credits"><small>FICHAS</small><b>${fichas}</b></div>
      <button class="slot-spin" type="button">TIRAR <small>${COSTE}</small></button>
    </div>
    <button class="slot-lever" type="button" aria-label="Palanca"><span class="lever-stick"></span><span class="lever-ball"></span></button>
    <div class="slot-paytable" title="Premios">7️⃣7️⃣7️⃣ ×777 · 💎💎💎 ×300 · dos iguales ×2</div>`;
  raiz.append(maquina);

  const $creditos = maquina.querySelector('.slot-credits b');
  const $msg = maquina.querySelector('.slot-msg');
  const $spin = maquina.querySelector('.slot-spin');
  const $lever = maquina.querySelector('.slot-lever');
  const tiras = [...maquina.querySelectorAll('.strip')];
  const ALTO = 54; // alto de cada símbolo en px
  const actuales = ['7️⃣', '💎', '🍒'];
  tiras.forEach((t, i) => { t.innerHTML = `<span>${actuales[i]}</span>`; });

  const pintarFichas = (antes) => {
    if (antes != null && antes !== fichas) fx.countUp($creditos, antes, fichas, 600);
    else $creditos.textContent = fichas;
    $spin.innerHTML = fichas >= COSTE ? `TIRAR <small>${COSTE}</small>` : 'RECARGAR';
  };
  pintarFichas();

  let girando = false;
  const tirar = () => {
    if (girando) return;
    if (fichas < COSTE) {
      const antes = fichas;
      fichas = 100; guardar();
      pintarFichas(antes);
      $msg.textContent = 'Recarga gratis: +100 fichas';
      sfx.coins(10);
      fx.burst(maquina.querySelector('.slot-credits'), { color: ['#ffc43d', '#fff'], n: 16 });
      return;
    }
    girando = true;
    const antes = fichas;
    fichas -= COSTE; guardar(); pintarFichas(antes);
    maquina.classList.remove('win', 'jackpot');
    maquina.classList.add('spinning');
    $msg.textContent = '¡Girando!';
    $lever.classList.remove('pull'); void $lever.offsetWidth; $lever.classList.add('pull');
    sfx.lever();

    const resultado = [sacar(), sacar(), sacar()];
    // Un empujoncito para que de vez en cuando salgan dos iguales (más emoción).
    if (Math.random() < 0.18) resultado[1] = resultado[0];

    const ticker = setInterval(() => sfx.reelTick(), 70);
    let paradas = 0;
    tiras.forEach((tira, i) => {
      const n = 18 + i * 7;
      const items = [actuales[i]];
      for (let k = 0; k < n; k++) items.push(SIMBOLOS[(Math.random() * SIMBOLOS.length) | 0]);
      items.push(resultado[i]);
      tira.style.transition = 'none';
      tira.style.transform = 'translateY(0)';
      tira.innerHTML = items.map(s => `<span>${s}</span>`).join('');
      void tira.offsetWidth;
      const dur = 1100 + i * 450;
      tira.style.transition = `transform ${dur}ms cubic-bezier(.15,.65,.25,1.04)`;
      tira.style.transform = `translateY(-${(items.length - 1) * ALTO}px)`;
      setTimeout(() => {
        sfx.reelStop(i);
        fx.bump(tira.parentElement, 'reel-stop');
        actuales[i] = resultado[i];
        tira.style.transition = 'none';
        tira.innerHTML = `<span>${resultado[i]}</span>`;
        tira.style.transform = 'translateY(0)';
        if (++paradas === 3) { clearInterval(ticker); terminar(resultado); }
      }, dur + 20);
    });
  };

  const terminar = ([a, b, c]) => {
    girando = false;
    maquina.classList.remove('spinning');
    let premio = 0;
    if (a === b && b === c) premio = PREMIOS[a];
    else if (a === b || b === c || a === c) premio = COSTE * 2;
    const antes = fichas;
    if (premio) {
      fichas += premio; guardar(); pintarFichas(antes);
      const jackpot = a === b && b === c;
      maquina.classList.add(jackpot ? 'jackpot' : 'win');
      $msg.textContent = jackpot ? `¡¡JACKPOT!! +${premio}` : `¡Premio! +${premio}`;
      if (jackpot) {
        sfx.jackpot();
        fx.confetti({ duracion: 2500, cantidad: 120 });
        fx.flash('#ffc43d', 0.35);
        fx.floatText(maquina, a === '7️⃣' ? '¡777!' : '¡JACKPOT!', { color: '#ffc43d', grande: true });
      } else {
        sfx.coins(6);
        fx.floatText(maquina.querySelector('.slot-window'), `+${premio}`, { color: '#3ddc97' });
      }
      fx.burst(maquina.querySelector('.slot-window'), { color: ['#ffc43d', '#fff', '#ff6b81'], n: jackpot ? 30 : 12, fuerza: jackpot ? 1.8 : 1, forma: 'star' });
    } else {
      $msg.textContent = ['Casi…', 'Otra vez', 'La próxima es la buena', 'Nada esta vez'][(Math.random() * 4) | 0];
      sfx.repeated();
    }
    alTerminar?.();
  };

  for (const b of [$spin, $lever]) {
    b.addEventListener('pointerdown', e => e.preventDefault()); // conserva el foco del campo de respuesta
    b.addEventListener('click', tirar);
  }
  maquina.querySelector('.slot-window').addEventListener('click', tirar);
}

// ---------- montaje ----------
export function montarLaterales({ alTerminarTirada } = {}) {
  const izq = document.createElement('aside');
  izq.className = 'rail rail-left';
  izq.setAttribute('aria-label', 'Tragaperras');
  const der = document.createElement('aside');
  der.className = 'rail rail-right';
  der.setAttribute('aria-label', 'Oscar');
  const plegar = document.createElement('button');
  plegar.type = 'button';
  plegar.className = 'rail-toggle';
  plegar.textContent = '🎰';
  plegar.title = 'Tragaperras';
  plegar.addEventListener('pointerdown', e => e.preventDefault());
  plegar.addEventListener('click', () => { izq.classList.toggle('open'); sfx.select(); });
  document.body.append(izq, der, plegar);
  montarTragaperras(izq, { alTerminar: alTerminarTirada });
  return montarOscarLateral(der);
}
