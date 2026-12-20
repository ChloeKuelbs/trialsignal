# TrialSignal

**Empowering competitive intelligence teams to discover more, investigate faster, and make better-informed decisions.**

TrialSignal is a Next.js application for pharmaceutical competitive intelligence. It uses Exa semantic search to discover clinical evidence, scientific research, and industry announcements, then enriches up to five candidates with evidence-validated clinical intelligence and an exportable Markdown brief.

## Target customer and business problem

Competitive intelligence teams manually search fragmented sources, review documents, reconcile findings, and prepare leadership briefs. TrialSignal complements that expertise with Exa-powered discovery, organized evidence, trusted-domain filtering, contextual investigation and analyst-selected research briefs. It helps existing teams explore broader competitive landscapes and investigate more questions, supporting their capacity to focus on high-value scientific and strategic analysis. Analysts retain responsibility for source verification, scientific judgment and strategic decisions; no productivity improvement or clinical conclusion is guaranteed.

## Key capabilities

- Exa discovery followed by up to five candidate-specific enrichment searches, at most two concurrently.
- Full-text retrieval and native structured Search extraction for ten clinical/competitive attributes.
- Field-level citations and candidate-specific verbatim evidence checks, including explicit phase recovery.
- Separate supported, explicitly not-reported, and not-retrieved evidence states.
- Overview, expandable candidate profiles, phase evidence visualization and evidence-library views.
- Analyst annotations, review flags and saved selection of findings for exported intelligence briefs.
- Live discovery/enrichment progress and source-linked Markdown export.
- Entire-pipeline latency, actual attempted request counts, failure diagnostics and complete/partial reported cost.
- At most six requests, no retries or autonomous Agent run, and configurable pre-dispatch spending reservations.

## Updated interface screenshots

### Desktop — initial research workspace

![TrialSignal desktop empty state](docs/screenshots/trialsignal-desktop-empty.png)

### Desktop — live evidence workspace

![TrialSignal desktop results state](docs/screenshots/trialsignal-desktop-results.png)

### Mobile — initial research workspace

![TrialSignal mobile empty state](docs/screenshots/trialsignal-mobile-empty.png)

### Mobile — live evidence workspace

![TrialSignal mobile results state](docs/screenshots/trialsignal-mobile-results.png)

## Intelligence Copilot

Open the collapsible **Intelligence Copilot** after a fresh research run. It now defaults to **Evidence-only demo**, which looks up saved source passages without OpenAI or Exa requests. No OpenAI credits are needed for this mode. It is explicitly labeled deterministic source lookup, not live AI reasoning. Select **Live OpenAI** only when you want the paid, model-driven workflow described below. It uses the current question, candidates, findings, evidence, gaps and conversation; it answers from the workspace first and invokes a server-side Exa tool when more evidence is needed. New sources appear in the shared evidence library. Source-backed quotations, potential strategic implications for analyst review and unanswered questions stay distinct.

For initial discovery, configure Exa. For optional live AI, also configure OpenAI in the repository-root local `.env`:

```dotenv
EXA_API_KEY=
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.4-mini
```

Keep actual keys local and server-side; never prefix them with `NEXT_PUBLIC_`. Install updated Python requirements. Missing OpenAI configuration gives a setup message only in live mode; evidence-only mode does not read or require an OpenAI key. Supported model selection is limited to the documented mini model and its snapshot so cost controls remain meaningful.

Each turn allows at most two Exa searches and three OpenAI requests, with a $0.12 admission budget and a 60-second hard application deadline. Each workspace has a $0.60 exposure limit, six total Exa tool calls and 12 attempted turns. Reset clears dialogue while preserving evidence and quotas. Provider-enforced spending caps are configured with OpenAI/Exa; reservations are not guaranteed invoices.

