import { describe, it, expect } from 'vitest';
import type { Game, RoleId } from '../src/core/types';
import { ROLE_BY_ID, isWolf } from '../src/core/roles';
import {
  servantTakeRole,
  createGame,
  nightSteps,
  startNextNight,
  resolveNight,
  condemnPlayer,
  splitVote,
  jugeSecondVote,
  jugeCanSecondVote,
  checkVictory,
  setWolfTarget,
  monkeyInspect,
  witchHeal,
  witchPoison,
  motherTarget,
  colosseRetaliate,
  chasseurShot,
  setMonkeyUsed,
  killPlayer,
} from '../src/core/engine';

/** Distribution forcée : 8 joueurs, 3 Loups-Garou, majoritaire villageoise. */
const BASE: RoleId[] = [
  'loup-garou', 'loup-garou', 'loup-garou',
  'voyante', 'sorciere', 'cupidon', 'chasseur', 'simple-villageois',
];

function game(names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced: RoleId[] = BASE): Game {
  return createGame(names, 1, forced);
}

function roleOf(g: Game, name: string): RoleId {
  return g.players.find((p) => p.name === name)!.role;
}

describe('création de la partie', () => {
  it('distribue un blason à chaque joueur et garde les rôles secrets', () => {
    const g = game();
    expect(g.players).toHaveLength(8);
    expect(g.phase).toBe('reveal');
    for (const p of g.players) {
      expect(p.alive).toBe(true);
      expect(p.revealed).toBe(false);
    }
  });

  it('n’ouvre aucune information de victoire au départ', () => {
    expect(checkVictory(game())).toBeNull();
  });
});

/** Distribution riche : tous les personnages de la première nuit sont présents. */
const RICH: RoleId[] = [
  'loup-garou', 'loup-garou', 'loup-garou',
  'cupidon', 'colosse', 'montreur-d-ours', 'juge-beugle', 'voyante',
];

function richGame(): Game {
  return createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, RICH);
}

describe('ordre d’appel nocturne du livret', () => {
  it('commence la première nuit par Cupidon, Colosse, Montreur d’Ours et Juge Bègue', () => {
    expect(nightSteps(richGame()).slice(0, 4)).toEqual([
      'cupidon', 'colosse', 'montreur-d-ours', 'juge-beugle',
    ]);
  });

  it('enchaîne ensuite Comédien, Singe Savant, Voyante, Loups, Puissante Mère, Sorcière', () => {
    const withAll: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'comedien', 'singe-savant', 'voyante', 'sorciere', 'puissante-mere-des-loups',
    ];
    const g = createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, withAll);
    expect(nightSteps(g)).toEqual([
      'comedien', 'singe-savant', 'voyante', 'loups-garous', 'mere-des-loups', 'sorciere',
    ]);
  });

  it('saute les personnages absents de la partie', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'voyante', 'sorciere', 'chasseur', 'simple-villageois', 'simple-villageois',
    ];
    const g = game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced);
    const steps = nightSteps(g);
    expect(steps).not.toContain('cupidon');
    expect(steps).toContain('voyante');
    expect(steps).toContain('sorciere');
  });

  it('n’appelle la Puissante Mère des Loups que les deux premières nuits', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou', 'puissante-mere-des-loups',
      'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    let g = game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced);
    expect(g.night.number).toBe(1);
    expect(nightSteps(g)).toContain('mere-des-loups');

    g = startNextNight(resolveNight(g));
    expect(g.night.number).toBe(2);
    expect(nightSteps(g)).toContain('mere-des-loups');

    g = startNextNight(resolveNight(g));
    expect(g.night.number).toBe(3);
    expect(nightSteps(g)).not.toContain('mere-des-loups');
  });

  it('n’appelle le Singe Savant qu’une seule nuit', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'singe-savant', 'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    let g = game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced);
    expect(nightSteps(g)).toContain('singe-savant');

    // Le pouvoir est consommé quand le meneur le fait jouer.
    g = setMonkeyUsed(g);
    g = startNextNight(resolveNight(g));
    expect(nightSteps(g)).not.toContain('singe-savant');
  });

  it('laisse le Singe Savant au choix du meneur, sans le consommer', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'singe-savant', 'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const g = startNextNight(resolveNight(game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced)));
    expect(g.usedPowers).toHaveLength(0);
    expect(nightSteps(g)).toContain('singe-savant');
  });
});

