import { describe, it, expect } from 'vitest';
import type { Game, RoleId } from '../src/core/types';
import { createGame, resolveNight, setWolfTarget } from '../src/core/engine';
import { nightAnnouncements, dayAnnouncements, victoryAnnouncement } from '../src/core/narration';

const FORCED: RoleId[] = [
  'loup-garou', 'loup-garou', 'loup-garou',
  'cupidon', 'colosse', 'montreur-d-ours', 'juge-beugle', 'voyante',
];

function g(): Game {
  return createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, FORCED);
}

function names(game: Game): string[] {
  return game.players.map((p) => p.name);
}

describe('annonces de la nuit', () => {
  it('ouvre la nuit par le sommeil du village', () => {
    const text = nightAnnouncements(g()).join(' ');
    expect(text).toMatch(/le village s'endort/i);
  });

  it('annonce Cupidon en première nuit', () => {
    const text = nightAnnouncements(g()).join(' ');
    expect(text).toMatch(/Cupidon se réveille/i);
    expect(text).toMatch(/deux amoureux/i);
  });

  it('annonce les Loups-Garous avec leur désignation de victime', () => {
    const text = nightAnnouncements(g()).join(' ');
    expect(text).toMatch(/Les Loups-Garous se réveillent/i);
  });

  it('ne mentionne pas Cupidon après la première nuit', () => {
    const game = g();
    const nuit2 = { ...game, night: { ...game.night, number: 2 } };
    const text = nightAnnouncements(nuit2).join(' ');
    expect(text).not.toMatch(/Cupidon/i);
  });

  it('ne cite aucun nom de joueur dans les annonces collectives', () => {
    const game = setWolfTarget(g(), 'E');
    for (const line of nightAnnouncements(game)) {
      expect(line).not.toMatch(/\bE\b/);
    }
    expect(names(game)).toContain('E');
  });

  it('annonce la Sorcière seulement si elle est en jeu', () => {
    const without: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'cupidon', 'colosse', 'montreur-d-ours', 'juge-beugle', 'simple-villageois',
    ];
    const game = createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, without);
    expect(nightAnnouncements(game).join(' ')).not.toMatch(/Sorcière/i);
  });

  it('ferme la nuit par le réveil du village', () => {
    const text = nightAnnouncements(g()).join(' ');
    expect(text).toMatch(/se rendort|s'endort/i);
  });
});

describe('annonces du jour', () => {
  it('annonce le matin et les victimes', () => {
    const game = resolveNight(setWolfTarget(g(), 'E'));
    const text = dayAnnouncements(game).join(' ');
    expect(text).toMatch(/le village se réveille/i);
    expect(text).toMatch(/E/);
  });

  it('ouvre le conseil du village', () => {
    const text = dayAnnouncements(g()).join(' ');
    expect(text).toMatch(/conseil du village/i);
  });

  it('signale le grognement de l’ours', () => {
    const game = { ...g(), day: { ...g().day, bearGrowled: true } };
    expect(dayAnnouncements(game).join(' ')).toMatch(/ours/i);
  });

  it('annonce le vote du village', () => {
    const text = dayAnnouncements(g()).join(' ');
    expect(text).toMatch(/vote/i);
  });
});

describe('annonce de victoire', () => {
  it('proclame la victoire du village', () => {
    const text = victoryAnnouncement('villageois').join(' ');
    expect(text).toMatch(/villageois/i);
  });

  it('proclame la victoire des loups', () => {
    const text = victoryAnnouncement('loups').join(' ');
    expect(text).toMatch(/loups/i);
  });

  it('proclame la victoire des amoureux', () => {
    const text = victoryAnnouncement('amour').join(' ');
    expect(text).toMatch(/amoureux/i);
  });
});