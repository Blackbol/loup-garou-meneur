import type { Camp, Game, Player, RoleId } from './types';
import { LOUP_GAROU_ID, ROLES, ROLE_BY_ID, hasPower, isWolf } from './roles';
import { dealRoles } from './deal';

export type NightStep =
  | 'cupidon'
  | 'colosse'
  | 'montreur-d-ours'
  | 'juge-beugle'
  | 'comedien'
  | 'singe-savant'
  | 'voyante'
  | 'loups-garous'
  | 'mere-des-loups'
  | 'sorciere'
  /** La Petite Fille espionne pendant le réveil des Loups-Garous. */
  | 'petite-fille'
  /** Le Colosse riposte, en fin de nuit, s'il a été mordu. */
  | 'colosse-reprised';

function blankNight(number: number) {
  return {
    number,
    completed: [] as string[],
    wolfTarget: null as string | null,
    healUsed: false,
    poisonUsed: false,
    poisoned: null as string | null,
    healed: false,
    motherTarget: null as string | null,
    colosseRetaliation: false,
    colosseKill: null as string | null,
    monkeyUsed: false,
    comedianBlasons: [] as RoleId[],
    comedianActive: null as RoleId | null,
  };
}

function blankDay() {
  return {
    nightVictims: [] as string[],
    bearGrowled: false,
    voteDone: false,
    votedOut: null as string | null,
    tie: false,
    exAequo: [] as string[],
    round: 1,
  };
}

/** Crée une partie : distribution des blasons, un blason par joueur. */
export function createGame(names: string[], seed: number, forced?: RoleId[]): Game {
  if (names.length === 0) throw new Error('Il faut au moins un joueur.');
  const roles = dealRoles(names.length, seed, forced);
  const players: Player[] = names.map((name, i) => ({
    id: `p${i}`,
    name,
    role: roles[i]!,
    effectiveRole: roles[i]!,
    alive: true,
    revealed: false,
    idiotSpared: false,
    puppetLost: false,
    loverOf: null,
    votedFor: null,
    cannotVote: false,
  }));

  return {
    phase: 'reveal',
    players,
    night: blankNight(1),
    day: blankDay(),
    nightDone: false,
    winner: null,
    usedPowers: [],
    centerBlasons: centerBlasonsFor(3, seed),
    log: [],
  };
}

/**
 * Blasons que le meneur pose au centre : des Villageois dotés d'un pouvoir,
 * hors Cupidon, Marionnettiste, Servante Dévouée et Idiot du Village.
 */
export const CENTER_EXCLUDED: RoleId[] = [
  'cupidon', 'marionnettiste', 'servante-devouee', 'idiot-du-village',
];

function centerBlasonsFor(count: number, seed: number): RoleId[] {
  const pool = ROLES
    .filter((r) => r.camp === 'villageois' && r.power && !CENTER_EXCLUDED.includes(r.id))
    .map((r) => r.id);
  const picked: RoleId[] = [];
  let rest = pool.slice();
  for (let i = 0; i < count && rest.length > 0; i += 1) {
    const at = Math.abs(Math.trunc(seed)) % rest.length;
    picked.push(rest[at]!);
    rest.splice(at, 1);
  }
  return picked;
}

/** Résultat de l'inspection du Singe Savant. */
export interface MonkeyResult {
  game: Game;
  role: RoleId;
  wolf: boolean;
  /** Le Singe Savant est tombé sur un Loup : sa nuit s'achève ici. */
  over: boolean;
}

/**
 * Le Singe Savant désigne un joueur et voit son blason. S'il tombe sur un
 * Loup-Garou, le cri d'un singe apeuré l'élimine sur place.
 */
export function monkeyInspect(game: Game, name: string): MonkeyResult {
  const target = byName(game, name);
  const monkey = game.players.find((p) => p.alive && activeRole(p) === 'singe-savant');
  if (!monkey) throw new Error('Le Singe Savant nest pas en jeu.');

  const role = activeRole(target);
  const wolf = isWolf(role);
  if (!wolf) {
    return {
      game: { ...game, usedPowers: game.usedPowers.includes('singe-savant') ? game.usedPowers : [...game.usedPowers, 'singe-savant'] },
      role,
      wolf: false,
      over: false,
    };
  }

  return {
    game: killPlayer({ ...game, usedPowers: game.usedPowers.includes('singe-savant') ? game.usedPowers : [...game.usedPowers, 'singe-savant'] }, monkey.name),
    role,
    wolf: true,
    over: true,
  };
}

