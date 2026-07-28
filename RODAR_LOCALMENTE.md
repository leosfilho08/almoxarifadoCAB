# Como rodar o sistema (manual vs Docker)

Este documento existe para responder a uma dúvida concreta: **o Docker mudou a forma como eu rodava o projeto?** Resposta curta: **não** — as duas formas convivem, são independentes, e você pode continuar rodando manualmente como sempre fez. O Docker é só uma alternativa que empacota tudo (frontend, backend e MongoDB) para quem não quer instalar Node/Mongo na máquina.

## Diagnóstico do problema de conexão que você teve

O motivo mais provável de "a versão do GitHub não conecta" é este: o backend **nunca deve ter um arquivo `backend/.env` versionado no git** (por segurança — ele teria segredos reais). Então, ao clonar/atualizar o projeto, você sempre parte de `backend/.env.example` e precisa copiá-lo manualmente:

```bash
cp backend/.env.example backend/.env
```

Até esta correção, se você esquecesse esse passo, o backend **silenciosamente** usava os valores de exemplo do `.env.example` (incluindo um `MONGO_URI` de exemplo, `mongodb://127.0.0.1:27017/almoxarifadoCAB`) em vez de avisar que faltava configuração. Isso troca de banco sem avisar: como o banco "almoxarifadoCAB" está vazio na primeira vez, o `seeder.js` detecta 0 usuários e **popula automaticamente com dados de demonstração** (admin/admin, produtos de exemplo etc.) — dando a impressão de que a aplicação nova "não vê" os seus dados reais, quando na verdade ela só se conectou a um banco diferente do que você espera.

Corrigi isso: agora, se `backend/.env` não existir, o servidor **não** usa o `.env.example` como configuração real — ele avisa no log e deixa a validação de ambiente falhar com uma mensagem clara si faltar algo essencial (`JWT_SECRET`, `MONGO_URI`).

**Ação que você precisa tomar:** confirme qual é o nome do banco/URI onde estão os seus dados reais hoje (rode `mongosh` e `show dbs` para ver, ou olhe o que está no `backend/.env` da sua máquina Linux atual) e garanta que `backend/.env` aponte exatamente para ele.

## Opção 1 — Manual (o que você já faz hoje)

Nada muda aqui. Continua sendo:

```bash
# Terminal 1 — frontend
npm install
npm run dev

# Terminal 2 — backend (precisa do MongoDB já rodando)
cd backend
npm install
npm start
```

Pré-requisito: `backend/.env` com `MONGO_URI` apontando para o seu MongoDB local (ex: `mongodb://127.0.0.1:27017/sga`, ou o nome de banco que você já usa) e um `JWT_SECRET` forte.

Para parar: `Ctrl+C` em cada terminal. O MongoDB (se instalado como serviço do sistema, ex: `systemctl`) continua rodando independentemente — vocês não precisa (nem deve) pará-lo toda vez.

## Opção 2 — Docker (novo, opcional)

O `docker-compose.yml` sobe **três containers**: `mongo`, `backend` e `frontend` (servido via nginx na porta 80). É uma opção "tudo em um" para quem não quer instalar Node/Mongo na máquina — não é obrigatório migrar para ela.

### Configuração (uma vez só)

```bash
cp .env.example .env
# edite o .env na raiz e defina pelo menos:
#   JWT_SECRET=<gere com: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))">
```

### Iniciar

```bash
npm run docker:up
# equivalente a: docker compose up --build -d
```

### Parar

```bash
npm run docker:down
# equivalente a: docker compose down
```

Isso para e remove os containers, mas **não apaga os dados** — eles ficam no volume nomeado `mongo-data` (`docker-compose.yml`), que sobrevive a `docker compose down`. Só some com `docker compose down -v`.

### Ver logs

```bash
npm run docker:logs
```

### Conectar ao MongoDB do Docker

O Mongo do compose expõe a porta `27017` no host, então mesmo de fora do container dá para usar `mongosh mongodb://localhost:27017`. Dentro do compose, o backend se conecta via `mongodb://mongo:27017/sga` (nome do serviço, não `localhost` — é assim que containers se enxergam na rede interna do compose).

## Importante: não misture as duas formas ao mesmo tempo

O Mongo do Docker tenta ocupar a porta `27017` no host. Se você já tem um `mongod` local rodando nessa porta (instalado direto no Linux), o `docker compose up` vai falhar ao subir o container do Mongo (conflito de porta) — pare o serviço local antes (`sudo systemctl stop mongod`) ou rode apenas uma das duas formas por vez.

## Qual usar?

- **Continue manual** se já está funcionando e você só precisa garantir que `backend/.env` aponta para o Mongo certo (é provavelmente só isso que faltava).
- **Use Docker** se quiser eliminar a necessidade de instalar/gerenciar o MongoDB e o Node diretamente na máquina Linux, ou for implantar em outro servidor do zero.
