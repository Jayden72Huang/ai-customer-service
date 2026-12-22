import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
const require = createRequire(import.meta.url);

/** Execute the actual TS module with only explicitly injected external boundaries. */
export function loadModule<T>(file: string, overrides: Record<string, unknown> = {}, cache = new Map<string, { exports: unknown }>()): T {
  const path = resolve(file);
  const existing = cache.get(path); if (existing) return existing.exports as T;
  const module: { exports: unknown } = { exports: {} }; cache.set(path, module);
  const code = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const localRequire = (name: string): unknown => {
    if (name in overrides) return overrides[name];
    if (name.startsWith("@/") || name.startsWith(".")) {
      const base = name.startsWith("@/") ? resolve("src", name.slice(2)) : resolve(dirname(path), name);
      const target = [base, base + ".ts", base + ".tsx", base + "/index.ts", base + "/index.tsx"].find(p => existsSync(p) && /\.tsx?$/.test(p));
      if (!target) throw new Error(`Module not found: ${name} from ${file}`);
      return loadModule(target, overrides, cache);
    }
    return require(name);
  };
  runInNewContext(code, { module, exports: module.exports, require: localRequire, Response, Request, Headers, fetch, Buffer, URL, URLSearchParams, process, console, TextEncoder, TextDecoder, TransformStream, ReadableStream, setTimeout, clearTimeout, AbortController, AbortSignal }, { filename: path });
  return module.exports as T;
}
