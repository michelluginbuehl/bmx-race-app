import { describe, expect, it } from "vitest";
import { createDummyRiders } from "../src/utils/dummyRace";

describe("dummy riders", () => {
  const riders = createDummyRiders(2026);
  const inCategory = (boysMin: number) => riders.filter((rider) => {
    const boysAge = 2026 - rider.birthYear - (rider.gender === "G" ? 1 : 0);
    return !rider.cruiser && (boysAge === boysMin || boysAge === boysMin + 1);
  }).length;

  it("creates categories with 7, 15 and 23 riders plus one cruiser", () => {
    expect([inCategory(8), inCategory(10), inCategory(12)]).toEqual([7, 15, 23]);
    expect(riders.filter((rider) => rider.cruiser)).toHaveLength(1);
    expect(riders).toHaveLength(46);
  });

  it("uses unique names, plates and ids", () => {
    for (const key of ["name", "plate", "participantId"] as const) {
      expect(new Set(riders.map((rider) => rider[key])).size).toBe(46);
    }
  });
});
