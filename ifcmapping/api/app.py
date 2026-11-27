"""The FastAPI app: the JSON API under /api, and the built frontend (web/dist) at /."""
from __future__ import annotations

import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles

from . import chat, routes_mapping, routes_model, routes_output
from .session import ROOT, Session

DIST = ROOT / "web" / "dist"

NO_BUILD = """<!doctype html><meta charset="utf-8"><title>IFCMapping</title>
<body style="font-family: system-ui, sans-serif; max-width: 40rem; margin: 4rem auto; line-height: 1.5">
<h1>IFCMapping</h1>
<p>The API is running, but the web interface has not been built: <code>web/dist</code> is missing.</p>
<p>Build it with <code>cd web</code>, <code>npm install</code>, <code>npm run build</code>, or, while
developing, open the Vite dev server (<code>npm run dev</code>) instead.</p>
</body>"""


def create_app(session: Session | None = None, dist: Path | None = DIST, warm_up: bool = False) -> FastAPI:
    session = session or Session()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if warm_up:  # load the schema's property set templates for completion, off the request path
            threading.Thread(target=session.extractor.warm_up, name="warm up", daemon=True).start()
        yield

    app = FastAPI(title="IFCMapping", version="1.0", lifespan=lifespan)
    app.state.session = session
    app.include_router(routes_mapping.router)
    app.include_router(routes_model.router)
    app.include_router(routes_output.router)
    app.include_router(chat.router)

    if dist is not None and (dist / "index.html").exists():
        app.mount("/", StaticFiles(directory=dist, html=True), name="web")
    else:
        @app.get("/", response_class=HTMLResponse, include_in_schema=False)
        def no_build() -> str:
            return NO_BUILD

    return app


def default_app() -> FastAPI:
    """The app as `python -m ifcmapping.api` runs it (a factory, so --reload can re-import it)."""
    return create_app(warm_up=True)
