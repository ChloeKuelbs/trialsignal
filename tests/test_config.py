from src.config import AppConfig


def test_config_handles_missing_key(monkeypatch):
    monkeypatch.delenv("EXA_API_KEY", raising=False)
    config = AppConfig.from_environment()
    assert config.exa_api_key is None
    assert not config.api_configured


def test_config_reads_key(monkeypatch):
    monkeypatch.setenv("EXA_API_KEY", "test-placeholder")
    config = AppConfig.from_environment()
    assert config.exa_api_key == "test-placeholder"
    assert config.api_configured
