import type { Camp, Game, RoleId } from '../core/types';
import { ROLE_BY_ID } from '../core/roles';
import { MIN_PLAYERS, MAX_PLAYERS } from '../core/deal';
import {
  createGame,
  nightSteps,
  resolveNight,
  resolveVote,
  startNextNight,
  setWolfTarget,
  witchHeal,
  witchPoison,
  motherTarget,
  colosseRetaliate,
  tallyVotes,
  checkVictory,
} from '../core/engine';
import { nightAnnouncements, dayAnnouncements, victoryAnnouncement } from '../core/narration';
import { autoNight } from '../core/auto';
import { createSpeech, speakLines, type Speech } from '../speech';
import { saveGame, loadGame, clearGame } from '../storage';

type Screen = 'accueil' | 'noms' | 'reveal' | 'nuit' | 'jour' | 'fin';

/**
 * « auto » : le compteur mene la partie tout seul, les joueurs ne touchent le
 * téléphone que pour leur blason puis pour voter. « meneur » : un humain appelle
 * chaque personnage, comme au livret.
 */
type Mode = 'auto' | 'meneur';

interface State {
  screen: Screen;
  mode: Mode;
  game: Game | null;
  names: string[];
  playerCount: string;
  revealIndex: number;
  masked: boolean;
  vote: Record<string, string>;
  message: string;
  /** Nuit déjà jouée en mode autonome, pour ne pas la rejouer à chaque rendu. */
  autoRun: { spoken: string[]; victims: string[] } | null;
}

const state: State = {
  screen: 'accueil',
  mode: 'auto',
  game: null,
  names: [],
  playerCount: '9',
  revealIndex: 0,
  masked: true,
  vote: {},
  message: '',
  autoRun: null,
};

/**
 * Lecture stricte du nombre de joueurs : pas d'exposant, pas de virgule, pas de
 * décimal. Un nombre illisible renvoie null plutôt qu'un NaN silencieux.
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
  h.append(el('h1', 'title', title));
  if (subtitle) h.append(el('p', 'subtitle', subtitle));
  return h;
}

/* ---------------------------------------------------------------- accueil */

function renderAccueil(): HTMLElement {
  const wrap = el('main', 'screen');
  wrap.append(header('Compteur Loup-Garou', 'Les Loups-Garous de Thiercelieux'));

  const card = el('section', 'card');
  card.append(el('p', 'lead', 'Le compteur mène la partie. Un seul téléphone circule : chaque joueur voit son blason en secret, puis le téléphone revient au village pour le vote. Entre les deux, personne ne touche l’écran.'));

  const label = el('label', 'field-label', 'Nombre de joueurs');
  const input = el('input', 'input') as HTMLInputElement;
  input.type = 'number';
  input.min = String(MIN_PLAYERS);
  input.max = String(MAX_PLAYERS);
  input.value = state.playerCount;
  input.inputMode = 'numeric';
  card.append(label, input);

  const modeLabel = el('p', 'field-label', 'Qui mène la partie ?');
  const modes = el('div', 'picker');
  modes.append(
    button('Le compteur, tout seul', () => {
      state.mode = 'auto';
      render();
    }, state.mode === 'auto' ? 'primary' : 'ghost'),
    button('Un meneur, pas à pas', () => {
      state.mode = 'meneur';
      render();
    }, state.mode === 'meneur' ? 'primary' : 'ghost'),
  );
  card.append(modeLabel, modes);

  const saved = loadGame();
  const actions = el('div', 'actions');
  actions.append(
    button('Entrer les noms', () => {
      // On relit la valeur courante : si le rendu a eu lieu entre-temps, la saisie
      // n'est pas perdue et ne retombe pas sur la valeur par défaut.
      state.playerCount = input.value;
      const n = parsePlayerCount(input.value);
      if (n === null) {
        state.message = `Saisissez un nombre entier de ${MIN_PLAYERS} à ${MAX_PLAYERS} joueurs, meneur compris.`;
        render();
        return;
      }
      state.message = '';
      state.names = Array.from({ length: n }, (_, i) => `Joueur ${i + 1}`);
      state.screen = 'noms';
      render();
    }, 'primary'),
  );
  card.append(actions);
  if (state.message) card.append(el('p', 'form-error', state.message));
  wrap.append(card);

  if (saved) {
    const resume = el('section', 'card');
    resume.append(el('p', 'lead', 'Une partie est en cours.'));
    const acts = el('div', 'actions');
    acts.append(
      button('Reprendre', () => {
        state.autoRun = null;
        state.game = saved;
        state.screen = saved.winner ? 'fin' : saved.phase === 'jour' ? 'jour' : 'nuit';
        render();
      }, 'primary'),
      button('Nouvelle partie', () => {
        clearGame();
        state.message = 'Partie précédente effacée.';
        render();
      }),
    );
    resume.append(acts);
    wrap.append(resume);
  }

  if (!speech.supported) {
    wrap.append(el('p', 'note', 'Votre navigateur ne lit pas les annonces à voix haute. Les textes restent affichés.'));
  }

  return wrap;
}

