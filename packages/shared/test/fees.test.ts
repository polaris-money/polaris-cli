import { describe, expect, it } from "vitest";
import {
  boostedPart,
  MAX_REWARD_BPS,
  rewardFor,
  rewardMonth,
  splitPayment,
  TIERS,
} from "../src/fees";

const usd = (dollars: string) => BigInt(Math.round(Number(dollars) * 1e6)); // 6 decimals

describe("splitPayment", () => {
  it("splits $100 for each tier", () => {
    const base = splitPayment(usd("100"), "base");
    expect(base.fee).toBe(usd("0.49"));
    expect(base.rewardShare).toBe(usd("1.50"));
    expect(base.net).toBe(usd("98.01"));
    expect(base.reward).toBe(usd("1"));
    expect(base.poolDelta).toBe(usd("0.50"));

    expect(splitPayment(usd("100"), "gold").poolDelta).toBe(0n);
    const platinum = splitPayment(usd("100"), "platinum");
    expect(platinum.reward).toBe(usd("2"));
    expect(platinum.poolDelta).toBe(-usd("0.50"));
  });

  it("always adds up to the gross amount", () => {
    for (const gross of [0n, 1n, 7n, 33n, 99n, 101n, 12_345n, 999_999_999n]) {
      for (const tier of TIERS) {
        const s = splitPayment(gross, tier);
        expect(s.net + s.fee + s.rewardShare).toBe(gross);
        expect(s.net).toBeGreaterThanOrEqual(0n);
        expect(s.rewardShare - s.reward).toBe(s.poolDelta);
      }
    }
  });

  it("rounds fees half up", () => {
    // 0.49% of 100 units = 0.49 → 0; of 103 = 0.5047 → 1.
    expect(splitPayment(100n, "base").fee).toBe(0n);
    expect(splitPayment(103n, "base").fee).toBe(1n);
    // 1.5% of 100 units = 1.5 → 2.
    expect(splitPayment(100n, "base").rewardShare).toBe(2n);
  });

  it("rejects negative amounts", () => {
    expect(() => splitPayment(-1n, "base")).toThrow();
  });

  it("computes the reward as a decimal", () => {
    expect(rewardFor("10", 6, "base")).toBe("0.1");
    expect(rewardFor("10", 6, "platinum")).toBe("0.2");
    expect(rewardFor("0.01", 6, "gold")).toBe("0.00015");
  });
});

describe("monthly reward caps", () => {
  it("pays the full rate under the cap", () => {
    const gross = usd("1000");
    expect(boostedPart(gross, "platinum", "1000", "0")).toBe(gross);
    expect(boostedPart(gross, "platinum", "1000", "4000")).toBe(gross);
    expect(splitPayment(gross, "platinum", gross).reward).toBe(usd("20"));
  });

  it("drops to the fallback rate above the cap", () => {
    const gross = usd("1000");
    const boosted = boostedPart(gross, "platinum", "1000", "5000");
    expect(boosted).toBe(0n);
    expect(splitPayment(gross, "platinum", boosted).reward).toBe(usd("15"));
    // Black: 3% up to $20k, then 1.5%.
    expect(splitPayment(gross, "black").reward).toBe(usd("30"));
    expect(
      splitPayment(gross, "black", boostedPart(gross, "black", "1000", "25000"))
        .reward,
    ).toBe(usd("15"));
  });

  it("splits a payment that crosses the cap", () => {
    // $4,500 spent; $1,000 more: $500 at 2% + $500 at 1.5% = $17.50.
    const gross = usd("1000");
    const boosted = boostedPart(gross, "platinum", "1000", "4500");
    expect(boosted).toBe(usd("500"));
    const s = splitPayment(gross, "platinum", boosted);
    expect(s.reward).toBe(usd("17.5"));
    expect(s.net + s.fee + s.rewardShare).toBe(gross);
  });

  it("values other currencies in USD", () => {
    // 1 ETH at $4,000 with $3,000 of room: 3/4 of it is boosted.
    const oneEth = 10n ** 18n;
    expect(boostedPart(oneEth, "platinum", "4000", "2000")).toBe(
      (oneEth * 3n) / 4n,
    );
  });

  it("leaves uncapped tiers alone", () => {
    expect(boostedPart(usd("1"), "gold", "1", "1000000")).toBe(usd("1"));
  });

  it("advertises the best rate and counts months in UTC", () => {
    expect(MAX_REWARD_BPS).toBe(300);
    expect(rewardMonth(new Date("2026-12-31T23:30:00Z"))).toBe("2026-12");
  });
});
