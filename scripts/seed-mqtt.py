"""Ajoute une seule fois l'intégration MQTT reliée au broker interne (127.0.0.1:1883).

Lancé au démarrage du conteneur, avant Home Assistant. L'entrée est créée au format le plus ancien
(version 1.1, tout dans data) : Home Assistant la convertit lui-même au format actuel au démarrage.
Les autres champs sont copiés d'une entrée existante, pour suivre le format de la version installée.
Ne fait rien si une intégration MQTT existe déjà, ou si elle a déjà été créée une fois (fichier témoin),
pour ne pas la recréer si tu la supprimes.
"""
import json
import os
import uuid
from datetime import datetime, timezone

CHEMIN = "/config/.storage/core.config_entries"
TEMOIN = "/config/.mqtt_interne_cree"


def main():
    if os.path.exists(TEMOIN):
        return
    try:
        with open(CHEMIN, encoding="utf-8") as f:
            store = json.load(f)
    except FileNotFoundError:
        print("[mqtt] pas encore de configuration : intégration à ajouter à la main (broker 127.0.0.1)")
        return
    entries = store.get("data", {}).get("entries", [])
    if any(e.get("domain") == "mqtt" for e in entries):
        open(TEMOIN, "w").close()
        return
    now = datetime.now(timezone.utc).isoformat()
    modele = dict(entries[0]) if entries else {}
    e = {k: None for k in modele}
    e.update({
        "entry_id": uuid.uuid4().hex.upper()[:26],
        "version": 1,
        "minor_version": 1,
        "domain": "mqtt",
        "title": "127.0.0.1",
        "data": {"broker": "127.0.0.1", "port": 1883, "discovery": True, "discovery_prefix": "homeassistant"},
        "options": {},
        "pref_disable_new_entities": False,
        "pref_disable_polling": False,
        "source": "user",
        "unique_id": None,
        "disabled_by": None,
        "created_at": now,
        "modified_at": now,
    })
    for k, v in (("discovery_keys", {}), ("subentries", [])):
        if k in modele:
            e[k] = v
    entries.append(e)
    tmp = CHEMIN + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(store, f, ensure_ascii=False, indent=2)
    os.replace(tmp, CHEMIN)
    open(TEMOIN, "w").close()
    print("[mqtt] intégration MQTT ajoutée (broker interne 127.0.0.1:1883)")


if __name__ == "__main__":
    main()
