// Avatares de Retsi: personajes de cuerpo completo, estilo chibi, dibujados en SVG por capas.
// Todas las piezas son diseños originales de estética friki (RPG, ciencia ficción, gamer…), sin personajes reales.
//
// Un avatar es un objeto pequeño con índices: { piel: 2, pelo: 4, colorPelo: 1, ojos: 0, … }.
// renderAvatar(cfg) devuelve el SVG como texto; vista 'cabeza' recorta solo la cabeza para listas.

const O = '#1b1033'; // contorno

// ---------- paletas ----------
export const PALETAS = {
  piel: ['#ffdbb5', '#f1c27d', '#d9a066', '#b5774b', '#8d5524', '#5c3a1e', '#7cc46a', '#6fb7e8', '#b8bfcc', '#b48ce0', '#e2574c', '#f2f2f7'],
  pelo: ['#2b1d14', '#5a3825', '#a0522d', '#e8c170', '#f5f0e6', '#d1453b', '#ff7ac8', '#4aa8ff', '#3ddc97', '#9e7bff', '#ff9f1c', '#3a4256'],
  ropa: ['#7c4dff', '#4aa8ff', '#3ddc97', '#ff6b81', '#ffc43d', '#ff7a59', '#2ec4b6', '#c0392b', '#3d3d5c', '#f2f2f7', '#8d6e63', '#1f1f33'],
};
export const NOMBRES_PIEL = ['Clara', 'Dorada', 'Bronce', 'Canela', 'Cacao', 'Ébano', 'Orco', 'Alienígena', 'Androide', 'Hechicera', 'Demonio', 'Espectral'];

// ---------- utilidades ----------
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = k < 0 ? 0 : 255, p = Math.abs(k);
  r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
// Brazo o pierna: trazo grueso con contorno.
const limb = (d, color, w = 16) =>
  `<path d="${d}" fill="none" stroke="${O}" stroke-width="${w + 6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
const glow = (d, color, w) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" opacity=".35" stroke-opacity=".6"/>`;
const METAL = '#c3cad6';
const MADERA = '#7a4b2a';

// Geometría base
const TORSO = 'M68 150 Q100 142 132 150 Q140 186 138 224 Q100 232 62 224 Q60 186 68 150 Z';
const BRAZO_I = 'M70 162 Q56 186 52 207';
const BRAZO_D = 'M130 162 Q144 186 148 207';
const MANGA_CORTA_I = 'M70 162 Q64 172 61 180';
const MANGA_CORTA_D = 'M130 162 Q136 172 139 180';
const PIERNA_I = 'M88 222 L86 262';
const PIERNA_D = 'M112 222 L114 262';
const CADERA = 'M64 216 Q100 228 136 216 L135 234 Q100 242 65 234 Z';

// ---------- piezas ----------
// Cada opción: [nombre, función de dibujo]. Las funciones reciben c (colores) y devuelven SVG.

const OJOS = [
  ['Normales', c => [82, 118].map(x => `<ellipse cx="${x}" cy="98" rx="8" ry="9.5" fill="#fff"/><circle cx="${x + 1}" cy="99" r="5" fill="${O}" stroke="none"/><circle cx="${x + 3}" cy="96" r="1.8" fill="#fff" stroke="none"/>`).join('')],
  ['Felices', () => `<path d="M73 101 Q82 89 91 101" fill="none" stroke-width="4"/><path d="M109 101 Q118 89 127 101" fill="none" stroke-width="4"/>`],
  ['Decididos', c => [82, 118].map(x => `<ellipse cx="${x}" cy="100" rx="7.5" ry="8" fill="#fff"/><circle cx="${x}" cy="101" r="4.5" fill="${O}" stroke="none"/>`).join('') + `<path d="M72 86 L92 91" stroke-width="4.5"/><path d="M128 86 L108 91" stroke-width="4.5"/>`],
  ['Dormilones', () => `<path d="M73 99 Q82 105 91 99" fill="none" stroke-width="4"/><path d="M109 99 Q118 105 127 99" fill="none" stroke-width="4"/><text x="132" y="78" font-size="14" font-weight="900" fill="${O}" stroke="none" font-family="sans-serif">z</text>`],
  ['Estrellados', () => [82, 118].map(x => `<path d="M${x} 88 l3 7 7 .5 -5.5 4.5 2 7 -6.5 -4 -6.5 4 2 -7 -5.5 -4.5 7 -.5z" fill="#ffc43d" stroke-width="2"/>`).join('')],
  ['Visor', c => `<rect x="64" y="88" width="72" height="20" rx="10" fill="${c.c2}"/><rect x="64" y="88" width="72" height="20" rx="10" fill="#fff" opacity=".18" stroke="none"/><path d="M72 94 h26" stroke="#fff" stroke-width="3" opacity=".8"/>`],
  ['Píxel', () => [76, 112].map(x => `<rect x="${x}" y="91" width="12" height="13" fill="${O}" stroke="none"/><rect x="${x + 6}" y="93" width="4" height="4" fill="#fff" stroke="none"/>`).join('')],
  ['Arcanos', c => [82, 118].map(x => `<ellipse cx="${x}" cy="98" rx="11" ry="11" fill="${c.c2}" opacity=".35" stroke="none"/><ellipse cx="${x}" cy="98" rx="7.5" ry="9" fill="${c.c2}"/><circle cx="${x + 2}" cy="95" r="2.5" fill="#fff" stroke="none"/>`).join('')],
  ['Cíclope', () => `<ellipse cx="100" cy="97" rx="15" ry="14" fill="#fff"/><circle cx="101" cy="98" r="8" fill="${O}" stroke="none"/><circle cx="104" cy="94" r="3" fill="#fff" stroke="none"/>`],
  ['Furiosos', () => [82, 118].map(x => `<ellipse cx="${x}" cy="101" rx="7" ry="6.5" fill="#fff"/><circle cx="${x}" cy="102" r="3.5" fill="${O}" stroke="none"/>`).join('') + `<path d="M71 88 L93 96" stroke-width="5"/><path d="M129 88 L107 96" stroke-width="5"/>`],
];

