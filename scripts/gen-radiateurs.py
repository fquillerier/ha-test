"""Radiateurs de Meschers : prises Tuya, consommation et coût.

Exécuté à chaque démarrage du conteneur, avant Home Assistant :
1. renomme et range les prises-radiateurs dans leurs pièces de Meschers
   (étiquettes Meschers et Chauffage) ;
2. écrit le paquet /config/packages/radiateurs_meschers.yaml : prix du kWh,
   énergie cumulée (intégrale de la puissance mesurée par la prise),
   consommation et coût du jour, état (éteint / chauffe / thermostat en pause) ;
3. écrit le tableau de bord « Radiateurs Meschers ».

Les entités de chaque prise (interrupteur, puissance) sont retrouvées dans les
registres de Home Assistant : rien à saisir à la main.
"""
import json
import os
import re
import unicodedata

CONFIG = os.environ.get("HA_CONFIG", "/config")
STORAGE = os.path.join(CONFIG, ".storage")
PACKAGE = os.path.join(CONFIG, "packages", "radiateurs_meschers.yaml")
DASH_ID = "radiateurs_meschers"
DASH_URL = "radiateurs-meschers"
DASH_TITRE = "Radiateurs Meschers"
PRIX_KWH = float(os.environ.get("PRIX_KWH", "0.20"))

# (nom affiché, pièce, puissance max en W, anciens noms possibles de l'appareil)
RADIATEURS = [
    ("Salon", "Salon Meschers", 2000, ["radiateur salon"]),
    ("Chambre Verte", "Chambre Verte", 2000, ["radiateur chambre verte", "radiateur chambre parents"]),
    ("Chambre Jaune", "Chambre Jaune", 2000, ["radiateur chambre jaune", "radiateur chambre enfants"]),
    ("Cuisine", "Cuisine Meschers", 1500, ["radiateur cuisine"]),
    ("Chambre Orange", "Chambre Orange", 1500, ["radiateur chambre orange"]),
    ("Salle de bains", "Salle de bains Meschers", 1000, ["radiateur salle de bain", "radiateur salle de bains"]),
]


def log(msg):
    print(f"[radiateurs] {msg}", flush=True)


def lire(nom, defaut=None):
    try:
        with open(os.path.join(STORAGE, nom), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return defaut


def ecrire(chemin, texte):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    with open(chemin + ".tmp", "w", encoding="utf-8") as f:
        f.write(texte)
    os.replace(chemin + ".tmp", chemin)


def ecrire_json(nom, donnees):
    ecrire(os.path.join(STORAGE, nom), json.dumps(donnees, ensure_ascii=False, indent=2))


def slug(texte):
    t = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "_", t).strip("_")


def norm(texte):
    return " ".join((texte or "").lower().split())


def q(texte):
    """Chaîne YAML entre guillemets."""
    return json.dumps(texte, ensure_ascii=False)


def entree(d):
    """Entrée de configuration d'un appareil (champ renommé selon les versions)."""
    return d.get("config_entry_id") or (d.get("config_entries") or [None])[0]


