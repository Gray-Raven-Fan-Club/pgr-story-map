FROM node:24-bookworm-slim
WORKDIR /app
COPY scripts/model/package.json scripts/model/package-lock.json scripts/model/
RUN npm ci --prefix scripts/model --no-audit --no-fund
COPY scripts scripts
COPY src/shared/where.mjs src/shared/where.mjs
COPY server server
