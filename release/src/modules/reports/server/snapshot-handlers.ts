import { sameApplicationOrigin } from "@/shared/security/origin";
import { auth } from "@/core/auth/server";
import { ReportError, type ReportFormat, type ReportLocale } from "../contracts";
import { reportCsv, reportMarkdown } from "../exports";
import { createReportService } from "./snapshot-service";

const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Vary": "Cookie" };
function failure(error: unknown) {
  return Response.json({ error: error instanceof ReportError ? error.message : "Report service is unavailable. Please try again." }, { status: error instanceof ReportError ? error.status : 503, headers: privateHeaders });
}
export async function snapshotsPOST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
    if (!sameApplicationOrigin(request)) throw new ReportError("Invalid request origin", 403);
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 4096) throw new ReportError("Report request is too large", 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { throw new ReportError("Invalid report request"); }
    return Response.json(await createReportService().create(session.user.id, body), { status: 201, headers: privateHeaders });
  } catch (error) { return failure(error); }
}
export async function snapshotGET(request: Request, context: { params: Promise<{ snapshotId: string }> }) {
  try {
    const session = await auth();
    if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
    const { snapshotId } = await context.params;
    const url = new URL(request.url);
    const format = url.searchParams.get("format") || "json";
    const locale = url.searchParams.get("locale") || "zh";
    if (!["json", "csv", "md"].includes(format) || !["zh", "en"].includes(locale)) throw new ReportError("Unsupported report format or language");
    const snapshot = await createReportService().get(session.user.id, snapshotId, format as ReportFormat);
    const headers = { ...privateHeaders, "X-Report-Snapshot": snapshot.id, "X-Report-Checksum": snapshot.checksum };
    if (format === "json") return Response.json(snapshot, { headers });
    const filename = `report-${snapshot.id}.${format}`;
    return new Response(format === "csv" ? reportCsv(snapshot, locale as ReportLocale) : reportMarkdown(snapshot, locale as ReportLocale), {
      headers: { ...headers, "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` },
    });
  } catch (error) { return failure(error); }
}
