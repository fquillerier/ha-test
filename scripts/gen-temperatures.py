"""Tableau de bord « Températures » : une vue par maison (Chitenay, Meschers),
un bloc par niveau, une carte par capteur de température Tuya (valeur et courbe 24 h).

Régénéré à chaque démarrage du conteneur, avant Home Assistant, à partir des
pièces et étages : il suit tout seul les capteurs que tu ranges ou ajoutes.
Les modifications faites à la main dans ce tableau de bord sont donc écrasées.
Seuls les capteurs de l'intégration Tuya sont pris.
"""
import json
import os
import re

CONFIG = os.environ.get("HA_CONFIG", "/config")
STORAGE = os.path.join(CONFIG, ".storage")
ID = "temperatures"
URL = "temperatures"
TITRE = "Températures"
MAISONS = [("Chitenay", "mdi:home"), ("Meschers", "mdi:beach")]


def lire(nom, defaut=None):
    try:
        with open(os.path.join(STORAGE, nom), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return defaut


def ecrire(nom, donnees):
    chemin = os.path.join(STORAGE, nom)
    with open(chemin + ".tmp", "w", encoding="utf-8") as f:
        json.dump(donnees, f, ensure_ascii=False, indent=2)
    os.replace(chemin + ".tmp", chemin)


def log(msg):
    print(f"[temperatures] {msg}", flush=True)


def maison_de(nom_etage, labels):
    for m, _ in MAISONS:
        if nom_etage and nom_etage.lower().startswith(m.lower()):
            return m
    for m, _ in MAISONS:
        if m.lower() in labels:
            return m
    return None


def nom_niveau(nom_etage, maison):
    reste = re.sub(rf"^{maison}\s*[–-]?\s*", "", nom_etage or "", flags=re.I).strip()
    return {"rdc": "Rez-de-chaussée", "": "Rez-de-chaussée"}.get(reste.lower(), reste)


def main():
    if not os.path.exists(os.path.join(STORAGE, "onboarding")):
        return
    ents = (lire("core.entity_registry") or {}).get("data", {}).get("entities", [])
    devs = {d["id"]: d for d in (lire("core.device_registry") or {}).get("data", {}).get("devices", [])}
    areas = {a["id"]: a for a in (lire("core.area_registry") or {}).get("data", {}).get("areas", [])}
    floors = {f["floor_id"]: f for f in (lire("core.floor_registry") or {}).get("data", {}).get("floors", [])}

    # Capteurs de température Tuya actifs, avec leur pièce
    par_piece = {}
    for e in ents:
        if e.get("platform") != "tuya" or not e.get("entity_id", "").startswith("sensor."):
            continue
        if (e.get("device_class") or e.get("original_device_class")) != "temperature":
            continue
        if e.get("disabled_by"):
            continue
        area_id = e.get("area_id") or (devs.get(e.get("device_id")) or {}).get("area_id")
        if area_id in areas:
            par_piece.setdefault(area_id, []).append(e["entity_id"])
        else:
            log(f"capteur sans pièce, ignoré : {e['entity_id']}")

    # Regroupement maison -> niveau -> pièces
    plan = {m: {"ext": [], "niveaux": {}} for m, _ in MAISONS}
    for area_id, capteurs in par_piece.items():
        a = areas[area_id]
        fl = floors.get(a.get("floor_id")) or {}
        maison = maison_de(fl.get("name"), [l.lower() for l in a.get("labels", [])])
        if not maison:
            log(f"pièce sans maison, ignorée : {a['name']}")
            continue
        cartes = [{"type": "sensor", "entity": c, "name": a["name"] if len(capteurs) == 1 else None,
                   "graph": "line", "hours_to_show": 24, "detail": 2} for c in sorted(capteurs)]
        cartes = [{k: v for k, v in c.items() if v is not None} for c in cartes]
        if a["name"].lower().startswith("extérieur"):
            plan[maison]["ext"] += cartes
        else:
            niv = nom_niveau(fl.get("name"), maison) if fl else "Sans niveau"
            lvl = fl.get("level", 99) if fl else 99
            plan[maison]["niveaux"].setdefault((lvl, niv), []).append((a["name"], cartes))

    vues = []
    for maison, icone in MAISONS:
        p = plan[maison]
        sections = []
        if p["ext"]:
            sections.append({"type": "grid", "cards": [
                {"type": "heading", "heading": "Extérieur", "icon": "mdi:weather-partly-cloudy"}] + p["ext"]})
        for (lvl, niv) in sorted(p["niveaux"]):
            cartes = [c for _, cs in sorted(p["niveaux"][(lvl, niv)]) for c in cs]
            sections.append({"type": "grid", "cards": [
                {"type": "heading", "heading": niv, "icon": "mdi:home-floor-0" if lvl == 0 else "mdi:home-floor-1"}] + cartes})
        tous = [c["entity"] for c in p["ext"]] + [c["entity"] for v in p["niveaux"].values() for _, cs in v for c in cs]
        if tous:
            sections.append({"type": "grid", "column_span": 2, "cards": [
                {"type": "heading", "heading": "Comparaison sur 24 h", "icon": "mdi:chart-line"},
                {"type": "history-graph", "hours_to_show": 24, "entities": tous,
                 "grid_options": {"columns": "full", "rows": 5}}]})
        else:
            sections.append({"type": "grid", "cards": [
                {"type": "markdown", "content": f"Aucun capteur de température Tuya rangé dans une pièce de **{maison}**."}]})
        vues.append({"type": "sections", "title": maison, "path": maison.lower(), "icon": icone,
                     "max_columns": 3, "sections": sections})
        log(f"{maison} : {len(tous)} capteur(s)")

    ecrire(f"lovelace.{ID}", {"version": 1, "minor_version": 1, "key": f"lovelace.{ID}",
                              "data": {"config": {"title": TITRE, "views": vues}}})
    tableaux = lire("lovelace_dashboards", {"version": 1, "minor_version": 1, "key": "lovelace_dashboards", "data": {"items": []}})
    items = tableaux.setdefault("data", {}).setdefault("items", [])
    if not any(i.get("id") == ID for i in items):
        items.append({"id": ID, "url_path": URL, "title": TITRE, "icon": "mdi:thermometer",
                      "mode": "storage", "require_admin": False, "show_in_sidebar": True})
        ecrire("lovelace_dashboards", tableaux)
    log("tableau de bord à jour")


if __name__ == "__main__":
    main()
