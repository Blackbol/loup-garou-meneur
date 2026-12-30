import type { Game, RoleId } from '../core/types';
import { ROLE_BY_ID } from '../core/roles';
import { MIN_PLAYERS, MAX_PLAYERS, stock } from '../core/deal';
import {
  createGame,
  resolveNight,
  resolveVote,
  startNextNight,
  setWolfTarget,
  witchHeal,
  witchPoison,
  motherTarget,
  checkVictory,
} from '../core/engine';
import { nightBeats, SLEEP_MS, AFTER_ACTION_MS, type Beat } from '../core/sequence';
import { dayAnnouncements, victoryAnnouncement } from '../core/narration';
import { createSpeech, speakLines, type Speech } from '../speech';
import { saveGame, loadGame, clearGame } from '../storage';

/**
 * Le compteur est maître du jeu. Il déroule les étapes une a une, attend le
 * délai voulu, puis enchainne. Les joueurs ne font que deux choses : rentrer
 * leur rôle à la main au debut, puis taper sur une carte pendant la nuit et
 * voter le jour.
 */

type Screen = 'accueil' | 'noms' | 'role' | 'nuit' | 'jour' | 'fin';
type BeatPhase = 'annonce' | 'action' | 'attente';

interface Confirm {
  text: string;
  yes: () => void;
}

interface State {
  screen: Screen;
  game: Game | null;
  names: string[];
  playerCount: string;
  /** Rôles déjà rentrés à la main, dans lordre des joueurs. */
  claimed: RoleId[];
  roleIndex: number;
  beatIndex: number;
  beatPhase: BeatPhase;
  /** Le sélecteur de blason est déplié pour le joueur courant. */
  roleOpen: boolean;
  /** Joueur tapé pendant l'étape courante. */
  picked: string | null;
  lovers: string[];
  vote: Record<string, string>;
  message: string;
  confirm: Confirm | null;
  timer: ReturnType<typeof setTimeout> | null;
}

const state: State = {
  screen: 'accueil',
  game: null,
  names: [],
  playerCount: '9',
  claimed: [],
  roleIndex: 0,
  beatIndex: 0,
  beatPhase: 'annonce',
  roleOpen: false,
  picked: null,
  lovers: [],
  vote: {},
  message: '',
  confirm: null,
  timer: null,
};

/**
 * Lecture stricte du nombre de joueurs : pas d'exposant, pas de virgule, pas de
 * décimal. Une valeur illisible renvoie null plutot qu'un NaN silencieux.
 */
export function parsePlayerCount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS) return null;
  return n;
}

const speech: Speech = createSpeech();
const root = document.querySelector<HTMLDivElement>('#app')!;

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, onClick: () => void, variant = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = `btn ${variant}`.trim();
  b.textContent = label;
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function announce(lines: string[]) {
  state.message = lines.join(' ');
  speakLines(speech, lines);
}

function persist() {
  if (state.game) saveGame(state.game);
}

function header(title: string, subtitle = ''): HTMLElement {
  const h = el('header', 'hdr');
  h.append(el('p', 'title', title));
  if (subtitle) h.append(el('p', 'subtitle', subtitle));
  return h;
}

/** Fenêtre de confirmation : aucune action ne part sans un oui explicite. */
function ask(text: string, yes: () => void) {
  state.confirm = { text, yes };
  render();
}

function closeConfirm() {
  state.confirm = null;
  render();
}

function confirmDialog(): HTMLElement {
  const c = state.confirm!;
  const veil = el('div', 'veil');
  const box = el('div', 'modal');
  box.append(el('p', 'modal-text', c.text));
  const acts = el('div', 'actions');
  acts.append(
    button('Confirmer', () => {
      state.confirm = null;
      c.yes();
    }, 'primary'),
    button('Annuler', closeConfirm, 'ghost'),
  );
  box.append(acts);
  veil.append(box);
  return veil;
}

/** Grille de joueurs, cartes cachees : on tape un nom, jamais un role. */
function playerGrid(
  players: { name: string }[],
  onPick: (name: string) => void,
  selected?: string | null,
): HTMLElement {
  const grid = el('div', 'picker');
  for (const p of players) {
    const b = button(p.name, () => onPick(p.name), selected === p.name ? 'primary' : 'ghost');
    b.dataset.player = p.name;
    grid.append(b);
  }
  return grid;
}