const BOCAS = [
  ['Sonrisa', () => `<path d="M90 120 Q100 129 110 120" fill="none" stroke-width="3.5"/>`],
  ['Carcajada', () => `<path d="M86 117 Q100 138 114 117 Z" fill="#7a1f2b"/><path d="M93 128 Q100 124 107 128 Q100 134 93 128Z" fill="#ff7a8a" stroke="none"/>`],
  ['Vampiro', () => `<path d="M88 119 Q100 128 112 119" fill="none" stroke-width="3.5"/><path d="M92 121 l2 7 2-6z M104 122 l2 6 2-7z" fill="#fff" stroke-width="1.5"/>`],
  ['Colmillos de orco', () => `<path d="M88 124 Q100 130 112 124" fill="none" stroke-width="3.5"/><path d="M89 125 l-1-11 6 9z M111 125 l1-11 -6 9z" fill="#fffbe8" stroke-width="2"/>`],
  ['Sorpresa', () => `<ellipse cx="100" cy="123" rx="6" ry="7.5" fill="#7a1f2b"/>`],
  ['Lengua fuera', () => `<path d="M88 119 Q100 127 112 119" fill="none" stroke-width="3.5"/><path d="M98 124 q0 11 7 11 q7 0 6-10z" fill="#ff7a8a" stroke-width="2.5"/>`],
  ['Seria', () => `<path d="M91 123 h18" stroke-width="3.5"/>`],
  ['Pícara', () => `<path d="M89 122 Q102 128 112 116" fill="none" stroke-width="3.5"/>`],
  ['Robótica', () => `<rect x="86" y="117" width="28" height="11" rx="3" fill="#2a2a40"/><path d="M93 117 v11 M100 117 v11 M107 117 v11" stroke="#6ef" stroke-width="2"/>`],
];

const CARA = [
  ['Nada', () => ''],
  ['Gafas redondas', () => `<circle cx="82" cy="98" r="12" fill="#bfe6ff" fill-opacity=".25" stroke-width="3.5"/><circle cx="118" cy="98" r="12" fill="#bfe6ff" fill-opacity=".25" stroke-width="3.5"/><path d="M94 97 Q100 93 106 97" fill="none" stroke-width="3"/>`],
  ['Gafas pixeladas', () => `<path d="M66 90 h68 v6 h-4 v6 h-4 v4 h-14 v-4 h-4 v-6 h-8 v6 h-4 v4 h-14 v-4 h-4 v-6 h-4 v-6 h-4z" fill="${O}" stroke="none"/><rect x="74" y="92" width="6" height="4" fill="#fff" stroke="none"/><rect x="110" y="92" width="6" height="4" fill="#fff" stroke="none"/>`],
  ['Parche', () => `<path d="M60 82 L140 108" stroke-width="3"/><path d="M107 89 h22 v10 q0 12 -11 12 q-11 0 -11 -12z" fill="${O}"/>`],
  ['Cicatriz', () => `<path d="M76 84 L90 112" stroke="#c0392b" stroke-width="3"/><path d="M78 92 l8 -2 M81 99 l8 -2 M84 106 l8 -2" stroke="#c0392b" stroke-width="2"/>`],
  ['Barba épica', c => `<path d="M56 108 Q58 152 100 158 Q142 152 144 108 Q136 132 120 128 Q100 120 80 128 Q64 132 56 108Z" fill="${c.pelo}"/><path d="M88 117 Q100 112 112 117" fill="${c.pelo}" stroke-width="2.5"/>`],
  ['Bigote', c => `<path d="M100 114 Q88 108 80 118 Q86 116 92 120 Q98 120 100 116 Q102 120 108 120 Q114 116 120 118 Q112 108 100 114Z" fill="${c.pelo}" stroke-width="2.5"/>`],
  ['Pintura de guerra', c => `<path d="M66 108 h14 M66 115 h12 M120 108 h14 M122 115 h12" stroke="${c.c2}" stroke-width="4"/>`],
  ['Máscara ninja', c => `<path d="M54 104 Q100 100 146 104 Q146 138 100 142 Q54 138 54 104Z" fill="${c.c1o}"/><path d="M70 116 Q100 122 130 116" fill="none" stroke="${O}" stroke-width="2" opacity=".4"/>`],
  ['Coloretes', () => `<ellipse cx="72" cy="113" rx="7" ry="4.5" fill="#ff7a8a" opacity=".55" stroke="none"/><ellipse cx="128" cy="113" rx="7" ry="4.5" fill="#ff7a8a" opacity=".55" stroke="none"/>`],
  ['Monóculo', () => `<circle cx="118" cy="98" r="12" fill="#bfe6ff" fill-opacity=".25" stroke="#d4a72c" stroke-width="3.5"/><path d="M128 106 Q136 130 128 150" fill="none" stroke="#d4a72c" stroke-width="1.8"/>`],
];

// Orejas: delante (sobre la cabeza) o detrás.
const OREJAS = [
  ['Humanas', c => ({ atras: `<ellipse cx="53" cy="100" rx="9" ry="12" fill="${c.piel}"/><ellipse cx="147" cy="100" rx="9" ry="12" fill="${c.piel}"/>` })],
  ['Élficas', c => ({ atras: `<path d="M58 92 L22 70 L56 116Z" fill="${c.piel}"/><path d="M142 92 L178 70 L144 116Z" fill="${c.piel}"/>` })],
  ['Felinas', c => ({ delante: `<path d="M60 70 L64 30 L92 52Z" fill="${c.pelo}"/><path d="M66 62 L68 40 L84 53Z" fill="#ffb3c1" stroke="none"/><path d="M140 70 L136 30 L108 52Z" fill="${c.pelo}"/><path d="M134 62 L132 40 L116 53Z" fill="#ffb3c1" stroke="none"/>` })],
  ['Antenas', c => ({ atras: `<path d="M74 50 L64 18 M126 50 L136 18" stroke-width="3.5"/><circle cx="64" cy="16" r="6" fill="${c.c2}"/><circle cx="136" cy="16" r="6" fill="${c.c2}"/>` })],
  ['Tornillos', () => ({ atras: `<rect x="40" y="90" width="16" height="20" rx="4" fill="${METAL}"/><rect x="144" y="90" width="16" height="20" rx="4" fill="${METAL}"/><path d="M44 100 h8 M148 100 h8" stroke-width="2"/>` })],
  ['Ninguna', () => ({})],
];

