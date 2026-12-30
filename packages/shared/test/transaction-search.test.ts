import { describe, expect, it } from "vitest";
import { filterTransactions, type Transaction } from "../src";

const tx = (id: string, over: Partial<Transaction>): Transaction => ({
  id,
  accountId: "a",
  direction: "out",
  asset: "usdc",
  network: "base",
  amount: "20",
  usdValue: null,
  counterparty: "0xAbC1487000000000000000000000000000000000",
  counterpartyUser: null,
  reward: false,
  earn: null,
  counterpartyMerchant: null,
  counterpartyAccount: null,
  counterpartyBank: null,
  onramp: null,
  note: null,
  txHash: "",
  explorerUrl: null,
  status: "confirmed",
  initiatedBy: null,
  paymentId: null,
  occurredAt: "2026-12-30T00:00:00.000Z",
  ...over,
});

const list = [
  tx("bank", {
    asset: "eurc",
    amount: "1487.5",
    counterpartyBank: { name: "Müller GmbH", last4: "3000" },
    note: "Invoice RE-0412",
  }),
  tx("user", {
    accountId: "b",
    amount: "12.5",
    counterpartyUser: {
      id: "u",
      username: "ana",
      displayName: "Ana Souza",
    } as Transaction["counterpartyUser"],
    initiatedBy: { kind: "agent", name: "Shopper" },
  }),
];
const names = new Map([
  ["a", "Business"],
  ["b", "Personal"],
]);
const find = (q: string) => filterTransactions(list, q, names).map((t) => t.id);

describe("filterTransactions", () => {
  it("looks in names, notes and currency, whatever the case or accents", () => {
    for (const q of ["muller", "MÜLLER gmbh", "re-0412", "3000", "eur"]) {
      expect(find(q)).toEqual(["bank"]);
    }
    for (const q of ["souza", "@ana", "shopper", "personal ana"]) {
      expect(find(q)).toEqual(["user"]);
    }
    expect(find("  ")).toEqual(["bank", "user"]);
    expect(find("muller souza")).toEqual([]);
  });

  it("finds amounts however they're written", () => {
    for (const q of [
      "1487",
      "1487.50",
      "1487,5",
      "1.487,50",
      "1,487.50",
      "1.487",
      "€1487",
      "-1,487.50€",
      "1487 müller",
    ]) {
      expect(find(q), q).toEqual(["bank"]);
    }
    expect(find("12,50")).toEqual(["user"]);
    expect(find("87")).toEqual([]);
  });

  it("matches the start of an address, but not digits inside it", () => {
    expect(find("0xabc1487")).toEqual(["bank", "user"]);
    expect(find("1487000")).toEqual([]);
  });
});
