import { describe, expect, it } from "vitest";
import { createMoney, initials, shortAddress } from "../src/format";

const en = {
  number: (value: number, options?: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat("en-US", options).format(value),
};

describe("format", () => {
  it("formats fiat, crypto and asset amounts", () => {
    const money = createMoney(en);
    expect(money.usd("1234.5")).toBe("$1,234.50");
    expect(money.currency("10", "EUR")).toBe("€10.00");
    expect(money.currency("0.12345678", "BTC")).toBe("0.12345678 BTC");
    expect(money.asset("25", "usdc")).toBe("25.00 USDC");
    expect(money.asset("1.5", "eth")).toBe("1.5 ETH");
  });

  it("shortens addresses and derives initials", () => {
    expect(shortAddress("0x1234567890abcdef1234567890abcdef12345678")).toBe(
      "0x1234…5678",
    );
    expect(shortAddress("short")).toBe("short");
    expect(initials("jane.doe@example.com")).toBe("JD");
    expect(initials("ana@example.com")).toBe("AN");
    expect(initials(null)).toBe("?");
  });
});
