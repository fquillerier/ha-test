FROM ghcr.io/home-assistant/home-assistant:stable

# Relais nginx devant Home Assistant : Render ajoute des en-têtes X-Forwarded-*
# que Home Assistant 2026.11+ refuse (erreur 400) tant que les réglages de proxy
# ne sont pas confirmés dans l'interface. nginx les retire avant de transmettre.
RUN apk add --no-cache nginx
COPY proxy/nginx.conf /etc/nginx/ha-proxy.conf
COPY proxy/run /etc/services.d/nginx/run
RUN chmod +x /etc/services.d/nginx/run

COPY config/configuration.yaml /config/configuration.yaml

# Render envoie le trafic sur ce port (variable PORT=10000)
EXPOSE 10000