// Pelo: { atras, delante }
const CAP = 'M52 98 Q48 42 100 38 Q152 42 148 98 Q142 70 118 64 Q100 74 82 64 Q58 70 52 98Z';
const PELO = [
  ['Rapado', () => ({})],
  ['Corto', c => ({ delante: `<path d="${CAP}" fill="${c.pelo}"/>` })],
  ['De punta', c => ({ delante: `<path d="M50 100 L40 70 L58 72 L46 40 L72 54 L74 22 L94 46 L104 14 L114 46 L134 24 L132 54 L156 42 L144 70 L162 70 L150 100 Q142 72 120 66 Q100 76 80 66 Q58 72 50 100Z" fill="${c.pelo}"/>` })],
  ['Melena larga', c => ({
    atras: `<path d="M46 90 Q44 36 100 34 Q156 36 154 90 L160 184 Q130 194 100 192 Q70 194 40 184Z" fill="${c.pelo}"/>`,
    delante: `<path d="M50 120 Q44 40 100 38 Q156 40 150 120 Q146 82 128 66 Q104 80 76 68 Q56 84 50 120Z" fill="${c.pelo}"/>`,
  })],
  ['Coleta', c => ({
    atras: `<path d="M140 60 Q186 70 176 150 Q170 122 150 110Z" fill="${c.pelo}"/><circle cx="146" cy="62" r="7" fill="${c.c2}"/>`,
    delante: `<path d="${CAP}" fill="${c.pelo}"/>`,
  })],
  ['Cresta', c => ({ delante: `<path d="M86 66 L80 40 L90 44 L88 18 L98 30 L102 6 L108 30 L116 20 L114 44 L122 40 L114 66 Q100 72 86 66Z" fill="${c.pelo}"/><path d="M58 92 Q60 70 80 64 M142 92 Q140 70 120 64" stroke="${shade(c.pelo, -0.3)}" stroke-width="2" fill="none" opacity=".6"/>` })],
  ['Afro', c => ({ atras: `<circle cx="100" cy="76" r="66" fill="${c.pelo}"/>`, delante: `<path d="M54 92 Q52 54 100 50 Q148 54 146 92 Q130 70 100 70 Q70 70 54 92Z" fill="${c.pelo}"/>` })],
  ['Moño', c => ({ atras: `<circle cx="100" cy="30" r="18" fill="${c.pelo}"/>`, delante: `<path d="${CAP}" fill="${c.pelo}"/><path d="M86 40 Q100 34 114 40" stroke="${c.c2}" stroke-width="5" fill="none"/>` })],
  ['Flequillo', c => ({ delante: `<path d="M50 100 Q44 40 104 36 Q156 40 150 96 Q144 74 132 66 L128 80 Q112 70 100 74 L96 112 Q74 104 70 74 Q56 82 50 100Z" fill="${c.pelo}"/>` })],
  ['Trenzas', c => ({
    atras: `${[52, 148].map(x => `<path d="M${x} 96 v84" stroke="${O}" stroke-width="20" stroke-linecap="round"/><path d="M${x} 96 v84" stroke="${c.pelo}" stroke-width="14" stroke-linecap="round"/><path d="M${x - 6} 120 l12 6 M${x - 6} 140 l12 6 M${x - 6} 160 l12 6" stroke="${shade(c.pelo, -0.35)}" stroke-width="2"/><circle cx="${x}" cy="184" r="5" fill="${c.c2}"/>`).join('')}`,
    delante: `<path d="${CAP}" fill="${c.pelo}"/>`,
  })],
];

// Cabeza: { atras, delante, ocultaPelo }
const CABEZA = [
  ['Nada', () => ({})],
  ['Casco de caballero', c => ({
    ocultaPelo: true,
    delante: `<path d="M44 132 Q38 40 100 34 Q162 40 156 132 L140 132 Q142 98 136 84 Q100 74 64 84 Q58 98 60 132Z" fill="${METAL}"/><path d="M64 84 Q100 74 136 84" fill="none" stroke-width="3"/><path d="M100 36 v40" stroke="${shade(METAL, -0.25)}" stroke-width="4"/><path d="M100 34 Q96 8 124 2 Q112 16 120 30 Q110 26 104 36Z" fill="${c.c2}"/>`,
  })],
  ['Sombrero de mago', c => ({
    delante: `<ellipse cx="100" cy="62" rx="64" ry="13" fill="${c.c1}"/><path d="M58 60 Q74 30 92 18 Q108 4 132 2 Q114 16 116 30 Q122 46 142 60 Q100 72 58 60Z" fill="${c.c1}"/><path d="M60 58 Q100 70 140 58" fill="none" stroke="${c.c2}" stroke-width="6"/><path d="M96 34 l2 5 5 .5 -4 3 1.5 5 -4.5 -3 -4.5 3 1.5 -5 -4 -3 5 -.5z" fill="#ffc43d" stroke-width="1.5"/><circle cx="114" cy="22" r="2.5" fill="#ffc43d" stroke="none"/>`,
  })],
  ['Corona', () => ({ delante: `<path d="M64 56 L60 24 L80 40 L100 14 L120 40 L140 24 L136 56 Q100 64 64 56Z" fill="#ffc43d"/><circle cx="100" cy="44" r="5" fill="#ff6b81"/><circle cx="78" cy="48" r="3.5" fill="#4aa8ff"/><circle cx="122" cy="48" r="3.5" fill="#3ddc97"/>` })],
  ['Casco vikingo', c => ({
    delante: `<path d="M50 80 Q50 36 100 34 Q150 36 150 80 Q100 70 50 80Z" fill="${METAL}"/><path d="M50 80 Q100 70 150 80" fill="none" stroke="${c.c2}" stroke-width="7"/><path d="M52 62 Q24 56 22 22 Q38 46 58 50Z" fill="#fffbe8"/><path d="M148 62 Q176 56 178 22 Q162 46 142 50Z" fill="#fffbe8"/><path d="M100 36 v36" stroke="${shade(METAL, -0.25)}" stroke-width="5"/>`,
  })],
  ['Casco espacial', c => ({
    delante: `<circle cx="100" cy="92" r="66" fill="#bfe6ff" fill-opacity=".22" stroke-width="4"/><path d="M58 60 Q72 36 100 32" fill="none" stroke="#fff" stroke-width="6" opacity=".75"/><path d="M40 124 Q100 168 160 124 L160 140 Q100 182 40 140Z" fill="${c.c2}"/>`,
  })],
  ['Auriculares gamer', c => ({
    delante: `<path d="M48 96 Q44 30 100 28 Q156 30 152 96" fill="none" stroke="${O}" stroke-width="12"/><path d="M48 96 Q44 30 100 28 Q156 30 152 96" fill="none" stroke="#2a2a40" stroke-width="7"/><rect x="36" y="82" width="22" height="32" rx="9" fill="${c.c2}"/><rect x="142" y="82" width="22" height="32" rx="9" fill="${c.c2}"/><path d="M48 112 Q50 132 76 128" fill="none" stroke-width="3"/><circle cx="78" cy="128" r="4" fill="#2a2a40"/>`,
  })],
  ['Gorra al revés', c => ({
    delante: `<path d="M52 78 Q52 34 100 32 Q148 34 148 78 Q100 66 52 78Z" fill="${c.c1}"/><path d="M52 76 Q30 74 24 64 Q40 58 60 64" fill="${c.c1o}"/><circle cx="100" cy="34" r="4" fill="${c.c2}"/>`,
  })],
  ['Capucha de asesino', c => ({
    ocultaPelo: true,
    atras: `<path d="M40 150 Q30 30 100 22 Q170 30 160 150 Q130 160 100 158 Q70 160 40 150Z" fill="${c.c1}"/>`,
    delante: `<path d="M48 120 Q44 40 100 30 Q156 40 152 120 Q148 74 128 62 Q100 50 72 62 Q52 74 48 120Z" fill="${c.c1}"/><path d="M100 30 L100 52" stroke="${c.c1o}" stroke-width="3"/>`,
  })],
  ['Cuernos de demonio', () => ({ delante: `<path d="M66 58 Q48 40 56 12 Q64 36 80 48Z" fill="#c0392b"/><path d="M134 58 Q152 40 144 12 Q136 36 120 48Z" fill="#c0392b"/>` })],
  ['Halo', () => ({ delante: `<ellipse cx="100" cy="22" rx="34" ry="9" fill="none" stroke="#ffc43d" stroke-width="12" opacity=".35"/><ellipse cx="100" cy="22" rx="34" ry="9" fill="none" stroke="#ffe066" stroke-width="5"/>` })],
  ['Cinta ninja', c => ({ delante: `<path d="M50 70 Q100 56 150 70 L151 82 Q100 68 49 82Z" fill="${c.c2}"/><path d="M148 74 Q172 70 184 84 Q168 80 160 92 Q158 80 148 78Z" fill="${c.c2}"/><rect x="92" y="64" width="16" height="10" rx="2" fill="${METAL}" stroke-width="2"/>` })],
];

