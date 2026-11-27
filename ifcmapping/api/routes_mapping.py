"""The mapping: state, parameters, save, download, open, form template."""
from __future__ import annotations

import json
from dataclasses import replace

from fastapi import APIRouter, HTTPException, UploadFile

from ..dependencies import QUANTITY_UNITS, analyse
from ..forms import get_form
from ..mapping import MappingSet, Parameter
from .deps import ClientId, SessionDep, attachment
from .models import (
    Change, DependencyContains, DependencyGraphOut, DependencyLink, DependencyNode, DependencyParameter, Done,
    InventoryClass, InventoryItem, InventoryOut, InventoryUsage, InventoryValue, NewParameter, ParameterPatch, State,
    change_of, state_of,
)

router = APIRouter(prefix="/api")


@router.get("/state")
def get_state(session: SessionDep) -> State:
    return state_of(session)


@router.post("/parameters")
def add_parameter(body: NewParameter, session: SessionDep, client: ClientId = None) -> Done:
    param = Parameter(body.id.strip(), body.label.strip(), (body.unit or "").strip() or None, notes=body.notes.strip())
    with session.lock:
        try:
            session.mapping.add(param)
        except ValueError as err:
            raise HTTPException(400, str(err)) from None
        session.changed(client)
    return Done(message=f"Added parameter {param.id}", state=state_of(session))


def _analysis(session):
    """The current mapping's graph and inventory, with the mapping version they belong to."""
    with session.lock:
        params = [replace(p) for p in session.mapping.parameters]
        schema, version = session.extractor.schema, session.version
    graph, inventory = analyse(params, schema)
    return graph, inventory, version


@router.get("/dependencies")
def get_dependencies(session: SessionDep) -> DependencyGraphOut:
    """The graph of what IFC data each parameter's query depends on, for the current mapping."""
    graph, _, version = _analysis(session)
    return DependencyGraphOut(
        version=version,
        parameters=[DependencyParameter(id=p.id, error=p.error) for p in graph.parameters],
        groups=graph.groups,
        nodes=[DependencyNode(id=n.id, ifc_class=n.ifc_class, kind=n.kind, label=n.label, section=n.section,
                              short_label=n.short_label, set_standard=n.set_standard, categories=list(n.categories))
               for n in graph.nodes],
        links=[DependencyLink(parameter=link.parameter, node=link.node, variables=list(link.variables)) for link in graph.links],
        contains=[DependencyContains(source=c.source, target=c.target) for c in graph.contains],
    )


@router.get("/inventory")
def get_inventory(session: SessionDep) -> InventoryOut:
    """Every piece of IFC data the mapping's queries use, by class and category."""
    _, inventory, version = _analysis(session)
    return InventoryOut(version=version, classes=[
        InventoryClass(ifc_class=c.ifc_class, parameters=c.parameters, contains=c.contains, items=[
            InventoryItem(
                id=i.id, name=i.name, category=i.info.category, set=i.info.set, set_standard=i.info.set_standard,
                in_standard=i.info.in_standard, quantity_kind=i.info.quantity_kind,
                unit=QUANTITY_UNITS.get(i.info.quantity_kind) if i.info.quantity_kind else None,
                usages=[InventoryUsage(parameter=u.parameter, role=u.role, node=u.node) for u in i.usages],
                values=[InventoryValue(op=v.op, value=v.value, literal_kind=v.literal_kind, negated=v.negated,
                                       parameters=v.parameters) for v in i.values],
            ) for i in c.items])
        for c in inventory.classes])


@router.patch("/parameters/{param_id}")
def update_parameter(param_id: str, body: ParameterPatch, session: SessionDep, client: ClientId = None) -> Change:
    with session.lock:
        param = session.mapping.get(param_id)
        if param is None:
            raise HTTPException(404, f"no parameter {param_id!r}")
        sent = body.model_fields_set
        before = (param.query, param.label, param.unit, param.notes)
        if "query" in sent and body.query is not None:
            param.query = body.query
        if "label" in sent and body.label is not None:
            param.label = body.label.strip()
        if "unit" in sent:
            param.unit = (body.unit or "").strip() or None
        if "notes" in sent and body.notes is not None:
            param.notes = body.notes
        if (param.query, param.label, param.unit, param.notes) != before:
            session.changed(client)
        return change_of(session)


@router.delete("/parameters/{param_id}")
def delete_parameter(param_id: str, session: SessionDep, client: ClientId = None) -> Done:
    with session.lock:
        if session.mapping.get(param_id) is None:
            raise HTTPException(404, f"no parameter {param_id!r}")
        session.mapping.remove(param_id)
        session.changed(client)
    return Done(message=f"Deleted parameter {param_id}", state=state_of(session))


@router.post("/mapping/save")
def save_mapping(session: SessionDep) -> Done:
    with session.lock:
        session.mapping.save(session.paths.mapping)
        session.dirty = False
    return Done(message=f"Saved {session.paths.mapping.name}", state=state_of(session))


@router.get("/mapping/download")
def download_mapping(session: SessionDep):
    with session.lock:
        content = session.mapping.to_json()
    return attachment(content, "mapping.json", "application/json")


@router.post("/mapping/open")
def open_mapping(file: UploadFile, session: SessionDep, client: ClientId = None) -> Done:
    """A mapping file replaces the mapping; a flat {id: query} file only sets matching queries."""
    try:
        data = json.loads(file.file.read().decode("utf-8"))
        incoming = MappingSet.from_dict(data)
        incoming.rename_ids(get_form(incoming.form).legacy_ids)
    except (ValueError, UnicodeDecodeError) as err:
        raise HTTPException(400, f"Invalid file: {err}") from None
    name = file.filename or "file"
    with session.lock:
        if "parameters" in data:
            session.mapping.form, session.mapping.extractor = incoming.form, incoming.extractor
            session.mapping.parameters[:] = incoming.parameters  # same object: the assistant holds it
            session.form = get_form(incoming.form)
            message = f"Opened {name}: {len(incoming.parameters)} parameters."
        else:
            unknown = session.mapping.apply_queries(incoming.queries())
            message = f"Loaded queries from {name}." + (f" Ignored unknown ids: {', '.join(unknown)}" if unknown else "")
        session.changed(client)
    return Done(message=message, state=state_of(session))


@router.post("/template")
def load_template(file: UploadFile, session: SessionDep, client: ClientId = None) -> Done:
    """Add the template's parameters that the mapping lacks; existing queries and notes are kept."""
    data = file.file.read()
    try:
        params = session.form.parameters(data)
    except Exception as err:  # any parse failure of the template
        raise HTTPException(400, f"Could not read the template: {err}") from None
    with session.lock:
        session.template, session.template_name = data, file.filename or session.template_name
        added = session.mapping.merge_parameters(params)
        if added:
            session.changed(client)
    return Done(message=f"Template loaded; {len(added)} new parameters.", state=state_of(session))
