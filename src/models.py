from datetime import datetime, UTC
from typing import Any

from pydantic import BaseModel, Field, HttpUrl


class SourceResult(BaseModel):
    title: str = "Untitled source"
    url: str
    published_date: str | None = None
    author: str | None = None
    highlights: list[str] = Field(default_factory=list)
    text: str | None = None
    summary: str | None = None
    evidence_type: str = "Unclassified public evidence"


class SubSearchDiagnostic(BaseModel):
    status: str = "completed"
    error_tag: str | None = None
    label: str
    query: str
    latency_ms: float
    source_count: int
    estimated_cost: float | None = None
    request_id: str | None = None


class SearchConfig(BaseModel):
    query: str
    therapeutic_area: str
    source_type: str
    include_domains: list[str] = Field(default_factory=list)
    start_published_date: str | None = None
    end_published_date: str | None = None
    num_results: int
    search_type: str = "auto"


class ResearchResult(BaseModel):
    question: str
    config: SearchConfig
    sources: list[SourceResult]
    key_findings: list[dict[str, Any]] = Field(default_factory=list)
    competitive_landscape: list[dict[str, Any]] = Field(default_factory=list)
    request_id: str | None = None
    search_time_ms: float | None = None
    end_to_end_ms: float | None = None
    estimated_cost: float | None = None
    output: Any | None = None
    warnings: list[dict[str, Any]] = Field(default_factory=list)
    notices: list[dict[str, Any]] = Field(default_factory=list)
    sanitized_request: dict[str, Any] = Field(default_factory=dict)
    subsearches: list[SubSearchDiagnostic] = Field(default_factory=list)
    unique_source_count: int = 0
    duplicate_source_count: int = 0
    aggregate_cost: float | None = None
    usage: dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
