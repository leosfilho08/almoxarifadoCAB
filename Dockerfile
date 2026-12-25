# GAP · Colégio Americano Batista: uma imagem com o servidor e a interface já compilada.
ARG NODE_IMAGE=node:22-bookworm-slim

# ── 1. Interface (React/Vite) ──────────────────────────────────────────────
FROM ${NODE_IMAGE} AS interface
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ── 2. Dependências do servidor (só as de produção) ────────────────────────
FROM ${NODE_IMAGE} AS dependencias
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ── 3. Imagem final ────────────────────────────────────────────────────────
FROM ${NODE_IMAGE}
ENV NODE_ENV=production \
    GAP_DATA_DIR=/dados \
    PORT=4000 \
    TZ=America/Recife
WORKDIR /app/backend
COPY --from=dependencias /app/backend/node_modules ./node_modules
COPY backend/ ./
COPY --from=interface /app/frontend/dist /app/frontend/dist
# fotos, backups, registros, certificados e gap.env ficam no volume /dados
RUN mkdir -p /dados && chown node:node /dados
USER node
VOLUME /dados
EXPOSE 4000 3000 3443
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 CMD ["node", "scripts/healthcheck.js"]
CMD ["node", "index.js"]
