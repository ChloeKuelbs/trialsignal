# Customer-facing evidence refinement

The Landscape is the default results view. The executive strip reports therapies identified, unique normalized company associations, retained sources and missing candidate-specific attributes. Attribute coverage counts supported source passages (including explicit non-reporting); it is never an accuracy/confidence score. Legal-name variants such as “Eli Lilly” and “Eli Lilly and Company” count once. Company associations remain source-backed associations, not assumed ownership.

## Attribution and original content

The former paragraph-level check could accept a paragraph containing several drug names and then attribute lecanemab's quantitative result to donanemab. Both the Python extractor and the TypeScript presentation layer now require candidate-specific sentences. Known competing candidate names and recognizable other drug names cause conservative rejection. Sentence boundaries preserve abbreviations such as “vs.” so a comparator is not silently dropped.

Recorded research is rechecked at presentation time, rather than trusting a legacy `supported` flag. Attributable statements can be recovered from the retained sources without another provider call. Overview findings are deduplicated and choose a reported clinical result, source-reported approval, historical phase or mechanism/class passage in that order. Unestablished claims remain gaps. Multi-therapy comparisons and alias-only statements may be withheld even when they could be resolved by expert review. These deterministic checks are not a semantic proof or scientific verification.

The original source object, extracted values and citation identities remain unchanged. The original overview context is available in a collapsed section labeled as context, not as another substantive finding. Concise previews are labeled/exposed with full supporting passages, source date, source title and citations. Export uses rechecked candidate-specific findings and attributes, preserves analyst notes/selections, and withholds the ambiguous legacy finding rather than exporting it as fact.

## Formatting

Display-only normalization removes HTML/Markdown syntax, strips script/style content, decodes entities and preserves numeric superscripts/subscripts as Unicode. It never executes source HTML and never alters raw source content used for provenance checks. Clinical registry headings become sections; registry fact lines become readable fact lists. The library defaults to short previews, with readable typography and expanded excerpts. URLs, dates, classifications and stable source IDs remain visible.

## Regulatory and historical trial evidence

An explicit candidate-specific approval statement is displayed with its source date and jurisdiction where stated. Approval-reported therapies are not grouped as investigational merely because a Phase 3 trial was retrieved. Trial phase evidence is labeled historical and is not a claim about today's program stage. The source-reported approval badge does not establish current global authorization or rule out subsequent regulatory changes.

Current status remains unestablished when only historical trial evidence is available. No program-stage or approval inference is made from missing information, mechanism, efficacy or trial phase. Fresh jurisdiction-specific regulatory verification is still an analyst responsibility.

## Evidence-only Copilot

The zero-provider-call mode uses the same attributed clinical view as the customer interface. It returns structured candidate/attribute labels and normalized concise previews, with the original supporting quotation available through expansion and citation inspection. Missing clinical fields cannot fall through to loose keyword matches that return a competitor's result. Older conversation findings that do not meet candidate attribution are withheld in the interface. No live reasoning is simulated, and optional live OpenAI remains separate. Its final citation check also rejects a competitor's quote for a requested candidate.

## Recorded-data verification

Verification uses the retained 40-source Alzheimer research snapshot and a compact regression fixture drawn from that actual response. No new Exa/OpenAI calls were required.

- Lecanemab and donanemab now use separate CLARITY AD / TRAILBLAZER-ALZ 2 source sentences. The shared lecanemab passage is not a donanemab finding.
- Both have explicit source-reported approval evidence, separate from their historical Phase 3 evidence.
- Bepranemab's 80.41% tau result came from a PSP study and is excluded from the Alzheimer clinical-result view. The separately retrieved Alzheimer study statement is displayed with its own source context, including its reported lack of benefit on the primary endpoint.
- BIIB080's tau/CSF passage is labeled a biomarker result, not proof of cognitive benefit.
- Remternetug clinical efficacy is not established in this research set. Its registry/trial evidence is retained, without inventing a result.
- Documented differentiation remains unestablished for all five profiles under the strict checks. Future milestone evidence remains incomplete for four. These are retrieval/attribution gaps, not claims that no such facts exist.
- Three trial-only profiles do not have a separately established current program/regulatory status. Alias-only, collective, contradictory or jurisdiction-dependent claims still require analyst review.

The full original snapshot is not needed by the committed test suite; the compact public-source fixture exercises the actual attribution failure and formatting cases reproducibly.

Repeat the offline audit with `node scripts/audit_recorded_evidence.cjs <recorded-result.json>` (a direct result or the saved `{research: ...}` wrapper). The script checks that source data is unchanged and prints the recovered findings, regulatory/trial grouping, withheld legacy fields and unresolved attributes. Python and web tests remain provider-mocked/offline.
