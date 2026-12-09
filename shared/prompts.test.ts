import { describe, expect, it } from 'vitest';
import {
  newThemeCategoriesPrompt,
  newThemePrompt,
  reservePrompt,
  type CategoryNeed,
  type PromptTheme,
} from './prompts';

const pop: PromptTheme = {
  id: 'pop',
  name: 'Pop culture',
  description: 'Cinéma, séries, musique, jeux vidéo, manga et BD.',
  categories: ['Cinéma', 'Séries', 'Musique', 'Jeux vidéo', 'Manga et BD'],
  custom: false,
};
const trueFalse: PromptTheme = {
  id: 'vf',
  name: 'Vrai ou faux',
  description: '',
  categories: ['Idées reçues', 'Légendes urbaines', 'Corps humain', 'Animaux', 'Faits marquants'],
  custom: false,
};
const astronomy: PromptTheme = {
  id: 't42',
  name: 'Astronomie',
  description: 'Planètes et étoiles',
  categories: ['Planètes', 'Étoiles', 'Missions', 'Histoire', 'Instruments'],
  custom: true,
};

describe('reservePrompt', () => {
  it('asks for exactly the missing questions, with the legacy rules', () => {
    const needs: CategoryNeed[] = [
      {
        category: 1,
        slots: [
          { level: 2, type: 'qcm' },
          { level: 1, type: 'txt' },
          { level: 2, type: 'qcm' },
        ],
      },
    ];
    const existing = [[], ["Quelle est l'étoile la plus proche ?"]];
    expect(reservePrompt(astronomy, needs, existing, 'api'))
      .toBe(`Tu prépares un quiz en français pour un groupe d'amis de 24 à 30 ans qui ont fait des études supérieures. Thème : Astronomie.
Description du thème, écrite par l'organisateur : Planètes et étoiles
Écris exactement 3 questions NOUVELLES. Chaque objet porte "c", le numéro de sa catégorie. Répartition exacte, par catégorie, niveau et type :
- 1 = Étoiles : 3 questions, soit 1 facile (l = 1) à réponse en un ou deux mots ("t":"t") et 2 moyennes (l = 2) en QCM ("t":"q")

Questions déjà jouées, à ne pas reprendre ni reformuler :
- [1] Quelle est l'étoile la plus proche ?

Règles :
- Uniquement des faits sûrs, vérifiables et sans ambiguïté, une seule bonne réponse possible, rien sur l'actualité de moins d'un an.
- Niveaux et types : respecte exactement la répartition demandée plus haut. Culture générale exigeante, pas de questions de spécialistes.
- Si la description du thème demande un format précis (par exemple du vrai ou faux), suis-la.
- "x" : une phrase courte qui apprend quelque chose en plus.

Formats exacts :
{"t":"q","l":1,"q":"Question ?","o":["bonne réponse","leurre","leurre","leurre"],"a":0,"x":"…"}  (4 options distinctes, "a" = index de la bonne)
{"t":"q","l":2,"q":"Affirmation à juger.","o":["Vrai","Faux"],"a":1,"x":"…"}  (vrai ou faux : ces 2 options, dans cet ordre)
{"t":"n","l":2,"q":"Question, en précisant l'unité ?","ans":206,"f":[202,210],"h":[180,240],"u":"os","x":"…"}  ("f" = plage qui rapporte 1 point, "h" = plage plus large pour ½ point ; pour une valeur exacte, "f":[206,206])
{"t":"t","l":3,"q":"Question ?","acc":["réponse","variante acceptée"],"rej":["réponse fausse mais proche"],"show":"La réponse","x":"…"}

Réponds uniquement par un tableau JSON de 3 objets (chacun avec "c"), sans aucun autre texte.`);
  });

  it('details several categories and skips those with nothing missing', () => {
    const needs: CategoryNeed[] = [
      {
        category: 0,
        slots: [
          { level: 3, type: 'num' },
          { level: 1, type: 'qcm' },
          { level: 3, type: 'num' },
        ],
      },
      { category: 3, slots: [{ level: 2, type: 'txt' }] },
      { category: 4, slots: [] },
    ];
    const existing = [['Ancienne 0'], [], [], ['Ancienne 3'], ['Ancienne 4']];
    const prompt = reservePrompt(pop, needs, existing, 'paste');
    expect(prompt).toContain('Thème : Pop culture.\nÉcris exactement 4 questions NOUVELLES.');
    expect(prompt).not.toContain('Description du thème');
    expect(prompt).toContain(
      '- 0 = Cinéma : 3 questions, soit 1 facile (l = 1) en QCM ("t":"q") et 2 difficiles (l = 3) à réponse en chiffres ("t":"n")\n' +
        '- 3 = Jeux vidéo : 1 question, soit 1 moyenne (l = 2) à réponse en un ou deux mots ("t":"t")\n\n',
    );
    expect(prompt).not.toContain('- 4 = ');
    expect(prompt).toContain('- [0] Ancienne 0\n- [3] Ancienne 3\n');
    expect(prompt).not.toContain('Ancienne 4');
    expect(prompt).not.toContain('format précis');
    expect(
      prompt.endsWith(
        'Réponds uniquement par un tableau JSON de 4 objets (chacun avec "c"), dans un seul bloc de code, sans aucun autre texte.',
      ),
    ).toBe(true);
  });

  it('agrees in number with a single question', () => {
    const prompt = reservePrompt(
      pop,
      [{ category: 2, slots: [{ level: 1, type: 'qcm' }] }],
      [],
      'api',
    );
    expect(prompt).toContain('Écris exactement 1 question NOUVELLE.');
    expect(prompt).toContain('- 2 = Musique : 1 question, soit 1 facile (l = 1) en QCM');
    expect(prompt).toContain('tableau JSON de 1 objet (chacun avec "c"), sans aucun autre texte.');
    expect(prompt).not.toContain('Questions déjà jouées');
  });

  it('lists the 30 latest questions of each category, cut at 160 characters', () => {
    const texts = Array.from({ length: 35 }, (_, i) => `Question ${i}`);
    texts.push('L'.repeat(200));
    const prompt = reservePrompt(
      pop,
      [{ category: 0, slots: [{ level: 1, type: 'qcm' }] }],
      [texts],
      'api',
    );
    expect(prompt).not.toContain('- [0] Question 5\n');
    expect(prompt).toContain('- [0] Question 6\n');
    expect(prompt).toContain(`- [0] ${'L'.repeat(160)}\n`);
    expect(prompt).not.toContain('L'.repeat(161));
  });

  it('keeps the true-or-false rule and only details levels for the « vf » theme', () => {
    const slots = [
      { level: 1, type: 'qcm' },
      { level: 3, type: 'qcm' },
      { level: 3, type: 'qcm' },
    ] as const;
    const prompt = reservePrompt(trueFalse, [{ category: 2, slots }], [], 'api');
    expect(prompt).toContain('Répartition exacte, par catégorie et niveau :');
    expect(prompt).toContain(
      '- 2 = Corps humain : 3 questions, soit 1 facile (l = 1) et 2 difficiles (l = 3)\n',
    );
    expect(prompt).toContain('- Niveaux : respecte exactement la répartition demandée plus haut.');
    expect(prompt).toContain(
      '- Uniquement des affirmations à juger, au format QCM avec "o":["Vrai","Faux"] dans cet ordre',
    );
    expect(prompt).not.toContain('Types par catégorie');
  });

  it('asks to check calculations for maths and logic', () => {
    const maths = { ...pop, id: 'math', name: 'Maths' };
    const need = [{ category: 0, slots: [{ level: 2, type: 'num' }] }] as const;
    expect(reservePrompt(maths, need, [], 'api')).toContain(
      "\n- Vérifie chaque calcul et chaque solution avant de l'écrire.\n",
    );
    expect(reservePrompt(pop, need, [], 'api')).not.toContain('Vérifie chaque calcul');
  });

  it('says when a custom theme has no description', () => {
    const prompt = reservePrompt(
      { ...astronomy, description: '' },
      [{ category: 0, slots: [{ level: 1, type: 'qcm' }] }],
      [],
      'api',
    );
    expect(prompt).toContain(
      "Description du thème, écrite par l'organisateur : aucune, fie-toi au nom du thème.",
    );
  });
});

