import { describe, it, expect } from 'vitest';
import type { RoleId } from '../src/core/types';
import {
  ROLES,
  ROLE_BY_ID,
  LOUP_GAROU_ID,
  PULISSANTE_MERE_ID,
  SIMPLE_VILLAGEOIS_ID,
  campOf,
  nightOrder,
  isWolf,
  hasPower,
  isNocturnalRole,
} from '../src/core/roles';

describe('catalogue de rôles', () => {
  it('couvre les 17 types de personnages de l’édition officielle 25 ans', () => {
    // 2 types côté loups (Loup-Garou, Puissante Mère des Loups)
    // et 15 types côté villageois, dont les 8 Simples Villageois.
    expect(ROLES).toHaveLength(17);
  });

  it('donne à chaque rôle un identifiant unique, un nom et un descriptif', () => {
    const ids = new Set<string>();
    for (const role of ROLES) {
      expect(role.id).toBeTruthy();
      expect(ids.has(role.id)).toBe(false);
      ids.add(role.id);
      expect(role.name.length).toBeGreaterThan(1);
      expect(role.blurb.length).toBeGreaterThan(20);
      expect(ROLE_BY_ID[role.id]).toBe(role);
    }
  });

  it('place les Loups-Garous et la Puissante Mère des Loups dans le camp des loups', () => {
    expect(campOf(LOUP_GAROU_ID)).toBe('loups');
    expect(campOf(PULISSANTE_MERE_ID)).toBe('loups');
    expect(isWolf(LOUP_GAROU_ID)).toBe(true);
    expect(isWolf(PULISSANTE_MERE_ID)).toBe(true);
    expect(isWolf(SIMPLE_VILLAGEOIS_ID)).toBe(false);
  });

  it('place les 15 autres personnages dans le camp des villageois', () => {
    const villageois = ROLES.filter((r) => campOf(r.id) === 'villageois');
    expect(villageois).toHaveLength(15);
    for (const role of villageois) {
      expect(isWolf(role.id)).toBe(false);
    }
  });

  it('marque les rôles sans pouvoir', () => {
    expect(hasPower(SIMPLE_VILLAGEOIS_ID)).toBe(false);
    expect(hasPower(LOUP_GAROU_ID)).toBe(false);
    expect(hasPower('voyante')).toBe(true);
    expect(hasPower('petite-fille')).toBe(true);
    expect(hasPower('simple-villageois')).toBe(false);
  });

  it('signale les rôles dotés d’un pouvoir nocturne', () => {
    expect(isNocturnalRole('voyante')).toBe(true);
    expect(isNocturnalRole('sorciere')).toBe(true);
    expect(isNocturnalRole('petite-fille')).toBe(true);
    expect(isNocturnalRole('chasseur')).toBe(false);
    expect(isNocturnalRole('bouc-emissaire')).toBe(false);
    expect(isNocturnalRole('servante-devouee')).toBe(false);
  });
});

describe('ordre d’appel nocturne officiel', () => {
  it('suit la séquence du livret : Comédien, Singe Savant, Voyante, Loups, Puissante Mère, Sorcière', () => {
    const order: RoleId[] = ['comedien', 'singe-savant', 'voyante', 'loup-garou', 'puissante-mere-des-loups', 'sorciere'];
    const numbers = order.map((id) => nightOrder(id));
    for (let i = 1; i < numbers.length; i++) {
      expect(numbers[i]!).toBeGreaterThan(numbers[i - 1]!);
    }
  });

  it('ne donne aucun ordre nocturne aux rôles qui ne se réveillent pas', () => {
    expect(nightOrder('chasseur')).toBeNull();
    expect(nightOrder('bouc-emissaire')).toBeNull();
    expect(nightOrder('servante-devouee')).toBeNull();
    expect(nightOrder('marionnettiste')).toBeNull();
    expect(nightOrder('idiot-du-village')).toBeNull();
    expect(nightOrder('simple-villageois')).toBeNull();
  });

  it('donne un ordre aux rôles qui se réveillent la nuit', () => {
    const ids: RoleId[] = ['comedien', 'singe-savant', 'voyante', 'loup-garou', 'puissante-mere-des-loups', 'sorciere', 'petite-fille'];
    for (const id of ids) {
      expect(nightOrder(id)).not.toBeNull();
    }
  });
});