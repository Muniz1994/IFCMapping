"""The assistant: a reply streamed as server-sent events, the conversation log, and proposals.

``POST /api/chat`` answers with ``text/event-stream``; each event is ``data: <json>``
with one of the ``ChatEvent`` shapes. Closing the request (the Stop button) cancels
the reply, and the assistant drops the unfinished turn from its history.
"""
from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..assistant import AssistantError, Proposal
from .conversation import (TOOL_LABELS, ChatEvent, ChatOut, DoneEvent, ErrorEvent, ProposalEvent, ProposalOut,
                           StoppedEvent, TextEvent, ToolEvent, UserEvent, short_args)
from .deps import ClientId, SessionDep

router = APIRouter(prefix="/api")


class ChatMessage(BaseModel):
    text: str


class Resolution(BaseModel):
    accepted: bool


class Resolved(BaseModel):
    proposal: ProposalOut
    version: int
    dirty: bool


@router.get("/chat")
def get_chat(session: SessionDep) -> ChatOut:
    return session.chat.snapshot()


@router.post("/chat/reset")
def reset_chat(session: SessionDep) -> ChatOut:
    if session.chat.busy:
        raise HTTPException(409, "Wait for the reply to finish, or stop it.")
    session.chat.reset()
    return session.chat.snapshot()


@router.post("/chat", response_class=StreamingResponse,
             responses={200: {"content": {"text/event-stream": {}}, "description": "ChatEvent stream"}})
async def chat(body: ChatMessage, session: SessionDep) -> StreamingResponse:
    conversation = session.chat
    text = body.text.strip()
    if not text:
        raise HTTPException(400, "The message is empty.")
    if conversation.busy:
        raise HTTPException(409, "A reply is already in progress.")
    conversation.busy = True
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[ChatEvent | None] = asyncio.Queue()

    def emit(event: ChatEvent) -> None:
        conversation.log(event)
        queue.put_nowait(event)

    def proposed(proposal: Proposal) -> None:  # called by the propose_query tool, in a worker thread
        def add() -> None:
            out = conversation.add_proposal(proposal)
            emit(ProposalEvent(pid=out.pid, proposal=out))
        loop.call_soon_threadsafe(add)

    def on_text(delta: str) -> None:
        emit(TextEvent(text=delta))

    def on_tool(name: str, args: dict, result: str, is_error: bool) -> None:
        if name == "propose_query" and not is_error:
            return  # the proposal is the record
        emit(ToolEvent(label=TOOL_LABELS.get(name, name), args=short_args(args), is_error=is_error,
                       detail=result if is_error else ""))

    async def reply() -> None:
        try:
            await conversation.assistant.send(text, on_text=on_text, on_tool=on_tool)
        except AssistantError as err:
            emit(ErrorEvent(message=str(err)))
        except asyncio.CancelledError:
            emit(StoppedEvent())
        except Exception as err:  # keep the conversation usable
            emit(ErrorEvent(message=f"Unexpected error: {err}"))
        finally:
            conversation.busy = False
            emit(DoneEvent(usage=str(conversation.assistant.usage)))
            queue.put_nowait(None)

    session.workspace.on_proposal = proposed
    emit(UserEvent(text=text))
    task = asyncio.create_task(reply())

    async def stream():
        try:
            while (event := await queue.get()) is not None:
                yield f"data: {event.model_dump_json()}\n\n"
        finally:
            if not task.done():  # the browser closed the request: stop the reply
                task.cancel()

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.post("/proposals/{pid}/resolve")
def resolve_proposal(pid: str, body: Resolution, session: SessionDep, client: ClientId = None) -> Resolved:
    """Accept (set the parameter's query) or reject a proposal."""
    conversation = session.chat
    with session.lock:
        proposal = conversation.proposals.get(pid)
        if proposal is None:
            raise HTTPException(404, f"no proposal {pid!r}")
        if proposal.state != "pending":
            raise HTTPException(409, f"the proposal was already {proposal.state}")
        if body.accepted:
            param = session.mapping.get(proposal.param_id)
            if param is None:
                raise HTTPException(409, f"parameter {proposal.param_id} no longer exists")
            if param.query != proposal.query:
                param.query = proposal.query
                session.changed(client)
        resolved = conversation.resolve(pid, body.accepted)
        return Resolved(proposal=resolved, version=session.version, dirty=session.dirty)
