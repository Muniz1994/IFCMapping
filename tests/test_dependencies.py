"""The dependency graph: what IFC data each parameter's query depends on."""
from pathlib import Path

import ifcquery
import pytest
from ifcquery import ast as A

from ifcmapping.dependencies import classify, condition_text, dependency_graph, inventory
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


# ---- classifying paths ------------------------------------------------------------------------------



def path(text: str) -> A.Path:
    pset, _, name = text.rpartition(".")
    return A.Path(name, pset or None)


@pytest.mark.parametrize("text, category, set_standard, in_standard, kind", [
    ("PredefinedType", "type", None, None, None),
    ("Elevation", "attribute", None, None, None),
    ("Qto_SpaceBaseQuantities.GrossFloorArea", "quantity", True, True, "area"),
    ("Qto_SpaceBaseQuantities.GrossVolume", "quantity", True, True, "volume"),
    ("Pset_BuildingCommon.OccupancyType", "property", True, True, None),
    ("PTMU_Licenciamento.Uso", "property", False, None, None),
    ("Qto_SpaceBaseQuantities.GrossArea", "quantity", True, False, None),
    ("Pset_SpaceCommon.Unknown", "property", True, False, None),
])
def test_classify(text, category, set_standard, in_standard, kind):
    info = classify(path(text), "IFC4")
    assert (info.category, info.set_standard, info.in_standard, info.quantity_kind) == (category, set_standard, in_standard, kind)


def test_standard_set_on_an_unusual_class_is_still_standard():
    inv = inventory([Parameter("P", query="COUNT(IfcBuilding[Pset_SpaceCommon.IsExternal = true])")], "IFC4")
    item = inv.classes[0].items[0]
    assert item.info.set == "Pset_SpaceCommon" and item.info.set_standard is True and item.info.in_standard is True


def test_standard_sets_depend_on_the_schema():
    assert classify(path("Qto_SpaceBaseQuantities.GrossFloorArea"), "IFC2X3").set_standard is False


# ---- the inventory --------------------------------------------------------------------------------------

def inv_items(*queries: str):
    """`class / set / name` -> item, for the queries' inventory."""
    inv = inventory([Parameter(f"P{i}", query=q) for i, q in enumerate(queries)], "IFC4")
    return inv, {f"{c.ifc_class} / {i.info.set or i.info.category} / {i.name}": i for c in inv.classes for i in c.items}


def values(item) -> list[tuple]:
    return [(v.op, v.value, v.literal_kind, v.negated, len(v.parameters)) for v in item.values]


def test_inventory_of_a_single_lookup():
    inv, items = inv_items('FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)')
    assert set(items) == {"IfcSpace / type / PredefinedType", "IfcSpace / Qto_SpaceBaseQuantities / GrossFloorArea"}
    assert values(items["IfcSpace / type / PredefinedType"]) == [("=", '"AREALOTE"', "string", False, 1)]
    area = items["IfcSpace / Qto_SpaceBaseQuantities / GrossFloorArea"]
    assert [(u.parameter, u.role) for u in area.usages] == [("P0", "read")]
    assert area.usages[0].node == "IfcSpace|value|-> Qto_SpaceBaseQuantities.GrossFloorArea"
    assert inv.classes[0].parameters == ["P0"]


def test_class_without_data_is_listed():
    inv, items = inv_items("COUNT(IfcDoor)")
    assert [(c.ifc_class, c.parameters, c.items) for c in inv.classes] == [("IfcDoor", ["P0"], [])]


def test_paths_inside_not_and_or_are_listed_with_negation():
    _, items = inv_items("COUNT(IfcBuilding[not (PTMU_Licenciamento.Demolicao = true)])",
                         "COUNT(IfcSpace[PredefinedType = GFA or exists(Pset_SpaceCommon.IsExternal)])")
    assert values(items["IfcBuilding / PTMU_Licenciamento / Demolicao"]) == [("=", "true", "boolean", True, 1)]
    assert values(items["IfcSpace / type / PredefinedType"]) == [("=", "GFA", "enum", False, 1)]
    assert values(items["IfcSpace / Pset_SpaceCommon / IsExternal"]) == [(None, None, None, False, 1)]


