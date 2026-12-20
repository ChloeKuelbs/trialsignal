"use client";

import { useState } from "react";
import ResearchResults from "../components/research-results";
import { generateIntelligenceBrief } from "../lib/intelligence-brief";
import IntelligenceCopilot from "../components/intelligence-copilot";
import type { EvidenceSource, FindingReview } from "../lib/research-session";
import { ArrowUp, Download, Search, Sparkles } from "lucide-react";

const examples = ["Emerging non-GLP-1 mechanisms for obesity", "ADCs in breast cancer", "Disease-modifying Alzheimer's treatments", "Next-generation immunotherapies", "Oral obesity therapeutics"];
const sourceOptions = ["Any source", "Clinical", "Scientific", "Industry"];
const dateOptions = ["Any time", "12 months", "24 months"];

export default function Home() {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [question, setQuestion] = useState("What emerging alternatives to GLP-1 receptor agonists are being investigated for obesity, and which companies have reported clinical trial results?");
  const [sourceFilter, setSourceFilter] = useState("Any source");
  const [dateFilter, setDateFilter] = useState("24 months");
  const [progress, setProgress] = useState<any>(null);
  const [activeView, setActiveView] = useState("Landscape");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");

  async function runSearch() {
    setLoading(true); setError(""); setProgress({stage: "discovery", message: "Discovering therapeutic candidates and developers"});
    const now = new Date();
    const start = dateFilter === "12 months" ? new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()) : dateFilter === "24 months" ? new Date(now.getFullYear() - 2, now.getMonth(), now.getDate()) : null;
    const sourceType = sourceFilter === "Any source" ? "Broad discovery" : sourceFilter === "Clinical" ? "Clinical evidence" : sourceFilter === "Scientific" ? "Scientific research" : "Industry intelligence";

    try {
      const response = await fetch("/api/research", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, numResults: 10, searchType: "auto", sourceType, therapeuticArea: "Cross-therapeutic", startPublishedDate: start?.toISOString(), endPublishedDate: now.toISOString() }) });
      if (!response.ok) { const data = await response.json(); throw new Error(data.error || "Research unavailable."); }
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Research stream unavailable.");
      const decoder = new TextDecoder(); let buffer = ""; let complete = false;
      const consume = (line: string) => {
        if (!line.trim()) return;
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.type === "progress") setProgress(event);
        if (event.type === "result") { setResult(event.result); setActiveView("Landscape"); complete = true; }
      };
      try {
        while (true) {
          const { value, done } = await reader.read();
          buffer += decoder.decode(value, { stream: !done });
          const lines = buffer.split("\n"); buffer = lines.pop() || "";
          lines.forEach(consume);
          if (done) break;
        }
        consume(buffer);
        if (!complete) throw new Error("Research ended before a complete result was returned.");
      } finally { await reader.cancel(); }
    } catch (error) { setError(error instanceof Error ? error.message : "The search service could not be reached."); } finally { setLoading(false); }
  }

  function downloadBrief() {
    if (!result) return;
    const brief = generateIntelligenceBrief(result);
    const url = URL.createObjectURL(new Blob([brief], { type: "text/markdown" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "trialsignal-executive-research-brief.md"; anchor.click(); URL.revokeObjectURL(url);
  }

  const sources = result?.sources || [];
  const competitiveLandscape = result?.output?.content?.competitive_landscape || [];

  async function saveFindingReview(findingId: string, review: FindingReview) {
    const workspaceId = result?.workspace_id;
    const response = await fetch("/api/review", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspaceId, findingId, review }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The review could not be saved.");
    setResult((previous: any) => previous?.workspace_id === workspaceId ? { ...previous, finding_reviews: { ...(previous.finding_reviews || {}), [findingId]: data.review } } : previous);
  }

  function addCopilotSources(incoming: EvidenceSource[], workspaceId?: string) {
    setResult((previous: any) => {
      if (!previous || previous.workspace_id !== workspaceId) return previous;
      const sources = [...(previous.sources || [])];
      incoming.forEach(source => {
        const index = sources.findIndex((existing: EvidenceSource) => existing.id === source.id || existing.url === source.url);
        if (index >= 0) sources[index] = source; else sources.push(source);
      });
      return { ...previous, sources, unique_source_count: sources.length };
    });
  }
  function inspectCopilotSource(source: EvidenceSource) {
    setActiveView("Evidence");
    const index = sources.findIndex((item: EvidenceSource) => item.id === source.id);
    requestAnimationFrame(() => document.getElementById(`evidence-${index+1}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }

  return (
    <main className={result && copilotOpen ? "has-copilot" : ""}>
      <header className="topbar"><a className="brand" href="#" aria-label="TrialSignal home"><span className="brand-mark">T</span><span>TrialSignal</span></a><div className="topbar-status"><span className="status-dot" />Powered by Exa</div><button className="icon-button" aria-label="Export analyst-selected brief" title="Export saved selections and analyst notes" onClick={downloadBrief} disabled={!result}><Download size={16} /></button></header>
      <section className={`research-workspace ${result ? "has-result" : ""}`}>
        <div className="hero"><p className="eyebrow">Evidence discovery for expert teams</p><h1>Discover more.{" "}<br />Investigate faster.</h1><p className="lede">Empowering competitive intelligence teams to discover more, investigate faster, and make better-informed decisions.</p></div>

        <div className="search-panel">
          <div className="search-input-row"><Search size={19} aria-hidden="true" /><textarea aria-label="Research question" value={question} onChange={(event) => setQuestion(event.target.value)} /></div>
          <div className="filter-row">
            <div className="filter-segment" aria-label="Source type"><span>Source</span><div>{sourceOptions.map((option) => <button className={`chip ${sourceFilter === option ? "active" : ""}`} key={option} onClick={() => setSourceFilter(option)}>{option}</button>)}</div></div>
            <div className="filter-segment date-segment" aria-label="Publication date"><span>Date</span><div>{dateOptions.map((option) => <button className={`chip ${dateFilter === option ? "active" : ""}`} key={option} onClick={() => setDateFilter(option)}>{option}</button>)}</div></div>
            <button className="run-button" onClick={runSearch} disabled={loading || !question.trim()}>{loading ? <span className="spinner" /> : <><span>Discover evidence</span><ArrowUp size={16} /></>}</button>
          </div>
        </div>

        <div className="suggestions" aria-label="Example research questions">{examples.map((example) => <button key={example} onClick={() => setQuestion(example)}>{example}</button>)}</div>

        <section className="results" aria-live="polite">
          <div className="results-heading"><div><p>Evidence workspace</p><h2>{result ? result.question : "Research results"}</h2></div>{result && <span>{sources.length} sources</span>}</div>
          {error && <div className="error-state"><strong>Search unavailable</strong><p>{error}</p></div>}
          {loading && <p className="research-progress" role="status"><strong>{progress?.stage === "discovery" ? "1 / 2 · Candidate discovery" : "2 / 2 · Targeted enrichment"}</strong><br />{progress?.message}{progress?.total > 0 && ` · ${progress.completed || 0}/${progress.total} candidates checked`}</p>}
          {loading && <div className="loading-layout"><div className="loading-findings"><div className="skeleton-line wide" /><div className="skeleton-line" /><div className="skeleton-line" /></div><div className="loading-evidence"><div /><div /><div /></div></div>}
          {!loading && !result && !error && <div className="empty-state"><div className="empty-icon"><Sparkles size={18} /></div><h3>Begin with a question</h3><p>Evidence, publication dates, excerpts, and source citations will appear here.</p></div>}
          {result && !loading && sources.length === 0 && <div className="empty-state"><h3>No sources returned</h3><p>Broaden the date or source filters and try again.</p></div>}
          {result && !loading && sources.length > 0 && <ResearchResults result={result} activeView={activeView} onView={setActiveView} onReview={saveFindingReview} />}
          {result && !loading && result.warnings?.length > 0 && <details className="retrieval-notices"><summary>Retrieval notices ({result.warnings.length})</summary>{result.warnings.map((warning: { message?: string; code?: string }, index: number) => <p key={index}>{warning.message || warning.code}</p>)}</details>}

        </section>
      </section>
      {result && <IntelligenceCopilot key={result.workspace_id || result.timestamp} workspaceId={result.workspace_id} candidates={competitiveLandscape.map((row: any) => row.candidate)} open={copilotOpen} onToggle={() => setCopilotOpen(previous => !previous)} onSources={addCopilotSources} onInspectSource={inspectCopilotSource} />}
    </main>
  );
}
