# Perseia/Swift-Tuttle: Spielserver samt Client in einem schlanken Image.
# Bauen: docker build -t swift-tuttle .   Starten: siehe deploy/docker-compose.yml

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG GIT_REV=ohne-git
RUN GIT_REV=${GIT_REV} npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=7400 DATA_DIR=/data
COPY package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 7400
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:7400/health >/dev/null || exit 1
# exec-Form, damit SIGUSR2 (Neustart mit Ansage) und SIGTERM direkt bei node ankommen
CMD ["node", "--disable-warning=ExperimentalWarning", "dist/server/src/main.js"]
