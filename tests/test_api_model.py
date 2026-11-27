"""API: loading a model, the schema, and the query editor's check / complete / evaluate."""
import pytest


def upload(client, model_file):
    with open(model_file, "rb") as fh:
        return client.post("/api/model", files={"file": ("test.ifc", fh.read())})


@pytest.fixture
def loaded(client, model_file):
    assert upload(client, model_file).status_code == 200
    return client


# ---- model and schema --------------------------------------------------------------------------

def test_load_model(client, model_file):
    done = upload(client, model_file).json()
    assert done["message"].startswith("Loaded test.ifc: ") and done["message"].endswith(" objects.")
    assert done["schema_message"] is None  # IFC4 model, IFC4 selected
    model = done["state"]["model"]
    assert model["name"] == "test.ifc" and model["ifc_schema"] == "IFC4" and model["objects"] > 0


def test_schema_follows_the_model(client, session, model_file):
    session.extractor.schema = "IFC2X3"
    session.schemas[:] = ["IFC2X3"]
    done = upload(client, model_file).json()
    assert done["schema_message"] == "Schema set to IFC4 to match the model."
    assert done["state"]["ifc_schema"] == "IFC4" and done["state"]["ifc_schemas"] == ["IFC2X3", "IFC4"]


def test_invalid_model_keeps_the_previous_one(loaded):
    response = loaded.post("/api/model", files={"file": ("bad.ifc", b"this is not IFC")})
    assert response.status_code == 400 and response.json()["detail"].startswith("Could not open the IFC file")
    assert loaded.get("/api/state").json()["model"]["name"] == "test.ifc"


def test_set_schema(client):
    assert client.put("/api/schema", json={"ifc_schema": "IFC2X3"}).json()["ifc_schema"] == "IFC2X3"
    assert client.put("/api/schema", json={"ifc_schema": "IFC9"}).status_code == 400


def test_reference(client):
    assert "IfcSpace" in client.get("/api/reference").json()["markdown"]


# ---- editor ------------------------------------------------------------------------------------

def test_check(client):
    assert client.post("/api/check", json={"text": "COUNT(IfcSpace)"}).json() == []
    [diag] = client.post("/api/check", json={"text": 'IfcSpace[name = "x"]'}).json()
    assert set(diag) == {"from", "to", "message", "severity"}
    assert diag["severity"] == "error" and 'IfcSpace[name = "x"]'[diag["from"]:diag["to"]] == "name"


def test_check_is_model_aware(loaded):
    diags = loaded.post("/api/check", json={"text": "IfcSpace -> Pset_Nowhere.Area"}).json()
    assert any(d["severity"] == "warning" for d in diags)


def test_complete(loaded):
    text = "IfcSpace -> "
    result = loaded.post("/api/complete", json={"text": text, "pos": len(text)}).json()
    assert result["from"] == len(text)
    labels = {o["label"]: o for o in result["options"]}
    assert labels["Qto_SpaceBaseQuantities."]["retrigger"] is True  # the "." opens the property list
    assert labels["Name"]["retrigger"] is False


def test_evaluate(client, model_file):
    body = {"id": "P1", "query": "SUM(IfcSpace -> Qto_SpaceBaseQuantities.GrossFloorArea)"}
    assert client.post("/api/evaluate", json=body).status_code == 409
    upload(client, model_file)
    assert client.post("/api/evaluate", json=body).json() == {"id": "P1", "text": "200.5", "status": "ok", "message": ""}
    error = client.post("/api/evaluate", json={"id": "P1", "query": "IfcSpace -> Name"}).json()
    assert error["status"] == "error" and "wrap it in SUM" in error["message"]


def test_evaluate_batch(client, session, model_file):
    params = session.mapping.parameters
    params[0].query = "COUNT(IfcSpace)"
    params[1].query = 'IfcSpace[name = "x"]'
    batch = client.post("/api/evaluate-batch").json()["results"]
    assert len(batch) == len(params)
    assert batch[0] == {"id": params[0].id, "severity": None, "row": None}  # no model yet
    assert batch[1]["severity"] == "error"

    upload(client, model_file)
    batch = client.post("/api/evaluate-batch").json()["results"]
    assert batch[0]["row"] == {"id": params[0].id, "text": "2", "status": "ok", "message": ""}
    assert batch[2]["row"]["status"] == "empty"
