"""Shared helpers for the routes: the session, the calling tab, file responses."""
from __future__ import annotations

from typing import Annotated
from urllib.parse import quote

from fastapi import Depends, Header, Request, Response

from .session import Session


def get_session(request: Request) -> Session:
    return request.app.state.session


SessionDep = Annotated[Session, Depends(get_session)]
# Each browser tab sends a random id, so the app can tell changes made in another tab.
ClientId = Annotated[str | None, Header(alias="X-Client-Id")]


def attachment(content: str | bytes, filename: str, media_type: str) -> Response:
    """A file download, with the file name encoded for any characters (RFC 6266)."""
    ascii_name = filename.encode("ascii", "replace").decode().replace("?", "_").replace('"', "_")
    disposition = f'attachment; filename="{ascii_name}"; filename*=UTF-8\'\'{quote(filename)}'
    return Response(content, media_type=media_type, headers={"Content-Disposition": disposition})