/* ------------------------------------------------------------- accueil */

function renderAccueil(): HTMLElement {
  const wrap = el('main', 'screen');
  wrap.append(header('Compteur Loup-Garou', 'Les Loups-Garous de Thiercelieux'));

  const saved = loadGame();
  const body = el('div', 'card');
  body.append(
    el('p', 'lead', `Le compteur mène la partie : il annonce chaque étape, attend le délai voulu et passe a la suite. Les joueurs rentrent leur rôle à la main, puis tapent sur une carte pendant la nuit et votent le jour.`),
  );

  const label = el('label', 'field-label', 'Nombre de joueurs, meneur compris');
  const input = el('input', 'input') as HTMLInputElement;
  input.type = 'text';
  input.inputMode = 'numeric';
  input.value = state.playerCount;
  input.addEventListener('input', () => {
    state.playerCount = input.value;
  });
  label.append(input);
  body.append(label);

  if (state.message) body.append(el('p', 'form-error', state.message));

  const acts = el('div', 'actions');
  acts.append(
    button('Entrer les noms', () => {
      const n = parsePlayerCount(state.playerCount);
      if (n === null) {
        state.message = `Saisissez un nombre entier de ${MIN_PLAYERS} a ${MAX_PLAYERS} joueurs.`;
        render();
        return;
      }
      state.message = '';
      state.names = Array.from({ length: n }, (_, i) => `Joueur ${i + 1}`);
      state.screen = 'noms';
      render();
    }, 'primary'),
  );
  if (saved) {
    acts.append(
      button('Reprendre la partie', () => {
        state.game = saved;
        state.screen = saved.winner ? 'fin' : saved.phase === 'jour' ? 'jour' : 'nuit';
        state.beatIndex = 0;
        state.beatPhase = 'annonce';
        if (state.screen === 'nuit') startNight();
        render();
      }, 'ghost'),
      button('Effacer', () => {
        clearGame();
        state.message = 'Partie précédente effacée.';
        render();
      }),
    );
  }
  body.append(acts);
  wrap.append(body);
  return wrap;
}

/* ---------------------------------------------------------------- noms */

function renderNoms(): HTMLElement {
  const wrap = el('main', 'screen');
  wrap.append(header('Les joueurs', 'Entrez un prénom par joueur'));

  const body = el('div', 'card');
  const inputs: HTMLInputElement[] = [];
  state.names.forEach((name, i) => {
    const label = el('label', 'field-label', `Joueur ${i + 1}`);
    const input = el('input', 'input') as HTMLInputElement;
    input.type = 'text';
    input.value = name;
    input.dataset.index = String(i);
    label.append(input);
    body.append(label);
    inputs.push(input);
  });

  const acts = el('div', 'actions');
  acts.append(
    button('Commencer la partie', () => {
      state.names = inputs.map((inp, i) => inp.value.trim() || `Joueur ${i + 1}`);
      state.claimed = [];
      state.roleIndex = 0;
      state.roleOpen = false;
      state.screen = 'role';
      render();
    }, 'primary'),
    button('Retour', () => {
      state.screen = 'accueil';
      render();
    }),
  );
  body.append(acts);
  wrap.append(body);
  return wrap;
}

/* ------------------------------------------------- rôle rentré à la main */

function renderRole(): HTMLElement {
  const wrap = el('main', 'screen');
  const name = state.names[state.roleIndex] ?? '';
  wrap.append(header('Votre blason', `${state.roleIndex + 1} / ${state.names.length}`));

  const body = el('div', 'card');
  body.append(
    el('p', 'lead', `Passez le téléphone à ${name}. Assurez-vous que personne d'autre ne regarde.`),
  );
  body.append(button(`Je suis ${name}, rentrer mon rôle`, () => {
    state.roleOpen = true;
    render();
  }, 'primary'));

  if (state.roleOpen) {
    const stockList = stock(state.claimed);
    const grid = el('div', 'picker');
    for (const entry of stockList) {
      const role = ROLE_BY_ID[entry.id];
      const left = entry.left > 1 ? ` (${entry.left})` : '';
      grid.append(button(`${role.name}${left}`, () => {
        const role2 = ROLE_BY_ID[entry.id];
        ask(`Confirmer : ${name} est ${role2.name} ?`, () => {
          state.claimed.push(entry.id);
          state.roleOpen = false;
          state.roleIndex += 1;
          if (state.roleIndex >= state.names.length) {
            const seed = Math.floor(Math.random() * 2 ** 31);
            state.game = createGame(state.names, seed, state.claimed);
            state.screen = 'nuit';
            state.beatIndex = 0;
            state.beatPhase = 'annonce';
            startNight();
          }
          render();
        });
      }, 'ghost'));
    }
    body.append(el('p', 'note', 'Ce que la boîte contient encore.'));
    body.append(grid);
  }

  wrap.append(body);
  return wrap;
}

