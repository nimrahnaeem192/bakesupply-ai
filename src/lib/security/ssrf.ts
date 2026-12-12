import { lookup } from "dns/promises";
import net from "net";

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  reason?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.goog",
  "169.254.169.254",
  "0.0.0.0",
  "::1",
]);

/**
 * Checks whether an IPv4 or IPv6 address is private, loopback, link-local, or reserved.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.replace(/^::ffff:/i, "");

  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map((n) => Number(n));
    const [a, b] = parts;
    if (a === undefined || b === undefined) return true;

    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    const lower = normalized.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // ULA fc00::/7
    if (lower.startsWith("fe80")) return true; // link-local fe80::/10
    if (lower.startsWith("ff")) return true; // multicast
    return false;
  }

  return true;
}

/**
 * Validates a supplier website or inventory API URL against SSRF risks.
 */
export async function validateSafeExternalUrl(
  rawUrl: string,
  options: { skipDnsLookup?: boolean } = {}
): Promise<UrlValidationResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: "Invalid URL format." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, reason: "Only http and https protocols are permitted." };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: "URLs with embedded credentials are not permitted." };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    return { valid: false, reason: "Target hostname is restricted for SSRF protection." };
  }

  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    return { valid: false, reason: "Private or reserved IP addresses are not permitted." };
  }

  if (!options.skipDnsLookup && !net.isIP(hostname)) {
    try {
      const addresses = await lookup(hostname, { all: true });
      if (addresses.length === 0) {
        return { valid: false, reason: "Hostname could not be resolved." };
      }
      for (const addr of addresses) {
        if (isPrivateOrReservedIp(addr.address)) {
          return { valid: false, reason: "Hostname resolves to a private or reserved IP range." };
        }
      }
    } catch {
      // Allow validation to distinguish unresolvable domains cleanly without crashing offline tests
      return { valid: false, reason: "Unable to resolve target domain." };
    }
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    hostname,
  };
}
