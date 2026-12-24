import { describe, expect, it } from "vitest";
import {
  getExcludedRiderIds,
  shouldIncludePreliminaryRankingRow,
  sortFinalRankingRows,
  sortRaceResultRows,
} from "../src/utils/raceRanking";

describe("preliminary DNS ranking rules", () => {
  it("excludes a rider from two DNS on", () => {
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNS", 1: "DNS", 2: "DNS" })).toBe(false);
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNF", 1: "DNS", 2: "DNS" })).toBe(false);
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNS", 1: 1, 2: "DNS" })).toBe(false);
  });

  it("excludes a rider only when all three motos are DNF", () => {
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNF", 1: "DNF", 2: "DNF" })).toBe(false);
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNF", 1: "DNF", 2: 5 })).toBe(true);
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNF", 1: "DNF" })).toBe(true);
  });

  it("keeps riders with at most one DNS", () => {
    expect(shouldIncludePreliminaryRankingRow({ 0: 4, 1: "DNS", 2: "DNF" })).toBe(true);
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNF", 1: "DNF", 2: "DNS" })).toBe(true);
    expect(shouldIncludePreliminaryRankingRow({ 0: "DNS" })).toBe(true);
  });

  it("finds excluded riders in the stored moto results", () => {
    const excluded = getExcludedRiderIds({
      "Boys 9_10_0_0": [{ riderId: 1, status: "" }, { riderId: 2, status: "DNS" }],
      "Boys 9_10_1_0": [{ riderId: 1, status: "DNS" }],
      "Boys 9_10_1_1": [{ riderId: 2, status: "DNF" }],
      "Boys 9_10_2_1": [{ riderId: 2, status: "DNS" }, { riderId: 1, status: "" }],
    });
    expect([...excluded]).toEqual(["2"]);
    expect(getExcludedRiderIds({}).size).toBe(0);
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

  it("ranks a DNS last in its own final, eighth in a full A-Final", () => {
    const aFinal = [
      row("a-dns", "A-Final", 1, "DNS"), row("a-dnf", "A-Final", 2, "DNF"),
      ...[3, 4, 5, 6, 7, 8].map((rank) => row(`a${rank}`, "A-Final", rank)),
    ];
    const result = order([...aFinal, row("b1", "B-Final", 9), row("b-dns", "B-Final", 10, "DNS"), row("c1", "C-Final", 11)]);
    expect(result.indexOf("a-dnf") + 1).toBe(7);
    expect(result.indexOf("a-dns") + 1).toBe(8);
    expect(result.slice(8)).toEqual(["b1", "b-dns", "c1"]);
  });

  it("puts a semifinal DNS last so the rider goes to the B-Final", () => {
    const semi = [row("dns", "", 1, "DNS"), ...[2, 3, 4, 5, 6, 7, 8].map((rank) => row(`s${rank}`, "", rank))];
    expect(sortRaceResultRows(semi).slice(4, 8).map((r) => r.riderId)).toEqual(["s6", "s7", "s8", "dns"]);
  });
});
