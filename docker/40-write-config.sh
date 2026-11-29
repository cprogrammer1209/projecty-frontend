#!/bin/sh
# Runs when the container starts (the nginx image executes everything in /docker-entrypoint.d/).
# Tells the Angular app where the API gateway is: the browser calls API_GATEWAY_URL directly.
set -e
printf '{"apiBaseUrl":"%s"}\n' "${API_GATEWAY_URL%/}" > /usr/share/nginx/html/config.json
