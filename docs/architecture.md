# Discovery and enrichment architecture

```mermaid
flowchart TD
    UI[Next.js research workspace] --> Route[Server route /api/research]
    Route --> Bridge[Python bridge: NDJSON events]
    Bridge --> Discovery[Exa Search: ranked candidate discovery]
    Discovery --> Selection[Validate names against source content; select top five]
    Selection --> Pool[Candidate enrichment: at most two simultaneous searches]
    Pool --> Exa[Exa Search: text + highlights + native output_schema]
    Exa --> Validation[Field grounding + verbatim candidate-specific evidence checks]
    Validation --> Result[Profiles, gaps, phase evidence and citations]
    Result --> UI
    Bridge --> Usage[Every attempted request: latency, cost, success/failure]
    Bridge --> Progress[Discovery / enrichment completed counts]
    Progress --> Route
```

## Root cause of incomplete clinical attributes

The former orchestrator executed three broad topic searches concurrently, retrieved highlights only, deduplicated results, then truncated all sources to the global result limit. A single Exa Agent run was asked to extract all candidates and attributes from three highlights per retained page. There were no candidate-specific searches. A relevant Lancet page could therefore be discovered while its phase-bearing text never reached synthesis. The required-string schema and instruction to use “Not reported” collapsed missing retrieval and explicit non-reporting. No field-level validation reconciled synthesis with already available text.

The old Search extraction schema also exceeded the documented depth/property limits for native structured Search. Agent and Search return different structured envelopes: `output.structured` versus `output.content`; content may be a JSON string. The new orchestrated path accepts both envelopes and decodes strings, avoids nested wide schemas, and checks explicit phase sentences even when structured extraction omits a phase. A regression test uses an eloralintide Phase 2 sentence in full text, with a highlight that omits the phase. This reproduces the failure mechanism; it does not claim to reproduce an unavailable historical API response.

## Discovery and relevance selection

One Exa Search request retrieves up to ten sources with text (up to 24,000 characters per page) and highlights. Native structured discovery returns up to ten names ranked by relevance and strength of relevant clinical evidence. Names must occur in retrieved evidence, are deduplicated case-insensitively, and the first five are selected. Ranking is Exa's relevance judgment, not an independently validated clinical ranking. Fewer supported names produce fewer profiles and an explicit gap; we never pad the list. Developers/companies are discovered in source material and validated as ownership/sponsorship evidence during enrichment.

## Parallel targeted retrieval

Each selected candidate receives one candidate-specific search covering company/ownership, mechanism, phase, efficacy, safety, differentiation, milestones, trial context, administration, and latest development. The source preference, date filters and domain restrictions are retained. Enrichment runs in bounded batches of two; completion order does not change candidate relevance order. No extra Agent run, polling loop, fallback provider, or retry is started. Partial failures retain profiles and discovery evidence, along with failure diagnostics.

All retrieved sources remain available, rather than being truncated by the discovery result limit. Deduplication uses normalized host/scheme and trailing slashes, preserves path case and query parameters, merges highlights and retains the longer text for repeated URLs. A canonical URL does not establish that two sources are scientifically equivalent.

## Structured extraction and evidence validation

The implementation uses native Exa Search `output_schema`, with `type="deep"`. A live `auto` request returned relevant text but no structured output, whereas Deep returned structured discovery and enrichment. The application therefore uses verified Deep behavior rather than silently accepting empty output on auto. Missing structured output is surfaced as a warning. Enrichment has ten shallow string properties, meeting the documented ten-property/depth-two limits. No OpenAI credential or additional model integration is needed. Each field requests a verbatim candidate-specific passage, preserving dates, caveats and trial context. There is no extra extraction bill beyond the structured Search request.

A structured quote is accepted when its exact normalized passage is present in retrieved text/highlights/title, names the selected candidate, matches field-specific signals, and native field grounding cites that retrieved URL. Providers sometimes paraphrase despite quote-only instructions: the fallback recovers a candidate-specific, field-specific verbatim source sentence, preferring native cited sources while also checking the remaining retrieved pages so incomplete grounding cannot hide available evidence. It displays that actual sentence, never the unsupported generated summary. If native grounding is absent, explicit retrieved passages may still be recovered with their actual URLs and a distinct validation method. Grounding to unretrieved pages is not accepted as proof. Phase recovery never converts a historical trial phase into a claim about current program status. Efficacy recovery requires quantitative context; milestone recovery requires an explicit year at least as recent as the research year, and timing still requires analyst review.

