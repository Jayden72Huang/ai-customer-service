import { PGlite } from "@electric-sql/pglite";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { hash } from "bcryptjs";
import { localSandboxDirectory } from "../src/core/database/local.ts";

export const testEmail = "replyn-pilot@example.test";
export const testPassword = "replyn-isolated-fixture";
export const testSite = "11111111-1111-4111-8111-111111111111";
const application = "33333333-3333-4333-8333-333333333333";

export async function setupLocalSandbox() {
  const directory = localSandboxDirectory();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const db = new PGlite(directory + "/database", { extensions: { uuid_ossp, pgcrypto } });
  try {
    await db.exec("CREATE EXTENSION IF NOT EXISTS pgcrypto; CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY, checksum TEXT NOT NULL)");
    const migrations = (await readdir("supabase/migrations")).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
    for (const name of migrations) {
      const source = await readFile("supabase/migrations/" + name, "utf8");
      const checksum = createHash("sha256").update(source).digest("hex");
      const previous = await db.query<{ checksum: string }>("SELECT checksum FROM local_migrations WHERE name=$1", [name]);
      if (previous.rows[0]) {
        if (previous.rows[0].checksum !== checksum) throw new Error("Applied local migration changed: " + name);
        continue;
      }
      await db.transaction(async tx => {
        await tx.exec(source);
        await tx.query("INSERT INTO local_migrations VALUES($1,$2)", [name, checksum]);
      });
    }
    const password = await hash(testPassword, 12);
    await db.query("INSERT INTO users(email,password_hash,name) VALUES($1,$2,'ReplyN Pilot Fixture') ON CONFLICT(email) DO NOTHING", [testEmail, password]);
    const { rows: [owner] } = await db.query<{ id: string }>("SELECT id FROM users WHERE email=$1", [testEmail]);
    await db.query("INSERT INTO sites(id,name,domain,owner_id,api_key) VALUES($1,'Pilot test brand','example.test',$2,'replyn-fixture-widget') ON CONFLICT(id) DO NOTHING", [testSite, owner.id]);
    await db.query(`INSERT INTO pilot_requests(id,request_id,payload_hash,name,email,website,market,need,consultation_volume,contact_consent,source,status)
      VALUES($1,$1,repeat('0',64),'Pilot Test',$2,'https://example.test','test','Synthetic pilot only','unknown',true,'direct','scoped')
      ON CONFLICT(id) DO NOTHING`, [application, testEmail]);
    await db.query(`INSERT INTO billing_pilot_approvals(owner_id,pilot_request_id,site_id)
      VALUES($1,$2,$3) ON CONFLICT(owner_id) DO NOTHING`, [owner.id, application, testSite]);
    console.log("Applied and verified", migrations.join(", "));
  } finally {
    await db.close();
  }
}
