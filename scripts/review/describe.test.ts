import { describe as group, expect, it } from 'vitest';
import type { Question } from '../../shared/types';
import { describe, type ReviewEntry } from './describe';

const entry = (question: Question, playCount = 0): ReviewEntry => ({
  id: 42,
  themeName: 'Sciences',
  categoryName: 'Espace',
  question,
  addedAt: Date.UTC(2026, 11, 11, 9, 0),
  playCount,
});

const common = { category: 1, explanation: 'Parce que.' } as const;

group('describe', () => {
  it('shows a choice question with its options and the right one marked', () => {
    const lines = describe(
      entry({
        ...common,
        level: 1,
        type: 'qcm',
        text: 'Quelle planète est la plus grosse ?',
        options: ['Mars', 'Jupiter', 'Vénus', 'Terre'],
        answerIndex: 1,
      }),
      1,
    );
    expect(lines[0]).toBe('1. Sciences › Espace');
    expect(lines[1]).toMatch(/^Niveau facile · QCM · n° 42, ajoutée le .*, jamais jouée$/);
    expect(lines).toContain('Énoncé : Quelle planète est la plus grosse ?');
    expect(lines).toContain('  1. Mars');
    expect(lines).toContain('  2. Jupiter   ← bonne réponse');
    expect(lines).toContain('Bonne réponse : Jupiter');
    expect(lines.at(-1)).toBe('Explication : Parce que.');
  });

  it('shows a number question with its ranges and how it is read', () => {
    const lines = describe(
      entry(
        {
          ...common,
          level: 3,
          type: 'num',
          text: 'En quelle année ?',
          answer: -44,
          fullRange: [-44, -44],
          halfRange: [-50, -40],
          unit: '',
          year: true,
          pileMargin: 0,
          conversions: [
            { factor: -1, label: '' },
            { factor: 1000, label: ' en km' },
          ],
        },
        2,
      ),
      3,
    );
    expect(lines[1]).toMatch(/^Niveau difficile · réponse en chiffres · .*, jouée 2 fois$/);
    expect(lines).toContain('Bonne réponse : -44');
    expect(lines).toContain('Tolérance : 1 pt pour -44 pile, ½ pt entre -50 et -40.');
    expect(lines).toContain(
      'Lecture : année ; marge du bonus « Pile » : 0 ; aussi lu × −1 ; aussi lu × 1\u202f000 (en km)',
    );
  });

  it('shows the value behind a number displayed as text', () => {
    const lines = describe(
      entry({
        ...common,
        level: 2,
        type: 'num',
        text: 'Combien d’habitants ?',
        answer: 160,
        fullRange: [150, 170],
        halfRange: [140, 180],
        unit: 'millions',
        display: '160 millions',
        inMillions: true,
      }),
      1,
    );
    expect(lines).toContain('Bonne réponse : 160 millions (valeur 160)');
    expect(lines).toContain('Lecture : en millions (100 000 et plus divisé par un million)');
  });

  it('shows the accepted and rejected answers of a text question', () => {
    const lines = describe(
      entry({
        ...common,
        level: 2,
        type: 'txt',
        text: 'Quelle planète ?',
        accepted: ['Jupiter', 'la planète Jupiter'],
        rejected: [],
        display: 'Jupiter',
      }),
      1,
    );
    expect(lines).toContain('Bonne réponse : Jupiter');
    expect(lines).toContain(
      "Tolérance : acceptées Jupiter · la planète Jupiter ; refusées (aucune). Les petites fautes d'orthographe sont acceptées.",
    );
  });
});
