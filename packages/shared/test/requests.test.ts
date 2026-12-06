import { describe, expect, it } from "vitest";
import {
  contactHandle,
  mergeTimeline,
  pairId,
  type TimelineItem,
} from "../src/conversations";
import { validateRequestBody } from "../src/requests";

const msg = (id: string, at: string): TimelineItem => ({
  kind: "message",
  id,
  at,
  fromMe: true,
  text: id,
});

describe("conversations", () => {
  it("builds the same chat ID from either side", () => {
    expect(pairId("b", "a")).toBe("a__b");
    expect(pairId("a", "b")).toBe(pairId("b", "a"));
  });

  it("uses @username or the address as handle", () => {
    const base = { lastAt: "", count: 1, preview: null, unread: false };
    expect(
      contactHandle({
        ...base,
        kind: "user",
        user: { id: "u", username: "ana", displayName: "Ana" },
      }),
    ).toBe("@ana");
    expect(
      contactHandle({
        ...base,
        kind: "address",
        address: "0xabc",
        network: "base",
      }),
    ).toBe("0xabc");
  });

  it("merges sources newest first, dedupes, and limits", () => {
    const a = [msg("m3", "2026-01-03"), msg("m1", "2026-01-01")];
    const b = [msg("m2", "2026-01-02"), msg("m1", "2026-01-01")];
    const merged = mergeTimeline(
      [
        { items: a, full: false },
        { items: b, full: false },
      ],
      2,
    );
    expect(merged.items.map((i) => i.id)).toEqual(["m3", "m2"]);
    expect(merged.more).toBe(true);
    expect(mergeTimeline([{ items: a, full: false }], 5).more).toBe(false);
    expect(mergeTimeline([{ items: [], full: true }], 5).more).toBe(true);
  });
});

describe("validateRequestBody", () => {
  it("checks amount and note", () => {
    expect(validateRequestBody({ amount: "5" })).toBeNull();
    expect(validateRequestBody({ amount: "0" })).toBe("invalid_amount");
    expect(validateRequestBody({ amount: "x" })).toBe("invalid_amount");
    expect(validateRequestBody({ amount: "5", note: "x".repeat(141) })).toBe(
      "invalid_note",
    );
  });
});
