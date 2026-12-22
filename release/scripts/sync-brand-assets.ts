import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brandAssets, brandAssetUrl, brandSlots } from "../brand-asset/manifest.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = resolve(root, "brand-asset");
const publicRoot = resolve(root, "public/brand-asset");

async function main() {
  const assets = [];
  for (const asset of brandAssets) {
    const source = resolve(sourceRoot, asset.file);
    const target = resolve(publicRoot, asset.file);
    if (!source.startsWith(sourceRoot + sep) || !target.startsWith(publicRoot + sep)) throw new Error("Asset path outside root");
    const data = await readFile(source);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
    assets.push({ ...asset, url: brandAssetUrl(asset), sha256: createHash("sha256").update(data).digest("hex") });
  }
  await writeFile(resolve(publicRoot, "asset-map.json"), JSON.stringify({ version: 1, slots: brandSlots, assets }, null, 2) + "\n");
  console.log(`Synced ${assets.length} registered brand assets.`);
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Brand asset sync failed"); process.exitCode = 1; });
