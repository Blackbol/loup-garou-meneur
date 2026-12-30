import { describe, it, expect } from 'vitest';
import type { RoleId } from '../src/core/types';
import { tableProblem } from '../src/core/deal';
import {
  dealRoles,
  countWolves,
  countWolfCamp,
  MIN_PLAYERS,
  MAX_PLAYERS,
  MAX_LOUP_GAROU,
  MAX_SIMPLES,
  stock,
} from '../src/core/deal';

const UNIQUE = new Set<RoleId>([
  'petite-fille', 'voyante', 'sorciere', 'cupidon', 'chasseur', 'montreur-d-ours',
  'idiot-du-village', 'juge-beugle', 'comedien', 'servante-devouee', 'bouc-emissaire',
  'marionnettiste', 'singe-savant', 'colosse',
]);

describe('bornes du jeu', () => {
  it('accepte de 3 joueurs jusqu’au nombre de blasons de l’Édition Spéciale 25 ans', () => {
    expect(MIN_PLAYERS).toBe(3);
    expect(MAX_PLAYERS).toBe(28);
  });

  it('refuse un nombre de joueurs hors bornes', () => {
    expect(() => dealRoles(2, 1)).toThrow();
    expect(() => dealRoles(29, 1)).toThrow();
    expect(() => dealRoles(0, 1)).toThrow();
    expect(() => dealRoles(-5, 1)).toThrow();
    expect(() => dealRoles(4.5, 1)).toThrow();
    expect(() => dealRoles(NaN, 1)).toThrow();
  });
});

describe('inventaire de l’Édition Spéciale 25 ans', () => {
  it('ne distribue jamais plus de 5 Loups-Garou, 8 Simples ni 1 Puissante Mère', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, n);
      expect(countWolves(roles)).toBeLessThanOrEqual(5);
      expect(roles.filter((r) => r === 'puissante-mere-des-loups')).toHaveLength(
        roles.includes('puissante-mere-des-loups') ? 1 : 0,
      );
      expect(roles.filter((r) => r === 'simple-villageois').length).toBeLessThanOrEqual(8);
    }
  });

  it('ne distribue jamais deux fois le même personnage à pouvoir', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, n * 7);
      const powers = roles.filter((r) => UNIQUE.has(r));
      expect(new Set(powers).size).toBe(powers.length);
      expect(powers.length).toBeLessThanOrEqual(14);
    }
  });

  it('garde les Villageois en majorité sur toute la plage', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, n);
      expect(countWolfCamp(roles) * 2).toBeLessThanOrEqual(n);
    }
  });

  it('suit le tableau officiel du livret pour 8 à 18 joueurs', () => {
    const officiel: Record<number, number> = {
      8: 2, 9: 3, 10: 3, 11: 3, 12: 4, 13: 4, 14: 4, 15: 4, 16: 5, 17: 5, 18: 5,
    };
    for (const [n, wolves] of Object.entries(officiel)) {
      expect(countWolves(dealRoles(Number(n), Number(n)))).toBe(wolves);
    }
  });

  it('extrapolle le même ratio au-delà de la table du livret', () => {
    for (let n = 19; n <= MAX_PLAYERS; n++) {
      expect(countWolves(dealRoles(n, n))).toBe(5);
    }
  });

  it('joue une partie à 3 joueurs sans rendre le village incapable de gagner', () => {
    const roles = dealRoles(3, 1);
    expect(roles).toHaveLength(3);
    expect(countWolves(roles)).toBe(1);
    expect(countWolfCamp(roles) * 2).toBeLessThan(3);
  });
});

