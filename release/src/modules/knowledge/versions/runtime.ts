import type { KnowledgeContext } from "./contracts";
import { retrieveKnowledge, knowledgeEvidence } from "./retrieval";
import * as repository from "./repository";
export async function liveKnowledge(siteId: string, query: string): Promise<KnowledgeContext | null> {
  if (process.env.KNOWLEDGE_WORKFLOW_READY !== "true") return null;
  const version = await repository.live(siteId);
  if (!version) {
    // A missing active row on an adopted site is corruption, not permission to fall back to latest drafts.
    if (await repository.adopted(siteId)) throw new Error("The site's active knowledge version is unavailable");
    return null;
  }
  const chunks = retrieveKnowledge(version.payload, query);
  return { versionId: version.id, revision: version.revision, configuration: version.configuration, mode: "versioned", chunks, text: knowledgeEvidence(chunks) };
}
export async function legacyWriteGuard(siteId: string): Promise<Response | null> {
  if (process.env.KNOWLEDGE_WORKFLOW_READY !== "true") return null;
  if (await repository.adopted(siteId)) return Response.json({ error: "此站点已启用知识版本。请创建修订、确认资料并完成评测后启用；当前生效知识不会被直接覆盖。", code: "KNOWLEDGE_VERSION_REQUIRED" }, { status: 409 });
  return null;
}
