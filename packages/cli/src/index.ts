import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import {
  type AccountDetail,
  type AccountsResponse,
  type AgentCardDetail,
  type AgentCardsResponse,
  ApiError,
  ASSET_IDS,
  ATTACHMENT_MAX_MB,
  ATTACHMENTS_MAX,
  CARD_FUNDINGS,
  type CardFunding,
  type CardRequest,
  type Checkout,
  type CheckoutQuote,
  type CheckoutRequest,
  type CheckoutResult,
  type CheckoutTarget,
  CURRENCIES,
  createApi,
  type MerchantPublic,
  NETWORK_IDS,
  type Payment,
  type Price,
  type Product,
  parseShopReference,
  type Subscription,
  type SubscriptionsResponse,
  type TransactionsResponse,
  type UploadedFile,
} from "@polaris/shared";
import { clearSession, credentialsPath, loadSession } from "./credentials";
import { isFileId, postFile, readAttachment } from "./files";
import { accessToken, CliError, login, revoke } from "./oauth";
import { signIfNeeded } from "./signer";
import {
  installSkill,
  SKILL_AGENTS,
  type SkillAgent,
  skillMarkdown,
} from "./skill";
import { short, table } from "./table";

/** Set at build time from package.json (see tsup.config.ts). */
declare const __CLI_VERSION__: string;
const VERSION = typeof __CLI_VERSION__ === "string" ? __CLI_VERSION__ : "dev";

const HELP = `Polaris Money CLI

Usage: polaris <command> [options]

Commands:
  login                         Connect this CLI to your Polaris accounts (opens the browser)
  logout                        Sign this CLI out (disconnect it fully in Settings › AI agents)
  accounts                      List accounts this CLI can access
  balance <accountId>           Balance of an account, per asset and network
  total [--currency USD]        Total balance across accounts (${CURRENCIES.join(", ")})
  transactions [--account <id>] [--limit 20] [--cursor <c>]
                                Recent transactions, newest first
  pay --account <id> --to <address> --amount <n> --asset <asset> --network <network> [--yes]
                                Send a payment (within this CLI's limits)
  payment <paymentId>           Status of a payment
  upload <file>                 Upload a receipt or invoice (PDF, JPEG, PNG, WebP; up to ${ATTACHMENT_MAX_MB} MB) and get
                                its file ID, to attach within a day
  attach <file|fileId> --transaction <id>
                                Attach a receipt or invoice to a transaction
  shop <handle|url>             A business's products and prices (or what a payment link asks for)
  buy --account <id> --business <handle> --product <id> [--price <id>] [--yes]
  buy --account <id> --link <url> [--amount <n>] [--yes]
                                Buy a product, subscribe to one, or pay a payment link
  subscriptions [--account <id>]
                                Subscriptions paid from the accounts this CLI can access
  unsubscribe <subscriptionId> [--yes]
                                Stop a subscription renewing (usable until the paid period ends)
  cards                         The card of each account this CLI can access, and card requests
  card <cardId>                 One card, with what it can spend now
  request-card --account <id> [--funding ${CARD_FUNDINGS.join("|")}] [--name <name>]
                                Ask the account owner for a card (they finish it in the Polaris app)
  skill install [--agent claude|codex]
                                Teach Claude Code and Codex to use this CLI (installs its SKILL.md)
  skill                         Print the SKILL.md, to install it somewhere else

Options:
  --json                        Print raw JSON
  --api <url>                   Polaris server (default: $POLARIS_API_URL or https://www.polaris.money)
  -v, --version                 Show the CLI version
  -h, --help                    Show this help

Assets: ${ASSET_IDS.join(", ")}
Networks: ${NETWORK_IDS.join(", ")}
`;

