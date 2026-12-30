import type { Game, RoleId } from './types';
import { nightSteps, activeRole, type NightStep } from './engine';

/**
 * La séquence que le compteur déroule, une étape après l'autre.
 *
 * Le compteur est maître du jeu : il annonce chaque réveil dans l'ordre du
 * livret, montre aux joueurs vivant sur le téléphone ce qu'ils doivent voir,
 * attends le délai voulu, puis enchainne sur l'étape suivante. Les joueurs ne
 * font que deux choses pendant la nuit : taper sur une carte, et voter le jour.
 */

//** Délai après une simple annonce, sans action attendue. */
export const SLEEP_MS = 3000;
//** Délai après une action jouée par les joueurs. */
export const AFTER_ACTION_MS = 5000;

export type BeatAction =
  //** Rien à faire : le compteur annonce et enchaîne. */
  | { kind: 'none' }
  /** Un seul joueur a taper. `reveal` dit si la carte trouvée est montrée. */
  | { kind: 'single'; prompt: string; reveal: boolean }
  //** Cupidon associe deux joueurs. */
  | { kind: 'lovers'; prompt: string }
  //** La Sorcière voit la victime et choisit sa potion. */
  | { kind: 'witch'; prompt: string }
  /** Le Comédien incarne un blason posé au centre de la table. */
  | { kind: 'comedian'; prompt: string }
  /** Le Singe Savant désigne un joueur, puis un autre, jusqu'à s'arrêter. */
  | { kind: 'monkey'; prompt: string };

export interface Beat {
  //** Étape de la séquence officielle, ou les deux bornes de la nuit. */
  step: NightStep | 'endormissement' | 'reveil';
  /** Réplique dite à voix haute et affichée. */
  say: string;
  /** Ce que les joueurs font pendant cette étape. */
  action: BeatAction;
  //** Attente avant de passer à l'étape suivante. */
  waitMs: number;
  /**
   * Certaines étapes ne se déclenchent que sous une condition tranchée pendant
   * la nuit, comme la riposte du Colosse s'il a été mordu. L'interface saute
   * une étape dont ce test échoue.
   */
  appliesTo?: (game: Game) => boolean;
}

/** Ce que chaque étape officielle demande aux joueurs. */
const ACTION_OF: Record<NightStep, BeatAction> = {
  cupidon: { kind: 'lovers', prompt: 'Cupidon choisit deux amoureux.' },
  colosse: { kind: 'none' },
  'montreur-d-ours': { kind: 'none' },
  'juge-beugle': { kind: 'none' },
  comedien: { kind: 'comedian', prompt: 'Le Comédien incarne un blason posé au centre.' },
  'singe-savant': { kind: 'monkey', prompt: 'Tapez un joueur. Si ce n’est pas un Loup, vous pouvez continuer.' },
  voyante: { kind: 'single', prompt: 'Tapez un joueur pour voir sa carte.', reveal: true },
  'loups-garous': { kind: 'single', prompt: 'Tapez la victime des Loups-Garous.', reveal: false },
  'mere-des-loups': { kind: 'single', prompt: 'Tapez le joueur que la Puissante Mère observe.', reveal: false },
  sorciere: { kind: 'witch', prompt: 'La Sorcière voit la victime et choisit sa potion.' },
  'petite-fille': { kind: 'none' },
  'colosse-reprised': { kind: 'single', prompt: 'Le Colosse pointe le Loup-Garou qu’il veut éliminer.', reveal: false },
};

/**
 * La réplique dite à voix haute, reprise du livret. Les articles et les verbes
 * changent selon le personnage : on le « réveille », on lui « fait lever la
 * main », on lui « fait montrer son signe ».
 */
