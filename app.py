import json

import streamlit as st

from src.config import AppConfig, SOURCE_DOMAINS
from src.exa_client import ExaClient, ExaClientError
from src.export import generate_markdown
from src.models import SearchConfig
from src.research import format_result, unique_domains, publication_coverage


st.set_page_config(page_title="TrialSignal", page_icon="TS", layout="wide")

config = AppConfig.from_environment()

st.markdown("""
<style>
:root { --navy:#102A43; --teal:#007C83; --muted:#66788A; }
.block-container { padding-top: 2rem; padding-bottom: 3rem; max-width: 1180px; }
.app-title { color: var(--navy); font-size: 2.05rem; font-weight: 760; margin-bottom:.15rem; }
.app-subtitle { color: var(--muted); margin-bottom:1.4rem; }
.overline { color: var(--teal); font-size:.72rem; font-weight:800; letter-spacing:.08em; text-transform:uppercase; }
.metric-label { color:var(--muted); font-size:.78rem; }
.metric-value { color:var(--navy); font-size:1.35rem; font-weight:760; }
.source-card { border:1px solid #DDE5EC; border-radius:8px; padding:1rem 1.1rem; background:#fff; margin-bottom:.75rem; }
.source-card h4 { color:var(--navy); margin:0 0 .25rem 0; font-size:1rem; }
.source-meta { color:var(--muted); font-size:.82rem; }
[data-testid="stSidebar"] { background:#F3F7F9; }
div.stButton > button { border-radius:6px; min-height:3rem; font-weight:700; }
div[data-testid="stDownloadButton"] > button { border-radius:6px; }
</style>
""", unsafe_allow_html=True)

if "research" not in st.session_state:
    st.session_state.research = None
if "search_error" not in st.session_state:
    st.session_state.search_error = None

with st.sidebar:
    st.markdown("## TrialSignal")
    st.caption("Competitive intelligence for pharmaceutical strategy teams")
    st.markdown("**Research setup**")
    therapeutic_area = st.selectbox("Therapeutic area", [
        "Obesity & metabolic disease", "Oncology", "Neuroscience", "Immunology",
        "Cardiology", "Rare disease", "Cross-therapeutic",
    ])
    source_type = st.selectbox("Source type", ["Clinical evidence", "Scientific research", "Industry intelligence", "Broad discovery"])
    restrict_domains = st.toggle("Restrict to trusted domains", value=False)

    today = __import__("datetime").date.today()
    date_mode = st.selectbox("Publication date", ["Any time", "Past 12 months", "Past 24 months", "Custom range"])
    if date_mode == "Past 12 months":
        start_date = today.replace(year=today.year - 1)
        end_date = today
    elif date_mode == "Past 24 months":
        start_date = today.replace(year=today.year - 2)
        end_date = today
    elif date_mode == "Custom range":
        range_value = st.date_input("Date range", (today.replace(year=today.year - 2), today))
        if isinstance(range_value, tuple) and len(range_value) == 2:
            start_date, end_date = range_value
        else:
            start_date, end_date = today.replace(year=today.year - 2), today
    else:
        start_date, end_date = None, None

    num_results = st.slider("Number of sources", 5, 20, 10)
    search_type = st.selectbox("Search mode", ["auto", "deep-lite", "lite"], index=0)

    st.divider()
    if config.api_configured:
        st.success("Exa API configured")
    else:
        st.warning("Exa API key not configured")
    st.caption("Powered by Exa")

st.markdown('<div class="overline">Life sciences intelligence</div>', unsafe_allow_html=True)
st.markdown('<div class="app-title">TrialSignal Research</div>', unsafe_allow_html=True)
st.markdown('<div class="app-subtitle">Discover emerging science, development signals, and competitive context.</div>', unsafe_allow_html=True)

default_question = "What emerging alternatives to GLP-1 receptor agonists are being investigated for obesity, and which companies have reported promising clinical trial results?"
examples = [
    "Emerging non-GLP-1 mechanisms for obesity treatment.",
    "Recent developments in antibody-drug conjugates for breast cancer.",
    "Emerging disease-modifying treatments for Alzheimer's disease.",
    "Recent clinical trial results for next-generation immunotherapies.",
    "Competitive developments in oral obesity therapeutics.",
]

if "question" not in st.session_state:
    st.session_state.question = default_question

st.text_area("Research question", key="question", height=110)
st.caption("Natural-language discovery across public clinical, scientific, and industry sources")

cols = st.columns([1, 1, 1, 1, 1])
for index, example in enumerate(examples):
    if cols[index].button(example, key=f"example_{index}", use_container_width=True):
        st.session_state.question = example
        st.rerun()

run_clicked = st.button("Run Intelligence Search", type="primary", use_container_width=True)

if st.session_state.search_error:
    st.error(st.session_state.search_error)

