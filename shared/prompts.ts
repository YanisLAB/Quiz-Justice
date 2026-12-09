import type { Level, QuestionType } from './types';

export interface PromptTheme {
  /** A base theme's id (« vf », « math »…) or a custom theme's id. */
  id: string;
  name: string;
  description: string;
  categories: readonly string[];
  /** Created by an organizer: its description goes into the prompt. */
  custom: boolean;
}

/** One question to write. */
export interface QuestionSlot {
  level: Level;
  type: QuestionType;
}

export interface CategoryNeed {
  category: number;
  slots: readonly QuestionSlot[];
}

/** Copy-paste prompts ask for a code block; API prompts do not. */
export type PromptTarget = 'paste' | 'api';

const TRUE_FALSE_THEME = 'vf';
const CALCULATION_THEMES = ['math', 'logic'];
const AVOID_PER_CATEGORY = 30;
const AVOID_TEXT_LENGTH = 160;

const TRUE_FALSE_RULE = `- Uniquement des affirmations à juger, au format QCM avec "o":["Vrai","Faux"] dans cet ordre, et "a" = 0 si l'affirmation est vraie, 1 si elle est fausse. À peu près autant de vraies que de fausses, de préférence des vraies qui ont l'air fausses et des fausses qui ont l'air vraies.`;
const CUSTOM_FORMAT_RULE =
  'Si la description du thème demande un format précis (par exemple du vrai ou faux), suis-la.';
const DEMANDING = 'Culture générale exigeante, pas de questions de spécialistes.';

const FORMATS = `Formats exacts :
{"t":"q","l":1,"q":"Question ?","o":["bonne réponse","leurre","leurre","leurre"],"a":0,"x":"…"}  (4 options distinctes, "a" = index de la bonne)
{"t":"q","l":2,"q":"Affirmation à juger.","o":["Vrai","Faux"],"a":1,"x":"…"}  (vrai ou faux : ces 2 options, dans cet ordre)
{"t":"n","l":2,"q":"Question, en précisant l'unité ?","ans":206,"f":[202,210],"h":[180,240],"u":"os","x":"…"}  ("f" = plage qui rapporte 1 point, "h" = plage plus large pour ½ point ; pour une valeur exacte, "f":[206,206])
{"t":"t","l":3,"q":"Question ?","acc":["réponse","variante acceptée"],"rej":["réponse fausse mais proche"],"show":"La réponse","x":"…"}`;

const LEVEL_WORDS: Record<Level, [string, string]> = {
  1: ['facile', 'faciles'],
  2: ['moyenne', 'moyennes'],
  3: ['difficile', 'difficiles'],
};
const TYPE_WORDS: Record<QuestionType, string> = {
  qcm: 'en QCM ("t":"q")',
  num: 'à réponse en chiffres ("t":"n")',
  txt: 'à réponse en un ou deux mots ("t":"t")',
};
const TYPE_ORDER: readonly QuestionType[] = ['qcm', 'num', 'txt'];

const plural = (count: number, one: string, many: string) => (count > 1 ? many : one);

function header(theme: PromptTheme): string {
  const description = theme.custom
    ? `\nDescription du thème, écrite par l'organisateur : ${theme.description || 'aucune, fie-toi au nom du thème.'}`
    : '';
  return `Tu prépares un quiz en français pour un groupe d'amis de 24 à 30 ans qui ont fait des études supérieures. Thème : ${theme.name}.${description}`;
}

/**
 * The legacy rules. With `exact`, the usual 3/4/3 levels and 5/3/2 types per category give way
 * to the breakdown written above them in the prompt.
 */
function rules(theme: PromptTheme, breakdown: 'usual' | 'exact'): string {
  const trueFalse = theme.id === TRUE_FALSE_THEME;
  const lines = [
    "Règles :\n- Uniquement des faits sûrs, vérifiables et sans ambiguïté, une seule bonne réponse possible, rien sur l'actualité de moins d'un an.",
  ];
  if (CALCULATION_THEMES.includes(theme.id)) {
    lines.push("- Vérifie chaque calcul et chaque solution avant de l'écrire.");
  }
  if (breakdown === 'usual') {
    lines.push(
      `- Difficulté par catégorie : 3 faciles (l = 1), 4 moyennes (l = 2), 3 difficiles (l = 3). ${DEMANDING}`,
      trueFalse
        ? TRUE_FALSE_RULE
        : `- Types par catégorie : environ 5 QCM, 3 réponses en chiffres et 2 réponses en un ou deux mots.${theme.custom ? ` ${CUSTOM_FORMAT_RULE}` : ''}`,
    );
  } else {
    const what = trueFalse ? 'Niveaux' : 'Niveaux et types';
    lines.push(`- ${what} : respecte exactement la répartition demandée plus haut. ${DEMANDING}`);
    if (trueFalse) lines.push(TRUE_FALSE_RULE);
    else if (theme.custom) lines.push(`- ${CUSTOM_FORMAT_RULE}`);
  }
  lines.push(`- "x" : une phrase courte qui apprend quelque chose en plus.\n\n${FORMATS}`);
  return lines.join('\n');
}

