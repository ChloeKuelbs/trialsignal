from urllib.parse import urlparse

from src.models import ResearchResult, SourceResult


def unique_domains(sources: list[SourceResult]) -> int:
    domains = set()
    for source in sources:
        domain = urlparse(source.url).hostname
        if domain:
            domains.add(domain.lower())
    return len(domains)


def publication_coverage(sources: list[SourceResult]) -> str:
    dates = [source.published_date for source in sources if source.published_date]
    if not dates:
        return "Not reported"
    normalized = sorted(dates)
    return f"{normalized[0][:10]} to {normalized[-1][:10]}"


def build_key_findings(sources: list[SourceResult]) -> list[dict[str, object]]:
    findings = []
    for index, source in enumerate(sources, start=1):
        passages = source.highlights or ([source.summary] if source.summary else [])
        if passages:
            findings.append({
                "source_number": index,
                "title": source.title,
                "url": source.url,
                "passages": passages[:3],
            })
    return findings


def format_result(result: ResearchResult) -> dict[str, object]:
    result.key_findings = build_key_findings(result.sources)
    return {
        "question": result.question,
        "source_count": len(result.sources),
        "unique_domains": unique_domains(result.sources),
        "publication_coverage": publication_coverage(result.sources),
        "key_findings": result.key_findings,
        "sources": [source.model_dump() for source in result.sources],
    }