function byName(game: Game, name: string): Player {
  const p = game.players.find((x) => x.name === name);
  if (!p) throw new Error(`Joueur inconnu : ${name}`);
  return p;
}

function withPlayer(game: Game, name: string, patch: Partial<Player>): Game {
  return {
    ...game,
    players: game.players.map((p) => (p.name === name ? { ...p, ...patch } : p)),
  };
}

/** Le rôle réellement en jeu, Puissante Mère et Comédien compris. */
export function activeRole(player: Player): RoleId {
  return player.effectiveRole;
}

/**
 * Un rôle n'appelle que son joueur vivant. Un mort ne se réveille plus, même
 * si sa carte est encore dans la boîte : le compteur ne doit pas le chercher.
 */
/**
 * Un rôle n'appelle que son joueur vivant, et la carte qui compte est la carte
 * effective : la Servante Dévouée endosse le blason d'un éliminé et joue son
 * pouvoir jusqu'à la fin. Regarder `rôle` laisserait la Servante sans pouvoir.
 */
function hasAliveRole(game: Game, id: RoleId): boolean {
  return game.players.some((p) => p.alive && p.effectiveRole === id);
}

/**
 * Étapes de la nuit, dans l'ordre du livret officiel :
 * préparation de la première nuit, puis Comédien, Singe Savant, Voyante,
 * Loups-Garous, Puissante Mère des Loups (deux premières nuits), Sorcière.
 */
export function nightSteps(game: Game): NightStep[] {
  const steps: NightStep[] = [];
  const first = game.night.number === 1;

  if (first && hasAliveRole(game, 'cupidon')) steps.push('cupidon');
  if (first && hasAliveRole(game, 'colosse')) steps.push('colosse');
  if (first && hasAliveRole(game, 'montreur-d-ours')) steps.push('montreur-d-ours');
  if (first && hasAliveRole(game, 'juge-beugle')) steps.push('juge-beugle');

  if (hasAliveRole(game, 'comedien')) steps.push('comedien');
  if (hasAliveRole(game, 'singe-savant') && !game.usedPowers.includes('singe-savant')) {
    steps.push('singe-savant');
  }
  if (hasAliveRole(game, 'voyante')) steps.push('voyante');
  steps.push('loups-garous');
  if (hasAliveRole(game, 'puissante-mere-des-loups') && game.night.number <= 2) steps.push('mere-des-loups');
  if (hasAliveRole(game, 'sorciere')) steps.push('sorciere');

  return steps;
}

export function setWolfTarget(game: Game, name: string): Game {
  byName(game, name);
  return { ...game, night: { ...game.night, wolfTarget: name } };
}

export function setComedianChoice(game: Game, roleId: RoleId): Game {
  return { ...game, night: { ...game.night, comedianActive: roleId } };
}

export function setMonkeyUsed(game: Game): Game {
  return { ...game, usedPowers: [...game.usedPowers, 'singe-savant'] };
}

export function motherTarget(game: Game, name: string): Game {
  const target = byName(game, name);
  // Seul un Villageois doté d'un pouvoir perd son pouvoir.
  if (target.role !== 'puissante-mere-des-loups' && hasPower(target.role)) {
    return withPlayer(game, name, { effectiveRole: 'simple-villageois' });
  }
  return { ...game, night: { ...game.night, motherTarget: name } };
}

export function witchHeal(game: Game): Game {
  return { ...game, night: { ...game.night, healUsed: true, healed: true } };
}

export function witchPoison(game: Game, name: string): Game {
  byName(game, name);
  return { ...game, night: { ...game.night, poisonUsed: true, poisoned: name } };
}

export function colosseRetaliate(game: Game, name: string): Game {
  byName(game, name);
  return { ...game, night: { ...game.night, colosseRetaliation: true, colosseKill: name } };
}

/** Le Chasseur sort son fusil quand il est éliminé. */
/**
 * Le Chasseur élimine la cible de son choix, une seule fois dans la partie.
 */
export function chasseurShot(game: Game, name: string): Game {
  byName(game, name);
  const used: RoleId[] = game.usedPowers.includes('chasseur')
    ? game.usedPowers
    : [...game.usedPowers, 'chasseur'];
  return killPlayer({ ...game, usedPowers: used }, name);
}

