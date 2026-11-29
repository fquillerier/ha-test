FROM ghcr.io/home-assistant/home-assistant:stable

# Relais nginx devant Home Assistant : Render ajoute des en-têtes X-Forwarded-*
# que Home Assistant 2026.11+ refuse (erreur 400) tant que les réglages de proxy
# ne sont pas confirmés dans l'interface. nginx les retire avant de transmettre.
# Client Postgres pour sauvegarder la configuration dans la base Render.
RUN apk add --no-cache nginx postgresql-client tar coreutils curl
COPY proxy/nginx.conf /etc/nginx/ha-proxy.conf
COPY proxy/run /etc/services.d/nginx/run

# Sauvegarde / restauration automatique de la configuration
COPY scripts/ha-backup.sh /usr/local/bin/ha-backup.sh
COPY scripts/cont-init-restore /etc/cont-init.d/10-ha-restore
COPY scripts/cont-finish-save /etc/cont-finish.d/10-ha-save
COPY scripts/keeper-run /etc/services.d/keeper/run
RUN chmod +x /etc/services.d/nginx/run /usr/local/bin/ha-backup.sh \
    /etc/cont-init.d/10-ha-restore /etc/cont-finish.d/10-ha-save \
    /etc/services.d/keeper/run

COPY config/configuration.yaml /config/configuration.yaml

# Render envoie le trafic sur ce port (variable PORT=10000)
EXPOSE 10000
