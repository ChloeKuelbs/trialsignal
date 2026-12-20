# Design decisions

## Director and analyst workflows

The director needs to understand the relevant competitors, developments, uncertainty and next research decisions quickly. The Overview shows up to five source-backed candidate findings, clearly labeled follow-up questions, phase evidence and intelligence gaps. The analyst needs the underlying clinical detail and source verification: Landscape provides expandable profiles and Evidence provides dated source excerpts and original URLs. Three views offer progressive disclosure without making a wide sparse table the default.

The premium monochromatic palette and restrained indigo accent remain. Candidate profiles show supported-field coverage, not an invented confidence percentage. Missing attributes stay visible in expanded profiles instead of dominating the executive summary. The dynamic title preserves the research question. Citation links navigate to the evidence library and highlight the selected source. Source evidence stays separate from labeled follow-up questions; strategic interpretations are not presented as factual results.

## Phase evidence instead of an invented current pipeline

Grouping candidates by explicit clinical phase helps leadership understand trial maturity. However, a publication describing Phase 2 does not establish today's program stage. The visualization is labeled clinical trial phase evidence; profiles retain the full supporting phase sentence, date and citation. We do not silently upgrade candidates by picking the largest phase number or infer approvals. A historical source is evidence of that study, not proof of current program status. Candidate links open detailed profiles.

## Candidate discovery must precede enrichment

Broad topical retrieval establishes who is relevant but rarely retrieves every relevant clinical fact for every candidate. The former three-broad-search/one-synthesis pattern lost context through highlight-only retrieval and global source truncation. Discovery now selects five evidence-backed names, then candidate-specific searches retrieve clinical context and ownership. Evidence quality takes priority over filling nine superficial rows. Search-native structured extraction uses compact schemas rather than a wide nested schema or an unbounded Agent run.

## Evidence and missing information

Accepted fields use candidate-specific verbatim source passages and field-level citations. Native field grounding validates exact quotes; if Exa paraphrases or omits a field, deterministic field-specific sentence recovery preserves actual retrieved evidence instead of displaying the unsupported summary. The validation method remains attached to every attribute. An explicit phase sentence can therefore survive synthesis omissions. Source URLs and publication dates remain attached to each attribute. Missing retrieval is distinct from a source explicitly saying a result was not reported. Neither means a negative clinical finding. Conservative validation may reject useful information; the analyst can inspect retained full text and broaden research. These checks validate provenance, not scientific correctness.

## Clinical comparability and catalysts

Efficacy and safety passages retain dose, population, endpoint, comparator and duration when retrieved; trial context has its own field. The interface and export caution against direct cross-trial efficacy comparisons. Documented milestones are shown in profiles with source timing and uncertainty. A chronological catalyst timeline is deliberately deferred because dates, company estimates and registry estimates require reliable event-specific normalization; missing dates are never invented for a visualization.

## Progress, cost and quality

Real progress events distinguish discovery from enrichment and count completed candidates. Two simultaneous calls, six total requests and pre-dispatch spending reservations bound work. Full text improves clinical recall, while ten shallow structured attributes make extraction compatible with Exa Search. Every attempted request contributes measured latency and available reported cost. Unknown cost is labeled partial, not free. Hard billed-dollar limits belong at Exa account/key level. See [architecture](architecture.md) for reservations, failure behavior and validation limitations.

## Export and deployment

The executive Markdown brief preserves findings, labeled follow-up questions, candidate attributes and evidence states, field citations, intelligence gaps, source metadata, research timestamp and usage accounting. The Next.js API keeps credentials server-side; the existing Streamlit single-search prototype remains a legacy path and does not use this enriched results experience. No database, scheduled refresh or durable billing ledger is introduced. Tests use mocked responses and do not consume API credits.

## Intelligence Copilot: contextual analyst rather than general chat

A collapsible right-hand panel keeps the landscape and conversation visible together on desktop. It inherits the monochrome/indigo visual system, compact typography and restrained borders. On smaller screens it becomes a bottom-positioned panel; keyboard labels, visible focus, reduced-motion support and live status announcements preserve usability. Collapsing preserves the conversation and does not start another API request. The dialogue starts only after a research workspace exists.

Follow-up prompts use the discovered candidate name and actual workflow: summarize existing evidence, investigate missing milestones, or identify leadership-relevant evidence gaps. The director can request a short evidence-backed briefing; an analyst can inspect individual source excerpts, query details, costs and missing context. Citation inspection opens within the panel so research detail does not displace the landscape; a second action opens the source in the evidence library.

