import { describe, expect, it } from "vitest";
import {
  isReferralCode,
  membershipRewardDue,
  normalizeReferralCode,
  REFERRAL_MAX_USD,
  spendRewardDue,
} from "../src/referrals";

const none = { spendUsd: 0, membershipUsd: 0 };

describe("referral rewards", () => {
  it("pays spend milestones once, as cumulative totals", () => {
    expect(spendRewardDue("499.99", none)).toBe(0);
    expect(spendRewardDue("500", none)).toBe(10);
    expect(spendRewardDue("1999", { spendUsd: 10, membershipUsd: 0 })).toBe(0);
    expect(spendRewardDue("2000", { spendUsd: 10, membershipUsd: 0 })).toBe(40);
    expect(spendRewardDue("9000", { spendUsd: 50, membershipUsd: 0 })).toBe(0);
    // Jumping straight past both steps pays both.
    expect(spendRewardDue("2500", none)).toBe(50);
  });

  it("pays the difference when the friend upgrades", () => {
    expect(membershipRewardDue("gold", none)).toBe(25);
    expect(
      membershipRewardDue("black", { spendUsd: 0, membershipUsd: 25 }),
    ).toBe(925);
    // Renewing or buying a lower tier pays nothing more.
    expect(
      membershipRewardDue("gold", { spendUsd: 0, membershipUsd: 25 }),
    ).toBe(0);
    expect(
      membershipRewardDue("platinum", { spendUsd: 0, membershipUsd: 950 }),
    ).toBe(0);
  });

  it("never pays more than the maximum per friend", () => {
    const most = { spendUsd: 50, membershipUsd: 950 };
    expect(50 + 950).toBe(REFERRAL_MAX_USD);
    expect(spendRewardDue("100000", most)).toBe(0);
    expect(membershipRewardDue("black", most)).toBe(0);
    expect(
      membershipRewardDue("black", { spendUsd: 50, membershipUsd: 900 }),
    ).toBe(50);
  });

  it("normalizes and checks codes", () => {
    expect(normalizeReferralCode(" abcd-2345 ")).toBe("ABCD2345");
    expect(isReferralCode("abcd 2345")).toBe(true);
    expect(isReferralCode("ABCD0345")).toBe(false); // no zero
    expect(isReferralCode("ABCD234")).toBe(false);
  });
});
