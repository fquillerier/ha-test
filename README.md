# Test Home Assistant sur Render

Essai de Home Assistant (conteneur officiel) sur l'offre gratuite Render.

- `proxy/` : relais nginx qui retire les en-têtes X-Forwarded-* de Render
  (sinon erreur 400 avec Home Assistant 2026.11+).
- `scripts/ha-backup.sh` : sauvegarde de la configuration dans la base
  Postgres Render (variable `DATABASE_URL`), toutes les 15 min, à l'arrêt et via
  le script « Sauvegarder la configuration » ; restauration automatique au démarrage.
- Le service se réveille lui-même toutes les 5 min pour ne pas s'endormir.

⚠️ Chaque modification de ce dépôt redéploie le service.
