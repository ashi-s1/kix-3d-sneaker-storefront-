// The one auth seam for every Wix SDK call in this app.
import { createClient, OAuthStrategy, EMPTY_TOKENS } from "@wix/sdk";
import { fetchWithAuth as ambientFetch } from "@wix/sdk/context";
import type { IOAuthStrategy, TokenStorage, Tokens } from "@wix/sdk";
import { WIX_CLIENT_ID } from "./config";

const STORAGE_KEY = `wix-session-${WIX_CLIENT_ID ?? "ambient"}`;

function browserTokenStorage(): TokenStorage {
  return {
    getTokens(): Tokens {
      if (typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(STORAGE_KEY);
          if (raw) return JSON.parse(raw) as Tokens;
        } catch {
          /* disabled/corrupt storage — fall through to empty */
        }
      }
      return EMPTY_TOKENS;
    },
    setTokens(tokens: Tokens): void {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
      } catch {
        /* storage full/disabled — the session just won't survive a reload */
      }
    },
  };
}

const client = WIX_CLIENT_ID
  ? createClient({
      auth: OAuthStrategy({
        clientId: WIX_CLIENT_ID,
        tokenStorage: browserTokenStorage(),
      }),
    })
  : null;

/** Bind an SDK module to this app's auth (returns untouched under ambient @wix/astro auth). */
export function wixModule<T>(module: T): T {
  return client
    ? (client.use(module as unknown as Record<string, unknown>) as unknown as T)
    : module;
}

/** Authenticated fetch against wixapis.com under the app's current auth context. */
export function wixFetch(path: string, init?: RequestInit): Promise<Response> {
  const url = path.startsWith("http") ? path : `https://www.wixapis.com${path}`;
  return client ? client.fetchWithAuth(url, init) : ambientFetch(url, init);
}

/** Shared client's manual-mode auth strategy, or null under @wix/astro ambient auth. */
export function wixAuth(): IOAuthStrategy | null {
  return client ? client.auth : null;
}
