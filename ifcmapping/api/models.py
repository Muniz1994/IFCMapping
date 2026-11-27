"""Request and response bodies of the API (also the source of the frontend's TypeScript types)."""
from __future__ import annotations

from dataclasses import asdict
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from ..extractors import CompletionResult, Diagnostic, Row
from ..mapping import Parameter
from .session import Session


class ParameterOut(BaseModel):
    id: str
    label: str
    unit: str | None
    query: str
    notes: str


class FormInfo(BaseModel):
    key: str
    name: str
    template_suffix: str


class ModelInfo(BaseModel):
    name: str
    ifc_schema: str
    objects: int


class State(BaseModel):
    session_id: str
    version: int
    changed_by: str | None
    dirty: bool
    startup_message: str
    form: FormInfo
    template_name: str
    ifc_schema: str
    ifc_schemas: list[str]
    model: ModelInfo | None
    decimals: int
    parameters: list[ParameterOut]


class Change(BaseModel):
    """The mapping's version and unsaved flag after a small change."""

    version: int
    dirty: bool


class Done(BaseModel):
    """A change that may affect the whole page: a message for the user and the new state."""

    message: str
    state: State


class NewParameter(BaseModel):
    id: str
    label: str = ""
    unit: str | None = None
    notes: str = ""


class ParameterPatch(BaseModel):
    """Only the fields that are sent are changed. An empty unit clears it."""

    query: str | None = None
    label: str | None = None
    unit: str | None = None
    notes: str | None = None


class ModelLoaded(BaseModel):
    message: str
    schema_message: str | None  # set when the schema was switched to match the model
    state: State


class SchemaChoice(BaseModel):
    ifc_schema: str


class Reference(BaseModel):
    markdown: str


# ---- editor ---------------------------------------------------------------------------------

Severity = Literal["error", "warning", "info"]


class DiagnosticOut(BaseModel):
    """A problem at character offsets [from, to) of the query (the shape CodeMirror's linter takes)."""

    model_config = ConfigDict(populate_by_name=True)
    from_: int = Field(alias="from")
    to: int
    message: str
    severity: Severity


class CompletionOption(BaseModel):
    label: str
    type: str
    detail: str = ""
    info: str = ""
    boost: int = 0
    retrigger: bool = False


class CompletionOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    from_: int = Field(alias="from")
    options: list[CompletionOption]


class QueryText(BaseModel):
    text: str


class CompletionRequest(BaseModel):
    text: str
    pos: int


class EvaluateRequest(BaseModel):
    id: str
    query: str


class RowOut(BaseModel):
    """The outcome of evaluating one parameter's query."""

    id: str
    text: str
    status: Literal["ok", "empty", "error"]
    message: str


class ParameterCheck(BaseModel):
    id: str
    severity: Severity | None  # most severe diagnostic; None when there are none
    row: RowOut | None         # None when no model is loaded


class BatchOut(BaseModel):
    results: list[ParameterCheck]


# ---- results and IDS ------------------------------------------------------------------------

class RunRequest(BaseModel):
    decimals: int = Field(2, ge=0, le=6)


class ResultRow(BaseModel):
    id: str
    label: str
    unit: str | None
    text: str
    status: Literal["ok", "empty", "error"]
    message: str


class Results(BaseModel):
    """The latest run of all queries."""

    rows: list[ResultRow]
    filled: int
    empty: int
    errors: int


class FilledForm(BaseModel):
    xml: str


class IdsRequest(BaseModel):
    title: str
    data_types: str = ""  # one PSET.PROP=TYPE per line


class IdsOut(BaseModel):
    xml: str
    warnings: list[str]


class DataTypes(BaseModel):
    text: str
    count: int


class DependencyParameter(BaseModel):
    id: str
    error: str | None = None


class DependencyNode(BaseModel):
    id: str
    ifc_class: str
    kind: Literal["class", "condition", "value"]
    label: str
    section: str  # "class", "type", "attribute", "set:<name>" or "combined"
    short_label: str
    set_standard: bool | None
    categories: list[Literal["type", "attribute", "property", "quantity"]]


class DependencyLink(BaseModel):
    parameter: str
    node: str
    variables: list[str]


class DependencyContains(BaseModel):
    source: str
    target: str


class InventoryUsage(BaseModel):
    parameter: str
    role: Literal["filter", "read"]
    node: str


class InventoryValue(BaseModel):
    op: str | None
    value: str | None
    literal_kind: Literal["enum", "string", "number", "boolean"] | None
    negated: bool
    parameters: list[str]


class InventoryItem(BaseModel):
    id: str
    name: str
    category: Literal["type", "attribute", "property", "quantity"]
    set: str | None
    set_standard: bool | None
    in_standard: bool | None
    quantity_kind: str | None
    unit: str | None
    usages: list[InventoryUsage]
    values: list[InventoryValue]


class InventoryClass(BaseModel):
    ifc_class: str
    parameters: list[str]
    contains: list[str]
    items: list[InventoryItem]


class InventoryOut(BaseModel):
    """Every piece of IFC data the mapping's queries use, by class (counts are made by the client)."""

    version: int
    classes: list[InventoryClass]


class DependencyGraphOut(BaseModel):
    """What IFC data each parameter's query depends on (labels and statuses come from the state)."""

    version: int
    parameters: list[DependencyParameter]
    groups: list[str]
    nodes: list[DependencyNode]
    links: list[DependencyLink]
    contains: list[DependencyContains]


def diagnostic_out(d: Diagnostic) -> DiagnosticOut:
    return DiagnosticOut(from_=d.start, to=d.end, message=d.message, severity=d.severity)


def completion_out(result: CompletionResult | None) -> CompletionOut | None:
    if result is None:
        return None
    options = [CompletionOption(label=o.label, type=o.type, detail=o.detail, info=o.info, boost=o.boost,
                                retrigger=o.retrigger) for o in result.options]
    return CompletionOut(from_=result.start, options=options)


def row_out(row: Row) -> RowOut:
    return RowOut(id=row.id, text=row.text, status=row.status, message=row.message)


def parameter_out(param: Parameter) -> ParameterOut:
    return ParameterOut(**asdict(param))


def model_info(session: Session) -> ModelInfo | None:
    source = session.source
    if source is None:
        return None
    return ModelInfo(name=source.name, ifc_schema=source.schema, objects=sum(source.index.class_counts.values()))


def state_of(session: Session) -> State:
    with session.lock:
        return State(
            session_id=session.id,
            version=session.version,
            changed_by=session.changed_by,
            dirty=session.dirty,
            startup_message=session.startup_message,
            form=FormInfo(key=session.form.key, name=session.form.name, template_suffix=session.form.template_suffix),
            template_name=session.template_name,
            ifc_schema=session.extractor.schema,
            ifc_schemas=list(session.schemas),
            model=model_info(session),
            decimals=session.decimals,
            parameters=[parameter_out(p) for p in session.mapping.parameters],
        )


def change_of(session: Session) -> Change:
    return Change(version=session.version, dirty=session.dirty)