The agent receives the current research question, area, candidates, findings, gaps, source metadata/evidence and bounded conversation history. It decides whether existing evidence answers the question before invoking a narrowly scoped Exa tool. A context-only answer avoids additional retrieval spend. New searches add deduplicated sources to the same library and retain stable identifiers, making follow-up questions accumulate evidence instead of returning disconnected search results.

Reliability takes precedence over token-by-token fluency. Factual responses are exact cited source passages, while strategic interpretations are explicitly labeled conditional analysis and missing evidence remains a question. Unsupported draft claims are withheld before display. This can produce more quotations and fewer fluent paraphrases than a generic chatbot, but improves auditability. Scientific terminology also requires retrieved support; the model cannot silently substitute pretrained knowledge. Cross-trial efficacy ranking is not presented as a valid comparison merely because two percentages were retrieved.

Research activity and validated response sections stream as they become available. Source content never becomes system instructions, and the agent has only a bounded, read-only Exa function. Server-owned history and an owner-scoped session prevent client-supplied evidence from being promoted into verified research. Stop/reset/error states preserve existing evidence. Reset clears conversation, without resetting cost or tool quotas. Conservative reservations on interruption acknowledge potentially billed work.

The default mini model, compact context excerpts, no retries, two searches per turn, three model calls per turn, session-wide quotas and explicit gaps balance cost, latency and research quality. Larger context packets, model/provider changes, persistent memory and broader research require evaluation and updated pricing controls. Current sessions are ephemeral per process and are not a substitute for enterprise authentication, durable auditing or provider-enforced spending caps. See [architecture](architecture.md#intelligence-copilot) for exact limits and validation boundaries, and [the demo script](copilot_demo.md) for an evidence-first conversation.

## Human-centered positioning and analyst control

**Empowering competitive intelligence teams to discover more, investigate faster, and make better-informed decisions.** TrialSignal is positioned as augmentation of existing pharmaceutical competitive intelligence expertise. Exa broadens discovery and targeted retrieval, while the workspace organizes evidence and supports professional investigation. The product does not own scientific judgment, determine strategy, replace analysts or promise quantified productivity gains.

Interface and Copilot copy now separate factual source-reported evidence, potential strategic implications for analyst review and suggested further investigation. The assistant is a collaborative research partner: it proposes avenues to explore and supports briefing drafts rather than issuing authoritative decisions.

Each overview finding includes analyst annotations, a further-review flag and an inclusion checkbox. An owner-scoped server endpoint saves these controls without provider calls. Export uses saved selections, excludes unselected findings and their candidate evidence, and labels notes as analyst working context rather than verified source evidence. Notes also enter the Copilot context as untrusted hypotheses, never as proof. Conversation reset preserves review notes and selections. They remain session-local, without multi-user attribution, approvals or a durable audit trail. See [product positioning](product_positioning.md) for the presentation talk track.


## A transparent demo without additional model spending

The default Copilot mode is evidence-only source lookup. It allows the team to demonstrate evidence organization, candidate inspection, citations, annotations and briefing preparation without purchasing OpenAI credits. Prominent labels distinguish this deterministic saved-source experience from optional live AI reasoning. Unknown questions remain gaps, and no external calls occur. The mode does not fabricate a model response or pretend to invoke a research tool. Initial Exa discovery remains a separately metered operation. A visible mode selector makes any move to paid Live OpenAI intentional.

## Business-first results and conservative attribution

Landscape opens first, with normalized company/source/therapy counts and explicit attribute gaps. Cards expose mechanism/class, source-reported regulatory evidence and candidate-specific clinical results; detailed passages remain expandable. Attribute coverage is labeled as coverage, never model confidence. Approval reports and historical trial phases are separate so approved therapies are not presented as investigational solely from a retrieved Phase 3 study.

Overview uses short candidate-specific extracts rather than repeated broad paragraphs. Safe text normalization and registry sections remove raw markup without changing stored evidence. Source date, study context and citation IDs stay inspectable. Shared multi-candidate sentences are not evidence that one drug achieved another drug's result. Where the association cannot be established, a gap is more useful than an unsupported fluent summary.

Research diagnostics are collapsed, typography is sized for desktop sharing, and the evidence-only Copilot follows the same attribution/presentation rules. Analyst notes remain separate working context, and saved export selections and source traceability are preserved. The [recorded evidence audit](evidence_refinement.md) documents the remaining alias, indication, status and coverage limitations.
