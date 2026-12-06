import { describe, expect, it } from "vitest";
import {
  addDecimals,
  compareDecimals,
  divDecimals,
  fromRaw,
  mulDecimals,
  roundDecimal,
  toRaw,
} from "../src/money";

describe("money", () => {
  it("converts raw amounts to decimals", () => {
    expect(fromRaw("1000000", 6)).toBe("1");
    expect(fromRaw("1234567", 6)).toBe("1.234567");
    expect(fromRaw("5", 6)).toBe("0.000005");
    expect(fromRaw("0", 18)).toBe("0");
    expect(fromRaw(-1500000n, 6)).toBe("-1.5");
    expect(fromRaw("100000000", 8)).toBe("1");
  });

  it("converts decimals to raw amounts", () => {
    expect(toRaw("1.5", 6)).toBe(1500000n);
    expect(toRaw("0.000001", 6)).toBe(1n);
    expect(toRaw("-2", 6)).toBe(-2000000n);
    expect(() => toRaw("0.0000001", 6)).toThrow();
    expect(() => toRaw("1e5", 6)).toThrow();
  });

  it("adds and multiplies without float error", () => {
    expect(addDecimals("0.1", "0.2")).toBe("0.3");
    expect(addDecimals()).toBe("0");
    expect(mulDecimals("1.5", "2000.25")).toBe("3000.375");
    expect(mulDecimals("0.00000001", "100000")).toBe("0.001");
  });

  it("rounds half up and compares", () => {
    expect(roundDecimal("1.005", 2)).toBe("1.01");
    expect(roundDecimal("1.004", 2)).toBe("1");
    expect(roundDecimal("-1.005", 2)).toBe("-1.01");
    expect(compareDecimals("10", "9.99")).toBe(1);
    expect(compareDecimals("1.0", "1")).toBe(0);
  });

  it("divides", () => {
    expect(divDecimals("1", "0.00001")).toBe("100000");
    expect(divDecimals("1", "4")).toBe("0.25");
    expect(() => divDecimals("1", "0")).toThrow();
  });
});
