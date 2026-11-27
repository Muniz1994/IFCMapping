"""The model and schema, and what the query editor asks: check, complete, evaluate.

Routes are plain ``def``: FastAPI runs them in worker threads, so parsing a model or
evaluating a query never blocks the server.
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, UploadFile

from .deps import SessionDep
from .models import (BatchOut, CompletionOut, CompletionRequest, DiagnosticOut, EvaluateRequest, ModelLoaded,
                     ParameterCheck, QueryText, Reference, RowOut, SchemaChoice, State, completion_out,
                     diagnostic_out, row_out, state_of)

router = APIRouter(prefix="/api")

_RANK = {"info": 1, "warning": 2, "error": 3}


@router.post("/model")
def load_model(file: UploadFile, session: SessionDep) -> ModelLoaded:
    """Open an IFC model. On failure the previous model stays loaded."""
    name = file.filename or "model.ifc"
    data = file.file.read()
    try:
        source = session.extractor.open(data, name)
    except Exception as err:  # ifcopenshell raises various errors for unreadable files
        raise HTTPException(400, f"Could not open the IFC file: {err}") from None
    switched = session.set_source(source)
    objects = sum(source.index.class_counts.values())
    return ModelLoaded(
        message=f"Loaded {name}: {objects:,} objects.",
        schema_message=f"Schema set to {source.schema} to match the model." if switched else None,
        state=state_of(session),
    )


@router.put("/schema")
def set_schema(body: SchemaChoice, session: SessionDep) -> State:
    if body.ifc_schema not in session.schemas:
        raise HTTPException(400, f"unknown schema {body.ifc_schema!r}; known: {', '.join(session.schemas)}")
    session.set_schema(body.ifc_schema)
    return state_of(session)


@router.get("/reference")
def reference(session: SessionDep) -> Reference:
    return Reference(markdown=session.extractor.language_help)


# ---- editor -----------------------------------------------------------------------------------

@router.post("/check")
def check(body: QueryText, session: SessionDep) -> list[DiagnosticOut]:
    return [diagnostic_out(d) for d in session.extractor.check(body.text, session.source)]


@router.post("/complete")
def complete(body: CompletionRequest, session: SessionDep) -> CompletionOut | None:
    return completion_out(session.extractor.complete(body.text, body.pos, session.source))


@router.post("/evaluate")
def evaluate(body: EvaluateRequest, session: SessionDep) -> RowOut:
    source = session.source
    if source is None:
        raise HTTPException(409, "Load an IFC model to run queries.")
    return row_out(session.extractor.evaluate(body.id, body.query, source, session.decimals))


@router.post("/evaluate-batch")
def evaluate_batch(session: SessionDep) -> BatchOut:
    """Check every parameter's query, and evaluate it when a model is loaded."""
    with session.lock:
        queries = [(p.id, p.query) for p in session.mapping.parameters]
    source, extractor, decimals = session.source, session.extractor, session.decimals
    results = []
    for pid, query in queries:
        severities = [d.severity for d in extractor.check(query, source)] if query.strip() else []
        severity = max(severities, key=_RANK.__getitem__, default=None)
        row = row_out(extractor.evaluate(pid, query, source, decimals)) if source is not None else None
        results.append(ParameterCheck(id=pid, severity=severity, row=row))
    return BatchOut(results=results)
