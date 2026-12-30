import type { Camp, Role, RoleId } from './types';

/**
 * Catalogue des 16 personnages de l'Édition Spéciale 25 ans (© 2026 asmodee).
 * Le camp, le pouvoir et le rang d'appel nocturne reprennent le livret officiel.
 * Ajouter une extension revient à ajouter des entrées ici.
 */
export const ROLES: Role[] = [
  {
    id: 'loup-garou',
    name: 'Loup-Garou',
    camp: 'loups',
    blurb:
      'Chaque nuit, les Loups-Garous se réveillent, se reconnaissent et dévorent un Villageois. En aucun cas un Loup-Garou ne peut dévorer un autre Loup-Garou.',
    power: false,
    nocturnal: true,
    wake: 'toutes-nuits',
    nightOrder: 4,
    glyph: '🐺',
  },
  {
    id: 'puissante-mere-des-loups',
    name: 'Puissante Mère des Loups',
    camp: 'loups',
    blurb:
      'Elle se réveille chaque nuit avec les Loups-Garous. Les deux premières nuits, elle se réveille seule et désigne un joueur : s’il est un Villageois doté d’un pouvoir, il perd son pouvoir et devient Simple Villageois.',
    power: true,
    nocturnal: true,
    wake: 'toutes-nuits',
    nightOrder: 5,
    glyph: '🌑',
  },
  {
    id: 'simple-villageois',
    name: 'Simple Villageois',
    camp: 'villageois',
    blurb:
      'Aucun pouvoir particulier. Ses seules armes sont son analyse des comportements et sa force de conviction pour empêcher qu’on l’exécute à tort.',
    power: false,
    nocturnal: false,
    wake: 'aucun',
    nightOrder: null,
    glyph: '🧑‍🌾',
  },
  {
    id: 'petite-fille',
    name: 'Petite Fille',
    camp: 'villageois',
    blurb:
      'Elle espionne les Loups-Garous pendant leur réveil nocturne, en entrouvrant les yeux seulement. Si elle se fait surprendre, les Loups-Garous peuvent la dévorer à la place de leur victime.',
    power: true,
    nocturnal: true,
    wake: 'toutes-nuits',
    nightOrder: 4,
    glyph: '👧',
  },
  {
    id: 'voyante',
    name: 'Voyante',
    camp: 'villageois',
    blurb:
      'Chaque nuit, elle découvre l’identité secrète du joueur de son choix en voyant son blason Personnage.',
    power: true,
    nocturnal: true,
    wake: 'toutes-nuits',
    nightOrder: 3,
    glyph: '🔮',
  },
  {
    id: 'sorciere',
    name: 'Sorcière',
    camp: 'villageois',
    blurb:
      'Deux potions, chacune à usage unique : l’une ressuscite le joueur dévoré par les Loups-Garous, l’autre élimine le joueur de son choix. Elle peut se guérir elle-même.',
    power: true,
    nocturnal: true,
    wake: 'toutes-nuits',
    nightOrder: 6,
    glyph: '🧪',
  },
  {
    id: 'cupidon',
    name: 'Cupidon',
    camp: 'villageois',
    blurb:
      'La première nuit, il désigne deux amoureux qui se reconnaissent. Si l’un est éliminé, l’autre meurt de chagrin. Si l’un est Loup-Garou et l’autre Villageois, ils doivent éliminer tous les autres joueurs pour gagner.',
    power: true,
    nocturnal: true,
    wake: 'premiere-nuit',
    nightOrder: 1,
    glyph: '💘',
  },
  {
    id: 'chasseur',
    name: 'Chasseur',
    camp: 'villageois',
    blurb:
      'Quand il est éliminé, il sort son fusil et élimine immédiatement un autre joueur de son choix, sans discussion.',
    power: true,
    nocturnal: false,
    wake: 'aucun',
    nightOrder: null,
    glyph: '🔫',
  },
  {
    id: 'montreur-d-ours',
    name: 'Montreur d’Ours',
    camp: 'villageois',
    blurb:
      'Chaque matin, si au moins un Loup-Garou se trouve parmi ses deux voisins encore en jeu, le meneur grogne pour signifier que l’ours a senti le danger.',
    power: true,
    nocturnal: false,
    wake: 'premiere-nuit',
    nightOrder: 2,
    glyph: '🐻',
  },
  {
    id: 'idiot-du-village',
    name: 'Idiot du Village',
    camp: 'villageois',
    blurb:
      'Éliminé par le village, il retourne son blason et est gracié : il continue à jouer mais perd son droit de vote. Désigné par les Loups-Garous ou voté une seconde fois, il est définitivement éliminé.',
    power: true,
    nocturnal: false,
    wake: 'aucun',
    nightOrder: null,
    glyph: '🤡',
  },
  {
    id: 'juge-beugle',
    name: 'Juge Bègue',
    camp: 'villageois',
    blurb:
      'Une fois durant la partie, lors d’un vote, il peut solliciter immédiatement un deuxième vote qui s’additionne au premier, sans débat. Il avertit le meneur d’un signe secret convenu au début de la partie.',
    power: true,
    nocturnal: false,
    wake: 'premiere-nuit',
    nightOrder: 2,
    glyph: '⚖️',
  },
  {
    id: 'comedien',
    name: 'Comédien',
    camp: 'villageois',
    blurb:
      'Le meneur expose trois blasons de Villageois dotés de pouvoirs. Chaque nuit, le Comédien peut en désigner un pour incarner le rôle correspondant jusqu’à la nuit suivante. Le blason utilisé est retourné.',
    power: true,
    nocturnal: true,
    wake: 'toutes-nuits',
    nightOrder: 1,
    glyph: '🎭',
  },
  {
    id: 'servante-devouee',
    name: 'Servante Dévouée',
    camp: 'villageois',
    blurb:
      'Quand un joueur est éliminé par le vote, avant la révélation de son blason, elle peut se dévoiler, récupérer ce blason et l’endosser jusqu’à la fin de la partie, pouvoir réinitialisé.',
    power: true,
    nocturnal: false,
    wake: 'aucun',
    nightOrder: null,
    glyph: '🕯️',
  },
  {
    id: 'bouc-emissaire',
    name: 'Bouc Émissaire',
    camp: 'villageois',
    blurb:
      'Si le vote se solde par une égalité, il se sacrifie et est éliminé, même s’il ne fait pas partie des désignés. Éliminé, il choisit qui votera ou ne votera pas durant la prochaine journée.',
    power: true,
    nocturnal: false,
    wake: 'aucun',
    nightOrder: null,
    glyph: '🐐',
  },
  {
    id: 'marionnettiste',
    name: 'Marionnettiste',
    camp: 'villageois',
    blurb:
      'Si les Loups-Garous le désignent la nuit, sa marionnette prend le coup : il retourne son blason mais reste en jeu, choqué, et ne peut plus parler. Voté ou dévoré une seconde fois, il est définitivement éliminé.',
    power: true,
    nocturnal: false,
    wake: 'aucun',
    nightOrder: null,
    glyph: '🎪',
  },
  {
    id: 'singe-savant',
    name: 'Singe Savant',
    camp: 'villageois',
    blurb:
      'Une seule nuit dans la partie, il peut découvrir le rôle d’un ou plusieurs joueurs. S’il découvre un Loup-Garou, il est immédiatement éliminé.',
    power: true,
    nocturnal: true,
    wake: 'une-seule-nuit',
    nightOrder: 2,
    glyph: '🐒',
  },
  {
    id: 'colosse',
    name: 'Colosse',
    camp: 'villageois',
    blurb:
      'Doté d’une force exceptionnelle, il riposte s’il est dévoré par les Loups-Garous : en fin de nuit, il choisit quel Loup-Garou il élimine.',
    power: true,
    nocturnal: true,
    wake: 'aucun',
    nightOrder: 7,
    glyph: '💪',
  },
];

