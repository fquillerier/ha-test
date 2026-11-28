FROM ghcr.io/home-assistant/home-assistant:stable
COPY config/configuration.yaml /config/configuration.yaml
EXPOSE 8123