export function killPlayer(game: Game, name: string, byVote = false): Game {
  const p = byName(game, name);
  if (!p.alive) return game;

  // Marionnettiste : la marionnette ne prend que le coup des Loups, pendant la
  // nuit. Au livret, « s'il est désigné pendant le vote du village ... il est
  // définitivement éliminé » : dès la première désignation, sans marionnette.
  // Chouqué, il « ne peut plus parler mais peut communiquer par gestes et
  // voter » : son vote lui reste, contrairement a l'Idiot du Village gracié.
  if (!byVote && p.role === 'marionnettiste' && !p.puppetLost) {
    return withPlayer(game, name, { puppetLost: true });
  }

  return withPlayer(game, name, { alive: false });
}

/** Élimine un joueur, en respectant la grâce de l'Idiot du Village. */
export function eliminateVoted(game: Game, name: string): Game {
  const p = byName(game, name);
  if (p.role === 'idiot-du-village' && !p.idiotSpared) {
    return withPlayer(game, name, { idiotSpared: true, cannotVote: true });
  }
  // Le vote ne protège pas la marionnette : le Marionnettiste condamné meurt.
  return killPlayer(game, name, true);
}

/** Passe de la journée à la nuit suivante, avec un état nocturne vierge. */
export function startNextNight(game: Game): Game {
  const number = game.night.number + 1;
  return {
    ...game,
    phase: 'nuit',
    nightDone: false,
    night: blankNight(number),
    day: blankDay(),
    players: game.players.map((p) => ({ ...p, votedFor: null })),
  };
}

/** Le Montreur d'Ours grogne-t-il ? Au moins un voisin en jeu est Loup-Garou. */
function bearGrowls(game: Game): boolean {
  const bear = game.players.find((p) => p.role === 'montreur-d-ours' && p.alive);
  if (!bear) return false;
  const alive = game.players.filter((p) => p.alive);
  const idx = alive.findIndex((p) => p.name === bear.name);
  const left = alive[idx - 1];
  const right = alive[idx + 1];
  return Boolean((left && isWolf(left.effectiveRole)) || (right && isWolf(right.effectiveRole)));
}

/**
 * Clôture la nuit : victimes, riposte du Colosse, grognement de l'ours.
 * Passe au jour suivant.
 */
export function resolveNight(game: Game): Game {
  const night = game.night;

  // Le Colosse est-il dévoré cette nuit ? Il riposte avant de tomber.
  const colosse = game.players.find(
    (p) => p.role === 'colosse' && p.alive && night.wolfTarget === p.name,
  );
  const colosseKill = colosse && night.colosseKill ? night.colosseKill : null;

  // La Sorcière peut empoisonner la victime des Loups : une seule mort, pas
  // deux fois le même nom dans la liste du jour.
  const struck: string[] = [];
  if (night.wolfTarget && !night.healed) struck.push(night.wolfTarget);
  if (night.poisoned && night.poisoned !== night.wolfTarget) struck.push(night.poisoned);

  let state = game;
  for (const v of struck) state = killPlayer(state, v);
  if (colosseKill) state = killPlayer(state, colosseKill);

  // Le Marionnettiste prend le coup a la marionnette et reste en jeu : le jour
  // ne doit pas le presenter comme mort. On ne garde que les vraiement tombés.
  const victims = struck.filter((v) => !state.players.find((p) => p.name === v)?.alive);

  return {
    ...state,
    phase: 'jour',
    nightDone: true,
    night: { ...night, completed: nightSteps(game) },
    day: { ...blankDay(), nightVictims: victims, bearGrowled: bearGrowls(state) },
  };
}

/**
 * Comptage des voix, ex æquo compris.
 *
 * Le vote se règle à main levée : chaque joueur pointe du doigt celui qu'il
 * souhaite éliminer. Le meneur voit les doigts, il n'y a donc pas un bulletin
 * par voter mais un compte par candidat. C'est le métier d'un compteur.
 */
/**
 * Le village se partage, au livret page 18.
 *
 * « En cas d'égalité, un deuxième vote a lieu sans débat, uniquement contre les
 * ex æquo. » Mais si le Bouc Émissaire est en jeu : « il n'y a pas de deuxième
 * vote après une égalité », c'est lui qui est éliminé à la place, « même s'il ne
 * fait pas partie des joueurs à égalité ».
 *
 * Le meneur voit les doigts levés et sait que le village s'est partagé : il le
 * dit, et l'écran restreint le vote suivant aux ex æquo.
 */
