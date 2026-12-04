"""Read only this project's local configuration without logging secret values."""

from pathlib import Path

from dotenv import load_dotenv


def load_local_environment(path=None):
    """Existing deployment/process variables take precedence over the local file."""
    target = Path(path) if path is not None else Path(__file__).resolve().parent.parent / '.env'
    return load_dotenv(dotenv_path=target, override=False, encoding='utf-8-sig', interpolate=False)
