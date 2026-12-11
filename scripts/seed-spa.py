"""Crée une seule fois le tableau de bord « Spa » (carte custom:spa-carte + historique + réglages).

Lancé au démarrage du conteneur, avant Home Assistant. Ne touche à rien si le tableau de bord existe
déjà ou s'il a déjà été créé une fois (fichier témoin), pour ne pas le recréer si tu le supprimes.
Les identifiants sensor.spa_… sont ceux que publient le module et le simulateur ; la carte, elle,
retrouve ses entités par identifiant unique.
"""
import json
import os
import sys

STORAGE = "/config/.storage"
TEMOIN = "/config/.spa_tableau_cree"
ID, URL, NOM = "spa", "spa", "Spa"


def lire(chemin, defaut):
    try:
        with open(chemin, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return defaut


def ecrire(chemin, donnees):
    tmp = chemin + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(donnees, f, ensure_ascii=False, indent=2)
    os.replace(tmp, chemin)


def attr(entite, a, nom, suffixe=""):
    return {"type": "attribute", "entity": entite, "attribute": a, "name": nom, **({"suffix": suffixe} if suffixe else {})}


VUES = [
    {"title": "Spa", "path": "spa", "type": "sections", "max_columns": 2, "sections": [
        {"type": "grid", "cards": [{"type": "custom:spa-carte"}]},
    ]},
    {"title": "Historique", "path": "historique", "type": "sections", "max_columns": 2, "sections": [
        {"type": "grid", "cards": [
            {"type": "history-graph", "title": "Température (48 h)", "hours_to_show": 48,
             "entities": [{"entity": "sensor.spa_temperature", "name": "Eau"}, {"entity": "sensor.spa_consigne", "name": "Consigne"}]},
            {"type": "history-graph", "title": "Chauffe, filtration, mode (48 h)", "hours_to_show": 48,
             "entities": [{"entity": "binary_sensor.spa_chauffe"}, {"entity": "binary_sensor.spa_filtration"}, {"entity": "select.spa_mode"}]},
        ]},
        {"type": "grid", "cards": [
            {"type": "statistics-graph", "title": "Eau sur 30 jours", "entities": ["sensor.spa_temperature"],
             "days_to_show": 30, "period": "day", "stat_types": ["min", "mean", "max"], "chart_type": "line"},
            {"type": "logbook", "title": "Journal", "hours_to_show": 48,
             "target": {"entity_id": ["select.spa_mode", "sensor.spa_bain", "sensor.spa_derniere_commande", "sensor.spa_affichage"]}},
        ]},
    ]},
    {"title": "Réglages", "path": "reglages", "type": "sections", "max_columns": 2, "sections": [
        {"type": "grid", "cards": [
            {"type": "entities", "title": "Veille et filtration", "entities": [
                {"entity": "number.spa_consigne_hors_gel"},
                {"entity": "sensor.spa_cycles_filtration"},
                attr("sensor.spa_cycles_filtration", "spa_clock", "Horloge du spa"),
                attr("sensor.spa_bain", "heat_rate", "Vitesse de chauffe", " °C/h"),
                attr("sensor.spa_bain", "cool_rate", "Vitesse de refroidissement", " °C/h"),
            ]},
            {"type": "entities", "title": "Commandes", "entities": [
                {"entity": "sensor.spa_derniere_commande"},
                {"entity": "button.spa_inverser_affichage"},
                {"entity": "sensor.spa_affichage"},
            ]},
        ]},
        {"type": "grid", "cards": [
            {"type": "entities", "title": "Module", "entities": [
                {"entity": "sensor.spa_module", "name": "Version installée"},
                {"entity": "sensor.spa_derniere_version", "name": "Dernière version"},
                {"entity": "binary_sensor.spa_mise_a_jour_disponible", "name": "Mise à jour disponible"},
                {"entity": "script.spa_installer_mise_a_jour", "name": "Installer la mise à jour"},
                attr("sensor.spa_module", "rssi", "Wi-Fi", " dBm"),
                attr("sensor.spa_module", "uptime_h", "En marche depuis", " h"),
                attr("sensor.spa_module", "heap_kb", "Mémoire libre", " Ko"),
                attr("sensor.spa_module", "ip", "Adresse"),
            ]},
            {"type": "markdown", "content": (
                "**Page de secours du module** : "
                "[http://{{ state_attr('sensor.spa_module', 'ip') }}](http://{{ state_attr('sensor.spa_module', 'ip') }}) "
                "(réseau, MQTT, mise à jour, journal ; accessible seulement depuis la maison).")},
        ]},
    ]},
]


def main():
    if os.path.exists(TEMOIN):
        return
    if not os.path.exists(os.path.join(STORAGE, "onboarding")):
        print("[spa] Home Assistant pas encore configuré, rien à faire")
        return
    chemin = os.path.join(STORAGE, "lovelace_dashboards")
    tableaux = lire(chemin, {"version": 1, "minor_version": 1, "key": "lovelace_dashboards", "data": {"items": []}})
    items = tableaux.setdefault("data", {}).setdefault("items", [])
    if any(i.get("url_path") == URL or i.get("id") == ID for i in items):
        open(TEMOIN, "w").close()
        return
    items.append({"id": ID, "url_path": URL, "title": NOM, "icon": "mdi:hot-tub",
                  "mode": "storage", "require_admin": False, "show_in_sidebar": True})
    ecrire(os.path.join(STORAGE, f"lovelace.{ID}"),
           {"version": 1, "minor_version": 1, "key": f"lovelace.{ID}", "data": {"config": {"views": VUES}}})
    ecrire(chemin, tableaux)
    open(TEMOIN, "w").close()
    print("[spa] tableau de bord créé")


if __name__ == "__main__":
    try:
        main()
    except Exception as err:  # ne jamais bloquer le démarrage
        print(f"[spa] ignoré : {err}", file=sys.stderr)
