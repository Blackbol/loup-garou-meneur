import { describe, it, expect } from 'vitest';
import type { Game, RoleId } from '../src/core/types';
import { createGame, resolveNight, setWolfTarget } from '../src/core/engine';
import {
  nightAnnouncements,
  dayAnnouncements,
  victoryAnnouncement,
  voteAnnouncement,
  VOTE_SIGNAL,
} from '../src/core/narration';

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

  it('dit le matin, puis annonce la concertation et le vote', () => {
    const game = resolveNight(setWolfTarget(g(), 'E'));
    const text = dayAnnouncements(game).join(' ');
    // Le meneur doit pouvoir dire la matinée sans la relire : le réveil, le
    // bilan de la nuit, puis ce qui attend le village. La réplique ne répète
    // pas la consigne du vote, qui se lit à l'écran.
    expect(text).toMatch(/le village se réveille/i);
    expect(text).toMatch(/Le conseil du village commence/i);
    expect(text).toMatch(/se concerte et vote pour éliminer une personne/i);
    expect(text).not.toMatch(/pointe le doigt/i);
    // Un garde-fou : deux victimes de plus ne doivent pas rendre le matin
    // ingérable d'un seul souffle.
    expect(text.length).toBeLessThan(420);
  });


  it('dit qui révèle son blason, sans le nommer aux loups', () => {
    const game = resolveNight(setWolfTarget(g(), 'E'));
    expect(dayAnnouncements(game).join(' ')).toMatch(/Chaque joueur mort révèle son blason/);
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
describe('la fin du vote', () => {
  const VOTED: RoleId[] = [
    'loup-garou', 'loup-garou', 'loup-garou',
    'voyante', 'sorciere', 'chasseur', 'simple-villageois', 'simple-villageois',
  ];

  function withDay(day: Partial<Game['day']>): Game {
    const base = createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, VOTED);
    return { ...base, day: { ...base.day, ...day } };
  }

  it('dit qui le village a éliminé, et ce qu’il ne peut plus faire', () => {
    const text = voteAnnouncement(withDay({ votedOut: 'E' })).join(' ');
    expect(text).toMatch(/E est éliminé par le village/);
    expect(text).toMatch(/révèle son blason/);
    expect(text).toMatch(/ne peut plus communiquer/);
  });

  it('dit le partage et le deuxième vote, sans débat', () => {
    const text = voteAnnouncement(withDay({ tie: true, exAequo: ['E', 'F'] })).join(' ');
    expect(text).toMatch(/s'est partagé entre E et F/);
    expect(text).toMatch(/Un deuxième vote a lieu, sans débat/);
  });

  it('dit qu’aucun joueur n’est éliminé après un second partage', () => {
    const text = voteAnnouncement(withDay({ votedOut: null, tie: false })).join(' ');
    expect(text).toMatch(/aucun des joueurs n.{1,2}est éliminé/);
  });

  it('nomme le Bouc Émissaire quand le village était partagé', () => {
    const goat: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'bouc-emissaire', 'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const game = createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, goat);
    const text = voteAnnouncement({ ...game, day: { ...game.day, votedOut: 'D' } }).join(' ');
    expect(text).toMatch(/D était le Bouc Émissaire/);
    expect(text).toMatch(/se sacrifie/);
  });

  it('ouvre le vote par le signal du livret', () => {
    expect(VOTE_SIGNAL).toMatch(/pointe le doigt vers le joueur qu'il souhaite éliminer/);
  });
});