const ERRORS: Record<string, string> = {
  limit_exceeded: "This is above the CLI's per-payment limit on that account.",
  monthly_limit_exceeded:
    "This would go over the CLI's monthly limit on that account.",
  insufficient_funds:
    "The account doesn't hold enough of that asset on that network.",
  unsupported_asset: "That account can't send this asset on this network.",
  invalid_recipient: "The recipient isn't a valid address on that network.",
  invalid_amount: "The amount must be a positive number, like 12.50.",
  too_many_decimals: "The amount has more decimals than the asset supports.",
  signing_unavailable:
    "Payments aren't enabled on this account yet. The account owner needs to open the Polaris app once.",
  forbidden: "This CLI isn't allowed to do that on this account.",
  not_found: "Not found, or this CLI doesn't have access to it.",
  unauthorized:
    "Your session expired or was disconnected. Run `polaris login` again.",
  currency_mismatch:
    "This price is in another currency than the account. Pick a price in the account's currency (--price).",
  business_network:
    "Businesses are paid on Tempo or Solana. Move enough of this currency to one of them first.",
  merchant_unavailable: "This business isn't taking payments.",
  disabled: "This link or product can't be paid any more.",
  expired: "This payment link has expired.",
  used: "This payment link was already paid.",
  self: "You can't pay a business you own, or one owned by this account's owner.",
  agent_account:
    "Agent accounts can't do that (no subscriptions, teammates or approval rules).",
  policy_violation:
    "Refused by the account's limits (max per payment, or not a plain payment).",
  invalid_file: "Only PDF, JPEG, PNG and WebP files work.",
  file_too_large: `Files can be up to ${ATTACHMENT_MAX_MB} MB.`,
  too_many_files: `A transaction can have up to ${ATTACHMENTS_MAX} files.`,
  too_many_uploads:
    "Too many uploaded files are waiting. Attach them first, or try again tomorrow.",
  already_attached: "That file is already attached to another transaction.",
  uploads_unavailable: "Files can't be uploaded right now. Try again later.",
  not_cancellable:
    "This subscription isn't active, so there's nothing to cancel.",
  card_exists: "This account already has a card (one card per account).",
  not_usd: "Cards spend from USD accounts only.",
  cards_unavailable: "Cards aren't available for these accounts yet.",
  invalid_funding: `--funding must be one of: ${CARD_FUNDINGS.join(", ")}.`,
  plan_cards:
    "The account owner has as many cards as their membership allows. They can upgrade in the Polaris app.",
};

/** "12.50 USD", or "5 EUR / month" for subscriptions. */
const priceText = (amount: string, currency: string, interval: string | null) =>
  `${amount} ${currency}${interval ? ` / ${interval}` : ""}`;

