import { getSession, ownerToken, sameOrigin, type FindingReview } from "../../../lib/research-session";

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Cross-site access is not allowed." }, { status: 403 });
  let payload;
  try {
    const body = await request.text();
    if (body.length > 5000) return Response.json({ error: "Review note is too large." }, { status: 413 });
    payload = JSON.parse(body);
  } catch { return Response.json({ error: "Invalid review update." }, { status: 400 }); }
  if (!payload || typeof payload.workspaceId !== "string") return Response.json({ error: "A research workspace is required." }, { status: 400 });
  const session = getSession(payload.workspaceId, ownerToken(request));
  if (!session) return Response.json({ error: "Research session expired. Run research again before saving notes." }, { status: 410 });
  const content = (session.workspace.output as { content?: { actionable_findings?: unknown[] } } | undefined)?.content;
  const count = Array.isArray(content?.actionable_findings) ? content.actionable_findings.length : 0;
  const match = typeof payload.findingId === "string" ? /^finding-(\d+)$/.exec(payload.findingId) : null;
  const review = payload.review;
  if (!match || Number(match[1]) >= count || !review || typeof review.note !== "string" || review.note.length > 2000 || typeof review.flagged !== "boolean" || typeof review.included !== "boolean") return Response.json({ error: "Choose a current finding and a note of up to 2,000 characters." }, { status: 400 });
  const saved: FindingReview = { note: review.note, flagged: review.flagged, included: review.included };
  session.workspace.finding_reviews[payload.findingId] = saved;
  return Response.json({ findingId: payload.findingId, review: saved }, { headers: { "Cache-Control": "no-store" } });
}