def main():
    if not os.path.exists(os.path.join(STORAGE, "onboarding")):
        return
    reg_dev = lire("core.device_registry") or {}
    reg_ent = lire("core.entity_registry") or {}
    # Depuis 2026.9, les appareils rattachés à un autre sont dans child_devices
    devices = reg_dev.get("data", {}).get("devices", []) + reg_dev.get("data", {}).get("child_devices", [])
    entities = reg_ent.get("data", {}).get("entities", [])
    areas = {a["name"]: a["id"] for a in (lire("core.area_registry") or {}).get("data", {}).get("areas", [])}
    labels = {l["name"]: l["label_id"] for l in (lire("core.label_registry") or {}).get("data", {}).get("labels", [])}

    tuya_entries = {e["entry_id"] for e in (lire("core.config_entries") or {}).get("data", {}).get("entries", [])
                    if e.get("domain") == "tuya"}

    # 1. Appareils : renommage, pièce, étiquettes
    trouves = []
    modif = False
    for nom, piece, pmax, alias in RADIATEURS:
        cands = [d for d in devices if not d.get("disabled_by")
                 and (norm(d.get("name_by_user")) in alias or norm(d.get("name")) in alias)]
        cands.sort(key=lambda d: entree(d) not in tuya_entries)
        dev = cands[0] if cands else None
        if dev is None:
            log(f"prise introuvable : {nom}")
            continue
        nouveau = f"Radiateur {nom}"
        if (dev.get("name_by_user") or dev.get("name")) != nouveau:
            log(f"renommé : {dev.get('name_by_user') or dev.get('name')} -> {nouveau}")
            dev["name_by_user"] = nouveau
            modif = True
        if piece in areas and dev.get("area_id") != areas[piece]:
            dev["area_id"] = areas[piece]
            log(f"rangé : {nouveau} -> {piece}")
            modif = True
        lab = set(dev.get("labels") or [])
        voulu = lab | {labels[n] for n in ("Meschers", "Chauffage") if n in labels}
        if voulu != lab:
            dev["labels"] = sorted(voulu)
            modif = True

        ents = [e for e in entities if e.get("device_id") == dev["id"] and not e.get("disabled_by")]
        switch = next((e for e in ents if e["entity_id"].startswith("switch.") and not e.get("entity_category")), None)
        power = next((e for e in ents if e["entity_id"].startswith("sensor.")
                      and (e.get("device_class") or e.get("original_device_class")) == "power"), None)
        if switch is None:
            log(f"pas d'interrupteur pour {nouveau}, ignoré")
            continue
        unite = (power or {}).get("unit_of_measurement") or "W"
        log(f"{nouveau} : {switch['entity_id']}, puissance "
            f"{power['entity_id'] + ' (' + unite + ')' if power else 'non mesurée (estimée)'}")
        trouves.append({"nom": nom, "s": slug(nom), "pmax": pmax, "switch": switch["entity_id"],
                        "power": power["entity_id"] if power else None, "kw": unite.lower() == "kw"})
    if modif:
        ecrire_json("core.device_registry", reg_dev)

    if len(trouves) < len(RADIATEURS):
        log(f"{len(devices)} appareils, intégrations Tuya : {len(tuya_entries)}")
        for d in devices:
            if "radiat" in norm(d.get("name_by_user")) + norm(d.get("name")):
                log(f"candidat : name={d.get('name')!r} name_by_user={d.get('name_by_user')!r} "
                    f"entrée={entree(d)} désactivé={d.get('disabled_by')}")
    if not trouves:
        log("aucune prise-radiateur trouvée, rien à faire")
        return

    # 2. Paquet YAML
    y = ["# Généré au démarrage par gen-radiateurs.py : ne pas modifier à la main.", "",
         "input_number:", "  prix_kwh:", "    name: Prix du kWh", f"    initial: {PRIX_KWH}",
         "    min: 0", "    max: 1", "    step: 0.0001", "    mode: box",
         "    unit_of_measurement: €/kWh", "    icon: mdi:currency-eur", "",
         "sensor:"]
    for r in trouves:
        source = r["power"] or f"sensor.radiateur_{r['s']}_puissance_estimee"
        y += ["  - platform: integration", f"    source: {source}",
              f"    name: {q('Radiateur ' + r['nom'] + ' énergie cumulée')}",
              f"    unique_id: radiateur_{r['s']}_energie_cumulee",
              "    method: left", "    round: 3", "    unit_time: h"]
        if not r["kw"]:
            y += ["    unit_prefix: k"]
        y += ["    max_sub_interval:", "      minutes: 5"]
        r["cumul"] = f"sensor.radiateur_{r['s']}_energie_cumulee"
        r["jour"] = f"sensor.radiateur_{r['s']}_conso_du_jour"
        r["cout"] = f"sensor.radiateur_{r['s']}_cout_du_jour"
        r["etat"] = f"sensor.radiateur_{r['s']}_etat"
        r["w"] = r["power"] or source
    y += ["", "utility_meter:"]
    for r in trouves:
        y += [f"  radiateur_{r['s']}_conso_du_jour:", f"    source: {r['cumul']}",
              f"    name: {q('Radiateur ' + r['nom'] + ' conso du jour')}",
              f"    unique_id: radiateur_{r['s']}_conso_du_jour", "    cycle: daily"]

    def w_expr(r):
        f = "1000 * " if r["kw"] else ""
        return f"({f}(states('{r['w']}') | float(0)))"

    y += ["", "template:", "  - sensor:"]
    for r in trouves:
        if not r["power"]:
            y += [f"      - name: {q('Radiateur ' + r['nom'] + ' puissance estimée')}",
                  f"        unique_id: radiateur_{r['s']}_puissance_estimee",
                  "        unit_of_measurement: W", "        device_class: power", "        state_class: measurement",
                  f"        state: \"{{{{ {r['pmax']} if is_state('{r['switch']}', 'on') else 0 }}}}\""]
        y += [f"      - name: {q('Radiateur ' + r['nom'] + ' coût du jour')}",
              f"        unique_id: radiateur_{r['s']}_cout_du_jour",
              "        unit_of_measurement: €", "        device_class: monetary", "        icon: mdi:currency-eur",
              f"        state: \"{{{{ ((states('{r['jour']}') | float(0)) * (states('input_number.prix_kwh') | float(0))) | round(2) }}}}\"",
              f"      - name: {q('Radiateur ' + r['nom'] + ' coût cumulé')}",
              f"        unique_id: radiateur_{r['s']}_cout_cumule",
              "        unit_of_measurement: €", "        device_class: monetary", "        state_class: total",
              f"        state: \"{{{{ ((states('{r['cumul']}') | float(0)) * (states('input_number.prix_kwh') | float(0))) | round(2) }}}}\"",
              f"        availability: \"{{{{ has_value('{r['cumul']}') }}}}\"",
              f"      - name: {q('Radiateur ' + r['nom'] + ' état')}",
              f"        unique_id: radiateur_{r['s']}_etat",
              "        state: >-",
              f"          {{% if not is_state('{r['switch']}', 'on') %}}Éteint"
              f"{{% elif {w_expr(r)} > 50 %}}Chauffe{{% else %}}Thermostat en pause{{% endif %}}",
              "        icon: >-",
              f"          {{% if not is_state('{r['switch']}', 'on') %}}mdi:radiator-off"
              f"{{% elif {w_expr(r)} > 50 %}}mdi:radiator{{% else %}}mdi:radiator-disabled{{% endif %}}"]
    somme = lambda key: " + ".join(f"(states('{r[key]}') | float(0))" for r in trouves)
    switches = ", ".join(f"'{r['switch']}'" for r in trouves)
    y += ["      - name: Radiateurs Meschers allumés", "        unique_id: radiateurs_meschers_allumes",
          "        icon: mdi:radiator", f"        state: \"{{{{ [{switches}] | select('is_state', 'on') | list | count }}}}\"",
          f"        attributes:", f"          total: \"{len(trouves)}\"",
          "      - name: Radiateurs Meschers puissance", "        unique_id: radiateurs_meschers_puissance",
          "        unit_of_measurement: W", "        device_class: power", "        state_class: measurement",
          f"        state: \"{{{{ ({' + '.join(w_expr(r) for r in trouves)}) | round(0) }}}}\"",
          "      - name: Radiateurs Meschers conso du jour", "        unique_id: radiateurs_meschers_conso_du_jour",
          "        unit_of_measurement: kWh", "        device_class: energy", "        icon: mdi:lightning-bolt",
          f"        state: \"{{{{ ({somme('jour')}) | round(2) }}}}\"",
          "      - name: Radiateurs Meschers coût du jour", "        unique_id: radiateurs_meschers_cout_du_jour",
          "        unit_of_measurement: €", "        device_class: monetary", "        icon: mdi:currency-eur",
          f"        state: \"{{{{ ({somme('cout')}) | round(2) }}}}\"", ""]
    ecrire(PACKAGE, "\n".join(y))
    log(f"paquet écrit : {len(trouves)} radiateur(s)")

    # 3. Tableau de bord
    resume = {"type": "grid", "column_span": 2, "cards": [
        {"type": "heading", "heading": "Aujourd'hui", "icon": "mdi:radiator"},
        {"type": "tile", "entity": "sensor.radiateurs_meschers_allumes", "name": "Allumés", "color": "orange"},
        {"type": "tile", "entity": "sensor.radiateurs_meschers_puissance", "name": "Puissance actuelle", "color": "orange"},
        {"type": "tile", "entity": "sensor.radiateurs_meschers_conso_du_jour", "name": "Énergie du jour", "color": "amber"},
        {"type": "tile", "entity": "sensor.radiateurs_meschers_cout_du_jour", "name": "Coût du jour", "color": "amber"},
        {"type": "tile", "entity": "input_number.prix_kwh", "name": "Prix du kWh", "color": "grey"},
    ]}
    sections = [resume]
    for r in trouves:
        sections.append({"type": "grid", "cards": [
            {"type": "heading", "heading": r["nom"], "icon": "mdi:radiator",
             "badges": [{"type": "entity", "entity": r["etat"], "show_state": True, "show_icon": True}]},
            {"type": "tile", "entity": r["switch"], "name": "Prise", "color": "orange",
             "icon": "mdi:power-socket-fr", "icon_tap_action": {"action": "toggle"},
             "grid_options": {"columns": 12}},
            {"type": "tile", "entity": r["w"], "name": f"Puissance (max {r['pmax']} W)", "color": "orange"},
            {"type": "tile", "entity": r["jour"], "name": "Aujourd'hui", "color": "amber"},
            {"type": "tile", "entity": r["cout"], "name": "Coût du jour", "color": "amber",
             "grid_options": {"columns": 12}},
        ]})
    sections.append({"type": "grid", "column_span": 3, "cards": [
        {"type": "heading", "heading": "Coût par jour · 7 derniers jours", "icon": "mdi:chart-bar"},
        {"type": "statistics-graph", "chart_type": "bar", "period": "day", "days_to_show": 7,
         "stat_types": ["change"], "entities": [f"sensor.radiateur_{r['s']}_cout_cumule" for r in trouves],
         "grid_options": {"columns": "full", "rows": 6}},
        {"type": "heading", "heading": "Marche des radiateurs · 24 h", "heading_style": "subtitle"},
        {"type": "history-graph", "hours_to_show": 24, "entities": [r["etat"] for r in trouves],
         "grid_options": {"columns": "full", "rows": 4}},
    ]})
    vue = {"type": "sections", "title": "Radiateurs", "path": "radiateurs", "icon": "mdi:radiator",
           "max_columns": 3, "sections": sections}
    ecrire_json(f"lovelace.{DASH_ID}", {"version": 1, "minor_version": 1, "key": f"lovelace.{DASH_ID}",
                                         "data": {"config": {"title": DASH_TITRE, "views": [vue]}}})
    tableaux = lire("lovelace_dashboards", {"version": 1, "minor_version": 1, "key": "lovelace_dashboards", "data": {"items": []}})
    items = tableaux.setdefault("data", {}).setdefault("items", [])
    if not any(i.get("id") == DASH_ID for i in items):
        items.append({"id": DASH_ID, "url_path": DASH_URL, "title": DASH_TITRE, "icon": "mdi:radiator",
                      "mode": "storage", "require_admin": False, "show_in_sidebar": True})
        ecrire_json("lovelace_dashboards", tableaux)
    log("tableau de bord à jour")


if __name__ == "__main__":
    main()