async function confirm(question: string, yes: boolean | undefined) {
  if (yes) return true;
  if (!process.stdin.isTTY) {
    throw new CliError("Pass --yes to confirm when not running interactively.");
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const answer = await rl.question(`${question} [y/N] `);
  rl.close();
  if (/^y(es)?$/i.test(answer.trim())) return true;
  console.error("Cancelled.");
  return false;
}

async function main(argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: "boolean" },
      api: { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      currency: { type: "string" },
      account: { type: "string" },
      limit: { type: "string" },
      cursor: { type: "string" },
      to: { type: "string" },
      amount: { type: "string" },
      asset: { type: "string" },
      network: { type: "string" },
      business: { type: "string" },
      product: { type: "string" },
      price: { type: "string" },
      link: { type: "string" },
      yes: { type: "boolean", short: "y" },
      agent: { type: "string" },
      funding: { type: "string" },
      name: { type: "string" },
      transaction: { type: "string" },
    },
  });
  const [command, arg] = positionals;
  if (values.version) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }
  if (!command || values.help || command === "help") {
    process.stdout.write(HELP);
    return;
  }

  // Local only: no server or session needed.
  if (command === "skill") {
    if (!arg) {
      process.stdout.write(skillMarkdown());
      return;
    }
    if (arg !== "install") {
      throw new CliError(
        "Usage: polaris skill [install [--agent claude|codex]]",
      );
    }
    const agent = values.agent?.toLowerCase();
    if (agent && !SKILL_AGENTS.includes(agent as SkillAgent)) {
      throw new CliError(`--agent must be one of: ${SKILL_AGENTS.join(", ")}`);
    }
    const paths = installSkill(agent ? [agent as SkillAgent] : SKILL_AGENTS);
    for (const path of paths) console.log(`Installed ${path}`);
    console.log(
      "Start a new Claude Code or Codex session to use it. Run `polaris login` first if you haven't.",
    );
    return;
  }

  const baseUrl = (
    values.api ??
    process.env.POLARIS_API_URL ??
    "https://www.polaris.money"
  ).replace(/\/$/, "");
  const out = (value: unknown, text: () => string) =>
    console.log(values.json ? JSON.stringify(value, null, 2) : text());
  const api = createApi({
    baseUrl,
    getAccessToken: () => accessToken(baseUrl),
    fetch: (url, init) => fetch(url, init),
  });

  switch (command) {
    case "login": {
      await login(baseUrl, (line) => console.error(line));
      const { accounts } = await api<AccountsResponse>("/api/accounts");
      console.log(
        `Connected to ${accounts.length} account${accounts.length === 1 ? "" : "s"}: ${accounts.map((a) => a.name).join(", ")}`,
      );
      return;
    }

    case "logout": {
      const session = loadSession(baseUrl);
      if (session) await revoke(baseUrl, session);
      clearSession(baseUrl);
      console.log(`Logged out (removed ${baseUrl} from ${credentialsPath()}).`);
      return;
    }

    case "accounts": {
      const res = await api<AccountsResponse>("/api/accounts");
      out(res.accounts, () =>
        table(
          ["ID", "NAME", "TYPE", "CURRENCY", "BALANCE", "USD"],
          res.accounts.map((a) => [
            a.id,
            a.name,
            a.kind === "agent"
              ? `agent${a.agent?.perPaymentCap ? ` (max ${a.agent.perPaymentCap}/payment)` : ""}`
              : "standard",
            a.currency,
            a.balance,
            a.usdValue,
          ]),
        ),
      );
      return;
    }

    case "balance": {
      if (!arg) throw new CliError("Usage: polaris balance <accountId>");
      const a = await api<AccountDetail>(
        `/api/accounts/${encodeURIComponent(arg)}`,
      );
      out(
        {
          id: a.id,
          name: a.name,
          currency: a.currency,
          balance: a.balance,
          usdValue: a.usdValue,
          assets: a.balances,
        },
        () =>
          `${a.name}: ${a.balance} ${a.currency} ($${a.usdValue})\n\n${table(
            ["ASSET", "NETWORK", "AMOUNT", "USD"],
            a.balances.map((b) => [b.asset, b.network, b.amount, b.usdValue]),
          )}`,
      );
      return;
    }

    case "total": {
      const currency = (values.currency ?? "USD").toUpperCase();
      const res = await api<AccountsResponse>(
        `/api/accounts?currency=${encodeURIComponent(currency)}`,
      );
      out(
        res.total,
        () =>
          `${res.total.amount} ${res.total.currency} across ${res.accounts.length} account(s)`,
      );
      return;
    }

    case "transactions": {
      const params = new URLSearchParams();
      if (values.account) params.set("accountId", values.account);
      if (values.limit) params.set("limit", values.limit);
      if (values.cursor) params.set("cursor", values.cursor);
      const res = await api<TransactionsResponse>(
        `/api/transactions?${params}`,
      );
      out(res, () => {
        const rows = res.transactions.map((t) => [
          t.occurredAt.slice(0, 16).replace("T", " "),
          t.direction === "in" ? "in" : "out",
          `${t.amount} ${t.asset}`,
          t.network,
          t.status,
          short(t.counterparty),
          t.initiatedBy?.name ?? "",
          t.id,
        ]);
        const more = res.nextCursor
          ? `\n\nMore: --cursor ${res.nextCursor}`
          : "";
        return rows.length
          ? table(
              [
                "DATE (UTC)",
                "DIR",
                "AMOUNT",
                "NETWORK",
                "STATUS",
                "COUNTERPARTY",
                "BY",
                "ID",
              ],
              rows,
            ) + more
          : "No transactions yet.";
      });
      return;
    }

    case "pay": {
      const { account, to, amount, asset, network } = values;
      if (!account || !to || !amount || !asset || !network) {
        throw new CliError(
          "Usage: polaris pay --account <id> --to <address> --amount <n> --asset <asset> --network <network> [--yes]",
        );
      }
      const ok = await confirm(
        `Send ${amount} ${asset} on ${network} to ${to} from account ${account}?`,
        values.yes,
      );
      if (!ok) return;
      const payment = await signIfNeeded(
        api,
        baseUrl,
        await api<Payment>(
          `/api/accounts/${encodeURIComponent(account)}/payments`,
          {
            method: "POST",
            body: JSON.stringify({ recipient: to, amount, asset, network }),
          },
        ),
      );
      out(payment, () => describePayment(payment));
      if (payment.status === "failed") process.exitCode = 1;
      return;
    }

    case "payment": {
      if (!arg) throw new CliError("Usage: polaris payment <paymentId>");
      const payment = await api<Payment>(
        `/api/payments/${encodeURIComponent(arg)}`,
      );
      out(payment, () => describePayment(payment));
      return;
    }

    case "upload": {
      if (!arg) throw new CliError("Usage: polaris upload <file>");
      const file = await postFile<UploadedFile>(
        baseUrl,
        "/api/attachments",
        readAttachment(arg),
      );
      out(
        file,
        () =>
          `Uploaded ${file.name}\nFile ID: ${file.id}\nAttach it before ${file.expiresAt.slice(0, 16).replace("T", " ")} UTC, or it's deleted: polaris attach ${file.id} --transaction <id>`,
      );
      return;
    }

    case "attach": {
      const { transaction } = values;
      if (!arg || !transaction) {
        throw new CliError(
          "Usage: polaris attach <file|fileId> --transaction <transactionId>",
        );
      }
      const path = `/api/transactions/${encodeURIComponent(transaction)}/attachments`;
      const { id } = isFileId(arg)
        ? await api<{ id: string }>(path, {
            method: "POST",
            body: JSON.stringify({ fileId: arg }),
          })
        : await postFile<{ id: string }>(baseUrl, path, readAttachment(arg));
      out(
        { id, transactionId: transaction },
        () => `Attached to ${transaction}.`,
      );
      return;
    }

    case "shop": {
      const ref = arg ? parseShopReference(arg) : null;
      if (!ref) throw new CliError("Usage: polaris shop <handle|url>");
      if ("linkId" in ref) {
        const c = await api<Checkout>(
          `/api/checkout?link=${encodeURIComponent(ref.linkId)}`,
        );
        out(c, () =>
          [
            `${c.merchant.name} (@${c.merchant.slug})`,
            c.product ? `Product: ${c.product.name}` : null,
            `Amount: ${c.amount ? priceText(c.amount, c.currency ?? "", c.interval) : "open (pass --amount)"}`,
            c.reference ? `Reference: ${c.reference}` : null,
            c.unavailable ? `Can't be paid: ${c.unavailable}` : null,
            `\nPay with: polaris buy --account <id> --link ${ref.linkId}`,
          ]
            .filter((l) => l !== null)
            .join("\n"),
        );
        return;
      }
      const shop = await api<{ merchant: MerchantPublic; products: Product[] }>(
        `/api/merchants/${encodeURIComponent(ref.merchant)}`,
      );
      out(shop, () => {
        const m = shop.merchant;
        const head = `${m.name} (@${m.slug})${m.verified ? " ✓" : ""}${m.description ? `\n${m.description}` : ""}`;
        const rows = shop.products.flatMap((p) =>
          p.prices.map((price) => [
            p.id,
            price.id,
            p.name,
            priceText(price.amount, price.currency, price.interval),
          ]),
        );
        return rows.length
          ? `${head}\n\n${table(["PRODUCT", "PRICE ID", "NAME", "PRICE"], rows)}\n\nBuy with: polaris buy --account <id> --business ${m.slug} --product <product> [--price <price id>]`
          : `${head}\n\nNo products listed.`;
      });
      return;
    }

    case "buy": {
      const { account } = values;
      if (!account || (!values.link && !(values.business && values.product))) {
        throw new CliError(
          "Usage: polaris buy --account <id> (--business <handle> --product <id> [--price <id>] | --link <url> [--amount <n>]) [--yes]",
        );
      }
      let target: CheckoutTarget;
      if (values.link) {
        const ref = parseShopReference(values.link);
        target = ref && "linkId" in ref ? ref : { linkId: values.link.trim() };
      } else {
        const ref = parseShopReference(values.business ?? "");
        if (!ref || !("merchant" in ref)) {
          throw new CliError("--business must be a handle or shop URL.");
        }
        const shop = await api<{ products: Product[] }>(
          `/api/merchants/${encodeURIComponent(ref.merchant)}`,
        );
        const product = shop.products.find((p) => p.id === values.product);
        if (!product) throw new CliError(`No product ${values.product}.`);
        let price: Price | undefined;
        if (values.price) {
          price = product.prices.find((p) => p.id === values.price);
        } else if (product.prices.length === 1) {
          price = product.prices[0];
        } else {
          const a = await api<AccountDetail>(
            `/api/accounts/${encodeURIComponent(account)}`,
          );
          const matching = product.prices.filter(
            (p) => p.currency === a.currency,
          );
          price = matching.length === 1 ? matching[0] : undefined;
        }
        if (!price) {
          throw new CliError(
            `Pick a price with --price: ${product.prices.map((p) => `${p.id} (${priceText(p.amount, p.currency, p.interval)})`).join(", ")}`,
          );
        }
        target = {
          merchant: ref.merchant,
          productId: product.id,
          priceId: price.id,
        };
      }
      const req: CheckoutRequest = {
        target,
        accountId: account,
        ...(values.amount && { amount: values.amount }),
      };
      const q = await api<CheckoutQuote>("/api/checkout/quote", {
        method: "POST",
        body: JSON.stringify(req),
      });
      if (q.error) throw new ApiError(422, q.error);
      const what = q.interval
        ? `Subscribe for ${priceText(q.amount, q.currency, q.interval)} (first ${q.interval} now, renews ${q.renewsAt?.slice(0, 10)} until cancelled)`
        : `Pay ${q.amount} ${q.currency}`;
      const details = `${what} from account ${account}, in ${q.asset} on ${q.network}.${q.needsApproval ? " Needs a teammate's approval." : ""}`;
      if (!(await confirm(`${details}\nContinue?`, values.yes))) return;
      const paid = await api<CheckoutResult>("/api/checkout/pay", {
        method: "POST",
        body: JSON.stringify(req),
      });
      const r = {
        ...paid,
        payment: await signIfNeeded(api, baseUrl, paid.payment),
      };
      out(r, () =>
        [
          describePayment(r.payment),
          r.subscription
            ? `Subscription ${r.subscription.id}: ${r.subscription.status}. Cancel with: polaris unsubscribe ${r.subscription.id}`
            : null,
        ]
          .filter(Boolean)
          .join("\n"),
      );
      if (r.payment.status === "failed") process.exitCode = 1;
      return;
    }

    case "subscriptions": {
      const res = await api<SubscriptionsResponse>(
        `/api/subscriptions${values.account ? `?account=${encodeURIComponent(values.account)}` : ""}`,
      );
      out(res.subscriptions, () =>
        res.subscriptions.length
          ? table(
              ["ID", "BUSINESS", "PRODUCT", "PRICE", "STATUS", "NEXT / ENDS"],
              res.subscriptions.map((s) => [
                s.id,
                s.merchant.name,
                s.productName,
                priceText(s.amount, s.currency, s.interval),
                s.status,
                (s.nextChargeAt ?? s.endsAt ?? "").slice(0, 10),
              ]),
            )
          : "No subscriptions.",
      );
      return;
    }

    case "unsubscribe": {
      if (!arg)
        throw new CliError("Usage: polaris unsubscribe <subscriptionId>");
      if (!(await confirm(`Cancel subscription ${arg}?`, values.yes))) return;
      const s = await api<Subscription>(
        `/api/subscriptions/${encodeURIComponent(arg)}/cancel`,
        { method: "POST" },
      );
      out(s, () =>
        s.status === "cancelled"
          ? `Cancelled. ${s.merchant.name} stays usable until ${s.endsAt?.slice(0, 10)}; nothing more is charged.`
          : `Cancelled: ${s.merchant.name} ${s.productName} has ended.`,
      );
      return;
    }

    case "cards": {
      const res = await api<AgentCardsResponse>("/api/cards");
      out(res, () => {
        if (!res.enabled)
          return "Cards aren't available for these accounts yet.";
        const cards = res.cards.length
          ? table(
              ["ID", "NAME", "LAST 4", "STATUS", "ACCOUNT", "FUNDING"],
              res.cards.map((c) => [
                c.id,
                c.nickname ?? "",
                c.last4 ?? "",
                c.status,
                c.accountName,
                c.funding,
              ]),
            )
          : "No cards yet. Ask for one with `polaris request-card --account <id>`.";
        const pending = res.requests.filter((r) => r.status === "pending");
        return pending.length
          ? `${cards}\n\nWaiting for the account owner:\n${pending.map(describeRequest).join("\n")}`
          : cards;
      });
      return;
    }

    case "card": {
      if (!arg) throw new CliError("Usage: polaris card <cardId>");
      const c = await api<AgentCardDetail>(
        `/api/cards/${encodeURIComponent(arg)}`,
      );
      out(
        c,
        () =>
          `${c.nickname ?? "Card"} •••• ${c.last4 ?? "????"} (${c.status})\nAccount: ${c.accountName} (${c.accountId}), pays with ${c.funding}\nCan spend now: ${c.available} USD`,
      );
      return;
    }

    case "request-card": {
      const { account, funding, name } = values;
      if (!account) {
        throw new CliError(
          `Usage: polaris request-card --account <id> [--funding ${CARD_FUNDINGS.join("|")}] [--name <name>]`,
        );
      }
      if (funding && !CARD_FUNDINGS.includes(funding as CardFunding)) {
        throw new CliError(
          `--funding must be one of: ${CARD_FUNDINGS.join(", ")}`,
        );
      }
      const r = await api<CardRequest>("/api/cards/requests", {
        method: "POST",
        body: JSON.stringify({
          accountId: account,
          ...(funding && { funding }),
          ...(name && { nickname: name }),
        }),
      });
      out(r, () => describeRequest(r));
      return;
    }

    default:
      throw new CliError(
        `Unknown command "${command}". Run \`polaris --help\`.`,
      );
  }
}