/* ---------------------------------------------------------------- nuit */

function currentBeat(): Beat | null {
  if (!state.game) return null;
  const beats = nightBeats(state.game);
  return beats[state.beatIndex] ?? null;
}

/** Affiche la première étape et attend son délai avant de passer à la suite. */
function startNight() {
  const beat = currentBeat();
  if (!beat) return;
  announce([beat.say]);
  schedule(beat.waitMs);
}

/** Programme l'étape suivante après le délai voulu. */
function schedule(delay: number) {
  if (state.timer !== null) clearTimeout(state.timer);
  state.timer = setTimeout(() => {
    state.timer = null;
    state.beatIndex += 1;
    state.beatPhase = 'annonce';
    state.picked = null;
    const beat = currentBeat();
    if (!beat) {
      finishNight();
      return;
    }
    announce([beat.say]);
    if (beat.action.kind === 'none') schedule(beat.waitMs);
    render();
  }, delay);
}

function finishNight() {
  if (!state.game) return;
  state.game = resolveNight(state.game);
  state.screen = 'jour';
  announce(dayAnnouncements(state.game));
  persist();
  render();
}

function renderNuit(): HTMLElement {
  const wrap = el('main', 'screen');
  const game = state.game!;
  const beat = currentBeat();
  if (!beat) return wrap;

  wrap.append(header(`Nuit ${game.night.number}`, 'Le compteur mène la séquence'));
  const body = el('div', 'card');
  body.append(el('p', 'announce', beat.say));
  announce([beat.say]);

  const alive = game.players.filter((p) => p.alive);

  if (beat.action.kind === 'single') {
    body.append(el('p', 'note', beat.action.prompt));
    body.append(playerGrid(alive, (name) => {
      const action = beat.action;
      if (action.kind !== 'single') return;
      ask(`Confirmer : ${name} ?`, () => {
        state.picked = name;
        if (beat.step === 'loups-garous') state.game = setWolfTarget(state.game!, name);
        if (beat.step === 'mere-des-loups') state.game = motherTarget(state.game!, name);
        persist();
        state.beatPhase = 'attente';
        announce(action.reveal ? [`Voici la carte de ${name} : ${ROLE_BY_ID[roleOf(game, name)].name}.`] : [`C’est noté : ${name}.`]);
        schedule(AFTER_ACTION_MS);
        render();
      });
    }, state.picked));

    if (state.picked && beat.action.reveal) {
      body.append(el('p', 'role-name', ROLE_BY_ID[roleOf(game, state.picked)].name));
    }
  }

  if (beat.action.kind === 'lovers') {
    body.append(el('p', 'note', 'Cupidon choisit deux amoureux. Tapez deux joueurs.'));
    body.append(playerGrid(alive, (name) => {
      if (state.lovers.includes(name)) {
        state.lovers = state.lovers.filter((n) => n !== name);
      } else if (state.lovers.length < 2) {
        state.lovers.push(name);
      }
      render();
    }));
    if (state.lovers.length === 2) {
      body.append(button('Confirmer les amoureux', () => {
        const pair = state.lovers.join(' et ');
        ask(`Confirmer : ${pair} ?`, () => {
          state.beatPhase = 'attente';
          schedule(AFTER_ACTION_MS);
          render();
        });
      }, 'primary'));
    }
  }

  if (beat.action.kind === 'witch') {
    const victim = game.night.wolfTarget;
    body.append(el('p', 'note', victim ? `La Sorcière voit ${victim}.` : 'Aucune victime cette nuit.'));
    const acts = el('div', 'actions');
    if (victim && !game.night.healUsed) {
      acts.append(button('Guérir', () => {
        ask('Confirmer : la Sorcière guérit ?', () => {
          state.game = witchHeal(state.game!);
          persist();
          state.beatPhase = 'attente';
          schedule(AFTER_ACTION_MS);
          render();
        });
      }, 'primary'));
    }
    if (victim && !game.night.poisonUsed) {
      acts.append(button('Empoisonner', () => {
        ask('Confirmer : la Sorcière empoisonne ?', () => {
          state.game = witchPoison(state.game!, victim);
          persist();
          state.beatPhase = 'attente';
          schedule(AFTER_ACTION_MS);
          render();
        });
      }, 'ghost'));
    }
    acts.append(button('Passer la Sorcière', () => {
      state.beatPhase = 'attente';
      schedule(AFTER_ACTION_MS);
      render();
    }, 'ghost'));
    body.append(acts);
  }

  wrap.append(body);
  return wrap;
}

