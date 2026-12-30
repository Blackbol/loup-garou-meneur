// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parsePlayerCount } from '../src/ui/app';
import { loadSpeechSettings } from '../src/speech';
import { MIN_PLAYERS, MAX_PLAYERS } from '../src/core/deal';
import { createGame, resolveNight, condemnPlayer, startNextNight, checkVictory } from '../src/core/engine';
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
 * la fois, donc aucune etape ne peut être sautée.
 */
function playPending(app: HTMLElement): void {
  if (app.querySelector('.modal button')) { confirm(app); return; }

  const pair = tryStartingWith(app, 'Confirmer les amoureux');
  if (pair) { pair.click(); confirm(app); return; }

  // La Sorcière a trois boutons d'action, pas de grille : sans ce passage, la
  // nuit se figeait sur son réveil.
  const pass = tryStartingWith(app, 'Passer la Sorcière');
  if (pass) { pass.click(); return; }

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
   * Avance jusqu’à une étape donnee. Une étape avec une action attend le geste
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

  it("note la victime des loups aussi la deuxième nuit", async () => {
    // Une partie déjà jouée jusqu’à la seconde nuit.
    let game: Game = createGame(['A', 'B', 'C', 'D', 'E', 'F'], 5, [
      'loup-garou', 'loup-garou', 'voyante', 'simple-villageois', 'simple-villageois', 'simple-villageois',
    ]);
    const prey = game.players.find((p) => p.role !== 'loup-garou')!;
    game = { ...game, night: { ...game.night, wolfTarget: prey.name } };
    game = resolveNight(game);
    const alive = game.players.filter((p) => p.alive);
    // Le village condamne le premier joueur vivant ; il ne se dénonce pas.
    game = condemnPlayer(game, alive[0]!.name);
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
      // On avance d'abord, puis on relit l’écran, puis on joue l'action
      // suivante. Dans l'autre ordre, la réplique est effacee par la ligne de
      // coucher avant d'avoir été relevée.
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

    // On tape le deuxième joueur : la Voyante voit la carte d'un autre.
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
  /**
   * Le compteur tape le joueur que le village condamne, puis confirme.
   * C'est le meneur qui voit les doigts levés ; le téléphone ne compte rien.
   */
  function designate(app: HTMLElement, name: string): void {
    buttonByText(app, name).click();
    confirm(app);
  }

  /** Le village se partage : le meneur le déclare, puis choisit les ex æquo. */
  function declareSplit(app: HTMLElement, names: string[]): void {
    buttonByText(app, 'Le village s’est partagé').click();
    for (const n of names) buttonByText(app, n).click();
    buttonByText(app, 'Valider l’égalité').click();
    confirm(app);
  }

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

  /**
   * Déroule la nuit en désignant la victime des Loups-Garous. Le tirage du
   * jeu est aveugle : sans cette cible imposée, le Marionnettiste n'est jamais
   * attaqué et son pouvoir ne se montre pas.
   */
  async function toDayTargeting(app: HTMLElement, target: string): Promise<HTMLElement> {
    for (let i = 0; i < 400; i++) {
      vi.advanceTimersByTime(500);
      const text = app.textContent ?? '';
      if (text.includes('Le village vote') || text.includes('Fin de la partie')) return app;

      // Sur l'étape des Loups, on impose la victime au lieu de laisser le
      // pilote tirer au sort. Sans ça, la marionnette n'est jamais touchée.
      if (text.includes('Les Loups-Garous se réveillent')) {
        const picker = [...app.querySelectorAll('.picker button')] as HTMLButtonElement[];
        const victim = picker.find((b) => b.textContent === target);
        if (victim) {
          victim.click();
          confirm(app);
          continue;
        }
      }
      playPending(app);
    }
    return app;
  }

  it('le Marionnettiste survit a la nuit, sa marionnette prend le coup', async () => {
    const app = await mount();
    await toFirstNight(app, 4, ['Loup-Garou', 'Loup-Garou', 'Simple Villageois', 'Marionnettiste']);
    const day = await toDayTargeting(app, 'Joueur 4');
    expect(day.textContent).toContain('Marionnettiste');
    expect(day.textContent).toContain('marionnette');
  });

  it('l’Idiot du Village est gracié, il garde son blason mais perd son vote', async () => {
    // Huit joueurs, deux Loups : éliminer un Villageois ne gagne pas la partie,
    // et la suite peut donc être lue.
    const day = await toDay(8, ['Loup-Garou', 'Loup-Garou', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois', 'Idiot du Village']);
    designate(day, 'Joueur 8');

    for (let i = 0; i < 400; i++) {
      const text = day.textContent ?? '';
      if (text.includes('Le village vote')) break;
      vi.advanceTimersByTime(500);
      playPending(day);
    }
    expect(day.textContent).toContain('Idiot du Village');
    expect(day.textContent).toContain('ne vote plus');
  });

  it('le Bouc Émissaire se sacrifie quand le village se partage', async () => {
    const spoken = installSpeech();
    const day = await toDay(8, ['Loup-Garou', 'Loup-Garou', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois', 'Bouc Émissaire']);
    // Le village se partage : le Bouc Émissaire prend le coup à la place.
    declareSplit(day, ['Joueur 3', 'Joueur 4']);

    // Le texte de fin de vote est transitoire : la journée passe à la nuit.
    // On lit donc ce qui a été dit, pas ce qui reste à l’écran.
    const said = spoken.join(' ');
    expect(said).toMatch(/Bouc Émissaire/);
    expect(said).toMatch(/se sacrifie/);

    for (let i = 0; i < 400; i++) {
      const text = day.textContent ?? '';
      if (text.includes('Le village vote')) break;
      vi.advanceTimersByTime(500);
      playPending(day);
    }
    // Le Bouc est mort : son blason apparaît parmi les morts du jour suivant.
    expect(day.textContent).toContain('Bouc Émissaire');
  });

  it('la Servante Dévouée endosse le blason du condamné', async () => {
    // On impose la victime des Loups : un Villageois sans pouvoir, pour que la
    // Voyante reste vivante au vote. La nuit tirée au sort pouvait tuer la
    // cible du test et faire disparaître le bouton.
    const app = await mount();
    await toFirstNight(app, 8, ['Loup-Garou', 'Loup-Garou', 'Voyante', 'Sorcière', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois', 'Servante Dévouée']);
    const day = await toDayTargeting(app, 'Joueur 5');

    // Le village condamne la Voyante : la Servante propose son blason.
    designate(day, 'Joueur 3');
    expect(day.textContent).toContain('endosse-t-il le blason de Joueur 3');
    confirm(day);
  });

  it('ne fait pas voter chaque joueur un par un', async () => {
    const app = await toDay(3, ['Loup-Garou', 'Simple Villageois', 'Simple Villageois']);
    expect(app.querySelector('.vote-row')).toBeNull();
    expect(app.querySelectorAll('.voters')).toHaveLength(0);
  });

  it('ne propose pas de voter « personne »', async () => {
    const app = await toDay(3, ['Loup-Garou', 'Simple Villageois', 'Simple Villageois']);
    expect(app.querySelector('.vote-pick')).toBeTruthy();
    // Au livret, chaque joueur pointe un joueur. Il n'y a pas d'abstention :
    // un village partagé se déclare, il ne s'abstient pas.
    const names = [...app.querySelectorAll('.vote-pick button')].map((b) => b.textContent);
    expect(names).not.toContain('Personne');
    // Les candidats sont les joueurs vivants, nommés, jamais « personne ».
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((n) => /^Joueur \d+$/.test(n ?? ''))).toBe(true);
    expect(buttonByText(app, 'Le village s’est partagé')).toBeTruthy();
  });

  it('condamne celui que le compteur a désigné', async () => {
    const app = await toDay(3, ['Loup-Garou', 'Simple Villageois', 'Simple Villageois']);
    // Le compteur tape le premier joueur vivant : la nuit précédente l'a
    // laissé vivant, et le village l'élimine.
    const pick = [...app.querySelectorAll('.vote-pick button')] as HTMLButtonElement[];
    designate(app, pick[0]!.textContent!);
    expect(app.textContent ?? '').toContain('Plus aucun Loup-Garou');
  });

  it('dit la fin du vote, qui manquait', async () => {
    const spoken = installSpeech();
    const app = await mount();
    await toFirstNight(app, 6, ['Loup-Garou', 'Loup-Garou', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois']);
    const day = await toDayTargeting(app, 'Joueur 6');

    designate(day, 'Joueur 3');

    // La réplique de fin de vote est dite une fois, puis la nuit reprend.
    expect(spoken.join(' ')).toMatch(/éliminé par le village/);
    expect(spoken.join(' ')).toMatch(/révèle son blason/);
  });

  it('un village partagé ouvre un deuxième vote, sans débat', async () => {
    const app = await toDay(4, ['Loup-Garou', 'Simple Villageois', 'Simple Villageois', 'Simple Villageois']);
    // Les deux premiers survivants : le meneur déclare le partage au livret.
    const first = [...app.querySelectorAll('.vote-pick button')] as HTMLButtonElement[];
    declareSplit(app, [first[0]!.textContent!, first[1]!.textContent!]);

    // Les candidats sont les ex æquo seulement, et le tour est annoncé sans débat.
    expect(app.textContent ?? '').toContain('Deuxième vote, sans débat');
    const second = [...app.querySelectorAll('.vote-pick button')] as HTMLButtonElement[];
    expect(second.map((b) => b.textContent)).toEqual([first[0]!.textContent, first[1]!.textContent]);
  });
});

describe('la popup montre la carte du rôle', () => {
  it('affiche le blason dans la confirmation du rôle', async () => {
    const app = await mount();
    setCount(app, '3');
    buttonByText(app, 'Entrer les noms').click();
    buttonByText(app, 'Commencer la partie').click();
    buttonByText(app, 'Je suis Joueur 1, rentrer mon rôle').click();

    const first = app.querySelector('.picker button') as HTMLButtonElement;
    first.click();
    // La confirmation est ouverte : elle doit porter la carte, pas seulement
    // le nom ecrit.
    const modal = app.querySelector('.modal');
    expect(modal).toBeTruthy();
    expect(modal?.querySelector('.role-art')).toBeTruthy();
    expect(modal?.querySelector('.role-name')?.textContent).toBeTruthy();
  });

  it('ne montre aucune carte dans une confirmation sans rôle', async () => {
    const app = await mount();
    await toFirstNight(app, 3, ['Loup-Garou', 'Simple Villageois', 'Simple Villageois']);
    // Confirmer les amoureux n'a pas de blason a montrer.
    const pair = tryStartingWith(app, 'Confirmer les amoureux');
    if (!pair) return;
    pair.click();
    expect(app.querySelector('.modal .role-art')).toBeNull();
  });
});

/* ------------------------------------------------ parties entieres au doigt */

describe('des parties entieres jouees dans l interface', () => {
  /** Generateur reproductible, pour rejouer une partie au besoin. */
  function rng(seed: number) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 2 ** 32;
    };
  }

  /** Le compteur a-t-il affiche un message d'erreur qui dit quelque chose ? */
  function refused(app: HTMLElement): boolean {
    return (app.querySelector('.form-error')?.textContent ?? '').trim().length > 0;
  }

  /**
   * Joue ce qui est attendu, au hasard. Le jour n'a pas de .picker : le vote
   * porte .vote-pick, puis vient le depouillement. Sans le drapeau, le pilote
   * relancerait le vote a l'infini sans jamais depouiller.
   *
   * Cupidon demande deux amoureux : on ne retape jamais un joueur déjà pris,
   * sinon le pilote selectionne et deselectionne le même sans fin.
   */
  function playRandom(app: HTMLElement, rand: () => number, voted: boolean): boolean {
    if (app.querySelector('.modal button')) { confirm(app); return voted; }

    const strip = tryStartingWith(app, 'Dépouiller');
    if (strip && voted) { strip.click(); confirm(app); return false; }

    // Cupidon : la grille plafonne a deux amoureux, donc le bouton de
    // confirmation apparait avant que toute la grille soit saturee. Il se
    // prend avant les blasons, sinon le pilote tape un troisieme joueur sans
    // effet et reboucle a l'infini.
    const pair = tryStartingWith(app, 'Confirmer les amoureux');
    if (pair) { pair.click(); confirm(app); return voted; }

    // La Sorcière n'a que des boutons d'action, pas de grille : sans elle le
    // pilote restait figé sur son réveil, nuit 1 pour toujours.
    const pass = tryStartingWith(app, 'Passer la Sorcière');
    if (pass) { pass.click(); return voted; }

    const pool = [...app.querySelectorAll('.picker button, .vote-pick button')] as HTMLButtonElement[];
    if (pool.length > 0) {
      // Les déjà choisis portent la classe primary : on ne les retape pas.
      const free = pool.filter((b) => !b.className.includes('primary'));
      const target = free.length > 0 ? free[Math.floor(rand() * free.length)]! : pool[0]!;
      target.click();
      if (app.querySelector('.modal button')) confirm(app);
      return app.querySelectorAll('.vote-pick button').length > 0;
    }

    const stop = tryStartingWith(app, 'S’arrêter');
    if (stop) { stop.click(); return voted; }

    return voted;
  }

  it('une partie de 6 joueurs se termine sans erreur', async () => {
    for (let seed = 1; seed <= 6; seed++) {
      const rand = rng(seed * 977);
      const app = await mount();
      setCount(app, '6');
      buttonByText(app, 'Entrer les noms').click();
      buttonByText(app, 'Commencer la partie').click();

      // Chaque joueur rentre un rôle au hasard. Si le compteur refuse la
      // table, on reessaie avec un autre blason : c'est ce que ferait un humain.
      for (let i = 0; i < 6; i++) {
        const entry = `Je suis Joueur ${i + 1}, rentrer mon rôle`;
        for (let attempt = 0; attempt < 30; attempt++) {
          buttonByText(app, entry).click();
          const options = [...app.querySelectorAll('.picker button')] as HTMLButtonElement[];
          // Le premier joueur est toujours un Loup : la table doit rester
          // jouable, comme la regle du livret l'exige.
          const wolf = options.find((b) => b.textContent?.startsWith('Loup-Garou'));
          const target = i === 0 && wolf ? wolf : options[Math.floor(rand() * options.length)]!;
          target.click();
          confirm(app);
          if (!refused(app)) break;
        }
        expect(refused(app), `graine ${seed} : table refusee`).toBe(false);
      }

      // On mene la partie : on tape au hasard, on confirme, on avance.
      let ended = false;
      let voted = false;
      for (let step = 0; step < 2500 && !ended; step++) {
        const text = app.textContent ?? '';
        if (text.includes('Fin de la partie')) { ended = true; break; }
        vi.advanceTimersByTime(400);
        voted = playRandom(app, rand, voted);
      }
      expect(ended, `graine ${seed} : la partie ne se termine pas`).toBe(true);
    }
  });

  it('toute la plage de tables se mene jusqu au bout', async () => {
    // Un figeage d'interface ne se voit qu'en jouant vraiment : on mene des
    // parties entieres de 5, 9, 14 et 20 joueurs, blasons compris.
    const problems: string[] = [];
    for (const size of [5, 9, 14, 20]) {
      for (let seed = 1; seed <= 3; seed++) {
        const rand = rng(seed * 613 + size);
        const app = await mount();
        setCount(app, String(size));
        buttonByText(app, 'Entrer les noms').click();
        buttonByText(app, 'Commencer la partie').click();

        for (let i = 0; i < size; i++) {
          const entry = `Je suis Joueur ${i + 1}, rentrer mon rôle`;
          for (let attempt = 0; attempt < 30; attempt++) {
            buttonByText(app, entry).click();
            const options = [...app.querySelectorAll('.picker button')] as HTMLButtonElement[];
            const wolf = options.find((b) => b.textContent?.startsWith('Loup-Garou'));
            const target = i === 0 && wolf ? wolf : options[Math.floor(rand() * options.length)]!;
            target.click();
            confirm(app);
            if (!refused(app)) break;
          }
          if (refused(app)) { problems.push(`${size} joueurs, graine ${seed} : table refusee`); break; }
        }
        if (refused(app)) continue;

        let ended = false;
        let voted = false;
        for (let step = 0; step < 4000 && !ended; step++) {
          if ((app.textContent ?? '').includes('Fin de la partie')) { ended = true; break; }
          vi.advanceTimersByTime(400);
          voted = playRandom(app, rand, voted);
        }
        if (!ended) problems.push(`${size} joueurs, graine ${seed} : la partie ne se termine pas`);
      }
    }
    expect(problems, problems.slice(0, 4).join(' | ')).toEqual([]);
  });
});

describe('le compteur dit pourquoi une table ne peut pas démarrer', () => {
  it('refuse une table sans Loup-Garou et explique, sans figer', async () => {
    const app = await mount();
    setCount(app, '3');
    buttonByText(app, 'Entrer les noms').click();
    buttonByText(app, 'Commencer la partie').click();

    // Trois blasons poses à la main, sans aucun Loup-Garou : la partie ne peut
    // pas démarrer. Le compteur doit le dire au lieu de se figer.
    for (const role of ['Voyante', 'Cupidon', 'Chasseur']) {
      clickStartingWith(app, 'Je suis Joueur').click();
      clickStartingWith(app, role).click();
      confirm(app);
    }

    expect(app.querySelector('.form-error')?.textContent).toContain('Loup-Garou');
    // On n'est pas lance : toujours sur l’écran des blasons.
    expect(app.querySelector('.announce')).toBeNull();
  });

  it('lance la nuit dès que la table est jouable', async () => {
    const app = await mount();
    setCount(app, '3');
    buttonByText(app, 'Entrer les noms').click();
    buttonByText(app, 'Commencer la partie').click();

    for (const role of ['Loup-Garou', 'Voyante', 'Simple Villageois']) {
      clickStartingWith(app, 'Je suis Joueur').click();
      clickStartingWith(app, role).click();
      confirm(app);
    }

    // La table est jouable : la nuit tombe, aucun message d'erreur.
    expect(app.querySelector('.form-error')).toBeNull();
    expect(app.textContent ?? '').toContain('Nuit 1');
    expect(app.querySelector('.announce')?.textContent).toBeTruthy();
  });
});

describe('les réglages de la voix', () => {
  /** Le téléphone doit pouvoir parler, avec une liste de voix crédible. */
  function installVoices(list: Array<[string, string]>): string[] {
    const spoken: string[] = [];
    const w = window as unknown as Record<string, unknown>;
    w.speechSynthesis = {
      getVoices: () => list.map(([name, lang]) => ({
        name, lang, voiceURI: `${name}@${lang}`, default: false, localService: true,
      })),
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

  it('propose de choisir la voix, la vitesse et la parole', async () => {
    installVoices([['Amelie', 'fr-FR'], ['Google français', 'fr-FR'], ['English', 'en-US']]);
    const app = await mount();
    buttonByText(app, 'Réglages de la voix').click();

    expect(app.querySelector('.switch')).toBeTruthy();
    const options = [...app.querySelectorAll('select option')].map((o) => o.textContent);
    // Les voix françaises d'abord : c'est un jeu qui se parle en français.
    expect(options[0]).toContain('Amelie');
    expect(options.at(-1)).toContain('English');
    expect(app.querySelector('.range')).toBeTruthy();
  });

  it('coupe la parole quand le meneur le demande', async () => {
    installVoices([['Amelie', 'fr-FR']]);
    const app = await mount();
    buttonByText(app, 'Réglages de la voix').click();

    const box = app.querySelector('.switch .check') as HTMLInputElement;
    expect(box.checked).toBe(true);
    box.checked = false;
    box.dispatchEvent(new Event('change'));

    const raw = window.localStorage.getItem('loup-garou-meneur:voix:v1');
    expect(JSON.parse(raw ?? '{}').enabled).toBe(false);
  });

  it('garde le choix de voix entre deux ouvertures', async () => {
    installVoices([['Amelie', 'fr-FR'], ['Google français', 'fr-FR']]);
    const app = await mount();
    buttonByText(app, 'Réglages de la voix').click();

    const select = app.querySelector('select') as HTMLSelectElement;
    select.value = 'Google français@fr-FR';
    select.dispatchEvent(new Event('change'));

    // Le choix est écrit : il survivra au rechargement du téléphone.
    expect(loadSpeechSettings().voiceUri).toBe('Google français@fr-FR');
  });

  it('ne casse pas un stockage de voix illisible', async () => {
    installVoices([['Amelie', 'fr-FR']]);
    window.localStorage.setItem('loup-garou-meneur:voix:v1', '{pas-du-json');
    const app = await mount();
    buttonByText(app, 'Réglages de la voix').click();
    expect(app.querySelector('.switch')).toBeTruthy();
  });
});

describe('les blasons au choix du rôle', () => {
  it('montre le blason, pas seulement le nom', async () => {
    const app = await mount();
    setCount(app, '4');
    buttonByText(app, 'Entrer les noms').click();
    buttonByText(app, 'Commencer la partie').click();
    buttonByText(app, 'Je suis Joueur 1, rentrer mon rôle').click();

    const picks = [...app.querySelectorAll('.picker .pick-art')] as HTMLButtonElement[];
    expect(picks.length).toBeGreaterThan(1);
    // Chaque bouton porte une image : le joueur reconnaît le rôle d'un coup d'œil.
    for (const b of picks) {
      const img = b.querySelector('img');
      expect(img).toBeTruthy();
      expect((img as HTMLImageElement).src).toMatch(/roles\/[a-z-]+\.svg$/);
    }
    // Le nom reste lisible : l'image ne remplace pas le texte.
    expect(picks[0]!.textContent).toMatch(/\p{Lu}/u);
  });
});
