#!/bin/sh
# Runs when the container starts (the nginx image executes everything in /docker-entrypoint.d/).
# Tells the Angular app where the API gateway is (the browser calls API_GATEWAY_URL directly) and where the Automation
# micro-frontend is (AUTOMATION_REMOTE_URL, the address of its remoteEntry.json; empty hides the Automation module).
set -e
printf '{"apiBaseUrl":"%s","automationRemoteUrl":"%s"}\n' "${API_GATEWAY_URL%/}" "${AUTOMATION_REMOTE_URL}" > /usr/share/nginx/html/config.json
