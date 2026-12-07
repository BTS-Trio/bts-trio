"""Load project-local settings before any server module reads environment variables."""

from .config import load_local_environment

load_local_environment()