// Ropa (torso): { torso, manga: 'larga' | 'corta', colorManga, encima, cubrePiernas }
const ROPA = [
  ['Camiseta gamer', c => ({
    manga: 'corta', colorManga: c.c1,
    torso: `<path d="${TORSO}" fill="${c.c1}"/><path d="M88 149 Q100 160 112 149" fill="none"/>
      <path d="M92 174 h4 v-4 h4 v4 h4 v-4 h4 v4 h4 v8 h-4 v4 h-4 v4 h-4 v4 h-4 v-4 h-4 v-4 h-4 v-4 h-4 v-8z" transform="translate(-6 0)" fill="${c.c2}" stroke-width="2"/>`,
  })],
  ['Sudadera', c => ({
    manga: 'larga', colorManga: c.c1,
    torso: `<path d="${TORSO}" fill="${c.c1}"/><path d="M76 152 Q100 170 124 152 Q120 140 100 138 Q80 140 76 152Z" fill="${c.c1o}"/><path d="M80 200 h40 l6 22 h-52z" fill="${c.c1o}"/><path d="M92 160 v18 M108 160 v18" stroke="${c.c2}" stroke-width="3"/>`,
  })],
  ['Armadura de placas', c => ({
    manga: 'larga', colorManga: METAL,
    torso: `<path d="${TORSO}" fill="${METAL}"/><path d="M66 178 Q100 186 134 178 M64 202 Q100 210 136 202" fill="none" stroke="${shade(METAL, -0.3)}" stroke-width="2.5"/><path d="M86 150 h28 v80 l-14 8 l-14 -8z" fill="${c.c1}"/><circle cx="100" cy="182" r="8" fill="${c.c2}"/>`,
    encima: `<ellipse cx="66" cy="160" rx="16" ry="12" fill="${METAL}"/><ellipse cx="134" cy="160" rx="16" ry="12" fill="${METAL}"/><path d="M54 162 Q66 170 78 162 M122 162 Q134 170 146 162" fill="none" stroke-width="2"/>`,
  })],
  ['Túnica de mago', c => ({
    manga: 'ancha', colorManga: c.c1, cubrePiernas: true,
    torso: `<path d="M68 150 Q100 142 132 150 Q146 210 152 272 Q100 284 48 272 Q54 210 68 150Z" fill="${c.c1}"/><path d="M50 262 Q100 274 150 262" fill="none" stroke="${c.c2}" stroke-width="6"/><path d="M64 196 Q100 206 136 196 L136 206 Q100 216 64 206Z" fill="${c.c2}"/><path d="M100 150 v46" stroke="${c.c1o}" stroke-width="3"/><path d="M78 236 l2 4 4 .4 -3 2.6 1 4 -4-2.4 -4 2.4 1-4 -3-2.6 4-.4z M120 228 l2 4 4 .4 -3 2.6 1 4 -4-2.4 -4 2.4 1-4 -3-2.6 4-.4z" fill="#ffc43d" stroke-width="1.2"/>`,
  })],
  ['Traje espacial', c => ({
    manga: 'larga', colorManga: '#eef1f6',
    torso: `<path d="${TORSO}" fill="#eef1f6"/><rect x="82" y="168" width="36" height="26" rx="5" fill="#2a2a40"/><circle cx="91" cy="181" r="4" fill="${c.c2}" stroke="none"/><circle cx="102" cy="181" r="4" fill="#3ddc97" stroke="none"/><rect x="108" y="176" width="6" height="10" rx="1" fill="#ff6b81" stroke="none"/><path d="M64 210 Q100 220 136 210" fill="none" stroke="${c.c1}" stroke-width="6"/>`,
  })],
  ['Chaqueta cyberpunk', c => ({
    manga: 'larga', colorManga: '#23233a',
    torso: `<path d="${TORSO}" fill="#23233a"/><path d="M72 158 L88 184 L76 214 M128 158 L112 184 L124 214" fill="none" stroke="${c.c2}" stroke-width="3" opacity=".95"/><path d="M72 158 L88 184 L76 214 M128 158 L112 184 L124 214" fill="none" stroke="${c.c2}" stroke-width="9" opacity=".25"/><path d="M80 146 L100 160 L120 146 L124 138 Q100 132 76 138Z" fill="${c.c1}"/>`,
  })],
  ['Gi ninja', c => ({
    manga: 'larga', colorManga: c.c1o,
    torso: `<path d="${TORSO}" fill="${c.c1o}"/><path d="M80 148 L104 196 M120 148 L96 196" stroke="${shade(c.c1o, 0.25)}" stroke-width="6"/><path d="M62 200 Q100 210 138 200 L138 212 Q100 222 62 212Z" fill="${c.c2}"/><path d="M118 210 l10 16 l6 -4" fill="none" stroke="${c.c2}" stroke-width="5"/>`,
  })],
  ['Cuero de pícaro', c => ({
    manga: 'larga', colorManga: c.c1,
    torso: `<path d="${TORSO}" fill="${c.c1}"/><path d="M68 150 Q82 147 88 150 L84 230 Q70 228 62 224 Q60 186 68 150Z" fill="${MADERA}"/><path d="M132 150 Q118 147 112 150 L116 230 Q130 228 138 224 Q140 186 132 150Z" fill="${MADERA}"/><path d="M70 156 L132 216" stroke="${shade(MADERA, -0.3)}" stroke-width="8"/><rect x="104" y="196" width="14" height="12" rx="3" fill="${shade(MADERA, 0.2)}"/>`,
  })],
  ['Bata de científico', c => ({
    manga: 'larga', colorManga: '#f7f8fb',
    torso: `<path d="${TORSO}" fill="${c.c1}"/><path d="M68 150 Q84 146 92 148 L96 236 Q74 234 60 228 Q58 186 68 150Z" fill="#f7f8fb"/><path d="M132 150 Q116 146 108 148 L104 236 Q126 234 140 228 Q142 186 132 150Z" fill="#f7f8fb"/><rect x="114" y="176" width="16" height="14" rx="2" fill="#e6e9f0"/><path d="M118 168 v12 M123 166 v12" stroke="${c.c2}" stroke-width="3"/>`,
  })],
  ['Traje de héroe', c => ({
    manga: 'larga', colorManga: c.c1,
    torso: `<path d="${TORSO}" fill="${c.c1}"/><circle cx="100" cy="176" r="17" fill="${c.c2}"/><path d="M104 162 L92 179 L101 179 L96 192 L110 172 L101 172Z" fill="#fff" stroke-width="2"/><path d="M62 210 Q100 220 138 210 L138 222 Q100 232 62 222Z" fill="${c.c2}"/>`,
  })],
];