describe('résolution de la nuit', () => {
  it('élimine la victime désignée par les Loups-Garous', () => {
    const g = setWolfTarget(game(), 'E');
    const g2 = resolveNight(g);
    expect(g2.players.find((p) => p.name === 'E')!.alive).toBe(false);
    expect(g2.day.nightVictims).toContain('E');
  });

  it('passe la nuit sans victime si les Loups n’ont désigné personne', () => {
    const g2 = resolveNight(game());
    expect(g2.day.nightVictims).toHaveLength(0);
    expect(g2.players.every((p) => p.alive)).toBe(true);
  });

  it('laisse la Sorcière sauver la victime', () => {
    const g = witchHeal(setWolfTarget(game(), 'E'));
    const g2 = resolveNight(g);
    expect(g2.players.find((p) => p.name === 'E')!.alive).toBe(true);
    expect(g2.night.healUsed).toBe(true);
  });

  it('empoisonne le joueur indiqué par la Sorcière', () => {
    const g = witchPoison(setWolfTarget(game(), 'E'), 'A');
    const g2 = resolveNight(g);
    expect(g2.players.find((p) => p.name === 'A')!.alive).toBe(false);
    expect(g2.night.poisonUsed).toBe(true);
  });

  it('fait perdre son pouvoir à la cible de la Puissante Mère des Loups', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou', 'puissante-mere-des-loups',
      'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const g = motherTarget(game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced), 'E');
    expect(roleOf(g, 'E')).toBe('voyante');
    expect(g.players.find((p) => p.name === 'E')!.effectiveRole).toBe('simple-villageois');
  });

  it('ne retire le pouvoir qu’aux Villageois dotés d’un pouvoir', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou', 'puissante-mere-des-loups',
      'voyante', 'simple-villageois', 'chasseur', 'simple-villageois',
    ];
    const g = motherTarget(game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced), 'F');
    expect(g.players.find((p) => p.name === 'F')!.effectiveRole).toBe('simple-villageois');
  });

  it('laisse le Colosse riposter et emporte un Loup-Garou avec lui', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'colosse', 'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const g = colosseRetaliate(setWolfTarget(game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced), 'D'), 'A');
    const g2 = resolveNight(g);
    expect(g2.players.find((p) => p.name === 'D')!.alive).toBe(false);
    expect(g2.players.find((p) => p.name === 'A')!.alive).toBe(false);
  });

  it('ne fait pas riposter le Colosse s’il survit', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'colosse', 'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const g = setWolfTarget(game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced), 'E');
    const g2 = resolveNight(g);
    expect(g2.players.find((p) => p.name === 'D')!.alive).toBe(true);
    expect(g2.players.filter((p) => !p.alive)).toHaveLength(1);
  });
});

