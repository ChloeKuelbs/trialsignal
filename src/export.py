from datetime import datetime, timezone

from src.models import ResearchResult


def generate_markdown(result: ResearchResult) -> str:
    lines = [
        "# TrialSignal Research Brief",
        "",
        f"**Research question:** {result.question}",
        f"**Generated:** {result.timestamp.isoformat()}",
        "",
        "## Search configuration",
        f"- Therapeutic area: {result.config.therapeutic_area}",
        f"- Source type: {result.config.source_type}",
        f"- Search mode: {result.config.search_type}",
        f"- Requested results: {result.config.num_results}",
        f"- Domain filter: {', '.join(result.config.include_domains) if result.config.include_domains else 'Broad discovery'}",
        f"- Publication range: {result.config.start_published_date or 'Any'} to {result.config.end_published_date or 'Present'}",
        "",
        "## Key findings and extracted evidence",
    ]

    if result.key_findings:
        for finding in result.key_findings:
            lines.append(f"### [{finding['title']}]({finding['url']})")
            for passage in finding["passages"]:
                lines.append(f"- {passage}")
            lines.append("")
    else:
        lines.append("No extracted highlights or summaries were available.")

    content = (result.output or {}).get("content", {}) if isinstance(result.output, dict) else {}
    if isinstance(content, dict) and content.get("competitive_landscape"):
        lines.extend(["## Competitive landscape", "", "Trial results across different populations, doses, endpoints and durations are not directly comparable."])
        for candidate in content["competitive_landscape"]:
            lines.extend(["", f"### {candidate['candidate']}"])
            for name, evidence in candidate.get("fields", {}).items():
                lines.append(f"- **{name.replace('_', ' ')}:** {evidence['value'] or 'Not retrieved'} ({evidence['status']})")
                for citation in evidence.get("citations", []):
                    lines.append(f"  - Source: {citation['url']} — {citation.get('published_date') or 'Date not reported'}")
        lines.extend(["", "## Labeled follow-up research"])
        for finding in content.get("actionable_findings", []):
            if finding.get("strategic_question"):
                lines.append(f"- {finding['candidate'] if 'candidate' in finding else finding.get('headline', '')}: {finding['strategic_question']}")
        lines.extend(["", "## Intelligence gaps", *[f"- {gap}" for gap in content.get("intelligence_gaps", [])]])
        lines.extend(["", "## Usage", f"- Attempted requests: {result.usage.get('request_count', 0)}", f"- Total latency: {result.end_to_end_ms} ms", f"- Provider-reported cost: {result.aggregate_cost}; complete: {result.usage.get('cost_complete', False)}"])

    lines.extend(["## Evidence sources", ""])
    for source in result.sources:
        date = source.published_date[:10] if source.published_date else "Date not reported"
        lines.append(f"- [{source.title}]({source.url}) - {date}")

    lines.extend([
        "",
        "## Limitations",
        "- Findings are limited to retrieved evidence and extracted passages.",
        "- TrialSignal does not independently verify claims or infer missing clinical details.",
        "- Search and publication dates should be checked against the original sources.",
    ])
    return "\n".join(lines)
