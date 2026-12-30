import type { Game, RoleId } from '../core/types';
import { ROLE_BY_ID } from '../core/roles';
import { MIN_PLAYERS, MAX_PLAYERS, stock, tableProblem } from '../core/deal';
import {
  createGame,
  resolveNight,
  splitVote,
  condemnPlayer,
  jugeSecondVote,
  jugeCanSecondVote,
  startNextNight,
  setWolfTarget,
  witchHeal,
  witchPoison,
  motherTarget,
  checkVictory,
  colosseRetaliate,
  setComedianChoice,
  monkeyInspect,
  chasseurShot,
  servantTakeRole,
} from '../core/engine';
import { LOUP_GAROU_ID, isWolf, hasPower } from '../core/roles';
import { bedLine, nightBeats, SLEEP_MS, AFTER_ACTION_MS, type Beat } from '../core/sequence';
import {
  dayAnnouncements,
  victoryAnnouncement,
  voteAnnouncement,
  VOTE_SIGNAL,
} from '../core/narration';
import { createSpeech, speakLines, listVoices, type Speech } from '../speech';
import { saveGame, loadGame, clearGame } from '../storage';

/**
 * Le compteur est maître du jeu. Il déroule les étapes une à une, attend le
 * délai voulu, puis enchaîne. Les joueurs ne font que deux choses : rentrer
 * leur rôle à la main au début, puis taper sur une carte pendant la nuit et
 * compter les doigts au vote.
 */

type Screen = 'accueil' | 'noms' | 'role' | 'nuit' | 'jour' | 'fin' | 'reglages';
type BeatPhase = 'annonce' | 'action' | 'attente';

interface Confirm {
  text: string;
  yes: () => void;
  /** Carte du rôle a montrer dans la popup, quand la question porte un rôle. */
  card?: HTMLElement;
}

interface State {
  screen: Screen;
  game: Game | null;
  names: string[];
  playerCount: string;
  /** Rôles déjà rentrés à la main, dans l’ordre des joueurs. */
  claimed: RoleId[];
  roleIndex: number;
  beatIndex: number;
  beatPhase: BeatPhase;
  /** Le Singe Savant est-il tombé sur un Loup, ou a-t-il choisi de s'arrêter ? */
  monkeyOver: boolean;
  /** Le sélecteur de blason est déplié pour le joueur courant. */
  roleOpen: boolean;
  /** Joueur tapé pendant l'étape courante. */
  picked: string | null;
  lovers: string[];
  vote: Record<string, string>;
  message: string;
  confirm: Confirm | null;
  timer: ReturnType<typeof setTimeout> | null;
  /** Clé de la dernière annonce prononcée : une même étape n'est pas redite. */
  spoken: string;
  /** Ce qui empêche la table de démarrer, dit sur l'écran des blasons. */
  tableError: string | null;
  /** Rôle touché sur l'écran de distribution, avant confirmation. */
  rolePick: RoleId | null;
  /**
   * Mode du vote : « designate » pour taper le condamné, « exAequo » pour
   * déclarer un village partagé et choisir les ex æquo.
   */
  voteMode: 'designate' | 'exAequo';
  /** Joueurs déclarés à égalité, avant le deuxième vote. */
  exAequoPick: string[];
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
  monkeyOver: false,
  roleOpen: false,
  picked: null,
  lovers: [],
  vote: {},
  message: '',
  confirm: null,
  timer: null,
  spoken: '',
  rolePick: null,
  tableError: null,
  voteMode: 'designate',
  exAequoPick: [],
};

