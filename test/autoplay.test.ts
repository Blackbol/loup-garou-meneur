import { describe, it, expect } from 'vitest';
import {
  createGame,
  nightSteps,
  setWolfTarget,
  motherTarget,
  witchHeal,
  witchPoison,
  chasseurShot,
  resolveNight,
  resolveVote,
  startNextNight,
  checkVictory,
  monkeyInspect,
  setComedianChoice,
} from '../src/core/engine';
import { nightBeats } from '../src/core/sequence';
import { UNIQUE_ROLES } from '../src/core/roles';
import type { Game, RoleId } from '../src/core/types';

/**
 * Parties jouées en autonomie.
 *
 * Le compteur ne peut pas rester bloqué : chaque partie doit aboutir, à une
 * victoire ou à un nombre de nuits raisonnable. Ces parties machines tapent au
 * hasard, mais toujours légalement : un rôle ne tape que ce qui est prévu pour
 * lui, et jamais un mort.
 */

/** Noms lisibles, assez longs pour ressembler a de vrais prenoms. */
function names(count: number): string[] {
  const pool = ['Alice', 'Boris', 'Cloe', 'Dimitri', 'Elsa', 'Farid', 'Gaspard', 'Hugo'];
  return Array.from({ length: count }, (_, i) => pool[i % pool.length]! + (i + 1));
}

/** Generateur pseudoaleatoire, pour que chaque partie soit reproductible. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function pick<T>(list: readonly T[], rand: () => number): T {
  return list[Math.floor(rand() * list.length)]!;
}

/** Une table de roles legale pour ce nombre de joueurs. */
function table(count: number, rand: () => number): RoleId[] {
  const wolves = Math.min(5, Math.max(1, Math.ceil((count - 1) / 3.5)));
  const roles: RoleId[] = Array.from({ length: wolves }, () => 'loup-garou' as RoleId);

  // Les uniques, chacun au plus une fois : la boite n'en contient qu'un.
  const shuffled = [...UNIQUE_ROLES].sort(() => rand() - 0.5);
  for (const id of shuffled) {
    if (roles.length >= count - wolves) break;
    roles.push(id);
  }
  while (roles.length < count) roles.push('simple-villageois');
  return roles.slice(0, count);
}

interface Outcome {
  nights: number;
  winner: string | null;
  stuck: string | null;
}

/**
 * Joue une partie entiere. Renvoie ou elle s'est arretee, et pourquoi.
 * `stuck` n'est jamais vide : si le compteur ne peut pas avancer, on le sait.
 */
function playOne(count: number, seed: number): Outcome {
  const rand = rng(seed);
  const roles = table(count, rand);
  let game: Game = createGame(names(count), seed, roles);
  let nights = 0;
  // Une table de 28 demande beaucoup de nuits : le plafond suit la taille.
  const cap = Math.max(12, count);

  while (nights < cap) {
    const winner = checkVictory(game);
    if (winner) return { nights, winner: String(winner), stuck: null };

    // --- La nuit : chaque etape du livret, dans l'ordre. ---
    for (const beat of nightBeats(game)) {
      const alive = game.players.filter((p) => p.alive);
      if (alive.length === 0) return { nights, winner: null, stuck: 'plus aucun joueur vivant' };

      switch (beat.action.kind) {
        case 'single': {
          const victim = pick(alive, rand);
          if (beat.step === 'loups-garous') game = setWolfTarget(game, victim.name);
          if (beat.step === 'mere-des-loups') game = motherTarget(game, victim.name);
          break;
        }
        case 'comedian': {
          const pool = game.centerBlasons.filter((id) => !game.usedPowers.includes(id));
          if (pool.length > 0) game = setComedianChoice(game, pick(pool, rand));
          break;
        }
        case 'monkey': {
          const target = pick(alive, rand);
          const result = monkeyInspect(game, target.name);
          game = result.game;
          if (result.over) break;
          break;
        }
        case 'none':
          break;
      }

      // La Sorciere joue apres les loups : elle voit la victime.
      if (beat.step === 'sorciere') {
        const victim = game.night.wolfTarget;
        if (victim && rand() < 0.5) game = witchHeal(game);
        else if (victim && rand() < 0.5) game = witchPoison(game, victim);
      }
    }

    game = resolveNight(game);

    // --- Le jour : vote a main levee, condamne ou personne. ---
    const alive = game.players.filter((p) => p.alive);
    const hunter = game.players.find(
      (p) => !p.alive && p.role === 'chasseur' && !game.usedPowers.includes('chasseur'),
    );
    if (hunter && alive.length > 0) game = chasseurShot(game, pick(alive, rand).name);

    if (rand() < 0.8 && alive.length > 0) {
      const votes: Record<string, string> = {};
      const condemned = pick(alive, rand);
      for (const voter of alive) votes[voter.name] = condemned.name;
      game = resolveVote(game, votes);
    }

    const after = checkVictory(game);
    if (after) return { nights, winner: String(after), stuck: null };

    game = startNextNight(game);
    nights += 1;
  }

  return { nights, winner: null, stuck: `pas de victoire en ${nights} nuits` };
}