/* ------------------------------------------------------------------ noms */

function renderNoms(): HTMLElement {
  const wrap = el('main', 'screen');
  wrap.append(header('Les joueurs', 'Entrez un prénom par joueur'));

  const card = el('section', 'card');
  const inputs: HTMLInputElement[] = [];
  state.names.forEach((name, i) => {
    const input = el('input', 'input') as HTMLInputElement;
    input.type = 'text';
    input.value = name;
    input.autocomplete = 'off';
    input.placeholder = `Joueur ${i + 1}`;
    inputs.push(input);
    card.append(input);
  });

  const actions = el('div', 'actions');
  actions.append(
    button('Distribuer les blasons', () => {
      state.names = inputs.map((inp, i) => inp.value.trim() || `Joueur ${i + 1}`);
      const seed = Math.floor(Math.random() * 2 ** 31);
      state.game = createGame(state.names, seed);
      state.autoRun = null;
      state.screen = 'reveal';
      state.revealIndex = 0;
      state.masked = true;
      persist();
      render();
    }, 'primary'),
    button('Retour', () => {
      state.autoRun = null;
      state.screen = 'accueil';
      render();
    }),
  );
  card.append(actions);
  wrap.append(card);
  return wrap;
}

/* --------------------------------------------------------- révélation */

function renderReveal(): HTMLElement {
  const wrap = el('main', 'screen');
  const game = state.game!;
  const player = game.players[state.revealIndex]!;

  wrap.append(header('Distribution des blasons', `${state.revealIndex + 1} / ${game.players.length}`));

  const card = el('section', 'card reveal-card');

  if (state.masked) {
    card.append(el('p', 'lead', `Passez le téléphone à ${player.name}.`));
    card.append(el('p', 'note', 'Assurez-vous que personne d’autre ne regarde l’écran.'));
    card.append(
      button(`Je suis ${player.name}, révéler mon blason`, () => {
        state.masked = false;
        render();
      }, 'primary'),
    );
  } else {
    const role = ROLE_BY_ID[player.role];
    card.append(el('p', 'role-name', role.name));
    card.append(el('p', 'role-desc', role.blurb));
    if (role.camp === 'loups') {
      const wolves = game.players.filter((p) => p.role === 'loup-garou');
      card.append(el('p', 'role-desc', `Loups : ${wolves.map((p) => p.name).join(', ')}`));
    }
    card.append(
      button('C’est dit, masquer l’écran', () => {
        state.masked = true;
        state.revealIndex += 1;
        if (state.revealIndex >= game.players.length) {
          state.game = { ...game, phase: 'nuit' };
          state.autoRun = null;
          state.screen = 'nuit';
          announce(nightAnnouncements(game));
        }
        persist();
        render();
      }, 'primary'),
    );
  }

  wrap.append(card);
  return wrap;
}

/* ---------------------------------------------------------------- nuit */

