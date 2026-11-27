"""What IFC data the mapping's queries depend on: a graph (parameters linked to conditions and values)
and an inventory (every piece of IFC data, by class and category), from one walk of each query.

Each query is parsed with IFCQuery and its syntax tree walked:

- every entity in a query chain (``IfcSpace[...]``) belongs to a class;
- its filter is split at the top-level ``and``, and each part becomes a *condition* node of that
  class (``not`` and ``or`` groups stay whole, so their meaning is kept);
- the paths a query reads (``-> Pset.Prop``) become *value* nodes of the last class in the chain;
- an entity with nothing else to link to (``COUNT(IfcDoor)``, or ``IfcBuilding`` in
  ``IfcBuilding > IfcBuildingStorey[...]``) links to a *class* node;
- consecutive entities (``A > B``) give a *contains* link between their classes;
- links found in a ``let`` definition are labelled with the variable's name.

Every path is classified from the syntax and the schema's property-set templates only: ``PredefinedType``
is a type, other direct attributes are attributes, and ``Set.Name`` is a property or a quantity of a
standard set (one with a template) or a property of a custom set (which might hold quantities; only a
model could tell).

Labels are printed from the syntax tree, so the same condition written differently
(``PredefinedType=GFA``, ``PredefinedType = GFA``) is one node.
"""
from __future__ import annotations

import dataclasses
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from functools import lru_cache

import ifcquery
from ifcquery import ast as A

from .extractors.ifcq.completion import _template_type, _templates, literal as _string_or_number, quote
from .mapping import Parameter

NodeKind = str  # "class" | "condition" | "value"
Category = str  # "type" | "attribute" | "property" | "quantity"

#: Quantity kinds (from template types) and the unit IFCQuery returns them in (SI).
QUANTITY_UNITS = {"length": "m", "area": "m²", "volume": "m³", "weight": "kg", "count": "", "time": "s"}


# ---- classifying paths -------------------------------------------------------------------------------

@dataclass(frozen=True)
class PathInfo:
    category: Category
    set: str | None = None
    set_standard: bool | None = None
    in_standard: bool | None = None  # the name is defined by its standard set's template
    quantity_kind: str | None = None

    @property
    def section(self) -> str:
        return f"set:{self.set}" if self.set else self.category


@lru_cache(maxsize=8)
def standard_sets(schema: str) -> dict[str, tuple[bool, dict[str, str]]]:
    """Every standard property or quantity set of the schema: ``{name: (is_quantity_set, {item: kind})}``.

    ``kind`` is a quantity kind (``area``…) for quantities, or the measure type (``IfcLabel``…)."""
    templates = _templates(schema)
    out: dict[str, tuple[bool, dict[str, str]]] = {}
    for file in getattr(templates, "templates", None) or ():
        for t in file.by_type("IfcPropertySetTemplate"):
            if t.Name not in out:
                items = {p.Name: _template_type(p) for p in t.HasPropertyTemplates or ()}
                out[t.Name] = ((t.TemplateType or "").startswith("QTO_"), items)
    return out


def classify(path: A.Path, schema: str) -> PathInfo:
    """What kind of IFC data a path is, from its syntax and the schema's templates."""
    if path.pset is None:
        return PathInfo("type" if path.name == "PredefinedType" else "attribute")
    standard = standard_sets(schema).get(path.pset)
    if standard is None:
        return PathInfo("property", path.pset, set_standard=False)
    quantity_set, items = standard
    kind = items.get(path.name)
    if kind is None:
        return PathInfo("quantity" if quantity_set else "property", path.pset, True, in_standard=False)
    if kind in QUANTITY_UNITS:
        return PathInfo("quantity", path.pset, True, in_standard=True, quantity_kind=kind)
    return PathInfo("property", path.pset, True, in_standard=True)


# ---- labels -------------------------------------------------------------------------------------

def path_text(path: A.Path, omit_set: str | None = None) -> str:
    if path.pset is None or path.pset == omit_set:
        return quote(path.name)
    return f"{quote(path.pset)}.{quote(path.name)}"


def literal_text(lit: A.Literal) -> str:
    if lit.kind == "enum":
        return str(lit.value)
    if lit.kind == "boolean":
        return "true" if lit.value else "false"
    if lit.kind == "number" and isinstance(lit.value, float):
        return f"{lit.value:.15g}"
    return _string_or_number(lit.value)