function describeRequest(r: CardRequest): string {
  switch (r.status) {
    case "pending":
      return `Requested a card for ${r.accountName} (${r.id}). The account owner finishes it in the Polaris app; check with: polaris cards`;
    case "completed":
      return `The card for ${r.accountName} was created: polaris card ${r.cardId}`;
    case "dismissed":
      return `The account owner turned down the card for ${r.accountName}.`;
  }
}

function describePayment(p: Payment): string {
  const head = `${p.amount} ${p.asset} on ${p.network} to ${p.recipient}`;
  switch (p.status) {
    case "sent":
      return `Sent ${head}\nTransaction: ${p.explorerUrl ?? p.txHash}\nPayment ID: ${p.id}`;
    case "pending_approval":
      return `Waiting for approval (${p.approvals.length}/${p.requiredApprovals}): ${head}\nA teammate can approve it in the Polaris app. Check with: polaris payment ${p.id}`;
    case "sending":
      return `Sending ${head}\nPayment ID: ${p.id}`;
    case "awaiting_signature":
      return `Waiting for your signature: ${head}\nOpen the Polaris app to send your own payments, or turn on automatic payments for this account.`;
    case "rejected":
      return `Rejected: ${head}`;
    case "failed":
      return `Failed: ${head}\n${p.error ?? ""}`;
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  if (error instanceof ApiError) {
    console.error(`Error: ${ERRORS[error.code] ?? error.code}`);
  } else if (error instanceof CliError) {
    console.error(`Error: ${error.message}`);
  } else if (
    error instanceof Error &&
    error.name === "TypeError" &&
    /fetch/i.test(error.message)
  ) {
    console.error("Error: Can't reach the Polaris server.");
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});
