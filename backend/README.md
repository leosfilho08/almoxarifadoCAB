
# Backend para o GAP - Gestão de Almoxarifado e Patrimônio v2.0

Este é um servidor backend robusto feito em Node.js, Express e MongoDB para servir a aplicação frontend do GAP.

## Características

- **API RESTful:** Fornece todos os endpoints necessários para o frontend funcionar.
- **Autenticação JWT:** Sistema de login seguro baseado em JSON Web Tokens.
- **Persistência com MongoDB:** Utiliza o Mongoose para modelar e persistir os dados da aplicação em um banco de dados MongoDB.
- **Validação de Dados:** Usa Joi para validar os dados de entrada nas rotas, garantindo a integridade.
- **Lógica de Negócios:** Contém as regras de negócio, como controle de estoque transacional e validações.

## Como Rodar

### Pré-requisitos

- [Node.js](https://nodejs.org/) (versão 16 ou superior)
- [npm](https://www.npmjs.com/) (geralmente vem com o Node.js)
- [MongoDB](https://www.mongodb.com/try/download/community) (versão 5.0 ou superior)
    - **Importante:** O servidor MongoDB precisa estar rodando localmente antes de iniciar o backend.

### 1. Configuração do Ambiente

Antes de iniciar, você precisa configurar as variáveis de ambiente. Crie um arquivo chamado `.env` na raiz da pasta `backend` com o seguinte conteúdo:

```env
# URI de conexão para o seu banco de dados MongoDB local
MONGO_URI=mongodb://localhost:27017/sga

# Chave secreta para a geração dos tokens JWT. Troque por um valor seguro em produção.
JWT_SECRET=suaChaveSecretaSuperSeguraParaProducao123!

# Porta em que o servidor irá rodar
PORT=4000
```

### 2. Instalação

Navegue até a pasta `backend` no seu terminal e instale as dependências:

```bash
npm install
```

### 3. Execução

**Certifique-se de que o seu servidor MongoDB está em execução.**

Após a instalação, inicie o servidor com o seguinte comando:

```bash
npm start
```

O servidor estará rodando em `http://localhost:4000`. Na primeira vez que for executado com o banco de dados vazio, ele será populado com dados iniciais (seeder).

**Nota:** O frontend está configurado para fazer requisições para `http://localhost:4000`, então não são necessárias alterações de URL.

## Endpoints da API

A API segue o padrão RESTful. Alguns dos principais endpoints incluem:

- `POST /auth/login`: Realiza o login.
- `GET /auth/me`: Verifica a sessão do usuário.
- `GET /products`: Lista todos os produtos.
- `POST /orders`: Cria um novo pedido.
- `PATCH /orders/:id/status`: Atualiza o status de um pedido (e o estoque).
- `GET /admin/export`: Exporta todos os dados do sistema (requer admin).
- `POST /admin/import`: Importa dados para o sistema (requer admin).

... e muitos outros, cobrindo todas as funcionalidades de CRUD para as diferentes entidades do sistema, com autenticação e autorização adequadas.