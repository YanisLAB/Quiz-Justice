export const GRADE_REASONS = {
  noAnswer: 'Pas de réponse',
  skipped: 'Passé',
  right: 'Bonne réponse',
  wrong: 'Raté',
  typo: "Accepté malgré l'orthographe",
  notNumber: 'Pas un nombre',
  pile: 'Pile !',
  inRange: 'Dans la tolérance',
  close: 'Pas loin',
  wrongSign: 'Bon chiffre, mauvais signe',
} as const;

export const TOLERANCE = {
  text: "Les petites fautes d'orthographe sont acceptées.",
  exact: (value: string) => `1 pt pour ${value} pile`,
  full: (min: string, max: string) => `1 pt entre ${min} et ${max}`,
  half: (min: string, max: string) => `, ½ pt entre ${min} et ${max}`,
  sentence: (full: string, half: string, pileBonus: boolean) =>
    `Tolérance : ${full}${half}.${pileBonus ? ' Valeur exacte : bonus « Pile ».' : ''}`,
} as const;

export const MIX_THEME_NAME = 'Mix de tous les thèmes';
export const MIX_THEME_DESCRIPTION = 'Des questions tirées au hasard dans tous les thèmes.';
