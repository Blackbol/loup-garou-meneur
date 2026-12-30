// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parsePlayerCount } from '../src/ui/app';
import { MIN_PLAYERS, MAX_PLAYERS } from '../src/core/deal';
import { createGame, resolveNight, resolveVote, startNextNight, checkVictory } from '../src/core/engine';
import { saveGame } from '../src/storage';

import type { Game } from '../src/core/types';

/**
 * Le compteur est maître du jeu : il déroule les étapes une à une, attend le
 * délai voulu, puis passe a la suite. Les joueurs rentrent leur rôle à la main
 * et ne tapent plus que sur une carte pendant la nuit, puis pour voter.
 *
 * app.ts lit `document` au chargement du module, il faut donc monter le DOM
 * avant l'import dynamique.
 */
async function mount(): Promise<HTMLElement> {
  window.localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  const mod = await import('../src/ui/app');
  mod.start();
  return document.querySelector('#app') as HTMLElement;
}

function buttonByText(app: HTMLElement, text: string): HTMLButtonElement {
  const found = [...app.querySelectorAll('button')].find((b) => b.textContent === text);
  if (!found) throw new Error(`Bouton introuvable : ${text}`);
  return found as HTMLButtonElement;
}

function clickStartingWith(app: HTMLElement, prefix: string): HTMLButtonElement {
  const found = [...app.querySelectorAll('button')].find((b) => (b.textContent ?? '').startsWith(prefix));
  if (!found) throw new Error(`Bouton introuvable : ${prefix}`);
  return found as HTMLButtonElement;
}

/** Le même, mais renvoie null si le bouton n’est pas encore à l'écran. */
function tryStartingWith(app: HTMLElement, prefix: string): HTMLButtonElement | null {
  const found = [...app.querySelectorAll('button')].find((b) => (b.textContent ?? '').startsWith(prefix));
  return found ? (found as HTMLButtonElement) : null;
}

function countField(app: HTMLElement): HTMLInputElement {
  const found = app.querySelector('input');
  if (!found) throw new Error('Champ « Nombre de joueurs » introuvable');
  return found as HTMLInputElement;
}

