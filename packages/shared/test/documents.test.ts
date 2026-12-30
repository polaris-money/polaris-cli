import { describe, expect, it } from "vitest";
import {
  cleanDocumentFields,
  documentIdentity,
  ibanChecksumOk,
  isPayable,
  supplierForm,
  supplierInput,
} from "../src";

describe("document fields", () => {
  it("keeps good values and drops malformed ones", () => {
    const f = cleanDocumentFields({
      type: "invoice",
      totalAmount: "119.00",
      netAmount: "1,000",
      currency: "eur",
      senderName: "  Acme\u202e \n GmbH ",
      iban: "de89 3704 0044 0532 0130 00",
      documentDate: "2026-02-30",
      dueDate: "2026-12-31",
      bankType: "carrier pigeon",
      extra: "ignored",
    });
    expect(f).toMatchObject({
      type: "invoice",
      totalAmount: "119.00",
      netAmount: null,
      currency: "EUR",
      senderName: "Acme GmbH",
      iban: "DE89370400440532013000",
      documentDate: null,
      dueDate: "2026-12-31",
      bankType: null,
    });
    expect(f).not.toHaveProperty("extra");
    expect(cleanDocumentFields(null).type).toBe("other");
    expect(cleanDocumentFields({ totalAmount: "-5" }).totalAmount).toBeNull();
  });

  it("identifies the same document read slightly differently", () => {
    const base = {
      type: "invoice",
      senderName: "Café Ltd.",
      number: "INV-001",
      totalAmount: "12.50",
      currency: "EUR",
    };
    const id = documentIdentity(cleanDocumentFields(base));
    expect(id).not.toBeNull();
    expect(
      documentIdentity(
        cleanDocumentFields({
          ...base,
          senderName: "CAFE LTD",
          number: "inv 001",
          totalAmount: "12.5",
        }),
      ),
    ).toBe(id);
    expect(
      documentIdentity(cleanDocumentFields({ ...base, number: "INV-002" })),
    ).not.toBe(id);
    expect(
      documentIdentity(cleanDocumentFields({ ...base, totalAmount: null })),
    ).toBeNull();
    // Whole amounts keep their zeros.
    const of = (totalAmount: string) =>
      documentIdentity(cleanDocumentFields({ ...base, totalAmount }));
    expect(of("100")).toBe(of("100.00"));
    expect(of("100")).not.toBe(of("10"));
  });

  it("checks IBANs and what can be paid", () => {
    expect(ibanChecksumOk("DE89 3704 0044 0532 0130 00")).toBe(true);
    expect(ibanChecksumOk("DE88370400440532013000")).toBe(false);
    const f = (o: object) => cleanDocumentFields(o);
    expect(isPayable(f({ currency: "EUR", totalAmount: "5" }))).toBe(true);
    expect(isPayable(f({ currency: "GBP", totalAmount: "5" }))).toBe(false);
    expect(isPayable(f({ currency: "EUR", totalAmount: "0" }))).toBe(false);
  });

  it("fills in the payment form, and refuses incomplete details", () => {
    const form = supplierForm(
      cleanDocumentFields({
        senderName: "Acme GmbH",
        senderTaxId: "DE123",
        iban: "DE89370400440532013000",
        bic: "COBADEFFXXX",
      }),
    );
    expect(supplierInput(form, "EUR")).toEqual({
      kind: "business",
      businessId: "DE123",
      bankAccount: {
        type: "iban",
        ownerName: "Acme GmbH",
        iban: "DE89370400440532013000",
        bic: "COBADEFFXXX",
      },
    });
    const wrong = { ...form, iban: "DE88370400440532013000" };
    expect(supplierInput(wrong, "EUR")).toBeNull();
    expect(supplierInput({ ...form, businessId: " " }, "EUR")).toBeNull();
    expect(supplierInput(form, "USD")).toBeNull();
  });
});