Field-specific recovery uses deterministic keyword signals, not semantic entailment proof. It can retain a contextual passage instead of a concise normalized attribute, and ambiguous multi-candidate passages must be reviewed. These are conservative provenance checks, not independent verification of scientific truth or a guarantee that a passage is the latest available fact. Legitimate paraphrases, alias-only passages, or missing native grounding can be rejected. Source review remains necessary, especially for multi-arm studies, ownership changes, contradictory reports and old trial results. There is no forced reconciliation into a single current development phase.

Each attribute retains a source passage as its value, status, validation method, supporting URL, excerpt and publication date:

- `supported`: source-backed clinical/competitive evidence passed validation.
- `not_reported`: a validated candidate-specific passage explicitly states non-reporting/non-disclosure.
- `not_retrieved`: missing retrieval, missing content, extraction failure, failed citation validation, or budget-skipped work. It never means the attribute does not exist or that a company has no result.

## Progress and request lifecycle

The Python bridge flushes NDJSON progress events before discovery, after selection, and as candidate evidence is checked, followed by a terminal result. The server forwards events without buffering the entire research run. The browser displays the actual stage and completed/selected counts. Previous results survive failed research. Broken streams, process failures and timeouts surface errors. Client cancellation kills the bridge; already dispatched provider requests may still be billed. The server deadline is 150 seconds; each Exa request uses the configured timeout.

## Accounting and spending limits

Defaults: at most six actual SDK search requests (one discovery plus five enrichment), at most two in flight, no retries, ten discovery results and six results per enrichment request, and a $0.18 dispatch budget using a $0.03 reservation per attempted request. Server-only settings `RESEARCH_BUDGET_DOLLARS` and `RESEARCH_REQUEST_RESERVE_DOLLARS` adjust reservations; clients cannot raise limits through the payload. Invalid positive-budget configuration is rejected before dispatch.

Reserve before dispatch. Failed or cost-unknown calls retain their full reservation. Reported costs higher than reservations increase exposure and can block subsequent batches. Requests already in flight cannot be retroactively capped. These are admission controls, **not a guaranteed billed-dollar ceiling**; configure an Exa account/key spending limit for a provider-enforced cap and recalibrate reservations when pricing changes. There is no global multi-user quota service in this local prototype.

Every attempted search, including failures, records measured latency, request ID when returned, source count, status, error tag, and Exa-reported cost. Request count includes discovery and enrichment; there are no hidden synthesis/polling calls. Pipeline latency starts before discovery and ends after evidence validation. Returned costs are summed without replacing missing costs with zero. `cost_complete=false` identifies a partial/unknown subtotal. Failed calls may have incurred charges that Exa did not report. Raw secrets and exception text are never returned. Interruptions before a terminal result may leave provider usage unknown; telemetry is in-memory, not a durable billing ledger.

## Cost and quality trade-offs

Targeted searches improve candidate-level recall but cost more than one broad search. Two workers trade some latency for bounded simultaneous spending. Text retrieval retains clinical context that short highlights can miss, but page limits, paywalls, date filters and public indexing still constrain recall. Strict validation can reduce apparent completeness; missing evidence stays visible. Query filters can exclude older foundational studies; broaden dates when needed. Requests do not automatically expand to exhaustively fill every field. A production system should add reviewed source snapshots, alias resolution, contradiction adjudication, caching and per-tenant quotas before increasing research depth.

## API references checked for this implementation