describe('répartition des rôles', () => {
  it('donne exactement un rôle par joueur', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, 1);
      expect(roles).toHaveLength(n);
    }
  });

  it('distribue au moins un Loup-Garou, et la Puissante Mère dès que le village reste majoritaire', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, 1);
      expect(roles.filter((r) => r === 'loup-garou').length).toBeGreaterThanOrEqual(1);
      const mere = roles.filter((r) => r === 'puissante-mere-des-loups');
      expect(mere.length).toBeLessThanOrEqual(1);
      if (mere.length === 1) expect(countWolfCamp(roles) * 2).toBeLessThan(n);
    }
  });

  it('garde la Puissante Mère des Loups sur toute la table officielle du livret', () => {
    for (let n = 8; n <= 18; n++) {
      expect(dealRoles(n, 1).filter((r) => r === 'puissante-mere-des-loups')).toHaveLength(1);
    }
  });

  it('ne distribue jamais plus de 5 Loups-Garous, la limite du matériel', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, 1);
      expect(roles.filter((r) => r === 'loup-garou').length).toBeLessThanOrEqual(5);
    }
  });

  it('laisse les Villageois majoritaires, la condition de victoire du village', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, 1);
      expect(countWolfCamp(roles) * 2).toBeLessThanOrEqual(n);
    }
  });

  it('distribue chaque personnage unique au plus une fois', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, 1);
      for (const id of UNIQUE) {
        expect(roles.filter((r) => r === id).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('est reproductible à graine égale', () => {
    expect(dealRoles(12, 42)).toEqual(dealRoles(12, 42));
  });

  it('produit des distributions différentes à graines différentes', () => {
    const a = dealRoles(14, 1);
    const b = dealRoles(14, 2);
    expect(a).not.toEqual(b);
  });

  it('respecte la répartition officielle du tableau pour 12 joueurs', () => {
    // Livret, scénario 1 : 12 joueurs = 4 Loups-Garou, 5 personnages à pouvoir,
    // 3 Simples Villageois. Ici la Puissante Mère des Loups prend un slot de pouvoir.
    const roles = dealRoles(12, 7);
    expect(countWolves(roles)).toBe(4);
    expect(roles.filter((r) => r === 'puissante-mere-des-loups')).toHaveLength(1);
    expect(roles.filter((r) => UNIQUE.has(r)).length).toBeLessThanOrEqual(5);
    expect(roles.filter((r) => r === 'simple-villageois').length).toBeGreaterThan(0);
  });

  it('suit le tableau officiel du nombre de Loups-Garou', () => {
    const attendu: Record<number, number> = { 8: 2, 9: 3, 10: 3, 11: 3, 12: 4, 15: 4, 16: 5, 18: 5 };
    for (const [n, w] of Object.entries(attendu)) {
      expect(countWolves(dealRoles(Number(n), 3))).toBe(w);
    }
  });

  it('remplit toujours la table jusqu’au nombre de joueurs', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      expect(dealRoles(n, 11)).toHaveLength(n);
    }
  });

  it('accepte une répartition imposée par le meneur', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou', 'puissante-mere-des-loups',
      'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    expect(dealRoles(8, 1, forced)).toEqual(forced);
  });

  it('refuse une répartition imposée incomplète ou incohérente', () => {
    expect(() => dealRoles(8, 1, ['voyante'])).toThrow();
    expect(() => dealRoles(8, 1, ['loup-garou', 'simple-villageois'])).toThrow();
    expect(() => dealRoles(8, 1, ['simple-villageois', 'voyante'])).toThrow();
    expect(() =>
      dealRoles(8, 1, [
        'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou',
        'simple-villageois', 'simple-villageois', 'simple-villageois',
      ]),
    ).toThrow();
  });
});
describe('stock pour une saisie manuelle des roles', () => {
  it('propose chaque blason une seule fois au début', () => {
    const ids = stock([]).map((s) => s.id);
    expect(ids).toContain('loup-garou');
    expect(ids).toContain('voyante');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('laisse cinq Loups-Garou et huit Simples Villageois', () => {
    const start = stock([]);
    expect(start.find((s) => s.id === 'loup-garou')!.left).toBe(MAX_LOUP_GAROU);
    expect(start.find((s) => s.id === 'simple-villageois')!.left).toBe(MAX_SIMPLES);
  });

  it('fait disparaître un personnage unique dès que quelqu’un est pris', () => {
    const after = stock(['voyante']);
    expect(after.some((s) => s.id === 'voyante')).toBe(false);
    expect(after.some((s) => s.id === 'sorciere')).toBe(true);
  });

  it('refuse un sixième Loup-Garou', () => {
    const five = stock(['loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou']);
    expect(five.find((s) => s.id === 'loup-garou')).toBeUndefined();
  });

  it('refuse deux Puissantes Mères', () => {
    expect(stock(['puissante-mere-des-loups']).some((s) => s.id === 'puissante-mere-des-loups')).toBe(false);
  });

  it('ne propose jamais plus de blasons que la boite', () => {
    const total = stock([]).reduce((sum, s) => sum + s.left, 0);
    expect(total).toBe(28);
  });
});

describe('une table impossible est refusee avant de lancer la nuit', () => {
  it('dit pourquoi quand aucun Loup-Garou n’a été posé', () => {
    // Six personnages uniques, aucun Loup : la partie ne peut pas démarrer.
    const problem = tableProblem(
      ['comedien', 'singe-savant', 'servante-devouee', 'bouc-emissaire', 'cupidon', 'puissante-mere-des-loups'],
      6,
    );
    expect(problem).toContain('Loup-Garou');
  });

  it('dit quand le matériel ne contient pas assez de Loups', () => {
    const roles: RoleId[] = Array.from({ length: 6 }, () => 'loup-garou' as RoleId);
    expect(tableProblem(roles, 6)).toContain('5 Loups-Garous');
  });

  it('dit quand les Villageois ne sont plus majoritaires', () => {
    // Cinq Loups pour six joueurs : la nuit les emporterait tout.
    const roles: RoleId[] = ['loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'voyante'];
    expect(tableProblem(roles, 6)).toContain('majoritaires');
  });

  it('ne renvoie rien sur une table jouable', () => {
    expect(tableProblem(['loup-garou', 'voyante', 'simple-villageois', 'simple-villageois'], 4)).toBeNull();
  });

  it('attend un Loup-Garou tant qu il reste des places a remplir', () => {
    // On a déjà posé deux personnages pour quatre places : un Loup doit
    // rester possible.
    const problem = tableProblem(['voyante', 'cupidon'], 4);
    expect(problem).toBeNull();
  });
});
