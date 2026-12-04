#!/bin/sh
# Sauvegarde / restauration de la configuration Home Assistant dans Postgres (Render).
# Usage : ha-backup.sh save | restore
# Sans variable DATABASE_URL, le script ne fait rien.
set -u
CONFIG=/config
TABLE=ha_backups
KEEP=20

log() { echo "[ha-backup] $*"; }

# s6-overlay ne transmet pas toujours les variables du conteneur : on les relit.
ENVDIR=/run/s6/container_environment
for v in DATABASE_URL RENDER_EXTERNAL_URL; do
  eval "cur=\${$v:-}"
  if [ -z "$cur" ] && [ -r "$ENVDIR/$v" ]; then export "$v=$(cat "$ENVDIR/$v")"; fi
done

[ -n "${DATABASE_URL:-}" ] || { log "DATABASE_URL absente, rien à faire"; exit 0; }

psql_q() { PGOPTIONS="-c client_min_messages=warning" psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qAt "$@"; }

psql_q -c "CREATE TABLE IF NOT EXISTS $TABLE (
  id bigserial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  reason text,
  data text NOT NULL)" || { log "base injoignable"; exit 1; }

case "${1:-}" in
  save)
    # Rien à sauvegarder tant que le compte n'est pas créé
    if [ ! -s "$CONFIG/.storage/onboarding" ]; then
      log "Home Assistant pas encore configuré, sauvegarde ignorée"; exit 0
    fi
    TMP=$(mktemp)
    # Configuration seulement : pas d'historique (base .db), ni du fichier YAML
    # fourni par l'image, ni des sauvegardes internes.
    tar czf "$TMP" -C "$CONFIG" \
      --exclude='./home-assistant_v2.db*' --exclude='./configuration.yaml' \
      --exclude='./backups' --exclude='./deps' --exclude='./custom_components' --exclude='./www' --exclude='./tts' \
      --exclude='*.log*' --exclude='./.storage/http' . 2>/dev/null
    printf '%s\t%s\n' "${2:-manuelle}" "$(base64 -w0 "$TMP")" \
      | psql_q -c "\copy $TABLE(reason, data) FROM STDIN" \
      && log "sauvegarde enregistrée ($(du -h "$TMP" | cut -f1), ${2:-manuelle})"
    rm -f "$TMP"
    psql_q -c "DELETE FROM $TABLE WHERE id NOT IN (SELECT id FROM $TABLE ORDER BY id DESC LIMIT $KEEP)"
    ;;
  restore)
    if [ -s "$CONFIG/.storage/onboarding" ]; then
      log "configuration déjà présente, pas de restauration"; exit 0
    fi
    TMP=$(mktemp)
    psql_q -c "SELECT data FROM $TABLE ORDER BY id DESC LIMIT 1" | base64 -d > "$TMP" 2>/dev/null
    if [ -s "$TMP" ] && tar xzf "$TMP" -C "$CONFIG"; then
      log "configuration restaurée depuis la dernière sauvegarde"
    else
      log "aucune sauvegarde trouvée, démarrage à neuf"
    fi
    rm -f "$TMP"
    ;;
  *) echo "usage: $0 save|restore"; exit 2 ;;
esac
