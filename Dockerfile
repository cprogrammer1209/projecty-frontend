# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npx ng build

FROM nginx:1.27-alpine
# The browser calls the API gateway directly. API_GATEWAY_URL is the address as the browser sees it (not a name that only
# resolves inside Docker); docker/40-write-config.sh writes it into /config.json when the container starts.
ENV API_GATEWAY_URL=http://localhost:8080
# The Automation micro-frontend's remoteEntry.json, as the browser reaches it (empty: the Automation module is hidden).
ENV AUTOMATION_REMOTE_URL=
# The API docs site, as the browser reaches it (empty: no API docs link in Settings > Developer).
ENV API_DOCS_URL=
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY docker/40-write-config.sh /docker-entrypoint.d/40-write-config.sh
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