export function splitVote(game: Game, exAequo: string[]): Game {
  const goat = game.players.find((p) => p.role === 'bouc-emissaire' && p.alive);

  if (goat) {
    const state = killPlayer(game, goat.name);
    return {
      ...state,
      // round passe à 2 : le vote est clos, et le Juge Bègue ne rouvre pas
      // un tour que le Bouc vient de trancher.
      day: { ...game.day, voteDone: true, votedOut: goat.name, tie: false, exAequo, round: 2 },
    };
  }

  // « S'il y a une nouvelle égalité, aucun des joueurs n'est éliminé. » Au
  // deuxième vote, un nouveau partage ne rouvre pas de troisième tour.
  if (game.day.round >= 2) {
    return {
      ...game,
      day: { ...game.day, voteDone: true, votedOut: null, tie: false, exAequo: [] },
    };
  }

  return {
    ...game,
    day: { ...game.day, voteDone: false, votedOut: null, tie: true, exAequo, round: 2 },
  };
}

/**
 * Le meneur désigne le joueur que le village condamne.
 *
 * « Le joueur qui recueille la majorité des voix est éliminé. Il révèle son
 * blason et ne peut plus communiquer avec les autres joueurs d'aucune manière. »
 * Le compteur est le meneur : il voit les doigts, il tape le condamné.
 */
export function condemnPlayer(game: Game, name: string): Game {
  const state = eliminateVoted(game, name);
  return { ...state, day: { ...game.day, voteDone: true, votedOut: name, tie: false } };
}

/**
 * Le Juge Bègue a demandé un deuxième vote pendant le vote du village.
 *
 * « Il peut signifier au meneur sa volonté qu'un deuxième vote ait lieu... après
 * l'issue du premier vote, un deuxième vote a lieu immédiatement et sans
 * débats. » Pas d'ex æquo : tout le village revote.
 */
export function jugeSecondVote(game: Game): Game {
  return {
    ...game,
    day: { ...game.day, voteDone: false, votedOut: null, tie: false, exAequo: [], round: 2 },
  };
}

/** Le Juge Bègue peut-il encore demander un deuxième vote ? */
export function jugeCanSecondVote(game: Game): boolean {
  return game.day.round === 1 && hasAliveRole(game, 'juge-beugle');
}

/**
 * Condition de victoire. Les amoureux de camps opposés doivent éliminer
 * tous les autres joueurs. Les éliminés gagnent ou perdent avec leur camp.
 */
export function checkVictory(game: Game): Camp | 'amour' | 'egalite' | null {
  const alive = game.players.filter((p) => p.alive);
  // Plus personne en jeu : le dernier Loup et le dernier Villageois peuvent
  // tomber la même nuit. La partie s’arrête sur un nul, elle ne continue pas.
  if (alive.length === 0) return 'egalite';

  const wolves = alive.filter((p) => isWolf(p.effectiveRole));
  const villagers = alive.filter((p) => !isWolf(p.effectiveRole));

  // Cas particulier des amoureux de camps opposés : ils doivent éliminer
  // tous les autres joueurs. On le teste avant les conditions générales.
  if (alive.length === 2) {
    const [a, b] = alive as [Player, Player];
    if (
      a.loverOf === b.name &&
      b.loverOf === a.name &&
      isWolf(a.effectiveRole) !== isWolf(b.effectiveRole)
    ) {
      return 'amour';
    }
  }

  if (wolves.length === 0) return 'villageois';
  if (villagers.length === 0) return 'loups';
  return null;
}

/** La Servante Dévouée endosse le blason d'un joueur éliminé par le vote. */
export function servantTakeRole(game: Game, servantName: string, targetName: string): Game {
  const servant = byName(game, servantName);
  const target = byName(game, targetName);
  if (servant.role !== 'servante-devouee') throw new Error('La Servante Dévouée n’est pas en jeu.');
  // Au livret, le meneur est prévenu qu'elle peut « récupérer un rôle à pouvoir
  // ou un Loup-Garou ». Le Loup n'a pas de pouvoir au sens du jeu, mais son
  // blason se prend : sans cette branche, elle ne pouvait jamais devenir Louve.
  if (!hasPower(target.role) && target.role !== LOUP_GAROU_ID) {
    throw new Error('Elle ne peut endosser qu’un rôle doté d’un pouvoir, ou un Loup-Garou.');
  }
  return withPlayer(game, servantName, { effectiveRole: target.role });
}

/** Nom lisible d'un personnage, pouvoir actif compris. */
export function displayRole(game: Game, name: string): string {
  const p = byName(game, name);
  return ROLE_BY_ID[activeRole(p)].name;
}