// Piernas
const PIERNAS = [
  ['Pantalón', c => limb(PIERNA_I, c.c1o, 20) + limb(PIERNA_D, c.c1o, 20) + `<path d="${CADERA}" fill="${c.c1o}"/>`],
  ['Pantalón corto', c => limb(PIERNA_I, c.piel, 18) + limb(PIERNA_D, c.piel, 18) + `<path d="M64 216 Q100 228 136 216 L138 244 L104 246 L100 236 L96 246 L62 244Z" fill="${c.c1o}"/>`],
  ['Falda', c => limb(PIERNA_I, c.piel, 18) + limb(PIERNA_D, c.piel, 18) + `<path d="M64 214 Q100 226 136 214 L148 250 Q100 260 52 250Z" fill="${c.c2}"/><path d="M80 222 L74 252 M100 226 V256 M120 222 L126 252" stroke="${shade(c.c2, -0.3)}" stroke-width="2"/>`],
  ['Grebas', c => limb(PIERNA_I, METAL, 21) + limb(PIERNA_D, METAL, 21) + `<path d="${CADERA}" fill="${shade(METAL, -0.15)}"/><circle cx="87" cy="244" r="7" fill="${METAL}"/><circle cx="113" cy="244" r="7" fill="${METAL}"/>`],
  ['Mallas', c => limb(PIERNA_I, '#2a2a40', 18) + limb(PIERNA_D, '#2a2a40', 18) + `<path d="${CADERA}" fill="#2a2a40"/><path d="M80 226 L79 262 M120 226 L121 262" stroke="${c.c2}" stroke-width="3"/>`],
  ['Cargo', c => limb(PIERNA_I, '#6b7a4f', 20) + limb(PIERNA_D, '#6b7a4f', 20) + `<path d="${CADERA}" fill="#6b7a4f"/><rect x="74" y="238" width="11" height="12" rx="2" fill="#5a6842"/><rect x="115" y="238" width="11" height="12" rx="2" fill="#5a6842"/>`],
];

// Calzado
const pies = (fill, extra = '') => `<path d="M70 262 h28 q6 0 6 8 v8 h-38 v-6 q0 -10 4 -10z" fill="${fill}"/><path d="M130 262 h-28 q-6 0 -6 8 v8 h38 v-6 q0 -10 -4 -10z" fill="${fill}"/>${extra}`;
const CALZADO = [
  ['Zapatillas', c => pies('#f7f8fb', `<path d="M68 274 h36 M96 274 h36" stroke-width="2.5"/><path d="M78 266 l8 6 M122 266 l-8 6" stroke="${c.c2}" stroke-width="3"/>`)],
  ['Botas', () => `<path d="M74 248 h24 v14 q6 0 6 8 v8 h-38 v-6 q0 -10 8 -10z" fill="#6b4226"/><path d="M126 248 h-24 v14 q-6 0 -6 8 v8 h38 v-6 q0 -10 -8 -10z" fill="#6b4226"/><path d="M74 254 h24 M102 254 h24" stroke="#4a2d1a" stroke-width="2.5"/>`],
  ['Botas de metal', () => `<path d="M74 246 h24 v16 q6 0 6 8 v8 h-38 v-6 q0 -10 8 -10z" fill="${METAL}"/><path d="M126 246 h-24 v16 q-6 0 -6 8 v8 h38 v-6 q0 -10 -8 -10z" fill="${METAL}"/><path d="M74 256 h24 M102 256 h24" stroke="${shade(METAL, -0.3)}" stroke-width="2.5"/>`],
  ['Botas cohete', c => `<path d="M76 280 Q86 304 96 280Z M104 280 Q114 304 124 280Z" fill="#ff9f1c" stroke="none" class="av-flame"/><path d="M80 280 Q86 294 92 280Z M108 280 Q114 294 120 280Z" fill="#ffe066" stroke="none" class="av-flame"/>` + pies(c.c2, `<rect x="72" y="276" width="28" height="5" fill="${METAL}" stroke-width="2"/><rect x="100" y="276" width="28" height="5" fill="${METAL}" stroke-width="2"/>`)],
  ['Descalzo', c => `<ellipse cx="85" cy="272" rx="13" ry="8" fill="${c.piel}"/><ellipse cx="115" cy="272" rx="13" ry="8" fill="${c.piel}"/>`],
];

