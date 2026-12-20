"use client";
import { useMemo } from "react";
import EvidenceText from "./evidence-text";
import FindingReviewControls from "./finding-review";
import { presentWorkspace, FIELD_LABELS, ATTRIBUTE_KEYS, type AttributedEvidence, type CandidatePresentation, type PresentationWorkspace } from "../lib/evidence-presentation";
import { normalizeEvidenceText, previewText } from "../lib/source-text";
import type { EvidenceSource, FindingReview } from "../lib/research-session";

type Props = { result: PresentationWorkspace; activeView: string; onView: (view: string) => void; onReview: (id: string, review: FindingReview) => Promise<void> };
function Citations({ evidence, sources, onView }: { evidence?: AttributedEvidence; sources: EvidenceSource[]; onView: Props["onView"] }) {
  if (!evidence) return null;
  const index = sources.findIndex(source => source.url === evidence.source.url);
  return index < 0 ? null : <a className="source-citation" href={`#evidence-${index+1}`} onClick={() => onView("Evidence")} aria-label={`Inspect source ${evidence.source.id || `S${index+1}`}`}>[{evidence.source.id || `S${index+1}`}]</a>;
}
function Passage({ evidence, sources, onView }: { evidence?: AttributedEvidence; sources: EvidenceSource[]; onView: Props["onView"] }) {
  if (!evidence) return <p className="evidence-gap">Candidate-specific evidence not established.</p>;
  return <><EvidenceText text={evidence.quote} /><div className="passage-context"><Citations evidence={evidence} sources={sources} onView={onView} /><span>{evidence.source.published_date?.slice(0,10) || "Date not reported"} · {normalizeEvidenceText(evidence.source.title || "Source")}</span></div></>;
}
function resultLabel(evidence: AttributedEvidence) {
  return evidence.field === "efficacy" && /biomarker|CSF|cerebrospinal|tau levels|plaques/i.test(evidence.text) && !/cognitive|cognition|disease progression|CDR|ADAS|survival/i.test(evidence.text) ? "Biomarker result reported" : FIELD_LABELS[evidence.field] || "Regulatory evidence";
}

