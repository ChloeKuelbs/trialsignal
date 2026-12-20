from unittest.mock import Mock, patch

import pytest

from src.exa_client import ExaClient, ExaClientError
from src.models import SearchConfig


def config():
    return SearchConfig(
        query="obesity therapeutics",
        therapeutic_area="Obesity",
        source_type="Clinical evidence",
        include_domains=["pubmed.ncbi.nlm.nih.gov"],
        num_results=5,
    )


def test_parses_response_and_missing_metadata():
    response = {
        "requestId": "req_123",
        "searchTime": 42,
        "costDollars": {"total": 0.0123},
        "results": [{
            "title": "A study",
            "url": "https://pubmed.ncbi.nlm.nih.gov/123",
            "publishedDate": None,
            "author": None,
            "highlights": ["Reported passage"],
        }, {"url": "https://example.org/article"}],
    }
    mock_exa = Mock()
    mock_exa.search.return_value = response
    with patch("src.exa_client.Exa", return_value=mock_exa):
        result = ExaClient("test-key").search(config())

    assert result.request_id == "req_123"
    assert len(result.sources) == 2
    assert result.sources[0].published_date is None
    assert result.sources[0].title == "A study"
    assert result.sources[0].highlights == ["Reported passage"]
    assert result.sources[1].title == "Untitled source"
    assert result.estimated_cost == 0.0123


def test_empty_results_are_valid():
    mock_exa = Mock()
    mock_exa.search.return_value = {"results": []}
    with patch("src.exa_client.Exa", return_value=mock_exa):
        result = ExaClient("test-key").search(config())
    assert result.sources == []


@pytest.mark.parametrize("status,tag", [(401, "UNAUTHORIZED"), (429, "RATE_LIMITED"), (402, "PAYMENT_REQUIRED")])
def test_maps_api_errors(status, tag):
    error = Exception("API request failed")
    setattr(error, "status_code", status)
    mapped = ExaClient._map_error(error)
    assert isinstance(mapped, ExaClientError)
    assert mapped.status_code == status
    assert mapped.tag == tag


def test_timeout_and_network_errors():
    assert ExaClient._map_error(Exception("timed out")).tag == "TIMEOUT"
    assert ExaClient._map_error(Exception("network connection failed")).tag == "NETWORK_ERROR"
