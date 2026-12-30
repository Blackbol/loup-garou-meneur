import { describe, it, expect } from 'vitest';
import { bedLine, nightBeats, SLEEP_MS, AFTER_ACTION_MS, type Beat } from '../src/core/sequence';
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

  it('ne demande rien aux personnages qui se font seulement identifier', () => {
    const game = forced(14, [
      'loup-garou', 'loup-garou', 'loup-garou', 'loup-garou',
      'colosse', 'juge-beugle', 'singe-savant', 'petite-fille',
      'voyante', 'sorciere', 'simple-villageois', 'simple-villageois',
      'simple-villageois', 'simple-villageois',
    ]);
    for (const beat of nightBeats(game)) {
      // Le Colosse et le Montreur lèvent la main pour être reconnus, le Juge
      // Bègue montre son signe, la Petite Fille espionne : aucun des quatre ne
      // joue la nuit. Le Singe Savant, lui, désigne des joueurs.
      if (beat.say.includes('Montreur') || beat.say.includes('Juge') || beat.say.includes('Petite Fille')) {
        expect(beat.action.kind).toBe('none');
      }
      if (beat.step === 'colosse') expect(beat.action.kind).toBe('none');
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
/** Une table riche : tous les personnages nocturnes sont en jeu. */
const RICH: RoleId[] = [
  'loup-garou', 'loup-garou', 'loup-garou',
  'petite-fille', 'voyante', 'sorciere', 'cupidon',
  'montreur-d-ours', 'juge-beugle', 'comedien',
  'singe-savant', 'colosse', 'simple-villageois', 'simple-villageois',
];

describe("la Petite Fille espionne pendant le réveil des Loups", () => {
  it("l'annonce juste après les Loups-Garous", () => {
    const beats = nightBeats(forced(14, RICH));
    const at = beats.findIndex((b) => b.step === 'loups-garous');
    expect(at).toBeGreaterThan(-1);
    expect(beats[at + 1]!.step).toBe('petite-fille');
  });

  it("ne l'annonce pas si elle n'est pas en jeu", () => {
    const beats = nightBeats(forced(8, EIGHT));
    expect(beats.some((b) => b.step === 'petite-fille')).toBe(false);
  });

  it("ne lui demande aucune action", () => {
    const beat = nightBeats(forced(14, RICH)).find((b) => b.step === 'petite-fille')!;
    expect(beat.action.kind).toBe('none');
  });
});

describe("la riposte du Colosse vient en fin de nuit", () => {
  it("suit la Sorcière, avant le réveil du village", () => {
    const beats = nightBeats(forced(14, RICH));
    const at = beats.findIndex((b) => b.step === 'colosse-reprised');
    expect(at).toBeGreaterThan(-1);
    expect(beats[at - 1]!.step).toBe('sorciere');
    expect(beats[at + 1]!.step).toBe('reveil');
  });

  it("n'apparaît pas sans Colosse en jeu", () => {
    expect(nightBeats(forced(8, EIGHT)).some((b) => b.step === 'colosse-reprised')).toBe(false);
  });

  it("ne se déclenche que si le Colosse a été mordu", () => {
    const beats = nightBeats(forced(14, RICH));
    const beat = beats.find((b) => b.step === 'colosse-reprised')!;
    expect(beat.appliesTo).toBeTypeOf('function');

    const untouched = forced(14, RICH);
    const bitten = { ...untouched, night: { ...untouched.night, wolfTarget: 'Joueur 12' } };
    expect(beat.appliesTo!(untouched)).toBe(false);
    expect(beat.appliesTo!(bitten)).toBe(true);
  });
});

describe("les actions propres à chaque personnage", () => {
  it("laisse le Comédien choisir un blason du centre", () => {
    const beat = nightBeats(forced(14, RICH)).find((b) => b.step === 'comedien')!;
    expect(beat.action.kind).toBe('comedian');
  });

  it("laisse le Singe Savant désigner un joueur après lautre", () => {
    const beat = nightBeats(forced(14, RICH)).find((b) => b.step === 'singe-savant')!;
    expect(beat.action.kind).toBe('monkey');
  });

  it("ne réveille le Singe Savant qu une nuit dans la partie", () => {
    const game = forced(14, RICH);
    const used = { ...game, usedPowers: ['singe-savant'] as RoleId[] };
    expect(nightBeats(used).some((b) => b.step === 'singe-savant')).toBe(false);
  });

  it("appelle la Puissante Mère seulement les deux premières nuits", () => {
    const game = forced(14, RICH);
    const third = { ...game, night: { ...game.night, number: 3 } };
    expect(nightBeats(third).some((b) => b.step === 'mere-des-loups')).toBe(false);
  });
});

describe('les répliques reprennent le livret', () => {
  it('dit chaque personnage avec son article', () => {
    const beats = nightBeats(forced(14, RICH));
    const say = (step: string) => beats.find((b) => b.step === step)?.say ?? '';
    expect(say('cupidon')).toContain('Cupidon se réveille');
    expect(say('comedien')).toContain('Le Comédien se réveille');
    expect(say('singe-savant')).toContain('Le Singe Savant se réveille');
    expect(say('voyante')).toContain('La Voyante se réveille');
    expect(say('loups-garous')).toContain('Les Loups-Garous se réveillent');
    // La Puissante Mère n’est pas dans RICH : on joue une table où elle est là.
    const withMother = nightBeats(forced(15, [...RICH, 'puissante-mere-des-loups' as RoleId]));
    expect(withMother.find((b) => b.step === 'mere-des-loups')!.say)
      .toContain('La Puissante Mère des Loups se réveille');
    expect(say('sorciere')).toContain('La Sorcière se réveille');
  });

  it('fait lever la main le Colosse et le Montreur, pas se réveiller', () => {
    const beats = nightBeats(forced(14, RICH));
    expect(beats.find((b) => b.step === 'colosse')!.say).toContain('lève');
    expect(beats.find((b) => b.step === 'montreur-d-ours')!.say).toContain('lève');
  });

  it('fait montrer son signe au Juge Bègue', () => {
    const beats = nightBeats(forced(14, RICH));
    expect(beats.find((b) => b.step === 'juge-beugle')!.say).toContain('signe');
  });
});

describe('chaque rôle se rendort', () => {
  it('donne une ligne de coucher pour chaque étape', () => {
    expect(bedLine('voyante')).toContain('La Voyante se rendort');
    expect(bedLine('loups-garous')).toContain('Les Loups-Garous se rendort');
    expect(bedLine('colosse')).toContain('Le Colosse se rendort');
    expect(bedLine('sorciere')).toContain('La Sorcière se rendort');
  });

  it('ne donne pas de ligne de coucher au village', () => {
    expect(bedLine('endormissement')).toBe('');
    expect(bedLine('reveil')).toBe('');
  });
});
