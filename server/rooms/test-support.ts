import type { ChoiceQuestion, NumberQuestion, Question, TextQuestion } from '../../shared/types';
import { createRoomState, type GameSetup } from './lobby';
import type { RoomState } from './types';

export const HOST = 'pHOST000001';
export const ALICE = 'pALICE00001';
export const BOB = 'pBOB0000001';

export const choice: ChoiceQuestion = {
  type: 'qcm',
  category: 0,
  level: 3,
  text: 'Quelle est la capitale de l’Australie ?',
  explanation: 'Canberra fut choisie pour départager Sydney et Melbourne.',
  options: ['Canberra', 'Sydney', 'Melbourne', 'Perth'],
  answerIndex: 0,
};

export const trueFalse: ChoiceQuestion = {
  type: 'qcm',
  category: 1,
  level: 1,
  text: 'Le soleil est une étoile.',
  explanation: 'Une naine jaune.',
  options: ['Vrai', 'Faux'],
  answerIndex: 0,
};

export const number: NumberQuestion = {
  type: 'num',
  category: 2,
  level: 2,
  text: 'Combien mesure la tour Eiffel ?',
  explanation: 'Environ 330 mètres avec ses antennes.',
  answer: 330,
  fullRange: [320, 340],
  halfRange: [300, 360],
  unit: 'm',
};

export const words: TextQuestion = {
  type: 'txt',
  category: 3,
  level: 2,
  text: 'Quelle est la plus grande planète du système solaire ?',
  explanation: 'Jupiter, une géante gazeuse.',
  accepted: ['jupiter'],
  rejected: ['saturne'],
  display: 'Jupiter',
};

export const TEST_THEME = {
  id: 't1',
  name: 'Test',
  description: 'Pour les tests',
  categories: ['A', 'B', 'C', 'D', 'E'],
};

/** A game on these questions, in this grid order; stored ids start at 1. */
export const setupWith = (questions: Question[], id = 'g-test'): GameSetup => ({
  id,
  themeId: TEST_THEME.id,
  theme: TEST_THEME,
  mystery: false,
  questions: questions.map((question, i) => ({ id: i + 1, question })),
});

export const lobbyRoom = (): RoomState =>
  createRoomState({ code: 'ABCD', hostPid: HOST, hostName: 'Hôte', hostTokenHash: 'x', now: 0 });

export const online = (...pids: string[]) => new Set(pids);