const joinFrench = (parts: readonly string[]) =>
  parts.length > 1
    ? `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`
    : parts.join('');

function needLine(theme: PromptTheme, need: CategoryNeed): string {
  const withTypes = theme.id !== TRUE_FALSE_THEME;
  const groups = new Map<string, { slot: QuestionSlot; count: number }>();
  const sorted = [...need.slots].sort(
    (a, b) => a.level - b.level || TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type),
  );
  for (const slot of sorted) {
    const key = withTypes ? `${slot.level}-${slot.type}` : String(slot.level);
    const group = groups.get(key) ?? { slot, count: 0 };
    group.count++;
    groups.set(key, group);
  }
  const parts = [...groups.values()].map(({ slot, count }) => {
    const level = `${count} ${LEVEL_WORDS[slot.level][count > 1 ? 1 : 0]} (l = ${slot.level})`;
    return withTypes ? `${level} ${TYPE_WORDS[slot.type]}` : level;
  });
  const total = need.slots.length;
  const name = theme.categories[need.category] ?? '';
  return `- ${need.category} = ${name} : ${total} ${plural(total, 'question', 'questions')}, soit ${joinFrench(parts)}`;
}

function avoidBlock(needs: readonly CategoryNeed[], existing: readonly (readonly string[])[]) {
  const lines = needs.flatMap(({ category }) =>
    (existing[category] ?? [])
      .slice(-AVOID_PER_CATEGORY)
      .map((text) => `- [${category}] ${text.slice(0, AVOID_TEXT_LENGTH)}`),
  );
  return lines.length
    ? `\n\nQuestions déjà jouées, à ne pas reprendre ni reformuler :\n${lines.join('\n')}`
    : '';
}

/**
 * Asks for exactly the missing questions of a theme, category by category, with their levels
 * and types. `existing[c]` lists the theme's questions in category c, oldest first.
 */
export function reservePrompt(
  theme: PromptTheme,
  needs: readonly CategoryNeed[],
  existing: readonly (readonly string[])[],
  target: PromptTarget,
): string {
  const requested = needs.filter((need) => need.slots.length > 0);
  const count = requested.reduce((sum, need) => sum + need.slots.length, 0);
  const what = plural(count, 'question NOUVELLE', 'questions NOUVELLES');
  const by =
    theme.id === TRUE_FALSE_THEME ? 'par catégorie et niveau' : 'par catégorie, niveau et type';
  const objects = plural(count, 'objet', 'objets');
  const codeBlock = target === 'paste' ? ', dans un seul bloc de code' : '';
  return `${header(theme)}
Écris exactement ${count} ${what}. Chaque objet porte "c", le numéro de sa catégorie. Répartition exacte, ${by} :
${requested.map((need) => needLine(theme, need)).join('\n')}${avoidBlock(requested, existing)}

${rules(theme, 'exact')}

Réponds uniquement par un tableau JSON de ${count} ${objects} (chacun avec "c")${codeBlock}, sans aucun autre texte.`;
}

function newTheme(name: string, description: string): PromptTheme {
  return {
    id: 'new',
    name: name.trim(),
    description: description.trim(),
    categories: [],
    custom: true,
  };
}

/** Copy-paste prompt for a new theme: the AI picks the 5 categories and writes the 50 questions. */
export function newThemePrompt(name: string, description: string): string {
  const theme = newTheme(name, description);
  return `${header({ ...theme, name: theme.name || '(à remplir)' })}

1. Choisis 5 catégories qui couvrent bien ce thème et qui ne se recoupent pas (2 à 5 mots chacune).
2. Écris 50 questions : 10 par catégorie. Chaque objet porte "c", le numéro de sa catégorie (0 à 4, dans l'ordre de ta liste).

${rules(theme, 'usual')}

Réponds uniquement par un objet JSON de cette forme, dans un seul bloc de code, sans aucun autre texte :
{"cats":["catégorie 0","catégorie 1","catégorie 2","catégorie 3","catégorie 4"],"questions":[ les 50 objets ]}`;
}

/** First Gemini request for a new theme: its 5 categories. */
export function newThemeCategoriesPrompt(name: string, description: string): string {
  return `${header(newTheme(name, description))}
Propose 5 catégories qui couvrent bien ce thème et qui ne se recoupent pas (2 à 5 mots chacune). Réponds uniquement par un objet JSON {"cats":["…","…","…","…","…"]}, sans aucun autre texte.`;
}
