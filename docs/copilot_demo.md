# Intelligence Copilot live demo

**Empowering competitive intelligence teams to discover more, investigate faster, and make better-informed decisions.** The Copilot complements analyst expertise and supports their investigation; it does not own scientific judgment or strategic decisions.

## Demo without OpenAI credits

Use the default **Evidence-only demo** after loading a research workspace. This requires no OpenAI billing or model calls. Initial discovery still uses Exa credits. Try:

1. “Summarize the existing evidence for [actual candidate].”
2. “Show the saved safety evidence for [actual candidate].”
3. “Which evidence gaps could our team investigate further?”

Inspect citations, add an analyst note, flag a finding and select the brief contents. Explain that this is deterministic lookup of previously retrieved evidence, not live AI synthesis. A question outside the saved evidence returns a gap and never triggers paid retrieval.

## Optional live AI setup

1. Install server dependencies with `python -m pip install -r requirements.txt` in the existing virtual environment.
2. For live AI only, select **Live OpenAI** and configure `OPENAI_API_KEY` and `EXA_API_KEY` in the repository-root local `.env`. Do not enter keys into the chat or browser. The default `OPENAI_MODEL` is `gpt-5.4-mini`.
3. Start the existing Next.js app. Run a fresh obesity-alternatives research question; new research creates the server-owned workspace required by the Copilot. Use the actual discovered candidate names below.
4. Open Landscape and keep Intelligence Copilot expanded. Show a profile, its field citations and missing evidence before beginning the conversation.

## Optional live AI conversation

**1. Answer from existing evidence**

> Using only this workspace, summarize the reported trial phase and efficacy evidence for eloralintide. Keep trial context and cite your sources. Do not perform a new search.

Expected behavior: workspace review followed by source-backed findings; the turn reports **0 Exa searches**. Click a citation to inspect its exact source passage while keeping the landscape visible. If eloralintide was not discovered, substitute an actual candidate. The agent must identify gaps instead of filling them from memory.

**2. Trigger targeted retrieval**

Choose a specific missing milestone, trial identifier, ownership detail or administration attribute from the current profile. For example, if upcoming readout timing is absent:

> Investigate the next documented trial readout or regulatory milestone for eloralintide that is not covered here. Search for a dated company announcement or registry record. Distinguish an estimate from a confirmed event.

Expected behavior: an Exa activity indicator shows the generated targeted query. At most two searches run, new evidence appears in the shared library, and the answer cites its supporting source IDs. If no future event is supported, the answer remains an unanswered question. Do not promise a particular date or outcome. If existing evidence already answers the question, no search is necessary; choose an actual gap rather than forcing redundant retrieval.

**3. Use the newly added evidence**

> Help our team draft potential strategic implications and suggested further investigation from the evidence we now have. Keep source-reported facts separate, and identify what we should verify before forming our own conclusions.

Expected behavior: the new source is reused with the same identifier. Potential strategic implications are conditional and labeled for analyst review; missing facts stay unanswered. A further search is permitted only for a material remaining gap.

**4. Demonstrate scientific restraint**

> Can we conclude this candidate is more effective than the other candidates in our landscape?

Expected behavior: no unsupported ranking. The assistant should cite any relevant trial-design evidence, identify missing comparability context, and explain the limits through supported findings or unanswered questions. Different populations, doses, durations and endpoints do not establish a head-to-head comparison.

## Close the demonstration

Add an analyst note and a further-review flag to an overview finding, then choose which findings belong in the exported brief. Show that notes are working context, not verified source evidence. Collapse/reopen the panel to show preserved history. Inspect per-turn tool counts, source additions, latency and cost. Reset the conversation and show that the expanded evidence library and usage totals remain. The demo is live only when both authenticated provider integrations actually run; mocked tests do not establish live response quality. Missing OpenAI configuration displays a setup error without dispatching any provider request.
