import json
import threading
import time
from unittest.mock import Mock, patch

import pytest

from src.enrichment import structured, validate_fields
from src.exa_client import ExaClient
from src.models import SearchConfig, SourceResult


def config():
    return SearchConfig(query="obesity alternatives", therapeutic_area="Obesity", source_type="Clinical evidence", num_results=10, include_domains=["thelancet.com"])


def mock_response(names, *, fail=None):
    lock = threading.Lock()
    activity = {"active": 0, "peak": 0}
    def search(query, **kwargs):
        assert kwargs["contents"]["text"]["max_characters"] == 24000
        assert kwargs["include_domains"] == ["thelancet.com"]
        assert len(kwargs["output_schema"]["properties"]) <= 10
        if query == "obesity alternatives":
            return {"results": [{"url": "https://thelancet.com/discovery", "text": " ".join(names)}], "output": {"content": json.dumps({"candidates": names + [names[0], "Invented"]})}, "costDollars": {"total": 0.01}}
        name = query.split(":")[0]
        with lock:
            activity["active"] += 1
            activity["peak"] = max(activity["peak"], activity["active"])
        time.sleep(0.01)
        with lock:
            activity["active"] -= 1
        if fail == name:
            raise TimeoutError("timed out")
        passage = f"{name} was evaluated in a Phase 2 trial."
        url = f"https://thelancet.com/{name}"
        return {"results": [{"url": url, "title": name, "text": passage}], "output": {"content": {"phase": passage, "efficacy": "Fabricated weight loss"}, "grounding": [{"field": "phase", "citations": [{"url": url}]}]}, "costDollars": {"total": 0.02}}
    return search, activity


def run(names=("eloralintide",), **kwargs):
    exa = Mock()
    search, activity = mock_response(list(names), fail=kwargs.pop("fail", None))
    exa.search.side_effect = search
    events = []
    with patch("src.exa_client.Exa", return_value=exa):
        result = ExaClient("test").orchestrated_search(config(), progress=events.append, **kwargs)
    return result, exa, events, activity


def test_top_five_parallel_enrichment_tracks_entire_pipeline():
    result, exa, events, activity = run(("eloralintide", "CandidateB", "CandidateC", "CandidateD", "CandidateE", "CandidateF"))
    rows = result.output["content"]["competitive_landscape"]
    assert len(rows) == 5
    assert rows[0]["fields"]["phase"]["status"] == "supported"
    assert rows[0]["fields"]["efficacy"]["status"] == "not_retrieved"
    assert exa.search.call_count == result.usage["request_count"] == 6
    assert result.aggregate_cost == pytest.approx(0.11)
    assert result.usage["cost_complete"]
    assert 1 < activity["peak"] <= 2
    assert result.end_to_end_ms >= 30
    assert events[0]["stage"] == "discovery"
    assert events[-1]["stage"] == "complete"
    assert len(result.output["grounding"]) == 10


def test_failure_preserves_candidates_and_partial_cost():
    result, _, _, _ = run(("eloralintide", "CandidateB"), fail="CandidateB")
    assert len(result.output["content"]["competitive_landscape"]) == 2
    assert result.usage["request_count"] == 3
    assert result.usage["failed_requests"] == 1
    assert not result.usage["cost_complete"]
    assert result.subsearches[-1].latency_ms > 0
    assert result.warnings


def test_budget_prevents_dispatch_and_never_invents_candidates():
    result, exa, _, _ = run(("eloralintide", "CandidateB"), budget_dollars=0.03)
    assert exa.search.call_count == 1
    assert len(result.output["content"]["competitive_landscape"]) == 2
    assert all(row["phase"] == "Not retrieved" for row in result.output["content"]["competitive_landscape"])
    assert result.warnings[0]["code"] == "BUDGET_LIMIT"


def test_phase_in_full_text_survives_missing_structured_output():
    source = SourceResult(url="https://thelancet.com/paper", title="Results", highlights=["A randomized trial"], text="Eloralintide was assessed in a Phase 2 trial. Safety results for eloralintide were not reported.")
    fields = validate_fields("eloralintide", {}, [], [source])
    assert "Phase 2" in fields["phase"]["value"]
    assert fields["phase"]["citations"][0]["url"] == source.url
    quote = "Safety results for eloralintide were not reported."
    grounded = [{"field": "content.safety", "citations": [{"url": source.url}]}]
    assert validate_fields("eloralintide", {"safety": quote}, grounded, [source])["safety"]["status"] == "not_reported"
    assert validate_fields("eloralintide", {"safety": "Not reported"}, grounded, [source])["safety"]["status"] == "not_reported"
    assert validate_fields("eloralintide", {"safety": "Not reported"}, grounded, [SourceResult(url=source.url, text="Eloralintide Phase 2 trial.")])["safety"]["status"] == "not_retrieved"


