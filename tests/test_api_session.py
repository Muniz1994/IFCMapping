"""Session startup: which mapping is loaded, and change tracking."""
import json

from ifcmapping.api.session import Session


def test_starts_from_saved_mapping(api_paths):
    api_paths.mapping.write_text(json.dumps({
        "version": 1, "form": "ine_xml", "extractor": "ifcquery",
        "parameters": [{"id": "01.m2", "label": "Old code", "query": "COUNT(IfcSpace)"}],
    }), encoding="utf-8")
    session = Session(api_paths)
    assert session.startup_message == "Loaded mapping.json"
    assert [p.id for p in session.mapping.parameters] == ["AISU001"]  # legacy id renamed
    assert session.mapping["AISU001"].query == "COUNT(IfcSpace)"


def test_starts_from_template_with_legacy_queries(api_paths):
    api_paths.legacy_queries.write_text(json.dumps({"01.m2": "COUNT(IfcSpace)", "unknown": "x"}), encoding="utf-8")
    session = Session(api_paths)
    assert session.startup_message == "Imported queries from queries.json; Save writes mapping.json"
    assert len(session.mapping.parameters) > 40
    assert session.mapping["AISU001"].query == "COUNT(IfcSpace)"
    assert session.mapping.get("unknown") is None


def test_starts_from_template_only(api_paths):
    session = Session(api_paths)
    assert session.startup_message == "New mapping from EdificacaoEDemolicao.xml"
    assert all(not p.query for p in session.mapping.parameters)
    assert session.template_name == "EdificacaoEDemolicao.xml"


def test_changes_are_tracked(api_paths):
    session = Session(api_paths)
    assert not session.dirty and session.version == 0
    session.changed("tab-1")
    session.changed("tab-2")
    assert session.dirty and session.version == 2 and session.changed_by == "tab-2"