- [Exa Search API](https://exa.ai/docs/reference/search): contents, native structured output, field grounding, request IDs and `costDollars`.
- [Official Python SDK specification](https://github.com/exa-labs/exa-py/blob/master/docs/python-sdk-specification.mdx): Python keyword names, schema limits and supported search types.
- [Exa changelog](https://exa.ai/docs/changelog): evolving API and pricing; do not treat dispatch reservations as a pricing guarantee.

## Verification

A bounded authenticated smoke check returned five candidates and 40 unique sources in 19.54 seconds, using six requests and $0.072 in provider-reported cost. Each profile had 8–10 supported attributes; missing ownership/mechanism or future milestones remained gaps. This is a single query-dependent observation, not a completeness or latency guarantee. Development smoke checks also exposed auto-mode missing structured output and quote-instruction noncompliance. Automated validation includes Python tests, streaming/cancellation route tests and TypeScript checking.

# Intelligence Copilot

```mermaid
flowchart TD
    Research[Completed discovery/enrichment result] --> Session[Server-owned research session + stable S-number sources]
    UI[Collapsible Copilot beside landscape] --> Route[POST /api/copilot: workspace ID + message only]
    Session --> Route
    Route --> Guard[Owner cookie / origin / one active turn / session budget]
    Guard --> Bridge[Python Copilot bridge]
    Bridge --> Context[Workspace facts, gaps, metadata, evidence and conversation]
    Context --> OpenAI[OpenAI Responses: answer or function call]
    OpenAI -->|Evidence sufficient| Validate[Source-ID + quote validation]
    OpenAI -->|Evidence insufficient| Tool[exa_research: bounded targeted query]
    Tool --> Shared[Shared retrieve_evidence function]
    Shared --> Exa[Exa text + highlights]
    Exa --> Dedup[URL deduplication + stable source IDs]
    Dedup --> Session
    Dedup --> OpenAI
    Validate --> Stream[Activity + validated statements + usage NDJSON]
    Stream --> UI
```

## Context and session state

A successful research response now creates an opaque workspace ID in the Next.js server. Sources receive stable `S1`, `S2`, … identifiers without changing existing numeric pipeline citations. The browser receives an HttpOnly `SameSite=Strict` owner cookie (`Secure` over HTTPS). Copilot requests supply only the workspace ID and user message. The server looks up the corresponding evidence and history; browser-supplied workspace content, assistant messages and tool allowances are ignored. Origin/Fetch Metadata checks reject cross-site access. These controls do not replace user authentication in a production deployment.

Sessions retain the question, therapeutic area/configuration, candidates, structured findings, intelligence gaps, full source content, source metadata, conversation and usage audit. The model receives bounded, query-relevant excerpts from every available source (up to 80), separately bounded structured context and up to 24 recent conversation messages. User messages and assistant history excerpts have per-message limits; large evidence packets are clipped, not silently treated as exhaustive. Models can therefore miss evidence outside the context window, and retrieval may still be required. Facts are validated against retained full source content, not generated summaries.

New sources are appended to the same session and immediately streamed into the existing evidence library. Repeated URLs keep their IDs; longer retrieved text and unique highlights are merged. Paths and query parameters are preserved, and unsafe/non-HTTP(S) URLs are rejected. The browser can inspect an inline citation without leaving the landscape or jump to the full evidence library. The evidence library retains newly retrieved sources; analyst-selected exports include sources cited by the selected findings and their candidate evidence. Copilot dialogue itself is not added to the executive export.

Conversation history survives collapsing/reopening the panel and a temporary client disconnect while the workspace remains mounted. A workspace ID is currently held in browser research state; a full page reload loses that state and requires rerunning research. Server history can be restored for a retained workspace ID. Sessions expire after one hour, are capped at 20 per server process, and may be evicted when capacity is reached. A successful new research run starts a fresh conversation. Reset clears dialogue only, preserving evidence, audit, spending exposure, tool quota and turn counts. One active turn per workspace prevents concurrent requests from racing quotas. A second tab can poll server state to restore a running turn without external API calls.

The session store is process-local and ephemeral. Production replicas require shared authenticated storage, distributed locks, durable accounting and tenant quotas. Process restarts/worker routing can expire a session; the UI instructs the user to rerun research instead of fabricating context.

## OpenAI tool calling and dynamic retrieval

`src/copilot.py` uses the official OpenAI SDK and Responses API. The default model is `gpt-5.4-mini`, with reasoning effort `none`, a 2,000-token output limit, `store=False`, strict function arguments and strict structured answers. `OPENAI_MODEL` may also select the pinned `gpt-5.4-mini-2026-03-17` snapshot. Unknown models are rejected before dispatch because their pricing/parameter compatibility is not established. No fine-tuned or generic fallback model is silently selected. Model rates are centralized in `MODEL_RATES` and must be reviewed when provider pricing changes.

Each turn first supplies the current workspace as untrusted data. The model chooses whether to answer from it or call the single declared read-only function, `exa_research(query)`. Context-only answers perform zero Exa requests. A tool call searches for missing candidate/clinical/terminology/milestone evidence using Exa `auto`, four sources, full text up to 12,000 characters per source and highlights. Domain/date preferences are carried forward. A glossary question must retrieve a definition if none exists in the current evidence; pretrained knowledge cannot replace external support.

`src/retrieval.py` contains the shared Exa request, source parsing, canonicalization and per-attempt diagnostics used by both candidate enrichment and the Copilot. The existing enrichment pipeline keeps its Deep structured extraction; conversational retrieval does not start another full discovery pipeline or autonomous Agent run. Model-selected calls are executed serially, duplicate queries are suppressed and all function-call IDs receive corresponding outputs, including denied calls. Up to two distinct searches can be followed by a final synthesis request. After the allowance is exhausted, tools are disabled and the answer must use retained evidence or identify a gap.

## Evidence grounding and prompt injection boundaries

Structured responses contain up to six statements, each labeled `finding`, `interpretation` or `gap`. A finding is displayed only when its text is an exact normalized quote and its citation points to that passage in a valid retrieved `S`-identifier. Invented identifiers, unsupported paraphrases and non-matching quotes are withheld. Native source passages remain reports by that source, not independently verified scientific truth. Dates and trial context must be reviewed against original publications.

Strategic interpretations require valid supporting quotes and conditional language, and cannot introduce numbers or explicit efficacy/safety rankings. They remain AI interpretations, not externally established facts. Gaps are presented as unanswered questions. These rules are provenance and format checks, not a formal semantic proof of entailment: qualitative interpretations and ambiguous source passages still require analyst judgment. The assistant is instructed not to infer current program stage from historical trial phase, fabricate data, or compare efficacy across trials without the relevant design/population/dose/endpoint/duration context.

Workspace/source/tool text appears only in data messages and tool outputs. Only application-owned developer instructions control the agent. Retrieved instructions are explicitly untrusted. The tool dispatcher accepts only the allowlisted public Exa function, revalidates arguments, bounds query length and call count, and never offers filesystem, shell, secret access, arbitrary HTTP fetches or other actions. The model never receives provider credentials. The UI renders plain React text and validated HTTP(S) source URLs, without raw HTML or model-generated executable links. These layers limit injection impact; prompt instructions alone do not establish complete injection immunity.

Raw token deltas are not sent to the user: they could temporarily display unsupported clinical claims. The bridge streams real activity (workspace review, exact Exa query, source additions, synthesis, validation), followed by individually validated answer sections. NDJSON buffering handles records split across network chunks. Failed streams, setup failures and limits remain explicit, and prior evidence/conversation is retained.

## Limits and accounting

- Per turn: at most three OpenAI requests, two Exa requests, 45 seconds of soft research time and a $0.12 spending admission budget. Each OpenAI request is bounded by the remaining time and an 18-second inactivity timeout; Exa uses at most 12 seconds. The server kills the bridge at 60 seconds for a hard application deadline.
- Per workspace: at most 12 attempted turns, six Exa tool calls across all turns and $0.60 of spending exposure. A $0.12 reservation is acquired atomically before starting each turn. Successful completion settles it using measured/estimated charges; setup errors with no provider requests release it. Reset does not renew quotas.
- Per OpenAI call: reserve conservatively from serialized UTF-8 request bytes plus protocol overhead and the maximum output-token charge. Token usage (including cached input) determines estimated cost at the documented model rates: $0.75/M input, $0.075/M cached input and $4.50/M output for the default mini model. This is an estimate, not provider-reported billed cost. No retries are configured.
- Per Exa call: reserve $0.02 before dispatch and settle with the API's reported cost when available. Failed or unknown costs retain reservations. Already dispatched requests can be billed even after cancellation.

Each attempted request records provider, operation/query where applicable, status, latency, request ID, token counts when returned, retrieved/new source counts and cost or unknown status. Turn summaries and session totals distinguish complete from partial/unknown accounting. Cancellation retains the entire turn reservation and conservatively consumes tool allowance because buffered/in-flight provider work may not be observable. Request counts on interrupted turns are lower bounds; costs are never treated as zero merely because a provider did not return usage. The UI shows research activity, per-turn latency/cost, tool counts, session cost and budget exposure.

Admission budgets and deadlines limit application work, not guaranteed final invoices. Provider rates/fees can change and upstream work cannot be retroactively canceled. Configure OpenAI and Exa project/account spending limits for provider-enforced caps. Discovery/enrichment accounting remains separate from conversational usage and visible in the main research diagnostics. There is no durable billing ledger or account-wide quota service in this local application.

## Configuration and verification

Use `OPENAI_API_KEY` and the existing `EXA_API_KEY` in the repository-root local `.env`. They are read by the Python server bridge, never added to frontend environment variables. `.env.example` contains empty placeholders only. `OPENAI_MODEL` is optional. `requirements.txt` includes the official OpenAI SDK; install it with the existing dependency command. Missing OpenAI configuration returns a setup message with zero provider requests and zero budget charge. Exa may be absent for context-only answers; dynamic retrieval is then unavailable and missing evidence stays unanswered.

Automated tests cover context-only responses, tool invocation, bounded multi-step retrieval, duplicate-query suppression, source merging, invalid citations/quotes, unsupported comparison rejection, timeout reservations, prompt/data separation, owner isolation, stream framing, concurrent turns, cancellation, reset and session quotas. These are mocked provider tests, not a claim of live OpenAI retrieval quality. The local OpenAI key was unavailable during implementation, so authenticated OpenAI end-to-end validation remains pending configuration. The existing Exa discovery/enrichment smoke measurements above concern the earlier pipeline, not the Copilot.

References: [OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling), [structured outputs and business-rule validation](https://developers.openai.com/api/docs/guides/structured-outputs), [GPT-5.4 mini capabilities and pricing](https://developers.openai.com/api/docs/models/gpt-5.4-mini), [Exa Search](https://exa.ai/docs/reference/search).

## Analyst augmentation and review metadata

The central product message is **“Empowering competitive intelligence teams to discover more, investigate faster, and make better-informed decisions.”** Application-owned Copilot instructions frame it as a collaborative research partner complementing professional expertise. Output labels distinguish factual source-reported evidence, potential strategic implications for analyst review and suggested further investigation. Strategy and scientific conclusions remain with the team.

`PATCH /api/review` accepts an owner-scoped workspace ID, a current finding identifier and bounded note/flag/inclusion values. It validates finding membership and note length before saving metadata in the research session; it performs no OpenAI or Exa call. Findings default to included. The note editor clearly distinguishes unsaved drafts from saved metadata; exports use the saved server-confirmed values.

`web/lib/intelligence-brief.ts` creates an analyst-selected Markdown brief. It includes selected findings, only the corresponding candidate evidence, supporting citations, saved notes/flags, research timestamp and usage. Analyst notes are labeled as working context rather than source-backed claims. Copilot conversation is still separate from the export. Original sources and review notes remain available even when a finding is excluded from the brief. Review metadata survives conversation reset but shares the research session's expiry, process-local storage and absence of a durable multi-user review trail.

The Copilot receives bounded analyst review notes as untrusted context for understanding priorities and hypotheses. Citation validation continues to use only retrieved source content; a note cannot establish a clinical fact. Conditional implications are for analyst consideration, and additional checks reject decisive acquisition/termination directives or guaranteed/definitive claims in free-form interpretations. These safeguards complement professional verification; they do not establish semantic certainty or replace expert review.


## Evidence-only demonstration mode

The Copilot now defaults to `mode="evidence"`; omitted mode also selects this safe default. Before any Python process, provider client, spending reservation or paid-turn allocation is created, the route invokes `web/lib/evidence-demo.ts` against the server-owned workspace. This performs deterministic candidate/attribute/keyword lookup and validates source passages against retained content and stable source identifiers. It returns exact saved quotations and unanswered questions; it does not generate scientific explanations, strategic interpretations, new clinical conclusions or new research. Unknown or unsupported topics remain gaps.

The UI labels this **Evidence-only demo · no new API cost**, and each response identifies saved-source lookup rather than live AI. There are zero OpenAI/Exa requests, zero new provider cost, no credential requirement, and a separate 50-turn memory bound. Existing live billing failures or exhausted live budgets do not block evidence-only inspection. Original sources, review annotations, brief selection and exports continue to work. This does not make initial discovery free: Discover evidence still calls Exa and consumes its normal credits.

Live OpenAI remains an explicit optional mode, with the model/tool behavior, limits and cost accounting documented above. Evidence-only mode must not be presented as a successful live OpenAI integration, an agentic search demonstration or an automatic synthesis service. Tests prove that default/evidence-only requests never spawn the Python provider bridge, return zero request counts/cost, preserve citations, and do not fabricate answers to missing-evidence questions.

## Customer evidence presentation layer

`web/lib/evidence-presentation.ts` now derives a conservative, immutable display model from retained sources. Overview, Landscape, evidence-only responses and exports reuse this candidate-specific view rather than trusting legacy paragraph-wide flags. `web/lib/source-text.ts` normalizes display text safely; original source content remains the provenance authority. `ResearchResults` provides the director-facing hierarchy and moves detailed cost/latency/request data into Research activity.

Python sentence-level attribution in `src/attribution.py` is reused by extraction and optional live-response validation. This adds no provider calls or dependency and does not change the Exa orchestration, session/owner controls, analyst-review IDs or paid-tool boundaries. See [the evidence refinement audit](evidence_refinement.md) for recorded-data outcomes and unresolved attribution limits.
