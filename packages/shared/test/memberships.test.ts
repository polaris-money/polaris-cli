import { describe, expect, it } from "vitest";
import { membershipEnd, tierRank, upgradeQuote } from "../src/memberships";

const d = (iso: string) => new Date(iso);

describe("memberships", () => {
  it("runs 12 months from purchase", () => {
    expect(membershipEnd(d("2026-03-15T10:00:00Z")).toISOString()).toBe(
      "2027-03-15T10:00:00.000Z",
    );
  });

  it("ranks tiers", () => {
    expect(tierRank("base")).toBe(0);
    expect(tierRank("gold")).toBeLessThan(tierRank("platinum"));
    expect(tierRank("platinum")).toBeLessThan(tierRank("black"));
  });

  it("charges full price with no current membership", () => {
    expect(upgradeQuote("platinum", null)).toEqual({
      priceUsd: "299",
      discountUsd: "0",
      creditUsd: "0",
      amountUsd: "299",
    });
  });

  it("takes a discount off before credit", () => {
    // A referred friend's 10% off Gold: $4.90 off $49.
    expect(upgradeQuote("gold", null, new Date(), 1000)).toEqual({
      priceUsd: "49",
      discountUsd: "4.9",
      creditUsd: "0",
      amountUsd: "44.1",
    });
  });

  it("credits the unused part of the current plan", () => {
    // Platinum bought a year ago minus half: half of $299 left.
    const startsAt = d("2026-01-01T00:00:00Z");
    const expiresAt = d("2027-01-01T00:00:00Z");
    const now = new Date((startsAt.getTime() + expiresAt.getTime()) / 2);
    const q = upgradeQuote(
      "black",
      { tier: "platinum", startsAt, expiresAt },
      now,
    );
    expect(q.creditUsd).toBe("149.5");
    expect(q.amountUsd).toBe("2349.5");
  });

  it("gives no credit for an expired plan or a renewal", () => {
    const term = {
      tier: "gold" as const,
      startsAt: d("2025-01-01T00:00:00Z"),
      expiresAt: d("2026-01-01T00:00:00Z"),
    };
    expect(
      upgradeQuote("black", term, d("2026-06-01T00:00:00Z")).creditUsd,
    ).toBe("0");
    expect(
      upgradeQuote("gold", term, d("2025-06-01T00:00:00Z")).amountUsd,
    ).toBe("49");
  });
});

import {
  approvalRuleError,
  PLAN_LIMITS,
  planLines,
  roomFor,
} from "../src/memberships";

const rule = (requiredApprovals: number, minAmount = "100", named = false) => ({
  minAmount,
  requiredApprovals,
  approvers: named
    ? { type: "users" as const, userIds: ["a", "b", "c"] }
    : { type: "role" as const, minRole: "admin" as const },
});

describe("plan limits", () => {
  it("counts room against a limit", () => {
    expect(roomFor(0, 1)).toBe(true);
    expect(roomFor(1, 1)).toBe(false);
    expect(roomFor(500, null)).toBe(true);
  });

  it("caps approval rules by tier", () => {
    expect(approvalRuleError(rule(1), PLAN_LIMITS.base, null)).toBeNull();
    expect(approvalRuleError(rule(2), PLAN_LIMITS.gold, null)).toBe(
      "plan_approvals",
    );
    expect(approvalRuleError(rule(3), PLAN_LIMITS.platinum, null)).toBeNull();
    expect(approvalRuleError(rule(4), PLAN_LIMITS.platinum, null)).toBe(
      "plan_approvals",
    );
    expect(approvalRuleError(rule(9), PLAN_LIMITS.black, null)).toBeNull();
  });

  it("keeps named approvers to Platinum and Black", () => {
    expect(
      approvalRuleError(rule(1, "100", true), PLAN_LIMITS.gold, null),
    ).toBe("plan_named_approvers");
    expect(
      approvalRuleError(rule(1, "100", true), PLAN_LIMITS.platinum, null),
    ).toBeNull();
  });

  it("lets a rule from before a downgrade get stricter, not looser", () => {
    const old = rule(3, "100");
    // Same or stricter: allowed.
    expect(approvalRuleError(rule(3, "100"), PLAN_LIMITS.base, old)).toBeNull();
    expect(approvalRuleError(rule(3, "50"), PLAN_LIMITS.base, old)).toBeNull();
    // Looser threshold: must fit the tier.
    expect(approvalRuleError(rule(3, "500"), PLAN_LIMITS.base, old)).toBe(
      "plan_approvals",
    );
    // Named approvers kept while stricter.
    const named = rule(2, "100", true);
    expect(
      approvalRuleError(rule(2, "80", true), PLAN_LIMITS.base, named),
    ).toBeNull();
    expect(
      approvalRuleError(rule(2, "200", true), PLAN_LIMITS.base, named),
    ).toBe("plan_approvals");
    expect(
      approvalRuleError(
        rule(1, "80", true),
        PLAN_LIMITS.base,
        rule(1, "100", true),
      ),
    ).toBeNull();
  });

  it("describes each tier's business lines", () => {
    expect(planLines("base").map((l) => l.key)).toEqual([
      "benefit_team",
      "benefit_approvals_one",
      "benefit_agents",
      "benefit_catalog",
      "benefit_cards",
    ]);
    expect(planLines("base")[0].values).toEqual({ accounts: 1, people: 3 });
    expect(planLines("platinum")[1]).toEqual({
      key: "benefit_approvals_many",
      values: { count: 3 },
    });
    expect(planLines("black").map((l) => l.key)).toEqual([
      "benefit_team_unlimited",
      "benefit_approvals_unlimited",
      "benefit_agents_unlimited",
      "benefit_catalog_unlimited",
      "benefit_cards_unlimited",
    ]);
    expect(planLines("gold")[4]).toEqual({
      key: "benefit_cards",
      values: { count: 10 },
    });
  });
});