export default function ResearchResults({ result, activeView, onView, onReview }: Props) {
  const presentation = useMemo(() => presentWorkspace(result), [result]);
  const sources = result.sources || [];
  const { candidates, gaps } = presentation;
  const sourceGroups = [...new Set(sources.map(source => source.evidence_type || "Public evidence"))];
  const groups = ["Approval reported", "Phase 1 trial evidence", "Phase 2 trial evidence", "Phase 3 trial evidence", "Phase 4 trial evidence", "Mixed trial evidence", "Status not established"].filter(group => candidates.some(candidate => candidate.group === group));
  const sourceIndex = (url: string) => sources.findIndex(source => source.url === url);
  const company = (candidate: CandidatePresentation) => <span className="company-association">{candidate.company.url ? candidate.company.label : "Company association not established"}{candidate.company.url && <a className="source-citation" href={`#evidence-${sourceIndex(candidate.company.url)+1}`} onClick={() => onView("Evidence")}>[{sources[sourceIndex(candidate.company.url)]?.id || `S${sourceIndex(candidate.company.url)+1}`}]</a>}</span>;
  const review = (candidate: CandidatePresentation) => candidate.findingIndex >= 0 ? <FindingReviewControls key={`${result.workspace_id}-${candidate.findingIndex}`} value={result.finding_reviews?.[`finding-${candidate.findingIndex}`]} onSave={value => onReview(`finding-${candidate.findingIndex}`, value)} /> : null;

  return <div className="director-results">
    <div className="executive-metrics" aria-label="Research coverage"><div><strong>{candidates.length}</strong><span>Therapies identified</span></div><div><strong>{presentation.companyCount}</strong><span>Unique companies</span></div><div><strong>{sources.length}</strong><span>Sources</span></div><div><strong>{result.end_to_end_ms != null ? `${(result.end_to_end_ms / 1000).toFixed(1)}s` : "—"}</strong><span>Research time</span></div><div><strong>{presentation.attributeGaps}</strong><span>Attribute gaps to investigate</span></div></div>
    <nav className="view-tabs" aria-label="Research views">{["Landscape", "Overview", "Evidence"].map(view => <button key={view} aria-pressed={activeView === view} onClick={() => onView(view)}>{view === "Evidence" ? "Evidence library" : view}</button>)}</nav>
    <p className="review-context">Source-reported evidence supports your team’s review. Historical trial phases are separate from regulatory evidence; results across different trials are not a direct efficacy ranking.</p>

    {activeView === "Landscape" && <section className="landscape-section" aria-label="Competitive landscape">
      <div className="section-label"><span>Competitive landscape</span><span>Therapies and evidence gaps</span></div>
      <div className="candidate-profiles">{candidates.map((candidate,index) => <article id={`candidate-${index}`} className="candidate-profile" key={candidate.row.candidate}>
        <header className="candidate-card-heading"><div><h3>{candidate.row.candidate}</h3>{company(candidate)}</div><div><span className={`status-pill ${candidate.regulatory ? "approval" : ""}`}>{candidate.statusLabel}</span><span className="attribute-coverage" title="Count of attributes with candidate-specific source passages, not a confidence or accuracy score.">Attribute coverage {candidate.coverage}/{ATTRIBUTE_KEYS.length}</span></div></header>
        <div className="candidate-scan"><div><span>Mechanism / therapy class</span><p>{candidate.fields.mechanism ? previewText(candidate.fields.mechanism.text,220) : "Not established in retrieved evidence"}</p></div><div><span>{candidate.fields.efficacy ? resultLabel(candidate.fields.efficacy) : "Reported clinical result"}</span><p>{candidate.fields.efficacy ? previewText(candidate.fields.efficacy.text,330) : "Candidate-specific result not established"}</p>{candidate.fields.efficacy && <Citations evidence={candidate.fields.efficacy} sources={sources} onView={onView} />}</div></div>
        <p className="historical-phase"><strong>Historical trial evidence:</strong> {candidate.fields.phase ? previewText(candidate.fields.phase.text,180) : "No attributable phase passage retrieved"} <Citations evidence={candidate.fields.phase} sources={sources} onView={onView} /></p>
        <details className="candidate-details"><summary>Clinical attributes & supporting passages</summary>
          {candidate.regulatory && <section className="attribute-detail"><h4>Regulatory evidence · reported as of the source date</h4><Passage evidence={candidate.regulatory} sources={sources} onView={onView} /></section>}
          {ATTRIBUTE_KEYS.map(field => <section className="attribute-detail" key={field}><h4>{FIELD_LABELS[field]}</h4>{candidate.fields[field]?.explicitAbsence && <span className="absence-label">Explicitly not reported by this source</span>}<Passage evidence={candidate.fields[field]} sources={sources} onView={onView} /></section>)}
          {candidate.withheld.length > 0 && <p className="attribution-note">Earlier extraction was not used where it lacked a candidate-specific attribute statement. Missing or ambiguous information remains a gap.</p>}
        </details>
      </article>)}</div>
      <section className="status-landscape"><h3>Regulatory evidence & historical trials</h3><p>“Approval reported” is source- and jurisdiction-specific, not a claim of current global authorization. Trial-only groups do not establish today’s program stage.</p><div className="status-grid">{groups.map(group => <div key={group}><h4>{group}</h4>{candidates.filter(candidate => candidate.group === group).map(candidate => <a href={`#candidate-${candidates.indexOf(candidate)}`} key={candidate.row.candidate}><strong>{candidate.row.candidate}</strong><small>{candidate.company.url ? candidate.company.label : "Company not established"}</small></a>)}</div>)}</div></section>
    </section>}

    {activeView === "Overview" && <section className="executive-brief"><div className="brief-heading"><span>Candidate-specific findings</span><span>Extracted source evidence</span></div>
      {candidates.map(candidate => <article className="brief-finding" key={candidate.row.candidate}><div><h3 className="finding-headline">{candidate.row.candidate}</h3>{company(candidate)}
        {candidate.primary ? <><p className="finding-category">{resultLabel(candidate.primary)}</p><p className="brief-claim">{previewText(candidate.primary.text,500)}</p><Citations evidence={candidate.primary} sources={sources} onView={onView} /><p className="source-context">{candidate.primary.source.published_date?.slice(0,10) || "Date not reported"} · {normalizeEvidenceText(candidate.primary.source.title || "Source")}</p><details className="supporting-passage"><summary>Full supporting passage & trial context</summary><Passage evidence={candidate.primary} sources={sources} onView={onView} /></details></> : <p className="evidence-gap">A distinct, candidate-specific finding could not be established. Review the evidence gap rather than treating shared context as a clinical result.</p>}
        {candidate.findingIndex >= 0 && result.output?.content?.actionable_findings?.[candidate.findingIndex]?.detail && <details className="original-context"><summary>Original extraction context · not an additional finding</summary><EvidenceText text={result.output.content.actionable_findings[candidate.findingIndex].detail || ""} /><p>Retained for traceability. This broad passage is not used to attribute another therapy’s result to this candidate.</p></details>}
        {review(candidate)}
      </div></article>)}
      <p className="analyst-implications">Potential strategic implications remain with your team. Suggested investigation: verify the relevant trial population, endpoint, comparator, duration and source date before forming conclusions.</p>
    </section>}

    {activeView === "Evidence" && <section className="evidence-library" aria-label="Evidence library"><div className="evidence-heading"><h3>Evidence library</h3><span>{sources.length} sources · original identifiers preserved</span></div>{sourceGroups.map(group => <section className="evidence-source-group" key={group}><h3>{group}</h3>{sources.map((source,index) => ({source,index})).filter(({source}) => (source.evidence_type || "Public evidence") === group).map(({source,index}) => <article className="evidence-card" id={`evidence-${index+1}`} key={source.id || source.url}><div className="evidence-meta"><span>[{source.id || `S${index+1}`}]</span><span>{source.published_date?.slice(0,10) || "Date not reported"}</span></div><h3>{normalizeEvidenceText(source.title || "Source")}</h3><p className="source-preview">{previewText(source.highlights?.join(" ") || source.text || "No source text retrieved.",280)}</p><details><summary>Read source excerpt</summary><EvidenceText text={source.text || source.highlights?.join("\n") || "No source text retrieved."} sections /></details><a href={source.url} target="_blank" rel="noreferrer">Open original source ↗</a></article>)}</section>)}</section>}

    {gaps.length > 0 && activeView !== "Evidence" && <section className="gaps-section"><div className="section-label"><span>Suggested further investigation</span><span>{gaps.length} therapy profiles with gaps</span></div><ul>{gaps.map(gap => <li key={gap}>{gap}</li>)}</ul><p className="attribution-note">A gap means evidence was not established in this research set. It does not mean that a result or development does not exist.</p></section>}
    <details className="exa-diagnostics"><summary>Research activity · {result.usage?.request_count || result.subsearches?.length || 0} initial requests{result.end_to_end_ms != null && ` · ${(result.end_to_end_ms/1000).toFixed(1)}s`}{result.aggregate_cost != null && ` · $${result.aggregate_cost.toFixed(4)} reported`}</summary><p>Initial discovery/enrichment usage; conversational activity is tracked separately. Missing costs are not zero.</p>{result.subsearches?.map((search,index) => <article key={index}><strong>{search.label}</strong><p>{search.query}</p><small>{search.status || "completed"} · {search.source_count} sources · {(search.latency_ms/1000).toFixed(1)}s · {search.estimated_cost == null ? "Cost unreported" : `$${search.estimated_cost.toFixed(4)} reported`}</small></article>)}<details><summary>Sanitized developer insights</summary><pre>{JSON.stringify(result.sanitized_request || {},null,2)}</pre></details></details>
  </div>;
}
