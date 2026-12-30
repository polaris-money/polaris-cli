# Polaris Money CLI

Use your [Polaris Money](https://www.polaris.money) accounts from the terminal, in scripts and with AI agents: check balances, list transactions and send payments within the limits you set.

## Install

```sh
npm install -g @polarismoney/cli
polaris login
```

`polaris login` opens your browser. You choose which accounts the CLI can use and set a per-payment limit (and optionally a monthly limit) for each. The CLI acts as a member of those accounts, marked "AI agent". You can change its limits or disconnect it at any time in Settings › AI agents.

Requires Node.js 20 or later. To run it without installing: `npx @polarismoney/cli login`.

## Commands

```text
polaris login                     Connect the CLI to your accounts
polaris logout                    Sign the CLI out
polaris accounts                  Accounts the CLI can access
polaris balance <accountId>       Balance per asset and network
polaris total [--currency USD]    Total across accounts
polaris transactions [--account <id>] [--limit 20] [--cursor <c>]
polaris pay --account <id> --to <address> --amount <n> --asset <asset> --network <network> [--yes]
polaris payment <paymentId>       Status of a payment
polaris upload <file>             Upload a receipt or invoice and get its file ID
polaris attach <file|fileId> --transaction <id>
polaris shop <handle|url>         A business's products and prices
polaris buy --account <id> --business <handle> --product <id> [--price <id>] [--yes]
polaris buy --account <id> --link <url> [--amount <n>] [--yes]
polaris subscriptions [--account <id>]
polaris unsubscribe <subscriptionId> [--yes]
polaris cards                     The card of each account, and card requests
polaris card <cardId>             One card, with what it can spend now
polaris request-card --account <id> [--funding tempo_ousd|base_usdc] [--name <name>]
polaris skill install [--agent claude|codex]
polaris skill                     Print the SKILL.md
```

Add `--json` to any command for machine-readable output. Payments above the limits you set are refused, and payments that need approval wait for an account owner.

### Buying from a business

`polaris shop acme` lists what the business sells, with product and price IDs. `polaris buy` shows the amount (and, for subscriptions, when it renews) and asks before paying. Subscriptions are charged again every period from the same account, within the CLI's limits, until you run `polaris unsubscribe` or cancel them in the app. A cancelled subscription stays usable until the end of the period already paid.

### Receipts and invoices

`polaris attach invoice.pdf --transaction <id>` attaches a file to a transaction (find its ID with `polaris transactions`), where everyone in that account can open it. To do it in two steps, `polaris upload` returns a file ID that `polaris attach` accepts for a day; after that, a file nobody attached is deleted. PDF, JPEG, PNG and WebP files work, up to 4 MB each and 10 per transaction. The CLI can't open or remove attached files.

### Agent accounts

When you run `polaris login`, you can give the CLI an account of its own instead of access to your existing accounts. It can only spend what you move into it, each payment can be capped, and Privy (our wallet provider) enforces that cap on every payment. The CLI keeps its own signing key in `~/.config/polaris/keys.json` (readable only by you); Polaris prepares each payment, the CLI signs it, and neither can pay alone. Top it up or move money out in the Polaris app, and disconnect it there anytime.

### Cards

Each USD account can have one virtual Visa debit card, which spends from the account as purchases happen. The CLI sees the card of every account it can access. `polaris request-card` asks the account owner for a card on an account that has none: they get a notification and finish it in the Polaris app (an identity check the first time, then approving the card on their device). The CLI never sees card numbers.

## Use it as an agent skill

The package ships a [`SKILL.md`](skills/polaris/SKILL.md) that teaches coding agents how to use the CLI safely (always `--json`, and confirming with you before any payment). Install it for Claude Code (`~/.claude/skills/polaris`) and Codex (`~/.agents/skills/polaris`):

```sh
polaris skill install                 # both
polaris skill install --agent claude  # or just one
```

Start a new session afterwards. `polaris skill` prints the file, to install it anywhere else. With the [skills CLI](https://skills.sh) you can also install it for other agents, straight from GitHub:

```sh
npx skills add polaris-money/polaris-cli
```

## MCP server

AI assistants that support MCP can connect directly, without the CLI. The server URL is:

```text
https://www.polaris.money/api/mcp
```

- **Claude** (web or desktop, then also mobile): Settings › Connectors › Add custom connector, and paste the URL.
- **ChatGPT** (web): Plugins › + › Add custom MCP server, paste the URL and choose OAuth. Depends on your plan and workspace settings.
- **Claude Code:**

  ```sh
  claude mcp add --transport http polaris https://www.polaris.money/api/mcp
  ```

  Then run `/mcp` in Claude Code to sign in.

- **Codex:**

  ```sh
  codex mcp add polaris --url https://www.polaris.money/api/mcp
  codex mcp login polaris
  ```

Either way you sign in to Polaris and choose which accounts the agent can use, and its limits.

## Source

[github.com/polaris-money/polaris-cli](https://github.com/polaris-money/polaris-cli). Issues welcome.

## License

MIT
