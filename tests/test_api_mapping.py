"""API: the mapping state, parameter editing, and mapping and template files."""
import json

from tests.conftest import TEMPLATE

TAB = {"X-Client-Id": "tab-1"}


def ids(state: dict) -> list[str]:
    return [p["id"] for p in state["parameters"]]


def test_state(client):
    state = client.get("/api/state").json()
    assert state["dirty"] is False and state["version"] == 0
    assert state["form"] == {"key": "ine_xml", "name": "INE XML form", "template_suffix": ".xml"}
    assert state["template_name"] == "EdificacaoEDemolicao.xml"
    assert state["ifc_schema"] == "IFC4" and "IFC2X3" in state["ifc_schemas"]
    assert state["model"] is None
    assert state["startup_message"] == "New mapping from EdificacaoEDemolicao.xml"
    first = state["parameters"][0]
    assert set(first) == {"id", "label", "unit", "query", "notes"}


def test_add_parameter(client):
    response = client.post("/api/parameters", json={"id": " NEW1 ", "label": "New", "unit": "", "notes": "n"},
                           headers=TAB)
    assert response.status_code == 200
    state = response.json()["state"]
    assert ids(state)[-1] == "NEW1"
    assert state["parameters"][-1] == {"id": "NEW1", "label": "New", "unit": None, "query": "", "notes": "n"}
    assert state["dirty"] and state["version"] == 1 and state["changed_by"] == "tab-1"


def test_add_parameter_rejects_empty_and_duplicate_ids(client):
    first = ids(client.get("/api/state").json())[0]
    duplicate = client.post("/api/parameters", json={"id": first})
    assert duplicate.status_code == 400 and "already exists" in duplicate.json()["detail"]
    empty = client.post("/api/parameters", json={"id": "  "})
    assert empty.status_code == 400 and "empty" in empty.json()["detail"]
    assert client.get("/api/state").json()["version"] == 0


def test_update_parameter(client, session):
    pid = session.mapping.parameters[0].id
    change = client.patch(f"/api/parameters/{pid}", json={"query": "COUNT(IfcSpace)", "unit": "m3"}).json()
    assert change == {"version": 1, "dirty": True}
    param = session.mapping[pid]
    assert param.query == "COUNT(IfcSpace)" and param.unit == "m3"
    # An empty unit clears it; fields not sent are kept.
    client.patch(f"/api/parameters/{pid}", json={"unit": "", "notes": "see drawing"})
    assert param.unit is None and param.query == "COUNT(IfcSpace)" and param.notes == "see drawing"
    # Sending the same values is not a change.
    assert client.patch(f"/api/parameters/{pid}", json={"notes": "see drawing"}).json()["version"] == 2
    assert client.patch("/api/parameters/nope", json={"query": "x"}).status_code == 404


def test_dependencies(client, session):
    pid = session.mapping.parameters[0].id
    client.patch(f"/api/parameters/{pid}", json={
        "query": 'FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)'})
    graph = client.get("/api/dependencies").json()
    assert set(graph) == {"version", "parameters", "groups", "nodes", "links", "contains"}
    assert graph["version"] == 1
    assert [p["id"] for p in graph["parameters"]] == [p.id for p in session.mapping.parameters]
    labels = {n["id"]: n["label"] for n in graph["nodes"]}
    mine = sorted(labels[link["node"]] for link in graph["links"] if link["parameter"] == pid)
    assert mine == ['-> Qto_SpaceBaseQuantities.GrossFloorArea', 'PredefinedType = "AREALOTE"']
    assert "IfcSpace" in graph["groups"]

    # Editing the query gives a new version and new links; a broken query gives an error.
    client.patch(f"/api/parameters/{pid}", json={"query": "COUNT(IfcDoor)"})
    graph = client.get("/api/dependencies").json()
    assert graph["version"] == 2
    assert [link["node"] for link in graph["links"] if link["parameter"] == pid] == ["IfcDoor|class|IfcDoor"]
    client.patch(f"/api/parameters/{pid}", json={"query": "IfcSpace["})
    first = client.get("/api/dependencies").json()["parameters"][0]
    assert first["id"] == pid and "line 1" in first["error"]


def test_dependency_nodes_have_sections(client, session):
    pid = session.mapping.parameters[0].id
    client.patch(f"/api/parameters/{pid}", json={"query": 'COUNT(IfcSpace[PTMU_Licenciamento.Uso = "HABITACAO"])'})
    node = next(n for n in client.get("/api/dependencies").json()["nodes"] if "Uso" in n["label"])
    assert {k: node[k] for k in ("section", "short_label", "set_standard", "categories")} == {
        "section": "set:PTMU_Licenciamento", "short_label": 'Uso = "HABITACAO"', "set_standard": False, "categories": ["property"]}


