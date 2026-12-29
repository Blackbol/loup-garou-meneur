import type { RoleId } from './types';
import { ROLE_BY_ID, isWolf } from './roles';

/** Le livret couvre de 8 à 18 joueurs, hors meneur. */
export const MIN_PLAYERS = 8;
export const MAX_PLAYERS = 18;

/**
 * Personnages exclusifs au matériel : on ne peut pas en distribuer deux.
 * Les 5 Loups-Garou et les 8 Simples Villageois sont des exemplaires multiples.
 */
const UNIQUE_ROLES: RoleId[] = [
  'petite-fille',
  'voyante',
  'sorciere',
  'cupidon',
  'chasseur',
  'montreur-d-ours',
  'idiot-du-village',
  'juge-beugle',
  'comedien',
  'servante-devouee',
  'bouc-emissaire',
  'marionnettiste',
  'singe-savant',
  'colosse',
];

const MAX_LOUP_GAROU = 5;

/**
 * Le tableau du livret n'aligne jamais plus de cinq personnages à pouvoir :
 * le reste de la table est rempli de Simples Villageois.
 */
const MAX_POWER_ROLES = 5;

/**
 * Nombre de Loups-Garou d'après le tableau de répartition du livret officiel
 * (scénario 1, « La doublure du Marionnettiste »).
 *
 * Le livret recommande les Villageois deux fois plus nombreux que les Loups,
 * mais précise qu'on ajoute des Loups quand le village compte beaucoup de rôles
 * dotés de pouvoirs. Les scénarios s'écartent donc volontairement du ratio.
 */
const WOLVES_BY_PLAYERS: Record<number, number> = {
  8: 2,
  9: 3,
  10: 3,
  11: 3,
  12: 4,
  13: 4,
  14: 4,
  15: 4,
  16: 5,
  17: 5,
  18: 5,
};

/** Mélange de Fisher-Yates avec générateur seedé (mulberry32), pour les tests. */
export function shuffle<T>(items: T[], seed: number): T[] {
  const out = items.slice();
  let state = seed >>> 0;
  const rand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = out[i]!;
    out[i] = out[j]!;
    out[j] = a;
  }
  return out;
}

/** Nombre de Loups-Garou (la Puissante Mère des Loups n'est pas comptée). */
export function countWolves(roles: RoleId[]): number {
  return roles.filter((r) => r === 'loup-garou').length;
}

/** Nombre de joueurs du camp des loups, Puissante Mère comprise. */
export function countWolfCamp(roles: RoleId[]): number {
  return roles.filter((r) => isWolf(r)).length;
}

export function wolfCount(playerCount: number): number {
  return WOLVES_BY_PLAYERS[playerCount] ?? MAX_LOUP_GAROU;
}

function validate(playerCount: number): void {
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new Error(`Le jeu compte de ${MIN_PLAYERS} à ${MAX_PLAYERS} joueurs.`);
  }
}

function validateForced(roles: RoleId[], playerCount: number): void {
  if (roles.length !== playerCount) {
    throw new Error('La répartition imposée doit couvrir tous les joueurs.');
  }
  for (const id of roles) {
    if (!ROLE_BY_ID[id]) throw new Error(`Personnage inconnu : ${id}`);
  }
  const wolves = countWolves(roles);
  if (wolves === 0) throw new Error('La répartition doit contenir au moins un Loup-Garou.');
  if (wolves > MAX_LOUP_GAROU) {
    throw new Error(`Le matériel ne contient que ${MAX_LOUP_GAROU} Loups-Garous.`);
  }
  if (roles.filter((r) => r === 'puissante-mere-des-loups').length > 1) {
    throw new Error('Il y a une seule Puissante Mère des Loups.');
  }
  // Sans majorité villageoise, la partie ne peut pas se gagner.
  if (countWolfCamp(roles) * 2 > playerCount) {
    throw new Error('Les Villageois doivent rester majoritaires.');
  }
  const seen = new Set<RoleId>();
  for (const id of roles) {
    if (UNIQUE_ROLES.includes(id)) {
      if (seen.has(id)) throw new Error(`${ROLE_BY_ID[id].name} ne peut apparaître qu'une fois.`);
      seen.add(id);
    }
  }
}

/**
 * Distribue les blasons. Le meneur peut imposer une répartition exacte ;
 * sinon le tirage suit le tableau officiel du livret.
 */
export function dealRoles(playerCount: number, seed: number, forced?: RoleId[]): RoleId[] {
  validate(playerCount);
  if (forced) {
    validateForced(forced, playerCount);
    return forced.slice();
  }

  const wolves = Math.min(wolfCount(playerCount), MAX_LOUP_GAROU);
  const pool: RoleId[] = [];

  for (let i = 0; i < wolves; i++) pool.push('loup-garou');
  pool.push('puissante-mere-des-loups');

  // Personnages à pouvoir, mélangés puis limités à cinq, comme le tableau du livret.
  const powers = shuffle(UNIQUE_ROLES, seed).slice(0, MAX_POWER_ROLES);
  for (const id of powers) pool.push(id);

  // On complète avec des Simples Villageois.
  while (pool.length < playerCount) pool.push('simple-villageois');

  return shuffle(pool, seed ^ 0x9e3779b9);
}