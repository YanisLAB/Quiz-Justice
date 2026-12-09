import { describe, expect, it } from 'vitest';
import { SEED } from '../../server/test-support';
import { loadLegacyData } from './load';
import { SEED_CORRECTIONS, buildSeed } from './seed';

const data = loadLegacyData();

describe('seed extraction', () => {
  it('matches the files in data/seed', () => {
    expect(buildSeed(data)).toEqual(SEED);
  });

  it('removes « meduse boite » from the accepted answers, and keeps « meduse » rejected', () => {
    const nature = buildSeed(data).find((theme) => theme.id === 'nature');
    const jellyfish = nature?.questions.find((q) => q.text === SEED_CORRECTIONS[0].text);
    expect(jellyfish).toMatchObject({
      accepted: ['guepe de mer', 'cubomeduse', 'chironex', 'box jellyfish'],
      rejected: ['meduse', 'physalie', 'galere portugaise'],
    });
  });

  it('refuses incomplete or unknown data', () => {
    expect(() => buildSeed({ ...data, themes: data.themes.slice(1) })).toThrow(/9 thèmes/);
    const short = { ...data.questions, pop: data.questions.pop.slice(1) };
    expect(() => buildSeed({ ...data, questions: short })).toThrow(/pop : 49 questions/);
    const extra = { ...data.questions, pop: [{ ...data.questions.pop[0], bn: 1 }, ...data.questions.pop.slice(1)] };
    expect(() => buildSeed({ ...data, questions: extra })).toThrow(/Champs inconnus bn/);
  });

  it('refuses a correction that no longer applies', () => {
    const withoutJellyfish = {
      ...data.questions,
      nature: data.questions.nature.filter((q) => q.q !== SEED_CORRECTIONS[0].text),
    };
    expect(() => buildSeed({ ...data, questions: withoutJellyfish })).toThrow(/Correction impossible/);
  });
});
