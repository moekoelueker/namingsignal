// Shared by @namingsignal/cli and @namingsignal/mcp. Keep both copies
// identical: `diff packages/cli/src/api-url.ts packages/mcp/src/api-url.ts`
// must print nothing.

/** Hosts where plain http stays on this machine, so the key never crosses a network. */
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Normalizes the configured API origin and refuses one that would send the
 * API key (and the request body) without TLS. https:// is always accepted;
 * http:// only for a local development server on localhost, 127.0.0.1 or
 * [::1]. Any other scheme, or a value that is not a URL, is refused.
 */
export function resolveApiBase(raw: string): string {
  const base = raw.trim().replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new Error(
      `The NamingSignal API URL "${base}" is not a valid URL. Use an https:// origin such as https://namingsignal.com.`,
    );
  }
  if (url.protocol === "https:") return base;
  if (url.protocol === "http:") {
    if (LOOPBACK_HOSTNAMES.has(url.hostname)) return base;
    throw new Error(
      `Refusing to call ${url.protocol}//${url.host} over plain http: it would send NAMING_SIGNAL_API_KEY and your request unencrypted. ` +
      "Use an https:// URL. Plain http:// is allowed only for a local server on localhost, 127.0.0.1 or [::1].",
    );
  }
  throw new Error(
    `Unsupported NamingSignal API URL scheme "${url.protocol}". Use https:// (or http:// for localhost, 127.0.0.1 or [::1]).`,
  );
}