describe('vote du village', () => {
  it('élimine le joueur que le village condamne', () => {
    const g = condemnPlayer(game(), 'E');
    expect(g.players.find((p) => p.name === 'E')!.alive).toBe(false);
    expect(g.day.votedOut).toBe('E');
  });

  // Le livret, page 18 : « En cas d'égalité, un deuxième vote a lieu sans
  // débat, uniquement contre les ex æquo. S'il y a une nouvelle égalité,
  // aucun des joueurs n'est éliminé. » Le vote désigne toujours un joueur :
  // il n'existe pas de vote pour « personne ». Le meneur voit les doigts se
  // répartir et le déclare ; l'écran restreint ensuite le vote aux ex æquo.
  const SPLIT = ['E', 'F'];

  it('un village partagé ouvre un second vote, sans débat', () => {
    const g = splitVote(game(), SPLIT);
    expect(g.day.tie).toBe(true);
    expect(g.day.exAequo.slice().sort()).toEqual(['E', 'F']);
    expect(g.day.voteDone).toBe(false);
    expect(g.day.round).toBe(2);
    // Personne n'est encore condamné : le deuxième vote décide.
    expect(g.players.every((p) => p.alive)).toBe(true);
  });

  it('le second vote tranche et condamne', () => {
    const g1 = splitVote(game(), SPLIT);
    const g2 = condemnPlayer(g1, 'E');
    expect(g2.day.votedOut).toBe('E');
    expect(g2.players.find((p) => p.name === 'E')!.alive).toBe(false);
    expect(g2.day.voteDone).toBe(true);
  });

  it('une nouvelle égalité ne retire personne', () => {
    const g1 = splitVote(game(), SPLIT);
    const g2 = splitVote(g1, ['E', 'F']);
    expect(g2.day.votedOut).toBeNull();
    expect(g2.day.voteDone).toBe(true);
    expect(g2.players.every((p) => p.alive)).toBe(true);
  });

  it('élimine le Bouc Émissaire à la place d’un deuxième vote', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'bouc-emissaire', 'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const g = game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced);
    const g2 = splitVote(g, ['E', 'F']);
    // D est le Bouc Émissaire : il se sacrifie quand le village est partagé.
    expect(g2.day.votedOut).toBe('D');
    expect(g2.players.find((p) => p.name === 'D')!.alive).toBe(false);
    // Le Bouc tranche : aucun deuxième vote ne s'ouvre derrière lui.
    expect(jugeCanSecondVote(g2)).toBe(false);
  });

  it('gracie l’Idiot du Village à sa première exécution', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'idiot-du-village', 'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const g = game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced);
    const g2 = condemnPlayer(g, 'D');
    expect(g2.players.find((p) => p.name === 'D')!.alive).toBe(true);
    expect(g2.players.find((p) => p.name === 'D')!.cannotVote).toBe(true);
  });

  it('élimine définitivement l’Idiot du Village voté une seconde fois', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'idiot-du-village', 'voyante', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const g = game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced);
    const g1 = condemnPlayer(g, 'D');
    const g2 = condemnPlayer(g1, 'D');
    expect(g2.players.find((p) => p.name === 'D')!.alive).toBe(false);
  });

  it('laisse le Chasseur emporter un joueur avec lui', () => {
    const g = chasseurShot(condemnPlayer(game(), 'G'), 'A');
    expect(g.players.find((p) => p.name === 'G')!.alive).toBe(false);
    expect(g.players.find((p) => p.name === 'A')!.alive).toBe(false);
  });

  // Le Juge Bègue, livret page 18 : « il peut signifier au meneur sa volonté
  // qu'un deuxième vote ait lieu... un deuxième vote a lieu immédiatement et
  // sans débats. » Pas d'ex æquo : tout le village revote.
  const JUGE: RoleId[] = [
    'loup-garou', 'loup-garou', 'loup-garou',
    'juge-beugle', 'voyante', 'sorciere', 'chasseur', 'simple-villageois',
  ];

  it('le Juge Bègue peut demander un deuxième vote', () => {
    const g = game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], JUGE);
    expect(jugeCanSecondVote(g)).toBe(true);
    const g2 = jugeSecondVote(g);
    expect(g2.day.round).toBe(2);
    expect(g2.day.tie).toBe(false);
    expect(g2.day.exAequo).toEqual([]);
    expect(g2.day.voteDone).toBe(false);
    expect(jugeCanSecondVote(g2)).toBe(false);
  });

  it('sans Juge Bègue en jeu, aucun deuxième vote forcé', () => {
    expect(jugeCanSecondVote(game())).toBe(false);
  });
});

