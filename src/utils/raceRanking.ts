export const normalizeRaceStatus = (value: any) =>
  String(value || "").trim().toUpperCase();

export const hasDnsInAllThreePreliminaryMotos = (runs: Record<string | number, any> = {}) =>
  [0, 1, 2].every((runIndex) => normalizeRaceStatus(runs?.[runIndex]) === "DNS");

export const shouldIncludePreliminaryRankingRow = (runs: Record<string | number, any> = {}) =>
  !hasDnsInAllThreePreliminaryMotos(runs);

const getResultStatusOrder = (status: any) => {
  const value = normalizeRaceStatus(status);
  if (value === "DNF" || value === "DNS") return 1;
  if (value === "DSQ") return 2;
  return 0;
};

const compareResultRows = (a: any, b: any) => {
  const statusDiff = getResultStatusOrder(a.status) - getResultStatusOrder(b.status);
  if (statusDiff !== 0) return statusDiff;
  return Number(a.rank || 999) - Number(b.rank || 999);
};

// Reihenfolge innerhalb eines einzelnen Laufs (Halbfinal oder Final).
export const sortRaceResultRows = (rows: any[]) => [...rows].sort(compareResultRows);

// Reihenfolge über alle Finals: Ein DNF bleibt in seinem Final und fällt nicht hinter
// das nächste Final zurück. Nur DSQ steht am Schluss der ganzen Rangliste.
export const sortFinalRankingRows = (rows: any[], roundOrder: readonly string[]) => {
  const isDsq = (row: any) => (normalizeRaceStatus(row.status) === "DSQ" ? 1 : 0);
  return [...rows].sort(
    (a, b) =>
      isDsq(a) - isDsq(b) ||
      roundOrder.indexOf(a.roundName) - roundOrder.indexOf(b.roundName) ||
      compareResultRows(a, b),
  );
};
