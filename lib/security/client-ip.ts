import { headers } from "next/headers";

const LOOPBACK_IP = "127.0.0.1";

function firstForwardedAddress(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",", 1)[0]?.trim();
  return first || null;
}

function canonicalizeIp(value: string | null): string | null {
  if (!value) return null;
  let ip = value.trim();
  if (!ip) return null;

  if (ip.startsWith("[") && ip.includes("]")) ip = ip.slice(1, ip.indexOf("]"));
  if (ip === "::1" || ip === "0:0:0:0:0:0:0:1") return LOOPBACK_IP;
  const mappedIpv4 = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mappedIpv4) return mappedIpv4[1];

  return ip.slice(0, 64);
}

/**
 * Resolves the request IP from proxy headers used by this app.
 * Production deployments must overwrite these headers at the trusted edge
 * instead of forwarding arbitrary client-supplied values.
 */
export function readClientIp(
  headerSource: Pick<Headers, "get">,
  fallback: string | null = LOOPBACK_IP,
): string | null {
  const candidate =
    firstForwardedAddress(headerSource.get("x-vercel-forwarded-for")) ??
    firstForwardedAddress(headerSource.get("x-forwarded-for")) ??
    headerSource.get("x-real-ip")?.trim() ??
    fallback;

  return canonicalizeIp(candidate);
}

export async function getClientIp(): Promise<string> {
  return readClientIp(await headers(), LOOPBACK_IP) ?? LOOPBACK_IP;
}
