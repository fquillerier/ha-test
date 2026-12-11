# Version figée : le fork custom_components/overkiz est basé sur 2026.12.0.
# Pour monter de version, mettre à jour le fork en même temps.
FROM ghcr.io/home-assistant/home-assistant:2026.12.0

# Relais nginx devant Home Assistant : Render ajoute des en-têtes X-Forwarded-*
# que Home Assistant 2026.11+ refuse (erreur 400) tant que les réglages de proxy
# ne sont pas confirmés dans l'interface. nginx les retire avant de transmettre.
# Client Postgres pour sauvegarder la configuration dans la base Render.
RUN apk add --no-cache nginx postgresql-client tar coreutils curl mosquitto
COPY proxy/nginx.conf /etc/nginx/ha-proxy.conf
COPY proxy/run /etc/services.d/nginx/run

# Sauvegarde / restauration automatique de la configuration
COPY scripts/ha-backup.sh /usr/local/bin/ha-backup.sh
COPY scripts/ha-layout.py /usr/local/bin/ha-layout.py
COPY scripts/gen-temperatures.py /usr/local/bin/gen-temperatures.py
COPY scripts/gen-radiateurs.py /usr/local/bin/gen-radiateurs.py
COPY scripts/cont-init-restore /etc/cont-init.d/10-ha-restore
COPY scripts/cont-finish-save /etc/cont-finish.d/10-ha-save
COPY scripts/keeper-run /etc/services.d/keeper/run
RUN chmod +x /etc/services.d/nginx/run /usr/local/bin/ha-backup.sh \
    /etc/cont-init.d/10-ha-restore /etc/cont-finish.d/10-ha-save \
    /etc/services.d/keeper/run

COPY config/configuration.yaml /config/configuration.yaml

# Intégrations personnalisées (fork Overkiz pour la PAC Hitachi). Copiées dans
# /config au démarrage, après la restauration, pour que l'image ait le dernier mot.
COPY custom_components /opt/custom_components
# Fichiers servis sous /local (panneau « Chauffage »)
COPY www /opt/www
COPY scripts/seed-dashboard.py /usr/local/bin/seed-dashboard.py

# Spa : broker MQTT interne (127.0.0.1 uniquement) et simulateur du module, pour la carte spa-carte
COPY mqtt/mosquitto.conf /etc/mosquitto/ha-test.conf
COPY mqtt/mosquitto-run /etc/services.d/mosquitto/run
COPY mqtt/spa-sim-run /etc/services.d/spa-sim/run
COPY scripts/spa-sim.py /usr/local/bin/spa-sim.py
COPY scripts/seed-mqtt.py /usr/local/bin/seed-mqtt.py
COPY scripts/seed-spa.py /usr/local/bin/seed-spa.py
COPY packages/spa.yaml /opt/packages/spa.yaml
RUN chmod +x /etc/services.d/mosquitto/run /etc/services.d/spa-sim/run

# Render envoie le trafic sur ce port (variable PORT=10000)
EXPOSE 10000
