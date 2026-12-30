import type { Game, Player, RoleId } from './core/types';
import { ROLES, ROLE_BY_ID } from './core/roles';

/**
 * Persistance locale : une partie survit au rechargement du téléphone.
 * Rien ne quitte l'appareil, aucun serveur ne voit les blasons.
 */

const KEY = 'loup-garou-meneur:partie:v1';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function local(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !('localStorage' in window)) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveGame(game: Game): void {
  const s = local();
  if (!s) return;
  try {
    s.setItem(KEY, JSON.stringify(game));
  } catch {
    /* quota plein ou navigation privée : on ignore, la partie reste en mémoire */
  }
}

/**
 * Une charge utile relue depuis le téléphone peut avoir été éditee à la main,
 * tronquee par le quota, ou produite par une version precedente. On ne rend la
 * partie que si elle rejoue vraiment : un joueur sans rôle ferait planer
 * l’écran au rendu suivant.
 */
function isPlayer(value: unknown): value is Player {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  if (typeof p.name !== 'string' || p.name.trim().length === 0) return false;
  if (typeof p.role !== 'string' || !ROLE_BY_ID[p.role as RoleId]) return false;
  if (typeof p.effectiveRole !== 'string' || !ROLE_BY_ID[p.effectiveRole as RoleId]) return false;
  return typeof p.alive === 'boolean';
}

function isGame(value: unknown): value is Game {
  if (typeof value !== 'object' || value === null) return false;
  const g = value as Partial<Game>;
  if (!Array.isArray(g.players) || g.players.length === 0) return false;
  if (!g.players.every(isPlayer)) return false;
  if (typeof g.night?.number !== 'number' || !Number.isInteger(g.night.number)) return false;
  if (g.phase !== 'reveal' && g.phase !== 'nuit' && g.phase !== 'jour') return false;
  if (!Array.isArray(g.day?.nightVictims)) return false;
  // Les blasons du centre sont apparus après la première mise en ligne : une
  // partie déjà enregistrée peut ne pas les avoir.
  if (g.centerBlasons !== undefined && !Array.isArray(g.centerBlasons)) return false;
  return true;
}

/** Remplit ce qui manque à une partie rechargeée depuis une ancienne version. */
function normalize(value: Game): Game {
  const ids = ROLES.map((r) => r.id);
  const center = Array.isArray(value.centerBlasons)
    ? value.centerBlasons.filter((id) => ids.includes(id))
    : [];
  return { ...value, centerBlasons: center };
}

export function loadGame(): Game | null {
  const s = local();
  if (!s) return null;
  try {
    const raw = s.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isGame(parsed)) return null;
    return normalize(parsed);
  } catch {
    return null;
  }
}

export function clearGame(): void {
  const s = local();
  if (!s) return;
  try {
    s.removeItem(KEY);
  } catch {
    /* ignore */
  }
}