// Espalda (detrás del cuerpo)
const ESPALDA = [
  ['Nada', () => ''],
  ['Capa', c => `<path d="M70 150 Q100 160 130 150 L154 278 Q100 290 46 278Z" fill="${c.c2}"/><path d="M84 160 L74 280 M116 160 L126 280" stroke="${shade(c.c2, -0.3)}" stroke-width="2" opacity=".7"/>`],
  ['Alas de ángel', () => [1, -1].map(s => `<g transform="translate(100 0) scale(${s} 1) translate(-100 0)"><path d="M72 160 Q30 120 14 140 Q22 146 18 156 Q30 158 24 170 Q38 170 34 182 Q50 180 50 192 Q66 184 74 196Z" fill="#fbfbff"/><path d="M68 166 Q44 150 30 152 M70 176 Q50 166 40 170 M72 186 Q58 180 52 184" fill="none" stroke="#c9cde0" stroke-width="2"/></g>`).join('')],
  ['Alas de dragón', c => [1, -1].map(s => `<g transform="translate(100 0) scale(${s} 1) translate(-100 0)"><path d="M74 160 L30 112 L10 150 Q24 150 22 166 Q36 162 36 178 Q50 172 52 190 Q62 182 74 194Z" fill="${c.c1o}"/><path d="M30 112 L50 186 M30 112 L36 178 M30 112 L24 162" fill="none" stroke="${shade(c.c1o, -0.35)}" stroke-width="2"/></g>`).join('')],
  ['Mochila cohete', () => `<path d="M58 206 Q64 236 70 206Z M130 206 Q136 236 142 206Z" fill="#ff9f1c" stroke="none" class="av-flame"/><rect x="50" y="150" width="22" height="58" rx="10" fill="${METAL}"/><rect x="128" y="150" width="22" height="58" rx="10" fill="${METAL}"/><path d="M50 166 h22 M128 166 h22" stroke-width="2.5"/>`],
  ['Carcaj', () => `<path d="M134 128 L158 120 M140 122 L160 108 M128 124 L142 104" stroke="#8d6e63" stroke-width="3"/><path d="M156 116 l8 -6 2 8z M156 102 l8 -8 2 9z M138 100 l6 -9 4 8z" fill="#ff6b81" stroke-width="1.5"/><path d="M122 136 L150 122 L172 196 L146 208Z" fill="${MADERA}"/><path d="M128 150 L156 138" stroke="#4a2d1a" stroke-width="2.5"/>`],
  ['Mochila de aventurero', c => `<rect x="54" y="152" width="92" height="66" rx="16" fill="${MADERA}"/><rect x="62" y="132" width="76" height="20" rx="10" fill="${c.c2}"/><path d="M78 132 v20 M122 132 v20" stroke-width="2"/>`],
];

// Objeto en la mano derecha: se dibuja en coordenadas locales (empuñadura en 0,0, hacia arriba).
const OBJETO = [
  ['Nada', () => ''],
  ['Espada', c => `<path d="M-5 -14 L-5 -92 L0 -104 L5 -92 L5 -14Z" fill="#e3e8ef"/><path d="M0 -20 V-94" stroke="#fff" stroke-width="2" opacity=".8"/><rect x="-15" y="-19" width="30" height="7" rx="3" fill="${c.c2}"/><rect x="-3.5" y="-12" width="7" height="20" fill="#6b4226"/><circle cx="0" cy="10" r="4.5" fill="${c.c2}"/>`],
  ['Espada de energía', c => `${glow('M0 -18 L0 -104', c.c2, 18)}<path d="M0 -18 L0 -104" stroke="${O}" stroke-width="11" stroke-linecap="round"/><path d="M0 -18 L0 -104" stroke="${shade(c.c2, 0.25)}" stroke-width="8" stroke-linecap="round"/><path d="M0 -20 L0 -100" stroke="#fff" stroke-width="3" stroke-linecap="round"/><rect x="-5" y="-18" width="10" height="28" rx="2" fill="#5b6273"/><path d="M-5 -10 h10 M-5 -4 h10" stroke-width="1.5"/>`],
  ['Bastón mágico', c => `${limb('M0 46 L0 -78', MADERA, 7)}<circle cx="0" cy="-92" r="20" fill="${c.c2}" opacity=".3" stroke="none"/><circle cx="0" cy="-92" r="12" fill="${c.c2}"/><circle cx="-4" cy="-96" r="3.5" fill="#fff" stroke="none"/><path d="M-12 -80 Q-14 -96 -6 -104 M12 -80 Q14 -96 6 -104" fill="none" stroke="${MADERA}" stroke-width="4"/>`],
  ['Hacha', () => `${limb('M0 24 L0 -84', MADERA, 7)}<path d="M2 -88 Q34 -96 36 -64 Q30 -50 2 -56Z" fill="${METAL}"/><path d="M-2 -86 Q-22 -80 -20 -66 Q-12 -62 -2 -64Z" fill="${METAL}"/>`],
  ['Arco', () => `<path d="M-2 -74 Q40 -12 -2 50" fill="none" stroke="${O}" stroke-width="10" stroke-linecap="round"/><path d="M-2 -74 Q40 -12 -2 50" fill="none" stroke="${MADERA}" stroke-width="5" stroke-linecap="round"/><path d="M-2 -74 L-2 50" stroke="#e6e9f0" stroke-width="1.5"/>`],
  ['Mando', c => ({ delante: true, svg: `<path d="M-26 -10 Q-30 -24 -16 -24 H16 Q30 -24 26 -10 L22 8 Q18 16 10 8 L6 2 H-6 L-10 8 Q-18 16 -22 8Z" fill="#2a2a40"/><path d="M-17 -16 v10 M-22 -11 h10" stroke="#fff" stroke-width="3"/><circle cx="14" cy="-15" r="3" fill="${c.c2}" stroke="none"/><circle cx="20" cy="-9" r="3" fill="#3ddc97" stroke="none"/><circle cx="8" cy="-9" r="3" fill="#ff6b81" stroke="none"/>` })],
  ['Poción', c => ({ delante: true, svg: `<circle cx="0" cy="-16" r="14" fill="#e6f4ff" fill-opacity=".5"/><path d="M-12 -12 Q0 -4 12 -12 Q12 -2 0 -2 Q-12 -2 -12 -12Z" fill="${c.c2}" stroke="none"/><path d="M-13 -16 Q0 -10 13 -16 A14 14 0 0 1 -13 -16Z" fill="${c.c2}" stroke="none"/><circle cx="0" cy="-16" r="14" fill="none"/><rect x="-5" y="-38" width="10" height="10" fill="#e6f4ff"/><rect x="-6" y="-44" width="12" height="7" rx="2" fill="${MADERA}"/><circle cx="-4" cy="-20" r="2.5" fill="#fff" stroke="none"/>` })],
  ['Martillo', c => `${limb('M0 26 L0 -70', MADERA, 7)}<rect x="-24" y="-98" width="48" height="28" rx="5" fill="${METAL}"/><rect x="-6" y="-98" width="12" height="28" fill="${c.c2}"/>`],
  ['Pistola láser', c => `<path d="M-6 6 L-6 -14 L8 -14 L6 6Z" fill="#5b6273"/><ellipse cx="10" cy="-22" rx="22" ry="9" fill="${c.c2}"/><path d="M28 -27 h10 v10 h-10z" fill="${METAL}"/><path d="M38 -22 h6" stroke="#ff6b81" stroke-width="4"/><path d="M-4 -30 l-8 -8 M2 -31 l-2 -10" stroke-width="3"/><circle cx="6" cy="-22" r="3" fill="#fff" stroke="none"/>`],
  ['Libro de hechizos', c => ({ delante: true, svg: `<rect x="-18" y="-30" width="36" height="42" rx="4" fill="${c.c1o}"/><rect x="-12" y="-26" width="28" height="34" fill="#f3ead2"/><rect x="-18" y="-30" width="8" height="42" rx="3" fill="${c.c1o}"/><path d="M6 -18 l2 5 5 .5 -4 3 1.5 5 -4.5 -3 -4.5 3 1.5 -5 -4 -3 5 -.5z" fill="${c.c2}" stroke-width="1.2"/>` })],
  ['Antorcha', () => `${limb('M0 24 L0 -50', MADERA, 7)}<path d="M-12 -52 Q-14 -80 0 -96 Q4 -78 12 -74 Q16 -60 10 -52Z" fill="#ff9f1c" stroke="none" class="av-flame"/><path d="M-6 -52 Q-6 -68 2 -78 Q4 -64 8 -60 Q8 -54 4 -52Z" fill="#ffe066" stroke="none" class="av-flame"/><rect x="-8" y="-56" width="16" height="8" rx="2" fill="#5b6273"/>`],
];

