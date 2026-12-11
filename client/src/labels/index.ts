import type { ErrorCode } from '../../../shared/protocol';
import type { Level } from '../../../shared/types';
import { formatPoints, ordinal } from '../../../shared/format';
import { plural } from './plural';

export * from './themes';

export const APP_TITLE = 'Quiz entre potes';

export const HEADER = {
  home: 'Crée une room ou rejoins tes potes',
  waiting: "Salle d'attente",
  mysteryLobby: 'Thème mystère, révélé au lancement',
  round: (round: number, count: number, theme: string) =>
    `Question ${round} sur ${count}${theme ? `, ${theme}` : ''}`,
  reveal: (position: number, count: number, theme: string) =>
    `Réponses, question ${position} sur ${count}${theme ? `, ${theme}` : ''}`,
  adjust: 'Bonus et malus',
  podium: 'Classement',
  closed: 'Room fermée',
  room: 'Room',
  offline: 'Hors ligne',
  answered: 'a répondu',
  picking: 'choisit',
  connectionLost: 'Connexion perdue avec le serveur, reconnexion…',
  mysteryHint: "Le thème sera révélé au lancement de la partie, même pour l'organisateur.",
};

export const HOME = {
  nameLabel: 'Ton pseudo',
  joinTitle: 'Rejoindre une room',
  joinLead: "Tape le code à 4 caractères donné par l'organisateur. Pas besoin de compte.",
  codeLabel: 'Code de la room',
  join: 'Rejoindre',
  createTitle: 'Créer une room',
  createLead:
    'Tu choisis le thème, tes potes rejoignent avec un code, et tu mènes la partie et la correction.',
  create: 'Créer une room',
  badCode: 'Le code fait 4 caractères.',
  noName: 'Choisis un pseudo.',
  joining: (code: string) => `Connexion à la room ${code}…`,
  creating: 'Création de la room…',
};

export const HOST_CODE = {
  title: "Code d'organisateur",
  lead: 'Ce serveur demande un code pour créer une room. Il est gardé dans ce navigateur : on ne te le redemandera pas.',
  label: "Code d'organisateur",
  confirm: 'Valider',
  empty: 'Tape le code.',
};

export const ERRORS: Record<ErrorCode, string> = {
  invalid: 'Demande invalide.',
  rate_limited: 'Trop de rooms créées depuis cette adresse : réessaie dans une minute.',
  host_code: "Code d'organisateur incorrect.",
  not_found: 'Room introuvable : vérifie le code.',
  room_full: 'La room est complète (12 joueurs au plus).',
  not_in_room: "Tu n'es plus dans cette room.",
  not_host: "Seul l'organisateur peut faire ça.",
  wrong_phase: 'La partie est déjà passée à la suite.',
  stale: 'La partie est déjà passée à la suite.',
  not_your_turn: "Ce n'est pas ton tour de choisir.",
  not_playing: 'Tu ne joues pas cette partie.',
  no_theme: "Choisis d'abord un thème.",
  theme_unavailable: "Ce thème n'est pas jouable pour l'instant : il est en préparation.",
  no_players: 'Il faut au moins un joueur.',
  server_error: 'Le serveur a rencontré un problème. Réessaie.',
};
export const NO_SERVER = 'Le serveur ne répond pas. Vérifie ta connexion et réessaie.';

