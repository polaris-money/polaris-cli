import { describe, expect, it } from "vitest";
import type { ApprovalPolicy } from "../src/accounts";
import { getNetwork } from "../src/assets";
import {
  checkLimits,
  eligibleApprovers,
  isValidRecipient,
  monthKey,
  needsApproval,
  pickSource,
  validatePayment,
  validateSendRequest,
} from "../src/payments";

const EVM_TO = "0x1111111111111111111111111111111111111111";
const SOL_TO = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

describe("validatePayment", () => {
  const req = {
    recipient: EVM_TO,
    amount: "10",
    asset: "usdc",
    network: "base",
  } as const;

  it("accepts a USD stablecoin on a supported network", () => {
    const r = validatePayment("testnet", "USD", req);
    expect(r.ok && r.raw).toBe(10_000_000n);
  });

  it("rejects assets outside the account currency or network", () => {
    expect(validatePayment("testnet", "EUR", req)).toEqual({
      ok: false,
      error: "unsupported_asset",
    });
    expect(
      validatePayment("testnet", "USD", { ...req, network: "tempo" }),
    ).toEqual({ ok: false, error: "unsupported_asset" });
  });

  it("rejects bad amounts", () => {
    for (const amount of ["0", "-1", "abc", "1e3", ""]) {
      expect(validatePayment("testnet", "USD", { ...req, amount })).toEqual({
        ok: false,
        error: "invalid_amount",
      });
    }
    expect(
      validatePayment("testnet", "USD", { ...req, amount: "1.0000001" }),
    ).toEqual({ ok: false, error: "too_many_decimals" });
  });

  it("checks the recipient for the network family", () => {
    expect(
      validatePayment("testnet", "USD", { ...req, recipient: SOL_TO }).ok,
    ).toBe(false);
    expect(
      validatePayment("testnet", "USD", {
        ...req,
        network: "solana",
        recipient: SOL_TO,
      }).ok,
    ).toBe(true);
    expect(
      validatePayment("testnet", "USD", {
        ...req,
        network: "solana",
        recipient: EVM_TO,
      }).ok,
    ).toBe(false);
  });
});

describe("isValidRecipient", () => {
  const evm = getNetwork("testnet", "base");
  const sol = getNetwork("testnet", "solana");
  it("handles EVM addresses", () => {
    expect(isValidRecipient(evm, EVM_TO)).toBe(true);
    expect(isValidRecipient(evm, `0x${"0".repeat(40)}`)).toBe(false);
    expect(isValidRecipient(evm, "0x123")).toBe(false);
  });
  it("handles Solana addresses", () => {
    expect(isValidRecipient(sol, SOL_TO)).toBe(true);
    expect(isValidRecipient(sol, "11111111111111111111111111111111")).toBe(
      true,
    );
    expect(isValidRecipient(sol, "0OIl")).toBe(false);
    expect(isValidRecipient(sol, `${SOL_TO}abc`)).toBe(false);
  });
});

describe("limits", () => {
  const limits = {
    perTransactionLimit: { amount: "100", currency: "USD" as const },
    monthlyLimit: { amount: "250", currency: "USD" as const },
  };
  it("enforces per-payment and monthly limits", () => {
    expect(checkLimits("100", limits, "0")).toBeNull();
    expect(checkLimits("100.01", limits, "0")).toBe("limit_exceeded");
    expect(checkLimits("50", limits, "200")).toBeNull();
    expect(checkLimits("50.01", limits, "200")).toBe("monthly_limit_exceeded");
  });
  it("treats null limits as unlimited", () => {
    expect(
      checkLimits(
        "1000000",
        { perTransactionLimit: null, monthlyLimit: null },
        "5",
      ),
    ).toBeNull();
  });
  it("keys months in UTC", () => {
    expect(monthKey(new Date("2026-12-31T23:30:00Z"))).toBe("2026-12");
  });
});