/**
 * Lecture stricte du nombre de joueurs : pas d'exposant, pas de virgule, pas de
 * décimal. Une valeur illisible renvoie null plutôt qu'un NaN silencieux.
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

/** Un conteneur avec des enfants dedans. */
function group(className: string, ...children: HTMLElement[]): HTMLElement {
  const node = el('div', className);
  for (const child of children) node.append(child);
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

/**
 * Dit la ligne une seule fois. Un simple re-rendu (une tape, un retour de
 * confirmation) ne relance pas la voix : le compteur ne redit pas la même
 * réplique a chaque geste du joueur.
 */
function sayOnce(key: string, lines: string[]) {
  // Rien n'est écrit quand la réplique est déjà passée : un simple re-rendu ne
  // doit pas effacer l'annonce qui vient d'arriver, comme la fin du vote.
  if (state.spoken === key) return;
  state.spoken = key;
  announce(lines);
}

function persist() {
  if (state.game) saveGame(state.game);
}

/**
 * Carte d'un rôle : blason et nom. Le blason vient de public/roles/<id>.svg,
 * généré par scripts/gen-roles.mjs. Déposez un fichier à la même place et il
 * prend le relais, sans toucher au code.
 */
function roleCard(role: RoleId): HTMLElement {
  const card = el('figure', 'role-card');
  const img = document.createElement('img');
  img.className = 'role-art';
  img.src = `${import.meta.env.BASE_URL}roles/${role}.svg`;
  img.alt = ROLE_BY_ID[role].name;
  img.width = 96;
  img.height = 120;
  card.append(img);
  card.append(el('figcaption', 'role-name', ROLE_BY_ID[role].name));
  return card;
}

/**
 * Bouton de blason pour la distribution : l'image d'abord, le nom ensuite.
 * Le joueur choisit son blason en le voyant, pas en lisant une liste de mots.
 */
function roleButton(role: RoleId, left: number, onPick: () => void): HTMLButtonElement {
  const b = el('button', 'pick-art btn') as HTMLButtonElement;
  b.type = 'button';
  const img = document.createElement('img');
  img.className = 'role-art role-art-sm';
  img.src = `${import.meta.env.BASE_URL}roles/${role}.svg`;
  img.alt = '';
  img.width = 44;
  img.height = 55;
  img.loading = 'lazy';
  b.append(img);
  b.append(el('span', 'pick-label', ROLE_BY_ID[role].name + (left > 1 ? ` (${left})` : '')));
  b.addEventListener('click', onPick);
  return b;
}

function header(title: string, subtitle = ''): HTMLElement {
  const h = el('header', 'hdr');
  h.append(el('p', 'title', title));
  if (subtitle) h.append(el('p', 'subtitle', subtitle));
  return h;
}

/** Fenêtre de confirmation : aucune action ne part sans un oui explicite. */
function ask(text: string, yes: () => void, card?: HTMLElement) {
  // exactOptionalPropertyTypes : on n'ecrit pas card: undefined.
  state.confirm = card ? { text, yes, card } : { text, yes };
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
  // Le blason du rôle, quand la question en porte un : on voit la carte avant
  // de l'endosser, sans quitter la popup.
  if (c.card) box.append(c.card);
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

/** Grille de joueurs, cartes cachées : on tape un nom, jamais un rôle. */
function playerGrid(
  players: { name: string }[],
  onPick: (name: string) => void,
  selected?: string | string[] | null,
): HTMLElement {
  const grid = el('div', 'picker');
  const chosen = Array.isArray(selected) ? selected : [selected];
  for (const p of players) {
    const b = button(p.name, () => onPick(p.name), chosen.includes(p.name) ? 'primary' : 'ghost');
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

  if (state.message.trim()) body.append(el('p', 'form-error', state.message));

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
  acts.append(
    button('Réglages de la voix', () => {
      state.screen = 'reglages';
      render();
    }, 'ghost'),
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
    state.tableError = null;
    state.roleOpen = true;
    render();
  }, 'primary'));

  // Une table impossible ne peut pas démarrer : on dit pourquoi, en toutes
  // lettres, plutôt que de laisser l’écran sans explication.
  if (state.tableError) {
    body.append(el('p', 'form-error', state.tableError));
  }

  if (state.roleOpen) {
    const stockList = stock(state.claimed);
    const grid = el('div', 'picker');
    for (const entry of stockList) {
      grid.append(roleButton(entry.id, entry.left, () => {
        const role2 = ROLE_BY_ID[entry.id];
        state.rolePick = entry.id;
        render();
        ask(`Confirmer : ${name} est ${role2.name} ?`, () => {
          const next = [...state.claimed, entry.id];
          // Une table impossible ne peut pas démarrer : on dit pourquoi, plutôt
          // que de laisser l’écran figé sur le dernier blason posé.
          const problem = tableProblem(next, state.names.length);
          if (problem) {
            state.tableError = problem;
            state.roleOpen = false;
            render();
            return;
          }
          state.tableError = null;
          state.claimed = next;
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
        }, roleCard(entry.id));
      }));
    }
    body.append(el('p', 'note', 'Ce que la boîte contient encore.'));
    body.append(grid);

    // La carte du rôle touché s'affiche avant la confirmation : le joueur voit
    // le blason et le pouvoir avant de l'endosser.
    if (state.rolePick) {
      body.append(roleCard(state.rolePick));
      body.append(el('p', 'blurb', ROLE_BY_ID[state.rolePick].blurb));
    }
  }

  wrap.append(body);
  return wrap;
}

/* ---------------------------------------------------------------- nuit */

/** L'étape courante, en sautant celles dont la condition n'est pas réunie. */
function currentBeat(): Beat | null {
  if (!state.game) return null;
  const beats = nightBeats(state.game);
  let i = state.beatIndex;
  while (i < beats.length) {
    const beat = beats[i]!;
    if (!beat.appliesTo || beat.appliesTo(state.game!)) return beat;
    i += 1;
  }
  return null;
}

/** Affiche la première étape et attend son délai avant de passer à la suite. */
function startNight() {
  const beat = currentBeat();
  if (!beat) return;
  // La réplique est dite par renderNuit, une seule fois. Pas ici.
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

  // Pendant l'attente, le personnage se rendort : l'écran ne le laisse plus
  // éveillé quand le suivant se réveille.
  const locked = state.beatPhase === 'attente';
  const line = locked ? (bedLine(beat.step) || beat.say) : beat.say;
  body.append(el('p', 'announce', line));
  sayOnce(`${game.night.number}:${state.beatIndex}:${locked ? 'couché' : 'réveil'}`, [line]);

  const alive = game.players.filter((p) => p.alive);

  if (locked) body.append(el('p', 'note', 'Le compteur passe à l’étape suivante…'));

  if (beat.action.kind === 'single') {
    if (!locked) body.append(el('p', 'note', beat.action.prompt));
    // Le Colosse ne peut achever qu'un Loup-Garou.
    const pool = beat.step === 'colosse-reprised' ? alive.filter((p) => isWolf(roleOf(game, p.name))) : alive;
    if (!locked) body.append(playerGrid(pool, (name) => {
      const action = beat.action;
      if (action.kind !== 'single') return;
      ask(`Confirmer : ${name} ?`, () => {
        state.picked = name;
        if (beat.step === 'loups-garous') state.game = setWolfTarget(state.game!, name);
        if (beat.step === 'mere-des-loups') state.game = motherTarget(state.game!, name);
        if (beat.step === 'colosse-reprised') state.game = colosseRetaliate(state.game!, name);
        persist();
        state.beatPhase = 'attente';
        announce(action.reveal ? [`Voici la carte de ${name} : ${ROLE_BY_ID[roleOf(game, name)].name}.`] : [`C’est noté : ${name}.`]);
        schedule(AFTER_ACTION_MS);
        render();
      });
    }, state.picked));

    if (state.picked && beat.action.reveal) {
      const seen = roleOf(game, state.picked);
      body.append(roleCard(seen));
      body.append(el('p', 'blurb', ROLE_BY_ID[seen].blurb));
    }
  }

  if (beat.action.kind === 'comedian') {
    body.append(el('p', 'note', beat.action.prompt));
    const pool = game.centerBlasons.filter((id) => !game.usedPowers.includes(id));
    if (pool.length === 0) {
      body.append(el('p', 'note', 'Plus aucun blason du centre disponible.'));
      schedule(beat.waitMs);
    } else if (!locked) {
      const chips: HTMLElement[] = [];
      for (const id of pool) {
        chips.push(button(ROLE_BY_ID[id].name, () => {
          ask(`Confirmer : ${ROLE_BY_ID[id].name} ?`, () => {
            state.game = setComedianChoice(state.game!, id);
            persist();
            state.beatPhase = 'attente';
            announce([`Le Comédien incarne ${ROLE_BY_ID[id].name}.`]);
            schedule(AFTER_ACTION_MS);
            render();
          });
        }, state.picked === id ? 'primary' : 'ghost'));
      }
      body.append(group('picker', ...chips));
    }
  }

  if (beat.action.kind === 'monkey') {
    body.append(el('p', 'note', beat.action.prompt));
    if (!state.monkeyOver && !locked) {
      body.append(playerGrid(alive, (name) => {
        ask(`Confirmer : ${name} ?`, () => {
          const result = monkeyInspect(state.game!, name);
          state.game = result.game;
          state.picked = name;
          state.monkeyOver = result.wolf;
          persist();
          if (result.wolf) {
            // Le cri d’un singe apeuré achève sa nuit : rien ne reste à jouer.
            state.beatPhase = 'attente';
            announce([`Le Singe Savant tombe sur ${ROLE_BY_ID[result.role].name} : un cri de singe apeuré.`]);
            schedule(AFTER_ACTION_MS);
          } else {
            announce([`${name} est ${ROLE_BY_ID[result.role].name}.`]);
          }
          render();
        });
      }, state.picked));

      if (state.picked && !state.monkeyOver) {
        body.append(el('p', 'role-name', ROLE_BY_ID[roleOf(game, state.picked)].name));
        body.append(group('actions',
          button('Continuer', () => { state.picked = null; render(); }, 'ghost'),
          button("S'arrêter", () => {
            state.monkeyOver = true;
            state.beatPhase = 'attente';
            announce(['Le Singe Savant se rendort.']);
            schedule(AFTER_ACTION_MS);
            render();
          }, 'primary')));
      }
    }
  }

  if (beat.action.kind === 'lovers') {
    if (!locked) body.append(el('p', 'note', 'Cupidon choisit deux amoureux. Tapez deux joueurs.'));
    if (!locked) body.append(playerGrid(alive, (name) => {
      if (state.lovers.includes(name)) {
        state.lovers = state.lovers.filter((n) => n !== name);
      } else if (state.lovers.length < 2) {
        state.lovers.push(name);
      }
      render();
    }, state.lovers));
    if (!locked && state.lovers.length === 2) {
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
    // Pendant l'attente la Sorcière a déjà joué : ses boutons partent, sinon
    // une seconde tape relance le minuteur de cinq secondes sans fin.
    if (locked) return wrap;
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

  if (game.day.bearGrowled) {
    body.append(el('p', 'announce', 'Le Montreur d’Ours grogne : un Loup-Garou vit près de lui.'));
  }

  // Deux pouvoirs qui ne se voient pas tout seuls : la marionnette qui prend
  // le coup, et la grâce de l'Idiot. Sans ces lignes, le village croit un
  // joueur mort alors qu'il joue encore.
  const puppet = game.players.find((p) => p.puppetLost);
  if (puppet) {
    body.append(el('p', 'announce',
      `${puppet.name} est le Marionnettiste : sa marionnette a pris le coup. Il reste en jeu, mais ne parle plus.`));
  }
  const idiot = game.players.find((p) => p.idiotSpared);
  if (idiot) {
    body.append(el('p', 'announce',
      `${idiot.name} est l’Idiot du Village : le village le gracie. Il joue encore, mais ne vote plus.`));
  }

  const hunter = game.players.find(
    (p) => !p.alive && p.role === 'chasseur' && !game.usedPowers.includes('chasseur'),
  );
  if (hunter) {
    body.append(el('p', 'announce', `${hunter.name} était le Chasseur : il sort son fusil.`));
    body.append(el('p', 'note', 'Tapez le joueur qu’il élimine.'));
    const targets = game.players.filter((p) => p.alive);
    body.append(playerGrid(targets, (name) => {
      ask(`Confirmer : ${name} ?`, () => {
        state.game = chasseurShot(state.game!, name);
        persist();
        announce([`${name} est abattu par le Chasseur.`]);
        render();
      });
    }, state.picked));
  }

  // Les cartes des morts, avec leur blason : le village voit qui il a perdu.
  for (const dead of game.players.filter((p) => !p.alive)) {
    body.append(roleCard(dead.role));
    body.append(el('p', 'note', `${dead.name} était ${ROLE_BY_ID[dead.role].name}.`));
  }

  // Le vote se règle à main levée : le meneur est le seul à voir les doigts.
  // Il tape donc le joueur que le village condamne. Pas de compte à saisir, et
  // pas de vote pour « personne » : au livret, un village partagé fait un
  // deuxième vote, pas une abstention.
  const alive = game.players.filter((p) => p.alive);
  const second = game.day.round >= 2;
  const candidates = game.day.tie ? game.day.exAequo : alive.map((p) => p.name);

  sayOnce('vote-signal', [VOTE_SIGNAL]);
  body.append(el('p', 'note', game.day.tie
    ? `Le village s'est partagé entre ${game.day.exAequo.join(' et ')}. Deuxième vote, sans débat.`
    : second
      ? 'Deuxième vote, sans débat.'
      : 'Tapez le joueur que le village condamne.'));

  // Le partage se déclare : le meneur voit les doigts se répartir, l'écran ne
  // peut pas le deviner. Sans ce geste, l'égalité du livret serait perdue.
  if (!second && state.voteMode === 'designate') {
    body.append(button('Le village s’est partagé', () => {
      state.voteMode = 'exAequo';
      state.exAequoPick = [];
      render();
    }, 'ghost'));
  }

  if (state.voteMode === 'exAequo') {
    body.append(el('p', 'note', 'Tapez les joueurs à égalité, puis validez.'));
    const grid = el('div', 'picker');
    for (const name of alive.map((p) => p.name)) {
      const on = state.exAequoPick.includes(name);
      grid.append(button(on ? `${name} ✓` : name, () => {
        state.exAequoPick = on
          ? state.exAequoPick.filter((n) => n !== name)
          : [...state.exAequoPick, name];
        render();
      }, on ? 'primary' : 'ghost'));
    }
    body.append(grid);
    if (state.exAequoPick.length >= 2) {
      body.append(button('Valider l’égalité', () => {
        ask('Confirmer : le village s’est partagé ?', () => {
          state.game = splitVote(state.game!, state.exAequoPick);
          announce(voteAnnouncement(state.game));
          state.voteMode = 'designate';
          state.exAequoPick = [];
          persist();
          render();
        });
      }, 'primary'));
    }
  } else {
    const pick = el('div', 'vote-pick');
    for (const name of candidates) {
      pick.append(button(name, () => {
        ask(`Confirmer : ${name} est éliminé par le village ?`, () => {
          state.game = condemnPlayer(state.game!, name);
          announce(voteAnnouncement(state.game));
          persist();
          offerServantThen(closeVote);
        });
      }, 'ghost'));
    }
    body.append(pick);
  }

  wrap.append(body);
  return wrap;
}

/**
 * La Servante Dévouée peut endosser le blason du condamné, avant sa révélation.
 * Elle n'agit que si le village a bien éliminé quelqu'un à pouvoir.
 */
function offerServantThen(next: () => void): void {
  const g = state.game!;
  const servant = g.players.find((p) => p.alive && p.role === 'servante-devouee');
  const out = g.day.votedOut ? g.players.find((p) => p.name === g.day.votedOut) : undefined;
  if (servant && out && (hasPower(out.role) || out.role === LOUP_GAROU_ID)) {
    ask(`${servant.name} endosse-t-il le blason de ${out.name} ?`, () => {
      state.game = servantTakeRole(state.game!, servant.name, out.name);
      announce([`${servant.name} endosse le blason de ${out.name}.`]);
      persist();
      next();
    });
    return;
  }
  next();
}

/** Fin de la journée : deuxième vote exigé, victoire, ou nuit suivante. */
function closeVote(): void {
  // Le Juge Bègue peut exiger un deuxième vote, sans débat, immédiatement.
  if (jugeCanSecondVote(state.game!)) {
    ask('Le Juge Bègue a-t-il demandé un deuxième vote ?', () => {
      state.game = jugeSecondVote(state.game!);
      announce(['Un deuxième vote a lieu, sans débat.']);
      persist();
      render();
    });
    return;
  }

  const winner = checkVictory(state.game!);
  if (winner) {
    state.game = { ...state.game!, winner };
    state.screen = 'fin';
    announce(victoryAnnouncement(winner));
  } else {
    state.game = startNextNight(state.game!);
    state.screen = 'nuit';
    state.beatIndex = 0;
    state.beatPhase = 'annonce';
    startNight();
  }

  state.vote = {};
  state.voteMode = 'designate';
  state.exAequoPick = [];
  persist();
  render();
}

/* ----------------------------------------------------------------- fin */

/**
 * Réglages de la voix du compte.
 *
 * Le téléphone parle tout seul, mais chaque mobile propose des voix
 * différentes, et certaines sont plates. Le meneur choisit la sienne, règle
 * la vitesse, ou coupe complètement la parole. Rien ne quitte l'appareil.
 */
function renderReglages(): HTMLElement {
  const wrap = el('main', 'screen');
  wrap.append(header('Réglages de la voix', 'Ce que le compte dit à voix haute'));
  const body = el('div', 'card');

  if (!speech.supported) {
    body.append(el('p', 'note',
      'Ce navigateur ne sait pas parler. Les annonces restent écrites à l’écran.'));
    wrap.append(body);
    return wrap;
  }

  const on = el('label', 'switch');
  const box = el('input', 'check') as HTMLInputElement;
  box.type = 'checkbox';
  box.checked = speech.enabled;
  box.addEventListener('change', () => {
    speech.setEnabled(box.checked);
    render();
  });
  on.append(box, el('span', '', 'Lire les annonces à voix haute'));
  body.append(on);

  const voices = listVoices();
  if (voices.length > 0) {
    const label = el('label', 'field-label', 'Voix du compte');
    const select = el('select', 'select') as HTMLSelectElement;
    for (const v of voices) {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = `${v.name} (${v.lang})`;
      if (v.voiceURI === (speech.voiceUri || '')) opt.selected = true;
      select.append(opt);
    }
    select.addEventListener('change', () => {
      speech.setVoice(select.value);
      // On fait entendre le choix tout de suite : sans ça, il faut attendre
      // la prochaine annonce pour savoir si la voix convient.
      speakLines(speech, ['Le village se réveille, tout le monde ouvre les yeux.']);
    });
    body.append(label, select);
  } else {
    body.append(el('p', 'note', 'Aucune voix n’est encore listée par le navigateur.'));
  }

  const speedLabel = el('label', 'field-label', `Vitesse : ${speech.rate.toFixed(2)}`);
  const slider = el('input', 'range') as HTMLInputElement;
  slider.type = 'range';
  slider.min = '0.5';
  slider.max = '2';
  slider.step = '0.05';
  slider.value = String(speech.rate);
  slider.addEventListener('change', () => {
    speech.setRate(Number(slider.value));
    speedLabel.textContent = `Vitesse : ${speech.rate.toFixed(2)}`;
    speakLines(speech, ['Le village se réveille, tout le monde ouvre les yeux.']);
  });
  body.append(speedLabel, slider);

  const acts = el('div', 'actions');
  acts.append(
    button('Écouter un extrait', () => {
      speakLines(speech, [
        'C’est le matin. Le village se réveille, tout le monde ouvre les yeux.',
        'Maintenant, le village se concerte et vote pour éliminer une personne.',
      ]);
    }, 'ghost'),
    button('Retour', () => {
      state.screen = state.game ? (state.game.winner ? 'fin' : 'accueil') : 'accueil';
      render();
    }, 'primary'),
  );
  body.append(acts);
  wrap.append(body);
  return wrap;
}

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
    : state.screen === 'reglages' ? renderReglages()
    : renderFin();
  root.append(view);

  // Une annonce dite doit aussi se voir : hors de l'accueil, le message
  // n'etait que parole. Sans lui, un téléphone muet ne montre rien du depouillement.
  if (state.screen !== 'accueil' && state.message.trim()) {
    const note = el('p', 'announce', state.message);
    view.insertBefore(note, view.firstChild);
  }

  if (state.confirm) root.append(confirmDialog());
}

export function start() {
  render();
}

export { SLEEP_MS, AFTER_ACTION_MS };