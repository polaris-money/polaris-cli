import { describe, expect, it } from "vitest";
import { short, table } from "../src/table";

describe("table", () => {
  it("pads columns to the widest cell", () => {
    expect(
      table(
        ["ID", "NAME"],
        [
          ["a1", "Main"],
          ["b", "Ops team"],
        ],
      ),
    ).toBe(["ID  NAME", "a1  Main", "b   Ops team"].join("\n"));
  });

  it("shortens addresses", () => {
    expect(short("0x1234567890abcdef1234567890abcdef12345678")).toBe(
      "0x1234…5678",
    );
    expect(short("abc")).toBe("abc");
  });
});
