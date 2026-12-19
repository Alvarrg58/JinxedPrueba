// Filtro de apodos. La lista está en server/blocklist.txt (una palabra por línea);
// se compara sin tildes, sin espacios y deshaciendo sustituciones típicas (4 → a, 3 → e, 0 → o…).
import { readFileSync } from 'node:fs';

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i' };

function plano(texto) {
  let s = String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  s = s.replace(/[0134578@$!]/g, c => LEET[c]);
  return s.replace(/[^a-z]/g, '');
}

// Las palabras largas se buscan en todo el apodo («xXn4zIXx»); las cortas (menos de 5 letras)
// solo como palabra suelta, para no bloquear «Computadora» por contener «puta».
function contiene(nombre, palabra) {
  if (palabra.length >= 5) return plano(nombre).includes(palabra);
  const tokens = String(nombre).split(/[\s._\-]+/).map(plano).filter(Boolean);
  return tokens.some(t => t === palabra || t === palabra + 's') || plano(nombre) === palabra;
}

export function loadBlocklist(ruta) {
  try {
    return readFileSync(ruta, 'utf8')
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('#'))
      .map(plano)
      .filter(Boolean);
  } catch {
    return [];
  }
}

// Limpia el apodo y devuelve { ok, name } o { ok: false, error }.
export function cleanName(nombre, blocklist) {
  const name = String(nombre ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  if (name.length < 2) return { ok: false, error: 'El apodo debe tener al menos 2 caracteres.' };
  if (blocklist.some(palabra => contiene(name, palabra))) {
    return { ok: false, error: 'Ese apodo no está permitido. Prueba con otro.' };
  }
  return { ok: true, name };
}
