import { NextRequest } from "next/server";
import { hash } from "bcryptjs";
import { getDb } from "@/lib/db";
import { validateRegistration } from "../contracts";

export async function POST(req: NextRequest) {
  const parsed = validateRegistration(await req.json().catch(() => null));
  if (parsed.error) return Response.json({ error: parsed.error }, { status: 400 });
  if (!process.env.DATABASE_URL || !process.env.AUTH_SECRET) return Response.json({ error: "Account service is not configured yet" }, { status: 503 });
  const { email, password, name } = parsed.value!;

  const sql = getDb();

  // Check if user exists
  const existing = await sql`SELECT id FROM users WHERE lower(email) = ${email}`;
  if (existing.length > 0) {
    return Response.json({ error: "Email already registered" }, { status: 409 });
  }

  const passwordHash = await hash(password, 12);

  const rows = await sql`
    INSERT INTO users (email, password_hash, name)
    VALUES (${email}, ${passwordHash}, ${name || email.split("@")[0]})
    ON CONFLICT (email) DO NOTHING
    RETURNING id, email, name
  `;
  if (!rows.length) return Response.json({ error: "Email already registered" }, { status: 409 });
  return Response.json({ user: rows[0] });
}
