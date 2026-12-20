"use client";

import { candidateSpecific, mentions } from "../lib/evidence-presentation";
import EvidenceText from "./evidence-text";
import { normalizeEvidenceText, previewText } from "../lib/source-text";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronRight, MessageSquare, RotateCcw, Square, X } from "lucide-react";
import type { ConversationMessage, EvidenceSource, Statement, TurnUsage } from "../lib/research-session";

type Props = {
  workspaceId?: string; candidates: string[]; open: boolean; onToggle: () => void;
  onSources: (sources: EvidenceSource[], workspaceId?: string) => void; onInspectSource: (source: EvidenceSource) => void;
};
type SessionUsage = { demo_turns?: number; estimated_cost_dollars: number | null; cost_complete: boolean; request_count: number; turns: number; tool_calls: number; budget_charge_dollars: number; budget_dollars: number; busy?: boolean };

export default function IntelligenceCopilot({ workspaceId, candidates, open, onToggle, onSources, onInspectSource }: Props) {
  const [mode, setMode] = useState<"evidence" | "live">("evidence");
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState<Statement[]>([]);
  const [restoring, setRestoring] = useState(Boolean(workspaceId));
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState("");
  const [activities, setActivities] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [usage, setUsage] = useState<SessionUsage | null>(null);
  const [turnUsage, setTurnUsage] = useState<TurnUsage | null>(null);
  const [sources, setSources] = useState<EvidenceSource[]>([]);
  const [selection, setSelection] = useState<{ source: EvidenceSource; quote?: string } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const transcript = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onSources });
  useEffect(() => { callbacks.current = { onSources }; }, [onSources]);

  function mergeEvidence(incoming: EvidenceSource[]) {
    if (!mounted.current) return;
    setSources(previous => {
      const byId = new Map(previous.map(source => [source.id, source]));
      incoming.forEach(source => byId.set(source.id, source));
      return [...byId.values()];
    });
    callbacks.current.onSources(incoming, workspaceId);
  }
  async function readSession(signal?: AbortSignal) {
    const response = await fetch(`/api/copilot?workspaceId=${encodeURIComponent(workspaceId || "")}`, { signal, cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not restore the research conversation.");
    return data;
  }
  function applySnapshot(data: { messages: ConversationMessage[]; usage: SessionUsage; sources: EvidenceSource[] }) {
    if (!mounted.current) return;
    setMessages(data.messages); setUsage(data.usage); mergeEvidence(data.sources || []);
  }
  async function hydrate(signal?: AbortSignal) {
    if (workspaceId) applySnapshot(await readSession(signal));
  }
  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController();
    if (workspaceId) readSession(abort.signal).then(data => {
      if (!abort.signal.aborted) applySnapshot(data);
    }).catch(error => { if (!abort.signal.aborted) setError(error.message); }).finally(() => { if (!abort.signal.aborted) setRestoring(false); });
    return () => { mounted.current = false; abort.abort(); controller.current?.abort(); };
    // This component is keyed by workspace ID; a successful new research run starts fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);
  useEffect(() => {
    if (!usage?.busy || busy) return;
    const timer = setInterval(() => { hydrate().catch(() => {}); }, 2000);
    return () => clearInterval(timer);
    // Restore a turn running in another tab; these reads never call external providers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usage?.busy, busy, workspaceId]);
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, streaming, activity]);

  const candidate = candidates[0] || "the leading candidate";
  const suggestions = [
    `Summarize the existing evidence for ${candidate} without additional research.`,
    mode === "evidence" ? `Show the saved safety evidence for ${candidate}.` : `Find upcoming trial or regulatory milestones for ${candidate} missing from this workspace.`,
    "Which evidence gaps could our team investigate further?",
  ];

  async function send(text = draft) {
    if (!workspaceId || restoring || usage?.busy || inFlight.current || !text.trim()) return;
    inFlight.current = true; setBusy(true); setError(""); setStreaming([]); setTurnUsage(null);
    setActivities([]); setActivity("Reviewing workspace evidence"); setDraft("");
    setMessages(previous => [...previous, { role: "user", text: text.trim() }]);
    const abort = new AbortController(); controller.current = abort;
    try {
      const response = await fetch("/api/copilot", { method: "POST", headers: { "Content-Type": "application/json" }, signal: abort.signal, body: JSON.stringify({ workspaceId, message: text.trim(), mode }) });
      if (!response.ok) { const data = await response.json(); throw new Error(data.error || "Copilot unavailable."); }
      const reader = response.body?.getReader();
      if (!reader) throw new Error("The Copilot stream is unavailable.");
      const decoder = new TextDecoder(); let buffer = ""; let complete = false; let streamError = "";
      const consume = (line: string) => {
        if (!mounted.current || !line.trim()) return;
        const event = JSON.parse(line);
        if (event.error) { streamError = event.error; return; }
        if (event.type === "activity") {
          setActivity(event.message);
          if (event.stage === "limit" || event.stage === "error") setError(event.message);
          setActivities(previous => [...previous, `${event.message}${event.query ? ` · ${event.query}` : ""}`]);
        }
        if (event.type === "sources") mergeEvidence(event.sources || []);
        if (event.type === "usage") setTurnUsage(event.usage);
        if (event.type === "session_usage") setUsage(event.usage);
        if (event.type === "statement") setStreaming(previous => [...previous, event.statement]);
        if (event.type === "complete") {
          complete = true; setStreaming([]); setTurnUsage(event.usage);
          setMessages(previous => [...previous, { role: "assistant", statements: event.statements, usage: event.usage, mode: event.mode || "live" }]);
          if (event.rejected_statements) setError("Some draft statements were withheld because their evidence could not be validated.");
          if (event.usage?.requests?.some((record: Record<string, unknown>) => record.status === "failed")) setError("A provider request failed. The answer is limited to the evidence that was available.");
          if (event.provider_error) setError(event.provider_error);
        }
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
      } finally { await reader.cancel(); }
      if (streamError) throw new Error(streamError);
      if (!complete) throw new Error("Copilot ended before a complete response was returned.");
    } catch (error) {
      if (!mounted.current) return;
      setStreaming([]);
      if (abort.signal.aborted) setError("Research stopped. Retrieved evidence is preserved; in-flight provider costs may be unreported.");
      else setError(error instanceof Error ? error.message : "Copilot could not complete this turn.");
      // Reconcile server-owned history, sources and accounting after an interrupted request.
      try { await hydrate(); } catch { /* Preserve the visible conversation if the server cannot be reached. */ }
    } finally { inFlight.current = false; setBusy(false); setActivity(""); controller.current = null; }
  }

  async function reset() {
    if (!workspaceId || restoring || inFlight.current) return;
    setError("");
    try {
      const response = await fetch("/api/copilot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspaceId, action: "reset" }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Conversation could not be reset.");
      setMessages([]); setStreaming([]); setActivities([]); setSelection(null); setUsage(data.usage); setTurnUsage(null);
    } catch (error) { setError(error instanceof Error ? error.message : "Conversation could not be reset."); }
  }
  function renderStatements(statements: Statement[], askedQuestion = "") {
    const requested = candidates.filter(name => mentions(name,askedQuestion));
    return statements.map((original, index) => {
      let statement = original;
      const named = candidates.filter(name => mentions(name,statement.text));
      const target = statement.candidate || (requested.length === 1 ? requested[0] : named.length === 1 ? named[0] : "");
      if (statement.kind === "finding" && (named.length > 1 || (target && !candidateSpecific(target,statement.text,candidates)))) statement = {kind:"gap",text:"An earlier passage was withheld because candidate-specific attribution was not established. Ask again to inspect the updated evidence.",evidence:[]};
      return <div className={`copilot-statement ${statement.kind}`} key={index}>
      <span className="copilot-kind">{statement.kind === "finding" ? "Factual evidence · source-reported" : statement.kind === "interpretation" ? "Potential strategic implication · for analyst review" : "Suggested further investigation"}</span>
      {statement.kind === "finding" ? <><span className="copilot-attribute">{[statement.candidate,statement.attribute].filter(Boolean).join(" · ")}</span><p>{previewText(statement.display_text || statement.text,430)}</p>{normalizeEvidenceText(statement.text).length > 430 && <details className="copilot-full-passage"><summary>Full supporting passage</summary><EvidenceText text={statement.text} sections /></details>}</> : <p>{normalizeEvidenceText(statement.text)}</p>}
      <div className="copilot-citations">{statement.evidence.map((reference, index) => {
        const source = sources.find(source => source.id === reference.source_id);
        return source ? <button key={`${reference.source_id}-${index}`} onClick={() => setSelection({ source, quote: reference.quote })} aria-label={`Inspect source ${source.id}: ${source.title}`}>[{source.id}]</button> : <span key={index}>Citation unavailable</span>;
      })}</div>
    </div>;
    });
  }
  const status = restoring ? "Restoring workspace conversation" : busy ? activity || "Working with the available evidence" : workspaceId ? `${sources.length} workspace sources` : "Run research to begin";

  return <>
    {!open && <button className="copilot-dock" onClick={onToggle} aria-expanded={false} aria-controls="intelligence-copilot"><MessageSquare size={16} /> Intelligence Copilot {busy && <span className="spinner" />}</button>}
    <aside id="intelligence-copilot" className={`copilot-panel ${open ? "is-open" : "is-collapsed"}`} aria-label="Intelligence Copilot" aria-hidden={!open} inert={!open}>
      <header className="copilot-header"><div><span className="copilot-eyebrow">TrialSignal</span><h2><MessageSquare size={17} /> Intelligence Copilot</h2></div><div className="copilot-actions"><button onClick={reset} disabled={busy || restoring || !workspaceId || usage?.busy} aria-label="Reset conversation" title="Reset conversation; evidence and usage are retained"><RotateCcw size={15} /></button><button onClick={onToggle} aria-label="Collapse Intelligence Copilot" aria-expanded={true}><ChevronRight size={19} /></button></div></header>
      <div className="copilot-mode"><label>Mode <select aria-label="Copilot mode" value={mode} disabled={busy} onChange={event => { setMode(event.target.value as "evidence" | "live"); setError(""); }}><option value="evidence">Evidence-only demo · no new API cost</option><option value="live">Live OpenAI · API credits required</option></select></label><p>{mode === "evidence" ? "Saved-source lookup, not live AI reasoning. No OpenAI or Exa calls." : "Live AI can use paid OpenAI and Exa requests within the research limits."}</p></div>
      <div className="copilot-context"><span className={busy ? "spinner" : "status-dot"} /><span role="status">{status}</span></div>
      <div className="copilot-transcript" ref={transcript} role="log" aria-label="Research conversation" aria-live="polite" aria-relevant="additions">
        {!messages.length && <div className="copilot-welcome"><h3>Your collaborative research partner.</h3><p>Explore candidates, organize evidence, and develop briefing drafts together. Evidence-only mode lets you inspect saved passages without new API calls. Live AI research is optional.</p><p className="copilot-caveat">Your team verifies the evidence and owns the scientific conclusions and strategic decisions. Potential implications and further investigation are labeled separately.</p></div>}
        {messages.map((message, index) => <article className={`copilot-message ${message.role}`} key={index}><span className="copilot-speaker">{message.role === "user" ? "You" : message.mode === "evidence" ? "Evidence-only demo · saved-source lookup" : "Intelligence Copilot · live AI"}</span>{message.role === "user" ? <p>{message.text}</p> : renderStatements(message.statements || [],messages[index-1]?.text || "")}{message.usage && <small className="copilot-turn-usage">{message.usage.tool_calls} Exa searches · {(message.usage.latency_ms/1000).toFixed(1)}s · {message.usage.estimated_cost_dollars == null ? "Cost unreported" : `$${message.usage.estimated_cost_dollars.toFixed(4)} estimated`}{!message.usage.cost_complete && " · partial / unknown costs"}</small>}</article>)}
        {busy && streaming.length > 0 && <article className="copilot-message assistant">{renderStatements(streaming,messages.at(-1)?.text || "")}</article>}
        {error && <div className="copilot-error" role="alert">{error}</div>}
      </div>
      {selection && <section className="copilot-source-inspector" aria-label="Citation evidence"><div><strong>[{selection.source.id}] Evidence</strong><button aria-label="Close citation evidence" onClick={() => setSelection(null)}><X size={14} /></button></div><h3>{normalizeEvidenceText(selection.source.title || "Source")}</h3><small>{selection.source.published_date?.slice(0, 10) || "Date not reported"} · {selection.source.evidence_type || "Public evidence"}</small>{selection.quote && <blockquote><EvidenceText text={selection.quote} sections /></blockquote>}<div><a href={selection.source.url} target="_blank" rel="noreferrer">Original source ↗</a><button onClick={() => onInspectSource(selection.source)}>Evidence library</button></div></section>}
      {activities.length > 0 && <details className="copilot-activity"><summary>Research activity · {turnUsage?.request_count || 0} requests</summary><ol>{activities.map((activity, index) => <li key={index}>{activity}</li>)}{turnUsage?.requests?.map((record, index) => <li key={`request-${index}`}>{String(record.provider)} · {String(record.status)} · {(Number(record.latency_ms || 0)/1000).toFixed(1)}s · {record.estimated_cost == null ? "cost unknown" : `$${Number(record.estimated_cost).toFixed(4)}`}{record.source_count != null && ` · ${record.source_count} retrieved / ${record.new_source_count || 0} new sources`}</li>)}</ol></details>}
      {!busy && workspaceId && <div className="copilot-suggestions" aria-label="Suggested research questions">{suggestions.map(question => <button key={question} onClick={() => send(question)} disabled={restoring || usage?.busy}>{question}<ArrowUp size={13} /></button>)}</div>}
      <form className="copilot-composer" onSubmit={event => { event.preventDefault(); send(); }}><label className="sr-only" htmlFor="copilot-question">Ask Intelligence Copilot</label><textarea id="copilot-question" placeholder={workspaceId ? "Ask about this research…" : "Run research to create a workspace"} maxLength={2000} rows={2} value={draft} onChange={event => setDraft(event.target.value)} disabled={!workspaceId || busy || restoring || usage?.busy} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); } }} />{busy ? <button type="button" className="copilot-send" aria-label="Stop Copilot research" onClick={() => controller.current?.abort()}><Square size={14} /></button> : <button className="copilot-send" type="submit" disabled={!workspaceId || restoring || !draft.trim() || usage?.busy} aria-label="Send research question"><ArrowUp size={17} /></button>}</form>
      <footer className="copilot-footer">{mode === "evidence" ? <><span>Evidence-only replies: $0 new API cost<br />Saved-source lookup, not live AI generation</span><span>{usage?.demo_turns || 0}/50 demo turns</span></> : <>{usage ? <span>{usage.tool_calls}/6 searches · {usage.estimated_cost_dollars == null ? "Cost unreported" : `$${usage.estimated_cost_dollars.toFixed(4)} estimated`}{!usage.cost_complete && " · partial"}<br />${usage.budget_charge_dollars.toFixed(3)} / ${usage.budget_dollars.toFixed(2)} session budget exposure</span> : <span>OpenAI + Exa · evidence first</span>}<span>Up to 2 searches per turn</span></>}</footer>
    </aside>
  </>;
}
