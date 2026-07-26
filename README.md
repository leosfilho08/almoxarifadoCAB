<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1ieA_sQUk_BUWTWJ3uuPlWY1HDZdz5qHR

## Run Locally

**Prerequisites:** Node.js 20+ e MongoDB (local ou remoto).

1. Instale as dependências do frontend (raiz) e do backend:
   ```bash
   npm install
   npm --prefix backend install
   ```
2. Configure o backend: copie `backend/.env.example` para `backend/.env` e preencha `MONGO_URI`/`JWT_SECRET`.
3. (Opcional) copie `.env.example` (raiz) para `.env` se precisar apontar o frontend para um backend em outro host — veja `VITE_API_URL`.
4. Rode as duas partes em terminais separados:
   ```bash
   npm --prefix backend start
   npm run dev
   ```
   Ou tudo de uma vez com `npm run dev:full` (usa `concurrently`).

## Rodar com Docker

Alternativa que sobe frontend, backend e MongoDB juntos, sem precisar instalar Node/Mongo localmente:

1. Copie `.env.example` (raiz) para `.env` e defina pelo menos `JWT_SECRET` (o backend recusa iniciar sem uma chave forte).
2. `docker compose up --build`
3. Acesse `http://localhost` (frontend) — o backend fica em `http://localhost:4000`.