describe('conditions de victoire', () => {
  it('donne la victoire au village quand plus aucun Loup-Garou ne vit', () => {
    const g = game();
    const wolves = g.players.filter((p) => roleOf(g, p.name) === 'loup-garou');
    let state = g;
    for (const w of wolves) {
      state = { ...state, players: state.players.map((p) => (p.name === w.name ? { ...p, alive: false } : p)) };
    }
    expect(checkVictory(state)).toBe('villageois');
  });

  it('donne la victoire aux loups quand plus aucun Villageois ne vit', () => {
    const g = game();
    let state = g;
    for (const p of state.players) {
      if (roleOf(g, p.name) !== 'loup-garou') {
        state = { ...state, players: state.players.map((x) => (x.name === p.name ? { ...x, alive: false } : x)) };
      }
    }
    expect(checkVictory(state)).toBe('loups');
  });

  it('remporte la victoire particulière des amoureux mixtes', () => {
    // A est Loup-Garou, B est Voyante : amoureux de camps opposés.
    const forced: RoleId[] = [
      'loup-garou', 'voyante', 'loup-garou', 'loup-garou',
      'cupidon', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const g = game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced);
    let state: Game = {
      ...g,
      players: g.players.map((p) =>
        p.name === 'A' || p.name === 'B' ? { ...p, loverOf: p.name === 'A' ? 'B' : 'A' } : p,
      ),
    };
    // Tous les autres sont éliminés, les amoureux vivent.
    state = {
      ...state,
      players: state.players.map((p) => (p.name === 'A' || p.name === 'B' ? p : { ...p, alive: false })),
    };
    expect(checkVictory(state)).toBe('amour');
  });

  it('ne déclenche pas la victoire des amoureux tant que la partie continue', () => {
    const forced: RoleId[] = [
      'loup-garou', 'voyante', 'loup-garou', 'loup-garou',
      'cupidon', 'sorciere', 'chasseur', 'simple-villageois',
    ];
    const g = game(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], forced);
    const state: Game = {
      ...g,
      players: g.players.map((p) =>
        p.name === 'A' || p.name === 'B' ? { ...p, loverOf: p.name === 'A' ? 'B' : 'A' } : p,
      ),
    };
    // Les deux autres Loups tombent, mais des Villageois vivent encore.
    const after: Game = {
      ...state,
      players: state.players.map((p) =>
        (p.name === 'C' || p.name === 'D') && p.role === 'loup-garou' ? { ...p, alive: false } : p,
      ),
    };
    expect(checkVictory(after)).toBeNull();
  });
});
describe('les blasons posés au centre de la table', () => {
  it('compte exactement trois blasons', () => {
    expect(createGame(['A', 'B', 'C', 'D'], 1).centerBlasons).toHaveLength(3);
  });

  it('ne propose que des Villageois dotés d’un pouvoir', () => {
    for (const seed of [1, 2, 3, 42, 99]) {
      for (const id of createGame(['A', 'B', 'C', 'D', 'E'], seed).centerBlasons) {
        const role = ROLE_BY_ID[id];
        expect(role!.camp).toBe('villageois');
        expect(role!.power).toBe(true);
      }
    }
  });

  it('exclut Cupidon, le Marionnettiste, la Servante Dévouée et l’Idiot du Village', () => {
    const forbidden: RoleId[] = ['cupidon', 'marionnettiste', 'servante-devouee', 'idiot-du-village'];
    for (const seed of [1, 5, 17, 256]) {
      const pool = createGame(['A', 'B', 'C', 'D', 'E'], seed).centerBlasons;
      for (const id of pool) expect(forbidden).not.toContain(id);
    }
  });

  it('ne répète pas un même blason', () => {
    for (const seed of [1, 2, 3]) {
      const pool = createGame(['A', 'B', 'C', 'D', 'E'], seed).centerBlasons;
      expect(new Set(pool).size).toBe(3);
    }
  });
});

describe("le Singe Savant inspecte les blasons un par un", () => {
  it('rend le vrai rôle du joueur inspecté', () => {
    const game = createGame(['V0', 'V1', 'Loup', 'V2'], 7, [
      'simple-villageois', 'voyante', 'loup-garou', 'singe-savant',
    ]);
    const result = monkeyInspect(game, 'V1');
    expect(result.role).toBe('voyante');
    expect(result.wolf).toBe(false);
  });

  it('laisse le Villageois inspecté vivant, et le Singe continue', () => {
    const game = createGame(['V0', 'V1', 'Loup', 'V2'], 7, [
      'simple-villageois', 'voyante', 'loup-garou', 'singe-savant',
    ]);
    const result = monkeyInspect(game, 'V1');
    expect(result.game.players.find((p) => p.name === 'V1')!.alive).toBe(true);
    expect(result.over).toBe(false);
  });

  it('élimine le Singe Savant sil tombe sur un Loup-Garou', () => {
    const game = createGame(['V0', 'Loup', 'V2', 'Singe'], 11, [
      'simple-villageois', 'loup-garou', 'simple-villageois', 'singe-savant',
    ]);
    const result = monkeyInspect(game, 'Loup');
    expect(result.wolf).toBe(true);
    expect(result.over).toBe(true);
    expect(result.game.players.find((p) => p.name === 'Singe')!.alive).toBe(false);
  });

  it('marque son pouvoir comme utilisé', () => {
    const game = createGame(['V0', 'V1', 'Loup', 'V2'], 7, [
      'simple-villageois', 'voyante', 'loup-garou', 'singe-savant',
    ]);
    expect(monkeyInspect(game, 'V1').game.usedPowers).toContain('singe-savant');
  });
});

