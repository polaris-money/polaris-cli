import type { Transaction } from "./accounts";
import { ASSETS } from "./assets";

const fold = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** "1.487,50", "1,487.5" and "$1487" as the plain decimals they can mean. */
function typedAmounts(word: string): string[] {
  const n = word.replace(/^[+\-−]?\p{Sc}?|\p{Sc}$/gu, "");
  if (!/^\d[\d.,]*$/.test(n)) return [];
  const last = Math.max(n.lastIndexOf("."), n.lastIndexOf(","));
  const whole = n.replace(/[.,]/g, "");
  return last < 0
    ? [whole]
    : // The last separator starts the decimals, or they all group thousands.
      [
        `${n.slice(0, last).replace(/[.,]/g, "")}.${n.slice(last + 1)}`,
        ...(/[.,]\d{3}$/.test(n) ? [whole] : []),
      ];
}

/** "1487.5" → "1487.50", so typing the cents finds it. */
const withCents = (amount: string) => {
  const [whole, decimals = ""] = amount.split(".");
  return `${whole}.${decimals.padEnd(2, "0")}`;
};

/**
 * Transactions matching typed text. Every word has to be found: in the names
 * on either side, the note or the currency, or as the start of the amount or
 * the address. Accents and case don't matter.
 */
export function filterTransactions(
  transactions: Transaction[],
  q: string,
  /** Names of the user's accounts, by ID. */
  accountNames?: ReadonlyMap<string, string>,
): Transaction[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (words.length === 0) return transactions;
  const typed = words.map((word) => ({ word, amounts: typedAmounts(word) }));
  return transactions.filter((tx) => {
    const text = fold(
      [
        accountNames?.get(tx.accountId),
        tx.counterpartyMerchant?.name,
        tx.counterpartyAccount?.name,
        tx.counterpartyBank?.name,
        tx.counterpartyBank?.last4,
        tx.counterpartyUser?.displayName,
        tx.counterpartyUser && `@${tx.counterpartyUser.username}`,
        tx.initiatedBy?.name,
        tx.note,
        ASSETS[tx.asset].symbol,
      ]
        .filter(Boolean)
        .join("\n"),
    );
    const amounts = [tx.amount, tx.usdValue]
      .filter((a) => a !== null)
      .map(withCents);
    return typed.every(
      ({ word, amounts: wanted }) =>
        text.includes(word) ||
        wanted.some((w) => amounts.some((a) => a.startsWith(w))) ||
        // Digits alone would match addresses by chance.
        (wanted.length === 0 && fold(tx.counterparty).startsWith(word)),
    );
  });
}
