"""Outputs: running all queries, the filled form, and the IDS."""
from __future__ import annotations

from pathlib import Path

import ifcquery
from fastapi import APIRouter, HTTPException

from ..extractors.ifcq import engine as ifcq_engine
from .deps import SessionDep, attachment
from .models import DataTypes, FilledForm, IdsOut, IdsRequest, ResultRow, Results, RunRequest
from .session import Session

router = APIRouter(prefix="/api")


def _results(session: Session) -> Results:
    with session.lock:
        params = {p.id: p for p in session.mapping.parameters}
    rows = [
        ResultRow(id=r.id, label=params[r.id].label if r.id in params else "",
                  unit=params[r.id].unit if r.id in params else None,
                  text=r.text, status=r.status, message=r.message)
        for r in session.last_rows
    ]
    count = lambda status: sum(1 for r in rows if r.status == status)  # noqa: E731
    return Results(rows=rows, filled=count("ok"), empty=count("empty"), errors=count("error"))


def _filled_form(session: Session) -> bytes:
    if not session.last_rows:
        raise HTTPException(409, "Run all queries first.")
    return session.form.fill(session.template, {r.id: r.text for r in session.last_rows})


@router.post("/run-all")
def run_all(body: RunRequest, session: SessionDep) -> Results:
    source = session.source
    if source is None:
        raise HTTPException(409, "Load an IFC model first.")
    with session.lock:
        queries = [(p.id, p.query) for p in session.mapping.parameters]
    session.decimals = session.workspace.decimals = body.decimals
    session.last_rows = [session.extractor.evaluate(pid, q, source, body.decimals) for pid, q in queries]
    return _results(session)


@router.get("/results")
def results(session: SessionDep) -> Results | None:
    """The latest run, or null before any run."""
    return _results(session) if session.last_rows else None


@router.get("/form/preview")
def form_preview(session: SessionDep) -> FilledForm:
    return FilledForm(xml=_filled_form(session).decode("utf-8"))


@router.get("/form/download")
def form_download(session: SessionDep):
    return attachment(_filled_form(session), session.form.output_name(session.template_name), "application/xml")


# ---- IDS -------------------------------------------------------------------------------------------

@router.post("/ids")
def generate_ids(body: IdsRequest, session: SessionDep) -> IdsOut:
    """Every attribute and property the queries read becomes an IDS requirement."""
    with session.lock:
        queries = session.mapping.queries()
    try:
        data_types = ifcq_engine.parse_data_types(body.data_types)
        result = session.extractor.build_ids(queries, body.title, data_types)
        xml = result.to_string()
    except ifcquery.IfcQueryError as err:
        raise HTTPException(400, f"Query error: {ifcq_engine.describe_error(err)}") from None
    except ValueError as err:
        raise HTTPException(400, str(err)) from None
    session.last_ids = xml
    return IdsOut(xml=xml, warnings=[str(w) for w in result.warnings])


@router.get("/ids/data-types")
def ids_data_types(session: SessionDep) -> DataTypes:
    """Data types from the model, for the properties the queries mention."""
    if session.source is None:
        raise HTTPException(409, "Load an IFC model first.")
    with session.lock:
        used = "\n".join(p.query for p in session.mapping.parameters)
    types = {key: t for key, t in session.source.index.data_types().items() if key.split(".", 1)[1] in used}
    return DataTypes(text="\n".join(f"{k}={v}" for k, v in sorted(types.items())), count=len(types))


@router.get("/ids/download")
def ids_download(session: SessionDep):
    if session.last_ids is None:
        raise HTTPException(409, "Generate the IDS first.")
    return attachment(session.last_ids, f"{Path(session.template_name).stem}.ids", "application/xml")