describe('le Chasseur sort son fusil', () => {
  const HUNT: RoleId[] = ['simple-villageois', 'chasseur', 'loup-garou', 'simple-villageois', 'simple-villageois'];

  it('élimine la cible visée', () => {
    const game = createGame(['A', 'B', 'C', 'D', 'E'], 3, HUNT);
    const shot = chasseurShot(game, 'C');
    expect(shot.players.find((p) => p.name === 'C')!.alive).toBe(false);
  });

  it('marque son pouvoir comme utilisé', () => {
    const game = createGame(['A', 'B', 'C', 'D', 'E'], 3, HUNT);
    expect(chasseurShot(game, 'C').usedPowers).toContain('chasseur');
  });

  it('ne tue pas la marionnette deux fois', () => {
    const crew: RoleId[] = [
      'loup-garou', 'marionnettiste', 'simple-villageois', 'simple-villageois', 'simple-villageois',
    ];
    const game = createGame(['A', 'marionnettiste', 'C', 'D', 'E'], 3, crew);
    const once = chasseurShot(game, 'marionnettiste');
    expect(once.players.find((p) => p.name === 'marionnettiste')!.alive).toBe(true);
  });
});

describe('un rôle mort ne se réveille pas', () => {
  const DEATH: RoleId[] = ['voyante', 'sorciere', 'cupidon', 'comedien', 'chasseur'];

  /** Table complète : un rôle imposé, des loups, puis des villageois. */
  function withUnique(id: RoleId, count = 8): RoleId[] {
    const roles: RoleId[] = [id, 'loup-garou', 'loup-garou'];
    while (roles.length < count) roles.push('simple-villageois');
    return roles;
  }

  it('ne liste plus un rôle dont le joueur est mort', () => {
    for (const id of DEATH) {
      const g = game(undefined, withUnique(id));
      const victim = g.players.find((p) => p.role === id)!;
      const dead = killPlayer(g, victim.name);
      expect(dead.players.find((p) => p.name === victim.name)!.alive).toBe(false);
      expect(nightSteps(dead), `le rôle ${id} mort est encore appelé`).not.toContain(id);
    }
  });

  it('garde les Loups-Garous même si tous sont morts', () => {
    // Le réveil des loups reste dans la séquence : c'est la nuit qui tombe.
    const g = game();
    const wolves = g.players.filter((p) => p.role === 'loup-garou');
    let dead = g;
    for (const w of wolves) dead = killPlayer(dead, w.name);
    expect(nightSteps(dead)).toContain('loups-garous');
  });

  it('ne réveille pas la Voyante tuée la nuit précédente', () => {
    const g = game();
    const seer = g.players.find((p) => p.role === 'voyante');
    if (!seer) return;
    const dead = killPlayer(g, seer.name);
    const resolved = resolveNight(startNextNight(dead));
    expect(nightSteps(resolved)).not.toContain('voyante');
  });
});

describe('la nuit ne dit rien de faux', () => {
  /** 8 joueurs, la Sorcière et le Marionnettiste en jeu. */
  const WITCH: RoleId[] = [
    'loup-garou', 'loup-garou', 'loup-garou',
    'sorciere', 'marionnettiste', 'voyante', 'chasseur', 'simple-villageois',
  ];

  function withWitch(): Game {
    return createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, WITCH);
  }

  it('ne cite pas deux fois la même victime', () => {
    let g = withWitch();
    g = setWolfTarget(g, 'A');
    // La Sorcière empoisonne la même personne que les Loups : une seule mort.
    g = witchPoison(g, 'A');
    const day = resolveNight(g);
    expect(day.day.nightVictims).toEqual(['A']);
  });

  it('ne cite pas un joueur qui reste en jeu', () => {
    let g = withWitch();
    g = setWolfTarget(g, 'E'); // E est le Marionnettiste
    const day = resolveNight(g);
    const puppet = day.players.find((p) => p.name === 'E')!;
    // Sa marionnette prend le coup : il vit, donc le jour ne doit pas le
    // presenter comme mort.
    expect(puppet.alive).toBe(true);
    expect(day.day.nightVictims).not.toContain('E');
  });

  it('le Marionnettiste choqué garde son vote', () => {
    let g = withWitch();
    g = setWolfTarget(g, 'E');
    g = resolveNight(g);
    const puppet = g.players.find((p) => p.name === 'E')!;
    // Au livret : « il ne peut plus parler mais peut communiquer par gestes et
    // voter ». Le vote lui reste.
    expect(puppet.cannotVote).toBeFalsy();
  });
});