function roleOf(game: Game, name: string): RoleId {
  return game.players.find((p) => p.name === name)?.role ?? 'simple-villageois';
}

/* ---------------------------------------------------------------- jour */

function renderJour(): HTMLElement {
  const wrap = el('main', 'screen');
  const game = state.game!;
  wrap.append(header(`Jour ${game.night.number}`, 'Le village vote'));

  const body = el('div', 'card');
  const victims = game.day.nightVictims;
  body.append(
    el('p', 'lead', victims.length === 0
      ? 'Nuit blanche : personne n’est mort.'
      : `Ils sont morts : ${victims.join(', ')}.`),
  );

  const alive = game.players.filter((p) => p.alive);
  body.append(el('p', 'note', 'Chaque joueur vivant tape la personne à éliminer.'));
  const voters = el('div', 'voters');
  for (const voter of alive) {
    const row = el('div', 'vote-row');
    row.append(el('span', 'vote-name', voter.name));
    row.append(playerGrid(alive, (name) => {
      state.vote[voter.name] = name;
      render();
    }, state.vote[voter.name] ?? null));
    voters.append(row);
  }
  body.append(voters);

  const count = Object.keys(state.vote).length;
  body.append(el('p', 'note', `${count} vote${count > 1 ? 's' : ''} sur ${alive.length}.`));

  const acts = el('div', 'actions');
  acts.append(
    button('Dépouiller', () => {
      ask('Confirmer le vote ?', () => {
        state.game = resolveVote(state.game!, state.vote);
        const winner = checkVictory(state.game);
        if (winner) {
          state.game = { ...state.game, winner };
          state.screen = 'fin';
          announce(victoryAnnouncement(winner));
        } else {
          state.game = startNextNight(state.game);
          state.screen = 'nuit';
          state.beatIndex = 0;
          state.beatPhase = 'annonce';
          startNight();
        }
        state.vote = {};
        persist();
        render();
      });
    }, 'primary'),
  );
  body.append(acts);
  wrap.append(body);
  return wrap;
}

/* ----------------------------------------------------------------- fin */

function renderFin(): HTMLElement {
  const wrap = el('main', 'screen');
  const game = state.game!;
  wrap.append(header('Fin de la partie'));
  const body = el('div', 'card');
  const ending = game.winner ? victoryAnnouncement(game.winner).join(' ') : 'Partie interrompue.';
  body.append(el('p', 'lead', ending));
  const acts = el('div', 'actions');
  acts.append(button('Rejouer', () => {
    clearGame();
    state.game = null;
    state.claimed = [];
    state.roleIndex = 0;
    state.roleOpen = false;
    state.beatIndex = 0;
    state.beatPhase = 'annonce';
    state.picked = null;
    state.lovers = [];
    state.vote = {};
    state.screen = 'accueil';
    render();
  }, 'primary'));
  body.append(acts);
  wrap.append(body);
  return wrap;
}

/* --------------------------------------------------------------- montage */

function render() {
  root.replaceChildren();
  const view =
    state.screen === 'accueil' ? renderAccueil()
    : state.screen === 'noms' ? renderNoms()
    : state.screen === 'role' ? renderRole()
    : state.screen === 'nuit' ? renderNuit()
    : state.screen === 'jour' ? renderJour()
    : renderFin();
  root.append(view);
  if (state.confirm) root.append(confirmDialog());
}

export function start() {
  render();
}

export { SLEEP_MS, AFTER_ACTION_MS };