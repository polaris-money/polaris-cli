import { describe, expect, it } from "vitest";
import { parseShopReference } from "../src/merchants";
import { isCancellable, periodEnd } from "../src/subscriptions";

const at = (iso: string) => new Date(iso);

describe("subscription periods", () => {
  it("adds weeks", () => {
    expect(periodEnd(at("2026-12-02T10:00:00Z"), "week", 1).toISOString()).toBe(
      "2026-12-09T10:00:00.000Z",
    );
    expect(periodEnd(at("2026-12-02T10:00:00Z"), "week", 3).toISOString()).toBe(
      "2026-12-23T10:00:00.000Z",
    );
  });

  it("adds calendar months, clamped to shorter months", () => {
    const anchor = at("2027-01-31T08:30:00Z");
    expect(periodEnd(anchor, "month", 1).toISOString()).toBe(
      "2027-02-28T08:30:00.000Z",
    );
    // Counted from the anchor, so it returns to the 31st.
    expect(periodEnd(anchor, "month", 2).toISOString()).toBe(
      "2027-03-31T08:30:00.000Z",
    );
    expect(periodEnd(anchor, "month", 3).toISOString()).toBe(
      "2027-04-30T08:30:00.000Z",
    );
    expect(
      periodEnd(at("2027-11-15T00:00:00Z"), "month", 2).toISOString(),
    ).toBe("2028-01-15T00:00:00.000Z");
  });

  it("adds years, clamping Feb 29", () => {
    expect(periodEnd(at("2028-02-29T12:00:00Z"), "year", 1).toISOString()).toBe(
      "2029-02-28T12:00:00.000Z",
    );
    expect(periodEnd(at("2028-02-29T12:00:00Z"), "year", 4).toISOString()).toBe(
      "2032-02-29T12:00:00.000Z",
    );
  });

  it("only active or past due subscriptions can be cancelled", () => {
    expect(isCancellable("active")).toBe(true);
    expect(isCancellable("past_due")).toBe(true);
    expect(isCancellable("pending")).toBe(false);
    expect(isCancellable("cancelled")).toBe(false);
    expect(isCancellable("ended")).toBe(false);
  });
});

describe("shop references", () => {
  it("reads handles", () => {
    expect(parseShopReference("acme")).toEqual({ merchant: "acme" });
    expect(parseShopReference(" @Acme-Co ")).toEqual({ merchant: "acme-co" });
    expect(parseShopReference("a")).toBeNull();
    expect(parseShopReference("")).toBeNull();
  });

  it("reads shop and link URLs, with or without a locale", () => {
    expect(parseShopReference("https://www.polaris.money/m/acme")).toEqual({
      merchant: "acme",
    });
    expect(parseShopReference("polaris.money/pt/m/acme?ref=x")).toEqual({
      merchant: "acme",
    });
    expect(parseShopReference("https://www.polaris.money/l/AbC123xyz")).toEqual(
      { linkId: "AbC123xyz" },
    );
    expect(parseShopReference("/l/AbC123xyz")).toEqual({
      linkId: "AbC123xyz",
    });
    expect(parseShopReference("https://www.polaris.money/pay/@ana")).toBeNull();
  });
});
