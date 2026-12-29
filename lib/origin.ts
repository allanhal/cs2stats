import { CANONICAL_SITE } from "@/lib/site";

const first = (value: string | null): string | null =>
  value ? (value.split(",")[0] ?? "").trim() || null : null;

const isLocal = (host: string) => /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(host);

// Only the canonical site (and local dev hosts) may ever be reflected into
// a redirect / OpenID return_to / realm. A client-supplied X-Forwarded-Host
// or Host naming another domain must never be trusted: fall back to canonical.
const isTrustedHost = (host: string): boolean => {
  const bare = host.replace(/:\d+$/, "").replace(/^\[([^\]]+)\]$/, "$1");
  return bare === "cs2.allanpinheiro.com" || isLocal(host);
};

export function publicOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = first(request.headers.get("x-forwarded-host")) ?? first(request.headers.get("host"));
  if (!host || !isTrustedHost(host)) return CANONICAL_SITE;
  const proto = first(request.headers.get("x-forwarded-proto")) ?? (isLocal(host) ? "http" : "https");
  return `${proto}://${host}`;
}

export function originFromHeaders(headers: Headers): string {
  const host = first(headers.get("x-forwarded-host")) ?? first(headers.get("host"));
  if (!host || !isTrustedHost(host)) return CANONICAL_SITE;
  const proto = first(headers.get("x-forwarded-proto")) ?? (isLocal(host) ? "http" : "https");
  return `${proto}://${host}`;
}