describe('new theme prompts', () => {
  it('ask for 5 categories and 50 questions, with the usual breakdown', () => {
    const prompt = newThemePrompt('  Astronomie ', ' Planètes ');
    expect(prompt).toContain(
      "Thème : Astronomie.\nDescription du thème, écrite par l'organisateur : Planètes\n\n1. Choisis 5 catégories",
    );
    expect(prompt).toContain(
      '- Difficulté par catégorie : 3 faciles (l = 1), 4 moyennes (l = 2), 3 difficiles (l = 3).',
    );
    expect(prompt).toContain(
      '- Types par catégorie : environ 5 QCM, 3 réponses en chiffres et 2 réponses en un ou deux mots. Si la description du thème demande un format précis (par exemple du vrai ou faux), suis-la.',
    );
    expect(prompt).toContain('"questions":[ les 50 objets ]}');
  });

  it('show a placeholder until the theme has a name', () => {
    expect(newThemePrompt('', '')).toContain('Thème : (à remplir).');
    expect(newThemeCategoriesPrompt('', '')).toContain('Thème : .');
  });

  it('ask Gemini for the categories alone', () => {
    expect(newThemeCategoriesPrompt('Astronomie', '')).toBe(
      `Tu prépares un quiz en français pour un groupe d'amis de 24 à 30 ans qui ont fait des études supérieures. Thème : Astronomie.
Description du thème, écrite par l'organisateur : aucune, fie-toi au nom du thème.
Propose 5 catégories qui couvrent bien ce thème et qui ne se recoupent pas (2 à 5 mots chacune). Réponds uniquement par un objet JSON {"cats":["…","…","…","…","…"]}, sans aucun autre texte.`,
    );
  });
});
