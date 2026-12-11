import type { GenerationError } from '../../../shared/generation';
import { plural } from './plural';

export const THEMES = {
  own: 'perso',
  mystery: 'Thème mystère',
  mysteryDesc: (count: number) => `Un des ${count} thèmes tiré au hasard, révélé au lancement.`,
  mysteryOn: 'Tiré au sort : même toi, tu ne sais pas lequel.',
  mysteryPlayer: 'Un des thèmes, tiré au hasard et révélé au lancement.',
  mixDesc:
    'Les questions sont tirées au hasard dans tous les thèmes, en priorité celles jamais jouées.',
  add: '+ Nouveau thème',
  addDesc:
    "Décris ton thème en une phrase : l'IA choisit les catégories et écrit les 50 questions.",
  manage: 'Gérer',
  manageLabel: (name: string) => `Gérer le thème ${name}`,
  fresh: (fresh: number, total: number) => `${fresh} / ${total} nouvelles`,
  preparing: (missing: number) =>
    `En préparation : il manque ${missing} ${plural(missing, 'question', 'questions')}`,
  generating: (count: number) => `${count} en cours de génération`,
  lastPlayed: (date: string) => `Dernière partie le ${date}`,
  neverPlayed: 'Jamais joué',
};

export const THEME_MODAL = {
  missingTitle: (missing: number) =>
    `Il manque ${missing} ${plural(missing, 'question', 'questions')}`,
  missingLead: (name: string) =>
    `La réserve du thème « ${name} » n'a pas 10 questions jamais jouées dans chaque catégorie. Tu peux la compléter maintenant, ou jouer quand même : des questions déjà jouées pourront revenir.`,
  completeNow: 'Compléter maintenant',
  playAnyway: 'Jouer quand même',
  play: 'Jouer ce thème',
  preparingTitle: (name: string) => `${name}\u00a0: en préparation`,
  preparingLead: (missing: number) =>
    `Ce thème n'est pas encore jouable : il faut au moins 10 questions par catégorie. Il en manque ${missing}.`,
  reserve: 'Réserve',
  category: (fresh: number, total: number) => `${fresh} / 10 nouvelles, ${total} en tout`,
  complete: 'Compléter',
  delete: 'Supprimer ce thème',
  confirmDelete: 'Confirmer : supprimer ce thème et ses questions',
  completeTitle: (name: string) => `Compléter : ${name}`,
  completeLead: (missing: number) =>
    `Il manque ${missing} ${plural(missing, 'question', 'questions')} pour avoir 10 questions jamais jouées dans chaque catégorie.`,
  full: 'La réserve est pleine : 10 questions jamais jouées dans chaque catégorie.',
  importQuestions: 'Importer les questions',
  added: (count: number) =>
    `${count} ${plural(count, 'question ajoutée', 'questions ajoutées')} à la réserve.`,
  loading: 'Chargement de la réserve…',
};

export const PROMPT_STEPS = {
  title: 'Avec ton compte Claude, gratuit',
  steps: [
    'Copie la consigne ci-dessous.',
    'Colle-la dans une nouvelle conversation sur claude.ai.',
    'Copie toute la réponse de Claude et colle-la ici.',
  ],
  copy: 'Copier la consigne',
  copied: 'Consigne copiée',
  selected: 'Sélectionnée : copie-la',
  open: 'Ouvrir claude.ai',
  show: 'Voir la consigne',
  promptLabel: 'Consigne pour Claude',
  answer: 'Réponse de Claude',
  answerPlaceholder: 'Colle ici la réponse complète de Claude',
  noJson:
    'Je ne trouve pas la réponse JSON dans ce texte. Colle toute la réponse de Claude, de la première { à la dernière }.',
  noArray:
    'Je ne trouve pas de liste JSON dans ce texte. Colle toute la réponse de Claude, du [ au ].',
  unavailable: "Le serveur n'a pas pu traiter cette réponse. Réessaie dans un instant.",
};

export const NEW_THEME = {
  title: 'Nouveau thème',
  name: 'Nom du thème',
  namePlaceholder: 'Par exemple : Cinéma français',
  description: 'En une ou deux phrases, ce que tu veux dedans',
  descriptionPlaceholder:
    "Par exemple : les films et les acteurs français des années 90 à aujourd'hui, avec quelques nanars cultes.",
  hint: "L'IA choisit 5 catégories et écrit 50 questions. Le thème est enregistré sur le serveur, avec les autres.",
  create: 'Créer le thème',
  noName: 'Donne un nom à ton thème.',
  duplicate: 'Un thème porte déjà ce nom : choisis-en un autre.',
  noCategories:
    'Il manque les 5 catégories dans cette réponse. Recopie la consigne complète dans Claude.',
  tooFew: (valid: number, total: number) =>
    `Seulement ${valid} ${plural(valid, 'question valide', 'questions valides')} sur ${total}. Demande à Claude de compléter, ou réessaie.`,
};

export const GEMINI = {
  summary: 'Ou en automatique, avec Gemini',
  generate: 'Générer automatiquement',
  stop: 'Arrêter',
  retry: 'Relancer',
  help: 'Gratuit, quota limité chaque jour. Peut prendre quelques minutes.',
  hostCodeUnset:
    "Génération automatique désactivée : aucun code d'organisateur (HOST_CODE) n'est défini sur le serveur.",
  categories: 'Choix des 5 catégories',
  steps: {
    waiting: 'En attente',
    running: (model: string) => `Gemini écrit… (${model})`,
    retrying: (model: string) => `Nouvel essai avec ${model}…`,
    ready: 'Prête',
    failed: 'Échec',
  },
  /** Questions added to a category that did not get all it missed. */
  partial: (added: number, wanted: number) => `Échec : ${added} / ${wanted}`,
  queued: 'En attente : une autre génération est en cours.',
  closeHint: 'Tu peux fermer cette fenêtre : la génération continue sur le serveur.',
  done: 'Génération terminée : la réserve est complète.',
  stopped: 'Génération arrêtée.',
  errors: {
    quota: 'Quota gratuit du jour atteint : réessaie demain ou utilise le copier-coller.',
    key: 'Clé Gemini refusée ou invalide.',
    unavailable: 'Gemini est surchargé : réessaie dans un moment.',
    categories: "Gemini n'a pas proposé 5 catégories : relance.",
    duplicate: NEW_THEME.duplicate,
    incomplete: 'Certaines catégories ont échoué. Relance pour ne refaire que celles-ci.',
    deleted: 'Ce thème a été supprimé pendant la génération.',
  } satisfies Record<GenerationError, string>,
};

/** Refused theme actions, by error code from the server. */
export const THEME_ERRORS: Record<string, string> = {
  not_found: "Ce thème n'existe plus.",
  base_theme: 'Les thèmes de base ne peuvent pas être supprimés.',
  invalid_name: 'Donne un nom à ton thème (2 à 40 caractères).',
  duplicate: NEW_THEME.duplicate,
  no_json: PROMPT_STEPS.noJson,
  no_array: PROMPT_STEPS.noArray,
  no_categories: NEW_THEME.noCategories,
  none_valid:
    'Aucune question valide et nouvelle dans cette réponse. Demande à Claude de compléter, ou réessaie.',
  full: 'La réserve est déjà pleine : rien à ajouter.',
  gemini_unset: "La génération automatique n'est pas configurée sur ce serveur.",
};
