import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { hostname } from "node:os";
import { loadSession, type Session, saveSession } from "./credentials";
import { signerPublicKey } from "./signer";

// OAuth 2.1 for a native app (RFC 8252): dynamic client registration, PKCE,
// and a loopback redirect on a random local port.

const CLI_SOFTWARE_ID = "money.polaris.cli";
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;

interface ServerMetadata {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
  revocation_endpoint: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export class CliError extends Error {}

async function metadata(baseUrl: string): Promise<ServerMetadata> {
  const res = await fetch(`${baseUrl}/.well-known/oauth-authorization-server`);
  if (!res.ok) throw new CliError(`Can't reach ${baseUrl} (${res.status})`);
  return (await res.json()) as ServerMetadata;
}

async function postForm<T>(url: string, params: Record<string, string>) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new CliError(body.error ?? `HTTP ${res.status}`);
  return body;
}

async function register(meta: ServerMetadata): Promise<string> {
  const res = await fetch(meta.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: `Polaris CLI (${hostname()})`,
      // Loopback redirects may use any port (RFC 8252 §7.3).
      redirect_uris: ["http://127.0.0.1/callback"],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      software_id: CLI_SOFTWARE_ID,
    }),
  });
  const body = (await res.json()) as { client_id?: string; error?: string };
  if (!res.ok || !body.client_id) {
    throw new CliError(
      `Client registration failed: ${body.error ?? res.status}`,
    );
  }
  return body.client_id;
}

function openBrowser(url: string): void {
  const [cmd, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", "", url]]
        : ["xdg-open", [url]];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true })
      .on("error", () => {})
      .unref();
  } catch {
    // The URL is printed too, so a missing opener isn't fatal.
  }
}

const PAGE = (message: string) =>
  `<!doctype html><meta charset="utf-8"><title>Polaris CLI</title><body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#0b0d14"><p>${message}</p></body>`;

/** Waits for the browser to come back to http://127.0.0.1:<port>/callback. */
function listenForCallback(state: string) {
  let resolve!: (code: string) => void;
  let reject!: (error: Error) => void;
  const result = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/callback") {
      res.writeHead(404).end();
      return;
    }
    const error = url.searchParams.get("error");
    const code = url.searchParams.get("code");
    const ok = !error && code && url.searchParams.get("state") === state;
    res
      .writeHead(ok ? 200 : 400, { "Content-Type": "text/html; charset=utf-8" })
      .end(
        PAGE(
          ok
            ? "Polaris CLI is connected. You can close this tab."
            : "Polaris CLI wasn't connected. You can close this tab.",
        ),
      );
    if (ok) resolve(code);
    else
      reject(
        new CliError(
          error === "access_denied"
            ? "Access was denied in the browser."
            : `Login failed: ${error ?? "invalid callback"}`,
        ),
      );
  });
  const timer = setTimeout(
    () => reject(new CliError("Timed out waiting for the browser.")),
    LOGIN_TIMEOUT_MS,
  );
  const port = new Promise<number>((res) =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      res(typeof address === "object" && address ? address.port : 0);
    }),
  );
  const close = () => {
    clearTimeout(timer);
    server.close();
  };
  return { port, result, close };
}

const toSession = (clientId: string, t: TokenResponse): Session => ({
  clientId,
  accessToken: t.access_token,
  refreshToken: t.refresh_token,
  expiresAt: Date.now() + t.expires_in * 1000,
});

/** Browser login; you pick the accounts and limits on the consent screen. */
export async function login(
  baseUrl: string,
  log: (line: string) => void,
): Promise<void> {
  const meta = await metadata(baseUrl);
  const clientId = loadSession(baseUrl)?.clientId ?? (await register(meta));
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(16).toString("base64url");

  const callback = listenForCallback(state);
  try {
    const redirectUri = `http://127.0.0.1:${await callback.port}/callback`;
    const url = new URL(meta.authorization_endpoint);
    url.search = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: "S256",
      state,
      resource: baseUrl,
      // Our own key: an agent account opened now pays only with its
      // signature (made on this machine).
      polaris_signer_key: signerPublicKey(baseUrl),
    }).toString();

    log("Opening your browser to connect the Polaris CLI…");
    log(`If it doesn't open, visit:\n  ${url}`);
    openBrowser(url.toString());

    const code = await callback.result;
    const tokens = await postForm<TokenResponse>(meta.token_endpoint, {
      grant_type: "authorization_code",
      client_id: clientId,
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    });
    saveSession(baseUrl, toSession(clientId, tokens));
  } finally {
    callback.close();
  }
}

/** A valid access token, refreshing it when it's about to expire. */
export async function accessToken(baseUrl: string): Promise<string> {
  const session = loadSession(baseUrl);
  if (!session) throw new CliError("Not logged in. Run `polaris login` first.");
  if (session.expiresAt - Date.now() > 60_000) return session.accessToken;

  const meta = await metadata(baseUrl);
  try {
    const tokens = await postForm<TokenResponse>(meta.token_endpoint, {
      grant_type: "refresh_token",
      client_id: session.clientId,
      refresh_token: session.refreshToken,
    });
    const next = toSession(session.clientId, tokens);
    saveSession(baseUrl, next);
    return next.accessToken;
  } catch {
    throw new CliError(
      "Your session expired or was disconnected. Run `polaris login` again.",
    );
  }
}

/** Revokes the refresh and access tokens (best effort). */
export async function revoke(baseUrl: string, session: Session): Promise<void> {
  const meta = await metadata(baseUrl).catch(() => null);
  if (!meta) return;
  for (const token of [session.refreshToken, session.accessToken]) {
    await postForm(meta.revocation_endpoint, {
      token,
      client_id: session.clientId,
    }).catch(() => {});
  }
}
