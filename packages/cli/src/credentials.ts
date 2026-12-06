import {
  chmodSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/** OAuth session for one Polaris server (base URL). */
export interface Session {
  clientId: string;
  accessToken: string;
  refreshToken: string;
  /** Epoch milliseconds. */
  expiresAt: number;
}

type Store = Record<string, Session>;

/** ~/.config/polaris/credentials.json (or $XDG_CONFIG_HOME), readable only by you. */
export function credentialsPath(): string {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(base, "polaris", "credentials.json");
}

function readStore(): Store {
  try {
    return JSON.parse(readFileSync(credentialsPath(), "utf8")) as Store;
  } catch {
    return {};
  }
}

function writeStore(store: Store): void {
  const path = credentialsPath();
  if (Object.keys(store).length === 0) {
    rmSync(path, { force: true });
    return;
  }
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
  chmodSync(path, 0o600);
}

export function loadSession(baseUrl: string): Session | null {
  return readStore()[baseUrl] ?? null;
}

export function saveSession(baseUrl: string, session: Session): void {
  writeStore({ ...readStore(), [baseUrl]: session });
}

export function clearSession(baseUrl: string): void {
  const store = readStore();
  delete store[baseUrl];
  writeStore(store);
}
