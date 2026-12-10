import type { Limit } from "./accounts";
import type { Currency } from "./assets";

/** How an AI agent connects: an MCP client (e.g. Claude) or the Polaris CLI. */
export type AgentKind = "mcp" | "cli";

export interface AgentAccountAccess {
  accountId: string;
  accountName: string;
  currency: Currency;
  perTransactionLimit: Limit | null;
  monthlyLimit: Limit | null;
  /** Sent or awaiting approval this calendar month (UTC), in the account currency. */
  spentThisMonth: string;
  /** Whether the caller can change limits or remove the agent from this account. */
  canManage: boolean;
  /**
   * Its own agent account: limits live in its Privy policy (changed on the
   * account's page), and disconnecting the agent is how it leaves.
   */
  agentAccount: boolean;
}

export interface Agent {
  id: string;
  name: string;
  kind: AgentKind;
  status: "active" | "revoked";
  createdAt: string;
  lastUsedAt: string | null;
  accounts: AgentAccountAccess[];
}

export interface AgentsResponse {
  agents: Agent[];
}

export interface UpdateAgentLimitsRequest {
  perTransactionLimit: Limit;
  monthlyLimit: Limit | null;
}

/** What the consent screen needs to show for an OAuth authorization request. */
export interface AuthorizeInfo {
  clientName: string;
  kind: AgentKind;
  /** The agent brings its own signing key (the CLI): it keeps it. */
  ownKey: boolean;
  /** The agent's existing agent account, when reconnecting. */
  agentAccount: { id: string; name: string; currency: Currency } | null;
  /** Accounts the user can grant (admin or above), with any existing grant. */
  accounts: {
    id: string;
    name: string;
    currency: Currency;
    grant: { perTransactionLimit: string; monthlyLimit: string | null } | null;
  }[];
}

export interface AuthorizeGrant {
  accountId: string;
  /** Decimal strings in the account currency. */
  perTransactionLimit: string;
  monthlyLimit: string | null;
}

/** OAuth authorization parameters plus the user's decision on the consent screen. */
export interface AuthorizeRequest {
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  code_challenge_method: string;
  state: string | null;
  resource: string | null;
  scope: string | null;
  /** The agent's public key (base64 SPKI, P-256): from `polaris_signer_key`. */
  signer_key?: string | null;
  /** Access to existing accounts. Empty, with no `newAccount`, means "Deny". */
  grants: AuthorizeGrant[];
  /** Opens an account dedicated to this agent. */
  newAccount?: NewAgentAccount | null;
  /** Reconnecting: keep using the agent's existing agent account. */
  keep?: boolean;
}

/** An account dedicated to the agent being connected. */
export interface NewAgentAccount {
  name: string;
  currency: Currency;
  /** Most one payment can be (decimal, account currency), or null for no cap. */
  perPaymentCap: string | null;
}

/** PATCH /api/accounts/{id}/agent: what the owner changes (signed on device). */
export interface AgentAccountCapRequest {
  perPaymentCap: string | null;
}

export interface AuthorizeResponse {
  redirect: string;
}

/** Public base URL paths used by the MCP server and CLI. */
export const MCP_PATH = "/api/mcp";
/** The read-only MCP server (no tools that move money), for stores that require it. */
export const MCP_READONLY_PATH = `${MCP_PATH}/readonly`;

/**
 * The two MCP servers: full access (can also pay, buy, manage subscriptions
 * and request cards, within the user's limits) and read-only (only looks;
 * the one listed in Claude's and ChatGPT's directories).
 */
export const MCP_ACCESS = ["full", "readonly"] as const;
export type McpAccess = (typeof MCP_ACCESS)[number];
export const mcpPath = (access: McpAccess) =>
  access === "readonly" ? MCP_READONLY_PATH : MCP_PATH;

/** The Polaris plugin in Claude's directory (read-only server + skill). */
export const CLAUDE_PLUGIN_URL =
  "https://claude.ai/plugins/id/c316410c-b484-4675-b8d7-604bcbf9c136%40anthropic-plugin-directory";

/** The CLI on npm. */
export const CLI_PACKAGE = "@polarismoney/cli";

/** The CLI's public repo, which also holds its agent skill (`npx skills add`). */
export const CLI_REPO = "polaris-money/polaris-cli";

/** Installs the CLI's SKILL.md for any agent the skills CLI (skills.sh) supports. */
export const SKILLS_ADD_COMMAND = `npx skills add ${CLI_REPO}`;

/** Where people connect Polaris, as shown in Settings › AI agents. */
export type AgentClient = "claude" | "chatgpt" | "claude_code" | "codex";
export const AGENT_CLIENTS: AgentClient[] = [
  "claude",
  "chatgpt",
  "claude_code",
  "codex",
];

/** Terminal commands to connect an agent (MCP) or install the CLI and its skill. */
export function agentCommands(mcpUrl: string) {
  return {
    install: `npm install -g ${CLI_PACKAGE}`,
    login: "polaris login",
    skill: (agent: "claude" | "codex") =>
      `polaris skill install --agent ${agent}`,
    claudeCodeMcp: `claude mcp add --transport http polaris ${mcpUrl}`,
    codexMcp: `codex mcp add polaris --url ${mcpUrl}`,
    codexLogin: "codex mcp login polaris",
  };
}
