"""What IFC data each parameter's query depends on, as a graph for the Dependencies graph tab.

Each query is parsed with IFCQuery and its syntax tree walked:

- every entity in a query chain (``IfcSpace[...]``) belongs to a class group;
- its filter is split at the top-level ``and``, and each part becomes a *condition* node of that
  class (``not`` and ``or`` groups stay whole, so their meaning is kept);
- the paths a query reads (``-> Pset.Prop``) become *value* nodes of the last class in the chain;
- an entity with nothing else to link to (``COUNT(IfcDoor)``, or ``IfcBuilding`` in
  ``IfcBuilding > IfcBuildingStorey[...]``) links to a *class* node;
- consecutive entities (``A > B``) give a *contains* link between their classes;
- links found in a ``let`` definition are labelled with the variable's name.

Node labels are printed from the syntax tree, so the same condition written differently
(``PredefinedType=GFA``, ``PredefinedType = GFA``) is one node.
"""
from __future__ import annotations

import dataclasses
from collections.abc import Iterable
from dataclasses import dataclass, field

import ifcquery
from ifcquery import ast as A

from .extractors.ifcq.completion import literal as _string_or_number, quote
from .mapping import Parameter

NodeKind = str  # "class" | "condition" | "value"


@dataclass(frozen=True)
class Node:
    id: str
    ifc_class: str
    kind: NodeKind
    label: str


@dataclass(frozen=True)
class Link:
    parameter: str
    node: str
    variables: tuple[str, ...] = ()


@dataclass(frozen=True)
class Contains:
    source: str
    target: str


@dataclass(frozen=True)
class ParameterDeps:
    id: str
    error: str | None = None


@dataclass
class DependencyGraph:
    parameters: list[ParameterDeps] = field(default_factory=list)
    groups: list[str] = field(default_factory=list)
    nodes: list[Node] = field(default_factory=list)
    links: list[Link] = field(default_factory=list)
    contains: list[Contains] = field(default_factory=list)


# ---- labels -------------------------------------------------------------------------------------

def path_text(path: A.Path) -> str:
    return quote(path.name) if path.pset is None else f"{quote(path.pset)}.{quote(path.name)}"


def literal_text(lit: A.Literal) -> str:
    if lit.kind == "enum":
        return str(lit.value)
    if lit.kind == "boolean":
        return "true" if lit.value else "false"
    if lit.kind == "number" and isinstance(lit.value, float):
        return f"{lit.value:.15g}"
    return _string_or_number(lit.value)


def condition_text(cond: A.Condition, nested: bool = False) -> str:
    """A filter condition as IFCQuery text, in one canonical spelling."""
    if isinstance(cond, A.Comparison):
        return f"{path_text(cond.path)} {cond.op} {literal_text(cond.literal)}"
    if isinstance(cond, A.InList):
        return f"{path_text(cond.path)} in ({', '.join(literal_text(lit) for lit in cond.literals)})"
    if isinstance(cond, A.Exists):
        return f"exists({path_text(cond.path)})"
    if isinstance(cond, A.Not):
        return f"not ({condition_text(cond.item)})"
    if isinstance(cond, (A.And, A.Or)):
        text = f" {'and' if isinstance(cond, A.And) else 'or'} ".join(condition_text(i, nested=True) for i in cond.items)
        return f"({text})" if nested else text
    raise TypeError(f"unknown condition {type(cond).__name__}")


def condition_parts(cond: A.Condition | None) -> list[A.Condition]:
    """The conditions that each become a node: the top-level ``and`` split, anything else whole."""
    if cond is None:
        return []
    if isinstance(cond, A.And):
        return [part for item in cond.items for part in condition_parts(item)]
    return [cond]


def node_id(ifc_class: str, kind: NodeKind, label: str) -> str:
    return f"{ifc_class}|{kind}|{label}"


# ---- the graph ----------------------------------------------------------------------------------

class _Builder:
    def __init__(self) -> None:
        self.graph = DependencyGraph()
        self._nodes: dict[str, Node] = {}
        self._groups: dict[str, None] = {}
        self._contains: dict[tuple[str, str], None] = {}

    def node(self, ifc_class: str, kind: NodeKind, label: str) -> str:
        self._groups.setdefault(ifc_class, None)
        nid = node_id(ifc_class, kind, label)
        if nid not in self._nodes:
            self._nodes[nid] = Node(nid, ifc_class, kind, label)
        return nid

    def query_nodes(self, query: A.Query) -> list[str]:
        """The nodes one query depends on, in reading order."""
        found: list[str] = []
        last = len(query.chain) - 1
        for i, entity in enumerate(query.chain):
            cls = entity.ifc_class
            self._groups.setdefault(cls, None)
            if i:
                self._contains.setdefault((query.chain[i - 1].ifc_class, cls), None)
            parts = condition_parts(entity.condition)
            found += [self.node(cls, "condition", condition_text(part)) for part in parts]
            if i == last and query.projection:
                found += [self.node(cls, "value", f"-> {path_text(p)}") for p in query.projection]
            elif not parts:
                found.append(self.node(cls, "class", cls))
        return found

    def expr_nodes(self, node: object) -> list[str]:
        """Every node used anywhere inside an expression."""
        if isinstance(node, A.Query):
            return self.query_nodes(node)
        found: list[str] = []
        if dataclasses.is_dataclass(node):
            for f in dataclasses.fields(node):
                value = getattr(node, f.name)
                for item in value if isinstance(value, tuple) else (value,):
                    if dataclasses.is_dataclass(item):
                        found += self.expr_nodes(item)
        return found

    def add_parameter(self, param: Parameter, schema: str) -> None:
        query = (param.query or "").strip()
        if not query:
            self.graph.parameters.append(ParameterDeps(param.id))
            return
        try:
            program = ifcquery.parse(query, schema=schema)
        except ifcquery.IfcQueryError as err:
            self.graph.parameters.append(ParameterDeps(param.id, error=str(err)))
            return
        self.graph.parameters.append(ParameterDeps(param.id))
        variables: dict[str, set[str]] = {}  # node -> let names that use it
        for statement in program.statements:
            names = {statement.name} if isinstance(statement, A.Let) else set()
            for nid in self.expr_nodes(statement.expr):
                variables.setdefault(nid, set()).update(names)
        self.graph.links += [Link(param.id, nid, tuple(sorted(names))) for nid, names in variables.items()]

    def done(self) -> DependencyGraph:
        self.graph.groups = list(self._groups)
        self.graph.nodes = list(self._nodes.values())
        self.graph.contains = [Contains(a, b) for a, b in self._contains]
        return self.graph


def dependency_graph(parameters: Iterable[Parameter], schema: str) -> DependencyGraph:
    """The graph of every parameter's dependencies, in mapping order."""
    builder = _Builder()
    for param in parameters:
        builder.add_parameter(param, schema)
    return builder.done()
