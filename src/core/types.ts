export type Camp = 'loups' | 'villageois';

export type RoleId =
  | 'loup-garou'
  | 'puissante-mere-des-loups'
  | 'simple-villageois'
  | 'petite-fille'
  | 'voyante'
  | 'sorciere'
  | 'cupidon'
  | 'chasseur'
  | 'montreur-d-ours'
  | 'idiot-du-village'
  | 'juge-beugle'
  | 'comedien'
  | 'servante-devouee'
  | 'bouc-emissaire'
  | 'marionnettiste'
  | 'singe-savant'
  | 'colosse';

/** Moment où le meneur appelle le personnage pendant la nuit. */
export type WakeTiming =
  | 'aucun' // ne se réveille jamais
  | 'premiere-nuit' // une seule fois, la première nuit
  | 'deux-premieres-nuits'
  | 'une-seule-nuit' // au choix du joueur, une fois dans la partie
  | 'toutes-nuits';

export interface Role {
  id: RoleId;
  name: string;
  camp: Camp;
  /** Texte de la carte, destiné à l'affichage au joueur. */
  blurb: string;
  /** Le personnage possède-t-il un pouvoir actif ? */
  power: boolean;
  /** Le pouvoir s'exerce-t-il pendant la nuit ? */
  nocturnal: boolean;
  wake: WakeTiming;
  /** Rang d'appel pendant la nuit, du livret officiel. Null si le rôle ne se réveille pas. */
  nightOrder: number | null;
  /** Emoji utilisé comme blason sur l'écran. */
  glyph: string;
}

export interface Player {
  id: string;
  name: string;
  role: RoleId;
  /** Rôle_effectif après transformation (Puissante Mère, Comédien, Servante Dévouée). */
  effectiveRole: RoleId;
  alive: boolean;
  /** Le joueur a-t-il déjà révélé son blason ? */
  revealed: boolean;
  /** L'Idiot du Village a-t-il déjà été éliminé par le vote une fois ? */
  idiotSpared: boolean;
  /** Le Marionnettiste a-t-il déjà perdu sa marionnette ? */
  puppetLost: boolean;
  /** Amoureux désigné par Cupidon. */
  loverOf: string | null;
  /** Le joueur a-t-il déjà voté ? */
  votedFor: string | null;
  /** Le joueur est-il privé de vote (Bouc Émissaire, Marionnettiste choqué, Idiot gracié). */
  cannotVote: boolean;
}

export type Phase =
  | 'accueil'
  | 'noms'
  | 'distribution'
  | 'reveal'
  | 'nuit'
  | 'jour'
  | 'fin';

export interface NightState {
  /** Numéro de la nuit, à partir de 1. */
  number: number;
  /** Étapes nocturnes déjà franchies pendant cette nuit. */
  completed: string[];
  /** Victime désignée par les Loups-Garous. */
  wolfTarget: string | null;
  /** La Sorcière a-t-elle used sa potion de guérison ? */
  healUsed: boolean;
  /** La Sorcière a-t-elle used sa potion d'empoisonnement ? */
  poisonUsed: boolean;
  /** Joueur empoisonné par la Sorcière cette nuit. */
  poisoned: string | null;
  /** La Sorcière a-t-elle sauvé la victime des Loups ? */
  healed: boolean;
  /** Joueur désigné par la Puissante Mère des Loups. */
  motherTarget: string | null;
  /** Le Colosse riposte-t-il cette nuit ? */
  colosseRetaliation: boolean;
  /** Loup-Garou éliminé par la riposte du Colosse. */
  colosseKill: string | null;
  /** Le Singe Savant a-t-il déjà utilisé son pouvoir ? */
  monkeyUsed: boolean;
  /** Blasons offerts au Comédien. */
  comedianBlasons: RoleId[];
  /** Blason utilisé par le Comédien cette nuit. */
  comedianActive: RoleId | null;
}

export interface DayState {
  /** Joueurs éliminés durant la nuit écoulée. */
  nightVictims: string[];
  /** L'ours a-t-il grogné ce matin ? */
  bearGrowled: boolean;
  /** Le vote est-il terminé ? */
  voteDone: boolean;
  /** Joueur éliminé par le vote. */
  votedOut: string | null;
  /**
   * Le village s'est partagé : un deuxième vote a lieu, sans débat, uniquement
   * contre les ex æquo. Livret, page 18.
   */
  tie: boolean;
  /** Les joueurs à égalité, candidats du deuxième vote. */
  exAequo: string[];
  /** Tour de vote en cours : 1 au premier vote, 2 au deuxième. */
  round: number;
}

export interface Game {
  phase: Phase;
  players: Player[];
  night: NightState;
  day: DayState;
  /** Meneur : a-t-il validé la fin de la nuit ? */
  nightDone: boolean;
  winner: Camp | 'amour' | 'egalite' | null;
  /** Pouvoirs unique à usage unique, déjà consommés dans la partie. */
  usedPowers: RoleId[];
  /**
   * Les trois blasons de Villageois à pouvoir posés face visible au centre de
   * la table. Le Comédien peut en incarner un chaque nuit.
   */
  centerBlasons: RoleId[];
  /** Journal des annonces, pour la relecture. */
  log: string[];
}