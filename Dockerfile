# Estágio 1: build estático do frontend (Vite)
FROM node:20-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# VITE_API_URL é embutida no build estático (Vite resolve import.meta.env em
# build-time, não em runtime) — se não for passada, o app usa o fallback
# dinâmico baseado no host atual (ver lib/api.ts).
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

# Estágio 2: serve os arquivos estáticos com nginx
FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
