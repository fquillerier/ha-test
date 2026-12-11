# Test Home Assistant sur Render

Essai de Home Assistant (conteneur officiel) sur l'offre gratuite Render.

- `proxy/` : relais nginx qui retire les en-têtes X-Forwarded-* de Render
  (sinon erreur 400 avec Home Assistant 2026.11+).
- `scripts/ha-backup.sh` : sauvegarde de la configuration dans la base
  Postgres Render (variable `DATABASE_URL`), toutes les 15 min, à l'arrêt et via
  le script « Sauvegarder la configuration » ; restauration automatique au démarrage.
- `custom_components/overkiz` : fork de l'intégration Overkiz (HA 2026.12.0)
  qui ajoute pour la PAC Hitachi Yutaki (Hi Kumo) les capteurs manquants
  (compresseur, températures d'eau, état, dégivrage…) et les réglages
  (marche/arrêt PAC, circuits, ECS, chaud/froid, vacances, abaissement éco,
  consignes d'eau, anti-légionellose). Les ajouts sont repérés par
  « Fork local » dans le code.
- `www/pac-panel.js` : carte `custom:pac-carte` (reprise de la page Accueil de
  l'app Chauffage sur les entités du fork), chargée partout via
  `frontend.extra_module_url`. Utilisée dans le tableau de bord
  « Yutaki S Combi 4 HP » (ex « Chauffage 2 », créé une fois au démarrage par
  `scripts/seed-dashboard.py`, qui le renomme aussi). L'ancien panneau
  « Chauffage » du menu a été retiré.
- **Spa** : `mqtt/` broker Mosquitto interne (127.0.0.1 seulement, invisible
  depuis Internet) et `scripts/spa-sim.py`, simulateur du module spa
  (firmware 4.1.0) qui publie les mêmes entités Home Assistant (`sensor.spa_…`,
  `select.spa_mode`…) et répond aux mêmes commandes. L'intégration MQTT reliée
  à ce broker est ajoutée une fois au démarrage (`scripts/seed-mqtt.py`).
  `SIM_SPEED` (variable Render) accélère le temps de l'eau.
- `www/spa-carte.js` : carte `custom:spa-carte` (reprise de l'accueil de l'app du
  module), dans le tableau de bord « Spa » créé une fois par `scripts/seed-spa.py`
  (vues Spa, Historique, Réglages). `packages/spa.yaml` : dernière version sur
  GitHub et script « Installer la mise à jour du spa ».
- Le service se réveille lui-même toutes les 5 min pour ne pas s'endormir.

⚠️ Chaque modification de ce dépôt redéploie le service.
