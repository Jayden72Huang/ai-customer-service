import type { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/core/database";
import { auth } from "@/core/auth/server";
import { getUserMembership } from "@/modules/billing/server/entitlements";
import {sameApplicationOrigin} from '@/shared/security/origin';

function matchesSecret(actual: string | null, expected: string | undefined) {
  if (!expected || !actual) return false;
  const a = Buffer.from(actual); const b = Buffer.from(`Bearer ${expected}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function eligibleTaskSites(request: NextRequest) {
  const scheduled = matchesSecret(request.headers.get("authorization"), process.env.CRON_SECRET);
  let ownerId: string | null = null;
  if (!scheduled) {
    if (request.method !== "POST") return Response.json({ error: "Unauthorized" }, { status: 401 });
    if(!sameApplicationOrigin(request,true))return Response.json({error:'Invalid request origin'},{status:403});
    const session = await auth();
    if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });
    ownerId = session.user.id;
  }
  const sql = getDb();
  const sites = ownerId ? await sql`SELECT id, name, settings, owner_id FROM sites WHERE owner_id = ${ownerId}` : await sql`SELECT id, name, settings, owner_id FROM sites`;
  const owners = [...new Set(sites.map(site => site.owner_id as string))];
  const memberships = new Map(await Promise.all(owners.map(async id => [id, await getUserMembership(id)] as const)));
  return sites.filter(site => memberships.get(site.owner_id as string) === "premium");
}
