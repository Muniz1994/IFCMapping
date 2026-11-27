"""The dependency graph: what IFC data each parameter's query depends on."""
from pathlib import Path

import ifcquery
import pytest

from ifcmapping.dependencies import condition_text, dependency_graph
from ifcmapping.mapping import MappingSet, Parameter

ROOT = Path(__file__).resolve().parent.parent
AREA = "-> Qto_SpaceBaseQuantities.GrossFloorArea"


def graph(*queries: str):
    return dependency_graph([Parameter(f"P{i}", query=q) for i, q in enumerate(queries)], "IFC4")


def linked(g, param: str) -> dict[str, tuple[str, ...]]:
    """`label (class)` -> variables, for every node the parameter links to."""
    nodes = {n.id: n for n in g.nodes}
    return {f"{nodes[link.node].label} ({nodes[link.node].ifc_class})": link.variables
            for link in g.links if link.parameter == param}


def cond(text: str) -> str:
    return condition_text(ifcquery.parse(f"IfcSpace[{text}]", schema="IFC4").statements[0].expr.chain[0].condition)


# ---- labels ---------------------------------------------------------------------------------------

@pytest.mark.parametrize("source, label", [
    ('PredefinedType = "AREALOTE"', 'PredefinedType = "AREALOTE"'),
    ("PredefinedType=GFA", "PredefinedType = GFA"),
    ("PTMU_Licenciamento.Publico = true", "PTMU_Licenciamento.Publico = true"),
    ("Pset_X.A >= 10", "Pset_X.A >= 10"),
    ("Pset_X.A < -1.5", "Pset_X.A < -1.5"),
    ('Name != "Sala 1"', 'Name != "Sala 1"'),
    ('Name ~= "sala"', 'Name ~= "sala"'),
    ('"Identity Data"."Assembly Code" = "x"', '"Identity Data"."Assembly Code" = "x"'),
    ('P.A in ("x", "y")', 'P.A in ("x", "y")'),
    ("exists(P.B)", "exists(P.B)"),
    ("not (P.C = true)", "not (P.C = true)"),
    ("P.A = 1 or P.B = 2", "P.A = 1 or P.B = 2"),
    ("not (P.A = 1 and P.B = 2)", "not (P.A = 1 and P.B = 2)"),
])
def test_condition_labels(source, label):
    assert cond(source) == label


def test_same_condition_written_differently_is_one_node():
    g = graph("IfcSpace[PredefinedType=GFA]", "IfcSpace[ PredefinedType  =  GFA ]")
    assert [n.label for n in g.nodes] == ["PredefinedType = GFA"]
    assert len(g.links) == 2


# ---- the spec's scenarios ----------------------------------------------------------------------------

def test_single_lookup_parameter():
    g = graph('FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)')
    assert linked(g, "P0") == {'PredefinedType = "AREALOTE" (IfcSpace)': (), f"{AREA} (IfcSpace)": ()}
    assert {(n.kind, n.label) for n in g.nodes} == {("condition", 'PredefinedType = "AREALOTE"'), ("value", AREA)}
    assert g.groups == ["IfcSpace"]


def test_class_used_without_conditions_or_values():
    g = graph("COUNT(IfcDoor)")
    assert linked(g, "P0") == {"IfcDoor (IfcDoor)": ()}
    assert g.nodes[0].kind == "class"


def test_projection_without_condition_links_only_the_value():
    assert linked(graph("IfcSpace -> Name"), "P0") == {"-> Name (IfcSpace)": ()}


def test_shared_value_is_one_node():
    g = graph(*[f'FIRST(IfcSpace[PredefinedType = "T{i}"] -> Qto_SpaceBaseQuantities.GrossFloorArea)' for i in range(27)])
    area = [n for n in g.nodes if n.label == AREA]
    assert len(area) == 1
    assert sum(1 for link in g.links if link.node == area[0].id) == 27


def test_same_condition_on_different_classes_is_two_nodes():
    g = graph("IfcSpace[Name = \"x\"]", "IfcDoor[Name = \"x\"]")
    assert sorted(n.id for n in g.nodes) == ['IfcDoor|condition|Name = "x"', 'IfcSpace|condition|Name = "x"']


