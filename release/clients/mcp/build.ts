import { build, type BuildOptions } from "esbuild";
import { execFileSync } from "node:child_process";
import { copyFile, cp, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const bundleOptions: BuildOptions = {
  entryPoints: ["clients/mcp/src/index.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
};

if (process.argv.includes("--agent-kit")) {
  const output = resolve("public/downloads");
  await mkdir(output, { recursive: true });
  const staging = await mkdtemp(join(tmpdir(), "ai-service-agent-kit-"));
  const archive = await mkdtemp(join(output, ".agent-kit-"));
  const folder = join(staging, "ai-service-agent-kit");
  try {
    await mkdir(join(folder, "licenses"), { recursive: true });
    await build({
      ...bundleOptions,
      outfile: join(folder, "ai-service-mcp.mjs"),
      banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
      legalComments: "eof",
    });
    await cp("clients/skills", join(folder, "skills"), { recursive: true });
    for (const [dependency, label] of [
      ["@modelcontextprotocol/core", "mcp-core"],
      ["@modelcontextprotocol/server", "mcp-server"],
      ["zod", "zod"],
    ]) {
      await copyFile(join("node_modules", dependency, "LICENSE"), join(folder, "licenses", label + ".txt"));
    }
    await writeFile(join(folder, "README.txt"), [
      "AI Service Agent Kit",
      "",
      "Requires Node.js 22.18 or later and an MCP client with local stdio support.",
      "Configure your client to launch node with the absolute path to ai-service-mcp.mjs.",
      "Provide AICS_INTEGRATION_TOKEN through the local client's environment.",
      "Install either folder in skills/ using your agent host's skill loader.",
      "See https://ai-customer-service-neon.vercel.app/agent-setup for setup and permissions.",
      "",
    ].join("\n"));
    const tarball = join(archive, "ai-service-agent-kit.tar.gz");
    execFileSync("tar", ["-czf", tarball, "-C", staging, "ai-service-agent-kit"], {
      env: { ...process.env, COPYFILE_DISABLE: "1" },
    });
    await rename(tarball, join(output, "ai-service-agent-kit.tar.gz"));
  } finally {
    await rm(staging, { recursive: true, force: true });
    await rm(archive, { recursive: true, force: true });
  }
  process.stdout.write("Built the downloadable AI Service Agent Kit.\n");
} else {
  await mkdir("clients/mcp/dist", { recursive: true });
  await build({ ...bundleOptions, outfile: "clients/mcp/dist/index.mjs", packages: "external" });
  process.stdout.write("Built the stdio MCP client adapter.\n");
}