const SAY_OF: Record<NightStep, string> = {
  cupidon: 'Cupidon se réveille…',
  colosse: 'Le Colosse lève la main pour être reconnu…',
  'montreur-d-ours': 'Le Montreur d’Ours lève la main pour être reconnu…',
  'juge-beugle': 'Le Juge Bègue montre son signe…',
  comedien: 'Le Comédien se réveille…',
  'singe-savant': 'Le Singe Savant se réveille…',
  voyante: 'La Voyante se réveille…',
  'loups-garous': 'Les Loups-Garous se réveillent…',
  'mere-des-loups': 'La Puissante Mère des Loups se réveille…',
  sorciere: 'La Sorcière se réveille…',
  'petite-fille': 'La Petite Fille entrouvre les yeux et espionne les Loups-Garous.',
  'colosse-reprised': 'Le Colosse a été attaqué. Sa riposte est fatale : il pointe un Loup-Garou.',
};

/**
 * La ligne dite quand le personnage se rendort. Chaque rôle couché avant que
 * le suivant ne se réveille, comme le veut le livret. Le village, lui, ne se
 * rend pas : il n'a jamais été réveillée.
 */
const BED_OF: Record<Beat['step'], string> = {
  endormissement: '',
  cupidon: 'Cupidon se rendort.',
  colosse: 'Le Colosse se rendort.',
  'montreur-d-ours': 'Le Montreur d’Ours se rendort.',
  'juge-beugle': 'Le Juge Bègue se rendort.',
  comedien: 'Le Comédien se rendort.',
  'singe-savant': 'Le Singe Savant se rendort.',
  voyante: 'La Voyante se rendort.',
  'loups-garous': 'Les Loups-Garous se rendort.',
  'mere-des-loups': 'La Puissante Mère des Loups se rendort.',
  sorciere: 'La Sorcière se rendort.',
  'petite-fille': 'La Petite Fille se rendort.',
  'colosse-reprised': 'Le Colosse se rendort.',
  reveil: '',
};

/** La réplique de coucher d'une étape, vide si le village ne se rend pas. */
export function bedLine(step: Beat['step']): string {
  return BED_OF[step];
}

/**
 * Construit la nuit : endormissement, puis chaque réveil dans l’ordre du livret,
 * puis le réveil du village.
 */
export function nightBeats(game: Game): Beat[] {
  const beats: Beat[] = [
    { step: 'endormissement', say: 'Le village s’endort…', action: { kind: 'none' }, waitMs: SLEEP_MS },
  ];

  for (const step of nightSteps(game)) {
    const action = ACTION_OF[step];
    beats.push({ step, say: SAY_OF[step], action, waitMs: action.kind === 'none' ? SLEEP_MS : AFTER_ACTION_MS });

    // Note du livret, sous l'étape 4 : la Petite Fille espionne ce réveil-là.
    if (step === 'loups-garous' && inPlay(game, 'petite-fille')) {
      beats.push({
        step: 'petite-fille',
        say: SAY_OF['petite-fille'],
        action: { kind: 'none' },
        waitMs: SLEEP_MS,
      });
    }
  }

  // Fin de nuit : le Colosse riposte s'il a été mordu par les Loups-Garous.
  if (inPlay(game, 'colosse')) {
    beats.push({
      step: 'colosse-reprised',
      say: SAY_OF['colosse-reprised'],
      action: ACTION_OF['colosse-reprised'],
      waitMs: AFTER_ACTION_MS,
      appliesTo: (g) => g.night.wolfTarget === colosseName(g),
    });
  }

  beats.push({ step: 'reveil', say: 'Le village s’éveille…', action: { kind: 'none' }, waitMs: SLEEP_MS });
  return beats;
}

/** Le personnage est-il en jeu, pouvoir actif compris ? */
function inPlay(game: Game, role: RoleId): boolean {
  return game.players.some((p) => p.alive && activeRole(p) === role);
}

/** Le nom du Colosse, ou une chaîne vide s'il n'est pas en jeu. */
function colosseName(game: Game): string {
  const colosse = game.players.find((p) => p.alive && activeRole(p) === 'colosse');
  return colosse ? colosse.name : '';
}