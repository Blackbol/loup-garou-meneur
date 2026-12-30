import type { Game } from './types';
import { ROLE_BY_ID } from './roles';
import { nightSteps, type NightStep } from './engine';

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
  | { kind: 'witch'; prompt: string };

export interface Beat {
  //** Étape de la séquence officielle, ou les deux bornes de la nuit. */
  step: NightStep | 'endormissement' | 'reveil';
  /** Réplique dite à voix haute et affichée. */
  say: string;
  /** Ce que les joueurs font pendant cette étape. */
  action: BeatAction;
  //** Attente avant de passer à l'étape suivante. */
  waitMs: number;
}

/** Ce que chaque étape officielle demande aux joueurs. */
const ACTION_OF: Record<NightStep, BeatAction> = {
  cupidon: { kind: 'lovers', prompt: 'Cupidon choisit deux amoureux.' },
  colosse: { kind: 'none' },
  'montreur-d-ours': { kind: 'none' },
  'juge-beugle': { kind: 'none' },
  comedien: { kind: 'none' },
  'singe-savant': { kind: 'none' },
  voyante: { kind: 'single', prompt: 'Tapez un joueur pour voir sa carte.', reveal: true },
  'loups-garous': { kind: 'single', prompt: 'Tapez la victime des Loups-Garous.', reveal: false },
  'mere-des-loups': { kind: 'single', prompt: 'Tapez le joueur que la Puissante Mère observe.', reveal: false },
  sorciere: { kind: 'witch', prompt: 'La Sorcière voit la victime et choisit sa potion.' },
};

/** Le blason correspond à chaque étape officielle. */
const ROLE_OF_STEP: Record<NightStep, string> = {
  cupidon: 'cupidon',
  colosse: 'colosse',
  'montreur-d-ours': 'montreur-d-ours',
  'juge-beugle': 'juge-beugle',
  comedien: 'comedien',
  'singe-savant': 'singe-savant',
  voyante: 'voyante',
  'loups-garous': 'loup-garou',
  'mere-des-loups': 'puissante-mere-des-loups',
  sorciere: 'sorciere',
};

function nameOf(step: NightStep): string {
  const role = ROLE_BY_ID[ROLE_OF_STEP[step] as keyof typeof ROLE_BY_ID];
  return role ? role.name : step;
}

/**
 * Construit la nuit : endormissement, puis chaque réveil dans lordre du livret,
 * puis le réveil du village.
 */
export function nightBeats(game: Game): Beat[] {
  const beats: Beat[] = [
    { step: 'endormissement', say: 'Le village s’endort…', action: { kind: 'none' }, waitMs: SLEEP_MS },
  ];

  for (const step of nightSteps(game)) {
    const action = ACTION_OF[step];
    // Le livret parle des « Loups-Garous » au pluriel, pas du blason « Loup-Garou ».
    const say = step === 'loups-garous'
      ? 'Les Loups-Garous se réveillent…'
      : `${nameOf(step)} se réveille…`;
    beats.push({ step, say, action, waitMs: action.kind === 'none' ? SLEEP_MS : AFTER_ACTION_MS });
  }

  beats.push({ step: 'reveil', say: 'Le village s’éveille…', action: { kind: 'none' }, waitMs: SLEEP_MS });
  return beats;
}