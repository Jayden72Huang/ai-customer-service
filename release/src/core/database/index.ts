import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

export function getDb():NeonQueryFunction<false,false> {
  if(process.env.APP_LOCAL_SANDBOX === "true"){
    if(process.env.NODE_ENV !== "development") throw new Error("Local sandbox cannot run in production");
    return (async (parts:TemplateStringsArray,...values:unknown[]) => (await import("./local")).localQuery(parts,...values)) as unknown as NeonQueryFunction<false,false>;
  }
  return neon(process.env.DATABASE_URL!);
}