Read the [Copilot architecture](docs/architecture.md#intelligence-copilot), [design decisions](docs/design_decisions.md), and [recommended live demo conversation](docs/copilot_demo.md). Current sessions are ephemeral, owner-scoped and process-local; a page reload or server restart may require fresh research. No authenticated OpenAI live result is claimed until the key is configured and a live request succeeds.

## How Exa powers the application

The official `exa-py` SDK performs one relevance-ranked candidate discovery request and candidate-specific `Exa.search` requests using `type="deep"`, text plus highlights and compact `output_schema` objects. Native `output.content` and `output.grounding` are parsed and validated against retrieved evidence. No additional OpenAI integration is required. See [architecture and root-cause analysis](docs/architecture.md) and [design decisions](docs/design_decisions.md) for validation boundaries and cost-quality trade-offs.

## Architecture

```text
web/app/page.tsx       Next.js evidence-first research interface
web/app/api/research/  Server-side Next API route
src/config.py          Environment configuration and source-domain presets
src/exa_client.py      Official SDK integration and error mapping
src/enrichment.py      Bounded discovery, parallel enrichment and evidence validation
src/retrieval.py       Shared Exa retrieval, parsing and diagnostics
src/copilot.py         Contextual OpenAI tool loop and citation validation
scripts/copilot_api.py Server-only streaming conversational bridge
web/components/       Intelligence Copilot panel
web/lib/              Owner-scoped session state and accounting
src/models.py          Pydantic data models
src/research.py        Result formatting and evidence metrics
src/export.py          Markdown brief generation
tests/                 Mocked unit tests
```

## Installation

TrialSignal requires Python 3.11 or newer.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

The environment path on macOS is activated with:

```bash
source .venv/bin/activate
```

## Exa API configuration

Create a local `.env` file:

```dotenv
EXA_API_KEY=
```

Place the real key only in that local file. The repository includes an empty [.env.example](.env.example). The application reads `EXA_API_KEY` and `OPENAI_API_KEY` server-side and never displays or logs the credential. Optional server settings `RESEARCH_BUDGET_DOLLARS=0.18` and `RESEARCH_REQUEST_RESERVE_DOLLARS=0.03` control pipeline dispatch reservations. They are not a provider billing cap; configure Exa account/key spending limits for that.

Do not add `.env`, `.env.*`, `.venv/`, or `.streamlit/secrets.toml` to commits.

## Run locally

Start the Python environment and Next.js frontend:

```bash
source .venv/bin/activate
cd web
export PATH="$HOME/.local/node22/bin:$PATH"
npm install
npm run dev
```

Open `http://127.0.0.1:3000`. Exa calls are made only by the server-side API route after the user runs research.

## Example research questions

1. Emerging non-GLP-1 mechanisms for obesity treatment.
2. Recent developments in antibody-drug conjugates for breast cancer.
3. Emerging disease-modifying treatments for Alzheimer's disease.
4. Recent clinical trial results for next-generation immunotherapies.
5. Competitive developments in oral obesity therapeutics.

## Testing

```bash
source .venv/bin/activate
pytest -q
```

Tests mock SDK calls and do not spend Exa credits. Run streaming route tests from `web` with `npm run test:api`. The live smoke check documented in [architecture](docs/architecture.md) returned five profiles, 40 sources, six requests, 19.54 seconds and $0.072 reported cost; these measurements are not a service guarantee.

## Live integration status

Authenticated smoke checks verified full-text retrieval and Deep structured discovery/enrichment. An auto search returned relevant sources without usable structured output, so orchestration uses Deep. Unit tests cover parsing, field recovery, partial failures, reservations, concurrency and progress; retrieval quality remains query-dependent.

## Known limitations

- Public indexing, paywalls, filters, content limits and alias-only mentions can leave attributes unvalidated.
- Verbatim passage checks establish provenance, not scientific correctness or current program status.
- No direct cross-trial efficacy ranking or fabricated catalyst dates.
- Exa cost values may be missing; the UI labels partial/unknown totals. No durable billing ledger or global team quota.
- Dispatch reservations limit planned work, not guaranteed billed dollars.
- Research/Copilot state is ephemeral and per server process; there is no durable database, authentication or global quota service. Streamlit remains a legacy single-search prototype.
- Live integration is only established by an authenticated request; mocked tests do not demonstrate retrieval quality.

## Human-centered product positioning

TrialSignal augments pharmaceutical competitive intelligence professionals. Factual evidence is source-reported, potential strategic implications are conditional, and suggested investigation remains subject to analyst priorities. Notes and flags preserve professional context without converting it into verified evidence. The [positioning and presentation guide](docs/product_positioning.md) explains the central message and Exa's value for existing teams.

### Demo without buying OpenAI credits

Use the default **Evidence-only demo** in the Copilot. Try “Summarize the existing evidence for [candidate],” “Show the saved safety evidence for [candidate],” and “Which evidence gaps could our team investigate?” Replies contain validated saved passages or explicit gaps. There are zero external requests and zero new API cost per evidence-only turn, with a separate 50-turn memory limit. This is not a simulation of live LLM reasoning or agentic retrieval. Initial discovery still uses the existing paid Exa integration, and optional Live OpenAI uses its normal API budgets.

## Customer-facing refinement

Results now open on Landscape with compact executive counts, normalized company associations, scannable clinical attributes and clearly labeled attribute coverage. Overview extracts candidate-specific statements and withholds ambiguous legacy findings. Source content is safely normalized for display, with readable registry sections and preserved raw provenance. Reported approvals are separate from historical trial phases. Evidence-only lookup and analyst-selected exports use the same conservative attribution rules. Detailed request/cost/latency data is available under Research activity. See the [recorded-data evidence audit](docs/evidence_refinement.md) for verification and unresolved limitations. No new dependencies or research API calls were required for this refinement.
