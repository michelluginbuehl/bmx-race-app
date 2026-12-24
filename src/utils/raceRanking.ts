export const normalizeRaceStatus = (value: any) =>
  String(value || "").trim().toUpperCase();

// Ab so vielen DNS bzw. DNF in den drei Vorläufen fällt ein Fahrer aus der Wertung.
const EXCLUSION_DNS_COUNT = 2;
const EXCLUSION_DNF_COUNT = 3;

const isExcludedByPreliminaryRuns = (runs: Record<string | number, any> = {}) => {
  const count = (status: string) =>
    [0, 1, 2].filter((runIndex) => normalizeRaceStatus(runs?.[runIndex]) === status).length;
  return count("DNS") >= EXCLUSION_DNS_COUNT || count("DNF") >= EXCLUSION_DNF_COUNT;
};

export const shouldIncludePreliminaryRankingRow = (runs: Record<string | number, any> = {}) =>
  !isExcludedByPreliminaryRuns(runs);

// Ausgeschlossene Fahrer aus den gespeicherten Moto-Resultaten (Schlüssel: Kategorie_Moto_Lauf).
export const getExcludedRiderIds = (results: Record<string, any> = {}) => {
  const runsByRider: Record<string, Record<string, any>> = {};
  Object.entries(results || {}).forEach(([key, rows]) => {
    const runIndex = key.split("_").slice(-2)[0];
    (Array.isArray(rows) ? rows : []).forEach((row: any) => {
      (runsByRider[String(row.riderId)] ??= {})[runIndex] = row.status;
    });
  });
  return new Set(Object.keys(runsByRider).filter((id) => isExcludedByPreliminaryRuns(runsByRider[id])));
};

const getResultStatusOrder = (status: any) => {
  const value = normalizeRaceStatus(status);
  if (value === "DNF") return 1;
  if (value === "DNS") return 2;
  if (value === "DSQ") return 3;
  return 0;
};

const compareResultRows = (a: any, b: any) => {
  const statusDiff = getResultStatusOrder(a.status) - getResultStatusOrder(b.status);
  if (statusDiff !== 0) return statusDiff;
  return Number(a.rank || 999) - Number(b.rank || 999);
};

// Reihenfolge innerhalb eines einzelnen Laufs (Halbfinal oder Final).
export const sortRaceResultRows = (rows: any[]) => [...rows].sort(compareResultRows);

// Reihenfolge über alle Finals: DNF und DNS bleiben in ihrem Final (DNS zuletzt) und fallen
// nicht hinter das nächste Final zurück. Nur DSQ steht am Schluss der ganzen Rangliste.
export const sortFinalRankingRows = (rows: any[], roundOrder: readonly string[]) => {
  const isDsq = (row: any) => (normalizeRaceStatus(row.status) === "DSQ" ? 1 : 0);
  return [...rows].sort(
    (a, b) =>
      isDsq(a) - isDsq(b) ||
      roundOrder.indexOf(a.roundName) - roundOrder.indexOf(b.roundName) ||
      compareResultRows(a, b),
  );
};
