import { describe, it, expect } from 'vitest';
import type { RoleId } from '../src/core/types';
import { dealRoles, countWolves, MIN_PLAYERS, MAX_PLAYERS } from '../src/core/deal';

describe('bornes du jeu', () => {
  it('accepte entre 5 et 18 joueurs hors meneur', () => {
    expect(MIN_PLAYERS).toBe(5);
    expect(MAX_PLAYERS).toBe(18);
  });

  it('refuse un nombre de joueurs hors bornes', () => {
    expect(() => dealRoles(4)).toThrow();
    expect(() => dealRoles(19)).toThrow();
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

  it('laisse les Villageois au moins deux fois plus nombreux que les Loups', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, 1);
      const wolves = countWolves(roles);
      expect(roles.length - wolves).toBeGreaterThanOrEqual(wolves * 2);
    }
  });

  it('distribue chaque personnage unique au plus une fois', () => {
    const unique: RoleId[] = [
      'petite-fille', 'voyante', 'sorciere', 'cupidon', 'chasseur',
      'montreur-d-ours', 'idiot-du-village', 'juge-beugle', 'comedien',
      'servante-devouee', 'bouc-emissaire', 'marionnettiste', 'singe-savant', 'colosse',
    ];
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const roles = dealRoles(n, 1);
      for (const id of unique) {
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
    // Livret, scénario 1 : 12 joueurs = 4 loups, 1 Puissante Mère, 3 villageois à pouvoir, 4 simples.
    const roles = dealRoles(12, 7);
    expect(countWolves(roles)).toBe(4);
    expect(roles.filter((r) => r === 'puissante-mere-des-loups')).toHaveLength(1);
    expect(roles.filter((r) => r === 'simple-villageois')).toHaveLength(4);
  });

  it('accepte une répartition imposée par le meneur', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'puissante-mere-des-loups', 'voyante', 'sorciere', 'simple-villageois',
    ];
    expect(dealRoles(6, 1, forced)).toEqual(forced);
  });

  it('refuse une répartition imposée incomplète ou incohérente', () => {
    expect(() => dealRoles(6, 1, ['voyante'])).toThrow();
    expect(() => dealRoles(6, 1, ['loup-garou', 'simple-villageois'])).toThrow();
    expect(() =>
      dealRoles(6, 1, ['loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'simple-villageois']),
    ).toThrow();
  });
});