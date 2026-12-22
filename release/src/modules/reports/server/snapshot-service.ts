import { createHash, randomUUID } from "node:crypto";
import { ReportError, isReportId, parseReportRequest, reportSchemaVersion, type ReportFormat, type ReportSnapshot } from "../contracts";
import { assembleReport } from "../model";
import * as repository from "./snapshot-repository";

function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, entry]) => JSON.stringify(key) + ":" + canonical(entry)).join(",") + "}";
  return JSON.stringify(value);
}
export function snapshotChecksum(snapshot: Omit<ReportSnapshot, "checksum"> | ReportSnapshot): string {
  const { checksum: _checksum, ...body } = snapshot as ReportSnapshot;
  return createHash("sha256").update(canonical(body)).digest("hex");
}
export function createReportService({ repo = repository, ready = () => process.env.REPORTS_SCHEMA_READY === "true", clock = Date.now }: {
  repo?: typeof repository; ready?: () => boolean; clock?: () => number;
} = {}) {
  function configured() { if (!ready()) throw new ReportError("运营报表尚未开通，请联系站点管理员完成配置。", 503); }
  function verified(snapshot: ReportSnapshot | null) {
    if (!snapshot) throw new ReportError("Report not found", 404);
    if (snapshot.schema_version !== reportSchemaVersion || snapshotChecksum(snapshot) !== snapshot.checksum) throw new ReportError("Report integrity could not be verified", 503);
    return snapshot;
  }
  return {
    async create(ownerId: string, value: unknown) {
      const input = parseReportRequest(value, clock()); configured();
      const observations = await repo.collectReport(ownerId, input);
      if (!observations) throw new ReportError("Website not found", 404);
      const body = assembleReport(randomUUID(), input.window, observations);
      return verified(await repo.saveSnapshot(ownerId, { ...body, checksum: snapshotChecksum(body) }));
    },
    async get(ownerId: string, id: string, format: ReportFormat, requiredSiteId?: string) {
      if (!isReportId(id)) throw new ReportError("Invalid report id"); configured();
      if (requiredSiteId !== undefined && !isReportId(requiredSiteId)) throw new ReportError("Invalid website");
      return verified(await repo.loadSnapshot(ownerId, id, format, requiredSiteId));
    },
  };
}
