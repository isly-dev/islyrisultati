const WEEK = 7 * 24 * 3600 * 1000;

/** Si propone l'app? Mai a chi l'ha già aperta, a chi risponde a un invito o a chi ha chiuso la striscia da meno di 7 giorni. */
export const offerApp = (path: string, installed: boolean, closedAt: number, now: number) =>
  !installed && !/^\/(scarica|p|join|gestore)(\/|$)/.test(path) && now - closedAt >= WEEK;
