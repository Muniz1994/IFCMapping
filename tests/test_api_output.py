"""API: running all queries, the filled form, and the IDS."""
import pytest

GROSS_AREA = "SUM(IfcSpace -> Qto_SpaceBaseQuantities.GrossFloorArea)"


@pytest.fixture
def loaded(client, model_file):
    with open(model_file, "rb") as fh:
        assert client.post("/api/model", files={"file": ("test.ifc", fh.read())}).status_code == 200
    return client


@pytest.fixture
def queries(session):
    params = session.mapping.parameters
    params[0].query = "FIRST(IfcSite -> PTMU_Licenciamento.SuperficieTotal) / 3"  # 666.666...
    params[1].query = GROSS_AREA
    params[2].query = "IfcSpace -> Name"  # two values: an error
    return params


# ---- run all and the filled form ---------------------------------------------------------------

def test_run_all_needs_a_model(client):
    assert client.post("/api/run-all", json={"decimals": 2}).status_code == 409
    assert client.get("/api/results").json() is None


def test_run_all(loaded, queries):
    results = loaded.post("/api/run-all", json={"decimals": 2}).json()
    rows = {r["id"]: r for r in results["rows"]}
    assert len(rows) == len(queries)
    first = rows[queries[0].id]
    assert first["text"] == "666.67" and first["status"] == "ok"
    assert first["label"] == queries[0].label and first["unit"] == queries[0].unit
    assert rows[queries[2].id]["status"] == "error"
    assert (results["filled"], results["errors"]) == (2, 1)
    assert results["empty"] == len(queries) - 3
    assert loaded.get("/api/results").json() == results  # kept for a page reload


def test_decimals(loaded, queries):
    rows = loaded.post("/api/run-all", json={"decimals": 0}).json()["rows"]
    assert rows[0]["text"] == "667"
    assert loaded.post("/api/run-all", json={"decimals": 7}).status_code == 422


def test_filled_form(loaded, queries):
    assert loaded.get("/api/form/preview").status_code == 409  # before any run
    assert loaded.get("/api/form/download").status_code == 409
    loaded.post("/api/run-all", json={"decimals": 2})
    xml = loaded.get("/api/form/preview").json()["xml"]
    assert f'nome="{queries[1].id}">200.5<' in xml
    download = loaded.get("/api/form/download")
    assert 'filename="EdificacaoEDemolicao_preenchido.xml"' in download.headers["content-disposition"]
    assert download.content.decode("utf-8") == xml


# ---- IDS -------------------------------------------------------------------------------------------

def test_generate_ids(client, session):
    session.mapping.parameters[0].query = 'SUM(IfcSpace[Name != "x"] -> Qto_SpaceBaseQuantities.GrossFloorArea)'
    assert client.get("/api/ids/download").status_code == 409
    ids = client.post("/api/ids", json={
        "title": "INE - Edificação e Demolição",
        "data_types": "Qto_SpaceBaseQuantities.GrossFloorArea=IFCAREAMEASURE",
    }).json()
    assert "IFCAREAMEASURE" in ids["xml"] and "INE - Edificação e Demolição" in ids["xml"]
    assert len(ids["warnings"]) == 1 and "can't be expressed in IDS" in ids["warnings"][0]
    download = client.get("/api/ids/download")
    assert 'filename="EdificacaoEDemolicao.ids"' in download.headers["content-disposition"]
    assert download.content.decode("utf-8") == ids["xml"]


@pytest.mark.parametrize("query, data_types, expected", [
    ("SUM(IfcSpace -> Qto.X", "", "Query error:"),
    (GROSS_AREA, "no equals sign", "expected PSET.PROP=TYPE"),
    ("", "", "no queries defined"),
])
def test_generate_ids_errors(client, session, query, data_types, expected):
    for param in session.mapping.parameters:
        param.query = ""
    session.mapping.parameters[0].query = query
    response = client.post("/api/ids", json={"title": "T", "data_types": data_types})
    assert response.status_code == 400 and expected in response.json()["detail"]


def test_filled_form_keeps_its_namespace_after_an_ids(loaded, queries):
    loaded.post("/api/ids", json={"title": "T"})  # ifctester changes ElementTree's global prefixes
    loaded.post("/api/run-all", json={"decimals": 2})
    xml = loaded.get("/api/form/preview").json()["xml"]
    assert 'xmlns="http://ine.pt/public/xsd/forms"' in xml and "ns0:" not in xml


def test_data_types_from_the_model(client, session, model_file):
    assert client.get("/api/ids/data-types").status_code == 409
    with open(model_file, "rb") as fh:
        client.post("/api/model", files={"file": ("test.ifc", fh.read())})
    session.mapping.parameters[0].query = GROSS_AREA
    types = client.get("/api/ids/data-types").json()
    assert types == {"text": "Qto_SpaceBaseQuantities.GrossFloorArea=IFCAREAMEASURE", "count": 1}