/** Écrire dans le champ du nombre de joueurs, comme le ferait un doigt. */
function setCount(app: HTMLElement, value: string): void {
  const field = countField(app);
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Confirm the pending popup, if any. */
function confirm(app: HTMLElement) {
  buttonByText(app, 'Confirmer').click();
}

/**
 * Amène l'application jusqu'à la première nuit : nombre de joueurs, prénoms, puis chaque joueur
 * rentre son rôle à la main et le confirme.
 */
async function toFirstNight(app: HTMLElement, n: number, roles: string[]): Promise<void> {
  setCount(app, String(n));
  buttonByText(app, 'Entrer les noms').click();
  buttonByText(app, 'Commencer la partie').click();

  for (let i = 0; i < n; i++) {
    buttonByText(app, `Je suis Joueur ${i + 1}, rentrer mon rôle`).click();
    clickStartingWith(app, roles[i]!).click();
    confirm(app);
  }
}

/**
 * Avance jusqu'à l'étape visée, en jouant les actions intermédiaires.
 * On s'arrête dès qu'elle s'affiche, sans jouer sa propre action.
 */
function advanceTo(app: HTMLElement, until: string): void {
  for (let i = 0; i < 14; i++) {
    vi.advanceTimersByTime(5000);
    if (app.textContent?.includes(until)) return;
    const picker = app.querySelector('.picker button') as HTMLButtonElement | null;
    if (picker) {
      picker.click();
      confirm(app);
    }
  }
}

/**
 * Avance par pas courts et joue ce qui est attendu. Un seul minuteur pend a
 * la fois, donc aucune etape ne peut etre sautee.
 */
function playPending(app: HTMLElement): void {
  if (app.querySelector('.modal button')) { confirm(app); return; }

  const pair = tryStartingWith(app, 'Confirmer les amoureux');
  if (pair) { pair.click(); confirm(app); return; }

  const stop = tryStartingWith(app, 'S’arrêter');
  if (stop) { stop.click(); return; }

  const buttons = [...app.querySelectorAll('.picker button')] as HTMLButtonElement[];
  const next = buttons.find((b) => !b.className.includes('primary'));
  if (!next) return;
  next.click();
  if (app.querySelector('.modal button')) confirm(app);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('reproduction du bug « le nombre revient à 9 »', () => {
  it('conserve 12 joueurs saisis après « Entrer les noms »', async () => {
    const app = await mount();
    setCount(app, '12');
    buttonByText(app, 'Entrer les noms').click();

    expect(app.querySelectorAll('.screen input')).toHaveLength(12);
  });

  it('affiche une erreur visible quand le nombre est hors plage', async () => {
    const app = await mount();
    setCount(app, '40');
    buttonByText(app, 'Entrer les noms').click();

    expect(app.querySelector('.form-error')?.textContent).toContain('joueurs');
    expect(app.querySelectorAll('.screen input')).toHaveLength(1);
  });

  it('conserve la saisie hors plage au lieu de la remplacer par 9', async () => {
    const app = await mount();
    setCount(app, '40');
    buttonByText(app, 'Entrer les noms').click();
    expect(countField(app).value).toBe('40');
  });

  it('accepte la borne haute de la boîte, 28 blasons', async () => {
    const app = await mount();
    setCount(app, '28');
    buttonByText(app, 'Entrer les noms').click();
    expect(app.querySelectorAll('.screen input')).toHaveLength(MAX_PLAYERS);
  });

  it('accepte la borne basse, 3 joueurs', async () => {
    const app = await mount();
    setCount(app, '3');
    buttonByText(app, 'Entrer les noms').click();
    expect(app.querySelectorAll('.screen input')).toHaveLength(MIN_PLAYERS);
  });
});

describe('lecture stricte du nombre de joueurs', () => {
  it('accepte les entiers dans la plage', () => {
    expect(parsePlayerCount('9')).toBe(9);
    expect(parsePlayerCount('3')).toBe(3);
    expect(parsePlayerCount('28')).toBe(28);
  });

  it('rejette tout ce qui nest pas un entier simple', () => {
    for (const raw of ['', '  ', '9.5', '0x9', '1e2', 'abc', '29', '2', '-1', '1e21', '+9']) {
      expect(parsePlayerCount(raw), raw).toBeNull();
    }
  });
});

describe('un seul mode, le compteur maître du jeu', () => {
  it('ne propose aucun choix de mode', async () => {
    const app = await mount();
    expect(app.textContent).not.toContain('meneur, pas a pas');
    expect(app.textContent).not.toContain('tout seul');
  });

  it('ouvre directement sur le nombre de joueurs', async () => {
    const app = await mount();
    expect(app.querySelector('.title')?.textContent).toContain('Compteur Loup-Garou');
    expect(countField(app)).toBeTruthy();
  });
});

describe('les joueurs rentrent leur rôle à la main', () => {
  it('demande à chaque joueur de prendre le téléphone', async () => {
    const app = await mount();
    setCount(app, '4');
    buttonByText(app, 'Entrer les noms').click();
    buttonByText(app, 'Commencer la partie').click();

    expect(app.textContent).toContain('Joueur 1');
    expect(app.textContent).toContain('1 / 4');
  });

  it("ne passe au joueur suivant qu'après confirmation", async () => {
    const app = await mount();
    await toFirstNight(app, 3, ['Loup-Garou', 'Voyante', 'Simple Villageois']);

    expect(app.querySelector('.title')?.textContent).toContain('Nuit 1');
  });

  it("fait disparaître un rôle unique dès qu'il est pris", async () => {
    const app = await mount();
    setCount(app, '3');
    buttonByText(app, 'Entrer les noms').click();
    buttonByText(app, 'Commencer la partie').click();

    buttonByText(app, 'Je suis Joueur 1, rentrer mon rôle').click();
    clickStartingWith(app, 'Voyante').click();
    confirm(app);

    buttonByText(app, 'Je suis Joueur 2, rentrer mon rôle').click();
    const labels = [...app.querySelectorAll('.picker button')].map((b) => b.textContent);
    expect(labels.some((t) => (t ?? '').startsWith('Voyante'))).toBe(false);
  });

  it('affiche le stock restant de chaque blason', async () => {
    const app = await mount();
    setCount(app, '3');
    buttonByText(app, 'Entrer les noms').click();
    buttonByText(app, 'Commencer la partie').click();
    buttonByText(app, 'Je suis Joueur 1, rentrer mon rôle').click();

    const labels = [...app.querySelectorAll('.picker button')].map((b) => b.textContent);
    expect(labels.some((t) => (t ?? '').startsWith('Loup-Garou (5)'))).toBe(true);
    expect(labels.some((t) => (t ?? '').startsWith('Simple Villageois (8)'))).toBe(true);
  });
});

describe('la nuit se déroule étape par étape', () => {
  const FOUR = ['Loup-Garou', 'Voyante', 'Simple Villageois', 'Simple Villageois'];

  it("ouvre sur le village qui s'endort", async () => {
    const app = await mount();
    await toFirstNight(app, 4, FOUR);

    expect(app.textContent).toContain('endort');
  });

  it("passe à l'étape suivante après le délai, sans clic", async () => {
    const app = await mount();
    await toFirstNight(app, 4, FOUR);

    vi.advanceTimersByTime(3000);
    expect(app.textContent).toContain('se réveille');
  });

  it("ne saute pas d'étape avant son délai", async () => {
    const app = await mount();
    await toFirstNight(app, 4, FOUR);

    vi.advanceTimersByTime(1000);
    expect(app.textContent).toContain('endort');
  });

  it("montre les joueurs avec les cartes cachées pendant l'enquête", async () => {
    const app = await mount();
    await toFirstNight(app, 4, FOUR);
    vi.advanceTimersByTime(3000);

    // Avancer jusqu'à la Voyante.
    for (let i = 0; i < 6 && !app.textContent?.includes('Voyante se réveille'); i++) {
      vi.advanceTimersByTime(5000);
    }
    expect(app.textContent).toContain('Voyante');
    expect(app.querySelectorAll('.picker button').length).toBeGreaterThan(0);
  });

  it('laisse la Voyante taper un joueur et lui montre sa carte', async () => {
    const app = await mount();
    await toFirstNight(app, 4, FOUR);
    for (let i = 0; i < 8 && !app.textContent?.includes('Voyante'); i++) {
      vi.advanceTimersByTime(5000);
    }

    clickStartingWith(app, 'Joueur 1').click();
    confirm(app);

    expect(app.querySelector('.role-name')?.textContent).toBeTruthy();
  });

  it('demande une confirmation avant chaque action', async () => {
    const app = await mount();
    await toFirstNight(app, 4, FOUR);
    vi.advanceTimersByTime(3000);

    for (let i = 0; i < 8 && !app.textContent?.includes('Loups-Garous se réveillent'); i++) {
      vi.advanceTimersByTime(5000);
    }

    clickStartingWith(app, 'Joueur 2').click();
    expect(app.querySelector('.modal')?.textContent).toContain('Confirmer');
    confirm(app);
    expect(app.querySelector('.modal')).toBeNull();
  });
});

describe("les loups designent une victime chaque nuit", () => {
  /**
   * Avance jusqu'a une étape donnee. Une étape avec une action attend le geste
   * des joueurs : il faut la jouer pour que la sequence continue.
   */

  it("note la victime des loups des la premiere nuit", async () => {
    const app = await mount();
    await toFirstNight(app, 4, ['Loup-Garou', 'Voyante', 'Simple Villageois', 'Simple Villageois']);
    advanceTo(app, 'Loups-Garous se réveillent');
    clickStartingWith(app, 'Joueur 1').click();
    confirm(app);

    const saved = JSON.parse(window.localStorage.getItem('loup-garou-meneur:partie:v1') ?? 'null');
    expect(saved?.night?.wolfTarget).toBeTruthy();
  });

  it("note la victime des loups aussi la deuxieme nuit", async () => {
    // Une partie deja jouee jusqu'a la seconde nuit.
    let game: Game = createGame(['A', 'B', 'C', 'D', 'E', 'F'], 5, [
      'loup-garou', 'loup-garou', 'voyante', 'simple-villageois', 'simple-villageois', 'simple-villageois',
    ]);
    const prey = game.players.find((p) => p.role !== 'loup-garou')!;
    game = { ...game, night: { ...game.night, wolfTarget: prey.name } };
    game = resolveNight(game);
    const alive = game.players.filter((p) => p.alive);
    const votes: Record<string, string> = {};
    for (const voter of alive) votes[voter.name] = alive[0]!.name;
    game = resolveVote(game, votes);
    const winner = checkVictory(game);
    if (!winner) game = startNextNight(game);
    expect(game.night.number).toBe(2);

    saveGame(game);
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    const mod = await import('../src/ui/app');
    mod.start();
    const app = document.querySelector('#app') as HTMLElement;

    buttonByText(app, 'Reprendre la partie').click();
    advanceTo(app, 'Loups-Garous se réveillent');

    const victim = app.querySelector('.picker button') as HTMLButtonElement;
    victim.click();
    confirm(app);

    const saved = JSON.parse(window.localStorage.getItem('loup-garou-meneur:partie:v1') ?? 'null');
    expect(saved?.night?.wolfTarget).toBeTruthy();
    expect(saved?.night?.number).toBe(2);
  });
});

describe("robustesse de l'écran d'accueil", () => {
  it("reste sur l'accueil pour une saisie illisible, avec un message", async () => {
    const app = await mount();
    setCount(app, 'beurk');
    buttonByText(app, 'Entrer les noms').click();

    expect(app.querySelector('.form-error')?.textContent).toBeTruthy();
    expect(app.querySelectorAll('.screen input')).toHaveLength(1);
  });

  it('ne plante pas sur une partie enregistrée corrompue', async () => {
    window.localStorage.setItem('loup-garou-meneur:partie:v1', '{"players":"nope"}');
    const app = await mount();
    expect(app.querySelector('.title')?.textContent).toBeTruthy();
  });

  it("écrit les noms sans interpréter de balise", async () => {
    const app = await mount();
    setCount(app, '4');
    buttonByText(app, 'Entrer les noms').click();
    const input = app.querySelectorAll('.screen input')[0] as HTMLInputElement;
    input.value = '<img src=x onerror=alert(1)>';
    buttonByText(app, 'Commencer la partie').click();

    expect(app.querySelectorAll('img')).toHaveLength(0);
    expect(app.querySelector('.title')?.textContent).toBeTruthy();
  });
});
describe('le compteur déroule la séquence officielle', () => {
  // Rôles écrits comme le propose le compteur, dans l’ordre de la boîte.
  const RICH = [
    'Loup-Garou', 'Loup-Garou', 'Loup-Garou', 'Petite Fille', 'Voyante', 'Sorcière',
    'Cupidon', 'Montreur d’Ours', 'Juge Bègue', 'Comédien', 'Singe Savant', 'Colosse',
    'Simple Villageois', 'Simple Villageois',
  ];

  // Les répliques du livret, dans l’ordre où le compteur les dit.
  const LIVRET = [
    'Le village s’endort',
    'Cupidon se réveille',
    'Le Colosse lève la main',
    'Le Montreur d’Ours lève la main',
    'Le Juge Bègue montre son signe',
    'Le Comédien se réveille',
    'Le Singe Savant se réveille',
    'La Voyante se réveille',
    'Les Loups-Garous se réveillent',
    'La Petite Fille entrouvre les yeux',
    'La Sorcière se réveille',
    'Le village s’éveille',
  ];


  it('dit les étapes dans l’ordre du livret', async () => {
    const app = await mount();
    await toFirstNight(app, 14, RICH);

    // On relève chaque réplique dans l’ordre où elle passe à l’écran.
    const said: string[] = [];
    let last = -1;
    for (let i = 0; i < 600; i++) {
      // On avance d'abord, puis on relit l'ecran, puis on joue l'action
      // suivante. Dans l'autre ordre, la replique est effacee par la ligne de
      // coucher avant d'avoir ete relevée.
      vi.advanceTimersByTime(500);
      const text = app.textContent ?? '';
      const hit = LIVRET.findIndex((label, at) => at > last && text.includes(label));
      if (hit >= 0) {
        said.push(LIVRET[hit]!);
        last = hit;
      }
      if (text.includes('Le village vote') || text.includes('Fin de la partie')) break;
      playPending(app);
    }

    // Lordre est garanti : chaque réplique est cherchée après la précédente.
    // Une étape peut manquer si son pouvoir est déjà pris (le Comédien peut
    // incarner le blason du Singe Savant, qui ne se réveille donc pas).
    expect(said.length).toBeGreaterThanOrEqual(6);
    expect(said.slice(0, 6)).toEqual(LIVRET.slice(0, 6));
    expect(said).toContain('La Sorcière se réveille');
  });
});

/* ------------------------------------------------ les rôles se couchent */

/** Installe un synthétiseur factice et renvoie tout ce qui a été prononcé. */
function installSpeech(): string[] {
  const spoken: string[] = [];
  const w = window as unknown as Record<string, unknown>;
  w.speechSynthesis = {
    getVoices: () => [],
    speak: (u: { text: string }) => { spoken.push(u.text); },
    cancel: () => {},
  };
  w.SpeechSynthesisUtterance = class {
    text: string;
    lang = 'fr-FR';
    rate = 1;
    pitch = 1;
    voice = null;
    constructor(text: string) { this.text = text; }
  };
  return spoken;
}

describe('les rôles se couchent entre deux réveils', () => {
  it('dit que la Voyante se rendort avant le réveil des Loups', async () => {
    const app = await mount();
    await toFirstNight(app, 3, ['Voyante', 'Loup-Garou', 'Simple Villageois']);
    advanceTo(app, 'La Voyante se réveille');

    // La Voyante tape un joueur et confirme.
    const picker = app.querySelector('.picker button') as HTMLButtonElement;
    picker.click();
    confirm(app);

    expect(app.textContent ?? '').toContain('se rendort');

    // On laisse le délai passer : les Loups se réveillent alors.
    for (let i = 0; i < 12 && !(app.textContent ?? '').includes('Les Loups-Garous'); i++) {
      vi.advanceTimersByTime(1000);
    }
    expect(app.textContent ?? '').toContain('Les Loups-Garous se réveillent');
    // L'écran ne montre plus la Voyante éveillée.
    expect(app.textContent ?? '').not.toContain('La Voyante se réveille');
  });

  it('ne redit pas la même annonce quand le joueur tape', async () => {
    const spoken = installSpeech();
    const app = await mount();
    await toFirstNight(app, 3, ['Voyante', 'Loup-Garou', 'Simple Villageois']);
    advanceTo(app, 'La Voyante se réveille');

    const before = spoken.filter((t) => t.includes('La Voyante se réveille')).length;
    expect(before).toBe(1);

    // Le joueur tape plusieurs fois : la réplique ne doit pas repartir.
    for (let i = 0; i < 4; i++) {
      const picker = app.querySelector('.picker button') as HTMLButtonElement | null;
      if (picker) { picker.click(); }
      vi.advanceTimersByTime(200);
    }
    const after = spoken.filter((t) => t.includes('La Voyante se réveille')).length;
    expect(after).toBe(1);
  });
});

/* ------------------------------------------------- carte du rôle affichée */

describe('la carte du rôle est affichée', () => {
  it('montre la carte quand la Voyante voit un joueur', async () => {
    const app = await mount();
    await toFirstNight(app, 3, ['Voyante', 'Loup-Garou', 'Simple Villageois']);
    advanceTo(app, 'La Voyante se réveille');

    // On tape le deuxieme joueur : la Voyante voit la carte d'un autre.
    const buttons = [...app.querySelectorAll('.picker button')] as HTMLButtonElement[];
    buttons[1]!.click();
    confirm(app);

    const card = app.querySelector('.role-card');
    expect(card).toBeTruthy();
    expect(card?.querySelector('.role-art')).toBeTruthy();
    expect(card?.querySelector('.role-name')?.textContent).toContain('Loup-Garou');
  });

  it('montre la carte du rôle touché avant de le confirmer', async () => {
    const app = await mount();
    setCount(app, '3');
    buttonByText(app, 'Entrer les noms').click();
    buttonByText(app, 'Commencer la partie').click();
    buttonByText(app, 'Je suis Joueur 1, rentrer mon rôle').click();

    // Rien avant de toucher un rôle.
    expect(app.querySelector('.role-card')).toBeNull();

    const first = app.querySelector('.picker button') as HTMLButtonElement;
    first.click();

    // La carte apparait, avec le pouvoir ecrit dessous.
    expect(app.querySelector('.role-card .role-art')).toBeTruthy();
    expect(app.querySelector('.blurb')?.textContent).toBeTruthy();
  });
});

/* ------------------------------------------------ vote à main levée */

describe('le vote se règle à main levée', () => {
  /** Déroule la nuit jusqu'au jour. */
  async function toDay(count: number, roles: string[]): Promise<HTMLElement> {
    const app = await mount();
    await toFirstNight(app, count, roles);
    for (let i = 0; i < 400; i++) {
      const text = app.textContent ?? '';
      if (text.includes('Le village vote') || text.includes('Fin de la partie')) return app;
      vi.advanceTimersByTime(500);
      playPending(app);
    }
    return app;
  }

  it('ne fait pas voter chaque joueur un par un', async () => {
    const app = await toDay(3, ['Loup-Garou', 'Simple Villageois', 'Simple Villageois']);
    expect(app.querySelector('.vote-row')).toBeNull();
    expect(app.querySelectorAll('.voters')).toHaveLength(0);
  });

  it('demande qui le village condamne, ou personne', async () => {
    const app = await toDay(3, ['Loup-Garou', 'Simple Villageois', 'Simple Villageois']);
    expect(app.querySelector('.vote-pick')).toBeTruthy();
    expect(buttonByText(app, 'Personne')).toBeTruthy();
    expect(buttonByText(app, 'Dépouiller')).toBeTruthy();
  });

  it('condamne celui que le compteur a désigné', async () => {
    const app = await toDay(3, ['Loup-Garou', 'Simple Villageois', 'Simple Villageois']);
    // On condamne le Loup-Garou : la nuit precedente l'a laisse vivant, et le
    // village l'elimine. C'est la preuve que le resultat note a la main porte.
    const pick = [...app.querySelectorAll('.vote-pick button')] as HTMLButtonElement[];
    pick[0]!.click();
    confirm(app);
    expect(app.textContent ?? '').toContain('Le village condamne');

    buttonByText(app, 'Dépouiller').click();
    confirm(app);
    expect(app.textContent ?? '').toContain('Plus aucun Loup-Garou');
  });
});
