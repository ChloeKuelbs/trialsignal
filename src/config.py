from dataclasses import dataclass
import os

from dotenv import load_dotenv

load_dotenv()


SOURCE_DOMAINS = {
    "Clinical evidence": [
        "clinicaltrials.gov", "pubmed.ncbi.nlm.nih.gov", "nejm.org",
        "thelancet.com", "jamanetwork.com", "nature.com",
    ],
    "Scientific research": [
        "nature.com", "science.org", "cell.com", "pubmed.ncbi.nlm.nih.gov",
        "pnas.org", "academic.oup.com",
    ],
    "Industry intelligence": [],
}


@dataclass(frozen=True)
class AppConfig:
    exa_api_key: str | None
    timeout_seconds: float = 30.0
    max_results: int = 20

    @classmethod
    def from_environment(cls) -> "AppConfig":
        return cls(exa_api_key=os.getenv("EXA_API_KEY") or None)

    @property
    def api_configured(self) -> bool:
        return bool(self.exa_api_key and self.exa_api_key.strip())
