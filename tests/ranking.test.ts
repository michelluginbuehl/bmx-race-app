import { describe, expect, it } from "vitest";
import {
  hasDnsInAllThreePreliminaryMotos,
  shouldIncludePreliminaryRankingRow,
  sortFinalRankingRows,
} from "../src/utils/raceRanking";

describe("preliminary DNS ranking rules", () => {
  it("excludes a rider only when all three motos are DNS", () => {
    expect(hasDnsInAllThreePreliminaryMotos({ 0: "DNS", 1: "DNS", 2: "DNS" })).toBe(true);
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNS", 1: "DNS", 2: "DNS" })).toBe(false);
  });

  it("keeps DNF + DNS + DNS in the ranking", () => {
    expect(hasDnsInAllThreePreliminaryMotos({ 0: "DNF", 1: "DNS", 2: "DNS" })).toBe(false);
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNF", 1: "DNS", 2: "DNS" })).toBe(true);
  });

  it("keeps riders who started or have an unfinished set of motos", () => {
    expect(shouldIncludePreliminaryRankingRow({ 0: 4, 1: "DNS", 2: "DNF" })).toBe(true);
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNS" })).toBe(true);
  });
});

describe("final ranking order", () => {
  const rounds = ["A-Final", "B-Final", "C-Final"];
  const row = (riderId: string, roundName: string, rank: number, status = "") => ({ riderId, roundName, rank, status });
  const order = (rows: any[]) => sortFinalRankingRows(rows, rounds).map((r) => r.riderId);

  it("keeps an A-Final DNF behind the A-Final finishers and ahead of the B-Final", () => {
    expect(order([
      row("b1", "B-Final", 4), row("a-dnf", "A-Final", 3, "DNF"),
      row("a1", "A-Final", 1), row("a2", "A-Final", 2), row("b2", "B-Final", 5),
    ])).toEqual(["a1", "a2", "a-dnf", "b1", "b2"]);
  });

  it("keeps several DNF riders in their own final", () => {
    expect(order([
      row("a1", "A-Final", 1), row("a-dnf1", "A-Final", 2, "DNF"), row("a-dnf2", "A-Final", 3, "DNF"),
      row("b1", "B-Final", 4), row("b-dnf", "B-Final", 5, "DNF"), row("c1", "C-Final", 6),
    ])).toEqual(["a1", "a-dnf1", "a-dnf2", "b1", "b-dnf", "c1"]);
  });

  it("still puts DSQ at the end of the whole ranking", () => {
    expect(order([
      row("a1", "A-Final", 1), row("a-dsq", "A-Final", 2, "DSQ"), row("b1", "B-Final", 3), row("b-dnf", "B-Final", 4, "DNF"),
    ])).toEqual(["a1", "b1", "b-dnf", "a-dsq"]);
  });
});