def test_unretrieved_citations_and_other_candidate_evidence_rejected():
    source = SourceResult(url="https://example.com", text="Otherdrug achieved 20% weight loss.")
    fields = validate_fields("eloralintide", {"efficacy": source.text}, [{"field": "efficacy", "citations": [{"url": source.url}]}], [source])
    assert fields["efficacy"]["value"] is None
    fields = validate_fields("Otherdrug", {"efficacy": source.text}, [{"field": "efficacy", "citations": [{"url": "https://unretrieved.com"}]}], [source])
    assert fields["efficacy"]["citations"][0]["url"] == source.url
    assert fields["efficacy"]["validation"] == "explicit_candidate_field_passage"


def test_parser_handles_search_agent_json_and_malformed_content():
    assert structured({"output": {"content": '{"phase": "Phase 2"}'}})[0]["phase"] == "Phase 2"
    assert structured({"output": {"structured": {"phase": "Phase 2"}}})[0]["phase"] == "Phase 2"
    assert structured({"output": {"content": "invalid json"}})[0] == {}


def test_paraphrased_native_output_recovers_exact_source_without_accepting_claim():
    source = SourceResult(url="https://example.com", text="Eloralintide reduced weight by 20.1% at 48 weeks in this Phase 2 trial.")
    fields = validate_fields("eloralintide", {"efficacy": "Eloralintide cured obesity in 100% of participants."}, [{"field": "efficacy", "citations": [{"url": source.url}]}], [source])
    assert fields["efficacy"]["value"] == source.text
    assert "100%" not in fields["efficacy"]["value"]
    assert fields["efficacy"]["validation"] == "field_grounded_source_passage_recovery"


def test_historical_relative_milestones_are_not_relabelled_upcoming():
    source = SourceResult(url="https://example.com", published_date="2024-01-01", text="Eloralintide will enter Phase 3 next month.")
    assert validate_fields("eloralintide", {}, [], [source])["milestones"]["status"] == "not_retrieved"


def test_unreported_cost_retains_reservation_before_later_batches():
    exa = Mock()
    search, _ = mock_response(["eloralintide", "CandidateB", "CandidateC"])
    def costly(query, **kwargs):
        response = search(query, **kwargs)
        if query == "obesity alternatives":
            response["costDollars"] = {"total": 0.08}
        else:
            response.pop("costDollars")
        return response
    exa.search.side_effect = costly
    with patch("src.exa_client.Exa", return_value=exa):
        result = ExaClient("test").orchestrated_search(config(), budget_dollars=0.11)
    assert exa.search.call_count == 2
    assert result.aggregate_cost == 0.08
    assert result.usage["cost_complete"] is False


def test_nonfinite_budget_is_rejected_before_any_request():
    exa = Mock()
    with patch("src.exa_client.Exa", return_value=exa):
        with pytest.raises(ValueError):
            ExaClient("test").orchestrated_search(config(), budget_dollars=float("nan"))
    exa.search.assert_not_called()


def test_candidate_results_are_not_transferred_between_drugs_in_shared_passage():
    source = SourceResult(url="https://example.com/results", text="Lecanemab and donanemab were studied. Lecanemab slowed cognitive decline by 27% versus placebo.")
    fields = validate_fields("Donanemab", {"efficacy": source.text}, [{"field": "efficacy", "citations": [{"url": source.url}]}], [source], ["Lecanemab", "Donanemab"])
    assert fields["efficacy"]["status"] == "not_retrieved"
    fields = validate_fields("Lecanemab", {}, [], [source], ["Lecanemab", "Donanemab"])
    assert "27%" in fields["efficacy"]["value"]


def test_comparator_abbreviation_is_not_cut_from_result_and_planning_is_not_efficacy():
    from src.attribution import source_sentences
    assert "vs. Placebo" in source_sentences("Lecanemab slowed progression by 27% vs. Placebo. Another sentence.")[0]
    source = SourceResult(url="https://example.com/design", text="Eloralintide will evaluate weight loss of 20% in the planned trial.")
    assert validate_fields("Eloralintide", {}, [], [source])["efficacy"]["status"] == "not_retrieved"


def test_native_psp_result_is_not_promoted_into_alzheimer_efficacy():
    source = SourceResult(url="https://example.com/psp", title="Bepranemab in progressive supranuclear palsy", text="Bepranemab reduced free tau by 80.41% in this study.")
    result = validate_fields("Bepranemab", {"efficacy": source.text}, [{"field": "efficacy", "citations": [{"url": source.url}]}], [source], ["Bepranemab"], "Alzheimer treatments")
    assert result["efficacy"]["status"] == "not_retrieved"