def test_value_domain_merges_in_lists_and_counts_parameters():
    _, items = inv_items('COUNT(IfcSpace[PTMU_Licenciamento.Uso = "HABITACAO"])',
                         'COUNT(IfcSpace[PTMU_Licenciamento.Uso = "COMERCIO"])',
                         'COUNT(IfcSpace[PTMU_Licenciamento.Uso in ("COMERCIO", "SERVICOS")])')
    assert values(items["IfcSpace / PTMU_Licenciamento / Uso"]) == [
        ("=", '"HABITACAO"', "string", False, 1), ("=", '"COMERCIO"', "string", False, 2), ("=", '"SERVICOS"', "string", False, 1)]


def test_numeric_comparisons_and_containment():
    inv, items = inv_items("COUNT(IfcBuilding > IfcBuildingStorey[Elevation >= 0])", "COUNT(IfcBuilding > IfcBuildingStorey[Elevation < 0])")
    assert values(items["IfcBuildingStorey / attribute / Elevation"]) == [(">=", "0", "number", False, 1), ("<", "0", "number", False, 1)]
    assert {c.ifc_class: c.contains for c in inv.classes} == {"IfcBuilding": ["IfcBuildingStorey"], "IfcBuildingStorey": []}


def test_read_and_filter_roles_and_let_statements():
    _, items = inv_items("let a = SUM(IfcSpace[exists(Qto_SpaceBaseQuantities.GrossFloorArea)] -> Qto_SpaceBaseQuantities.GrossFloorArea)\na * 2")
    area = items["IfcSpace / Qto_SpaceBaseQuantities / GrossFloorArea"]
    assert sorted(u.role for u in area.usages) == ["filter", "read"]


def test_inventory_of_the_shipped_mapping():
    mapping = MappingSet.load(ROOT / "mapping.json")
    inv = inventory(mapping.parameters, "IFC4")
    items = [i for c in inv.classes for i in c.items]
    assert sorted(c.ifc_class for c in inv.classes) == ["IfcBuilding", "IfcBuildingStorey", "IfcSpace"]
    types = [v for i in items if i.info.category == "type" for v in i.values]
    assert len({v.value for v in types}) == 14
    assert sum(v.literal_kind == "enum" for v in types) == 2 and sum(v.literal_kind == "string" for v in types) == 12
    assert {i.name for i in items if i.info.category == "attribute"} == {"Elevation"}
    psets = {i.info.set: i.info.set_standard for i in items if i.info.category == "property"}
    assert psets == {"PTMU_Licenciamento": False, "Pset_BuildingCommon": True}
    quantities = {(i.info.set, i.name, i.info.quantity_kind) for i in items if i.info.category == "quantity"}
    assert quantities == {("Qto_SpaceBaseQuantities", "GrossFloorArea", "area"), ("Qto_SpaceBaseQuantities", "GrossVolume", "volume")}
    area = next(i for i in items if i.name == "GrossFloorArea")
    assert len({u.parameter for u in area.usages}) == 27


# ---- graph sections ----------------------------------------------------------------------------------------

def test_graph_sections_and_short_labels():
    g = graph('FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)',
              'COUNT(IfcSpace[PTMU_Licenciamento.Uso = "HABITACAO"])',
              "COUNT(IfcSpace[PredefinedType = GFA or PTMU_Licenciamento.Publico = true])",
              "COUNT(IfcDoor)")
    nodes = {n.label: n for n in g.nodes}
    assert (nodes['PredefinedType = "AREALOTE"'].section, nodes['PredefinedType = "AREALOTE"'].categories) == ("type", ("type",))
    area = nodes[AREA]
    assert (area.section, area.short_label, area.set_standard, area.categories) == ("set:Qto_SpaceBaseQuantities", "-> GrossFloorArea", True, ("quantity",))
    uso = nodes['PTMU_Licenciamento.Uso = "HABITACAO"']
    assert (uso.section, uso.short_label, uso.set_standard) == ("set:PTMU_Licenciamento", 'Uso = "HABITACAO"', False)
    mixed = nodes["PredefinedType = GFA or PTMU_Licenciamento.Publico = true"]
    assert (mixed.section, mixed.categories) == ("combined", ("property", "type"))
    assert nodes["IfcDoor"].section == "class"
