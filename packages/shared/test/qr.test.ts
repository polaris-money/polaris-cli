import { describe, expect, it } from "vitest";
import { parsePaymentQr, paymentLinkPath } from "../src/qr";

const EVM = "0x1111111111111111111111111111111111111111";
const SOL = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const BASE_SEPOLIA_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";

describe("payment links", () => {
  it("builds personal links", () => {
    expect(paymentLinkPath("ana")).toBe("/pay/@ana");
    expect(
      paymentLinkPath("ana", {
        amount: "12.5",
        currency: "EUR",
        note: "Lunch",
      }),
    ).toBe("/pay/@ana?amount=12.5&currency=EUR&note=Lunch");
  });

  it("reads Polaris links, with or without a locale", () => {
    expect(
      parsePaymentQr(
        "https://www.polaris.money/pay/@Ana?amount=5&currency=usd",
        "testnet",
      ),
    ).toEqual({
      kind: "polaris",
      username: "ana",
      amount: "5",
      currency: "USD",
      note: undefined,
    });
    expect(
      parsePaymentQr("https://polaris.money/pt/pay/ana", "testnet"),
    ).toMatchObject({
      kind: "polaris",
      username: "ana",
    });
    expect(
      parsePaymentQr("http://localhost:3000/pay/@ana", "testnet", [
        "localhost:3000",
      ]),
    ).toMatchObject({ kind: "polaris", username: "ana" });
    expect(
      parsePaymentQr("https://evil.example/pay/@ana", "testnet"),
    ).toBeNull();
    expect(
      parsePaymentQr("https://www.polaris.money/pay/@x", "testnet"),
    ).toBeNull();
  });
});

describe("wallet QR codes", () => {
  it("reads plain addresses", () => {
    expect(parsePaymentQr(EVM, "testnet")).toEqual({
      kind: "address",
      address: EVM,
      family: "evm",
    });
    expect(parsePaymentQr(SOL, "testnet")).toMatchObject({ family: "solana" });
    expect(parsePaymentQr("hello", "testnet")).toBeNull();
  });

  it("reads EIP-681 token transfers and native amounts", () => {
    expect(
      parsePaymentQr(
        `ethereum:${BASE_SEPOLIA_USDC}@84532/transfer?address=${EVM}&uint256=12500000`,
        "testnet",
      ),
    ).toEqual({
      kind: "address",
      address: EVM,
      family: "evm",
      network: "base",
      asset: "usdc",
      amount: "12.5",
    });
    expect(
      parsePaymentQr(
        `ethereum:${EVM}@11155111?value=1500000000000000000`,
        "testnet",
      ),
    ).toMatchObject({ network: "ethereum", asset: "eth", amount: "1.5" });
    expect(parsePaymentQr(`ethereum:${EVM}`, "testnet")).toMatchObject({
      address: EVM,
      network: undefined,
    });
  });

  it("reads Solana Pay", () => {
    expect(
      parsePaymentQr(`solana:${SOL}?amount=0.25`, "testnet"),
    ).toMatchObject({
      address: SOL,
      network: "solana",
      asset: "sol",
      amount: "0.25",
    });
  });
});

describe("merchant links", () => {
  it("reads stored links and shops", () => {
    expect(
      parsePaymentQr("https://www.polaris.money/l/AbC123xyz456", "testnet"),
    ).toEqual({ kind: "link", linkId: "AbC123xyz456" });
    expect(
      parsePaymentQr("https://polaris.money/es/l/AbC123xyz456/", "testnet"),
    ).toEqual({ kind: "link", linkId: "AbC123xyz456" });
    expect(
      parsePaymentQr("https://www.polaris.money/m/cafe-lisboa", "testnet"),
    ).toEqual({ kind: "merchant", slug: "cafe-lisboa" });
    expect(
      parsePaymentQr("https://evil.example/l/AbC123xyz456", "testnet"),
    ).toBeNull();
  });
});
