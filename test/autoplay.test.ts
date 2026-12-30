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
  condemnPlayer,
  splitVote,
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
 * Ce qui doit rester vrai a tout instant. Un invariant qui casse est un bug,
 * même quand la partie continue a avancer : c'est ainsi qu'on attrape une liste
 * de morts qui cite un vivant, ou un nom cité deux fois.
 */
function verify(g: Game, where: string): string | null {
  const names = g.players.map((p) => p.name);
  if (new Set(names).size !== names.length) return `${where} : deux joueurs portent le même nom`;

  for (const v of g.day.nightVictims) {
    const p = g.players.find((x) => x.name === v);
    if (!p) return `${where} : la nuit cite ${v}, qui n'existe pas`;
    if (p.alive) return `${where} : la nuit presente ${v} comme mort, il joue encore`;
  }
  if (new Set(g.day.nightVictims).size !== g.day.nightVictims.length) {
    return `${where} : la nuit cite un même nom deux fois`;
  }

  // Pas de condition de victoire ici : « plus aucun Loup en jeu » est un état
  // transitoire, tout a fait normal avant que le compteur ne declared le gain.
  return null;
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
  // Une table de 28 demande beaucoup de nuits : le plafond suit la taille, et
  // assez largement, sinon on mesure la patience et non la robustesse.
  const cap = Math.max(12, count * 2);

  while (nights < cap) {
    const broken = verify(game, `nuit ${nights}`);
    if (broken) return { nights, winner: null, stuck: broken };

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
    const afterNight = verify(game, `jour ${nights}`);
    if (afterNight) return { nights, winner: null, stuck: afterNight };

    // --- Le jour : le meneur tape le condamné, ou déclare un village partagé. ---
    const alive = game.players.filter((p) => p.alive);
    const hunter = game.players.find(
      (p) => !p.alive && p.role === 'chasseur' && !game.usedPowers.includes('chasseur'),
    );
    if (hunter && alive.length > 0) game = chasseurShot(game, pick(alive, rand).name);

    if (rand() < 0.8 && alive.length > 0) {
      // Le meneur voit les doigts et tape le condamné ; il ne se dénonce pas.
      const condemned = pick(alive, rand);
      if (rand() < 0.25 && alive.length >= 2) {
        // Un village partagé de temps en temps : le deuxième vote sans débat.
        game = splitVote(game, [alive[0]!.name, alive[1]!.name]);
        if (game.day.tie) game = condemnPlayer(game, game.day.exAequo[0]!);
      } else {
        game = condemnPlayer(game, condemned.name);
      }
      const afterVote = verify(game, `vote ${nights}`);
      if (afterVote) return { nights, winner: null, stuck: afterVote };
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

  it('la nuit ne dépasse pas les étapes du livret', () => {
    for (let count = 3; count <= 28; count += 5) {
      const game = createGame(names(count), count);
      const steps = nightSteps(game);
      expect(steps.length).toBeLessThanOrEqual(13);
      // Les deux bornes de la nuit ne se repetent pas.
      expect(steps.filter((s) => s === 'loups-garous').length).toBeLessThanOrEqual(1);
    }
  });

  it('aucun rôle mort ne garde un pouvoir', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const game = createGame(names(12), seed);
      // On tue tout le monde sauf un villageois.
      let g = game;
      for (const p of g.players.filter((x) => x.role !== 'simple-villageois')) {
        g = { ...g, players: g.players.map((x) => (x.name === p.name ? { ...x, alive: false } : x)) };
      }
      const after = new Set(g.players.filter((p) => p.alive).map((p) => p.role));
      // Les étapes ne citent que des roles encore en jeu.
      const BOUNDS = ['endormissement', 'reveil'];
      for (const step of nightSteps(g)) {
        if (BOUNDS.includes(step)) continue;
        // Une etape de nuit corresponds a un rôle, ou a un groupe (les loups).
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

describe('un balayage large ne casse jamais', () => {
  it('toute la plage de joueurs, sur plusieurs graines', () => {
    const problems: string[] = [];
    for (let count = 3; count <= 28; count++) {
      for (let seed = 1; seed <= 20; seed++) {
        const out = playOne(count, seed * 977 + count);
        if (out.stuck) problems.push(`${count} joueurs, graine ${seed} : ${out.stuck}`);
      }
    }
    expect(problems, problems.slice(0, 5).join(' | ')).toEqual([]);
  });

  it('le jour peut ne condamner personne, sans blocage', () => {
    // La moitié des journées se terminent sur « Personne » : le Bouc Émissaire
    // et l'absence de majorité ne doivent pas figer la partie.
    const problems: string[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const rand = rng(seed * 31);
      const roles = table(8, rand);
      let g: Game = createGame(names(8), seed, roles);
      for (let night = 0; night < 10 && !checkVictory(g); night++) {
        const alive = g.players.filter((p) => p.alive);
        if (alive.length === 0) break;
        // Journée sans condamné : le village se partage deux fois de suite,
        // et « s'il y a une nouvelle égalité, aucun des joueurs n'est éliminé ».
        g = splitVote(g, [alive[0]!.name, alive[1]!.name]);
        if (g.day.tie) g = splitVote(g, g.day.exAequo);
        if (checkVictory(g)) break;
        g = startNextNight(g);
      }
      const broken = verify(g, 'journées vides');
      if (broken) problems.push(`graine ${seed} : ${broken}`);
    }
    expect(problems, problems.slice(0, 3).join(' | ')).toEqual([]);
  });
});