/** Nuit jouée par le compteur : personne ne touche le téléphone. */
function renderNuitAuto(): HTMLElement {
  const wrap = el('main', 'screen');
  const game = state.game!;

  wrap.append(header(`Nuit ${game.night.number}`, 'Le compteur mène la séquence'));

  if (!state.autoRun) {
    const run = autoNight(game, state.game!.players.length * 7919 + game.night.number);
    state.game = run.game;
    state.autoRun = { spoken: run.spoken, victims: run.game.day.nightVictims };
    persist();
    announce(run.spoken);
  }

  const card = el('section', 'card');
  const list = el('ol', 'steps');
  for (const line of state.autoRun.spoken) list.append(el('li', 'step', line));
  card.append(list);

  const actions = el('div', 'actions');
  actions.append(
    button('Redire la nuit', () => announce(state.autoRun!.spoken), 'ghost'),
    button(
      game.winner ? 'Voir le résultat' : 'Le village vote',
      () => {
        state.autoRun = null;
        state.screen = game.winner ? 'fin' : 'jour';
        announce(dayAnnouncements(state.game!));
        render();
      },
      'primary',
    ),
  );
  card.append(actions);
  wrap.append(card);
  return wrap;
}

function renderNuit(): HTMLElement {
  if (state.mode === 'auto') return renderNuitAuto();
  const wrap = el('main', 'screen');
  const game = state.game!;
  const steps = nightSteps(game);

  wrap.append(header(`Nuit ${game.night.number}`, 'Séquence officielle'));

  const card = el('section', 'card');
  card.append(el('ul', 'steps'));
  const list = card.querySelector('ul')!;
  for (const step of steps) {
    const li = el('li', 'step', ROLE_BY_ID[step as RoleId]?.name ?? step);
    list.append(li);
  }

  const actions = el('div', 'actions');

  if (steps.includes('loups-garous')) {
    const picker = el('div', 'picker');
    picker.append(el('p', 'field-label', 'Victime désignée par les Loups-Garous'));
    for (const p of game.players.filter((x) => x.alive)) {
      picker.append(
        button(p.name, () => {
          state.game = setWolfTarget(state.game!, p.name);
          persist();
          render();
        }, 'ghost'),
      );
    }
    card.append(picker);
  }

  if (steps.includes('sorciere')) {
    const witchBox = el('div', 'picker');
    witchBox.append(el('p', 'field-label', 'Sorcière'));
    const victim = game.night.wolfTarget;
    if (victim && !game.night.healUsed) {
      witchBox.append(button(`Guérir ${victim}`, () => {
        state.game = witchHeal(state.game!);
        persist();
        render();
      }, 'ghost'));
    }
    witchBox.append(button('Empoisonner', () => {
      const box = el('div', 'picker');
      for (const p of state.game!.players.filter((x) => x.alive)) {
        box.append(button(p.name, () => {
          state.game = witchPoison(state.game!, p.name);
          persist();
          render();
        }, 'ghost'));
      }
      card.append(box);
    }, 'ghost'));
    card.append(witchBox);
  }

  if (steps.includes('mere-des-loups')) {
    const motherBox = el('div', 'picker');
    motherBox.append(el('p', 'field-label', 'Puissante Mère des Loups'));
    for (const p of game.players.filter((x) => x.alive && x.role !== 'puissante-mere-des-loups')) {
      motherBox.append(button(p.name, () => {
        state.game = motherTarget(state.game!, p.name);
        persist();
        render();
      }, 'ghost'));
    }
    card.append(motherBox);
  }

  if (steps.includes('colosse')) {
    const colosseBox = el('div', 'picker');
    colosseBox.append(el('p', 'field-label', 'Riposte du Colosse'));
    for (const p of game.players.filter((x) => x.alive)) {
      colosseBox.append(button(p.name, () => {
        state.game = colosseRetaliate(state.game!, p.name);
        persist();
        render();
      }, 'ghost'));
    }
    card.append(colosseBox);
  }

  actions.append(
    button('Fin de la nuit', () => {
      state.game = resolveNight(state.game!);
      state.screen = 'jour';
      announce(dayAnnouncements(state.game));
      persist();
      render();
    }, 'primary'),
    button('Redire les annonces', () => {
      announce(nightAnnouncements(state.game!));
    }, 'ghost'),
  );
  card.append(actions);
  wrap.append(card);

  if (state.message) wrap.append(el('p', 'note', state.message));
  return wrap;
}

/* ---------------------------------------------------------------- jour */

