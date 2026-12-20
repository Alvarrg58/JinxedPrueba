// Laterales de la partida: a la derecha, un perro haciendo el «six seven»; a la izquierda, una
// tragaperras de fichas de mentira para pasar el rato. Ninguno de los dos influye en la partida.
import { sfx } from './sfx.js';
import * as fx from './fx.js';

const O = '#1b1033';

// ---------- perro ----------
// Perrito de dibujos sentado como una persona, con las dos patas delanteras arriba
// subiendo y bajando por turnos (el gesto del «6-7»).
const PERRO_SVG = `
<svg class="dog-svg" viewBox="0 0 200 250" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <g stroke="${O}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="100" cy="238" rx="62" ry="9" fill="#000" opacity=".25" stroke="none"/>
    <path class="dog-tail" d="M140 200 Q178 196 176 160 Q170 182 142 184Z" fill="#e0a35a"/>
    <ellipse cx="100" cy="190" rx="46" ry="48" fill="#e0a35a"/>
    <ellipse cx="100" cy="198" rx="28" ry="34" fill="#fbe7c6" stroke="none"/>
    <ellipse cx="74" cy="232" rx="20" ry="9" fill="#fbe7c6"/>
    <ellipse cx="126" cy="232" rx="20" ry="9" fill="#fbe7c6"/>
    <g class="dog-arm dog-arm-l">
      <path d="M68 168 Q44 150 40 122" fill="none" stroke="${O}" stroke-width="20"/>
      <path d="M68 168 Q44 150 40 122" fill="none" stroke="#e0a35a" stroke-width="13"/>
      <ellipse cx="38" cy="114" rx="16" ry="10" fill="#fbe7c6"/>
    </g>
    <g class="dog-arm dog-arm-r">
      <path d="M132 168 Q156 150 160 122" fill="none" stroke="${O}" stroke-width="20"/>
      <path d="M132 168 Q156 150 160 122" fill="none" stroke="#e0a35a" stroke-width="13"/>
      <ellipse cx="162" cy="114" rx="16" ry="10" fill="#fbe7c6"/>
    </g>
    <g class="dog-head">
      <path d="M52 62 Q30 70 34 112 Q48 112 60 92Z" fill="#8a5a2b"/>
      <path d="M148 62 Q170 70 166 112 Q152 112 140 92Z" fill="#8a5a2b"/>
      <ellipse cx="100" cy="84" rx="50" ry="46" fill="#e0a35a"/>
      <ellipse cx="100" cy="104" rx="30" ry="22" fill="#fbe7c6"/>
      <ellipse cx="80" cy="78" rx="7" ry="8.5" fill="${O}" stroke="none"/>
      <ellipse cx="120" cy="78" rx="7" ry="8.5" fill="${O}" stroke="none"/>
      <circle cx="82.5" cy="75" r="2.6" fill="#fff" stroke="none"/>
      <circle cx="122.5" cy="75" r="2.6" fill="#fff" stroke="none"/>
      <ellipse cx="100" cy="94" rx="10" ry="7" fill="${O}" stroke="none"/>
      <path d="M100 101 V108 M88 108 Q100 118 112 108" fill="none" stroke-width="3"/>
      <path class="dog-tongue" d="M95 112 Q95 128 101 128 Q107 128 106 112Z" fill="#ff7a8a" stroke-width="2.5"/>
      <ellipse cx="70" cy="98" rx="7" ry="4" fill="#ff9aa8" opacity=".6" stroke="none"/>
      <ellipse cx="130" cy="98" rx="7" ry="4" fill="#ff9aa8" opacity=".6" stroke="none"/>
    </g>
  </g>
</svg>`;

function montarPerro(raiz) {
  const bocadillo = document.createElement('div');
  bocadillo.className = 'dog-bubble';
  bocadillo.textContent = '6';
  const perro = document.createElement('button');
  perro.type = 'button';
  perro.className = 'dog';
  perro.title = 'Haz clic';
  perro.setAttribute('aria-label', 'Perro haciendo el six seven');
  perro.innerHTML = PERRO_SVG;
  raiz.append(bocadillo, perro);

  // El bocadillo va al ritmo de las patas: 6… 7… 6… 7…
  let paso = 0;
  let rapido = false;
  const tic = () => {
    paso++;
    bocadillo.textContent = paso % 2 ? 'SIX 🖐️' : 'SEVEN 🤚';
    bocadillo.classList.toggle('alt', paso % 2 === 0);
    fx.bump(bocadillo, 'bubble-pop');
  };
  let intervalo = setInterval(tic, 450);
  const ritmo = ms => { clearInterval(intervalo); intervalo = setInterval(tic, ms); };

  const hablar = () => {
    try {
      if (!('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance('six seven');
      u.lang = 'en-US';
      u.rate = 1.15;
      u.pitch = 1.5;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {}
  };

  const hype = (fuerte = false) => {
    if (rapido) return;
    rapido = true;
    raiz.classList.add('hype');
    ritmo(160);
    sfx.woof();
    const r = perro.getBoundingClientRect();
    for (let i = 0; i < (fuerte ? 6 : 3); i++) {
      setTimeout(() => fx.floatText({ x: r.left + 20 + Math.random() * (r.width - 40), y: r.top + 20 }, Math.random() < 0.5 ? '6' : '7', { color: Math.random() < 0.5 ? '#ffc43d' : '#3ddc97', grande: true }), i * 140);
    }
    setTimeout(() => { rapido = false; raiz.classList.remove('hype'); ritmo(450); }, fuerte ? 2600 : 1600);
  };

  perro.addEventListener('pointerdown', e => e.preventDefault()); // no quita el foco del campo de respuesta
  perro.addEventListener('click', () => { hablar(); hype(true); });
  return { hype };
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
  der.setAttribute('aria-label', 'Perro');
  const plegar = document.createElement('button');
  plegar.type = 'button';
  plegar.className = 'rail-toggle';
  plegar.textContent = '🎰';
  plegar.title = 'Tragaperras';
  plegar.addEventListener('pointerdown', e => e.preventDefault());
  plegar.addEventListener('click', () => { izq.classList.toggle('open'); sfx.select(); });
  document.body.append(izq, der, plegar);
  montarTragaperras(izq, { alTerminar: alTerminarTirada });
  return montarPerro(der);
}
