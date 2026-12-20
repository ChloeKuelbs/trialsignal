"""Shared server-side Exa retrieval and per-attempt diagnostics."""
import time
from typing import Any, Callable
from urllib.parse import urlsplit, urlunsplit

from src.models import SearchConfig, SourceResult, SubSearchDiagnostic

def obj(value: Any) -> dict:
    if isinstance(value, dict):
        return value
    if hasattr(value, "model_dump"):
        return value.model_dump()
    return vars(value) if hasattr(value, "__dict__") else {}


def canonical(url: str) -> str:
    parts = urlsplit(url.strip())
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path.rstrip("/"), parts.query, ""))


def parse_sources(response: Any, classify: Callable) -> list[SourceResult]:
    sources = []
    for item in obj(response).get("results", []) or []:
        raw = obj(item)
        if not raw.get("url"):
            continue
        highlights = raw.get("highlights") or []
        if isinstance(highlights, str):
            highlights = [highlights]
        sources.append(SourceResult(
            title=raw.get("title") or "Untitled source", url=raw["url"],
            published_date=raw.get("published_date") or raw.get("publishedDate"),
            author=raw.get("author"), text=raw.get("text"), summary=raw.get("summary"),
            highlights=highlights, evidence_type=classify(raw["url"]),
        ))
    return sources



def retrieve_evidence(client, config: SearchConfig, label: str, query: str, *,
                      output_schema=None, search_type="auto", num_results=4,
                      max_characters=12000, system_prompt=None, timeout=None):
    started = time.perf_counter()
    response, error = None, None
    options = dict(type=search_type, num_results=num_results,
                   include_domains=config.include_domains or None,
                   start_published_date=config.start_published_date,
                   end_published_date=config.end_published_date,
                   contents={"text": {"max_characters": max_characters}, "highlights": True},
                   timeout=timeout or client.timeout_seconds)
    if output_schema is not None:
        options["output_schema"] = output_schema
    if system_prompt:
        options["system_prompt"] = system_prompt
    try:
        response = client.client.search(query, **options)
    except Exception as exc:
        error = client._map_error(exc)
    raw = obj(response)
    cost = raw.get("cost_dollars", raw.get("costDollars"))
    cost = cost if isinstance(cost, (int, float)) else obj(cost).get("total")
    sources = parse_sources(response, client._classify_source)
    diagnostic = SubSearchDiagnostic(
        label=label, query=query, latency_ms=(time.perf_counter()-started)*1000,
        source_count=len(sources), estimated_cost=cost,
        request_id=raw.get("request_id") or raw.get("requestId"),
        status="failed" if error else "completed", error_tag=error.tag if error else None,
    )
    return response, sources, diagnostic