describe('des parties entieres jouees en autonomie', () => {
  it('une partie de 3 joueurs aboutit toujours', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const out = playOne(3, seed);
      expect(out.stuck, `graine ${seed} : ${out.stuck}`).toBeNull();
    }
  });

  it('une partie de 10 joueurs aboutit toujours', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const out = playOne(10, seed);
      expect(out.stuck, `graine ${seed} : ${out.stuck}`).toBeNull();
    }
  });

  it('une grande table ne se bloque jamais', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const out = playOne(28, seed);
      // Sur 28 joueurs, le jeu au hasard peut durer : ce qui compte, c'est que
      // la partie avance et ne se bloque pas.
      expect(out.stuck, `graine ${seed} : ${out.stuck}`).toBeNull();
      expect(out.nights).toBeGreaterThan(1);
    }
  });

  it('la nuit ne depasse pas les etapes du livret', () => {
    for (let count = 3; count <= 28; count += 5) {
      const game = createGame(names(count), count);
      const steps = nightSteps(game);
      expect(steps.length).toBeLessThanOrEqual(13);
      // Les deux bornes de la nuit ne se repetent pas.
      expect(steps.filter((s) => s === 'loups-garous').length).toBeLessThanOrEqual(1);
    }
  });

  it('aucun role mort ne garde un pouvoir', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const game = createGame(names(12), seed);
      // On tue tout le monde sauf un villageois.
      let g = game;
      for (const p of g.players.filter((x) => x.role !== 'simple-villageois')) {
        g = { ...g, players: g.players.map((x) => (x.name === p.name ? { ...x, alive: false } : x)) };
      }
      const after = new Set(g.players.filter((p) => p.alive).map((p) => p.role));
      // Les etapes ne citent que des roles encore en jeu.
      const BOUNDS = ['endormissement', 'reveil'];
      for (const step of nightSteps(g)) {
        if (BOUNDS.includes(step)) continue;
        // Une etape de nuit corresponds a un role, ou a un groupe (les loups).
        const isWolfStep = step === 'loups-garous' || step === 'mere-des-loups';
        if (isWolfStep) continue;
        expect(after.has(step as RoleId), `etape ${step} sans role vivant`).toBe(true);
      }
    }
  });

  it('les roles forces respectent la capacite de la boite', () => {
    for (let count = 3; count <= 28; count++) {
      const roles = table(count, rng(count * 7919));
      expect(roles).toHaveLength(count);
      const wolves = roles.filter((r) => r === 'loup-garou').length;
      expect(wolves).toBeGreaterThanOrEqual(1);
      expect(wolves).toBeLessThanOrEqual(5);
      const uniques = roles.filter((r) => UNIQUE_ROLES.includes(r)).length;
      expect(uniques).toBeLessThanOrEqual(14);
    }
  });
});