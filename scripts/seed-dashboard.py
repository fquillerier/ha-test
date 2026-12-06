"""Crée une seule fois le tableau de bord de la PAC (carte personnalisée pac-carte).

Ancien nom « Chauffage 2 » : renommé au démarrage en NOM, si le titre n'a pas
été changé entre-temps (seuls les titres sont touchés).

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
NOM = "Yutaki S Combi 4 HP"
ANCIEN = "Chauffage 2"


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


def renommer():
    """Renomme « Chauffage 2 » en NOM (tableau de bord et titre de la carte)."""
    chemin = os.path.join(STORAGE, "lovelace_dashboards")
    tableaux = lire(chemin, None)
    if not tableaux:
        return
    change = False
    for i in tableaux.get("data", {}).get("items", []):
        if (i.get("url_path") == URL or i.get("id") == ID) and i.get("title") == ANCIEN:
            i["title"] = NOM
            change = True
    if change:
        ecrire(chemin, tableaux)
    vue_chemin = os.path.join(STORAGE, f"lovelace.{ID}")
    vue = lire(vue_chemin, None)
    if vue:
        texte = json.dumps(vue, ensure_ascii=False)
        nouveau = texte.replace('"titre": "Chauffage 2"', f'"titre": "{NOM}"')
        if nouveau != texte:
            ecrire(vue_chemin, json.loads(nouveau))
            change = True
    if change:
        print(f"[chauffage-2] renommé en « {NOM} »")


def main():
    renommer()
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
        "id": ID, "url_path": URL, "title": NOM, "icon": "mdi:heat-pump-outline",
        "mode": "storage", "require_admin": False, "show_in_sidebar": True,
    })
    vue = {
        "version": 1, "minor_version": 1, "key": f"lovelace.{ID}",
        "data": {"config": {"views": [{
            "title": "Chauffage", "path": "chauffage", "type": "sections", "max_columns": 2,
            "sections": [
                {"type": "grid", "cards": [{"type": "custom:pac-carte", "titre": NOM}]},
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
