import { PGlite } from "@electric-sql/pglite";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { resolve } from "node:path";
const cache=globalThis as typeof globalThis & {__brandLocalDatabase?:{path:string;db:PGlite}};
export function localSandboxDirectory(runId = process.env.REPLYN_LOCAL_SANDBOX_RUN_ID) {
 if (runId === undefined) return "output/local-sandbox";
 if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(runId)) throw new Error("Invalid local sandbox run ID");
 return "output/local-sandbox/" + runId;
}

export async function localQuery(parts:TemplateStringsArray,...values:unknown[]){
 if(process.env.NODE_ENV!=="development"||process.env.APP_LOCAL_SANDBOX!=="true")throw new Error("Local sandbox is available only in development");
 const path=resolve(process.cwd(),localSandboxDirectory(),"database");
 if(!cache.__brandLocalDatabase)cache.__brandLocalDatabase={path,db:new PGlite(path,{extensions:{uuid_ossp,pgcrypto}})};
 const db=cache.__brandLocalDatabase.db;await db.waitReady;
 return (await db.query(parts.reduce((s,p,i)=>s+(i?"$"+i:"")+p,""),values)).rows;
}
