"""API: the streamed assistant reply, the conversation log, and proposals (fake API client, no network)."""
import json
from types import SimpleNamespace as NS

import anthropic
import httpx2
import pytest

from tests.test_assistant import FakeClient, message


def stream(client, text: str) -> list[dict]:
    with client.stream("POST", "/api/chat", json={"text": text}) as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        return [json.loads(line[len("data: "):]) for line in response.iter_lines() if line.startswith("data: ")]


@pytest.fixture
def fake(session):
    def use(*replies):
        fake_client = FakeClient(replies)
        session.chat.assistant._client = fake_client
        return fake_client
    return use


def propose(param_id: str, query: str):
    return message(NS(type="tool_use", id="t1", name="propose_query",
                      input={"param_id": param_id, "query": query, "explanation": "Sum of areas"}),
                   stop_reason="tool_use")


def test_streamed_reply_with_tool_activity(client, fake):
    fake(message(NS(type="tool_use", id="t1", name="search_model", input={"pattern": "Area"}), stop_reason="tool_use"),
         message(NS(type="text", text="No model is loaded.")))
    events = stream(client, "  Which areas exist?  ")
    assert [e["type"] for e in events] == ["user", "tool", "text", "done"]
    assert events[0]["text"] == "Which areas exist?"
    assert events[1] == {"type": "tool", "label": "Searching the model", "args": "Area", "is_error": False, "detail": ""}
    assert events[3]["usage"].startswith("in ")

    chat = client.get("/api/chat").json()
    assert chat["busy"] is False and chat["model"]
    assert [e["type"] for e in chat["events"]] == ["user", "tool", "text", "done"]  # replay after a reload


def test_proposal_accept_and_reject(client, fake, session):
    pid_a, pid_b = session.mapping.parameters[0].id, session.mapping.parameters[1].id
    fake(propose(pid_a, "COUNT(IfcSpace)"), message(NS(type="text", text="Proposed.")))
    events = stream(client, "Write the query")
    assert [e["type"] for e in events] == ["user", "proposal", "text", "done"]
    pid = events[1]["pid"]
    proposal = client.get("/api/chat").json()["proposals"][pid]
    assert proposal == {"pid": pid, "param_id": pid_a, "query": "COUNT(IfcSpace)", "explanation": "Sum of areas",
                        "preview": "", "state": "pending"}
    assert events[1]["proposal"] == proposal  # streamed with the event, so the browser can show it at once
    assert session.mapping[pid_a].query == ""  # not applied until accepted

    resolved = client.post(f"/api/proposals/{pid}/resolve", json={"accepted": True},
                           headers={"X-Client-Id": "tab-1"}).json()
    assert resolved["proposal"]["state"] == "accepted" and resolved["dirty"] and resolved["version"] == 1
    assert session.mapping[pid_a].query == "COUNT(IfcSpace)" and session.changed_by == "tab-1"
    replayed = [e for e in client.get("/api/chat").json()["events"] if e["type"] == "proposal"]
    assert replayed[0]["proposal"]["state"] == "accepted"  # the log follows the resolution
    assert client.post(f"/api/proposals/{pid}/resolve", json={"accepted": True}).status_code == 409

    fake(propose(pid_b, "COUNT(IfcWall)"), message(NS(type="text", text="Proposed.")))
    pid = stream(client, "And another")[1]["pid"]
    resolved = client.post(f"/api/proposals/{pid}/resolve", json={"accepted": False}).json()
    assert resolved["proposal"]["state"] == "rejected" and resolved["version"] == 1
    assert session.mapping[pid_b].query == ""
    assert client.post("/api/proposals/nope/resolve", json={"accepted": True}).status_code == 404


def test_reset_keeps_pending_proposals(client, fake, session):
    pid_a = session.mapping.parameters[0].id
    fake(propose(pid_a, "COUNT(IfcSpace)"), message(NS(type="text", text="Proposed.")))
    pid = stream(client, "Write the query")[1]["pid"]
    chat = client.post("/api/chat/reset").json()
    assert chat["events"] == [] and chat["usage"] == "in 0 (cached 0) · out 0"
    assert chat["proposals"][pid]["state"] == "pending"
    assert session.chat.assistant.messages == []


def test_busy(client, session):
    session.chat.busy = True
    assert client.post("/api/chat/reset").status_code == 409
    assert client.post("/api/chat", json={"text": "hi"}).status_code == 409
    session.chat.busy = False
    assert client.post("/api/chat", json={"text": "   "}).status_code == 400


def test_errors_become_events(client, fake, session):
    request = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
    fake(anthropic.APIConnectionError(request=request))
    events = stream(client, "hello")
    assert [e["type"] for e in events] == ["user", "error", "done"]
    assert events[1]["message"] == "Could not reach the Anthropic API."
    assert session.chat.assistant.messages == []  # the failed turn is dropped
    assert client.get("/api/chat").json()["busy"] is False
