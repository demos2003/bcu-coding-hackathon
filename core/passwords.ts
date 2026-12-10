// Password hashes are "scrypt$<salt hex>$<hash hex>". Node runtime only (not Edge).
import { scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, KEY_LENGTH);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
