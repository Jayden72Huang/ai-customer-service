import { compare } from "bcryptjs";
import { getDb } from "@/core/database";

/** Normalize identifiers without choosing between ambiguous historical case variants. */
export async function authenticateCredentials(credentials: Partial<Record<"email" | "password", unknown>>) {
  if (typeof credentials.email !== "string" || typeof credentials.password !== "string") return null;
  const email = credentials.email.trim().toLowerCase();
  if (!email || email.length > 254 || !credentials.password) return null;
  const rows = await getDb()`SELECT id, email, name, password_hash, membership FROM users WHERE lower(email) = ${email} LIMIT 2`;
  if (rows.length !== 1 || typeof rows[0].password_hash !== "string" || !/^\$2[aby]\$/.test(rows[0].password_hash)) return null;
  if (!await compare(credentials.password, rows[0].password_hash)) return null;
  return { id: rows[0].id as string, email: rows[0].email as string, name: rows[0].name as string, membership: (rows[0].membership as string) || "free" };
}
