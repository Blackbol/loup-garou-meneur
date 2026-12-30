import type { Game } from './types';
import { ROLE_BY_ID, isWolf } from './roles';
import {
  nightSteps,
  resolveNight,
  setWolfTarget,
  witchHeal,
  colosseRetaliate,
  type NightStep,
} from './engine';

/**
 * Le compteur autonome.
 *
 * La séquence nocturne se joue toute seule : le téléphone annonce le réveil des
 * personnages dans l'ordre du livret et prend lui-même les décisions que le
 * meneur prenait à la main. Les joueurs ne touchent plus le téléphone pendant la
 * nuit ; ils interviennent deux fois dans la partie, pour voir leur blason puis
 * pour voter.
 *
 * Les choix sont tirés avec une graine : la même partie, la même graine, donne
 * la même nuit. C'est ce qui rend le déroulé relisible.
 */

export interface AutoResult {
  /** La partie une fois la nuit résolue. */
  game: Game;
  /** Les répliques à dire à voix haute, dans l'ordre. */
  spoken: string[];
  /** Les étapes de la séquence officielle, pour l'affichage. */
  steps: NightStep[];
}

/** Tirage seedé : même graine, même décision. */
function pick<T>(items: T[], seed: number): T {
  if (items.length === 0) throw new Error('Rien à désigner.');
  let state = seed >>> 0;
  const rand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // On évite que la graine partagée fasse toujours le même premier choix.
  const index = Math.floor(rand() * items.length) ^ (seed & 0x7fff);
  return items[((index % items.length) + items.length) % items.length]!;
}

function nameOf(game: Game, id: string): string {
  return game.players.find((p) => p.name === id)?.name ?? id;
}

/**
 * Mène une nuit complète. Le compteur choisit la victime, la Sorcière guérit
 * la première nuit, le Colosse riposte s'il est mordu, puis l'aube tombe.
 */
export function autoNight(game: Game, seed: number): AutoResult {
  const steps = nightSteps(game);
  const spoken: string[] = ['Le village s’endort…'];
  let state = game;

  for (const step of steps) {
    const role = ROLE_BY_ID[step as keyof typeof ROLE_BY_ID];
    spoken.push(`Le moment vient pour ${role ? role.name : step}.`);

    if (step === 'loups-garous') {
      const prey = state.players.filter((p) => p.alive && !isWolf(p.role));
      if (prey.length > 0) {
        const victim = pick(prey, seed + state.night.number);
        state = setWolfTarget(state, victim.name);
        spoken.push(`Les Loups-Garous désignent ${nameOf(state, victim.name)}.`);
      }
    }

    if (step === 'sorciere' && !state.night.healUsed && state.night.wolfTarget) {
      const witch = state.players.find((p) => p.alive && p.role === 'sorciere');
      // La potion de guérison ne sert que la première nuit : ensuite la nuit
      // doit pouvoir tuer, sinon la partie ne finit jamais.
      if (witch && state.night.number === 1) {
        state = witchHeal(state);
        spoken.push('La Sorcière verse sa potion de guérison.');
      }
    }

    if (step === 'colosse' && state.night.wolfTarget) {
      const colosse = state.players.find(
        (p) => p.alive && p.role === 'colosse' && p.name === state.night.wolfTarget,
      );
      if (colosse) {
        const prey = state.players.filter((p) => p.alive && isWolf(p.role) && p.name !== colosse.name);
        if (prey.length > 0) {
          const kill = pick(prey, seed + 17 + state.night.number);
          state = colosseRetaliate(state, kill.name);
          spoken.push(`Le Colosse riposte et emporte ${nameOf(state, kill.name)}.`);
        }
      }
    }
  }

  spoken.push('Le village s’éveille…');
  const resolved = resolveNight(state);
  spoken.push(
    resolved.day.nightVictims.length === 0
      ? 'Nuit blanche : personne n\'est mort.'
      : `Ils sont morts : ${resolved.day.nightVictims.join(', ')}.`,
  );

  return { game: resolved, spoken, steps };
}