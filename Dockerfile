FROM node:24-alpine AS ui
WORKDIR /ui
COPY src-ui/package*.json ./
RUN npm ci
COPY src-ui/ ./
RUN npm run build

FROM node:24-alpine AS engine
WORKDIR /engine
COPY src-engine/package*.json ./
RUN npm ci
COPY src-engine/tsconfig.json ./
COPY src-engine/src ./src
RUN npm run build && npm prune --omit=dev

# Match the host's buildkitd version.
FROM moby/buildkit:v0.34.1 AS buildkit

FROM node:24-alpine
RUN apk add --no-cache git
COPY --from=buildkit /usr/bin/buildctl /usr/local/bin/buildctl
WORKDIR /app
COPY --from=engine /engine/package.json ./
COPY --from=engine /engine/node_modules ./node_modules
COPY --from=engine /engine/dist ./dist
COPY --from=ui /ui/dist ./ui
ENV NODE_ENV=production HOST=0.0.0.0 PORT=14000 DATA_DIR=/data UI_DIR=/app/ui
USER 1000
EXPOSE 14000
CMD ["node", "dist/index.js"]