function renderJour(): HTMLElement {
  const wrap = el('main', 'screen');
  const game = state.game!;

  wrap.append(header(`Jour ${game.night.number}`, 'Conseil et vote'));

  const card = el('section', 'card');

  const victims = game.day.nightVictims;
  card.append(el('p', 'lead', victims.length ? `Nuit précédente : ${victims.join(', ')}` : 'Nuit blanche.'));

  const alive = game.players.filter((p) => p.alive);
  card.append(el('p', 'field-label', 'Vote du village'));

  const voteBox = el('div', 'picker');
  for (const voter of alive) {
    const row = el('div', 'vote-row');
    row.append(el('span', 'vote-name', voter.name));
    const select = el('select', 'select') as HTMLSelectElement;
    for (const target of alive) {
      const opt = el('option', '', target.name) as HTMLOptionElement;
      opt.value = target.name;
      select.append(opt);
    }
    select.addEventListener('change', () => {
      state.vote[voter.name] = select.value;
      persist();
    });
    row.append(select);
    voteBox.append(row);
  }
  card.append(voteBox);

  const tally = tallyVotes(game, state.vote);
  if (Object.keys(tally.counts).length > 0) {
    const counts = el('ul', 'tally');
    for (const [name, n] of Object.entries(tally.counts)) {
      counts.append(el('li', 'tally-row', `${name} : ${n} voix`));
    }
    card.append(counts);
  }

  const actions = el('div', 'actions');
  actions.append(
    button('Valider le vote', () => {
      state.game = resolveVote(state.game!, state.vote);
      state.vote = {};
      const winner = checkVictory(state.game);
      if (winner) {
        state.game = { ...state.game, winner };
        state.screen = 'fin';
        announce(victoryAnnouncement(winner));
      }
      persist();
      render();
    }, 'primary'),
    button('Nuit suivante', () => {
      const winner = checkVictory(state.game!);
      if (winner) {
        state.game = { ...state.game!, winner };
        state.screen = 'fin';
        announce(victoryAnnouncement(winner));
      } else {
        state.game = startNextNight(state.game!);
        state.autoRun = null;
        state.screen = 'nuit';
        announce(nightAnnouncements(state.game));
      }
      persist();
      render();
    }, 'ghost'),
    button('Redire les annonces', () => {
      announce(dayAnnouncements(state.game!));
    }, 'ghost'),
  );
  card.append(actions);
  wrap.append(card);

  return wrap;
}

/* ----------------------------------------------------------------- fin */

function renderFin(): HTMLElement {
  const wrap = el('main', 'screen');
  const game = state.game!;
  const winner = game.winner ?? 'villageois';

  wrap.append(header('Fin de la partie'));

  const card = el('section', 'card');
  const titles: Record<Camp | 'amour', string> = {
    villageois: 'Victoire des Villageois',
    loups: 'Victoire des Loups-Garous',
    amour: 'Victoire des amoureux',
  };
  card.append(el('p', 'role-name', titles[winner]));
  card.append(el('p', 'lead', victoryAnnouncement(winner).join(' ')));

  const roster = el('ul', 'roster');
  for (const p of game.players) {
    const role = ROLE_BY_ID[p.role];
    const camp: Camp = role.camp;
    const li = el('li', `roster-row ${camp}`, `${p.name} — ${role.name}${p.alive ? '' : ' (éliminé)'}`);
    roster.append(li);
  }
  card.append(roster);

  const actions = el('div', 'actions');
  actions.append(
    button('Rejouer', () => {
      clearGame();
      state.game = null;
      state.autoRun = null;
      state.screen = 'accueil';
      state.vote = {};
      render();
    }, 'primary'),
  );
  card.append(actions);
  wrap.append(card);
  return wrap;
}

/* --------------------------------------------------------------- rendu */

function render() {
  root.replaceChildren();
  let screen: HTMLElement;
  switch (state.screen) {
    case 'noms':
      screen = renderNoms();
      break;
    case 'reveal':
      screen = renderReveal();
      break;
    case 'nuit':
      screen = renderNuit();
      break;
    case 'jour':
      screen = renderJour();
      break;
    case 'fin':
      screen = renderFin();
      break;
    default:
      screen = renderAccueil();
  }
  root.append(screen);
}

export function start(): void {
  render();
}