export const LOBBY = {
  hostTitle: 'Room',
  invite: 'Tes potes ouvrent ce lien et tapent leur pseudo :',
  copyInvite: "Copier l'invitation",
  inviteCopied: 'Invitation copiée',
  inviteSelected: 'Sélectionnée : copie-la',
  inviteText: (link: string, code: string) => `Rejoins mon quiz : ${link} (code ${code})`,
  players: 'Joueurs',
  nobody: "Personne pour l'instant.",
  you: ' (toi)',
  hostPlays: 'Je joue aussi',
  hostName: 'Ton pseudo',
  closeRoom: 'Fermer la room',
  theme: 'Thème',
  options: 'Options',
  questionCount: 'Nombre de questions',
  timeLimit: 'Temps par question',
  hiddenColors: 'Thèmes cachés',
  hiddenColorsHint:
    "Les cartes face cachée n'ont pas de couleur : on découvre la catégorie en choisissant la carte.",
  rules: 'Barème',
  start: 'Lancer la partie',
  playerTitle: 'Tu es dans la room',
  playerLead: "La partie démarre quand l'organisateur la lance.",
  leave: 'Quitter la room',
  notChosen: "L'organisateur n'a pas encore choisi.",
  data: 'Données',
  dataLead:
    "L'export contient tous les thèmes, les questions et l'historique des parties. L'import les ajoute à ceux du serveur.",
  export: 'Exporter les données',
  import: 'Importer un fichier',
  importing: 'Import en cours…',
  imported: (r: {
    themes: number;
    questions: number;
    played: number;
    games: number;
    ignored: number;
  }) =>
    `Import terminé : ${r.themes} ${plural(r.themes, 'thème', 'thèmes')}, ${r.questions} ${plural(r.questions, 'question', 'questions')}, ${r.played} déjà ${plural(r.played, 'jouée', 'jouées')}, ${r.games} ${plural(r.games, 'partie', 'parties')}, ${r.ignored} ${plural(r.ignored, 'entrée ignorée', 'entrées ignorées')}.`,
  importInvalid: "Ce fichier n'est pas un export du quiz.",
  importTooBig: 'Fichier trop lourd : 10 Mo au plus.',
  transferFailed: "L'opération a échoué. Réessaie.",
  hostCodeWrong: "Code d'organisateur incorrect.",
  hostCodeUnset:
    "Export et import désactivés : aucun code d'organisateur (HOST_CODE) n'est défini sur le serveur.",
};

export const TIME_LABELS: Record<number, string> = {
  20: '20 s',
  30: '30 s',
  45: '45 s',
  60: '1 min',
  90: '1 min 30',
  0: 'Sans limite',
};

export const RULES = [
  ['Bonne réponse', " : 1 point. En chiffres, ½ point si c'est proche."],
  ['Question difficile', ' (★★★) : +1 point.'],
  ['Seul à trouver', ' : +1 point.'],
  ['Pile', " sur une question d'estimation : +1 point."],
  [
    '',
    "Après chaque question, on découvre les réponses et les points de chacun. L'organisateur peut valider, refuser ou ajouter des points.",
  ],
] as const;

export const MODAL = { close: 'Fermer' };

export const PICK = {
  mysteryWas: 'Le thème mystère était :',
  yourTurn: 'À toi de choisir une carte',
  turnOf: (name: string) => `Au tour de ${name} de choisir`,
  random: 'Carte au hasard',
  randomFor: (name: string) => `Au hasard pour ${name}`,
  hostMay: 'Tu peux aussi choisir une carte à sa place.',
  sent: 'Choix envoyé, ça arrive…',
  card: (position: number) => `Carte ${position}`,
};

export const LEVELS: Record<Level, string> = { 1: 'Facile', 2: 'Moyenne', 3: 'Difficile' };
export const stars = (level: Level) => '★'.repeat(level) + '☆'.repeat(3 - level);
export const HARD_BONUS = ', +1 pt bonus';

