// Creates (or updates) staff accounts so you can sign in to the app.
//
//   npm run seed:staff                                  # two demo accounts
//   npm run seed:staff -- ana@example.com:"Ana Lopez"   # your own accounts
//   npm run seed:staff -- --dry-run                     # show what would happen, change nothing
//
// The password is never stored in this repository: set SEED_STAFF_PASSWORD, or the script
// generates a random one and prints it once. Re-running resets the password of existing accounts.
import { randomBytes } from "node:crypto";
import { db } from "../lib.ts";
import { hashPassword } from "../core/passwords.ts";

const MIN_PASSWORD_LENGTH = 10;
const GENERATED_PASSWORD_BYTES = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// ".test" is reserved for examples, so these can never be a real person's address.
const DEFAULT_ACCOUNTS: Account[] = [
  { email: "demo.staff1@example.test", displayName: "Demo Staff 1" },
  { email: "demo.staff2@example.test", displayName: "Demo Staff 2" },
];

interface Account { email: string; displayName: string }

function parseAccount(arg: string): Account {
  const separator = arg.indexOf(":");
  const email = (separator < 0 ? arg : arg.slice(0, separator)).trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw new Error(`"${arg}" is not a valid email (use email or email:Display Name)`);
  const displayName = separator < 0 ? email.split("@")[0] : arg.slice(separator + 1).trim();
  return { email, displayName: displayName || email.split("@")[0] };
}

function choosePassword(): { password: string; generated: boolean } {
  const provided = process.env.SEED_STAFF_PASSWORD;
  if (provided === undefined) return { password: randomBytes(GENERATED_PASSWORD_BYTES).toString("base64url"), generated: true };
  if (provided.length < MIN_PASSWORD_LENGTH) throw new Error(`SEED_STAFF_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`);
  return { password: provided, generated: false };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const accountArgs = args.filter((a) => a !== "--dry-run");
  const accounts = accountArgs.length > 0 ? accountArgs.map(parseAccount) : DEFAULT_ACCOUNTS;
  const { password, generated } = choosePassword();

  const rows = accounts.map((a) => ({ email: a.email, display_name: a.displayName, password_hash: hashPassword(password) }));
  if (!dryRun) {
    const { error } = await db().from("staff").upsert(rows, { onConflict: "email" });
    if (error) throw new Error(`could not save staff: ${error.message}`);
  }

  console.log(`[seed] ${dryRun ? "Dry run, nothing saved. Would save" : "Saved"} ${rows.length} staff account(s):`);
  for (const a of accounts) console.log(`[seed]   ${a.email}  (${a.displayName})`);
  console.log(generated ? `[seed] Generated password (shown once): ${password}` : "[seed] Password: the value of SEED_STAFF_PASSWORD");
}

main().catch((error: unknown) => {
  console.error("[seed] failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