describe('la table peut se vider sans boucler', () => {
  it('declare un match nul quand plus personne ne joue', () => {
    let g = createGame(['A', 'B', 'C'], 1, ['loup-garou', 'simple-villageois', 'simple-villageois']);
    // Le dernier Loup et le dernier Villageois tombent la même nuit : plus
    // personne en jeu. La partie doit s'arreter, pas continuer sans joueur.
    for (const p of g.players) g = killPlayer(g, p.name);
    expect(checkVictory(g)).toBe('egalite');
  });
});

describe('la Servante Dévouée peut endosser un Loup-Garou', () => {
  it('endosse le blason d’un Loup éliminé par le village', () => {
    const forced: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'voyante', 'servante-devouee', 'cupidon', 'chasseur', 'simple-villageois',
    ];
    let g = createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, forced);
    // Le village condamne un Loup : au livret, la Servante peut récupérer son
    // blason. Le meneur est prévenu qu'elle peut devenir un Loup.
    g = killPlayer(g, 'A');
    g = servantTakeRole(g, 'E', 'A');
    // Sa carte de départ reste la Servante ; c'est la carte effective qui change.
    const servant = g.players.find((x) => x.name === 'E')!;
    expect(servant.effectiveRole).toBe('loup-garou');
    // Elle compte donc comme Louve pour la victoire.
    expect(isWolf(servant.effectiveRole!)).toBe(true);
  });
});

describe('la marionnette ne prend que le coup des Loups', () => {
  const PUPPET: RoleId[] = [
    'loup-garou', 'loup-garou', 'loup-garou',
    'marionnettiste', 'voyante', 'cupidon', 'chasseur', 'simple-villageois',
  ];

  function withPuppet(): Game {
    return createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, PUPPET);
  }

  it('le vote du village le tue des la premiere désignation', () => {
    let g = withPuppet();
    // D est le Marionnettiste dans PUPPET.
    g = condemnPlayer(g, 'D');
    const puppet = g.players.find((p) => p.name === 'D')!;
    // Au livret : « s'il est désigné pendant le vote du village ... il est
    // définitivement éliminé ». La marionnette ne le protege pas au vote.
    expect(puppet.alive).toBe(false);
    expect(puppet.puppetLost).toBe(false);
  });

  it('la nuit, sa marionnette prend le coup', () => {
    let g = withPuppet();
    g = setWolfTarget(g, 'D');
    g = resolveNight(g);
    expect(g.players.find((p) => p.name === 'D')!.alive).toBe(true);
    expect(g.players.find((p) => p.name === 'D')!.puppetLost).toBe(true);
  });

  it('une seconde nuit le tue', () => {
    let g = withPuppet();
    g = setWolfTarget(g, 'D');
    g = resolveNight(g);
    g = startNextNight(g);
    g = setWolfTarget(g, 'D');
    g = resolveNight(g);
    expect(g.players.find((p) => p.name === 'D')!.alive).toBe(false);
  });
});

describe('l’Idiot du Village tombé deux fois au vote est éliminé', () => {
  it('la seconde désignation le tue', () => {
    const IDIOT: RoleId[] = [
      'loup-garou', 'loup-garou', 'loup-garou',
      'idiot-du-village', 'voyante', 'cupidon', 'chasseur', 'simple-villageois',
    ];
    let g = createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 1, IDIOT);
    // D est l'Idiot du Village dans IDIOT, et le village le condamne.
    g = condemnPlayer(g, 'D');
    expect(g.players.find((p) => p.name === 'D')!.alive).toBe(true); // gracié
    g = startNextNight(g);
    g = condemnPlayer(g, 'D');
    expect(g.players.find((p) => p.name === 'D')!.alive).toBe(false);
  });
});
