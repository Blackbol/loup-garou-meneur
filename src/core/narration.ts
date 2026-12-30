import type { Camp, Game, Player, RoleId } from './types';
import { ROLE_BY_ID, hasPower, isWolf } from './roles';

function hasRole(game: Game, id: RoleId): boolean {
  return game.players.some((p) => p.role === id);
}

function roleAlive(game: Game, id: RoleId): boolean {
  return game.players.some((p) => p.role === id && p.alive);
}

/**
 * Annonces collectives de la nuit, dans l'ordre du livret officiel.
 * Aucune ne cite le nom d'un joueur : tout est dit au meneur, à voix basse,
 * ou pendant la révélation privée.
 */
export function nightAnnouncements(game: Game): string[] {
  const first = game.night.number === 1;
  const lines: string[] = [];

  lines.push("Le village s'endort. Tous les joueurs ferment les yeux et baissent la tête.");

  if (first && hasRole(game, 'cupidon')) {
    lines.push(
      "Cupidon se réveille. Il assemble deux amoureux, que le meneur designate discrètement.",
    );
  }

  if (first && hasRole(game, 'colosse')) {
    lines.push(
      'Le Colosse lève la main. Silencieusement, le meneur indique les deux joueurs qu’il désigne.',
    );
  }

  if (first && hasRole(game, 'montreur-d-ours')) {
    lines.push('Le Montreur d’Ours se réveille et tend l’oreille. Le meneur indique ses deux voisins.');
  }

  if (first && hasRole(game, 'juge-beugle')) {
    lines.push('Le Juge Bègue se réveille et montre un signe secret au meneur.');
  }

  if (hasRole(game, 'comedien')) {
    lines.push('Le Comédien se réveille. Le meneur lui montre deux blasons différents du sien.');
  }

  if (hasRole(game, 'singe-savant') && !game.usedPowers.includes('singe-savant')) {
    lines.push('Le Singe Savant peut se réveiller et désigner un joueur pour connaître son blason.');
  }

  if (roleAlive(game, 'voyante')) {
    lines.push('La Voyante se réveille et désigne un joueur dont elle veut connaître la véritable identité.');
  }

  if (roleAlive(game, 'petite-fille')) {
    lines.push(
      "La Petite Fille se réveille. Les Loups-Garous peuvent l'attraper s'elle ouvre entièrement les yeux.",
    );
  }

  lines.push('Les Loups-Garous se réveillent, se reconnaissent et désignent une nouvelle victime.');
  lines.push('Les Loups-Garous se rendorment.');

  if (hasRole(game, 'puissante-mere-des-loups') && game.night.number <= 2) {
    lines.push(
      'La Puissante Mère des Loups se réveille et désigne un joueur. Si c’est un Villageois doté d’un pouvoir, il le perd.',
    );
  }

  if (roleAlive(game, 'sorciere')) {
    lines.push(
      'La Sorcière se réveille. Le meneur lui montre la victime des Loups-Garous : guérison ou empoisonnement ?',
    );
  }

  lines.push('Tout le monde se rendort. La nuit est finie.');

  return lines;
}

/** Annonces du jour : victimes, ours, conseil, vote. */
export function dayAnnouncements(game: Game): string[] {
  const lines: string[] = [];

  lines.push("C'est le matin. Le village se réveille, tout le monde ouvre les yeux.");

  const victims = game.day.nightVictims.filter((name) => {
    const p = game.players.find((x) => x.name === name);
    return p && !p.alive;
  });

  if (victims.length === 0) {
    lines.push('Personne n’a été tué cette nuit.');
  } else {
    const named = victims.join(', ');
    lines.push(`Les Loups-Garous se sont nourris cette nuit de ${named}. Chaque joueur mort révèle son blason.`);
  }

  if (game.day.bearGrowled) {
    lines.push('Le Montreur d’Ours grogne : un Loup-Garou vit près de lui.');
  }

  // Le conseil s'ouvre, puis le vote est annoncé : le meneur doit pouvoir dire
  // la suite sans la relire. Le livret ajoute les règles du débat, qui sont la
  // seule chose que le village ne devine pas seul.
  lines.push(
    'Le conseil du village commence. Chacun peut défendre son point de vue, ' +
    'mentir sur son blason ou le révéler : la seule chose interdite est de le montrer.',
  );
  lines.push('Maintenant, le village se concerte et vote pour éliminer une personne.');

  return lines;
}

/**
 * Le signal qui ouvre le vote, tel que le livret le met en bouche du meneur.
 * Il manquait : le compteur passait du conseil au compte sans dire le geste.
 */
export const VOTE_SIGNAL =
  "À mon signal, chaque joueur pointe le doigt vers le joueur qu'il souhaite éliminer.";

/**
 * La fin du vote.
 *
 * Trois issues, au livret page 18 : le condamné qui révèle son blason, le
 * partage qui ouvre un deuxième vote sans débat, et l'absence de condamné
 * quand le village se partage une seconde fois.
 */
export function voteAnnouncement(game: Game): string[] {
  const day = game.day;

  if (day.tie) {
    return [
      `Le village s'est partagé entre ${day.exAequo.join(' et ')}.`,
      'Un deuxième vote a lieu, sans débat, uniquement contre eux.',
    ];
  }

  if (day.votedOut) {
    // Le Bouc se sacrifie à la place d'un deuxième vote : son pouvoir ne se voit
    // pas dans le compte, il faut le dire.
    const out = game.players.find((p) => p.name === day.votedOut);
    if (out?.role === 'bouc-emissaire') {
      return [
        `${day.votedOut} était le Bouc Émissaire : le village était partagé,`,
        'et le Bouc se sacrifie à la place d’un deuxième vote.',
      ];
    }
    return [
      `${day.votedOut} est éliminé par le village.`,
      'Il révèle son blason et ne peut plus communiquer avec les autres joueurs.',
    ];
  }

  return ['Le village se partage une seconde fois : aucun des joueurs n’est éliminé.'];
}

/** Annonce de fin de partie. */
export function victoryAnnouncement(winner: Camp | 'amour' | 'egalite'): string[] {
  const lines: string[] = [];

  if (winner === 'amour') {
    lines.push('Les amoureux ont éliminé tous les autres joueurs. Victoire des amoureux !');
    return lines;
  }

  if (winner === 'egalite') {
    lines.push('Plus personne ne joue. La partie est nulle.');
    return lines;
  }

  if (winner === 'villageois') {
    lines.push('Plus aucun Loup-Garou ne vit. Le village est sauvé, victoire des Villageois !');
    return lines;
  }

  lines.push('Plus aucun Villageois ne vit. Les Loups-Garous ont tout dévoré, victoire des Loups !');
  return lines;
}

/** Annonce privée d'un blason, pour l'écran de révélation. */
export function revealAnnouncement(player: Player): string {
  const role = ROLE_BY_ID[player.role];
  return `${player.name}, vous êtes ${role.name}.`;
}

/** Camp d'un joueur, pour le message de victoire. */
export function campOf(player: Player): Camp {
  return isWolf(player.effectiveRole) ? 'loups' : 'villageois';
}

/** Pouvoir actif d'un joueur, pour l'affichage privé. */
export function powerLabel(player: Player): string {
  return hasPower(player.effectiveRole) ? 'Pouvoir actif' : 'Simple Villageois';
}