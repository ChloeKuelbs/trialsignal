from src.models import ResearchResult, SearchConfig, SourceResult
from src.research import format_result, unique_domains, publication_coverage


def make_result():
    config = SearchConfig(query="test", therapeutic_area="Cross-therapeutic", source_type="Broad discovery", num_results=10)
    sources = [
        SourceResult(title="One", url="https://nature.com/a", published_date="2025-01-01T00:00:00Z", highlights=["Evidence A"]),
        SourceResult(title="Two", url="https://nature.com/b", published_date="2025-03-01T00:00:00Z", summary="Evidence B"),
        SourceResult(title="Three", url="https://pubmed.ncbi.nlm.nih.gov/c"),
    ]
    return ResearchResult(question="test", config=config, sources=sources)


def test_result_formatting():
    formatted = format_result(make_result())
    assert formatted["source_count"] == 3
    assert formatted["unique_domains"] == 2
    assert formatted["publication_coverage"] == "2025-01-01 to 2025-03-01"
    assert len(formatted["key_findings"]) == 2


def test_missing_publication_dates():
    sources = [SourceResult(title="Unknown", url="https://example.org")]
    assert publication_coverage(sources) == "Not reported"
    assert unique_domains(sources) == 1
