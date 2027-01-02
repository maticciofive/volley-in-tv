/**
 * Coppe europee che si possono seguire come un campionato. Nel calendario le loro gare stanno
 * sotto SuperLega o A1 femminile: qui la coppa si riconosce dal codice della gara.
 */
export interface EuropeanCup { code: string; name: string; competition: 'superlega' | 'a1f'; matchPrefix: string }

export const EUROPEAN_CUPS: EuropeanCup[] = [
  { code: 'clm', name: 'Champions League maschile', competition: 'superlega', matchPrefix: 'cev-champions-league-men-' },
  { code: 'clf', name: 'Champions League femminile', competition: 'a1f', matchPrefix: 'cev-champions-league-women-' },
  { code: 'cevm', name: 'CEV Cup maschile', competition: 'superlega', matchPrefix: 'cev-cev-volleyball-cup-men-' },
  { code: 'cevf', name: 'CEV Cup femminile', competition: 'a1f', matchPrefix: 'cev-cev-volleyball-cup-women-' },
  { code: 'chm', name: 'Challenge Cup maschile', competition: 'superlega', matchPrefix: 'cev-cev-volleyball-challenge-cup-men-' },
  { code: 'chf', name: 'Challenge Cup femminile', competition: 'a1f', matchPrefix: 'cev-cev-volleyball-challenge-cup-women-' },
];

export const europeanCupOf = (matchId: string | undefined): EuropeanCup | undefined =>
  matchId?.startsWith('cev-') ? EUROPEAN_CUPS.find(cup => matchId.startsWith(cup.matchPrefix)) : undefined;
