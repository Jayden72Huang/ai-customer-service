import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { brandIdentity, brandWebsite, resolveBrandAsset } from "../brand-asset/manifest.ts";

const source = fileURLToPath(new URL("../brand-asset/manifest.ts", import.meta.url));
const mark = resolveBrandAsset("website.mark");
const logoFile = fileURLToPath(new URL(`../brand-asset/${mark.file}`, import.meta.url));
const { officialOrigin, description, previousNames, paths } = brandWebsite;
const links = Object.fromEntries(Object.entries(paths).map(([key, path]) => [key, new URL(path, officialOrigin).href]));

function sha256(value: string | Uint8Array) {
  return createHash("sha256").update(value).digest("hex");
}

const profile = {
  schemaVersion: 1,
  name: brandIdentity.name,
  description,
  previousNames,
  website: links.home,
  links,
  logo: {
    path: mark.file,
    sha256: sha256(readFileSync(logoFile)),
    width: mark.width,
    height: mark.height,
  },
};

console.log(JSON.stringify({
  ...profile,
  revision: sha256(JSON.stringify(profile)),
  source,
  logoFile,
  readAt: new Date().toISOString(),
}, null, 2));
