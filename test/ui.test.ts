// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { parsePlayerCount } from '../src/ui/app';
import { MIN_PLAYERS, MAX_PLAYERS } from '../src/core/deal';

/**
 * Reproductions du bug signalé par le joueur : le nombre de joueurs saisi
 * revient à 9 quand on clique « Entrer les noms ».
 *
 * Deux causes se combinaient :
 *  1. le champ repartait de la valeur par défaut « 9 » à chaque rendu ;
 *  2. une saisie hors plage était rejetée en silence, sans message visible.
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

function countField(app: HTMLElement): HTMLInputElement {
  const found = app.querySelector('input');
  if (!found) throw new Error('Champ « Nombre de joueurs » introuvable');
  return found as HTMLInputElement;
}

describe('reproduction du bug « le nombre revient à 9 »', () => {
  it('conserve 12 joueurs saisis après « Entrer les noms »', async () => {
    const app = await mount();
    countField(app).value = '12';
    buttonByText(app, 'Entrer les noms').click();

    expect(app.querySelectorAll('.screen input')).toHaveLength(12);
  });

  it('affiche une erreur visible quand le nombre est hors plage', async () => {
    const app = await mount();
    countField(app).value = '2';
    buttonByText(app, 'Entrer les noms').click();

    expect(app.querySelector('.form-error')?.textContent).toContain('joueurs');
    expect(app.querySelectorAll('.screen input')).toHaveLength(1);
  });

  it('conserve la saisie hors plage au lieu de la remplacer par 9', async () => {
    const app = await mount();
    const field = countField(app);
    field.value = '40';
    buttonByText(app, 'Entrer les noms').click();

    expect(countField(app).value).toBe('40');
  });

  it('accepte la borne haute de la boîte, 28 blasons', async () => {
    const app = await mount();
    countField(app).value = String(MAX_PLAYERS);
    buttonByText(app, 'Entrer les noms').click();

    expect(app.querySelectorAll('.screen input')).toHaveLength(MAX_PLAYERS);
  });

  it('accepte la borne basse, 3 joueurs', async () => {
    const app = await mount();
    countField(app).value = String(MIN_PLAYERS);
    buttonByText(app, 'Entrer les noms').click();

    expect(app.querySelectorAll('.screen input')).toHaveLength(MIN_PLAYERS);
  });
});

describe('lecture stricte du nombre de joueurs', () => {
  it.each(['3', '9', '28', ' 12 ', '007'])('accepte %s', (raw) => {
    expect(parsePlayerCount(raw)).toBe(Number(raw.trim()));
  });

  it.each(['0', '1', '2', '29', '99', '1.5', '-5', '', '   ', 'abc', '9,5', '1e3', '1e308', '12\nabc', 'null', 'Infinity']) (
    'refuse %s',
    (raw) => {
      expect(parsePlayerCount(raw)).toBeNull();
    },
  );
});

describe('mode autonome du compteur', () => {
  /** Mène la partie jusqu'à la première nuit, sans meneur humain. */
  async function toFirstNight(count: number): Promise<HTMLElement> {
    const app = await mount();
    countField(app).value = String(count);
    buttonByText(app, 'Entrer les noms').click();
    buttonByText(app, 'Distribuer les blasons').click();

    for (let i = 0; i < count; i++) {
      buttonByText(app, `Je suis Joueur ${i + 1}, révéler mon blason`).click();
      buttonByText(app, 'C’est dit, masquer l’écran').click();
    }
    return app;
  }

  it('joue la nuit tout seul, sans aucun clic de meneur', async () => {
    const app = await toFirstNight(9);

    // On arrive sur la nuit : le compteur l'a déjà résolue au rendu.
    expect(app.textContent).toContain('Nuit 1');
    expect(app.textContent).toContain('Le village s’endort');

    buttonByText(app, 'Le village vote').click();
    expect(app.textContent).toContain('Jour 1');
  });

  it('ne rejoue pas la nuit à chaque rendu', async () => {
    const app = await toFirstNight(9);
    const first = app.querySelector('.steps')!.textContent;

    buttonByText(app, 'Redire la nuit').click();
    expect(app.querySelector('.steps')!.textContent).toBe(first);
  });

  it('laisse le choix « un meneur, pas à pas » intact', async () => {
    const app = await mount();
    buttonByText(app, 'Un meneur, pas à pas').click();
    countField(app).value = '9';
    buttonByText(app, 'Entrer les noms').click();

    expect(app.querySelectorAll('.screen input')).toHaveLength(9);
  });
});

describe('robustesse de lÉcran daccueil', () => {
  it('reste sur laccueil pour une saisie illisible, avec un message', async () => {
    const app = await mount();
    countField(app).value = 'abc';
    buttonByText(app, 'Entrer les noms').click();

    expect(app.querySelector('.form-error')?.textContent).toContain('entier');
    expect(app.querySelectorAll('.screen input')).toHaveLength(1);
  });

  it('ne plante pas sur une partie enregistrée corrompue', async () => {
    window.localStorage.setItem('loup-garou-meneur:partie:v1', '{"players":"pas-un-tableau"}');
    const app = await mount();
    expect(app.querySelectorAll('.screen input')).toHaveLength(1);
  });

  it('écrit les noms sans interpréter de balise', async () => {
    const app = await mount();
    countField(app).value = '3';
    buttonByText(app, 'Entrer les noms').click();

    const nameInputs = [...app.querySelectorAll('.screen input')] as HTMLInputElement[];
    nameInputs[0]!.value = '<img src=x onerror=alert(1)>';
    buttonByText(app, 'Distribuer les blasons').click();

    expect(document.querySelectorAll('img')).toHaveLength(0);
    expect(document.body.textContent).toContain('alert(1)');
  });
});