"""Applique l'organisation des maisons (étages, pièces, étiquettes, zone) dans
Home Assistant, avant son démarrage, avec les registres de Home Assistant lui-même.

- Les pièces existantes dont le nom correspond sont conservées (leurs appareils aussi).
- Les autres pièces et étages sont supprimés : leurs appareils deviennent « sans pièce ».
- Les étiquettes et la zone sont créées si elles manquent.
- La liste des appareils est affichée dans les journaux, pour les ranger ensuite.

Usage : python3 ha-layout.py /config
"""

import asyncio
import json
import os
import sys
import uuid

from homeassistant.core import HomeAssistant, CoreState
from homeassistant.helpers import (
    area_registry as ar,
    device_registry as dr,
    entity_registry as er,
    floor_registry as fr,
    label_registry as lr,
)

FLOORS = [
    # (nom, niveau, icône, [(pièce, icône), ...])
    ("Chitenay – RDC", 0, "mdi:home-floor-0", [
        ("Extérieur", "mdi:tree"),
        ("Cuisine", "mdi:stove"),
        ("Cellier", "mdi:washing-machine"),
        ("Salon", "mdi:sofa"),
        ("Salle à manger", "mdi:silverware-fork-knife"),
        ("Bureau", "mdi:desk"),
        ("Chambre Parents", "mdi:bed-king"),
    ]),
    ("Chitenay – Étage", 1, "mdi:home-floor-1", [
        ("Mezzanine", "mdi:stairs"),
        ("Chambre Mina", "mdi:bed"),
        ("Chambre Louise", "mdi:bed"),
        ("Chambre Marie", "mdi:bed"),
        ("Chambre Lana", "mdi:bed"),
    ]),
    ("Meschers", 0, "mdi:beach", [
        ("Extérieur Meschers", "mdi:tree"),
        ("Cuisine Meschers", "mdi:stove"),
        ("Salon Meschers", "mdi:sofa"),
        ("Salle de bains Meschers", "mdi:shower"),
        ("Chambre Verte", "mdi:bed"),
        ("Chambre Orange", "mdi:bed"),
        ("Chambre Jaune", "mdi:bed"),
    ]),
]

LABELS = [
    ("Chitenay", "mdi:home", "blue"),
    ("Meschers", "mdi:beach", "amber"),
    ("Chauffage", "mdi:radiator", "red"),
    ("Éclairage", "mdi:lightbulb", "yellow"),
    ("Sécurité", "mdi:cctv", "purple"),
    ("Spa", "mdi:hot-tub", "cyan"),
]

AREA_LABEL = {"Chitenay – RDC": "Chitenay", "Chitenay – Étage": "Chitenay", "Meschers": "Meschers"}

ZONE = {"name": "Meschers", "latitude": 45.558, "longitude": -0.951, "radius": 1500,
        "icon": "mdi:beach", "passive": False}


def log(msg):
    print(f"[ha-layout] {msg}", flush=True)


async def main(config_dir):
    hass = HomeAssistant(config_dir)
    hass.set_state(CoreState.not_running)

    # Même chargement que le démarrage de Home Assistant (bootstrap)
    try:
        from homeassistant.helpers.storage import get_internal_store_manager
        await get_internal_store_manager(hass).async_initialize()
    except ImportError:
        pass
    from homeassistant import config_entries
    hass.config_entries = config_entries.ConfigEntries(hass, {})
    if hasattr(dr, "async_setup"):
        dr.async_setup(hass)
    await asyncio.gather(lr.async_load(hass), fr.async_load(hass), ar.async_load(hass),
                         dr.async_load(hass), er.async_load(hass),
                         hass.config_entries.async_initialize())
    labels, floors, areas = lr.async_get(hass), fr.async_get(hass), ar.async_get(hass)
    devices = dr.async_get(hass)

    # Étiquettes
    label_id = {}
    for name, icon, color in LABELS:
        lab = labels.async_get_label_by_name(name) or labels.async_create(name, icon=icon, color=color)
        label_id[name] = lab.label_id

    # Étages
    keep_floors, keep_areas = set(), set()
    for fname, level, ficon, rooms in FLOORS:
        fl = floors.async_get_floor_by_name(fname)
        if fl is None:
            fl = floors.async_create(fname, level=level, icon=ficon)
        else:
            floors.async_update(fl.floor_id, level=level, icon=ficon)
        keep_floors.add(fl.floor_id)
        for aname, aicon in rooms:
            house = label_id[AREA_LABEL[fname]]
            area = areas.async_get_area_by_name(aname)
            if area is None:
                area = areas.async_create(aname, floor_id=fl.floor_id, icon=aicon, labels={house})
                log(f"pièce créée : {aname} ({fname})")
            else:
                areas.async_update(area.id, floor_id=fl.floor_id, icon=aicon,
                                   labels=set(area.labels) | {house})
                log(f"pièce conservée : {aname} ({fname})")
            keep_areas.add(area.id)

    # Suppression de ce qui ne fait pas partie du plan
    for area in list(areas.async_list_areas()):
        if area.id not in keep_areas:
            areas.async_delete(area.id)
            log(f"pièce supprimée : {area.name}")
    for fl in list(floors.async_list_floors()):
        if fl.floor_id not in keep_floors:
            floors.async_delete(fl.floor_id)
            log(f"étage supprimé : {fl.name}")

    # Zone Meschers (stockage de l'intégration Zone)
    zpath = os.path.join(config_dir, ".storage", "zone")
    zdata = {"version": 1, "minor_version": 1, "key": "zone", "data": {"items": []}}
    if os.path.exists(zpath):
        with open(zpath, encoding="utf-8") as f:
            zdata = json.load(f)
    items = zdata.setdefault("data", {}).setdefault("items", [])
    if not any(z.get("name") == ZONE["name"] for z in items):
        items.append({"id": uuid.uuid4().hex, **ZONE})
        with open(zpath, "w", encoding="utf-8") as f:
            json.dump(zdata, f, indent=2, ensure_ascii=False)
        log("zone créée : Meschers")

    # Inventaire des appareils, pour les ranger
    area_name = {a.id: a.name for a in areas.async_list_areas()}
    seen = {}
    for entry in hass.config_entries.async_entries():
        for d in dr.async_entries_for_config_entry(devices, entry.entry_id):
            seen[d.id] = (d, entry.domain)
    for d, domain in sorted(seen.values(), key=lambda t: (t[1], t[0].name_by_user or t[0].name or "")):
        if d.entry_type is not None:
            continue
        log(f"appareil [{domain}] : {d.name_by_user or d.name} | {d.manufacturer or '?'} {d.model or ''} | "
            f"pièce : {area_name.get(d.area_id, '—')}")

    # Écriture des registres sur le disque
    hass.set_state(CoreState.running)
    await hass.async_stop()
    log("organisation appliquée")


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else "/config"))
