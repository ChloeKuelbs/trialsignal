from src.export import generate_markdown
from src.models import ResearchResult, SearchConfig, SourceResult


def test_brief_generation():
    config = SearchConfig(query="test question", therapeutic_area="Oncology", source_type="Scientific research", num_results=5)
    result = ResearchResult(
        question="test question",
        config=config,
        sources=[SourceResult(title="Source", url="https://nature.com/article", published_date="2026-01-01")],
        key_findings=[{"title": "Source", "url": "https://nature.com/article", "source_number": 1, "passages": ["Extracted passage"]}],
    )
    markdown = generate_markdown(result)
    assert "# TrialSignal Research Brief" in markdown
    assert "test question" in markdown
    assert "Extracted passage" in markdown
    assert "https://nature.com/article" in markdown
    assert "Limitations" in markdown