def condition_text(cond: A.Condition, nested: bool = False, omit_set: str | None = None) -> str:
    """A filter condition as IFCQuery text, in one canonical spelling (optionally without a set name)."""
    if isinstance(cond, A.Comparison):
        return f"{path_text(cond.path, omit_set)} {cond.op} {literal_text(cond.literal)}"
    if isinstance(cond, A.InList):
        return f"{path_text(cond.path, omit_set)} in ({', '.join(literal_text(lit) for lit in cond.literals)})"
    if isinstance(cond, A.Exists):
        return f"exists({path_text(cond.path, omit_set)})"
    if isinstance(cond, A.Not):
        return f"not ({condition_text(cond.item, omit_set=omit_set)})"
    if isinstance(cond, (A.And, A.Or)):
        op = " and " if isinstance(cond, A.And) else " or "
        text = op.join(condition_text(i, nested=True, omit_set=omit_set) for i in cond.items)
        return f"({text})" if nested else text
    raise TypeError(f"unknown condition {type(cond).__name__}")


def condition_parts(cond: A.Condition | None) -> list[A.Condition]:
    """The conditions that each become a node: the top-level ``and`` split, anything else whole."""
    if cond is None:
        return []
    if isinstance(cond, A.And):
        return [part for item in cond.items for part in condition_parts(item)]
    return [cond]


@dataclass(frozen=True)
class Tested:
    """One path a condition tests, with the comparison (``op`` None for ``exists``)."""

    path: A.Path
    op: str | None
    literal: A.Literal | None
    negated: bool


def tested(cond: A.Condition, negated: bool = False) -> Iterator[Tested]:
    """Every path a condition tests, ``in`` lists expanded, with whether it sits under ``not``."""
    if isinstance(cond, A.Comparison):
        yield Tested(cond.path, cond.op, cond.literal, negated)
    elif isinstance(cond, A.InList):
        for lit in cond.literals:
            yield Tested(cond.path, "=", lit, negated)
    elif isinstance(cond, A.Exists):
        yield Tested(cond.path, None, None, negated)
    elif isinstance(cond, A.Not):
        yield from tested(cond.item, not negated)
    elif isinstance(cond, (A.And, A.Or)):
        for item in cond.items:
            yield from tested(item, negated)


def node_id(ifc_class: str, kind: NodeKind, label: str) -> str:
    return f"{ifc_class}|{kind}|{label}"


# ---- the graph ----------------------------------------------------------------------------------

@dataclass(frozen=True)
class Node:
    id: str
    ifc_class: str
    kind: NodeKind
    label: str
    section: str = "class"            # "class", "type", "attribute", "set:<name>" or "combined"
    short_label: str = ""             # the label without the set name, inside a set's section
    set_standard: bool | None = None  # for a set's section
    categories: tuple[Category, ...] = ()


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


# ---- the inventory ------------------------------------------------------------------------------

@dataclass
class Usage:
    parameter: str
    role: str  # "filter" | "read"
    node: str  # the graph node the path appears in


@dataclass
class ValueUse:
    op: str | None          # None for exists
    value: str | None       # the literal as IFCQuery text
    literal_kind: str | None  # "enum" | "string" | "number" | "boolean"
    negated: bool
    parameters: list[str] = field(default_factory=list)


@dataclass
class Item:
    id: str
    name: str
    info: PathInfo
    usages: list[Usage] = field(default_factory=list)
    values: list[ValueUse] = field(default_factory=list)


@dataclass
class ClassUse:
    ifc_class: str
    parameters: list[str] = field(default_factory=list)
    contains: list[str] = field(default_factory=list)
    items: list[Item] = field(default_factory=list)


@dataclass
class Inventory:
    classes: list[ClassUse] = field(default_factory=list)


def _add_once(values: list, value) -> None:
    if value not in values:
        values.append(value)


# ---- the walk -------------------------------------------------------------------------------------

