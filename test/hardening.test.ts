// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import {
  dealRoles,
  countWolves,
  countWolfCamp,
  MIN_PLAYERS,
  MAX_PLAYERS,
  MAX_LOUP_GAROU,
  MAX_SIMPLES,
  MAX_UNIQUE,
} from '../src/core/deal';
import {
  createGame,
  resolveVote,
  checkVictory,
  activeRole,
  setWolfTarget,
  resolveNight,
} from '../src/core/engine';
import { ROLE_BY_ID, isWolf, UNIQUE_ROLES } from '../src/core/roles';
import { loadGame, saveGame, clearGame } from '../src/storage';
import type { Game, RoleId } from '../src/core/types';

/**
 * Suite adversariale. On écrit ici comme un casseur : entrées hostiles,
 * répartitions impossibles, données corrompues, graines pathologiques. Le but
 * n'est pas de revoir les règles déjà couvertes, mais de vérifier que rien ne
 * casse, ne fuit ni ne boucle quand la partie reçoit ce qu'elle ne devrait
 * jamais recevoir.
 */

const KEY = 'loup-garou-meneur:partie:v1';

function names(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `Joueur ${i + 1}`);
}

describe('inventaire sous tirage intensif', () => {
  it('tient les limites du materiel pour chaque table et chaque graine', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      for (let seed = 0; seed < 40; seed++) {
        const roles = dealRoles(n, seed);
        expect(roles).toHaveLength(n);
        expect(countWolves(roles)).toBeGreaterThanOrEqual(1);
        expect(countWolves(roles)).toBeLessThanOrEqual(MAX_LOUP_GAROU);
        expect(roles.filter((r) => r === 'simple-villageois').length).toBeLessThanOrEqual(MAX_SIMPLES);
        expect(roles.filter((r) => r === 'puissante-mere-des-loups').length).toBeLessThanOrEqual(1);
        expect(countWolfCamp(roles) * 2).toBeLessThanOrEqual(n);

        const uniques = roles.filter((r) => UNIQUE_ROLES.includes(r));
        expect(new Set(uniques).size).toBe(uniques.length);
        expect(uniques.length).toBeLessThanOrEqual(MAX_UNIQUE);
      }
    }
  });

  it('ne confond jamais la Puissante Mère avec un Loup-Garou simple', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, n * 31);
      const meres = roles.filter((r) => r === 'puissante-mere-des-loups').length;
      expect(countWolfCamp(roles)).toBe(countWolves(roles) + meres);
    }
  });
});

describe('entrees hostiles sur le nombre de joueurs', () => {
  it.each([2, 29, 0, -1, -28, 3.5, 8.2, NaN, Infinity, -Infinity, 1e21, 2 ** 53])(
    'refuse la valeur %s',
    (n) => {
      expect(() => dealRoles(n, 1)).toThrow();
    },
  );

  it('refuse aussi les valeurs illisibles venues d’une saisie', () => {
    for (const raw of ['2', '29', '', 'abc', '1.5', '1e3']) {
      const n = Number(raw);
      expect(() => dealRoles(Number.isFinite(n) ? n : NaN, 1)).toThrow();
    }
  });
});

describe('repartitions imposées impossibles', () => {
  it('refuse une longueur qui ne couvre pas la table', () => {
    expect(() => dealRoles(8, 1, ['loup-garou'])).toThrow();
  });

  it('refuse un personnage inconnu', () => {
    const roles: RoleId[] = [
      'loup-garou', 'simple-villageois', 'simple-villageois', 'fantome',
    ] as RoleId[];
    expect(() => dealRoles(4, 1, roles)).toThrow(/inconnu/);
  });

  it('refuse six Loups-Garous alors que la boite n en contient que cinq', () => {
    const roles: RoleId[] = ['loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou'];
    expect(() => dealRoles(6, 1, roles)).toThrow(/matériel|5 Loups/i);
  });

  it('refuse deux Puissantes Mères des Loups', () => {
    const roles: RoleId[] = [
      'loup-garou', 'puissante-mere-des-loups', 'puissante-mere-des-loups',
      'simple-villageois', 'simple-villageois', 'simple-villageois',
      'simple-villageois', 'simple-villageois',
    ];
    expect(() => dealRoles(8, 1, roles)).toThrow(/Mère/);
  });

  it('refuse un personnage unique en double', () => {
    const roles: RoleId[] = [
      'loup-garou', 'voyante', 'voyante', 'sorciere',
      'simple-villageois', 'simple-villageois', 'simple-villageois', 'simple-villageois',
    ];
    expect(() => dealRoles(8, 1, roles)).toThrow(/une fois/);
  });

  it('refuse une repartition oil les loups sont majoritaires', () => {
    const roles: RoleId[] = ['loup-garou', 'loup-garou', 'loup-garou', 'simple-villageois'];
    expect(() => dealRoles(4, 1, roles)).toThrow(/majorit/i);
  });

  it('refuse une repartition sans aucun loup', () => {
    const roles: RoleId[] = ['simple-villageois', 'voyante', 'sorciere', 'chasseur'];
    expect(() => dealRoles(4, 1, roles)).toThrow(/Loup/i);
  });
});

