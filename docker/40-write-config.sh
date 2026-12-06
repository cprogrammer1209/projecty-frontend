#!/bin/sh
# Runs when the container starts (the nginx image executes everything in /docker-entrypoint.d/).
# Tells the Angular app where the API gateway is (the browser calls API_GATEWAY_URL directly) and where the Automation
# micro-frontend is (AUTOMATION_REMOTE_URL, the address of its remoteEntry.json; empty hides the Automation module), and where the API docs site is (API_DOCS_URL; empty hides the link).
set -e
printf '{"apiBaseUrl":"%s","automationRemoteUrl":"%s","apiDocsUrl":"%s"}\n' "${API_GATEWAY_URL%/}" "${AUTOMATION_REMOTE_URL}" "${API_DOCS_URL%/}" > /usr/share/nginx/html/config.json
