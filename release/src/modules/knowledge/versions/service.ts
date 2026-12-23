import {ModelConnectionError} from '@/modules/models/contracts';
import { randomUUID } from "node:crypto";
import { KnowledgeError, bundleInput, suiteInput, identifier, object, text, type EvaluationCase, type KnowledgeBundle, type RuntimeConfiguration } from "./contracts";
import * as repository from "./repository";
import { retrieveKnowledge, knowledgeEvidence } from "./retrieval";
export interface EvaluationAnswer { answer: string; supplied_chunks: ReturnType<typeof retrieveKnowledge> }
export type AnswerGenerator = (input: { siteId:string; question: string; configuration: RuntimeConfiguration; evidence: string; signal: AbortSignal }) => Promise<string>;
export function knowledgeFailure(error: unknown) {
  if (error instanceof KnowledgeError) return error;
  if(error instanceof ModelConnectionError)return new KnowledgeError(error.message,error.status);
  const row = error as { code?: string; message?: string };
  if (row?.code && /^P0(400|404|409|422|429)$/.test(row.code)) return new KnowledgeError(row.message || "Knowledge action was rejected", Number(row.code.slice(2)));
  if (row?.code === "55000") return new KnowledgeError("此站点已启用知识版本，请提交修订并经评测后启用。", 409);
  if (row?.code === "23505") return new KnowledgeError("A concurrent operation already used this request; refresh before retrying", 409);
  return new KnowledgeError("Knowledge service is unavailable. Please try again.", 503);
}
export function createKnowledgeService({ repo = repository, ready = () => process.env.KNOWLEDGE_WORKFLOW_READY === "true", answer }: { repo?: typeof repository; ready?: () => boolean; answer?: AnswerGenerator } = {}) {
  function configured() { if (!ready()) throw new KnowledgeError("知识版本服务尚未配置，请联系管理员。", 503); }
  async function change(owner: string, site: string, action: string, input: Record<string, unknown>, requestId: string) {
    configured(); try { return await repo.mutate(identifier(owner), identifier(site), action, input, identifier(requestId)); } catch (error) { throw knowledgeFailure(error); }
  }
  return {
    async state(owner: string, site: string) { configured(); const value = await repo.state(identifier(owner), identifier(site)); if (!value) throw new KnowledgeError("Website not found", 404); return value; },
    async version(owner: string, site: string, id: string) { configured(); const value = await repo.version(identifier(owner), identifier(site), identifier(id)); if (!value) throw new KnowledgeError("Version not found", 404); return value; },
    async evaluation(owner: string, site: string, id: string) { configured(); const value = await repo.evaluation(identifier(owner), identifier(site), identifier(id)); if (!value) throw new KnowledgeError("Evaluation not found", 404); return value; },
    async answerTrace(owner: string, site: string, interactionId: string) { configured(); const value=await repo.answerTrace(identifier(owner),identifier(site),identifier(interactionId));if(!value)throw new KnowledgeError("Answer trace not found",404);return value; },
    async preview(owner:string,site:string,versionId:string,question:string){
      configured();const version=await repo.version(identifier(owner),identifier(site),identifier(versionId));if(!version)throw new KnowledgeError("Version not found",404);
      const query=text(question,"Question",3,1000);if(!answer)throw new KnowledgeError("Evaluation model is not configured",503);
      const chunks=retrieveKnowledge(version.payload,query),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),55000);
      try{const response=await answer({siteId:site,question:query,configuration:version.configuration,evidence:knowledgeEvidence(chunks),signal:controller.signal});return {version_id:version.id,configuration:version.configuration,answer:text(response,"Model answer",1,12000),supplied_chunks:chunks,generated_at:new Date().toISOString()};}
      catch(error){throw error instanceof KnowledgeError?error:error instanceof ModelConnectionError?knowledgeFailure(error):new KnowledgeError(controller.signal.aborted?"Model test timed out":"Model test failed; no answer was recorded as successful",503);}finally{clearTimeout(timer);}
    },
    async action(owner: string, site: string, name: string, raw: unknown, requestId: string) {
      const input = object(raw); let value: Record<string, unknown>;
      if (name === "initialize") {
        if (input.acknowledge_legacy !== true) throw new KnowledgeError("Acknowledge that the baseline preserves existing live knowledge without new fact verification");
        value = { acknowledge_legacy: true };
      } else if (name === "suite") value = { title: text(input.title, "Suite title", 3, 160), cases: suiteInput(input.cases) };
      else if (name === "propose") {
        if (!Number.isSafeInteger(input.expected_revision) || Number(input.expected_revision) < 1) throw new KnowledgeError("Use the current active revision");
        value = { payload: bundleInput(input.payload), suite_id: identifier(input.suite_id), summary: text(input.summary, "Change summary", 8, 1000), expected_revision: input.expected_revision };
      } else if (name === "review") {
        if (!["approve", "reject"].includes(String(input.decision)) || (input.decision === "approve" && input.confirm_facts !== true)) throw new KnowledgeError("Choose a review decision and confirm source facts");
        value = { version_id: identifier(input.version_id), decision: input.decision, confirm_facts: input.confirm_facts === true, note: text(input.note, "Review evidence", 8, 2000) };
      } else if (name === "evaluate") value = { version_id: identifier(input.version_id) };
      else if (name === "judge") {
        if (!Array.isArray(input.verdicts) || input.verdicts.length < 3 || input.verdicts.length > 12) throw new KnowledgeError("Score every frozen case");
        value = { evaluation_id: identifier(input.evaluation_id), verdicts: input.verdicts.map(raw => { const row = object(raw); if (!["pass", "fail"].includes(String(row.baseline)) || !["pass", "fail"].includes(String(row.candidate))) throw new KnowledgeError("Use pass/fail human judgments"); return { case_id: identifier(row.case_id), baseline: row.baseline, candidate: row.candidate, note: text(row.note, "Judgment evidence", 8, 2000) }; }) };
      } else if (name === "activate" || name === "rollback") {
        if (!Number.isSafeInteger(input.expected_revision) || Number(input.expected_revision) < 1) throw new KnowledgeError("Use the current active revision");
        value = { version_id: identifier(input.version_id), expected_revision: input.expected_revision, note: text(input.note, "Release reason", 8, 2000), ...(name === "activate" ? { evaluation_id: identifier(input.evaluation_id) } : {}) };
      } else throw new KnowledgeError("Unsupported knowledge action");
      return change(owner, site, name, value, requestId);
    },
    async runNext(owner: string, site: string, evaluationId: string, requestId: string) {
      if (!answer) throw new KnowledgeError("Evaluation model is not configured", 503);
      // Claim and result writes are internal: callers cannot supply an invented model response.
      const claim = await change(owner, site, "claim_case", { evaluation_id: identifier(evaluationId) }, requestId) as unknown as { evaluation_id: string; lease_id: string; case: EvaluationCase; configuration: RuntimeConfiguration; candidate: KnowledgeBundle; baseline: KnowledgeBundle; candidate_id: string; baseline_id: string; replayed?: boolean };
      if (claim.replayed) throw new KnowledgeError("This evaluation step was already requested. Read its state before retrying with a new request ID.", 409);
      const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 55000);
      try {
        const generate = async (bundle: KnowledgeBundle): Promise<EvaluationAnswer> => {
          const chunks = retrieveKnowledge(bundle, claim.case.query);
          const response = await answer({siteId:site, question: claim.case.query, configuration: claim.configuration, evidence: knowledgeEvidence(chunks), signal: controller.signal });
          return { answer: text(response, "Model answer", 1, 12000), supplied_chunks: chunks };
        };
        const baseline = await generate(claim.baseline), candidate = await generate(claim.candidate);
        return await change(owner, site, "finish_case", { evaluation_id: evaluationId, lease_id: claim.lease_id, result: { case_id: claim.case.id, baseline, candidate, generated_at: new Date().toISOString() } }, randomUUID());
      } catch (error) {
        try { await change(owner, site, "release_case", { evaluation_id: evaluationId, lease_id: claim.lease_id }, randomUUID()); } catch { /* An expired lease cannot overwrite a newer worker. */ }
        throw error instanceof KnowledgeError ? error : error instanceof ModelConnectionError?knowledgeFailure(error):new KnowledgeError(controller.signal.aborted ? "Evaluation timed out; the leased case can be retried." : "Model evaluation failed. No case was marked passed.", 503);
      } finally { clearTimeout(timer); }
    },
  };
}