export const QUESTION = {
  hostWatching: 'Tu ne joues pas cette partie : tu vois ci-dessous qui a répondu.',
  spectator: 'La partie a commencé sans toi : tu regardes.',
  sent: 'Réponse envoyée',
  received: 'Bien reçue. On attend les autres.',
  sending: 'Envoi en cours…',
  choices: 'Choix de réponse',
  numberLabel: 'Ta réponse, en chiffres',
  textLabel: 'Ta réponse',
  sign: 'Changer le signe',
  submit: 'Valider',
  skip: 'Je passe',
  chooseFirst: 'Choisis une réponse, ou passe.',
  writeFirst: 'Écris une réponse, ou passe.',
  status: (got: number, total: number) =>
    `${got} ${plural(got, 'réponse', 'réponses')} sur ${total}`,
  waitingFor: (names: string[]) => `, on attend ${names.join(', ')}`,
  offline: ' (hors ligne)',
  reveal: 'Révéler les réponses',
  end: 'Terminer la partie',
  confirmEndQuestion: 'Confirmer (la question en cours ne compte pas)',
  confirmEnd: 'Confirmer la fin de partie',
  seconds: (left: number) => `${left} s`,
};

export const REVEAL = {
  reviewing: (position: number) => `Tu revois la question ${position}. Les changements comptent.`,
  summary: (right: number, total: number) =>
    right
      ? `${right} ${plural(right, 'bonne réponse', 'bonnes réponses')} sur ${total}`
      : "Personne n'a trouvé",
  hostHint:
    "Touche un verdict pour le changer (faux, ½, juste), ou ajuste avec − et +. Les totaux restent cachés jusqu'au classement.",
  noAnswer: 'Pas de réponse',
  passed: 'Passé',
  manual: {
    1: "Validé par l'organisateur",
    0.5: '½ point accordé',
    0: "Refusé par l'organisateur",
  },
  changeVerdict: 'Changer le verdict',
  verdictOf: (verdict: string, name: string) => `${verdict} : changer le verdict de ${name}`,
  solo: 'Seul à trouver +1',
  pile: 'Pile +1',
  hard: 'Difficile +1',
  host: (delta: number) => `Organisateur ${delta > 0 ? '+' : ''}${formatPoints(delta)}`,
  points: (total: number) => `${total > 0 ? '+' : ''}${formatPoints(total)} pt`,
  minus: (name: string) => `Retirer un point à ${name}`,
  plus: (name: string) => `Ajouter un point à ${name}`,
  backTo: (position: number) => `Revenir à la question ${position}`,
  next: 'Question suivante',
  toAdjust: 'Bonus et malus de fin',
  previous: 'Question précédente',
  hostNext: "L'organisateur passe à la suite.",
  hostBack: "L'organisateur revoit une question précédente.",
};

export const ADJUST = {
  title: 'Bonus et malus de fin de partie',
  hostLead:
    'Un fou rire, une triche, une réponse géniale ? Ajoute ou retire des points avant la révélation. Les scores restent cachés.',
  playerLead:
    "L'organisateur distribue ses derniers bonus et malus. Le classement arrive juste après.",
  value: (value: number) => (value ? `${value > 0 ? '+' : ''}${formatPoints(value)}` : '0'),
  reveal: 'Révéler le classement',
  back: 'Revoir la dernière question',
};

export const PODIUM = {
  title: 'Le classement',
  tie: (names: string[]) => `Égalité au sommet entre ${names.join(' et ')} !`,
  winner: (name: string) => `${name} remporte la partie !`,
  revealPlace: (position: number) => `Révéler la ${ordinal(position)} place`,
  again: 'Nouvelle partie',
  close: 'Fermer la room',
  waiting: 'Le classement se dévoile en partant de la fin…',
  notYet: 'Pas encore révélé',
  score: (total: number) => `${formatPoints(total)} pt${Math.abs(total) > 1 ? 's' : ''}`,
  badges: (mix: boolean) =>
    `Chaque pastille compte les bonnes réponses par ${mix ? 'thème' : 'catégorie'} :`,
  badge: (category: string, count: number) =>
    `${category} : ${count} ${plural(count, 'bonne réponse', 'bonnes réponses')}`,
};

export const CLOSED = {
  title: (code: string) => `La room ${code} est fermée`,
  lead: "Merci d'avoir joué !",
  home: "Retour à l'accueil",
};

export const ROOM = {
  connecting: (code: string) => `Connexion à la room ${code}…`,
};