def test_conditions_joined_by_and_are_separate():
    g = graph('COUNT(IfcSpace[PredefinedType = "FRACAO" and PTMU_Licenciamento.Uso = "HABITACAO"])')
    assert linked(g, "P0") == {
        'PredefinedType = "FRACAO" (IfcSpace)': (), 'PTMU_Licenciamento.Uso = "HABITACAO" (IfcSpace)': ()}


def test_negated_condition_is_its_own_node():
    g = graph("COUNT(IfcBuilding[not (PTMU_Licenciamento.Demolicao = true)] > IfcBuildingStorey[Elevation >= 0])",
              "COUNT(IfcBuilding[PTMU_Licenciamento.Demolicao = true] > IfcBuildingStorey[Elevation >= 0])")
    a = {k for k in linked(g, "P0") if "Demolicao" in k}
    b = {k for k in linked(g, "P1") if "Demolicao" in k}
    assert a == {"not (PTMU_Licenciamento.Demolicao = true) (IfcBuilding)"}
    assert b == {"PTMU_Licenciamento.Demolicao = true (IfcBuilding)"}


def test_conditions_joined_by_or_stay_one_node():
    g = graph("COUNT(IfcSpace[PredefinedType = GFA or PredefinedType = PARKING])")
    assert linked(g, "P0") == {"PredefinedType = GFA or PredefinedType = PARKING (IfcSpace)": ()}


def test_containment():
    g = graph("COUNT(IfcBuilding[not (PTMU_Licenciamento.Demolicao = true)] > IfcBuildingStorey[Elevation >= 0])")
    assert [(c.source, c.target) for c in g.contains] == [("IfcBuilding", "IfcBuildingStorey")]
    assert linked(g, "P0") == {
        "not (PTMU_Licenciamento.Demolicao = true) (IfcBuilding)": (), "Elevation >= 0 (IfcBuildingStorey)": ()}


def test_containment_without_conditions_links_the_container_class():
    g = graph("COUNT(IfcBuilding > IfcBuildingStorey[Elevation >= 0])")
    assert "IfcBuilding (IfcBuilding)" in linked(g, "P0")


def test_variables_label_their_links():
    g = graph(
        'let aimp = FIRST(IfcSpace[PredefinedType = "AREAIMPERMEAVEL"] -> Qto_SpaceBaseQuantities.GrossFloorArea)\n'
        'let as = FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)\n'
        "aimp / as")
    assert linked(g, "P0") == {
        'PredefinedType = "AREAIMPERMEAVEL" (IfcSpace)': ("aimp",),
        'PredefinedType = "AREALOTE" (IfcSpace)': ("as",),
        f"{AREA} (IfcSpace)": ("aimp", "as"),
    }


def test_query_outside_let_is_unlabelled():
    g = graph("let n = COUNT(IfcDoor)\nn + COUNT(IfcWindow)")
    assert linked(g, "P0") == {"IfcDoor (IfcDoor)": ("n",), "IfcWindow (IfcWindow)": ()}


def test_empty_and_broken_queries():
    g = graph("", "IfcSpace[", "IfcSpac", "COUNT(IfcDoor)")
    errors = {p.id: p.error for p in g.parameters}
    assert errors["P0"] is None and errors["P3"] is None
    assert "line 1" in errors["P1"] and "IfcSpac" in errors["P2"]
    assert {link.parameter for link in g.links} == {"P3"}
    assert [p.id for p in g.parameters] == ["P0", "P1", "P2", "P3"]


def test_every_query_in_the_shipped_mapping_parses():
    mapping = MappingSet.load(ROOT / "mapping.json")
    g = dependency_graph(mapping.parameters, "IFC4")
    assert [p.error for p in g.parameters if p.error] == []
    assert len(g.parameters) == len(mapping.parameters)
    first = linked(g, "AISU001")
    assert first == {'PredefinedType = "AREALOTE" (IfcSpace)': (), f"{AREA} (IfcSpace)": ()}
