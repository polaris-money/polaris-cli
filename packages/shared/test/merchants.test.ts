import { describe, expect, it } from "vitest";
import {
  isValidSlug,
  suggestSlug,
  validateLinkInput,
  validateMerchantInput,
  validateProductInput,
} from "../src/merchants";

describe("merchant profile", () => {
  it("checks slugs", () => {
    expect(isValidSlug("cafe-lisboa")).toBe(true);
    expect(isValidSlug("abc")).toBe(true);
    expect(isValidSlug("ab")).toBe(false);
    expect(isValidSlug("-cafe")).toBe(false);
    expect(isValidSlug("cafe-")).toBe(false);
    expect(isValidSlug("ca--fe")).toBe(false);
    expect(isValidSlug("Cafe")).toBe(false);
    expect(isValidSlug("polaris")).toBe(false);
    expect(isValidSlug("a".repeat(31))).toBe(false);
  });

  it("suggests slugs from names", () => {
    expect(suggestSlug("Café Lisboa!")).toBe("cafe-lisboa");
    expect(suggestSlug("  Jo's   Hair & Nails ")).toBe("jo-s-hair-nails");
    expect(suggestSlug("A")).toBe("");
  });

  it("validates profile input", () => {
    const ok = { slug: "shop", name: "Shop", category: "fashion" as const };
    expect(validateMerchantInput(ok)).toBeNull();
    expect(validateMerchantInput({ ...ok, name: " " })).toBe("invalid_name");
    expect(validateMerchantInput({ ...ok, category: "x" as never })).toBe(
      "invalid_category",
    );
    expect(
      validateMerchantInput({ ...ok, avatarUrl: "https://evil.example/a.png" }),
    ).toBe("invalid_image");
    expect(
      validateMerchantInput({
        ...ok,
        avatarUrl:
          "https://abc123.public.blob.vercel-storage.com/merchants/m1/avatar.png",
      }),
    ).toBeNull();
  });
});

describe("catalog", () => {
  const product = {
    name: "Haircut",
    category: "beauty_hair" as const,
    type: "one_off" as const,
    prices: [{ currency: "EUR" as const, amount: "25", interval: null }],
  };

  it("accepts a one-off product", () => {
    expect(validateProductInput(product)).toBeNull();
  });

  it("checks prices", () => {
    expect(validateProductInput({ ...product, prices: [] })).toBe(
      "invalid_price",
    );
    expect(
      validateProductInput({
        ...product,
        prices: [{ currency: "EUR", amount: "25.001", interval: null }],
      }),
    ).toBe("invalid_price");
    expect(
      validateProductInput({
        ...product,
        prices: [{ currency: "EUR", amount: "0", interval: null }],
      }),
    ).toBe("invalid_price");
    // One-off prices have no interval; subscription prices need one.
    expect(
      validateProductInput({
        ...product,
        prices: [{ currency: "EUR", amount: "25", interval: "month" }],
      }),
    ).toBe("invalid_price");
    expect(
      validateProductInput({
        ...product,
        type: "subscription",
        prices: [
          { currency: "EUR", amount: "5", interval: "week" },
          { currency: "USD", amount: "50", interval: "year" },
        ],
      }),
    ).toBeNull();
  });
});

describe("payment links", () => {
  const now = new Date("2026-12-01T00:00:00Z");

  it("validates each kind", () => {
    expect(validateLinkInput({ kind: "open" }, now)).toBeNull();
    expect(
      validateLinkInput({ kind: "amount", amount: "10", currency: "USD" }, now),
    ).toBeNull();
    expect(validateLinkInput({ kind: "amount", amount: "10" }, now)).toBe(
      "invalid_currency",
    );
    expect(validateLinkInput({ kind: "product", productId: "p" }, now)).toBe(
      "invalid_product",
    );
    expect(validateLinkInput({ kind: "x" as never }, now)).toBe("invalid_kind");
  });

  it("checks expiry and redirect", () => {
    expect(
      validateLinkInput(
        { kind: "open", expiresAt: "2026-11-30T00:00:00Z" },
        now,
      ),
    ).toBe("invalid_expiry");
    expect(
      validateLinkInput(
        { kind: "open", redirectUrl: "http://shop.example" },
        now,
      ),
    ).toBe("invalid_redirect");
    expect(
      validateLinkInput(
        { kind: "open", redirectUrl: "https://shop.example/thanks" },
        now,
      ),
    ).toBeNull();
  });
});
