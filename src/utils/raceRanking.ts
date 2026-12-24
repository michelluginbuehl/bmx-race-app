export const normalizeRaceStatus = (value: any) =>
  String(value || "").trim().toUpperCase();

// Ab so vielen DNS in den drei Vorläufen fällt ein Fahrer aus der Wertung.
const MAX_PRELIMINARY_DNS = 2;

const isExcludedByPreliminaryDns = (runs: Record<string | number, any> = {}) =>
  [0, 1, 2].filter((runIndex) => normalizeRaceStatus(runs?.[runIndex]) === "DNS").length >= MAX_PRELIMINARY_DNS;

export const shouldIncludePreliminaryRankingRow = (runs: Record<string | number, any> = {}) =>
  !isExcludedByPreliminaryDns(runs);

// Ausgeschlossene Fahrer aus den gespeicherten Moto-Resultaten (Schlüssel: Kategorie_Moto_Lauf).
export const getExcludedRiderIds = (results: Record<string, any> = {}) => {
  const runsByRider: Record<string, Record<string, any>> = {};
  Object.entries(results || {}).forEach(([key, rows]) => {
    const runIndex = key.split("_").slice(-2)[0];
    (Array.isArray(rows) ? rows : []).forEach((row: any) => {
      (runsByRider[String(row.riderId)] ??= {})[runIndex] = row.status;
    });
  });
  return new Set(Object.keys(runsByRider).filter((id) => isExcludedByPreliminaryDns(runsByRider[id])));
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
