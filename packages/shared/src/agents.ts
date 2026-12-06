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
  /** Empty means "Deny". */
  grants: AuthorizeGrant[];
}

export interface AuthorizeResponse {
  redirect: string;
}

/** Public base URL paths used by the MCP server and CLI. */
export const MCP_PATH = "/api/mcp";

/** The CLI on npm. */
export const CLI_PACKAGE = "@polarismoney/cli";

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
