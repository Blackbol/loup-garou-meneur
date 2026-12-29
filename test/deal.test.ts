import { describe, it, expect } from 'vitest';
import type { RoleId } from '../src/core/types';
import { dealRoles, countWolves, countWolfCamp, MIN_PLAYERS, MAX_PLAYERS } from '../src/core/deal';

const UNIQUE = new Set<RoleId>([
  'petite-fille', 'voyante', 'sorciere', 'cupidon', 'chasseur', 'montreur-d-ours',
  'idiot-du-village', 'juge-beugle', 'comedien', 'servante-devouee', 'bouc-emissaire',
  'marionnettiste', 'singe-savant', 'colosse',
]);

describe('bornes du jeu', () => {
  it('accepte entre 8 et 18 joueurs hors meneur', () => {
    expect(MIN_PLAYERS).toBe(8);
    expect(MAX_PLAYERS).toBe(18);
  });

  it('refuse un nombre de joueurs hors bornes', () => {
    expect(() => dealRoles(7, 1)).toThrow();
    expect(() => dealRoles(19, 1)).toThrow();
  });
});

describe('répartition des rôles', () => {
  it('donne exactement un rôle par joueur', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, 1);
      expect(roles).toHaveLength(n);
    }
  });

  it('distribue toujours au moins un Loup-Garou et la Puissante Mère des Loups', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, 1);
      expect(roles.filter((r) => r === 'loup-garou').length).toBeGreaterThanOrEqual(1);
      expect(roles.filter((r) => r === 'puissante-mere-des-loups')).toHaveLength(1);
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

  it('remplit toujours la table jusquau nombre de joueurs', () => {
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