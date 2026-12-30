import { describe, it, expect } from 'vitest';
import { nightBeats, SLEEP_MS, AFTER_ACTION_MS, type Beat } from '../src/core/sequence';
import { createGame } from '../src/core/engine';
import type { Game, RoleId } from '../src/core/types';

function forced(n: number, roles: RoleId[]): Game {
  const names = Array.from({ length: n }, (_, i) => `Joueur ${i + 1}`);
  return createGame(names, 7, roles);
}

const EIGHT: RoleId[] = [
  'loup-garou', 'loup-garou', 'loup-garou', 'voyante', 'sorciere',
  'simple-villageois', 'simple-villageois', 'simple-villageois',
];

describe('séquence de la nuit', () => {
  it("ouvre sur le village qui s'endort, puis ferme sur le réveil", () => {
    const beats = nightBeats(forced(8, EIGHT));
    expect(beats[0]!.say).toContain('endort');
    expect(beats[beats.length - 1]!.say).toContain('veille');
  });

  it("appelle chaque personnage dans l'ordre du livret", () => {
    const game = forced(14, [
      'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou',
      'voyante', 'sorciere', 'petite-fille', 'cupidon', 'colosse',
      'montreur-d-ours', 'juge-beugle', 'comedien', 'singe-savant',
      'simple-villageois',
    ]);
    const said = nightBeats(game)
      .map((b) => b.say)
      .join(' | ');

    const order = ['Cupidon', 'Colosse', 'Montreur', 'Juge', 'Comédien', 'Singe', 'Voyante', 'Loups'];
    let cursor = 0;
    for (const name of order) {
      const at = said.indexOf(name);
      expect(at, `ordre: ${name}`).toBeGreaterThan(-1);
      expect(at).toBeGreaterThanOrEqual(cursor);
      cursor = at;
    }
  });

  it('ne laisse aucun trou dans les répliques', () => {
    for (const beat of nightBeats(forced(12, EIGHT.concat(['petite-fille', 'chasseur', 'idiot-du-village', 'bouc-emissaire'])))) {
      expect(beat.say).not.toContain('undefined');
      expect(beat.say.length).toBeGreaterThan(0);
    }
  });
});

describe('action demandée a chaque étape', () => {
  it('laisse le village dormir sans aucune action', () => {
    const first = nightBeats(forced(8, EIGHT))[0]!;
    expect(first.action.kind).toBe('none');
    expect(first.waitMs).toBe(SLEEP_MS);
  });

  it('fait taper un joueur par la Voyante, et montre la carte trouvée', () => {
    const beat = nightBeats(forced(8, EIGHT)).find((b) => b.say.includes('Voyante'))!;
    expect(beat.action.kind).toBe('single');
    expect((beat.action as { reveal: boolean }).reveal).toBe(true);
    expect(beat.waitMs).toBe(AFTER_ACTION_MS);
  });

  it('fait désigner la victime par les Loups-Garous', () => {
    const beat = nightBeats(forced(8, EIGHT)).find((b) => b.say.includes('Loups'))!;
    expect(beat.action.kind).toBe('single');
    expect((beat.action as { reveal: boolean }).reveal).toBe(false);
  });

  it('donne à la Sorcière le choix de la potion', () => {
    const beat = nightBeats(forced(8, EIGHT)).find((b) => b.say.includes('Sorcière'))!;
    expect(beat.action.kind).toBe('witch');
  });

  it('ne demande rien aux personnages sans choix', () => {
    const game = forced(14, [
      'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou',
      'colosse', 'juge-beugle', 'singe-savant', 'petite-fille',
      'voyante', 'sorciere', 'simple-villageois', 'simple-villageois',
      'simple-villageois', 'simple-villageois',
    ]);
    for (const beat of nightBeats(game)) {
      if (beat.say.includes('Colosse') || beat.say.includes('Juge') || beat.say.includes('Singe') || beat.say.includes('Petite Fille')) {
        expect(beat.action.kind).toBe('none');
      }
    }
  });

  it('fait choisir deux amoureux à Cupidon', () => {
    const game = forced(14, [
      'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou',
      'cupidon', 'voyante', 'sorciere', 'simple-villageois',
      'simple-villageois', 'simple-villageois', 'simple-villageois',
      'simple-villageois', 'simple-villageois', 'simple-villageois',
    ]);
    const beat = nightBeats(game).find((b) => b.say.includes('Cupidon'))!;
    expect(beat.action.kind).toBe('lovers');
  });
});

describe('délais', () => {
  it('attend trois secondes après une simple annonce', () => {
    const beat: Beat = nightBeats(forced(8, EIGHT))[0]!;
    expect(beat.waitMs).toBe(3000);
  });

  it('attend cinq secondes après une action jouée', () => {
    for (const beat of nightBeats(forced(8, EIGHT))) {
      if (beat.action.kind !== 'none') expect(beat.waitMs).toBe(5000);
    }
  });
});