import type { Game } from './core/types';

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

export function loadGame(): Game | null {
  const s = local();
  if (!s) return null;
  try {
    const raw = s.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Game;
    if (!Array.isArray(parsed.players) || parsed.players.length === 0) return null;
    return parsed;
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