// Mascotas: a la izquierda del personaje.
const PIXEL_GATO = [
  '..x....x..',
  '.xox..xox.',
  '.xxxxxxxx.',
  'xxkxxxxkxx',
  'xxxxpxxxxx',
  '.xxxxxxxx.',
  '.xxxxxxxx.',
  '.xx.xx.xx.',
];
function pixelArt(mapa, x0, y0, t, colores) {
  let s = '';
  mapa.forEach((fila, j) => [...fila].forEach((ch, i) => {
    if (colores[ch]) s += `<rect x="${x0 + i * t}" y="${y0 + j * t}" width="${t + 0.3}" height="${t + 0.3}" fill="${colores[ch]}" stroke="none"/>`;
  }));
  return s;
}
const MASCOTA = [
  ['Ninguna', () => ''],
  ['Slime', c => `<g class="av-bounce"><path d="M6 284 Q2 252 26 248 Q50 252 46 284Z" fill="${c.c2}" fill-opacity=".9"/><path d="M14 260 Q20 254 28 254" stroke="#fff" stroke-width="3" fill="none" opacity=".7"/><circle cx="20" cy="270" r="3" fill="${O}" stroke="none"/><circle cx="33" cy="270" r="3" fill="${O}" stroke="none"/><path d="M23 277 q4 3 7 0" fill="none" stroke-width="2"/></g>`],
  ['Mini dragón', c => `<g class="av-float"><path d="M14 152 L2 132 L22 142Z M38 150 L46 128 L30 142Z" fill="${shade(c.c1, -0.2)}"/><ellipse cx="26" cy="160" rx="15" ry="12" fill="${c.c1}"/><path d="M12 166 Q0 176 6 186" fill="none" stroke-width="4"/><circle cx="30" cy="144" r="10" fill="${c.c1}"/><path d="M24 136 l-2 -8 6 5 M34 135 l2 -8 2 7" fill="#fffbe8" stroke-width="1.5"/><circle cx="33" cy="143" r="2.2" fill="${O}" stroke="none"/><path d="M20 164 q6 4 12 0" stroke="${shade(c.c1, 0.4)}" stroke-width="2" fill="none"/></g>`],
  ['Dron', c => `<g class="av-float"><path d="M8 134 h14 M30 134 h14" stroke-width="3"/><path d="M26 140 v-6" stroke-width="3"/><rect x="10" y="140" width="32" height="20" rx="8" fill="${METAL}"/><circle cx="26" cy="150" r="7" fill="#2a2a40"/><circle cx="26" cy="150" r="3.5" fill="${c.c2}" stroke="none"/></g>`],
  ['Fantasmita', () => `<g class="av-float"><path d="M8 186 L8 158 Q8 138 26 138 Q44 138 44 158 L44 186 L38 180 L32 186 L26 180 L20 186 L14 180Z" fill="#f4f4fb" fill-opacity=".95"/><ellipse cx="20" cy="158" rx="3" ry="4.5" fill="${O}" stroke="none"/><ellipse cx="32" cy="158" rx="3" ry="4.5" fill="${O}" stroke="none"/><ellipse cx="26" cy="168" rx="3" ry="2.5" fill="${O}" stroke="none"/></g>`],
  ['Gato píxel', c => `<g class="av-bounce">${pixelArt(PIXEL_GATO, 6, 252, 4, { x: c.pelo, o: '#ffb3c1', k: O, p: '#ff6b81' })}</g>`],
  ['Búho', c => `<g class="av-float"><ellipse cx="26" cy="158" rx="16" ry="19" fill="#8d6e63"/><path d="M12 142 l4 -10 6 8 M40 142 l-4 -10 -6 8" fill="#8d6e63"/><circle cx="19" cy="152" r="7" fill="#fff"/><circle cx="33" cy="152" r="7" fill="#fff"/><circle cx="19" cy="153" r="3.5" fill="${O}" stroke="none"/><circle cx="33" cy="153" r="3.5" fill="${O}" stroke="none"/><path d="M23 160 l3 5 3 -5z" fill="#ffc43d" stroke-width="1.5"/><ellipse cx="26" cy="168" rx="9" ry="6" fill="#d7c0a8" stroke="none"/></g>`],
];