/** Une nuit jouée à la main : les loups désignent leur victime, puis vient l’ordre du jour. */
function playNight(game: Game, seed: number): Game {
  const prey = game.players.filter((p) => p.alive && !isWolf(p.role));
  if (prey.length > 0) {
    const safe = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : 0;
    game = setWolfTarget(game, prey[safe % prey.length]!.name);
  }
  return resolveNight(game);
}

describe('parties conduites jusqu au bout', () => {
  it('ne casse jamais sur une partie complète jouée au hasard', () => {
    for (let n = 5; n <= 20; n += 3) {
      for (let seed = 0; seed < 12; seed++) {
        let game: Game = createGame(names(n), seed);
        let guard = 0;
        while (!game.winner && guard < 30) {
          guard += 1;
          game = playNight(game, seed + game.night.number);
          if (game.winner) break;

          const alive = game.players.filter((p) => p.alive);
          const counts: Record<string, number> = {};
          for (let i = 0; i < alive.length; i++) {
            const target = alive[(i * 7 + seed) % alive.length]!;
            if (target.name === alive[i]!.name) continue;
            counts[target.name] = (counts[target.name] ?? 0) + 1;
          }
          game = resolveVote(game, counts);
          if (game.day.tie) {
            // Deuxième vote sans débat, uniquement contre les ex æquo.
            const second: Record<string, number> = {};
            for (const name of game.day.exAequo) second[name] = (seed % 2) + 1;
            game = resolveVote(game, second);
          }
          const winner = checkVictory(game);
          if (winner) game = { ...game, winner };
        }

        expect(game.players).toHaveLength(n);
        expect(game.players.filter((p) => !p.alive).length).toBeLessThanOrEqual(n);
        for (const p of game.players) {
          expect(ROLE_BY_ID[activeRole(p)]).toBeDefined();
        }
      }
    }
  });

  it('survit a des prenoms identiques', () => {
    const game = createGame(['A', 'A', 'A', 'A'], 3);
    expect(game.players).toHaveLength(4);
    expect(playNight(game, 11).phase).toBe('jour');
  });

  it('tient avec des graines pathologiques', () => {
    for (const seed of [0, -1, 2 ** 32 - 1, 2 ** 32, 1.5, NaN]) {
      const game = createGame(names(9), seed);
      expect(countWolves(game.players.map((p) => p.role))).toBeGreaterThanOrEqual(1);
      expect(playNight(game, seed).phase).toBe('jour');
    }
  });

  it('ne designe personne quand plus aucune proie nest vivante', () => {
    let game = createGame(names(4), 2);
    for (const p of game.players.filter((x) => !isWolf(x.role))) {
      game = { ...game, players: game.players.map((x) => (x.name === p.name ? { ...x, alive: false } : x)) };
    }
    expect(playNight(game, 4).phase).toBe('jour');
  });
});

describe('persistance hostile', () => {
  it.each([
    '',
    'null',
    '[]',
    '"une chaine"',
    '{}',
    '{"players":"pas-un-tableau"}',
    '{"players":[{}]}',
    '{"players":[null]}',
    '{"players":[{"name":1}],"night":{}}',
    '{"__proto__":{"polluted":true}}',
    '{"players":' + '['.repeat(200) + ']'.repeat(200) + '}',
    'x'.repeat(200000),
  ])('ne casse pas sur la charge %s', (payload) => {
    window.localStorage.setItem(KEY, payload);
    expect(() => loadGame()).not.toThrow();
  });

  it('ne polue pas le prototype via une charge __proto__', () => {
    window.localStorage.setItem(KEY, '{"__proto__":{"polluted":true},"players":[]}');
    loadGame();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rejette une charge qui ne ressemble pas a une partie', () => {
    window.localStorage.setItem(KEY, '{"players":[{"name":"A"}]}');
    expect(loadGame()).toBeNull();
  });

  it('fait un aller-retour d une partie reelle', () => {
    const game = createGame(names(8), 5);
    saveGame(game);
    const back = loadGame();
    expect(back).not.toBeNull();
    expect(back!.players.map((p) => p.name)).toEqual(game.players.map((p) => p.name));

    clearGame();
    expect(loadGame()).toBeNull();
  });
});
describe('les parties enregistrées avant la refonte', () => {
  it('recharge une partie sans blasons du centre', () => {
    const legacy = createGame(['A', 'B', 'C', 'D', 'E'], 5);
    delete (legacy as Partial<Game>).centerBlasons;
    saveGame(legacy);
    const loaded = loadGame();
    expect(loaded).not.toBeNull();
    expect(Array.isArray(loaded!.centerBlasons)).toBe(true);
  });

  it('rejette un centre qui n’est pas une liste', () => {
    const game = createGame(['A', 'B', 'C', 'D', 'E'], 5);
    saveGame({ ...game, centerBlasons: "voyante" } as unknown as Game);
    const loaded = loadGame();
    expect(loaded === null || Array.isArray(loaded.centerBlasons)).toBe(true);
  });
});