if run_clicked:
    question = st.session_state.question.strip()
    if not question:
        st.session_state.search_error = "Enter a research question before starting the search."
    elif not config.api_configured:
        st.session_state.search_error = "EXA_API_KEY is not configured. Add it to a local `.env` file and restart the app."
    else:
        include_domains = SOURCE_DOMAINS.get(source_type, []) if restrict_domains else []
        search_config = SearchConfig(
            query=question,
            therapeutic_area=therapeutic_area,
            source_type=source_type,
            include_domains=include_domains,
            start_published_date=start_date.isoformat() + "T00:00:00Z" if start_date else None,
            end_published_date=end_date.isoformat() + "T23:59:59Z" if end_date else None,
            num_results=num_results,
            search_type=search_type,
        )
        with st.spinner("Discovering and retrieving source evidence..."):
            try:
                result = ExaClient(config.exa_api_key, config.timeout_seconds).search(search_config)
                st.session_state.research = result
                st.session_state.search_error = None
            except ExaClientError as exc:
                st.session_state.search_error = str(exc)

result = st.session_state.research
if result:
    formatted = format_result(result)

    st.divider()
    st.markdown("## Research overview")
    m1, m2, m3, m4 = st.columns(4)
    with m1:
        st.markdown('<div class="metric-label">Retrieved sources</div>', unsafe_allow_html=True)
        st.markdown(f'<div class="metric-value">{len(result.sources)}</div>', unsafe_allow_html=True)
    with m2:
        st.markdown('<div class="metric-label">Unique domains</div>', unsafe_allow_html=True)
        st.markdown(f'<div class="metric-value">{unique_domains(result.sources)}</div>', unsafe_allow_html=True)
    with m3:
        st.markdown('<div class="metric-label">End-to-end latency</div>', unsafe_allow_html=True)
        st.markdown(f'<div class="metric-value">{result.end_to_end_ms / 1000:.1f}s</div>', unsafe_allow_html=True)
    with m4:
        st.markdown('<div class="metric-label">Publication coverage</div>', unsafe_allow_html=True)
        st.markdown(f'<div class="metric-value">{publication_coverage(result.sources)}</div>', unsafe_allow_html=True)

    if result.estimated_cost is not None:
        st.caption(f"Estimated API cost reported by Exa: ${result.estimated_cost:.4f}")

    st.markdown("## Key findings")
    if result.key_findings:
        for finding in result.key_findings:
            st.markdown(f"**{finding['title']}**")
            for passage in finding["passages"]:
                st.markdown(f"- {passage}")
            st.markdown(f"[Open source]({finding['url']})")
    else:
        st.info("No extracted highlights or summaries were returned. The evidence library below may still provide source-level context.")

    st.markdown("## Competitive landscape")
    if result.competitive_landscape:
        st.table(result.competitive_landscape)
    else:
        st.caption("No reliable structured company or candidate extraction is available. Fields are not inferred from incomplete evidence.")

    st.markdown("## Evidence library")
    if result.sources:
        for source in result.sources:
            date = source.published_date[:10] if source.published_date else "Date not reported"
            st.markdown('<div class="source-card">', unsafe_allow_html=True)
            st.markdown(f"#### {source.title}")
            st.markdown(f'<div class="source-meta">{date} · {source.author or "Author not reported"}</div>', unsafe_allow_html=True)
            if source.highlights:
                for highlight in source.highlights:
                    st.markdown(f"- {highlight}")
            elif source.summary:
                st.markdown(source.summary)
            else:
                st.caption("No extracted passage was returned.")
            st.markdown(f"[Open original source]({source.url})")
            if source.text:
                with st.expander("View additional extracted text"):
                    st.write(source.text[:12000])
            st.markdown('</div>', unsafe_allow_html=True)
    else:
        st.info("No sources were returned. Try broadening the date range or removing domain restrictions.")

    st.markdown("## Research refinement")
    st.caption("Previous results remain visible until a new search succeeds.")

    st.markdown("## Export")
    markdown_brief = generate_markdown(result)
    st.download_button(
        "Download Markdown brief",
        data=markdown_brief,
        file_name="trialsignal-research-brief.md",
        mime="text/markdown",
        use_container_width=True,
    )

    with st.expander("How Exa powers this research"):
        st.markdown("**Actual integration**")
        st.code("exa_py.Exa(api_key=...).search(query, type='auto', ...)", language="python")
        st.markdown("**Sanitized request parameters**")
        st.json(result.sanitized_request)
        st.markdown("**Measured response**")
        response_summary = {
            "requestId": result.request_id,
            "resultCount": len(result.sources),
            "searchTimeMs": result.search_time_ms,
            "endToEndMs": round(result.end_to_end_ms, 1) if result.end_to_end_ms else None,
            "costDollars": result.estimated_cost,
            "warnings": result.warnings,
        }
        st.json(response_summary)
        st.markdown("**Sanitized response shape**")
        st.code(json.dumps({"requestId": "...", "results": [{"title": "...", "url": "...", "publishedDate": "...", "highlights": ["..."]}], "costDollars": {"total": "..."}}, indent=2), language="json")
        st.caption("Exa handles semantic discovery and relevant content retrieval. TrialSignal orchestrates filters, presentation, source traceability, session state, and export; it does not add unsupported clinical conclusions.")
