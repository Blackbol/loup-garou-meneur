/**
 * Genere un blason SVG pour chaque role, dans public/roles/.
 *
 * Ces dessins sont originaux : le graphisme du livret appartient à Asmodee et
 * ne peut pas être redistribué sur un site public. Le compteur charge
 * public/roles/<id>.svg, donc n'importe quel fichier déposé à la même place
 * (png ou svg) prend le relais sans toucher au code.
 *
 *      node scripts/gen-roles.mjs
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'roles');

/** Fond du blason : camp des Loups, village, ou village des simples. */
const FIELD = {
  loups: '#5b2130',
  village: '#1f3352',
  simple: '#2c3a4a',
};

/** Ecu, 96 x 120, pointe en bas. */
const SHIELD = 'M6 6 H90 V70 Q90 104 48 116 Q6 104 6 70 Z';

/**
 * Emblemes : traits simples, visibles en petite taille sur telephone.
 * Chaque role a son propre signe, pour se reconnaitre d'un coup d'oeil.
 */
const EMBLEM = {
  'loup-garou': '<path d="M28 44 L36 26 L44 38 H52 L60 26 L68 44 V62 Q48 78 28 62 Z"/><circle cx="40" cy="52" r="4" fill="#0b0d12"/><circle cx="56" cy="52" r="4" fill="#0b0d12"/><path d="M40 66 Q48 72 56 66"/>',
  'puissante-mere-des-loups': '<path d="M30 34 L38 18 L46 30 H50 L58 18 L66 34 V56 Q48 72 30 56 Z"/><path d="M30 12 H66 L60 22 H36 Z"/><circle cx="41" cy="44" r="4" fill="#0b0d12"/><circle cx="55" cy="44" r="4" fill="#0b0d12"/>',
  'simple-villageois': '<circle cx="48" cy="38" r="13"/><path d="M28 82 Q28 58 48 58 Q68 58 68 82 Z"/><path d="M36 30 Q48 20 60 30"/>',
  'petite-fille': '<path d="M22 52 Q48 30 74 52 Q48 74 22 52 Z"/><circle cx="48" cy="52" r="9"/><circle cx="48" cy="52" r="3.5" fill="#0b0d12"/><path d="M32 76 H64"/>',
  voyante: '<circle cx="48" cy="48" r="22"/><path d="M26 50 Q48 32 70 50 Q48 68 26 50 Z"/><circle cx="48" cy="50" r="6" fill="#0b0d12"/><path d="M34 84 H62"/>',
  sorciere: '<path d="M42 22 H54 V36 L64 62 Q64 78 48 78 Q32 78 32 62 L42 36 Z"/><path d="M40 22 H56"/><path d="M36 62 Q48 70 60 62"/>',
  cupidon: '<path d="M24 62 Q24 44 38 44 Q44 44 48 52 Q52 44 58 44 Q72 44 72 62 Q72 76 48 88 Q24 76 24 62 Z"/><path d="M20 26 L44 44"/><path d="M20 26 L26 34"/><path d="M20 26 L20 36"/>',
  chasseur: '<path d="M22 68 H74"/><path d="M30 68 L38 44 H62"/><circle cx="70" cy="68" r="7"/><path d="M38 44 L34 30"/>',
  'montreur-d-ours': '<circle cx="34" cy="34" r="9"/><circle cx="62" cy="34" r="9"/><ellipse cx="48" cy="58" rx="22" ry="18"/><ellipse cx="48" cy="62" rx="8" ry="6" fill="#0b0d12"/>',
  'idiot-du-village': '<path d="M48 22 L74 44 L48 66 L22 44 Z"/><circle cx="48" cy="44" r="7" fill="#0b0d12"/><path d="M22 44 H10 M74 44 H86"/><path d="M34 78 H62"/>',
  'juge-beugle': '<path d="M48 24 V72"/><path d="M28 40 H68"/><path d="M22 72 H74"/><path d="M34 40 L26 58 H42 Z"/><path d="M62 40 L54 58 H70 Z"/>',
  comedien: '<path d="M26 34 Q48 26 70 34 V56 Q70 76 48 82 Q26 76 26 56 Z"/><circle cx="39" cy="50" r="4" fill="#0b0d12"/><circle cx="57" cy="50" r="4" fill="#0b0d12"/><path d="M38 66 Q48 74 58 66"/>',
  'servante-devouee': '<path d="M48 20 L70 30 V56 Q70 76 48 84 Q26 76 26 56 V30 Z"/><path d="M48 36 V64"/><path d="M36 50 H60"/>',
  'bouc-emissaire': '<path d="M34 40 Q34 26 48 26 Q62 26 62 40 V58 Q48 72 34 58 Z"/><path d="M34 34 Q22 26 20 40"/><path d="M62 34 Q74 26 76 40"/><circle cx="42" cy="46" r="3.5" fill="#0b0d12"/><circle cx="54" cy="46" r="3.5" fill="#0b0d12"/>',
  marionnettiste: '<circle cx="48" cy="30" r="9"/><path d="M48 39 V62"/><path d="M34 48 H62"/><path d="M40 62 L34 80 M56 62 L62 80"/><path d="M20 14 H76"/><path d="M34 14 V22 M62 14 V22"/>',
  'singe-savant': '<circle cx="48" cy="48" r="20"/><circle cx="28" cy="44" r="7"/><circle cx="68" cy="44" r="7"/><circle cx="41" cy="44" r="3.5" fill="#0b0d12"/><circle cx="55" cy="44" r="3.5" fill="#0b0d12"/><path d="M40 60 Q48 66 56 60"/>',
  colosse: '<path d="M26 24 H70 V78 Q48 92 26 78 Z"/><path d="M26 44 H70"/><path d="M48 24 V92"/><path d="M36 60 H60"/>',
};

/** Camp de chaque role, pour choisir le fond. */
const CAMP = {
  'loup-garou': 'loups',
  'puissante-mere-des-loups': 'loups',
  'simple-villageois': 'simple',
  'petite-fille': 'village',
  voyante: 'village',
  sorciere: 'village',
  cupidon: 'village',
  chasseur: 'village',
  'montreur-d-ours': 'village',
  'idiot-du-village': 'village',
  'juge-beugle': 'village',
  comedien: 'village',
  'servante-devouee': 'village',
  'bouc-emissaire': 'village',
  marionnettiste: 'village',
  'singe-savant': 'village',
  colosse: 'village',
};

mkdirSync(out, { recursive: true });

let written = 0;
for (const [id, emblem] of Object.entries(EMBLEM)) {
  const camp = CAMP[id] ?? 'village';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 120" role="img">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${FIELD[camp]}" stop-opacity="0.95"/>
      <stop offset="1" stop-color="#0b0d12"/>
    </linearGradient>
  </defs>
  <path d="${SHIELD}" fill="url(#g)" stroke="#8b93a7" stroke-width="3"/>
  <g fill="none" stroke="#e8ecf4" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
    ${emblem}
  </g>
</svg>
`;
  writeFileSync(join(out, `${id}.svg`), svg, 'utf8');
  written += 1;
}

console.log(`${written} blasons écrits dans public/roles/`);