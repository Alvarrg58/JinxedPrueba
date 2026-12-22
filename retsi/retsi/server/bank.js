// Banco de respuestas: carga, normalización y búsqueda.
// El banco vive solo en el servidor; el navegador nunca lo recibe.
import { readFileSync } from 'node:fs';

export const RARITY_NAMES = ['Común', 'Poco común', 'Rara', 'Épica', 'Primordial'];
export const RARITY_POINTS = [1000, 2000, 3000, 5000, 8000];

const ARTICULOS = /^(el|la|lo|los|las|un|una|unos|unas|the|a|an)\s+/;

// Clave de comparación: minúsculas, sin tildes ni signos, sin artículo inicial y sin espacios.
// «La Isla Prohibida» → «islaprohibida»; «Pokémon» → «pokemon».
export function norm(texto) {
  let s = String(texto ?? '').toLowerCase();
  s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  s = s.replace(/&/g, ' y ').replace(/\+/g, ' mas ');
  s = s.replace(/[^a-z0-9]+/g, ' ').trim();
  s = s.replace(ARTICULOS, '');
  return s.replace(/\s+/g, '');
}

// Variantes en singular para aceptar plurales: «leones» → «leon», «manzanas» → «manzana».
function singulares(k) {
  const out = [];
  if (k.length > 4 && k.endsWith('es')) out.push(k.slice(0, -2), k.slice(0, -1));
  else if (k.length > 3 && k.endsWith('s')) out.push(k.slice(0, -1));
  return out;
}

// ¿Distancia de edición ≤ 1 entre a y b? (una letra cambiada, añadida o quitada)
function casiIgual(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0, j = 0, fallos = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++fallos > 1) return false;
    if (la > lb) i++;
    else if (lb > la) j++;
    else { i++; j++; }
  }
  return fallos + (la - i) + (lb - j) <= 1;
}

function anotar(mapa, clave, idx) {
  const lista = mapa.get(clave);
  if (!lista) mapa.set(clave, [idx]);
  else if (!lista.includes(idx)) lista.push(idx);
}

export class Bank {
  constructor(datos) {
    this.categories = datos.categories;
    let total = 0;
    for (const cat of this.categories) {
      for (const p of cat.prompts) {
        p.primary = new Map(); // nombres oficiales: ganan a los alias de otras respuestas
        p.exact = new Map();
        p.loose = new Map();
        p.keys = [];
        p.answers.forEach((ans, i) => {
          const kp = norm(ans.a);
          if (kp && !p.primary.has(kp)) p.primary.set(kp, i);
          for (const variante of [ans.a, ...(ans.al || [])]) {
            const k = norm(variante);
            if (!k) continue;
            anotar(p.exact, k, i);
            anotar(p.loose, k, i);
            for (const s of singulares(k)) anotar(p.loose, s, i);
            p.keys.push([k, i]);
          }
        });
        total += p.answers.length;
      }
    }
    this.total = total;
  }

  static load(ruta) {
    return new Bank(JSON.parse(readFileSync(ruta, 'utf8')));
  }

  // Lista pública de categorías (sin respuestas) para el lobby.
  publicCategories() {
    this._publicas ??= this.categories.map(c => ({ id: c.id, name: c.name, prompts: c.prompts.length }));
    return this._publicas;
  }

  // Devuelve el índice de la respuesta que corresponde al texto, o -1 si no vale.
  match(prompt, texto) {
    const k = norm(texto);
    if (!k) return -1;
    if (prompt.primary.has(k)) return prompt.primary.get(k);
    let hit = prompt.exact.get(k);
    if (hit) return hit[0];
    for (const v of [k, ...singulares(k)]) {
      hit = prompt.loose.get(v);
      if (hit) return hit[0];
    }
    // Erratas de una letra, solo en palabras de 5 letras o más y si no hay ambigüedad.
    if (k.length < 5) return -1;
    let encontrada = -1;
    for (const [clave, i] of prompt.keys) {
      if (clave.length < 5 || !casiIgual(clave, k)) continue;
      if (encontrada !== -1 && encontrada !== i) return -1;
      encontrada = i;
    }
    return encontrada;
  }
}