describe("approvals", () => {
  const roles = {
    owner1: "owner",
    admin1: "admin",
    member1: "member",
    "agent:a1": "member",
  } as const;
  const byRole: ApprovalPolicy = {
    minAmount: "500",
    requiredApprovals: 1,
    approvers: { type: "role", minRole: "member" },
  };

  it("applies above the threshold", () => {
    expect(needsApproval(null, "1000")).toBe(false);
    expect(needsApproval(byRole, "500")).toBe(false);
    expect(needsApproval(byRole, "500.01")).toBe(true);
    expect(needsApproval({ ...byRole, minAmount: "0" }, "0.01")).toBe(true);
  });

  it("never lets agents approve", () => {
    expect(eligibleApprovers(byRole, roles).sort()).toEqual([
      "admin1",
      "member1",
      "owner1",
    ]);
    expect(
      eligibleApprovers(
        {
          ...byRole,
          approvers: { type: "users", userIds: ["admin1", "agent:a1", "gone"] },
        },
        roles,
      ),
    ).toEqual(["admin1"]);
  });
});

describe("pickSource", () => {
  const tokens = [
    { asset: "usdc", network: "ethereum", address: "0x1", decimals: 6 },
    { asset: "usdc", network: "base", address: "0x2", decimals: 6 },
    { asset: "ousd", network: "tempo", address: "0x3", decimals: 6 },
  ] as Parameters<typeof pickSource>[1];

  it("prefers cheaper networks that hold the whole amount", () => {
    const balances = [
      { asset: "usdc" as const, network: "ethereum" as const, amount: "50" },
      { asset: "usdc" as const, network: "base" as const, amount: "20" },
      { asset: "ousd" as const, network: "tempo" as const, amount: "5" },
    ];
    expect(pickSource(balances, tokens, "4").token?.network).toBe("tempo");
    expect(pickSource(balances, tokens, "10").token?.network).toBe("base");
    expect(pickSource(balances, tokens, "30").token?.network).toBe("ethereum");
    const none = pickSource(balances, tokens, "60");
    expect(none.token).toBeNull();
    expect(none.maxSendable).toBe("50");
  });

  it("can be restricted to one network", () => {
    const balances = [
      { asset: "usdc" as const, network: "base" as const, amount: "20" },
      { asset: "ousd" as const, network: "tempo" as const, amount: "100" },
    ];
    const r = pickSource(balances, tokens, "10", "base");
    expect(r.token?.network).toBe("base");
    expect(r.maxSendable).toBe("20");
  });

  it("returns no token for invalid amounts", () => {
    expect(pickSource([], tokens, "0").token).toBeNull();
    expect(pickSource([], tokens, "abc").maxSendable).toBe("0");
  });
});

describe("validateSendRequest", () => {
  const to = { type: "user" as const, userId: "u1" };
  it("checks amount and note", () => {
    expect(validateSendRequest({ to, amount: "1" })).toBeNull();
    expect(validateSendRequest({ to, amount: "0" })).toBe("invalid_amount");
    expect(
      validateSendRequest({ to, amount: "1", note: "x".repeat(141) }),
    ).toBe("invalid_note");
  });
});

describe("canRemoveMember", () => {
  const m = (
    role: "owner" | "admin" | "member",
    status: "active" | "invited" = "active",
    userId = "u2",
  ) => ({ role, status, userId });
  it("lets owners and admins manage the team, within rank", async () => {
    const { canRemoveMember } = await import("../src/accounts");
    expect(canRemoveMember("owner", "u1", m("admin"))).toBe(true);
    expect(canRemoveMember("owner", "u1", m("owner"))).toBe(false);
    expect(canRemoveMember("owner", "u1", m("member", "active", "u1"))).toBe(
      false,
    );
    expect(canRemoveMember("admin", "u1", m("member"))).toBe(true);
    expect(canRemoveMember("admin", "u1", m("admin"))).toBe(false);
    expect(
      canRemoveMember("admin", "u1", m("admin", "invited", null as never)),
    ).toBe(true);
    expect(canRemoveMember("member", "u1", m("member"))).toBe(false);
  });
});