class _Builder:
    def __init__(self, schema: str) -> None:
        self.schema = schema
        self.graph = DependencyGraph()
        self._nodes: dict[str, Node] = {}
        self._groups: dict[str, None] = {}
        self._contains: dict[tuple[str, str], None] = {}
        self._classes: dict[str, ClassUse] = {}
        self._items: dict[str, Item] = {}

    # nodes

    def _node(self, ifc_class: str, kind: NodeKind, label: str, **extra) -> str:
        self._groups.setdefault(ifc_class, None)
        nid = node_id(ifc_class, kind, label)
        if nid not in self._nodes:
            self._nodes[nid] = Node(nid, ifc_class, kind, label, **extra)
        return nid

    def _condition_node(self, ifc_class: str, part: A.Condition) -> str:
        infos = [classify(t.path, self.schema) for t in tested(part)]
        sections = {i.section for i in infos}
        section = sections.pop() if len(sections) == 1 else "combined"
        one_set = infos[0].set if section.startswith("set:") else None
        label = condition_text(part)
        return self._node(
            ifc_class, "condition", label, section=section,
            short_label=condition_text(part, omit_set=one_set) if one_set else label,
            set_standard=infos[0].set_standard if one_set else None,
            categories=tuple(sorted({i.category for i in infos})))

    def _value_node(self, ifc_class: str, path: A.Path) -> str:
        info = classify(path, self.schema)
        return self._node(
            ifc_class, "value", f"-> {path_text(path)}", section=info.section,
            short_label=f"-> {path_text(path, omit_set=info.set)}", set_standard=info.set_standard,
            categories=(info.category,))

    # inventory

    def _class_use(self, ifc_class: str) -> ClassUse:
        return self._classes.setdefault(ifc_class, ClassUse(ifc_class))

    def _item(self, ifc_class: str, path: A.Path) -> Item:
        iid = f"{ifc_class}|{path.pset or ''}|{path.name}"
        item = self._items.get(iid)
        if item is None:
            item = self._items[iid] = Item(iid, path.name, classify(path, self.schema))
            self._class_use(ifc_class).items.append(item)
        return item

    def _use(self, ifc_class: str, path: A.Path, param: str, role: str, nid: str) -> Item:
        item = self._item(ifc_class, path)
        usage = Usage(param, role, nid)
        if usage not in item.usages:
            item.usages.append(usage)
        return item

    def _use_tested(self, ifc_class: str, t: Tested, param: str, nid: str) -> None:
        item = self._use(ifc_class, t.path, param, "filter", nid)
        value = literal_text(t.literal) if t.literal is not None else None
        kind = t.literal.kind if t.literal is not None else None
        for v in item.values:
            if (v.op, v.value, v.literal_kind, v.negated) == (t.op, value, kind, t.negated):
                _add_once(v.parameters, param)
                return
        item.values.append(ValueUse(t.op, value, kind, t.negated, [param]))

    # queries

    def query_nodes(self, query: A.Query, param: str) -> list[str]:
        """The nodes one query depends on, in reading order; records the inventory on the way."""
        found: list[str] = []
        last = len(query.chain) - 1
        for i, entity in enumerate(query.chain):
            cls = entity.ifc_class
            self._groups.setdefault(cls, None)
            use = self._class_use(cls)
            _add_once(use.parameters, param)
            if i:
                prev = query.chain[i - 1].ifc_class
                self._contains.setdefault((prev, cls), None)
                _add_once(self._class_use(prev).contains, cls)
            parts = condition_parts(entity.condition)
            for part in parts:
                nid = self._condition_node(cls, part)
                found.append(nid)
                for t in tested(part):
                    self._use_tested(cls, t, param, nid)
            if i == last and query.projection:
                for path in query.projection:
                    nid = self._value_node(cls, path)
                    found.append(nid)
                    self._use(cls, path, param, "read", nid)
            elif not parts:
                found.append(self._node(cls, "class", cls, section="class"))
        return found

    def expr_nodes(self, node: object, param: str) -> list[str]:
        """Every node used anywhere inside an expression."""
        if isinstance(node, A.Query):
            return self.query_nodes(node, param)
        found: list[str] = []
        if dataclasses.is_dataclass(node):
            for f in dataclasses.fields(node):
                value = getattr(node, f.name)
                for item in value if isinstance(value, tuple) else (value,):
                    if dataclasses.is_dataclass(item):
                        found += self.expr_nodes(item, param)
        return found

    def add_parameter(self, param: Parameter) -> None:
        query = (param.query or "").strip()
        if not query:
            self.graph.parameters.append(ParameterDeps(param.id))
            return
        try:
            program = ifcquery.parse(query, schema=self.schema)
        except ifcquery.IfcQueryError as err:
            self.graph.parameters.append(ParameterDeps(param.id, error=str(err)))
            return
        self.graph.parameters.append(ParameterDeps(param.id))
        variables: dict[str, set[str]] = {}  # node -> let names that use it
        for statement in program.statements:
            names = {statement.name} if isinstance(statement, A.Let) else set()
            for nid in self.expr_nodes(statement.expr, param.id):
                variables.setdefault(nid, set()).update(names)
        self.graph.links += [Link(param.id, nid, tuple(sorted(names))) for nid, names in variables.items()]

    def done(self) -> tuple[DependencyGraph, Inventory]:
        self.graph.groups = list(self._groups)
        self.graph.nodes = list(self._nodes.values())
        self.graph.contains = [Contains(a, b) for a, b in self._contains]
        return self.graph, Inventory(list(self._classes.values()))


def analyse(parameters: Iterable[Parameter], schema: str) -> tuple[DependencyGraph, Inventory]:
    """The dependency graph and the inventory of every parameter, in mapping order."""
    builder = _Builder(schema)
    for param in parameters:
        builder.add_parameter(param)
    return builder.done()


def dependency_graph(parameters: Iterable[Parameter], schema: str) -> DependencyGraph:
    return analyse(parameters, schema)[0]


def inventory(parameters: Iterable[Parameter], schema: str) -> Inventory:
    return analyse(parameters, schema)[1]
