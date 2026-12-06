# Polaris Money CLI and agent skill

Use your [Polaris Money](https://www.polaris.money) accounts from the terminal, in scripts and with AI agents: check balances, list transactions, send payments and buy from businesses, within the limits you set.

[![npm](https://img.shields.io/npm/v/@polarismoney/cli)](https://www.npmjs.com/package/@polarismoney/cli)

## Install the CLI

```sh
npm install -g @polarismoney/cli
polaris login
```

`polaris login` opens your browser. You choose which accounts the CLI can use and set limits for each. See the [CLI README](packages/cli/README.md) for every command.

## Add the skill to your agent

[`skills/polaris/SKILL.md`](skills/polaris/SKILL.md) teaches coding agents to use the CLI safely: they read with `--json` and confirm with you before any payment.

```sh
# With the CLI installed: Claude Code and Codex
polaris skill install

# Or with the skills CLI, for any supported agent
npx skills add polaris-money/polaris-cli
```

## Or connect over MCP

Claude, ChatGPT, Claude Code, Codex and other MCP clients can connect to the hosted server without the CLI:

```text
https://www.polaris.money/api/mcp
```

```sh
claude mcp add --transport http polaris https://www.polaris.money/api/mcp
codex mcp add polaris --url https://www.polaris.money/api/mcp && codex mcp login polaris
```

In Claude (web or desktop): Settings › Connectors › Add custom connector. In ChatGPT (web): Plugins › + › Add custom MCP server, with OAuth. Step-by-step instructions are also in the Polaris app under Settings › AI agents.

## Repository

| Path               | What                                                                  |
| ------------------ | --------------------------------------------------------------------- |
| `skills/polaris/`  | The agent skill                                                       |
| `packages/cli/`    | `@polarismoney/cli`                                                   |
| `packages/shared/` | Types and helpers shared with the Polaris apps (bundled into the CLI) |
| `packages/i18n/`   | Locale list the shared types refer to                                 |

```sh
pnpm install
pnpm test
pnpm build      # packages/cli/dist/index.js
```

This repository is a read-only mirror of the Polaris monorepo, updated automatically. Issues are welcome. Pull requests can't be merged here directly, but we'll bring good ones over.

## License

[MIT](LICENSE)
