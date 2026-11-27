"""Run the app:  python -m ifcmapping.api [--port 8080] [--reload]   (then open http://localhost:8080)."""
from __future__ import annotations

import argparse
import os
from pathlib import Path

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[2]


def load_env(path: Path = ROOT / ".env") -> None:
    """Assistant settings (API key, model) from .env. Terminal variables win, and empty values are
    skipped so a blank key doesn't hide an `ant auth login` profile. Call before importing the app,
    which reads them at import time."""
    for key, value in dotenv_values(path).items():
        if value and key not in os.environ:
            os.environ[key] = value


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m ifcmapping.api", description=__doc__)
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument("--host", default="127.0.0.1",
                        help="interface to listen on (default: this computer only; the app has no login)")
    parser.add_argument("--reload", action="store_true", help="restart when Python files change (development)")
    args = parser.parse_args(argv)

    load_env()
    import uvicorn

    print(f"IFCMapping on http://localhost:{args.port}  (Ctrl+C to stop)")
    uvicorn.run("ifcmapping.api.app:default_app", factory=True, host=args.host, port=args.port,
                reload=args.reload, reload_dirs=[str(ROOT / "ifcmapping")] if args.reload else None,
                log_level="warning")


if __name__ == "__main__":
    main()