def test_inventory(client, session):
    pid = session.mapping.parameters[0].id
    client.patch(f"/api/parameters/{pid}", json={
        "query": 'FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)'})
    inv = client.get("/api/inventory").json()
    assert set(inv) == {"version", "classes"} and inv["version"] == 1
    space = next(c for c in inv["classes"] if c["ifc_class"] == "IfcSpace")
    assert pid in space["parameters"]
    area = next(i for i in space["items"] if i["name"] == "GrossFloorArea")
    assert {k: area[k] for k in ("category", "set", "set_standard", "in_standard", "quantity_kind", "unit")} == {
        "category": "quantity", "set": "Qto_SpaceBaseQuantities", "set_standard": True, "in_standard": True,
        "quantity_kind": "area", "unit": "m²"}
    assert {"parameter": pid, "role": "read", "node": "IfcSpace|value|-> Qto_SpaceBaseQuantities.GrossFloorArea"} in area["usages"]
    types = next(i for i in space["items"] if i["category"] == "type")
    assert {"op": "=", "value": '"AREALOTE"', "literal_kind": "string", "negated": False} in [
        {k: v[k] for k in ("op", "value", "literal_kind", "negated")} for v in types["values"]]

    # A query edit changes the inventory; so does the schema (Qto_SpaceBaseQuantities isn't an IFC2X3 template).
    client.patch(f"/api/parameters/{pid}", json={"query": "COUNT(IfcDoor[Pset_DoorCommon.IsExternal = true])"})
    door = next(c for c in client.get("/api/inventory").json()["classes"] if c["ifc_class"] == "IfcDoor")
    assert [(i["name"], i["set_standard"]) for i in door["items"]] == [("IsExternal", True)]
    client.patch(f"/api/parameters/{pid}", json={"query": "SUM(IfcSpace -> Qto_SpaceBaseQuantities.GrossFloorArea)"})
    assert client.put("/api/schema", json={"ifc_schema": "IFC2X3"}).status_code == 200
    space = next(c for c in client.get("/api/inventory").json()["classes"] if c["ifc_class"] == "IfcSpace")
    area = next(i for i in space["items"] if i["name"] == "GrossFloorArea")
    assert (area["category"], area["set_standard"]) == ("property", False)


def test_delete_parameter(client, session):
    pid = session.mapping.parameters[0].id
    state = client.delete(f"/api/parameters/{pid}").json()["state"]
    assert pid not in ids(state) and state["dirty"]
    assert client.delete(f"/api/parameters/{pid}").status_code == 404


def test_save_and_download(client, session, api_paths):
    pid = session.mapping.parameters[0].id
    client.patch(f"/api/parameters/{pid}", json={"query": "COUNT(IfcSpace)"})
    done = client.post("/api/mapping/save").json()
    assert done["message"] == "Saved mapping.json" and done["state"]["dirty"] is False
    saved = json.loads(api_paths.mapping.read_text(encoding="utf-8"))
    assert saved["parameters"][0]["query"] == "COUNT(IfcSpace)"

    client.patch(f"/api/parameters/{pid}", json={"query": "COUNT(IfcWall)"})  # unsaved
    download = client.get("/api/mapping/download")
    assert 'filename="mapping.json"' in download.headers["content-disposition"]
    assert download.json()["parameters"][0]["query"] == "COUNT(IfcWall)"


def test_open_mapping_file_replaces_the_mapping(client):
    content = json.dumps({"version": 1, "form": "ine_xml", "extractor": "ifcquery",
                          "parameters": [{"id": "X1", "label": "Only one"}]})
    done = client.post("/api/mapping/open", files={"file": ("mine.json", content)}).json()
    assert done["message"] == "Opened mine.json: 1 parameters."
    assert ids(done["state"]) == ["X1"] and done["state"]["dirty"]


def test_open_queries_file_sets_matching_queries(client, session):
    pid = session.mapping.parameters[0].id
    content = json.dumps({pid: "COUNT(IfcSpace)", "XYZ": "COUNT(IfcWall)"})
    done = client.post("/api/mapping/open", files={"file": ("queries.json", content)}).json()
    assert done["message"] == "Loaded queries from queries.json. Ignored unknown ids: XYZ"
    assert session.mapping[pid].query == "COUNT(IfcSpace)"
    assert "XYZ" not in ids(done["state"]) and done["state"]["dirty"]


def test_open_invalid_file(client):
    for content in ("not json", "[1, 2]"):
        response = client.post("/api/mapping/open", files={"file": ("bad.json", content)})
        assert response.status_code == 400 and response.json()["detail"].startswith("Invalid file:")
    assert client.get("/api/state").json()["version"] == 0


def test_load_template(client, session):
    removed = [p.id for p in session.mapping.parameters[:3]]
    for pid in removed:
        session.mapping.remove(pid)
    session.mapping.parameters[0].query = "COUNT(IfcSpace)"
    kept = session.mapping.parameters[0].id
    done = client.post("/api/template", files={"file": ("Other.xml", TEMPLATE)}).json()
    assert done["message"] == "Template loaded; 3 new parameters."
    assert set(removed) <= set(ids(done["state"]))
    assert session.mapping[kept].query == "COUNT(IfcSpace)"
    assert done["state"]["template_name"] == "Other.xml" and done["state"]["dirty"]


def test_load_unreadable_template(client):
    response = client.post("/api/template", files={"file": ("bad.xml", b"<not-closed")})
    assert response.status_code == 400 and "Could not read the template" in response.json()["detail"]
    state = client.get("/api/state").json()
    assert state["template_name"] == "EdificacaoEDemolicao.xml" and state["version"] == 0
