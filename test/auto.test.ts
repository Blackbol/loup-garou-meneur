import { describe, it, expect } from 'vitest';
import { autoNight } from '../src/core/auto';
import { createGame, nightSteps } from '../src/core/engine';
import { isWolf } from '../src/core/roles';
import type { Game, RoleId } from '../src/core/types';

/**
 * Le « compteur » fait tourner la nuit tout seul : personne ne touche le
 * téléphone pendant la séquence nocturne. Les décisions que prenait le meneur
 * sont prises par le compteur, avec un tirage seedé et donc reproductible.
 */
function forced(n: number, roles: RoleId[]): Game {
  const names = Array.from({ length: n }, (_, i) => `Joueur ${i + 1}`);
  return createGame(names, 7, roles);
}

describe('nuit autonome', () => {
  it('mene une nuit de bout en bout sans intervention humaine', () => {
    const game = forced(8, [
      'loup-garou', 'loup-garou', 'loup-garou', 'voyante',
      'sorciere', 'simple-villageois', 'simple-villageois', 'simple-villageois',
    ]);
    const result = autoNight(game, 42);

    expect(result.game.phase).toBe('jour');
    expect(result.game.nightDone).toBe(true);
    expect(result.spoken.length).toBeGreaterThan(0);
  });

  it('ne désigne jamais une victime du camp des loups', () => {
    for (let seed = 0; seed < 200; seed++) {
      const game = forced(10, [
        'loup-garou', 'loup-garou', 'loup-garou', 'voyante',
        'simple-villageois', 'simple-villageois', 'simple-villageois',
        'simple-villageois', 'simple-villageois', 'simple-villageois',
      ]);
      const result = autoNight(game, seed);
      for (const v of result.game.day.nightVictims) {
        const p = result.game.players.find((x) => x.name === v);
        expect(p).toBeDefined();
        expect(isWolf(p!.role)).toBe(false);
      }
    }
  });

  it('est reproductible à graine égale', () => {
    const game = forced(12, [
      'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'voyante', 'sorciere',
      'colosse', 'simple-villageois', 'simple-villageois', 'simple-villageois',
      'simple-villageois', 'simple-villageois',
    ]);
    const a = autoNight(game, 1234);
    const b = autoNight(game, 1234);
    expect(a.game.day.nightVictims).toEqual(b.game.day.nightVictims);
    expect(a.spoken).toEqual(b.spoken);
  });

  it('ne tue aucun loup par la morsure des loups', () => {
    for (let seed = 0; seed < 100; seed++) {
      const game = forced(9, [
        'loup-garou', 'loup-garou', 'loup-garou', 'sorciere', 'voyante',
        'simple-villageois', 'simple-villageois', 'simple-villageois', 'simple-villageois',
      ]);
      const result = autoNight(game, seed);
      const killed = result.game.players.filter((p) => !p.alive).map((p) => p.name);
      const wolves = result.game.players.filter((p) => isWolf(p.role)).map((p) => p.name);
      expect(killed.filter((k) => wolves.includes(k))).toHaveLength(0);
    }
  });

  it('annonce chaque étape de la séquence officielle sans trou dans le récit', () => {
    const game = forced(14, [
      'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou', 'voyante', 'sorciere',
      'petite-fille', 'simple-villageois', 'simple-villageois', 'simple-villageois',
      'simple-villageois', 'simple-villageois', 'simple-villageois', 'simple-villageois',
    ]);
    const result = autoNight(game, 99);
    expect(result.spoken.length).toBeGreaterThan(0);
    expect(result.spoken.join(' ')).not.toContain('undefined');
    expect(result.steps).toEqual(nightSteps(game));
  });

  it('tient sur une partie déjà réduite au minimum', () => {
    const game = forced(4, ['loup-garou', 'loup-garou', 'simple-villageois', 'simple-villageois']);
    const result = autoNight(game, 3);
    expect(result.game.phase).toBe('jour');
  });
});