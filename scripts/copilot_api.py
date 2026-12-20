"""Server-only NDJSON bridge. Never returns credentials or raw provider exceptions."""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.config import AppConfig
from src.copilot import MODEL, TurnLedger, run_copilot


def emit(event):
    print(json.dumps(event), flush=True)


def main():
    ledger = TurnLedger(emit)
    try:
        payload = json.loads(sys.stdin.read())
        if not os.getenv("OPENAI_API_KEY"):
            emit({"type": "usage", "usage": ledger.summary()})
            emit({"error": "Intelligence Copilot needs OPENAI_API_KEY in the server's local .env file. Add it and try again.", "tag": "OPENAI_NOT_CONFIGURED"})
            return
        from openai import OpenAI
        from src.exa_client import ExaClient
        config = AppConfig.from_environment()
        client = OpenAI(api_key=os.environ["OPENAI_API_KEY"], max_retries=0, timeout=18)
        exa = ExaClient(config.exa_api_key, timeout_seconds=12) if config.api_configured else None
        result = run_copilot(payload["workspace"], payload["message"], payload.get("history", []), client, exa, emit,
                             model=os.getenv("OPENAI_MODEL", MODEL), tool_allowance=min(2, max(0, int(payload.get("toolAllowance", 2)))), ledger=ledger)
        emit({"type": "complete", **result})
    except (ValueError, KeyError, TypeError):
        emit({"type": "usage", "usage": ledger.summary()})
        emit({"error": "Copilot configuration or structured response was invalid. Check the documented server configuration and try again.", "tag": "COPILOT_CONFIGURATION"})
    except Exception:
        emit({"type": "usage", "usage": ledger.summary()})
        emit({"error": "Intelligence Copilot could not complete this turn. Previous evidence and conversation are preserved.", "tag": "COPILOT_UNAVAILABLE"})


if __name__ == "__main__":
    main()
