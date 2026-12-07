import { describe, expect, it } from "vitest";
import {
  earnErrorKey,
  simulatedGrowth,
  tickerSegments,
  YEAR_MS,
  yearlyEarnings,
} from "../src/earn";

describe("simulatedGrowth", () => {
  it("grows the amount in the vault at the APY", () => {
    // $1,000 at 3.6% for a year is $36.
    expect(simulatedGrowth("1000", 360, YEAR_MS)).toBeCloseTo(36, 9);
    // One second of it is about a tenth of a cent.
    expect(simulatedGrowth("1000", 360, 1000)).toBeCloseTo(
      36 / (365.25 * 24 * 3600),
      12,
    );
  });

  it("is zero without money, rate or time", () => {
    expect(simulatedGrowth("0", 360, 1000)).toBe(0);
    expect(simulatedGrowth("1000", 0, 1000)).toBe(0);
    expect(simulatedGrowth("1000", 360, -5)).toBe(0);
    expect(simulatedGrowth("nope", 360, 1000)).toBe(0);
  });
});

describe("yearlyEarnings", () => {
  it("is the amount times the APY", () => {
    expect(yearlyEarnings(1000, 360)).toBe(36);
    expect(yearlyEarnings(-1, 360)).toBe(0);
  });
});

describe("tickerSegments", () => {
  it("splits the sub-cent digits off", () => {
    expect(tickerSegments("en", 12.3456789)).toEqual({
      lead: "$12.34",
      extra: "5679",
      trail: "",
    });
  });

  it("keeps a trailing currency sign after the digits", () => {
    const { lead, extra, trail } = tickerSegments("pt-PT", 1.5);
    expect(lead.replace(/\s/g, " ")).toBe("1,50");
    expect(extra).toBe("0000");
    expect(trail.trim()).toContain("US$");
  });

  it("never shows negative or missing amounts", () => {
    expect(tickerSegments("en", -3)).toEqual({
      lead: "$0.00",
      extra: "0000",
      trail: "",
    });
  });
});

describe("earnErrorKey", () => {
  it("maps API codes to messages", () => {
    expect(earnErrorKey("insufficient_liquidity")).toBe("errorLiquidity");
    expect(earnErrorKey("not_opted_in")).toBe("errorOptIn");
    expect(earnErrorKey("whatever")).toBe("errorGeneric");
  });
});
