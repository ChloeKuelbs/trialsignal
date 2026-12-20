"use client";
import { useState } from "react";
import type { FindingReview } from "../lib/research-session";

export default function FindingReviewControls({ value, onSave }: { value?: FindingReview; onSave: (review: FindingReview) => Promise<void> }) {
  const [draft, setDraft] = useState<FindingReview>(value || { note: "", flagged: false, included: true });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  async function save(next: FindingReview) {
    setDraft(next); setSaving(true); setStatus("");
    try { await onSave(next); setStatus("Saved to this research session."); }
    catch (error) { setStatus(error instanceof Error ? `Not saved: ${error.message}` : "Not saved. Try again."); }
    finally { setSaving(false); }
  }
  return <details className={`finding-review ${draft.flagged ? "is-flagged" : ""}`}><summary>Analyst review{draft.flagged ? " · Flagged for follow-up" : ""}{!draft.included ? " · Excluded from brief" : ""}</summary><div className="review-options"><label><input type="checkbox" checked={draft.included} disabled={saving} onChange={event => save({ ...draft, included: event.target.checked })} /> Include this finding in the brief</label><label><input type="checkbox" checked={draft.flagged} disabled={saving} onChange={event => save({ ...draft, flagged: event.target.checked })} /> Flag for further review</label></div><label className="review-note-label">Analyst note<textarea maxLength={2000} rows={2} value={draft.note} onChange={event => setDraft({ ...draft, note: event.target.value })} placeholder="Add context, caveats, or a question to investigate." /></label><div className="review-save"><button type="button" disabled={saving} onClick={() => save(draft)}>{saving ? "Saving…" : "Save analyst note"}</button><span role="status">{status}</span></div><small>Notes support your review and remain distinct from source evidence. Export uses saved selections and notes.</small></details>;
}
