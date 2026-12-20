import time
from typing import Any

from exa_py import Exa

from src.models import ResearchResult, SearchConfig, SourceResult


class ExaClientError(Exception):
    def __init__(self, message: str, status_code: int | None = None, tag: str | None = None):
        super().__init__(message)
        self.status_code = status_code
        self.tag = tag


def _value(obj: Any, name: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def _as_dict(obj: Any) -> dict[str, Any]:
    if obj is None:
        return {}
    if isinstance(obj, dict):
        return obj
    if hasattr(obj, "model_dump"):
        return obj.model_dump()
    if hasattr(obj, "to_dict"):
        return obj.to_dict()
    return vars(obj) if hasattr(obj, "__dict__") else {}


class ExaClient:
    def __init__(self, api_key: str, timeout_seconds: float = 30.0):
        if not api_key:
            raise ExaClientError("Missing Exa API key.")
        self.timeout_seconds = timeout_seconds
        self.client = Exa(api_key=api_key)

    def search(self, config: SearchConfig) -> ResearchResult:
        source_preference = {
            "Clinical evidence": " Prefer peer-reviewed clinical evidence and clinical trial sources.",
            "Scientific research": " Prefer scientific publications and peer-reviewed research sources.",
            "Industry intelligence": " Prefer pharmaceutical company announcements and biotechnology industry sources.",
        }.get(config.source_type, "")
        search_query = f"{config.query}{source_preference}".strip()

        output_schema = {
            "type": "object",
            "properties": {
                "executive_findings": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "claim": {"type": "string"},
                            "evidence_type": {"type": "string"},
                        },
                        "required": ["claim", "evidence_type"],
                    },
                },
                "competitive_landscape": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "candidate": {"type": "string"},
                            "company": {"type": "string"},
                            "mechanism": {"type": "string"},
                            "stage": {"type": "string"},
                            "reported_finding": {"type": "string"},
                        },
                        "required": ["candidate", "company", "mechanism", "stage", "reported_finding"],
                    },
                },
            },
            "required": ["executive_findings", "competitive_landscape"],
        }
        system_prompt = (
            "Produce a source-backed pharmaceutical competitive intelligence brief. "
            "Only include a claim, candidate, company, mechanism, stage, or finding if it is explicitly "
            "supported by the retrieved pages. Never infer missing values or clinical success. Use 'Not reported' "
            "for unavailable fields. Distinguish peer-reviewed evidence, clinical trial registry information, and "
            "company-reported findings in executive_findings.evidence_type. If evidence is insufficient, return an empty array."
        )

        sanitized_request: dict[str, Any] = {
            "query": search_query,
            "objective": "Rank the most relevant pharmaceutical and life sciences sources, then extract only evidence-backed competitive developments and candidates.",
            "type": config.search_type,
            "num_results": config.num_results,
            "start_published_date": config.start_published_date,
            "end_published_date": config.end_published_date,
            "contents": {"highlights": True},
            "system_prompt": "Configured with explicit no-inference and evidence-type rules.",
            "output_schema": "Executive findings and competitive landscape.",
        }
        started = time.perf_counter()
        try:
            response = self.client.search(
                search_query,
                objective="Rank the most relevant pharmaceutical and life sciences sources, then extract only evidence-backed competitive developments and candidates.",
                type=config.search_type,
                num_results=config.num_results,
                start_published_date=config.start_published_date,
                end_published_date=config.end_published_date,
                contents={"highlights": True},
                system_prompt=system_prompt,
                output_schema=output_schema,
                timeout=self.timeout_seconds,
            )
        except Exception as exc:
            raise self._map_error(exc) from exc

        elapsed_ms = (time.perf_counter() - started) * 1000
        raw_results = _value(response, "results", []) or []
        sources = []
        for raw in raw_results:
            if not _value(raw, "url"):
                continue
            highlights = _value(raw, "highlights", []) or []
            if isinstance(highlights, str):
                highlights = [highlights]
            url = str(_value(raw, "url"))
            evidence_type = "Unclassified public evidence"
            host = url.lower()
            if "clinicaltrials.gov" in host:
                evidence_type = "Clinical trial registry"
            elif any(domain in host for domain in ("nejm.org", "thelancet.com", "jamanetwork.com", "nature.com", "science.org", "cell.com", "pubmed.ncbi.nlm.nih.gov", "pnas.org", "academic.oup.com")):
                evidence_type = "Peer-reviewed or scientific evidence"
            elif any(domain in host for domain in (".com", ".net")):
                evidence_type = "Company or industry-reported evidence"

            sources.append(SourceResult(
                title=_value(raw, "title") or "Untitled source",
                url=url,
                published_date=_value(raw, "published_date") or _value(raw, "publishedDate"),
                author=_value(raw, "author"),
                highlights=[str(item) for item in highlights if item],
                text=_value(raw, "text"),
                summary=_value(raw, "summary"),
                evidence_type=evidence_type,
            ))

        cost = _value(response, "cost_dollars") or _value(response, "costDollars")
        cost_dict = _as_dict(cost)
        estimated_cost = cost_dict.get("total")
        if estimated_cost is None and isinstance(cost, (int, float)):
            estimated_cost = float(cost)

        raw_output = _value(response, "output")
        output = _as_dict(raw_output) if raw_output is not None else None
        if output:
            content = output.get("content")
            if isinstance(content, dict):
                output["content"] = content

        return ResearchResult(
            question=config.query,
            config=config,
            sources=sources,
            request_id=_value(response, "request_id") or _value(response, "requestId"),
            search_time_ms=_value(response, "search_time") or _value(response, "searchTime"),
            end_to_end_ms=elapsed_ms,
            estimated_cost=estimated_cost,
            output=output,
            warnings=[_as_dict(item) for item in (_value(response, "warnings", []) or [])],
            notices=[_as_dict(item) for item in (_value(response, "notices", []) or [])],
            sanitized_request=sanitized_request,
        )

    def orchestrated_search(self, config: SearchConfig, progress=None, **limits) -> ResearchResult:
        from src.enrichment import run_pipeline
        return run_pipeline(self, config, progress, **limits)

    @staticmethod
    def _classify_source(url: str) -> str:
        host = url.lower()
        if "clinicaltrials.gov" in host:
            return "Clinical trial registry"
        if any(domain in host for domain in ("nejm.org", "thelancet.com", "jamanetwork.com", "nature.com", "science.org", "cell.com", "pubmed.ncbi.nlm.nih.gov", "pnas.org", "academic.oup.com")):
            return "Peer-reviewed or scientific evidence"
        if any(domain in host for domain in (".com", ".net")):
            return "Company or industry-reported evidence"
        return "Unclassified public evidence"

    @staticmethod
    def _map_error(exc: Exception) -> ExaClientError:
        status_code = getattr(exc, "status_code", None) or getattr(exc, "status", None)
        response = getattr(exc, "response", None)
        if response is not None:
            status_code = status_code or getattr(response, "status_code", None)
        text = str(exc).lower()

        if status_code == 401 or "unauthorized" in text or "invalid api key" in text:
            return ExaClientError("The Exa API key is missing or invalid.", 401, "UNAUTHORIZED")
        if status_code == 402:
            return ExaClientError("The Exa account has insufficient credits or a spending limit was reached.", 402, "PAYMENT_REQUIRED")
        if status_code == 429 or "rate limit" in text:
            return ExaClientError("Exa rate limit reached. Wait briefly and try again.", 429, "RATE_LIMITED")
        if status_code in (408, 504) or "timed out" in text or "timeout" in text:
            return ExaClientError("The Exa request timed out. Try a narrower query or fewer results.", status_code, "TIMEOUT")
        if status_code in (500, 502, 503) or "connection" in text or "network" in text:
            return ExaClientError("Exa is temporarily unavailable or could not be reached.", status_code, "NETWORK_ERROR")
        return ExaClientError("Exa could not complete the search. Please review the query and try again.", status_code)
