import { describe, expect, it } from "vitest";
import {
  amountDecimals,
  currencyAffix,
  nameInitials,
  pressAmountKey,
  sanitizeAmount,
} from "../src/format";
import { addressFamily } from "../src/payments";
import {
  isValidDisplayName,
  isValidUsername,
  normalizeUsername,
  suggestUsername,
} from "../src/users";

describe("usernames", () => {
  it("normalizes input", () => {
    expect(normalizeUsername("  @Ana_S ")).toBe("ana_s");
  });

  it("validates", () => {
    expect(isValidUsername("ana")).toBe(true);
    expect(isValidUsername("t1_x")).toBe(true);
    expect(isValidUsername("ab")).toBe(false);
    expect(isValidUsername("1ana")).toBe(false);
    expect(isValidUsername("_ana")).toBe(false);
    expect(isValidUsername("ana.souza")).toBe(false);
    expect(isValidUsername("a".repeat(21))).toBe(false);
    expect(isValidUsername("polaris")).toBe(false);
    expect(isValidUsername("support")).toBe(false);
  });

  it("suggests valid usernames", () => {
    expect(suggestUsername("Ana Souza")).toBe("anasouza");
    expect(suggestUsername("jo.ão-99")).toBe("joao99");
    expect(suggestUsername("42bob")).toBe("bob");
    expect(suggestUsername("Zé")).toBe("userze");
    expect(suggestUsername("李")).toBe("user");
    expect(suggestUsername("a".repeat(40))).toHaveLength(20);
    for (const base of ["Ana Souza", "jo.ão-99", "Zé", "李", "x"]) {
      expect(isValidUsername(suggestUsername(base))).toBe(true);
    }
  });

  it("validates display names", () => {
    expect(isValidDisplayName("Ana")).toBe(true);
    expect(isValidDisplayName("   ")).toBe(false);
    expect(isValidDisplayName("x".repeat(41))).toBe(false);
  });
});

describe("format helpers", () => {
  it("finds the currency sign and its position", () => {
    expect(currencyAffix("USD", "en")).toEqual({ symbol: "$", prefix: true });
    expect(currencyAffix("EUR", "de")).toEqual({ symbol: "€", prefix: false });
    expect(currencyAffix("ETH", "en")).toEqual({
      symbol: "ETH",
      prefix: false,
    });
  });

  it("works without formatToParts (Hermes)", () => {
    const original = Intl.NumberFormat.prototype.formatToParts;
    // @ts-expect-error simulate an engine without formatToParts
    delete Intl.NumberFormat.prototype.formatToParts;
    try {
      expect(currencyAffix("USD", "en")).toEqual({ symbol: "$", prefix: true });
      expect(currencyAffix("EUR", "de")).toEqual({
        symbol: "€",
        prefix: false,
      });
      expect(currencyAffix("EUR", "pt")).toEqual({ symbol: "€", prefix: true });
    } finally {
      Intl.NumberFormat.prototype.formatToParts = original;
    }
  });

  it("builds initials from names", () => {
    expect(nameInitials("Ana Souza")).toBe("AS");
    expect(nameInitials("ana@example.com")).toBe("AN");
    expect(nameInitials(null)).toBe("?");
  });
});

describe("amount input", () => {
  it("sanitizes typed and pasted text", () => {
    expect(sanitizeAmount("1,5", 2)).toBe("1.5");
    expect(sanitizeAmount("007", 2)).toBe("7");
    expect(sanitizeAmount(".5", 2)).toBe("0.5");
    expect(sanitizeAmount("1.2.3", 2)).toBe("1.23");
    expect(sanitizeAmount("12.345", 2)).toBe("12.34");
    expect(sanitizeAmount("$ 1 000", 2)).toBe("1000");
    expect(sanitizeAmount("", 2)).toBe("");
  });

  it("applies keypad presses", () => {
    let a = "";
    for (const k of ["0", "0", "1", ".", "5", "0", "9"])
      a = pressAmountKey(a, k, 2);
    expect(a).toBe("1.50");
    expect(pressAmountKey("1.5", ".", 2)).toBe("1.5");
    expect(pressAmountKey("", ".", 2)).toBe("0.");
    expect(pressAmountKey("12", "back", 2)).toBe("1");
    expect(amountDecimals("USD")).toBe(2);
    expect(amountDecimals("BTC")).toBe(8);
  });
});

describe("addressFamily", () => {
  it("detects EVM and Solana addresses", () => {
    expect(addressFamily("0x1111111111111111111111111111111111111111")).toBe(
      "evm",
    );
    expect(
      addressFamily("0x0000000000000000000000000000000000000000"),
    ).toBeNull();
    expect(addressFamily("9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM")).toBe(
      "solana",
    );
    expect(addressFamily("ana")).toBeNull();
  });
});
