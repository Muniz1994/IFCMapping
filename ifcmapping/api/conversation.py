"""The assistant conversation as the browser shows it: a log of events, and the query proposals.

The same events are streamed while a reply is generated and replayed by ``GET /api/chat``
after a page reload. ``Assistant.messages`` stays the API history; this log is only for display.
"""
from __future__ import annotations

import json
import uuid
from typing import Annotated, Literal, Union

from pydantic import BaseModel, Field

from ..assistant import Assistant, Proposal, Workspace
from ..assistant.agent import Usage

TOOL_LABELS = {
    "list_parameters": "Reading the parameter list",
    "get_parameters": "Reading parameters",
    "search_model": "Searching the model",
    "check_query": "Testing a query",
    "propose_query": "Proposing a query",
}


def short_args(args: object) -> str:
    """Tool arguments in a few words: queries left out, long values cut."""
    if not isinstance(args, dict):
        return ""
    parts = []
    for key, value in args.items():
        if key == "query":
            continue
        text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
        parts.append(text if len(text) <= 40 else text[:39] + "…")
    return ", ".join(parts)


# ---- events ---------------------------------------------------------------------------------

class UserEvent(BaseModel):
    type: Literal["user"] = "user"
    text: str


class TextEvent(BaseModel):
    """Reply text; consecutive text events form one Markdown block."""

    type: Literal["text"] = "text"
    text: str


class ToolEvent(BaseModel):
    type: Literal["tool"] = "tool"
    label: str
    args: str
    is_error: bool
    detail: str  # the error, for failed calls


class ProposalOut(BaseModel):
    pid: str
    param_id: str
    query: str
    explanation: str
    preview: str
    state: Literal["pending", "accepted", "rejected"]


class ProposalEvent(BaseModel):
    type: Literal["proposal"] = "proposal"
    pid: str
    proposal: ProposalOut  # the same object as ChatOut.proposals[pid], so its state stays current


class ErrorEvent(BaseModel):
    type: Literal["error"] = "error"
    message: str


class StoppedEvent(BaseModel):
    type: Literal["stopped"] = "stopped"


class DoneEvent(BaseModel):
    """The end of a reply."""

    type: Literal["done"] = "done"
    usage: str


ChatEvent = Annotated[Union[UserEvent, TextEvent, ToolEvent, ProposalEvent, ErrorEvent, StoppedEvent, DoneEvent],
                      Field(discriminator="type")]


class ChatOut(BaseModel):
    model: str
    usage: str
    busy: bool
    events: list[ChatEvent]
    proposals: dict[str, ProposalOut]


# ---- state ----------------------------------------------------------------------------------

class Conversation:
    def __init__(self, workspace: Workspace) -> None:
        self.workspace = workspace
        self.assistant = Assistant(workspace)
        self.events: list[ChatEvent] = []
        self.proposals: dict[str, ProposalOut] = {}
        self._sources: dict[str, Proposal] = {}
        self.busy = False

    def log(self, event: ChatEvent) -> None:
        """Append to the display log, joining consecutive text."""
        last = self.events[-1] if self.events else None
        if isinstance(event, TextEvent) and isinstance(last, TextEvent):
            self.events[-1] = TextEvent(text=last.text + event.text)
        else:
            self.events.append(event)

    def add_proposal(self, proposal: Proposal) -> ProposalOut:
        out = ProposalOut(pid=uuid.uuid4().hex[:12], param_id=proposal.param_id, query=proposal.query,
                          explanation=proposal.explanation, preview=proposal.preview, state="pending")
        self.proposals[out.pid] = out
        self._sources[out.pid] = proposal
        return out

    def resolve(self, pid: str, accepted: bool) -> ProposalOut:
        out = self.proposals[pid]
        out.state = "accepted" if accepted else "rejected"
        source = self._sources.pop(pid, None)
        if source is not None and source in self.workspace.proposals:
            self.workspace.proposals.remove(source)
        return out

    def reset(self) -> None:
        """A new conversation. Proposals still waiting on parameters are kept."""
        self.assistant.reset()
        self.assistant.usage = Usage()
        self.events.clear()
        self.proposals = {pid: p for pid, p in self.proposals.items() if p.state == "pending"}

    def snapshot(self) -> ChatOut:
        return ChatOut(model=self.assistant.model, usage=str(self.assistant.usage), busy=self.busy,
                       events=list(self.events), proposals=dict(self.proposals))