export const ROLE_BY_ID: Record<RoleId, Role> = Object.fromEntries(
  ROLES.map((r) => [r.id, r]),
) as Record<RoleId, Role>;

/**
 * Personnages exclusifs au materiel : on ne peut pas en distribuer deux.
 * Les 5 Loups-Garou et les 8 Simples Villageois sont des exemplaires multiples.
 */
export const UNIQUE_ROLES: RoleId[] = [
  'petite-fille',
  'voyante',
  'sorciere',
  'cupidon',
  'chasseur',
  'montreur-d-ours',
  'idiot-du-village',
  'juge-beugle',
  'comedien',
  'servante-devouee',
  'bouc-emissaire',
  'marionnettiste',
  'singe-savant',
  'colosse',
];

export const LOUP_GAROU_ID: RoleId = 'loup-garou';
export const PULISSANTE_MERE_ID: RoleId = 'puissante-mere-des-loups';
export const SIMPLE_VILLAGEOIS_ID: RoleId = 'simple-villageois';

export function campOf(id: RoleId): Camp {
  return ROLE_BY_ID[id].camp;
}

export function isWolf(id: RoleId): boolean {
  return ROLE_BY_ID[id].camp === 'loups';
}

export function hasPower(id: RoleId): boolean {
  return ROLE_BY_ID[id].power;
}

export function isNocturnalRole(id: RoleId): boolean {
  return ROLE_BY_ID[id].nocturnal;
}

export function nightOrder(id: RoleId): number | null {
  return ROLE_BY_ID[id].nightOrder;
}

export function roleName(id: RoleId): string {
  return ROLE_BY_ID[id].name;
}