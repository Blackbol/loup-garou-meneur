import type { RoleId } from './types';
import { ROLES, ROLE_BY_ID, UNIQUE_ROLES, isWolf } from './roles';

/**
 * L'Édition Spéciale 25 ans contient 28 blasons : 5 Loups-Garous, 1 Puissante
 * Mère des Loups, 14 personnages uniques et 8 Simples Villageois. Un blason par
 * joueur, d'où 3 joueurs minimum (1 loup, 2 villageois) et 28 au maximum.
 */
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 28;

/**
 * Personnages exclusifs au matériel : on ne peut pas en distribuer deux.
 * Les 5 Loups-Garou et les 8 Simples Villageois sont des exemplaires multiples.
 */


/** 5 Loups-Garou dans la boîte. */
export const MAX_LOUP_GAROU = 5;
/** 8 Simples Villageois dans la boîte. */
export const MAX_SIMPLES = 8;
/** 14 personnages uniques dans la boîte. */
export const MAX_UNIQUE = 14;
/** Le tableau du livret n'aligne pas plus de cinq personnages à pouvoir. */
const TABLE_POWER_ROLES = 5;

/**
 * Nombre de Loups-Garou d'après le tableau de répartition du livret officiel
 * (scénario 1, « La doublure du Marionnettiste »). Les onze lignes du tableau,
 * de 8 à 18 joueurs, se lisent toutes comme `ceil((n - 1) / 3,5)` borné à cinq ;
 * la même formule prolonge la distribution au-delà de la table imprimée.
 */
export function wolfCount(playerCount: number): number {
  const ratio = Math.ceil((playerCount - 1) / 3.5);
  return Math.min(MAX_LOUP_GAROU, Math.max(1, ratio));
}

/**
 * La Puissante Mère des Loups compte dans le camp des loups. On ne l'ajoute que
 * si le village reste majoritaire derrière elle, ce qui exclut les petites parties.
 */
function includesPuissanteMere(playerCount: number): boolean {
  return (wolfCount(playerCount) + 1) * 2 < playerCount;
}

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

  const wolves = wolfCount(playerCount);
  const pool: RoleId[] = [];

  for (let i = 0; i < wolves; i++) pool.push('loup-garou');
  if (includesPuissanteMere(playerCount)) pool.push('puissante-mere-des-loups');

  // Au moins cinq personnages à pouvoir, comme le tableau du livret ; au-delà,
  // on en aligne davantage dès que les 8 Simples Villageois sont épuisés.
  const rest = playerCount - pool.length;
  const wanted = Math.min(rest, MAX_UNIQUE, Math.max(TABLE_POWER_ROLES, rest - MAX_SIMPLES));
  for (const id of shuffle(UNIQUE_ROLES, seed).slice(0, wanted)) pool.push(id);

  // On complète avec des Simples Villageois.
  while (pool.length < playerCount) pool.push('simple-villageois');

  return shuffle(pool, seed ^ 0x9e3779b9);
}
/** Un blason et le nombre d'exemplaires encore disponibles. */
export interface Stock {
  id: RoleId;
  left: number;
}

/**
 * Ce qui reste a distribuer, blason par blason.
 *
 * Les joueurs rentrent leur rôle à la main : le compteur ne distribue pas au
 * hasard, il se contente de suivre ce qui a déjà été pris et de refuser ce que
 * la boîte ne contient plus.
 */
export function stock(claimed: RoleId[]): Stock[] {
  const taken = new Map<RoleId, number>();
  for (const id of claimed) taken.set(id, (taken.get(id) ?? 0) + 1);

  const out: Stock[] = [];
  for (const role of ROLES) {
    const used = taken.get(role.id) ?? 0;
    const cap = capacityOf(role.id);
    if (cap === null) {
      // Personnages uniques : un seul exemplaire dans la boîte.
      if (used === 0) out.push({ id: role.id, left: 1 });
      continue;
    }
    if (used < cap) out.push({ id: role.id, left: cap - used });
  }
  return out;
}

/** Nombre d'exemplaires d'un blason dans la boîte, ou null si unique. */
function capacityOf(id: RoleId): number | null {
  if (id === 'loup-garou') return MAX_LOUP_GAROU;
  if (id === 'simple-villageois') return MAX_SIMPLES;
  if (id === 'puissante-mere-des-loups') return 1;
  return null;
}

/**
 * Ce qui empeche une table de demarrer, sans lever d'exception.
 *
 * Le compteur laisse le humain poser les blasons a la main : il peut donc
 * construire une table impossible (aucun Loup, Loups trop nombreux, village
 * non majoritaire). Mieux vaut le dire tout de suite que de figer l'ecran
 * quand createGame refuse.
 *
 * Renvoie une phrase d'explication, ou null quand la table peut encore aller
 * au bout.
 */
export function tableProblem(claimed: RoleId[], playerCount: number): string | null {
  if (claimed.length > playerCount) {
    return `Il y a plus de blasons poses que de joueurs : ${playerCount} maximum.`;
  }

  const wolves = countWolves(claimed);
  if (wolves > MAX_LOUP_GAROU) {
    return `Le matériel ne contient que ${MAX_LOUP_GAROU} Loups-Garous.`;
  }
  if (claimed.filter((r) => r === 'puissante-mere-des-loups').length > 1) {
    return 'Il y a une seule Puissante Mère des Loups.';
  }

  // Tant qu'il reste des places a remplir, on ne peut rien conclure : un Loup
  // pourra encore etre pose.
  if (claimed.length < playerCount) return null;

  if (wolves === 0) return 'La répartition doit contenir au moins un Loup-Garou.';
  if (countWolfCamp(claimed) * 2 > playerCount) {
    return 'Les Villageois doivent rester majoritaires.';
  }
  return null;
}
