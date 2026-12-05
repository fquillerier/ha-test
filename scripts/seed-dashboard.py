"""Crée une seule fois le tableau de bord « Chauffage 2 » (carte personnalisée pac-carte).

Lancé au démarrage du conteneur, avant Home Assistant. Ne touche à rien si le
tableau de bord existe déjà ou s'il a déjà été créé une fois (fichier témoin),
pour ne pas le recréer si tu le supprimes.
"""
import json
import os
import sys

CONFIG = "/config"
STORAGE = os.path.join(CONFIG, ".storage")
TEMOIN = os.path.join(CONFIG, ".chauffage2_cree")
URL = "chauffage-2"
ID = "chauffage_2"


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


def main():
    if os.path.exists(TEMOIN):
        return
    if not os.path.exists(os.path.join(STORAGE, "onboarding")):
        print("[chauffage-2] Home Assistant pas encore configuré, rien à faire")
        return
    os.makedirs(STORAGE, exist_ok=True)
    chemin = os.path.join(STORAGE, "lovelace_dashboards")
    tableaux = lire(chemin, {"version": 1, "minor_version": 1, "key": "lovelace_dashboards", "data": {"items": []}})
    items = tableaux.setdefault("data", {}).setdefault("items", [])
    if any(i.get("url_path") == URL or i.get("id") == ID for i in items):
        open(TEMOIN, "w").close()
        return
    items.append({
        "id": ID, "url_path": URL, "title": "Chauffage 2", "icon": "mdi:heat-pump-outline",
        "mode": "storage", "require_admin": False, "show_in_sidebar": True,
    })
    vue = {
        "version": 1, "minor_version": 1, "key": f"lovelace.{ID}",
        "data": {"config": {"views": [{
            "title": "Chauffage", "path": "chauffage", "type": "sections", "max_columns": 2,
            "sections": [
                {"type": "grid", "cards": [{"type": "custom:pac-carte", "titre": "Chauffage 2"}]},
                {"type": "grid", "cards": [{"type": "markdown", "content": (
                    "## Tableau de bord modifiable\n"
                    "Ici, la PAC est une **carte** parmi d'autres.\n\n"
                    "- Crayon en haut à droite → **Modifier** : déplacer la carte, la redimensionner, "
                    "ajouter des cartes Home Assistant à côté (graphique, météo, caméra…).\n"
                    "- Crayon sur la carte : titre et blocs affichés (eau chaude, éco, conso), sans code.\n"
                    "- Le contenu de la carte lui-même reste du code (`www/pac-panel.js`).\n\n"
                    "Supprime cette note quand tu veux."
                )}]},
            ],
        }]}},
    }
    ecrire(os.path.join(STORAGE, f"lovelace.{ID}"), vue)
    ecrire(chemin, tableaux)
    open(TEMOIN, "w").close()
    print("[chauffage-2] tableau de bord créé")


if __name__ == "__main__":
    try:
        main()
    except Exception as err:  # ne jamais bloquer le démarrage
        print(f"[chauffage-2] ignoré : {err}", file=sys.stderr)