// ---------- catálogo para el editor ----------
export const CATEGORIAS = [
  { id: 'piel', nombre: 'Piel', opciones: NOMBRES_PIEL, color: 'piel', vista: 'cabeza' },
  { id: 'pelo', nombre: 'Pelo', opciones: PELO.map(o => o[0]), color: 'colorPelo', vista: 'cabeza' },
  { id: 'ojos', nombre: 'Ojos', opciones: OJOS.map(o => o[0]), vista: 'cabeza', color: 'color2' },
  { id: 'boca', nombre: 'Boca', opciones: BOCAS.map(o => o[0]), vista: 'cabeza' },
  { id: 'cara', nombre: 'Cara', opciones: CARA.map(o => o[0]), vista: 'cabeza' },
  { id: 'orejas', nombre: 'Orejas', opciones: OREJAS.map(o => o[0]), vista: 'cabeza' },
  { id: 'cabeza', nombre: 'Cabeza', opciones: CABEZA.map(o => o[0]), vista: 'cabeza', color: 'color2' },
  { id: 'ropa', nombre: 'Ropa', opciones: ROPA.map(o => o[0]), color: 'color1', color2: 'color2' },
  { id: 'piernas', nombre: 'Piernas', opciones: PIERNAS.map(o => o[0]), color: 'color1' },
  { id: 'calzado', nombre: 'Calzado', opciones: CALZADO.map(o => o[0]), color: 'color2' },
  { id: 'espalda', nombre: 'Espalda', opciones: ESPALDA.map(o => o[0]), color: 'color2' },
  { id: 'objeto', nombre: 'Objeto', opciones: OBJETO.map(o => o[0]), color: 'color2' },
  { id: 'mascota', nombre: 'Mascota', opciones: MASCOTA.map(o => o[0]), color: 'color2' },
];
export const CLAVES = ['piel', 'pelo', 'colorPelo', 'ojos', 'boca', 'cara', 'orejas', 'cabeza', 'ropa', 'piernas', 'calzado', 'espalda', 'objeto', 'mascota', 'color1', 'color2'];
const TAMANOS = {
  piel: PALETAS.piel.length, pelo: PELO.length, colorPelo: PALETAS.pelo.length, ojos: OJOS.length, boca: BOCAS.length,
  cara: CARA.length, orejas: OREJAS.length, cabeza: CABEZA.length, ropa: ROPA.length, piernas: PIERNAS.length,
  calzado: CALZADO.length, espalda: ESPALDA.length, objeto: OBJETO.length, mascota: MASCOTA.length,
  color1: PALETAS.ropa.length, color2: PALETAS.ropa.length,
};

// Avatar aleatorio, con algo de criterio para que salgan personajes con gracia.
export function aleatorio() {
  const r = n => Math.floor(Math.random() * n);
  const a = {};
  for (const k of CLAVES) a[k] = r(TAMANOS[k]);
  if (Math.random() < 0.45) a.cara = 0;
  if (Math.random() < 0.35) a.cabeza = 0;
  if (Math.random() < 0.3) a.espalda = 0;
  if (Math.random() < 0.3) a.mascota = 0;
  if (Math.random() < 0.6) a.orejas = 0;
  if (Math.random() < 0.65) a.piel = r(6);
  if (a.color2 === a.color1) a.color2 = (a.color1 + 3) % TAMANOS.color2;
  return a;
}

export function normalizar(av) {
  const a = {};
  for (const k of CLAVES) {
    const v = Number(av?.[k]);
    a[k] = Number.isInteger(v) && v >= 0 && v < TAMANOS[k] ? v : 0;
  }
  return a;
}

// ---------- render ----------
// Caché de SVG ya dibujados: en la sala y en la ronda se repintan las listas a menudo
// y dibujar cada avatar desde cero cada vez es lo más caro del cliente.
const cache = new Map();
const MAX_CACHE = 400;
export function renderAvatar(cfg, { vista = 'cuerpo', clase = '', titulo = '' } = {}) {
  const a = normalizar(cfg);
  const clave = `${vista}|${clase}|${titulo}|${CLAVES.map(k => a[k]).join('.')}`;
  const hecho = cache.get(clave);
  if (hecho) return hecho;
  const svg = dibujar(a, vista, clase, titulo);
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(clave, svg);
  return svg;
}

function dibujar(a, vista, clase, titulo) {
  const piel = PALETAS.piel[a.piel];
  const c = {
    piel,
    pielO: shade(piel, -0.18),
    pelo: PALETAS.pelo[a.colorPelo],
    c1: PALETAS.ropa[a.color1],
    c1o: shade(PALETAS.ropa[a.color1], -0.3),
    c2: PALETAS.ropa[a.color2],
  };
  const pelo = PELO[a.pelo][1](c);
  const cab = CABEZA[a.cabeza][1](c);
  const ore = OREJAS[a.orejas][1](c);
  const ropa = ROPA[a.ropa][1](c);
  const obj = OBJETO[a.objeto][1](c);
  const objSvg = typeof obj === 'string' ? obj : obj.svg;
  const objDelante = typeof obj === 'object' && obj.delante;
  const anguloObj = [0, 12, 12, 4, 12, 0, 0, 0, 12, 0, 0, 8][a.objeto] ?? 0;
  const objeto = objSvg ? `<g transform="translate(149 213) rotate(${anguloObj})">${objSvg}</g>` : '';

  let brazos = '';
  if (ropa.manga === 'corta') {
    brazos = limb(BRAZO_I, piel) + limb(BRAZO_D, piel) + limb(MANGA_CORTA_I, ropa.colorManga, 18) + limb(MANGA_CORTA_D, ropa.colorManga, 18);
  } else {
    const w = ropa.manga === 'ancha' ? 21 : 16;
    brazos = limb(BRAZO_I, ropa.colorManga, w) + limb(BRAZO_D, ropa.colorManga, w);
  }
  const manos = `<circle cx="51" cy="213" r="9" fill="${piel}"/><circle cx="149" cy="213" r="9" fill="${piel}"/>`;

  const atras = (pelo.atras || '') + (cab.atras || '');
  const cuello = `<rect x="88" y="134" width="24" height="20" fill="${c.pielO}"/>`;
  const cabezaSvg = [
    ore.atras || '',
    `<rect x="52" y="44" width="96" height="96" rx="44" fill="${piel}"/>`,
    ore.delante || '',
    OJOS[a.ojos][1](c),
    BOCAS[a.boca][1](c),
    CARA[a.cara][1](c),
    cab.ocultaPelo ? '' : (pelo.delante || ''),
    cab.delante || '',
  ].join('');

  const cuerpo = [
    `<ellipse cx="100" cy="286" rx="58" ry="8" fill="#000" opacity=".22" stroke="none"/>`,
    ESPALDA[a.espalda][1](c),
    atras,
    cuello,
    ropa.cubrePiernas ? '' : PIERNAS[a.piernas][1](c),
    CALZADO[a.calzado][1](c),
    ropa.torso,
    brazos,
    ropa.encima || '',
    objDelante ? '' : objeto,
    manos,
    objDelante ? objeto : '',
  ].join('');

  const vb = vista === 'cabeza' ? '22 0 156 156' : '0 0 200 300';
  const contenido = vista === 'cabeza'
    ? `<g stroke="${O}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${atras}${cuello}${cabezaSvg}</g>`
    : `<g stroke="${O}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${cuerpo}<g class="av-head">${cabezaSvg}</g><g transform="translate(26 222) scale(1.22) translate(-26 -222)">${MASCOTA[a.mascota][1](c)}</g></g>`;
  return `<svg class="avatar-svg ${clase}" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${titulo ? escapar(titulo) : 'Avatar'}">${contenido}</svg>`;
}

function escapar(s) {
  return String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}
