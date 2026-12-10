// Signed session cookie. Uses Web Crypto so it also runs in Edge middleware.
export const SESSION_COOKIE = "chm_session";
const SESSION_HOURS = 12;
const MS_PER_HOUR = 3_600_000;

function sessionSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("[auth] Set AUTH_SECRET (or SUPABASE_SERVICE_ROLE_KEY) to sign sessions");
  return secret;
}

const encoder = new TextEncoder();
const base64Url = (bytes: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function sign(text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(sessionSecret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64Url(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
}

export async function makeSession(displayName: string, now: number): Promise<string> {
  const body = `${encodeURIComponent(displayName)}.${now + SESSION_HOURS * MS_PER_HOUR}`;
  return `${body}.${await sign(body)}`;
}

export const SESSION_MAX_AGE_SECONDS = SESSION_HOURS * 3600;

/** Returns the staff member's display name, or null if the cookie is missing, invalid or expired. */
export async function readSession(cookie: string | undefined | null, now: number): Promise<string | null> {
  if (!cookie) return null;
  const [name, expiry, signature] = cookie.split(".");
  if (!name || !expiry || !signature || Number(expiry) < now) return null;
  return (await sign(`${name}.${expiry}`)) === signature ? decodeURIComponent(name) : null;
}
