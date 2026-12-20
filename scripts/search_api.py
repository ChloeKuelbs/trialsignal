import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.exa_client import ExaClient, ExaClientError
from src.models import SearchConfig
from src.research import build_key_findings


def main() -> None:
    payload = json.loads(sys.stdin.read())
    config = SearchConfig(
        query=payload["question"],
        therapeutic_area=payload.get("therapeuticArea", "Cross-therapeutic"),
        source_type=payload.get("sourceType", "Broad discovery"),
        include_domains=payload.get("includeDomains", []),
        start_published_date=payload.get("startPublishedDate"),
        end_published_date=payload.get("endPublishedDate"),
        num_results=int(payload.get("numResults", 10)),
        search_type=payload.get("searchType", "auto"),
    )
    from src.config import AppConfig

    app_config = AppConfig.from_environment()
    if not app_config.api_configured:
        print(json.dumps({"error": "EXA_API_KEY is not configured. Add it to a local .env file and restart the app.", "tag": "UNAUTHORIZED"}))
        return

    try:
        def progress(event):
            print(json.dumps(event), flush=True)

        result = ExaClient(app_config.exa_api_key, app_config.timeout_seconds).orchestrated_search(
            config, progress=progress,
            budget_dollars=float(os.getenv("RESEARCH_BUDGET_DOLLARS", "0.18")),
            request_reserve=float(os.getenv("RESEARCH_REQUEST_RESERVE_DOLLARS", "0.03")),
        )
        result.key_findings = build_key_findings(result.sources)
        output = result.model_dump(mode="json")
        print(json.dumps({"type": "result", "result": output}), flush=True)
    except ValueError:
        print(json.dumps({"error": "Invalid research configuration.", "tag": "CONFIG_ERROR"}), flush=True)
    except ExaClientError as exc:
        print(json.dumps({"error": str(exc), "tag": exc.tag or "EXA_ERROR", "statusCode": exc.status_code}))


if __name__ == "__main__":
    main()
