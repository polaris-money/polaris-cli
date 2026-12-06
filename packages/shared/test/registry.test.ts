import { describe, expect, it } from "vitest";
import { canEditApprovals, canInvite } from "../src/accounts";
import {
  ASSETS,
  CURRENCIES,
  findToken,
  getNetworkByCaip2,
  tokensForCurrency,
  walletFamiliesForCurrency,
} from "../src/assets";

describe("registry", () => {
  it("only lists USD stablecoins in USD accounts", () => {
    for (const mode of ["mainnet", "testnet"] as const) {
      for (const t of tokensForCurrency(mode, "USD")) {
        expect(ASSETS[t.asset].currency).toBe("USD");
        expect(ASSETS[t.asset].stablecoin).toBe(true);
      }
    }
  });

  it("has every currency on mainnet", () => {
    for (const c of CURRENCIES)
      expect(tokensForCurrency("mainnet", c).length).toBeGreaterThan(0);
  });

  it("finds tokens case-insensitively and native assets by null", () => {
    expect(
      findToken("mainnet", "base", "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913")
        ?.asset,
    ).toBe("usdc");
    expect(findToken("mainnet", "ethereum", null)?.asset).toBe("eth");
    expect(findToken("testnet", "base", "0xdeadbeef")).toBeUndefined();
  });

  it("maps CAIP-2 ids per mode", () => {
    expect(getNetworkByCaip2("mainnet", "eip155:8453")?.id).toBe("base");
    expect(getNetworkByCaip2("testnet", "eip155:42431")?.id).toBe("tempo");
    expect(getNetworkByCaip2("testnet", "eip155:8453")).toBeUndefined();
  });

  it("knows which wallets an account needs", () => {
    expect(walletFamiliesForCurrency("mainnet", "USD").sort()).toEqual([
      "evm",
      "solana",
    ]);
    expect(walletFamiliesForCurrency("mainnet", "ETH")).toEqual(["evm"]);
    expect(walletFamiliesForCurrency("mainnet", "SOL")).toEqual(["solana"]);
  });

  it("restricts invites and approvals to owner and admin", () => {
    expect(canInvite("owner")).toBe(true);
    expect(canInvite("admin")).toBe(true);
    expect(canInvite("member")).toBe(false);
    expect(canEditApprovals("viewer")).toBe(false);
  });
});
