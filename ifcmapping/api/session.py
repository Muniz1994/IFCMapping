"""The single, in-memory session of the local app: mapping, model, schema and assistant.

The app is single-user, so one module-level ``Session`` holds everything the browser
shows. It outlives page reloads and lasts until the process stops.
"""
from __future__ import annotations

import threading
import uuid
from dataclasses import dataclass
from pathlib import Path

from ..assistant import Workspace
from ..extractors import Row
from ..extractors.ifcq import SCHEMAS, IfcQueryExtractor, IfcSource
from ..forms import FormAdapter, get_form
from ..mapping import MappingSet
from .conversation import Conversation

ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class Paths:
    """Files the session reads at startup and writes on Save."""

    template: Path = ROOT / "EdificacaoEDemolicao.xml"
    mapping: Path = ROOT / "mapping.json"
    legacy_queries: Path = ROOT / "queries.json"


def initial_mapping(template: bytes, paths: Paths) -> tuple[MappingSet, str]:
    """mapping.json if present; else the template's parameters with queries from a legacy queries.json."""
    if paths.mapping.exists():
        mapping = MappingSet.load(paths.mapping)
        mapping.rename_ids(get_form(mapping.form).legacy_ids)
        return mapping, f"Loaded {paths.mapping.name}"
    form = get_form("ine_xml")
    mapping = MappingSet(form=form.key, parameters=form.parameters(template))
    if paths.legacy_queries.exists():
        queries = MappingSet.from_json(paths.legacy_queries.read_text(encoding="utf-8"))
        queries.rename_ids(form.legacy_ids)
        mapping.apply_queries(queries.queries())
        return mapping, f"Imported queries from {paths.legacy_queries.name}; Save writes {paths.mapping.name}"
    return mapping, f"New mapping from {paths.template.name}"


class Session:
    def __init__(self, paths: Paths | None = None, schema: str = "IFC4") -> None:
        self.paths = paths or Paths()
        self.id = uuid.uuid4().hex  # changes when the app restarts
        # Serialises changes to the mapping (requests run in worker threads, and so do the
        # assistant's tools, which read the mapping).
        self.lock = threading.RLock()
        self.template = self.paths.template.read_bytes()
        self.template_name = self.paths.template.name
        self.mapping, self.startup_message = initial_mapping(self.template, self.paths)
        self.form: FormAdapter = get_form(self.mapping.form)
        self.extractor = IfcQueryExtractor(schema)
        self.schemas: list[str] = list(SCHEMAS)
        self.source: IfcSource | None = None
        self.decimals = 2
        self.dirty = False
        self.version = 0
        self.changed_by: str | None = None  # client id of the browser tab that made the last change
        self.last_rows: list[Row] = []
        self.last_ids: str | None = None  # XML of the latest generated IDS
        # What the assistant's tools see; it shares the mapping object and follows the model.
        self.workspace = Workspace(self.mapping, self.extractor, lock=self.lock)
        self.chat = Conversation(self.workspace)

    def set_source(self, source: IfcSource) -> bool:
        """Use a newly opened model. Returns True when the schema was switched to the model's."""
        with self.lock:
            self.source = source
            self.workspace.source = source
            if source.schema.upper() == self.extractor.schema.upper():
                return False
            if source.schema not in self.schemas:
                self.schemas.append(source.schema)
        self.set_schema(source.schema)
        return True

    def set_schema(self, schema: str, warm_up: bool = True) -> None:
        self.extractor.schema = schema
        if warm_up:  # property set templates for completion, loaded off the request path
            threading.Thread(target=self.extractor.warm_up, name="warm up", daemon=True).start()

    def changed(self, client: str | None = None) -> None:
        """Record a change to the mapping: unsaved, and a new version."""
        self.dirty = True
        self.version += 1
        self.changed_by = client
