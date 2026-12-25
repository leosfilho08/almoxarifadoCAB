# GAP · Gestão de Almoxarifado e Patrimônio — Colégio Americano Batista (v3)

Sistema web para pedidos de material, controle de estoque, entradas por nota fiscal (inclusive XML de NF-e), etiquetas com QR Code, inventário patrimonial com **Fichas de Identificação do Setor**, relatórios semanais/mensais e backup/restauração do banco de dados.

> Tecnologias: **Node.js + Express + MongoDB (Mongoose)** no servidor e **React 19 + Vite + Tailwind CSS** na interface.

---

## Sumário
1. [Novidades da versão 3](#1-novidades-da-versão-3)
2. [Requisitos](#2-requisitos)
3. [Estrutura de pastas](#3-estrutura-de-pastas)
4. [Instalação rápida (Windows)](#4-instalação-rápida-windows) · [Instalação no Linux](#4-b-instalação-no-linux-ubuntudebian)
5. [Restaurar o backup do MongoDB Compass](#5-restaurar-o-backup-do-mongodb-compass)
6. [Importar a planilha patrimonial (fichas, locais e setores)](#6-importar-a-planilha-patrimonial)
7. [Acesso pela rede e QR Codes](#7-acesso-pela-rede-e-qr-codes)
8. [Como usar os novos recursos](#8-como-usar-os-novos-recursos)
9. [Backups de rotina](#9-backups-de-rotina)
10. [Enviar o projeto para o GitHub](#10-enviar-o-projeto-para-o-github)
11. [Desenvolvimento](#11-desenvolvimento)
12. [Solução de problemas](#12-solução-de-problemas)
13. [Referência da API](#13-referência-da-api)

---

## 1. Novidades da versão 3

| Área | O que mudou |
|---|---|
| **Retirada fracionada** | Produtos podem ser pedidos em **parte da embalagem** (ex.: 5 folhas de um pacote de 50). O estoque passa a mostrar *pacotes fechados + unidades avulsas* (ex.: `9 Pacote + 45 Folha`). |
| **Pedidos** | Botão **Adicionar itens** em pedidos pendentes (operador e administrador); na tela *Novo pedido* é possível enviar os itens para um pedido pendente já existente. Filtros por status/setor, busca e fila de pendentes (mais antigos primeiro). |
| **Relatórios** | Nova aba **Saídas e reposições** com período **semanal** ou **mensal**: saídas detalhadas, ranking de **mais saída** e de **mais reposição**, gráfico diário, prévia na tela, PDF e Excel (CSV). Relatórios antigos reescritos (muito mais rápidos). |
| **Tema escuro** | Claro / Escuro / Seguir o sistema, aplicado em **todas** as telas (inclusive as antigas), sem “piscar” ao abrir. |
| **Interface do operador** | Painel próprio com atalho “Fazer novo pedido”, busca instantânea, filtro por categoria, quantidade e unidade escolhidas antes de adicionar, carrinho que não se perde ao trocar de tela, último setor lembrado e versão para celular. |
| **Patrimônio** | Tabela paginada com filtros (setor, local, status, classificação), campos **Classificação contábil**, **Nota fiscal** e **Observações**; nova tela **Fichas de setor** (modelo da `ficha_patrimonial_4.html`) gerada a partir do banco, por local ou por setor, com impressão em lote. |
| **Backup** | Restauração pela tela ou por script de arquivos do **MongoDB Compass**, **mongoexport**, **mongodump (.bson)** e backups do sistema (inclusive o formato antigo). Backup completo agora inclui patrimônio. |
| **Performance** | Tailwind compilado (antes era gerado no navegador), telas carregadas sob demanda, compressão gzip, consultas `lean` com índices, atualização apenas dos dados alterados, sincronização leve em segundo plano e relatórios calculados no servidor. |
| **Correções** | Observações do pedido não eram salvas; operador podia editar pedido de outro usuário; excluir/editar nota fiscal não ajustava o estoque; exclusão de fornecedor não funcionava; QR Code público quebrado; locais/responsáveis acessíveis sem login; QR Codes dependiam de um site externo. |

---

> **Manual do usuário (versão 3.2, 11 páginas):** `docs/GAP-Manual-do-Usuario.pdf` — passo a passo do **Solicitante** (pedido por QR e com login, retirada fracionada, acompanhar pedidos, confirmar recebimento) e do **Administrador** (produtos, entradas/cupom fiscal, pedidos, etiquetas, inventário, patrimônio, relatórios, setores, usuários e backup), com rotina sugerida e solução de problemas. Imprima e deixe uma cópia no balcão.

## 2. Requisitos

* **Node.js 18 ou superior** (recomendado 20 LTS ou 22 LTS) — https://nodejs.org
* **MongoDB Community Server 6, 7 ou 8** — https://www.mongodb.com/try/download/community (instale “como serviço”)
* **MongoDB Compass** (opcional, para visualizar/exportar dados)
* Navegador atualizado (Chrome, Edge ou Firefox)

> As dependências (`node_modules`) **já estão incluídas no pacote .zip** (servidor e interface, com os binários para Windows e Linux). Não é preciso baixar nada para rodar.

---

## 3. Estrutura de pastas

```
gap-cab/
├─ INICIAR.bat               ← inicia o sistema (Windows)
├─ RESTAURAR-BACKUP.bat      ← restaura backup do Compass/mongodump
├─ IMPORTAR-PLANILHA.bat     ← importa a planilha patrimonial (1.415 bens)
├─ FAZER-BACKUP.bat          ← gera backup em backend/backups
├─ ENVIAR-GITHUB.bat         ← envia o projeto para o seu GitHub
├─ iniciar.sh / restaurar-backup.sh / fazer-backup.sh
├─ importar-planilha.sh / enviar-github.sh          ← mesmas tarefas no Linux/macOS
├─ instalar-servico.sh      ← instala como serviço (systemd) no Linux
├─ agendar-backup.sh        ← agenda backup diário (cron) no Linux
├─ scripts-linux/_comum.sh  ← funções compartilhadas dos scripts Linux
├─ backend/
│  ├─ .env / .env.example    ← configuração (banco, porta, chave)
│  ├─ index.js               ← servidor (API em /api + interface compilada)
│  ├─ config/ models/ controllers/ routes/ middleware/ validators/ utils/
│  ├─ scripts/               ← restore-backup, backup, import-planilha, create-indexes
│  └─ data/patrimonio_planilha.json   ← dados extraídos da ficha patrimonial
├─ frontend/
│  ├─ src/ (pages, components, context, hooks, lib)
│  ├─ dist/                  ← interface já compilada (servida pelo backend)
│  └─ scripts/gen-dark-overrides.mjs  ← gera o ajuste de cores do tema escuro
└─ docs/ficha_patrimonial_4_original.html
```

---

## 4. Instalação rápida (Windows)

1. Instale o **Node.js** e o **MongoDB Community** (como serviço).
2. Extraia o `.zip` em uma pasta fixa, por exemplo `C:\GAP`.
3. Confira `backend\.env` (o padrão já funciona):
   ```env
   MONGO_URI=mongodb://127.0.0.1:27017/gap_cab
   JWT_SECRET=troque-esta-chave-por-um-texto-longo-e-secreto
   PORT=4000
   WEB_PORT=3000
   ```
   > **Importante:** a versão antiga usava `mongodb://localhost:27017/` **sem nome de banco**, e nesse caso o MongoDB grava no banco **`test`**. Veja no Compass em qual banco estão os dados atuais. Para continuar usando aquele banco, acrescente `MONGO_DB=test`.
4. **Antes do primeiro início**, restaure o backup (seção 5) — assim o banco já nasce com os dados reais.
5. Dê dois cliques em **`INICIAR.bat`** e acesse **http://localhost:4000**.
6. Login inicial (somente se o banco estiver vazio): **admin / admin** e **operador / 123**. Troque as senhas em *Administração → Usuários*.

Para manter o sistema sempre ligado, use o **Agendador de Tarefas** do Windows (“Ao iniciar o computador” → `C:\GAP\INICIAR.bat`) ou o `pm2` (`npm i -g pm2 && pm2 start backend/index.js --name gap`). No Linux, use o serviço do systemd (seção 4-B).

---

## 4-B. Instalação no Linux (Ubuntu/Debian)

Os mesmos recursos dos arquivos `.bat` existem em scripts `.sh`. Todos aceitam ser executados de qualquer pasta e criam o `backend/.env` automaticamente na primeira vez.

```bash
# 1. Node.js 22 LTS e MongoDB (exemplo Ubuntu)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs
sudo apt-get install -y mongodb-org   # ou siga: https://www.mongodb.com/docs/manual/administration/install-on-linux/
sudo systemctl enable --now mongod

# 2. Projeto
unzip GAP-CAB-v3-completo.zip -d /opt && cd /opt/gap-cab
chmod +x *.sh scripts-linux/*.sh      # só se o zip tiver perdido as permissões

# 3. Restaurar o backup e importar a planilha (antes do primeiro início)
./restaurar-backup.sh                 # modo interativo (pergunta pasta e modo)
./restaurar-backup.sh ~/backup-gap --replace --yes   # sem perguntas
./importar-planilha.sh

# 4. Iniciar
./iniciar.sh                          # Ctrl+C encerra
```

Deixar rodando sempre (serviço do systemd, inicia junto com o computador e se recupera de falhas):

```bash
sudo ./instalar-servico.sh            # opcionalmente: sudo ./instalar-servico.sh usuario
sudo systemctl status gap-cab         # situação
sudo systemctl restart gap-cab        # reiniciar
journalctl -u gap-cab -f              # registros em tempo real
sudo ufw allow 4000/tcp               # liberar no firewall, se estiver ativo
```

Backup diário automático às 22h, mantendo os últimos 30 dias:

```bash
./agendar-backup.sh                   # destino padrão: backend/backups
./agendar-backup.sh /mnt/backup-gap   # ou outro destino
crontab -l                            # conferir o agendamento
```

Os scripts avisam com mensagem clara se faltar o Node.js, se a versão for antiga ou se o MongoDB não estiver respondendo.

---

## 4-C. Rodar com Docker

Sobe o GAP e o MongoDB em contêineres. Arquivos: `Dockerfile`, `docker-compose.yml`, `.env.docker.example`.

```bash
sudo apt install docker.io docker-compose-v2      # uma vez
grep -c avx /proc/cpuinfo                          # 0 = use MONGO_IMAGE=mongo:4.4 no .env
cp .env.docker.example .env && nano .env           # ajuste o PUBLIC_URL
sudo docker compose up -d --build
sudo docker compose ps                             # "healthy" = no ar
```

O Docker começa com um **banco vazio** (admin/admin: troque a senha). **Não rode junto com o serviço `gap-cab`**: usam as mesmas portas.

### Levar os dados do servidor atual
```bash
(cd backend && node scripts/backup.js ~/gap-migracao)   # 1. backup do banco atual
sudo systemctl disable --now gap-cab                     # 2. desliga a instalação antiga
# 3. no .env: GAP_DADOS=/home/almox/GAP-dados   (fotos, backups e certificados atuais; "id -u" deve dar 1000)
sudo docker compose up -d --build
sudo docker compose run --rm -v ~/gap-migracao:/restore app node scripts/restore-backup.js /restore --replace --yes
```
Para voltar atrás: `sudo docker compose down` e `sudo systemctl enable --now gap-cab`. O banco antigo não é alterado.

### HTTPS (câmera no celular)
```bash
sudo docker compose run --rm app node scripts/gerar-certificado.js
# no .env: PUBLIC_URL=https://IP-DO-SERVIDOR:3443
sudo docker compose up -d --force-recreate app
```
Quem vem da instalação atual também precisa rodar (os caminhos mudam); a autoridade é reaproveitada, então os celulares não precisam instalar de novo.

### Dia a dia
| O que | Comando |
|---|---|
| Atualizar (arquivos novos na pasta) | `sudo docker compose up -d --build` |
| Ver registros | `sudo docker compose logs -f app` |
| Parar | `sudo docker compose down` (os dados ficam) |

Nunca use `down -v`: apaga o banco.

### Pipeline no GitHub (`.github/workflows/pipeline.yml`)
A cada envio: testes → monta a imagem → sobe com MongoDB → confere API, login e tela. No ramo `main` e em etiquetas `v*`, publica em `ghcr.io/leosfilho08/almoxarifadocab`. Para usar a imagem pronta: `sudo docker login ghcr.io` (token com `read:packages`), `GAP_IMAGE=ghcr.io/leosfilho08/almoxarifadocab:latest` no `.env`, depois `sudo docker compose pull && sudo docker compose up -d`.

## 5. Restaurar o backup do MongoDB Compass

### 5.1 Como exportar no Compass (se ainda não tiver os arquivos)
No Compass, abra o banco antigo e, para **cada coleção**: *Export Data → Export the full collection → JSON* e salve todos os arquivos na mesma pasta (ex.: `C:\backup-gap`). Os nomes ficam como `test.products.json`, `test.patrimonies.json` etc. — o sistema reconhece automaticamente.

Coleções utilizadas:

| Coleção | Conteúdo |
|---|---|
| `users` | Usuários (senhas criptografadas são preservadas) |
| `categories`, `sectors`, `suppliers` | Categorias, setores solicitantes, fornecedores |
| `products` | Produtos e estoque |
| `productentries` | Entradas (notas fiscais) |
| `orders` | Pedidos |
| `patrimonysectors`, `patrimonylocations`, `patrimonyresponsibles` | Setores, locais e responsáveis do patrimônio |
| `patrimonies` | Bens patrimoniais (fichas) |
| `patrimonymovements` | Movimentações de patrimônio |

### 5.2 Opção A — pelo arquivo `RESTAURAR-BACKUP.bat` (recomendado)
1. Dê dois cliques em **`RESTAURAR-BACKUP.bat`**.
2. Arraste a pasta do backup para a janela e pressione Enter.
3. Escolha **1 – SUBSTITUIR** (banco novo) ou **2 – MESCLAR** (mantém o que já existe).
4. Confirme com `s`. Ao final aparece a contagem de cada coleção.

Equivalente por linha de comando (na pasta `backend`):
```bash
npm run restore -- "C:\backup-gap" --replace      # substitui as coleções do backup
npm run restore -- "C:\backup-gap"                # mescla (padrão)
npm run restore -- "C:\dump\test"                 # pasta do mongodump (.bson / .bson.gz)
npm run restore -- gap_backup_2026-09-18.json     # backup baixado pela tela
```

### 5.3 Opção B — pela tela do sistema
*Administração → Backup e configurações → Restaurar backup*: arraste os arquivos `.json` (pode selecionar vários), escolha **Mesclar** ou **Substituir** e confirme. O quadro “Banco de dados” mostra quantos registros há em cada coleção para conferência.

### 5.4 Opção C — manualmente pelo Compass
Conecte em `mongodb://127.0.0.1:27017`, crie o banco `gap_cab` e, para cada coleção da tabela acima, *Create Collection → Add Data → Import JSON or CSV file*. Use **exatamente** os nomes das coleções.

### Observações
* Backups antigos do próprio sistema (v2) não traziam senhas: esses usuários recebem a senha provisória **`mudar123`** (aparece no resultado da restauração).
* Depois de restaurar, inicie o sistema: os índices de performance são criados automaticamente.

---

## 6. Importar a planilha patrimonial

Os 1.415 bens que estavam embutidos na `ficha_patrimonial_4.html` foram extraídos para `backend/data/patrimonio_planilha.json`.

* Pela tela: *Administração → Backup e configurações → Importar planilha patrimonial*; ou
* Dois cliques em **`IMPORTAR-PLANILHA.bat`**.

Regras:
* **Local** = coluna *local* da planilha (ex.: `Coordenação (1° andar)`) → 49 locais.
* **Setor** = local sem o complemento entre parênteses (ex.: `Coordenação`) → 46 setores (podem ser reorganizados depois em *Patrimônio → Setores*).
* Etiqueta, descrição, nota fiscal, classificação contábil, valor e data da nota são importados.
* 3 bens sem etiqueta recebem código provisório `SE-xxxx`.
* **Não duplica nem sobrescreve**: bens com a mesma etiqueta já cadastrados (ex.: vindos do backup) são mantidos; só são completados classificação/NF se estiverem vazios.

**Ordem recomendada:** 1) restaurar o backup → 2) importar a planilha.

---

## 7. Acesso pela rede e QR Codes

* No servidor: `http://localhost:4000`. Nos demais computadores/celulares: `http://IP-DO-SERVIDOR:4000` (ex.: `http://192.168.1.43:4000`).
* Libere a porta no Firewall do Windows: *Firewall → Regras de entrada → Nova regra → Porta TCP 4000 (e 3000)*.
* A interface usa `/api` no mesmo endereço — não há mais IP fixo no código.
* `WEB_PORT=3000` faz o sistema responder também na porta 3000, mantendo válidos os QR Codes de etiquetas antigas.

### Endereço dos QR Codes (nunca “localhost”)
O QR Code é lido por outros aparelhos, então precisa conter o **IP do servidor na rede**, e não `localhost`. O sistema resolve isso sozinho:
1. Se `PUBLIC_URL` estiver definido no `backend/.env`, ele é usado (recomendado com IP fixo):
   ```env
   PUBLIC_URL=http://192.168.1.43:4000
   ```
2. Se não, o servidor **detecta o IP da rede** automaticamente e o mostra ao iniciar:
   `Acesso pela rede e QR Codes: http://192.168.1.43:4000`
3. Na tela **Etiquetas**, uma faixa mostra para onde o QR vai apontar (verde = ok, vermelha = localhost). Em **Alterar**, dá para escolher um dos IPs detectados ou digitar outro (fica salvo no navegador).

Dica: reserve um **IP fixo** para o servidor no roteador/DHCP — assim as etiquetas impressas continuam funcionando sempre.

---

## 8. Como usar os novos recursos

### Relatórios de serviços (2026-12-23)
*Patrimônio → Relatórios de serviços.* Climatização, elevadores, caixa d'água, extintores, palmeiras e jardinagem, instalações, infraestrutura, dedetização e *outro serviço*, todos no mesmo padrão: identificação, prestador e documentos, resumo, checklist, itens atendidos, pendências, fotos (até 12) e assinaturas.

* **Novo** repete prestador, itens e pendências em aberto do último relatório daquele serviço.
* **Salvar rascunho** a qualquer momento; **Finalizar** exige data, prestador, técnico, resumo ou itens e o checklist respondido. Finalizado não é alterado, só **cancelado** com motivo.
* **Próximo previsto** é sugerido pela periodicidade e pode ser mudado (confirme os prazos com cada contrato). O sino avisa 7 dias antes e quando atrasa.
* **Climatização:** no *Mapa de climatização*, *Backup e restauração → Baixar backup*; no relatório, *Escolher arquivo do mapa* e o mês. Entram os aparelhos atendidos, e os que ficaram sem atendimento viram pendência. A planta dos pavimentos entra no relatório e na impressão (verde: atendido; vermelho: sem atendimento). Sem o backup, o mapa do colégio aparece mesmo assim: clique nas salas atendidas (ou escreva no campo *Local*, ex.: “sala 4”).
* Depois de atualizar, **reinicie o servidor**.

### Termo de responsabilidade, empréstimos, garantia, validade e cancelamento (2026-12-23)
> **Depois de atualizar:** reinicie o servidor e **gere um backup novo**. Os backups anteriores não incluem as solicitações de compra, as listas de conferência nem as notas da Receita.

* **Cancelar pedido** (*Pedidos → abrir o pedido → Cancelar pedido*): o pedido não é mais apagado. Fica na aba *Cancelados* com quem, quando e por quê, e a reserva é liberada. Pedido já retirado exige **devolução**.
* **Termo de responsabilidade** (*Patrimônio → Termos*): escolha a pessoa ou a sala, confira os bens, colete a assinatura na tela e imprima. Um novo termo do mesmo responsável substitui o anterior, e o sistema avisa o que entrou ou saiu desde a assinatura.
* **Empréstimos** (*Patrimônio → Empréstimos*): registre quem levou e a data de devolução; atrasos aparecem no sino. Dá para renovar ou registrar a devolução.
* **Garantia**: preencha *Garantia até* no bem (ou a coluna `garantia` do CSV). O sino avisa 30 dias antes e a abertura de manutenção lembra se o bem ainda está coberto.
* **Validade**: informe *Validade* ao lançar a entrada ou em *Validades*. O sistema considera que o estoque atual é dos lotes que vencem por último, mostra o que usar primeiro na entrega e avisa o que está vencendo.

### Organização do código e limite de envio (2026-12-23)
- Envios em JSON aceitam até **1 MB**; só a importação de dados (50 MB) e as notas com muitos itens (10 MB) aceitam mais. Ajuste em `backend/middleware/bodyLimits.js`. Fotos, planilhas, XML e backup são enviados como arquivo e mantêm o limite próprio.
- Telas grandes divididas: `frontend/src/pages/products/`, `frontend/src/pages/entries/`; cálculos dos relatórios em `backend/utils/relatorios/`.
- O `tsc` agora recusa importações e variáveis sem uso.

### Retirada fracionada (ex.: 5 folhas de um pacote de 50)
1. *Almoxarifado → Produtos* → editar o produto (ex.: Papel A4, unidade **Pacote**).
2. Marque **Permitir retirada fracionada**, informe a unidade fracionada (**Folha**) e a quantidade por embalagem (**50**). Se já houver um pacote aberto, informe as folhas avulsas.
3. No pedido, o operador escolhe **Pacote** ou **Folha**.
4. Ao autorizar, o sistema consome primeiro as folhas avulsas e só então abre um novo pacote: 10 pacotes − 5 folhas = **9 pacotes + 45 folhas**.
5. Custos e relatórios convertem automaticamente (5 folhas = 0,1 pacote; custo da folha = preço do pacote ÷ 50).

### Adicionar itens a um pedido pendente
* Em *Pedidos*, clique em **Adicionar itens** no pedido pendente, busque o produto, escolha quantidade/unidade e salve. Se o produto já estiver no pedido, as quantidades são somadas.
* Ou, em *Novo pedido*, no campo **Enviar como**, escolha o pedido pendente.

### Relatórios semanal e mensal
*Relatórios → Saídas e reposições*: escolha **Semanal** (segunda a domingo) ou **Mensal**, navegue com ‹ › e alterne entre **Saídas**, **Mais saída** e **Mais reposição**. Exporte em **PDF** ou **Excel (CSV)**.
* Saída = item de pedido **autorizado** (data da autorização).
* Reposição = item de nota fiscal (data de emissão da NF).

### Fichas de setor
*Patrimônio → Fichas de setor*: escolha **Por local** ou **Por setor**, selecione um ou vários, informe o responsável e a gerente (ficam salvos), insira a foto do ambiente (opcional) e imprima. Cada ficha comporta 20 itens por página, com totalização e assinaturas na última página — o mesmo layout da ficha original.

### Pedido por QR Code do setor (sem senha) — etapa 1 do novo fluxo
Para que todos participem sem precisar de login:
1. Em *Almoxarifado → Setores*, confira a faixa que mostra o endereço do QR (verde = acessível na rede; vermelha = ainda aponta para “localhost” e o cartaz não abriria no celular), clique em **Cartaz com QR** e imprima: sai em **A5, com timbrado do colégio** e um aviso em vermelho com os dias de retirada (segundas e quintas-feiras); fixe o cartaz no setor. Cada setor tem o seu código próprio.
   Para imprimir **todos de uma vez**, use **Imprimir todos os cartazes**: escolha os setores, as cópias e **1, 2 ou 4 por folha** (1 = A5; 2 = A4 deitada com dois A5; 4 = A4 em pé com cartazes reduzidos, com linha de corte). Setores sem código ficam de fora e são avisados na janela.
2. Quem precisa de material aponta a câmera, escolhe os itens, escreve **nome e sobrenome** e envia — **sem senha e sem instalar nada** (funciona na rede do colégio).
3. O pedido entra como **Pendente**, marcado como **“Via QR do setor”**, com nome e contato de quem pediu, e segue o fluxo normal de aprovação.
4. Quem pediu recebe um **número de protocolo** na tela.
5. **Novo código** gera outro QR e invalida os cartazes antigos (use se um cartaz vazar para fora do colégio).

Cada produto mostra o **saldo disponível** (ex.: “Disponível: 3 Resma”) e o botão **+** trava ao chegar no limite, com o aviso “Quantidade máxima disponível”. Ao trocar para a unidade fracionada, o limite é recalculado (3 resmas = 1.500 folhas). O servidor valida de novo ao enviar, somando as unidades do mesmo produto, e recusa com a mensagem do estoque disponível.

Proteções: no máximo 8 pedidos por setor a cada 10 minutos por dispositivo, 50 itens por pedido, e o catálogo público mostra apenas quantidade disponível — **nunca preços, custos ou valor do estoque**.

### Entrega sem papel (fim da corrida atrás de assinaturas)
Ao entregar o material, o almoxarife clica em **Entregar** no pedido autorizado. Há dois caminhos, ambos sem imprimir nada:
* **Celular de quem retira:** a tela mostra um **QR Code**; a pessoa aponta a câmera, confere os itens, escreve o nome, pode assinar com o dedo e confirma. A tela do balcão **avisa sozinha** quando a confirmação chega. O link também pode ser copiado e enviado por WhatsApp ou e-mail, para quem não está no balcão.
* **Assinar no balcão:** para quem não quer usar o celular — nome e assinatura na tela do computador ou tablet.

O que fica registrado no pedido: **quem pediu, quem autorizou, quem entregou e quem recebeu**, com data, hora, dispositivo e IP — a mesma prova que a assinatura em papel dava, sem o papel. O comprovante impresso continua disponível, mas quando há confirmação digital ele sai **sem as linhas de assinatura**, apenas com o registro (e o rabisco, se houver).

O status aparece na lista de pedidos: **Aguardando confirmação** e depois **Recebido**.

### Inventário: alinhar o estoque físico com o sistema
*Almoxarifado → Inventário (contagem)*. O estoque **não muda** durante a contagem: só na conciliação, no final.

1. **Abrir contagem** escolhendo o escopo — recomendado **uma categoria por vez** (contagem cíclica), em vez de parar tudo.
2. Por padrão o **saldo do sistema aparece ao lado de cada item**, para conferência (a caixa “Mostrar o saldo do sistema” liga e desliga). A **contagem cega** continua disponível na abertura, para quem prefere que o contador não veja o número esperado.
   Cada linha mostra **nome, descrição, categoria, unidade e código de barras**, além de quem contou e quando. Dá para buscar pelo nome ou **bipar o código de barras**, e a lista é paginada (50 por página).
3. A tela mostra em tempo real: progresso, divergências, **acurácia (%)** e **impacto em R$**.
4. **Conciliar**: o estoque passa a valer o que foi contado. Fica registrado quem contou cada item, quando, e quem conciliou.
5. Relatório em **PDF** e **CSV** com sistema × contado × diferença × valor.

**Os ajustes aparecem nos relatórios** como movimento próprio — nunca como saída de consumo, para não distorcer o consumo dos setores:
* *Relatórios → Saídas e reposições*: cartão **Ajustes de inventário** (quantidade, impacto em R$ e perdas) e linhas marcadas como **Ajuste**, em vermelho, com "sistema X → contado Y".
* *Kardex*: linha **AJUSTE INVENT.** com o documento da contagem, quem conciliou e o saldo recalculado.
* *Inventário contábil*: coluna **Ajustes** entre Saídas e Saldo atual, de modo que saldo anterior + entradas − saídas + ajustes = saldo atual.

No *Inventário contábil*:
* o **total sai apenas na última página** da impressão (antes repetia em todas);
* há a coluna **Período** e a coluna **Últ. mov.** (data da última entrada, saída ou ajuste do item naquele intervalo);
* o campo **Detalhar** permite *Período consolidado* (padrão) ou **Mês a mês**, que repete cada produto por mês com o fechamento do mês — útil em relatórios de vários meses. Nesse modo, o rodapé mostra o **valor do estoque no último mês**, não a soma dos meses, porque o valor do estoque é uma foto e não um fluxo.

Há ainda o filtro **Mostrar**: *somente itens com estoque* (padrão), *somente itens com movimento no período*, *somente itens zerados* ou *todos os itens cadastrados*. O filtro escolhido sai impresso no cabeçalho do PDF e no nome do arquivo CSV.

**Segregação:** o almoxarife conta, mas **não concilia**; a conciliação é do administrador ou do aprovador. Itens não contados ficam como estão.

### Reserva de estoque (baixa na entrega)
* **Autorizar** um pedido agora **reserva** o material: ele sai do *disponível* (ninguém mais consegue pedir), mas **continua no saldo físico**, porque ainda está na prateleira. Assim a contagem de inventário bate com o sistema.
* **Entregar** (botão *Entregar* no pedido) faz a **baixa** de verdade. Entregar duas vezes não baixa duas vezes.
* **Cancelar** um pedido autorizado que não foi retirado **libera a reserva**.
* **Devolução** só depois da retirada (antes disso, basta cancelar o pedido).
* Na lista de produtos aparece “N reservado(s)”; nos pedidos, o selo **Reservado · aguardando retirada há X dias** (vermelho a partir de 7 dias); no inventário, “inclui N reservado(s)”.
* Pedido pelo QR e o seletor de produtos mostram só o **disponível** (físico − reservado).
* Nos relatórios, a saída conta **na data da entrega**. Pedidos autorizados antes desta versão já tinham tido baixa na aprovação e foram marcados assim automaticamente (não são descontados de novo).

### HTTPS, câmera ao vivo e aplicativo no celular
O navegador só deixa usar a **câmera ao vivo** (ler código de barras e QR Code) e **instalar o sistema como aplicativo** em endereço seguro (`https://`). Para ligar isso na rede da escola:

1. No servidor, dê duplo clique em **GERAR-CERTIFICADO.bat** (Linux: `./gerar-certificado.sh`). Ele cria a *autoridade local do colégio* e o certificado do servidor com os IPs da rede, e liga o HTTPS no `gap.env` (porta **3443**). Se o IP do servidor mudar, rode de novo: a autoridade é reaproveitada e os celulares **não** precisam reinstalar nada. Para incluir outro endereço: `GERAR-CERTIFICADO.bat 192.168.1.50 almoxarifado`.
2. Reinicie o sistema (INICIAR) e libere a porta 3443 no firewall se necessário (o DIAGNOSTICO-REDE ajuda).
3. **Em cada celular/computador, uma única vez:** abra `http://IP-DO-SERVIDOR:4000/instalar-certificado` e siga o passo a passo (Android, iPhone, Windows). Sem isso o navegador mostra aviso de site não seguro.
4. Abra sempre `https://IP-DO-SERVIDOR:3443`. A porta antiga passa a redirecionar para ela e os QR Codes novos já saem com o endereço seguro. Os QR Codes **já impressos** apontam para o endereço antigo, mas funcionam pelo redirecionamento.
5. No celular, use **Adicionar à tela inicial** (Android: *Instalar aplicativo*) para abrir o GAP como aplicativo.

**Onde a câmera funciona:** Produtos (ícone da câmera ao lado da busca: lê o código de barras e filtra), Inventário (botão **Câmera** ao lado do campo de código de barras) e Entradas, no cupom fiscal (botão **Câmera** lê o QR Code do cupom e preenche a chave). A leitura usa a do navegador quando existe e, quando não existe (iPhone), uma biblioteca de apoio carregada só na hora. Em endereço sem HTTPS, o botão mostra um aviso explicando o que fazer; **Foto do QR** e leitor USB continuam funcionando.

Quem já usa certificado próprio (por exemplo do `mkcert`) pode continuar: basta `HTTPS_CERT`, `HTTPS_KEY` e `HTTPS_PORT` no `gap.env`.

### Verificação antes de atualizar
`VERIFICAR.bat` (Windows) ou `./verificar.sh` (Linux) roda tudo: **76 testes do servidor**, checagem de tipos, **25 testes da interface** e a compilação. Só atualize o servidor se terminar com “Tudo certo”. No GitHub, o mesmo roda sozinho a cada envio (aba *Actions*), com aviso por e-mail se algo quebrar.

### Segurança
* **Bloqueio por tentativas:** 5 senhas erradas para o mesmo usuário e dispositivo bloqueiam o acesso por 15 minutos (proteção contra força bruta). O aviso “Restam N tentativa(s)” aparece antes.
* **Troca obrigatória de senha padrão:** quem entrar com senha padrão ou fraca (ex.: `admin/admin`, `operador/123`) precisa trocá-la antes de usar o sistema. Regras: 8+ caracteres, letras e números, sem conter o nome de usuário e fora da lista de senhas óbvias. Qualquer usuário troca a própria senha em *menu do usuário → Alterar minha senha*.
* **Segredo dos tokens gerado automaticamente:** se o `.env` ainda tiver o `JWT_SECRET` de exemplo, o servidor gera um segredo forte e grava no `.env` na primeira inicialização (quem estava logado precisa entrar de novo, uma única vez).
* **Cabeçalhos de proteção HTTP** (nosniff, bloqueio de embutir em outro site, política de referência).

### Backup automático e verificado
O próprio servidor faz o backup **todos os dias a partir das 22h** (configurável com `BACKUP_HOUR`) e guarda 30 dias (`BACKUP_KEEP_DAYS`) em `backend/backups` (ou `BACKUP_DIR`). Se o computador estava desligado na hora marcada, o backup é feito assim que ele volta.

Cada arquivo é **relido e conferido com o banco** logo depois de gravado. Em *Administração → Backup e configurações* aparecem o último backup, se foi conferido, o histórico e um alerta vermelho se passar de 30 horas sem backup verificado. O botão **Fazer backup agora** gera um na hora.

O backup passou a incluir as **contagens de inventário** e a **trilha de auditoria**, que antes ficavam de fora. Recomendação: copie a pasta de backups periodicamente para outro local (pen drive, nuvem ou outro computador) — backup no mesmo disco não protege contra defeito do disco.

### Auditoria
*Administração → Auditoria* mostra **quem fez o quê, quando e de onde**: cadastro, alteração e exclusão de produtos, categorias, fornecedores, setores e patrimônio (com o valor antes e depois, ex.: `price: 20 → 23,5`), notas fiscais, autorização e negação de pedidos, devoluções, conciliação de inventário, logins, tentativas falhas e trocas de senha. O histórico é guardado por 2 anos.

### Logs do servidor
Os registros do servidor ficam em `backend/logs/gap-AAAA-MM-DD.log` (30 dias), com data, hora e nível — úteis para investigar um problema depois que ele aconteceu.
### Revisão de usabilidade e acessibilidade (UX/UI)
Revisão feita com o sistema rodando (computador e celular, temas claro e escuro, todos os perfis) e auditoria automática WCAG 2 AA (axe-core) — as telas principais passaram de dezenas de alertas para **nenhum**.

| Área | O que mudou |
|---|---|
| **Ponto de reposição e limite geral** | O **limite geral** (para produtos sem ponto de reposição próprio) agora fica salvo **no servidor** — igual em todos os computadores — e é editável no Início (lápis do cartão *Estoque baixo*) ou em *Backup e configurações*. Uma regra só — zerado, *no ponto de reposição ou abaixo* (pelo disponível: físico − reservado), ok — usada no Início, em Produtos, nos alertas e na lista de compras, então os números sempre batem. |
| **Número do pedido** | Pedidos passam a ter número sequencial (**#1, #2, #3...**), fácil de falar no balcão. Os pedidos existentes são numerados por data de criação na primeira inicialização; a busca aceita o número. Comprovantes, protocolo do QR e relatórios usam o novo número. |
| **Pedidos** | Um botão **Editar itens** (adicionar, ajustar e remover) no lugar de dois; selo **Estoque insuficiente** já na lista; na autorização, um único botão **Autorizar** com a opção *Imprimir o comprovante* (lembrada) e aviso de quais itens faltam. Clicar num pedido do Início abre aquele pedido. |
| **Celular** | Barra de navegação inferior para o solicitante (Início, Novo pedido, Meus pedidos); contador de pendentes no menu do administrador; cartões de indicador sem números cortados; filtros que quebram linha em vez de esconder opções; situação do produto em texto (não só cor); botões de ação com área de toque de 40 px. |
| **Contraste e leitura** | Laranja dos botões e textos um tom mais escuro (texto branco passa de 3,6:1 para 6,4:1), verde de "Autorizar" idem; cinzas de apoio mais legíveis; contador de pedidos do tema escuro corrigido (estava ilegível). Todos os campos com rótulo ligado, botões de ícone com nome acessível. |
| **Confirmações** | `confirm()`/`alert()` do navegador substituídos por janelas e avisos no padrão do sistema. "Novo código" dos setores virou **Gerar novo QR**, com aviso de que os cartazes impressos deixam de funcionar. |
| **Telas padronizadas** | Entradas (lista **e formulários**: nova entrada, cadastro rápido de produto, adição de vários produtos e conferência do XML da NF-e), Fornecedores, Setores, Usuários e Patrimônio (Setores, Locais, Responsáveis, Movimentações) com o mesmo cabeçalho, estados vazios e ações discretas (vermelho só na confirmação). Setores/Locais/Responsáveis mostram quantos bens usam cada cadastro. Usuários mostram o nome do perfil (ex.: *Solicitante*). |
| **Textos** | Plurais corretos ("1 item", "3 itens", "2 Caixas") no lugar de "item(ns)" e "2 Caixa". |
| **Gráficos** | *Mais retirados* compara em **valor (R$)** — caixas, unidades e pacotes não se comparam em quantidade; *Movimento diário* mostra todos os dias do período (dias sem movimento zerados) e tem legenda visual. |
| **Abertura mais rápida** | Só produtos, pedidos, setores e categorias seguram a tela de "Carregando"; patrimônio, notas fiscais e usuários chegam em segundo plano (a tela que precisar deles mostra "Carregando dados desta tela..."). |
| **Pedidos sem baixar o histórico inteiro** | Na abertura e na sincronização automática (a cada 60 s) vêm só os pedidos dos **últimos 120 dias**, mais todos os pendentes e os que tiveram autorização, entrega, devolução ou negativa no período. O histórico completo é carregado quando precisa: em *Relatórios* e *Entradas* (automático) e em *Pedidos* pelo botão **Carregar histórico completo** — ou ao buscar um pedido antigo. Pedidos negados passam a registrar **quando e por quem** foram negados. |

### Painel de Aprovações (perfil Aprovador)
Quem tem o perfil **Aprovador** entra e já cai na fila de decisões: cada pedido mostra setor, quem solicitou, origem (inclusive “Via QR do setor”), itens e **o estoque disponível de cada item**, com os botões **Autorizar** e **Negar**. Também é possível marcar vários e **autorizar em lote**. Pedidos parados há 48 h ou mais aparecem destacados, e o painel avisa quando o estoque é insuficiente.

### Identificação de quem pede pelo QR (auditoria)
Como o pedido por QR não tem login, o nome é a identificação. O sistema exige **nome e sobrenome**, recusa nomes genéricos (“secretaria”, “teste”, “almoxarifado”...) e padroniza a grafia (“joana da SILVA santos” → “Joana da Silva Santos”). O formulário sugere os nomes já usados naquele setor, evitando variações da mesma pessoa, e guarda também o contato informado.

### Papéis e permissões (segregação de funções)
As permissões deixaram de ser “é Admin ou não” e passaram a ser declaradas por papel (`backend/config/permissions.js`):

| Papel | O que faz |
|---|---|
| **Administrador** | Tudo |
| **Solicitante** (antigo Operador) | Cria pedidos e acompanha os próprios |
| **Almoxarife** | Estoque, entradas, etiquetas, patrimônio, **entrega/recebimento**, devoluções, **contagem de inventário** e relatórios — **não aprova pedidos nem concilia o próprio inventário** |
| **Aprovador** | Autoriza ou nega pedidos, **concilia inventário** e vê relatórios — **não mexe no estoque no dia a dia** |
| **Auditor** | Somente leitura de pedidos e relatórios |

Assim quem entrega o material deixa de ser quem autoriza — exigência básica de controle interno. O menu do sistema é montado conforme as permissões, e o servidor valida de novo em cada rota.

### Endereço próprio para cada tela
Cada tela tem uma URL (`/pedidos`, `/produtos`, `/relatorios`...), o botão Voltar do navegador funciona e é possível mandar link direto por e-mail ou WhatsApp — base para a aprovação em um clique da etapa 2.

### Testes automatizados
`cd backend && npm test` executa 76 testes das regras críticas: permissões por papel, estoque com retirada fracionada, chave do cupom fiscal, leitura de backups (Compass, formato antigo e devoluções) e importação da planilha.

### Devolução de pedidos (total ou parcial)
Quando parte do material retirado não é usado e volta ao almoxarifado:
1. *Pedidos → Autorizados* → botão **Devolução** no pedido.
2. A janela mostra, por produto, o **retirado**, o **já devolvido** e o que **ainda pode voltar**. Informe a quantidade (ou clique em **Tudo**) e o motivo.
3. Ao confirmar, a quantidade **volta ao estoque** na hora e fica disponível para novos pedidos.

Regras (validadas no servidor):
* Só pedidos **autorizados** (que já saíram do estoque) aceitam devolução; somente o administrador registra.
* Não é possível devolver mais do que foi retirado (somando devoluções anteriores).
* **Parte de uma embalagem** (ex.: 28 copos de 1 caixa com 48) exige a *retirada fracionada* configurada no produto; os 28 copos voltam como unidades avulsas (`9 Caixa + 28 Copo`). Sem a fração, a devolução é em unidades inteiras.
* **Estornar** desfaz uma devolução lançada por engano (bloqueado se o item já foi usado em outro pedido).
* Relatórios mostram as devoluções em verde e calculam a **saída líquida**; o comprovante do pedido lista as devoluções. Tudo fica gravado no próprio pedido, portanto **entra nos backups** normalmente.

### Lançamento rápido de cupom fiscal (NFC-e) e NF-e
Na tela *Entradas → nova entrada*, o quadro **“Cupom fiscal / NF-e — preencher pela chave”** evita digitação:
1. **Cole o link do QR Code**, **digite os 44 dígitos** da chave impressa no rodapé do cupom ou use **Foto do QR** (tira/escolhe uma foto e o sistema lê o código — funciona sem HTTPS, ao contrário da câmera ao vivo).
2. O sistema confere o dígito verificador e preenche **fornecedor (pelo CNPJ)**, **número**, **série** e **mês** do documento. O dia é confirmado por você.
3. **Fornecedor novo:** se o CNPJ ainda não estiver cadastrado, o sistema consulta a base pública da Receita (BrasilAPI) e abre o cadastro **já preenchido** com razão social, nome fantasia, telefone, e-mail, atividade e endereço — basta informar a pessoa de contato e salvar; o fornecedor já fica selecionado na nota. Sem internet no servidor, o cadastro abre com o CNPJ preenchido e uma mensagem explicando (nada trava). Desligue com `CNPJ_LOOKUP=false` no `.env`.
4. Se a mesma chave já tiver sido lançada, aparece o aviso **“já existe um lançamento com esta chave”** — evita duplicar o estoque.
5. A chave e o tipo (NF-e / NFC-e) ficam gravados na entrada.

> **Por que os itens não vêm junto?** A chave de acesso identifica o documento (UF, mês, CNPJ, modelo, série e número), mas **não contém os produtos**. O detalhe item a item só sai do XML, cujo download na SEFAZ exige **certificado digital** da empresa. Com o XML em mãos, use **Importar XML**: ele traz fornecedor, itens, quantidades, preços e EAN de uma vez.

Outros ganhos de velocidade:
* **Leitor de código de barras:** bipe o EAN no campo do topo de “Adicionar itens” e o produto é selecionado (cadastre o EAN no produto em *Produtos → Código de barras*). O XML também grava o EAN automaticamente.
* **Conferência do total:** informe o valor impresso no documento e o sistema mostra na hora se bate com os itens lançados, ou a diferença.
* **Importação de XML:** continua sendo o caminho mais completo (traz também os itens) e aceita NF-e (modelo 55) e NFC-e (modelo 65).

### O sistema não abre nos outros aparelhos
Rode **`./diagnostico-rede.sh`** (Linux) ou **`DIAGNOSTICO-REDE.bat`** (Windows). Ele testa, em ordem: se o sistema está rodando, se aceita conexões da rede, o endereço do computador (inclusive conflito com o roteador) e o **firewall** — a causa mais comum. Com `./diagnostico-rede.sh --liberar`, a porta é liberada **apenas para a rede local**.

No aparelho que não abre, teste `http://IP-DO-SERVIDOR:4000/api/public/saude`: aparecendo `"ok"`, a rede funciona. Não abrindo com o computador já liberado, o aparelho está em outra rede ou o roteador isola os aparelhos (“isolamento de clientes”, comum em Wi-Fi de visitantes).

O `iniciar.sh` também avisa, ao abrir, quando o firewall está ligado sem a porta liberada.

### Relatórios: motor único, filtros e Excel
* **Motor único no servidor** (`backend/utils/reportEngine.js`): inventário contábil, Kardex e consumo por setor passaram a ser calculados no servidor, com as mesmas regras de saldo, consumo, devolução, ajuste de inventário, compra fracionada e custo médio. Antes eram calculados no navegador, com regras duplicadas. Na troca, os dois cálculos foram comparados sobre os mesmos dados: **inventário contábil e Kardex idênticos** (12 produtos × 6 colunas; 16 movimentos linha a linha) e consumo por setor com diferença de R$ 0,02 por arredondamento (o novo arredonda só no total). O motor também corrige a **compra fracionada nas entradas**, que o cálculo antigo contava na unidade errada (100 folhas como 100 pacotes).
* **Filtros** em *Saídas e reposições*: setor, categoria e fornecedor (o fornecedor afeta as reposições). As somas por setor e por categoria fecham com o total.
* **Período rápido**: Este mês, Mês passado, Últimos 3 meses, Este ano, Ano passado.
* **Kardex de vários produtos** ou de uma categoria inteira, num só PDF ou planilha.
* **Excel de verdade (.xlsx)** em todos os relatórios de estoque e na lista de compras: números somáveis, título, cabeçalho congelado e filtro automático. A biblioteca é carregada só ao exportar.
* **Número de página** ("Página X de Y") no rodapé dos PDFs.

### Pasta de dados (fotos e configuração sobrevivem às atualizações)
Fotos, backups, registros e configuração ficam numa **pasta fixa fora do programa**: `~/GAP-dados` no Linux (ou `C:\Users\<usuário>\GAP-dados` no Windows), ou a pasta definida em `GAP_DATA_DIR`.

```
GAP-dados/
  gap.env     configuração (segredo dos logins, e-mail, porta...) — vale para qualquer versão
  fotos/      fotos dos produtos
  backups/    backups automáticos (com cópia das fotos)
  logs/       registros do servidor
```

**Para atualizar, basta extrair a versão nova em qualquer pasta e iniciar** — fotos, backups e configuração continuam na pasta de dados, e ninguém precisa entrar de novo. Na primeira execução desta versão, o sistema copia para a pasta de dados o que estiver na pasta do programa e **procura sozinho as fotos deixadas em pastas de versões antigas** (na pasta do usuário), trazendo de volta as que o cadastro usa. Nada é apagado das pastas antigas. Em *Configurações → Pasta de dados* aparecem os caminhos, quantas fotos estão faltando e o botão **Procurar fotos perdidas** (com a opção de indicar uma pasta).

Prioridade da configuração: variáveis do sistema > `GAP-dados/gap.env` > `backend/.env` do programa.

### Revisar duplicados
Botão em *Produtos*. Agrupa produtos com **nome idêntico** (ignorando acentos, maiúsculas e pontuação) ou **muito parecido**, mostrando estoque, unidade, foto, código de barras, quantas notas e pedidos usam cada um e a semelhança com o principal. Para cada grupo:
* **Mesclar**: fica um só. O estoque (físico e reservado) é somado; notas fiscais, pedidos, devoluções e contagens passam a apontar para ele; foto, código de barras e ponto de reposição que faltarem são aproveitados dos outros. O **valor do estoque nos relatórios não muda** (testado: R$ 360 antes e depois) e o Kardex passa a mostrar o histórico completo. Recusa unidades diferentes (padronize antes) e produtos em contagem em andamento.
* **Renomear** direto no nome, quando são produtos diferentes mas confundem (ex.: acrescentar a marca).
* **Não são o mesmo produto**: o grupo não volta a aparecer.

A sugestão automática só pré-marca para mesclar o que é praticamente igual (≥ 90%) e na mesma unidade — cores, tamanhos e marcas diferentes ficam para quem revisa decidir. Cadastrar ou renomear um produto com **nome idêntico** a outro ativo passou a ser recusado, indicando qual é.

### Painel de indicadores (direção)
*Relatórios → **Indicadores*** (aba inicial), calculado pelo mesmo motor dos relatórios — os valores batem com o consumo por setor:
* gasto do mês com variação sobre o mês anterior e sobre o mesmo mês do ano passado; gráfico de 12 meses;
* **gasto por setor mês a mês** e **orçamento mensal por setor** (clique em “definir”; amarelo a partir de 80%, vermelho ao estourar; fica na auditoria);
* processo: mediana do tempo para aprovar e para retirar, % de negados, reservas paradas há 7+ dias, pedidos via QR;
* inventário: acurácia de cada contagem conciliada e perdas por categoria.
Exporta Excel (setores × meses) e PDF.

### Patrimônio com análise e depreciação
*Relatórios → **Patrimônio***: valor de aquisição, **depreciação linear** acumulada e **valor contábil líquido** por classificação e por setor; bens sem responsável, sem local, parados há mais de N meses e totalmente depreciados. **Regras de depreciação** editáveis por classificação (taxa anual e residual); as que não foram definidas usam taxas usuais (informática e veículos 20%, móveis/máquinas/instalações 10%, edificações 4%) e aparecem como “padrão”, a confirmar com a contabilidade. Somente com login — a ficha pública da plaqueta continua sem valores. As regras entram no backup.

### Relatório mensal por e-mail
No dia `REPORT_EMAIL_DAY` (padrão 1), a partir de `REPORT_EMAIL_HOUR` (padrão 8h), o servidor envia a `REPORT_EMAIL_TO` o resumo do mês anterior com a planilha de gasto por setor em anexo. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` e `SMTP_FROM` no `backend/.env` (Google Workspace: `smtp.gmail.com`, porta 587 e **senha de app**). Sem isso, o envio fica desligado e nada mais é afetado. Se o servidor estava desligado no dia, envia assim que voltar. Em *Configurações*, o quadro mostra a situação e tem **Enviar teste**.

### Estoque mínimo, estoque ideal e lista de compras
No cadastro do produto há dois campos opcionais, na unidade de estoque:
* **Estoque mínimo** — abaixo dele o produto aparece como estoque baixo e entra na lista de compras. Vazio: usa o limite geral do sistema.
* **Estoque ideal** — quanto se quer ter em casa depois da compra. Vazio: o sistema calcula pelo consumo dos dias de cobertura escolhidos na lista.

*Relatórios → **Lista de compras*** mostra o que chegou ao mínimo e quanto comprar para alcançar o ideal, pelo **consumo real** (saídas entregues menos devoluções, 90 dias por padrão). A conta é `estoque ideal − disponível`, nunca menos que o necessário para voltar acima do mínimo. Também traz quantos dias o estoque ainda dura, e os urgentes (zerados ou que acabam em menos de 7 dias) aparecem primeiro.

**Escolher o que comprar e de quem:**
* **nada vem marcado**: quem compra escolhe item a item (com centenas de produtos, marcar tudo não ajuda). A **quantidade é editável** e os totais acompanham;
* **campo de busca** por nome, categoria, descrição ou código de barras, com três filtros: *No mínimo* (padrão), *Todos* (catálogo inteiro) e *Marcados*. Assim dá para **incluir na compra qualquer produto**, mesmo acima do mínimo — ele aparece com o selo "acima do mínimo";
* a lista é paginada (25 por página);
* a coluna **Comprar de** lista **todos os fornecedores que já venderam aquele item**, com o último preço de cada um e quantas vezes forneceram; trocar o fornecedor muda o valor na hora;
* itens **nunca comprados** aparecem como “cotar”, e o cabeçalho avisa quantos são;
* a visão **Por fornecedor** lista **todos os fornecedores e, dentro de cada um, todos os produtos que ele já forneceu** — com estoque atual, quanto já foi comprado dele, em quantas compras, a data da última e o último preço. Dá para marcar item a item ou **Marcar todos** do fornecedor; marcar por ali já define aquele fornecedor como o escolhido. O PDF sai com **uma cotação por fornecedor**, pronta para enviar;
* o Excel traz disponível, mínimo, ideal, consumo, quantidade, preço e fornecedor escolhido.

### Repetir pedido
Em um pedido já atendido, **Repetir pedido** coloca os itens no carrinho, usando o cadastro atual e o **disponível de agora** (físico − reservado). O que precisou ser reduzido ou ficou de fora (sem estoque ou fora do catálogo) aparece num aviso.

### Padronizar unidades
Botão em *Produtos*: lista todas as unidades em uso (com quantidade de produtos e exemplos), sugere o nome padrão para siglas de nota (UN → Unidade, PCT → Pacote, CX → Caixa) e unifica as marcadas. Só o nome muda; estoque e quantidades ficam iguais. Fica registrado na auditoria.

### Fotos dos produtos
No cadastro do produto: **Tirar foto** (câmera do celular), **Enviar arquivo**, **Buscar pelo código de barras** e **Excluir foto**.

* **Regras:** JPG, PNG, WebP ou foto do celular; até **40 MB** (fotos grandes são reduzidas ao abrir, então não travam celulares simples); mínimo **300 × 300 px**. Fora disso, aparece a mensagem com o motivo.
* **Preparo automático, no próprio navegador** (o envio fica leve mesmo em Wi-Fi fraco): gira conforme a posição do celular, deixa **quadrada sem cortar o produto** (fundo branco; ou *Aproximar*), gera **600 × 600 px** e miniatura de **200 × 200 px** em WebP (~50 KB) e **remove os dados ocultos** (localização, modelo do aparelho, data).
* **Busca pelo código de barras:** consulta a base aberta **Open Food Facts** (boa para limpeza, copa e higiene) e, se houver `COSMOS_TOKEN` no `.env`, a base brasileira **Cosmos/Bluesoft** (cadastro gratuito). Só **sugere**: quem cadastra confere e confirma. Requer internet no servidor; o resto funciona sem.
* **Onde aparece:** miniatura na lista de produtos (com o filtro *Só sem foto*), no pedido com login, no pedido pelo QR e na ficha aberta pela etiqueta.
* **Armazenamento:** `backend/uploads/produtos` (ou `PHOTOS_DIR`). O backup automático mantém cópia em `backups/fotos`, e o sistema recupera sozinho, ao iniciar, fotos que sumirem do disco.

A lista de **unidades** foi completada (Quilo, Grama, Litro, Mililitro, Metro, Centímetro, Fardo, Dúzia...) e a unidade atual do produto passou a aparecer sempre na edição — antes, um produto em uma unidade fora da lista abria como "Unidade" e podia ser trocado sem aviso ao salvar.

### Acessibilidade e celular
* Todo campo com título tem o rótulo **ligado ao campo** (leitores de tela anunciam o nome; clicar no título coloca o cursor no campo), inclusive as dicas.
* Botões de ação com área de toque de pelo menos 36 px (Usuários e Setores tinham 26 px).
* Nos cartões de resumo, o valor **nunca é cortado** no celular: o ícone sobe e o número diminui.
* Abas com muitas opções rolam no celular com um esmaecimento à direita indicando que há mais.

### Listas longas com busca
Os seletores com muitos itens passaram a ter **ordem alfabética e campo de busca** (sem acento, com destaque do trecho encontrado e navegação pelo teclado): **categoria** no cadastro de produto, **vincular a produto existente** e **categoria do item novo** na importação de XML, **produto** no relatório Kardex, **setor, local e responsável** do patrimônio (no cadastro e nos filtros), e **a contagem** na tela de Inventário — nesta, as contagens **Em contagem** aparecem em um grupo no topo, com situação, data, quem abriu e o progresso.

### Compra em unidade fracionada (peso, volume, metragem)
Produtos com fração configurada (ex.: unidade **Quilo**, fração **Grama**, 1000 por unidade) podem ser **comprados na unidade menor**:
1. Escolha o produto; aparece o seletor **Comprado em** (*Quilo* ou *Grama*).
2. Informe a quantidade na unidade da nota (ex.: **339 Grama**) e o **custo por Quilo** (ex.: R$ 29,50).
3. O sistema calcula na hora: `339 Grama × R$ 29,50 por Quilo = R$ 10,00 · entra no estoque como 0,339 Quilo`.
4. No estoque, o saldo fica como **embalagens fechadas + avulsas** (1.500 g viram `1 Quilo + 500 Grama`), e a retirada fracionada funciona normalmente.

Os relatórios (reposições, custo médio, inventário contábil e Kardex) convertem a compra fracionada para a unidade de estoque, então o valor e a quantidade não ficam distorcidos. Editar ou excluir a nota estorna pelo mesmo cálculo.

### Lançamento de itens: edição e cadastro rápido
* Cada item já lançado na nota tem **Editar** (quantidade e preço) além de excluir — não é preciso remover e lançar de novo.
* **Cadastrar Novo** cria o produto na hora, com a opção **Permitir fração (compra e retirada)**. O produto nasce com estoque zero: **o estoque só é somado quando a nota fiscal é salva**, e até lá os itens podem ser ajustados ou removidos.

### Busca de fornecedores e produtos na nota fiscal
Em *Entradas → nova nota*, os campos **Fornecedor** e **Buscar produto** agora têm busca: ordem alfabética, busca sem acento por nome, **nome fantasia**, **CNPJ (com ou sem pontuação)**, contato ou e-mail, navegação pelo teclado (↑ ↓ Enter Esc), fornecedores **usados recentemente** no topo, número de notas e data da última compra. **Cadastrar novo fornecedor** direto da lista, sem sair da nota.

### Produtos em lista
*Almoxarifado → Produtos e estoque* agora é uma lista (tabela no computador, lista compacta no celular), com nome completo, sem cortes. Filtros: busca, categoria, ordenação e **Estoque: Todos / Com estoque / Baixo / Sem estoque** (os cartões do topo também filtram ao clicar). O botão **Exportar** gera o CSV do que está filtrado.

### Etiquetas (prateleira, produto, placa e patrimônio)
*Almoxarifado → Etiquetas*, em 3 passos: escolha os itens → ajuste → pré-visualização em tamanho real.
* **Prateleira:** nome do produto em letras grandes, categoria e quantidade em destaque (ex.: `DETERGENTE NEUTRO · 4 UND`). A quantidade pode ser o **estoque atual**, um valor **definido** item a item ou ficar **em branco** para anotar à mão. Campo **Local** (ex.: Estante 2 · Prateleira B) geral ou por item.
* **Produto (QR):** QR Code gerado no próprio sistema; pode carregar os itens de um pedido autorizado. Ao ler o código (inclusive o da etiqueta de prateleira), a ficha mostra **o saldo em estoque no momento da leitura** — com a equivalência em frações, quando houver — além de categoria, unidade e preço unitário.
* **Placa de categoria:** placa A4 com o nome da categoria para o topo da estante.
* **Patrimônio:** plaqueta com tombamento, nome e local. O QR Code abre a **ficha pública do bem** (`/public/patrimonio/<tombamento>`) com setor, local, responsável, classificação contábil, nota fiscal, data de aquisição e últimas movimentações — sem login e sem exibir valores financeiros.
* Formatos: **Colacril CA4356 (33 por folha)**, A4 com 8, 10, 14, 21 ou 40 etiquetas, faixa larga, placa A4 e rolos térmicos 100×50 e 60×40 mm.
* **Começar na etiqueta nº** reaproveita folhas já usadas; **Calibrar impressora** corrige deslocamentos (fica salvo); **Contorno para recorte** para imprimir em papel comum.
* O tamanho da letra se ajusta sozinho ao espaço, sem cortar palavras.

### Notas fiscais, mesclagem e retirada fracionada
* **Produtos → filtro "Nota fiscal"**: *Com nota* / *Sem nota* mostra quais itens têm (ou não) nota fiscal de entrada vinculada; itens sem nota ganham o selo **SEM NOTA** e o Excel exportado traz a coluna "Notas fiscais".
* **Relatórios → Inventário contábil → "Nota fiscal"**: *Todos*, *Somente com nota fiscal vinculada* ou *Somente sem nota*. O relatório ganha a coluna **Notas fiscais** com os números das notas que citam o item (todas, da mais recente para a mais antiga, no PDF e no Excel).
* **Mesclar produtos semelhantes**: ao editar um produto, o aviso "Já existem produtos parecidos" tem o botão **Mesclar**. Você escolhe qual cadastro permanece; o estoque soma e **todas as notas fiscais, pedidos e contagens dos dois passam para o que fica**. O outro sai do catálogo. Só mescla itens com a mesma unidade e não funciona durante uma contagem de inventário aberta. Não pode ser desfeito.
* **Retirada fracionada genérica**: vale para qualquer produto — folhas de um pacote, metros de um rolo, gramas de um quilo, unidades de uma caixa. Informe "1 [unidade] = N [subunidade]" (nome livre; botões de atalho e sugestão automática para Quilo, Litro, Metro, Resma, Caixa...).

### Pedidos a entregar
Na tela **Pedidos** a aba **A entregar** mostra os pedidos já autorizados e com estoque reservado, mas ainda sem recebimento confirmado (balcão, QR ou assinatura). Nela aparece a **lista de separação**: os produtos de todos esses pedidos somados (por unidade), com setores e botão **Imprimir lista de separação**. Dá para filtrar por setor e buscar. Pedidos antigos (baixa na aprovação, sem recibo digital) não entram, para não encher a lista.

### Lista de compras sem ruído e pedidos de compra
**Quem entra na lista de compras (Relatórios › Lista de compras):** produto com *estoque mínimo cadastrado* que chegou nele, ou produto que *vai acabar antes da compra chegar* (consumo diário × **prazo de reposição**, padrão 15 dias; o mínimo "automático" aparece marcado na coluna Mínimo). Produto sem mínimo e sem consumo no período **não entra** — antes, o "mínimo geral = 20" colocava mais de mil itens parados na lista. O campo "Mínimo geral (opcional)" continua existindo, desligado (0).

**Pedidos de compra (Almoxarifado › Pedidos de compra):**
1. Na lista de compras, marque os itens e clique em **Gerar pedidos de compra**: sai um *rascunho por fornecedor* (itens sem fornecedor ficam de fora, para cotar).
2. Abra o rascunho, ajuste quantidade, preço e previsão de entrega, imprima o **PDF** para o fornecedor e use **Marcar como enviado**.
3. Quando a nota chegar, lance-a em **Entradas** como sempre. No pedido, a seção **Pedido × nota fiscal** lista as notas do fornecedor que casam com o pedido: **Conciliar** compara item a item (pedido, chegou, diferença, preço combinado × preço na nota). O pedido vira *Parcial* ou *Recebido* sozinho; se vierem duas notas, elas somam. Produto que veio fora do pedido e preço diferente do combinado ficam destacados. **Desfazer** desliga a nota sem mexer no estoque.

A conciliação **não altera o estoque** (o estoque entra pelo lançamento da nota); ela só confere. Permissão: a mesma de lançar notas (Administrador e Almoxarife).

### Entrada manual: rascunhos e preenchimento rápido
- **Rascunhos automáticos:** ao lançar uma nota manualmente, tudo o que for preenchido é guardado sozinho (cerca de 1,5 s após cada alteração, e na hora ao sair da tela). Voltar para a lista ou trocar de menu não perde nada: em **Entradas** aparece o cartão **Rascunhos** com *Continuar* e *Excluir*. Ao salvar a nota o rascunho some; se o salvamento falhar (ex.: número de nota repetido), o rascunho continua. Os rascunhos ficam no servidor, então dá para continuar de outro computador.
- **Preço da última compra:** com o fornecedor escolhido, ao selecionar um produto o preço vem da última compra *dele* (com a data abaixo do campo).
- **Adição em Lote por fornecedor:** o botão azul marca de uma vez os produtos que o fornecedor já vendeu, com quantidade e preço da última compra.
- **Barra fixa:** itens, total e conferência com o total impresso no documento ficam sempre visíveis, junto do botão Salvar.
- **Câmera** ao lado do leitor de código de barras (precisa do acesso seguro HTTPS no celular).

### Patrimônio: plaqueta permanente, categorias com ícone e "Meus bens"
- **A plaqueta não precisa mais ser trocada quando o bem muda de lugar.** O QR Code aponta para o *número de tombamento* (`/public/patrimonio/<tombamento>`), e a ficha pública busca setor, sala e responsável **atuais** a cada leitura. O que desatualizava era o texto "Local" impresso: agora a plaqueta traz só dados permanentes (tombamento, nome, categoria com ícone, QR) e a opção *Local* vem **desligada** (se ligar, o sistema avisa que ele desatualiza). Plaquetas já impressas com QR continuam valendo.
- **Consulta pública por categoria** (sem login): `/public/patrimonio` mostra as categorias com ícone e um campo de busca por nome ou etiqueta; a ficha do bem tem o botão *Consultar outro bem* e a categoria leva à lista da categoria.
- **Categoria com ícone:** vem da *Classificação contábil* da planilha (Informática, Móveis, Áudio e vídeo, Climatização, Instrumentos, Esporte, Acervo, Veículos, Máquinas, Imóveis…); classificação nova cai em *Outros* até ganhar regra (`frontend/src/lib/patrimonyCategory.ts`). O ícone aparece na plaqueta, na lista de bens, na ficha pública, em *Meus bens* e no seletor de etiquetas (que ganhou filtro por categoria: imprima "todos de informática" de uma vez).
- **Meus bens (solicitante):** em *Administração › Usuários*, marque os **setores de patrimônio** pelos quais a pessoa responde. Ela passa a ver o menu *Meus bens* (inclusive pelo celular): bens do setor com busca e filtro por categoria, botão **Movimentar** (novo setor e/ou sala + motivo) e a aba **Pedidos** com a situação de cada um (pode cancelar o que ainda está pendente).
- **Movimentação com autorização:** o pedido do solicitante fica *Pendente* até a gestão (Patrimônio › Movimentações) autorizar; ao autorizar, o bem muda de **setor e de sala** e a ficha pública do QR já mostra o novo local. Quem gerencia o patrimônio move direto. O servidor confere o setor do usuário, não aceita origem/status vindos do cliente, impede dois pedidos pendentes do mesmo bem e barra pedido velho (bem que já mudou de setor).

### Patrimônio: histórico, foto, manutenção e inventário por sala

**Ficha do bem** (Patrimônio → clicar no bem; "Meus bens" → *Histórico e defeitos*): foto, linha do tempo e chamados de manutenção em um só lugar.

- **Histórico unificado.** Todo caminho grava na linha do tempo, com quem fez e quando: cadastro, edição, mudança de local/responsável/situação, movimentação aprovada, importação de planilha/CSV, manutenção, conferência de inventário, foto e baixa. O registro é só de acréscimo (não é editável). A consulta pública do QR mostra uma versão resumida, sem nomes de pessoas.
- **Foto do bem.** "Tirar foto" (câmera do celular) ou "Enviar arquivo". A imagem é reduzida no navegador e vai para a mesma pasta de fotos dos produtos, portanto entra no backup e na restauração. Aparece na lista, em "Meus bens", na consulta pública e na busca pública.
- **Manutenção** (Patrimônio → Manutenção). Qualquer responsável de setor pode *reportar defeito*; a gestão acompanha o chamado (Aberto → Em andamento → Aguardando peça → Concluído/Cancelado) com prestador, previsão e custo. Enquanto houver chamado aberto o bem fica com situação "Manutenção"; ao concluir, volta à situação anterior. Para concluir é obrigatório descrever a solução. Há KPIs (abertos, atrasados, custo no ano e total) e exportação CSV/PDF.
- **Inventário por sala** (Patrimônio → Inventário por sala). Escolha a sala, e bipe/leia o QR de cada plaqueta (câmera em leitura contínua, leitor USB ou digitação). O sistema separa **encontrados, faltando, fora do lugar** (cadastrado em outra sala) e **desconhecidos** (etiqueta que não existe). Ao concluir, marque quais bens achados fora do lugar passam a constar na sala; os que faltam ficam registrados como *não localizados* no histórico e todos recebem a data da última conferência. A conferência concluída não pode ser alterada e gera CSV/PDF do resultado.

Rotas novas: `GET /api/patrimony/:id/history`, `POST|DELETE /api/patrimony/:id/photo`, `/api/patrimony-maintenance`, `/api/patrimony-inventories`.

### Importar a "Posição final" por CSV e fotos na ficha de setor

**Importar CSV** (Patrimônio → Importar CSV; modelo em *Baixar modelo*). Colunas: `Ação; Tombamento; Nome; Descrição; Quantidade; Setor; Local; Responsável; Status; Data Aquisição; Valor Unitário; Classificação; Nota Fiscal`.

- **INCLUIR**: cria o bem; se o tombamento já existe, atualiza só os dados cadastrais (nome, descrição, valor, data, nota, classificação). **Local, setor, responsável e situação continuam como estão no sistema**, então reimportar a planilha não desfaz movimentações nem baixas.
- **ATUALIZAR**: como INCLUIR, mas força local, setor, responsável e situação pelo que está na planilha (para realocar em lote).
- **EXCLUIR**: remove o bem do tombamento informado.
- Colunas Local/Responsável/Status em branco nunca apagam o que já existe.

O arquivo `importacao_patrimonio_posicao_final.csv` (1.415 bens da aba "LEVANTAMENTO 31 12 2025") foi gerado a partir da planilha *Posição final*. Bens sem etiqueta entram como `SE-0277`, `SE-0278` e `SE-0319`; bens sem data da nota usam a data de conferência; "n/a" na nota fiscal vira vazio. O arquivo `pendencias_importacao.csv` lista o que merece conferência.

**Fichas de setor com foto.** Em *Patrimônio → Fichas de setor*, o bloco **Fotos dos bens** lista os bens do local escolhido: toque em *Tirar foto* (câmera do celular) ou *Arquivo*, e use *Mostrar só os que faltam* para ir direto aos pendentes. Com **Foto de cada bem na ficha** marcado, a ficha impressa ganha a coluna *Foto* (12 itens por folha em vez de 20). A foto do ambiente continua valendo só para a impressão atual.

### Localização física: armários e prateleiras (com QR Code)

Cada produto pode ter **um local de armazenamento** (ex.: "Armário 7", "Prateleira B"). Para hierarquias, use o próprio nome: "Armário 7 · Prateleira B".

- **Onde informar:** na entrada de nota (manual, por XML ou produto novo rápido), no cadastro do produto e, a qualquer momento, em **Etiquetas → Armários e prateleiras**. Em qualquer seletor de local dá para **cadastrar um novo na hora**.
- **Criar o armário já com os itens:** Etiquetas → Armários e prateleiras → *Novo armário ou prateleira*. Busque, filtre por categoria, marque os itens (ou "Marcar os N da lista") e salve. Itens que estavam em outro local são movidos e a tela avisa.
- **QR Code:** o cartão imprime um QR que abre `/public/local/<id>` — página pública (sem login) com tudo que está guardado ali e o saldo atual. O QR aponta para o local, não para uma lista fixa: mudou o conteúdo, a etiqueta continua certa. A lista e o nº de itens *impressos* no cartão não acompanham mudanças (por isso "Listar itens na etiqueta" vem desmarcado).
- **Etiqueta de produto:** a página pública do produto mostra "Guardado em ..." com link para o armário.
- **Lista de produtos:** mostra o local, permite filtrar por local / "sem localização", busca pelo nome do local e exporta a coluna Local no CSV.
- **Permissões:** criar/editar/excluir locais exige a mesma permissão de gerenciar produtos (Admin e Almoxarife). Excluir um local não apaga produtos: eles só ficam sem localização.
- **Backup:** os locais entram no backup e na restauração. Nesta versão o backup passou a incluir também coleções que faltavam (eventos, manutenções e inventários de patrimônio, ordens de compra e rascunhos de entrada).

### Formulário de pedido (folha para preencher à mão + QR de consulta de estoque)

Menu **Formulário** (todos os usuários, inclusive o administrador; endereço `/formulario-pedido`).

- **Para quê:** imprimir uma folha de pedido de material para professores e setores preencherem à mão (solicitante, material, quantidade, unidade) e entregarem ao almoxarifado, que lança em **Novo pedido**.
- **Setores:** marque um ou mais setores (o nome já sai impresso) ou **Em branco** (setor escrito à mão). "Cópias de cada setor" repete a folha. A última escolha fica salva no navegador.
- **Tamanhos (A4):** 1 por folha (18 linhas), 2 por folha (meia folha, 7 linhas) e 4 por folha (quarto de folha, 6 linhas), com linha de corte opcional.
- **QR Code:** abre a **consulta de estoque** (`/public/estoque`), somente leitura e sem senha — mostra os produtos com saldo, busca por nome, filtro por categoria, o armário/prateleira onde estão e a opção de incluir os sem estoque. O QR **não cria pedido**. O endereço do QR segue a mesma regra das Etiquetas (pode ser alterado ali mesmo na faixa verde).
- **Aviso de retirada:** a folha traz o texto "Retirada dos materiais: apenas às segundas e quintas-feiras" (texto único em `frontend/src/lib/pickupDays.ts`, usado também no cartaz do setor).
- **Canhoto:** parte inferior destacável (setor, nome, data, protocolo) para o solicitante guardar; pode ser desligada.
- **Pedido digital pelo celular:** continua sendo o cartaz do setor (Almoxarifado → Setores solicitantes), que é outro QR.

### Etiquetas de patrimônio na Colacril CA4356 (33 por folha)

*Almoxarifado → Etiquetas → Patrimônio.* O formato **Colacril CA4356** (A4, 100 folhas = 3.300 etiquetas, **63,5 × 25,4 mm**, 3 colunas × 11 linhas, margens 8,8 mm em cima/embaixo e 7,2 mm nas laterais) já vem selecionado.

- **Plaqueta compacta:** QR Code (22 mm) à esquerda; à direita categoria com ícone · CAB, **nº do tombamento em destaque** e nome do bem (até 2 linhas). O QR abre a ficha pública com local, setor e responsável sempre atualizados — por isso o local não vem impresso (marque "Local" só se quiser).
- **Organização:** filtros por **setor**, local e categoria; abas **Todas / A imprimir / Já impressas**; cada bem mostra "a imprimir" ou "impressa". Depois de imprimir, o botão **Marcar como impressas** grava a data (`labelPrintedAt`) — da próxima vez, "A imprimir" lista só o que falta.
- **Folha usada:** "Começar na etiqueta nº" pula as posições já destacadas; "Calibrar impressora" ajusta em milímetros se sair deslocado. Imprima com **escala 100% / tamanho real** (sem "ajustar à página").
- API: `POST /patrimony/labels-printed` (`{ ids }`, permissão de imprimir etiquetas).
- Testes: `frontend/src/__tests__/etiquetaCa4356.test.ts`, `backend/tests/etiquetasImpressas.test.js`.

### Auditoria de telas, regras de negócio e código (22/12/2026)

Relatório completo em `RELATORIO-AUDITORIA-2026-12-22.md`. Mudanças desta versão:

- **Tela branca evitada:** `components/ErrorBoundary.tsx` envolve todas as telas; se uma quebrar, o menu continua e o erro é enviado a `/client-errors`.
- **Autorização simultânea:** `PATCH /orders/:id/status` grava só se o pedido ainda está *Pendente*; a segunda tentativa recebe 409 e devolve a reserva.
- **Motivo ao negar pedido:** campo opcional `reason` (até 300 caracteres) → `denialReason`, mostrado no cartão e na notificação de quem pediu.
- **Auditoria:** exclusão/desativação de produto e exclusão de entrada passam a ser registradas.
- **Acessibilidade:** `aria-label` nos botões de ícone; `Input`/`Select` sem rótulo usam placeholder/primeira opção como nome acessível.
- Testes: `backend/tests/orderStatusRace.test.js`, `frontend/src/components/ErrorBoundary.test.tsx`.

### Conferência de lista (contagem manuscrita × estoque)

Tela **Almoxarifado → Conferência de lista** (`/conferencia-de-lista`, permissão de contagem de inventário).

- A lista do almoxarifado (PDF manuscrito, só os itens **não riscados**: 75 linhas) acompanha o sistema em `backend/data/conferencia-almox-2026-12.json`. Na primeira vez a tela oferece **"Carregar a lista do almoxarifado"** (não duplica).
- Para cada linha o sistema sugere até 4 produtos de nome parecido (nome + marca + medida) com o saldo atual. Quem confere escolhe **"É este"**, **"Buscar outro produto"**, **"Item novo"** ou **"Ignorar"**; dá para **desfazer**.
- Filtros por situação, busca, "só com dúvida de leitura" (onde a letra deixou incerteza) e **Baixar planilha** com o andamento. Os itens riscados ficam consultáveis, em separado.
- A conferência **não altera o estoque**: só registra a decisão. Backend: `ConferenceList`, `utils/conferencia.js`, `/conference-lists`. Testes: `tests/conferencia.test.js`, `__tests__/conferencia.test.ts`.

### Solicitações de compra: fluxo completo, código e acompanhamento

Segue o fluxo do manual do setor (Uso/Consumo → Suprimentos → Bens): **pedido → autorização → compra → chegada → retirada**.

- **Código** `SC-AAAA-NNNN` em toda solicitação (sequencial por ano, nunca repete). A busca aceita o código inteiro, parte dele ou só o número (`12` acha `SC-2026-0012`).
- **Quem faz o quê:** qualquer usuário pede e acompanha as suas; **só quem autoriza compras (Aprovador/Admin)** autoriza ou não autoriza (o motivo é obrigatório e o solicitante vê); o **almoxarifado** registra a compra, atualiza a previsão, avisa que chegou e registra a retirada (o solicitante também pode confirmar a própria retirada). Quem pede só cancela enquanto aguarda autorização.
- **Atenção:** o almoxarife **não autoriza mais** o próprio pedido. A solicitação dele também vai para autorização (só quem tem a permissão de aprovar nasce já "Autorizada").
- **Compra online** exige a **previsão de chegada** (loja/site e rastreio opcionais). A tela mostra "chega em 4 dias (22/12)" ou "atrasada 3 dias". **Compra física** pode ser registrada já como "chegou".
- **Andamento:** o detalhe mostra as etapas e o **histórico** (quem fez, quando, observação, mudanças de previsão).
- **Busca e filtros:** busca livre (código, item, quem pediu, setor, loja, rastreio), situação, tipo (Uso/Consumo, Suprimentos, Bens), urgência, online/física, setor e "só atrasadas". Os quatro cartões do topo (aguardando autorização / para comprar / a caminho / para retirar) filtram com um clique. No celular a lista vira cartões.
- **Avisos:** o sino e o balão (com botões **Abrir** e **Fechar**, 15 s) avisam a nova solicitação (para quem autoriza), a autorização (para quem compra), a compra atrasada, e a recusa, a compra e a chegada (para quem pediu). O sistema confere a cada 60 s; ao entrar, mostra uma vez por sessão o que está esperando você. Não há e-mail.
- Solicitações antigas continuam valendo (viram "Uso/Consumo"; "Aprovada/Recusada" aparecem como "Autorizada/Não autorizada").
- Correção junto: os botões do seletor (urgência/tipo) dentro de formulários enviavam o formulário ao clicar; e o cabeçalho passou a caber em telas de 1300 px.
- Testes: `backend/tests/fluxoCompra.test.js` (transições, permissões, código, prazo, avisos) e `frontend/src/__tests__/compras.test.ts`, `alertaToast.test.tsx`.

### Correção: devolução de embalagem retirada "por fração" não voltava ao estoque

Produto com retirada fracionada (ex.: **Kit** com 20 **Cubos**): se o pedido retirava os cubos por fração e a devolução trazia os 20 de volta, eles entravam só como **avulsas** — o estoque de **kits fechados** continuava zerado e o produto parecia sem saldo para retirada inteira. Agora, ao devolver, as avulsas que completam uma embalagem viram embalagem fechada (o total de unidades não muda). Estornar a devolução continua funcionando.

Para consertar produtos que **já ficaram assim** (no servidor, dentro da pasta `backend`):

```bash
npm run consolidar-avulsas             # só mostra o que mudaria
npm run consolidar-avulsas -- --aplicar   # grava
```

### Pedidos ligados ao produto (Histórico do produto)

Em **Produtos › ícone do relógio (Histórico)** o produto agora tem abas: **Entradas**, **Pedidos de material** (setor, solicitante, protocolo, quantidade, devolução e situação: Pendente → Autorizado → Entregue → Recebido, ou Negado), **Pedidos de compra** (número, fornecedor, quanto foi pedido e quanto já chegou, preço) e **Solicitações** (número, urgência, setor, quem pediu). Cada aba mostra os 100 mais recentes e avisa quando há mais. As abas só aparecem para quem tem permissão: pedidos de material exigem ver pedidos de todos os setores; compras e solicitações exigem permissão de lançar entradas. Rota: `GET /api/products/:id/linked-orders`.

### Pedido pelo QR Code: tema, layout de PC e link do setor

- **Almoxarifado › Setores:** cada setor mostra o caminho do código (`/solicitar/…`) e ganhou **Copiar link** (funciona também em `http`) e **Abrir** (abre o formulário do setor em outra aba, como o funcionário vê).
- **Tela pública de pedido** (`/solicitar/código`): segue o tema da aplicação (claro, escuro azul-marinho ou o do aparelho; botão de tema no topo) e usa o logo colorido/branco conforme o tema.
- **Celular:** continua em uma coluna, com o botão "Enviar pedido" fixo embaixo.
- **Computador (a partir de 1024 px):** catálogo em grade de 2 a 3 colunas com busca e **filtro por categoria** fixos no topo; à direita, quem está pedindo, o **resumo do pedido** (com "x" para remover itens), a observação e o botão de enviar sempre visíveis.

### Endereços de fornecedores por arquivo (quando o servidor não alcança a Receita)

1. Fornecedores › **Completar endereços** › "A consulta não funciona? Importar de um arquivo" › **Baixar lista de CNPJs** (gera `fornecedores-sem-endereco.csv`, colunas `cnpj;nome;endereco`).
2. Preencha a coluna `endereco` (em uma linha: rua, número, bairro, cidade, UF) — ou mande o arquivo para o Claude preencher pela Receita.
3. Mesma tela › **Importar arquivo**. O sistema casa pelo CNPJ e só grava em fornecedor ativo **sem endereço** (nunca troca um já digitado). Mostra quantos foram preenchidos, quantos já tinham e quantos CNPJs não foram achados. Fica registrado na auditoria.

### Botões e lista de compras no padrão do novo visual

- Entradas de materiais: **Importar XML**, **Cupom fiscal (QR Code)** e **Compra rápida** agora são botões de contorno e **Entrada manual** é o botão principal (laranja no claro, laranja suave no escuro). A explicação de cada um aparece ao passar o mouse.
- Botões "Cancelar/Fechar/Voltar" das janelas de entrada, produtos e importação de XML perderam as cores forçadas e seguem o tema claro/escuro.
- Relatórios › Lista de compras: colunas **Mínimo/Ideal** e **Dura** foram juntadas em outras colunas, o painel do roteiro ficou mais estreito e o fornecedor tem largura fixa, então a tabela não precisa mais de rolagem lateral em tela de notebook.

### Completar o endereço de todos os fornecedores de uma vez

Na tela **Fornecedores**, o botão **Completar endereços (N)** mostra quantos fornecedores estão sem endereço e preenche o de cada um consultando o CNPJ (dados públicos da Receita, via BrasilAPI).

- Só preenche fornecedor **ativo**, com **CNPJ completo** e **endereço vazio**. O que já foi digitado nunca é trocado.
- Trabalha em lotes pequenos com uma pausa entre as consultas (a base pública limita o ritmo) e mostra o andamento. Dá para **Parar** e **Continuar** depois; o que já foi preenchido fica salvo.
- Quem não tem CNPJ, ou cujo CNPJ a Receita não encontra, aparece na lista para ser preenchido à mão (edite o fornecedor ou use **Conferir no mapa**).
- Precisa de **internet no servidor**. Sem internet (ou com o serviço fora do ar) a tela avisa e para, sem marcar nenhum fornecedor como "não encontrado".
- **Várias fontes gratuitas**: a consulta tenta a BrasilAPI e, se ela recusar (erro 403 de bloqueio, 429 de limite ou fora do ar), passa sozinha para o CNPJá, depois CNPJ.ws e ReceitaWS. A fonte que recusou descansa 1 minuto. Quando todas falham, a mensagem lista cada uma com o código (ex.: `BrasilAPI: HTTP 403; CNPJá: HTTP 403`).
- **Se todas derem 403**, quem está bloqueando é a rede do colégio (firewall/proxy) ou o IP do servidor. Libere a saída HTTPS para `brasilapi.com.br`, `api.cnpja.com`, `publica.cnpj.ws` e `receitaws.com.br`. Para testar no servidor: `curl -i -A "GAP-CAB" https://brasilapi.com.br/api/cnpj/v1/00000000000191` (deve responder `200`).
- Para usar só uma fonte, no `backend/.env`: `CNPJ_LOOKUP_ONLY=cnpja` (ou `brasilapi`, `cnpjws`, `receitaws`).
- Cada rodada fica registrada na auditoria.

### Novo visual (estilo C) com tema claro e tema escuro azul

Toda a interface foi migrada para o estilo **C** escolhido no canvas de propostas: topo enxuto de uma linha, campos de 36 px com rótulo pequeno acima, cantos mais retos, sombras discretas, tabelas densas e botões de laranja do CAB.

- **Dois temas**: *claro* (cinza neutro) e *escuro* em **azul-marinho do colégio** (fundo `#18243D`, cartões `#202F4D`, destaque em laranja suave). Troque pelo ícone de sol/lua no topo ou em *Aparência* no menu do usuário (Claro, Escuro ou **Sistema**, que acompanha o computador). A escolha fica gravada no navegador.
- **Paleta de comandos (`Ctrl K`, ou `⌘ K` no Mac)**: abre uma busca de telas e ações em qualquer lugar do sistema. Digite parte do nome (sem precisar de acento), use `↑` `↓` e `Enter`; `Esc` fecha. Só aparecem as telas que o seu perfil pode abrir. Também tem atalhos para solicitar compra, trocar o tema, sincronizar e sair.
- **Onde ficam as cores**: `frontend/src/index.css` (variáveis `--gray-*`, `--surface`, `--accent` nos blocos `:root` e `.dark`) e `frontend/tailwind.config.js` (laranja `primary`, raios e sombras). Para ajustar o tom do azul do tema escuro, mude só as variáveis do bloco `.dark`.
- Contraste conferido (texto sobre cartão ≥ 4,5:1 nos dois temas). Etiquetas de impressão e documentos continuam sempre em papel branco.
- Sem dependências novas: a fonte (IBM Plex Sans/Mono) vem do Google Fonts como a anterior; sem internet, o sistema usa a fonte padrão do computador.

### Solicitações de compra e roteiro de compras (Google Maps / Waze)

**Solicitar compra** (menu *Almoxarifado › Solicitações de compra*; para o solicitante, *Solicitar compra*): qualquer usuário que pode fazer pedidos pede um item que o estoque não tem.
Enquanto digita o nome, o sistema confere o catálogo e, se houver algo parecido, mostra **foto, nome, descrição, categoria e saldo** de cada item. A pessoa escolhe:

- **"É este item — pedir reposição"**: a solicitação fica ligada ao produto cadastrado;
- **"Nenhum deles — é um item diferente"**: grava como item novo (o servidor também exige essa confirmação: sem ela devolve 409 `ITEM_EXISTENTE`).

Solicitação de usuário comum entra *Pendente*; de almoxarife/aprovador/admin já entra *Aprovada*. Quem gerencia aprova, recusa (motivo obrigatório, o solicitante vê) ou marca *Comprada*. O solicitante só vê as próprias e pode cancelar enquanto estiver pendente. As aprovadas/pendentes aparecem no topo da **Lista de compras** (Relatórios): as de produto cadastrado entram na lista com um clique.

**Endereço do fornecedor**: novo campo no cadastro (com *Buscar pelo CNPJ* e *Conferir no mapa*). Ao **importar o XML** da nota o endereço do emitente (`enderEmit`) vem junto: fornecedor novo já nasce com endereço; fornecedor existente só recebe se estiver sem (nunca sobrescreve o que foi digitado). Notas por NFC-e/cupom não trazem endereço: complete uma vez no cadastro ou no próprio roteiro.

**Roteiro de compras** (ao lado da *Lista de compras*, para admin e almoxarife): cada fornecedor escolhido nos itens marcados vira uma parada.
- Saída/volta no endereço do colégio (editável em *Backup e configurações › Rotina do almoxarifado › Ponto de saída das compras*).
- **Abrir roteiro no Google Maps** (trajeto completo colégio → lojas → colégio; acima de 9 lojas divide em trechos encadeados) e **Waze** (o Waze aceita um destino por vez: botão "ir para a próxima loja" + "já passei aqui").
- Loja sem endereço aparece em destaque com um campo para digitar; o endereço é gravado no cadastro do fornecedor.
- Ordem ajustável com as setas; *Copiar roteiro (WhatsApp)* e *Ver mapa aqui* (mapa embutido sem chave de API).
- Não há cálculo de distância sem internet: a ordem inicial é a da maior compra; se o endereço da loja for digitado como coordenadas (`-8.0631, -34.8827`), a ordem inicial usa a proximidade.

Testes: `backend/tests/solicitacaoCompra.test.js` (a parte "banco real" roda com `GAP_TEST_MONGO=... npm test`), `frontend/src/__tests__/roteiro.test.ts`.

### Compra rápida (material que já sai para um setor ou pessoa)
Em **Almoxarifado → Entradas**, o botão **⚡ Compra rápida** abre o mesmo formulário de entrada, no modo rápido (dá para alternar entre *Nota fiscal / cupom* e *Compra rápida* no topo). É o "uso e consumo" sem a burocracia da nota:
* **Para quem:** o **setor é obrigatório**; a **pessoa** (escolhida entre os usuários ou digitada), o **motivo** e a **data da baixa** são opcionais.
* **Nota e fornecedor opcionais** (campo "Tem nota ou cupom?"). Sem número, o sistema cria **CR-AAAAMMDD-001, 002…**; sem fornecedor, usa **"Compra rápida (sem fornecedor)"**, criado sozinho na primeira vez.
* **Estoque:** todos os itens são de consumo direto: o **saldo não muda**, mas a compra entra e sai no Kardex ("Compra rápida CR-…"), nos relatórios de saídas, no consumo por setor e no gasto/orçamento do setor. O último preço de compra do produto é atualizado.
* Na lista de entradas aparece o selo **⚡ Compra rápida**. Continua valendo o rascunho automático, e o modo é guardado nele. Editar ou excluir funciona como nas demais entradas (excluir não mexe no estoque, porque nunca entrou).
* Itens de compra rápida não podem ser trocados para "estoque" depois. Se a compra precisar entrar no estoque, lance como entrada de nota fiscal.

### Procurar nota pelo valor (faixa de valor)
Nas telas **Notas da Receita** e **Entradas (Notas fiscais)** há os campos **Valor a partir de** e **Valor até** (em R$), para achar uma nota quando não se sabe o fornecedor nem o número. Aceita `500`, `1.234,56` ou `R$ 800,00`; preencher só um dos dois vale como "no mínimo" ou "no máximo", e o limite exato entra. Combina com os demais filtros (empresa, CNPJ, datas...), e o resumo no topo mostra quantas notas e o total do que sobrou. Nas Entradas o valor comparado é o total da nota.

### Relatórios mais assertivos (revisão)
Revisão dos números entre telas. O que estava divergindo e foi corrigido:
* **Uso e consumo no relatório *Saídas e reposições*:** a compra para consumo direto aparecia como *reposição de estoque* e não aparecia como saída. Agora ela **não conta como reposição** e entra nas **saídas do setor**, com a NF como documento (selo "Consumo direto"). O cartão de saídas informa "N pedido(s) + N NF de consumo direto".
* **Indicadores (gasto por setor e orçamento mensal):** o consumo direto passou a contar no gasto do setor e do mês; antes o orçamento do setor ignorava essas compras.
* **Início × Produtos:** o "Estoque avaliado" do Início usava o último preço × só as embalagens fechadas (R$ 517,50 no teste) e a tela Produtos usava custo médio × embalagens + avulsas (R$ 547,50). Os dois usam agora **a mesma regra** (custo médio ponderado, com avulsas), igual ao Inventário contábil. O alerta de estoque baixo do Início também considera as avulsas.
* **Consumo por setor:** agora tem **prévia na tela** (barras por setor; clique para ver os produtos de maior valor de cada um). A coluna "Quantidade" do PDF/Excel somava unidades diferentes (caixas + pacotes + folhas), o que não significa nada; foi trocada por **"Produtos diferentes"**.

### Pendências sugeridas (não alteradas)
* `npm audit`: há pacotes com avisos (multer, nodemailer, body-parser, joi, mongodb e, no navegador, `xlsx`, que ainda não tem correção). Atualizar com `npm audit fix` em ambiente de teste antes de levar ao servidor.

### Visual novo, imagens de produtos e cartões
* **Visual:** fundo com degradês suaves da cor do colégio, cabeçalho e janelas em vidro com desfoque, cartões translúcidos com um brilho leve que acompanha o mouse, transição ao trocar de tela e entrada em cascata dos cartões. Funciona nos temas claro e escuro. Quem usa *reduzir movimento* no sistema operacional (ou imprime) fica sem animações.
* **Produtos em cartões:** em *Produtos e estoque* há o botão **Cartões / Lista** (a escolha fica salva no navegador; o padrão é Cartões). Cada cartão mostra a foto, a situação (Sem estoque / Baixo / Em estoque), a barra de nível (estoque ideal cadastrado, ou 3× o ponto de reposição), o local e as ações. Sem foto, aparece o emoji do produto sobre um fundo na cor da categoria.
* **Emoji provisório (sem foto):** produto sem foto mostra um emoji escolhido pelo nome (☕ café, 🧻 papel higiênico, ✏️ lápis, 🖍️ pincel atômico...) e, se o nome não ajudar, pela categoria; sem pista nenhuma, as iniciais. Funciona sem internet e some sozinho quando a foto real é enviada. As regras ficam em `frontend/src/lib/emojiProduto.ts` (lista simples, fácil de ampliar). Por decisão do colégio, a busca de imagens da internet (Openverse/Wikimedia) ficou **desligada**: o código continua no projeto (`ImagensProdutosModal.tsx` e `/api/products/photo-suggestion-name`), mas não há botão na tela.

### Notas da Receita: filtros e organização
* **Filtros:** empresa (sem acento/caixa), CNPJ (com ou sem pontuação), número da nota (ignora zeros à esquerda), período de emissão (com atalhos 7 dias, 30 dias, este mês, este ano) e ordenação (mais recentes/antigas, maior/menor valor, empresa). A lista mostra o total de notas e o valor do que está filtrado.
* **Colar o DANFE:** ao colar a chave (ou o texto do DANFE, com espaços ou o link do QR Code) a lista passa a mostrar **só aquela nota, em destaque**; se ela ainda não estiver na lista, é buscada na Receita. O botão *Mostrar todas as notas* volta à lista.
* **Organização:** as notas aparecem agrupadas por mês, com quantidade e valor de cada mês. Notas **emitidas pelo próprio colégio** (CNPJ do certificado) saem da fila de entrada e ficam numa aba própria. É possível selecionar várias notas e **ignorar/devolver à fila em lote**.

### Entradas de "uso e consumo" (compra que já saiu)
Para registrar compras de material que **já foi usado** e nunca chegou a ficar no almoxarifado: o item entra na nota e sai na hora, só para controle. O saldo do estoque **não muda**.

* **Como marcar:** na entrada manual e na conferência de **XML, cupom (QR Code) e Notas da Receita**, cada item tem o seletor **Estoque / Uso e consumo**. O botão **Marcar todos como uso e consumo** aplica a todos de uma vez (uma nota pode misturar os dois destinos).
* **Dados pedidos:** **setor que consumiu** (obrigatório), data do consumo (padrão: a data da nota; pode ser alterada), responsável e motivo (opcionais).
* **Kardex:** o produto mostra a linha **ENTRADA** (fornecedor, NF) e logo depois a linha **CONSUMO DIRETO** (setor); o saldo continua igual.
* **Relatórios:** o *Consumo por setor* soma o uso e consumo ao que os pedidos retiraram (coluna "Uso e consumo (notas)"), e o *Inventário contábil* conta a saída direta. As compras continuam nos relatórios de compras e de gasto por fornecedor, pois o dinheiro foi gasto.
* **Lista de entradas:** selo **Uso e consumo** nas notas que têm esses itens e filtro "Só notas com itens de uso e consumo".
* Editar a nota troca o destino do item e acerta o saldo (estoque → consumo tira, consumo → estoque soma). Excluir a nota desfaz só o que entrou no estoque. O rascunho guarda o destino e o setor.
* O preço de compra continua atualizando o último preço do produto. Itens de consumo não recebem local de guarda.

### Aplicativo cliente para Windows (servidor continua no Linux)
Para os computadores de operação que **só usam** o GAP: o servidor e o banco de dados ficam no servidor Linux da escola e o Windows recebe apenas a janela do sistema. Tudo o que for cadastrado fica no servidor, igual para todos os aparelhos.

* **Gerar:** `./instalador/gerar-instalador-cliente.sh` (precisa só do `makensis`; não baixa nada) → `GAP-CAB-Aplicativo-<data>.exe` (~200 KB).
* **Instalar:** o assistente pergunta o **endereço do servidor** (exatamente como se abre no navegador, ex.: `https://IP-DO-SERVIDOR:3443`) e, opcionalmente, instala o **certificado do colégio** baixando `http://IP-DO-SERVIDOR:4000/cab-ca.crt` do próprio servidor. Cria o atalho **GAP - Almoxarifado** (janela própria do Edge/Chrome) na área de trabalho e no menu Iniciar.
* **Trocar o servidor depois:** Iniciar → GAP CAB → *Trocar servidor* (ou rode o instalador de novo: ele já vem com o endereço anterior).
* **Atualizações do sistema** são feitas só no servidor Linux; o aplicativo cliente não precisa ser reinstalado.
* Não instala Node, MongoDB, serviço nem regra de firewall. Se o computador já tinha o instalador completo (`C:\GAP`), desinstale-o antes para não ficar com dois sistemas.
* **Não testado em Windows real** (compilado e conferido no Linux): no primeiro computador, confira o atalho, o certificado e o login.

### Instalador para Windows (.exe)

Para instalar em um computador do colégio sem precisar instalar Node, `npm` ou mexer em arquivos: rode **`GAP-CAB-Instalador-AAAA.MM.DD.exe`** como administrador e siga "Avançar".

**O que o instalador faz**
1. Copia o sistema para `C:\GAP` (inclui o **Node.js 22**; não precisa instalar nada separado).
2. Cria a pasta de dados **`C:\GAP-dados`** (fotos, backups, logs, configuração). Ela fica fora do programa e **nunca é apagada** por atualização ou desinstalação.
3. Cria a configuração com um **segredo de login exclusivo** daquele computador.
4. Verifica o **MongoDB**: se já existir o serviço, só usa; se não existir, instala o MongoDB Community como serviço (pelo `winget` ou baixando do site oficial). Precisa de internet nessa etapa.
5. Libera a porta **4000** (e 3000) no firewall, apenas para redes **privadas e de domínio**.
6. Registra a tarefa **"GAP CAB"**: o servidor liga **junto com o Windows**, antes de qualquer usuário entrar, e tenta de novo sozinho se parar.
7. Cria atalhos na Área de Trabalho e no menu Iniciar (**GAP CAB**): Abrir, Iniciar, Parar, Fazer backup agora, Restaurar backup, Pasta de dados e Desinstalar.

**Janela própria:** os atalhos **GAP - Almoxarifado** (Área de Trabalho e menu Iniciar) abrem o GAP como um **aplicativo do Windows**: janela sem barra de endereço nem abas, com ícone na barra de tarefas (usa o Microsoft Edge, que já vem no Windows, ou o Chrome; sem nenhum dos dois, abre no navegador padrão). Para fixar na barra de tarefas, abra o GAP e use *botão direito no ícone → Fixar na barra de tarefas*.

**Primeiro acesso:** `http://localhost:4000`, usuário `admin`, senha `admin` (o sistema pede para trocar). Nos outros aparelhos use o IP do computador, ex. `http://192.168.1.10:4000`.

**Restaurar o backup do MongoDB Compass:** menu Iniciar → **GAP CAB → Restaurar backup** (mesmo roteiro do `RESTAURAR-BACKUP.bat`, já usando o Node embutido).

**Atualizar:** rode o instalador novo por cima. Configuração, banco e `C:\GAP-dados` são mantidos. **Desinstalar** remove só o programa; dados e MongoDB ficam.

**Aviso do Windows:** o instalador não é assinado digitalmente, então o SmartScreen pode mostrar "O Windows protegeu o computador". Clique em **Mais informações → Executar assim mesmo**.

**Gerar o instalador** (Linux, com internet): `sudo apt install nsis` e depois `./instalador/gerar-instalador.sh`. O script monta o pacote com as dependências de produção, a interface já compilada e o `node.exe`, e cria o `.exe` na raiz do projeto.

**Roteiro de teste na primeira instalação** (a compilação foi validada, mas o `.exe` ainda não foi executado em um Windows real):
- [ ] Instala sem erro e abre `http://localhost:4000`.
- [ ] `services.msc` mostra o serviço **MongoDB** em execução; o Agendador de Tarefas mostra **GAP CAB**.
- [ ] Reiniciar o computador: o GAP volta sozinho (aguarde cerca de 1 minuto).
- [ ] Outro aparelho na rede abre `http://IP-DO-COMPUTADOR:4000`.
- [ ] **Restaurar backup** com uma pasta do Compass funciona.
- [ ] Se algo falhar: `C:\GAP-dados\logs\servico.log`.

### Itens do cupom fiscal (NFC-e) pelo QR Code

Em **Entradas → Itens pelo QR Code**: leia o QR Code do cupom (câmera, foto ou colando o link). O servidor tenta abrir a página pública da SEFAZ do cupom, lê os itens e abre a **mesma conferência da importação de XML** (fornecedor pelo CNPJ, produtos por nome/apelido, apelidos sugeridos, localização). Depois é só **Finalizar e Salvar Entrada**.

**Como funciona e o que esperar**
- Diferente da NF-e, o cupom **não tem XML disponível por certificado**. O que existe é a página de consulta pública que o QR Code abre; o GAP lê o texto dessa página (padrão "Qtde. / UN / Vl. Unit. / Vl. Total").
- Se a SEFAZ pedir captcha ou login, ficar fora do ar ou usar outro layout, o sistema diz o motivo e oferece o caminho garantido: abrir o link no navegador, **Ctrl+A, Ctrl+C**, e **colar o texto** na mesma janela.
- Só com a **chave** (sem o link do QR Code) não dá para abrir a página sem captcha; o sistema mostra o endereço da consulta e pede o texto colado.
- O servidor só abre endereços `.gov.br` (no máximo 3 redirecionamentos, 15 s, 1,5 MB).
- Os itens vêm **sem NCM e sem código de barras**; confira os produtos na tela seguinte. Se a SEFAZ mostrar o cupom como cancelado, aparece um aviso.
- **Importante**: esta leitura foi testada com páginas simuladas no layout mais comum de consulta de NFC-e; não consegui abrir a consulta real da SEFAZ-PE daqui. Se a leitura direta falhar com um cupom real, o texto colado costuma funcionar; se também não reconhecer, envie o texto da página (sem dados pessoais) para ajustarmos o leitor.

### Notas fiscais direto da Receita (certificado digital)

Com o certificado digital A1 (e-CNPJ, arquivo `.pfx`/`.p12`) do colégio, o GAP consulta sozinho o **Ambiente Nacional da NF-e** (serviço *Distribuição DF-e*) e traz as notas emitidas contra o CNPJ da escola. Elas aparecem em **Almoxarifado → Notas da Receita**, com três ações: **Dar entrada** (abre a mesma conferência da importação de XML), **XML** (download do arquivo original) e **Espelho** (impressão para conferência/arquivo).

**Como ligar**
1. **Administração → Backup e configurações → Notas fiscais da Receita**: escolha o `.pfx`, digite a senha e clique em *Instalar*. O sistema confere a senha, a validade e se o certificado é de CNPJ (e-CPF é recusado).
2. Confira **UF** (padrão PE) e **Ambiente**. Faça a primeira conexão em **Homologação** (teste da Receita) e, funcionando, mude para **Produção**. Ao trocar o ambiente a leitura recomeça do zero.
3. Clique em **Buscar notas agora**. Daí em diante a busca é automática (no máximo a cada hora).

**Como funciona**
- A Receita entrega primeiro o *resumo* (emitente, valor, data). O **XML completo só é liberado depois da "ciência da operação"**. Com *Dar ciência da operação sozinho* ligado, o sistema registra essa ciência (evento 210210 assinado com o certificado) e baixa o XML. Desligando, a nota fica com o selo "XML a liberar" e o botão **Liberar XML** faz isso nota a nota.
- A ciência é um registro legal em nome do CNPJ. A **manifestação conclusiva** (confirmar ou desconhecer a operação) tem prazo de 180 dias e continua sendo feita pela contabilidade/portal da NF-e; o GAP não faz isso.
- Também dá para colar a **chave de acesso** (44 números) e buscar uma nota específica.
- Notas canceladas pelo fornecedor ficam marcadas como *Cancelada*. Ao concluir a entrada (pela tela de Notas ou pelo cadastro manual com a mesma chave) a nota passa para *Lançada* e sai da fila.
- Limites da Receita respeitados: sem notas novas o sistema espera 1 hora; erro 656 (consumo indevido) bloqueia novas consultas por 1 hora; busca por chave limitada a 18 por hora.

**Segurança**: o `.pfx` fica em `<pasta de dados>/fiscal/` com permissão restrita ao usuário do servidor e a senha é guardada cifrada (AES-256-GCM, chave derivada do `JWT_SECRET`). **Se o `JWT_SECRET` mudar, instale o certificado de novo.** O certificado nunca entra no backup; as notas baixadas entram.

**Limites a conhecer**
- O **Espelho** não é o DANFE oficial (o layout oficial é fixo da Receita); ele é montado a partir do XML para conferir a compra. O documento válido é o XML.
- Só chegam notas **emitidas contra o CNPJ do colégio** (compras faturadas no CNPJ). Nota emitida em outro CNPJ ou em CPF não aparece.
- **Cupom fiscal (NFC-e) não passa por esse canal**: a Receita não distribui NFC-e por certificado do destinatário. Para cupom use o botão **Itens pelo QR Code** na tela de Entradas (veja a próxima seção).
- Se a consulta falhar com "cadeia de certificados", ligue *Não conferir a identidade do servidor da Receita* em Configurações.
- Os testes automáticos usam uma Receita **simulada**; a primeira conexão real deve ser feita por quem tem o certificado, preferencialmente em Homologação.

### Apelidos e detalhes do material

- **Apelidos** ("pano de chão" para "saco alvejado"): campo no cadastro do produto, na entrada manual e na revisão da nota XML. Entram na busca de **todas** as telas (Produtos, Novo pedido, pedido por QR, consulta de estoque, etiquetas, inventário, lista de compras). Se o nome do item da nota já for um apelido cadastrado, o XML reconhece o produto sozinho.
- **Sugestões automáticas**, em três fontes: (1) dicionário embutido de materiais de escola (limpeza, papelaria, pedagógico), (2) dicionário **aprendido**: sempre que alguém salva um produto com apelidos, o sistema guarda e passa a sugerir para itens parecidos (mesmo em outra medida: "Rodo 40 cm" ensina "Rodo 60 cm"), (3) produtos parecidos que já têm apelido. O administrador aceita com um toque, desmarca ou digita o que quiser (Enter ou vírgula). Máximo de 12 por produto.
- **Produtos já cadastrados**: em *Produtos* há o botão **Sugerir apelidos**, que lista os produtos sem apelido que já têm sugestão. Tudo vem marcado; desmarque o que não serve e aplique.
- **Detalhes do material** (marca, tamanho, cor, para que serve, o que vem na embalagem): campo opcional no cadastro. O solicitante vê em **Ver detalhes** no Novo pedido, no pedido por QR do setor e na consulta de estoque, junto com "Também chamado de". Na tela do pedido por QR, que antes só mostrava o nome, agora aparece também a descrição.
- O dicionário aprendido entra no backup e na restauração (coleção "Dicionário de apelidos").

### Rotina do almoxarifado: dias de retirada, consulta de estoque, avisos e bens

- **Dias de retirada configuráveis** (*Administração → Backup e configurações → Rotina do almoxarifado*): marque os dias da semana (padrão: segunda e quinta). O formulário de pedido, o cartaz do setor e a consulta pública passam a dizer, por exemplo, "apenas às segundas e quintas-feiras". Os cartazes já impressos **não mudam sozinhos**: imprima de novo depois de alterar.
- **Consulta pública de estoque (QR do formulário)** mostra só **Disponível / Pouco / Sem estoque**, calculado sobre o saldo *real*: físico menos o que está reservado em pedidos autorizados. "Pouco" vale quando restar até o ponto de reposição do produto — ou, se o produto não tiver, até o limite geral configurado (padrão 20). Nenhuma quantidade exata é exposta. A página do armário (etiqueta de local) continua mostrando quantidades, por ser de uso interno.
- **Aviso de pedido pendente**: quem aprova ou entrega recebe no sino (com balão na tela e o número no título da aba do navegador, ex.: "(2) GAP") cada pedido novo aguardando decisão. O sino não aparece em tela de celular; no celular vale o contador de *Pedidos* no menu.
- **Solicitantes movimentam bens do próprio setor**: em *Meus bens*, quem é responsável por um setor move o bem de sala/setor na hora; o histórico e a auditoria registram quem moveu. Só vale para bens dos setores dele. O administrador pode desligar essa opção (então o pedido fica *Pendente* para a gestão do patrimônio autorizar).
- **Foto no celular**: o envio agora tem tempo limite de 90 s, tenta de novo uma vez se a rede cair, tem plano B quando o celular não gera a imagem e mostra o motivo em linguagem simples. Toda falha é gravada no log do servidor (`backend/logs`, linhas `[cliente]`) com o modelo do aparelho, a etapa e o tamanho da foto — se o erro voltar, procure ali.

### Restaurar o backup do MongoDB Compass com segurança

1. Em *Backup e configurações → Restaurar backup*, selecione os arquivos `.json` exportados pelo Compass (um por coleção) e clique em **Verificar antes**. Nada é gravado: o sistema mostra quantos registros vieram por coleção e avisa sobre `_id` repetido, referências para registros que não existem, usuário sem senha, tombamento repetido, saldo negativo e **ausência de administrador ativo** (esse último bloqueia o modo "substituir").
2. Escolha *Mesclar* (não apaga nada) ou *Substituir* (banco novo) e clique em **Restaurar**. Ao final aparece a **conferência final**: cada coleção do banco é comparada com o que o backup trazia.
3. Pelo terminal é igual: `npm run restore -- <pasta> --check` só confere; `npm run restore -- <pasta> --replace --yes` restaura e confere no fim.

Ensaio feito: um banco de teste foi exportado no formato do Compass (`gap.<coleção>.json`, Extended JSON), restaurado em um banco novo com `--replace` e o sistema subiu nele (login, produtos, pedidos, setores, consulta pública). O ensaio usou uma cópia gerada por nós — **não** o seu backup real; rode **Verificar antes** nele primeiro.

### Tema escuro
Ícone de lua/sol no topo, ou *menu do usuário → Aparência* (Claro, Escuro, Sistema).

---

## 9. Backups de rotina
* **Pela tela:** *Backup e configurações → Baixar backup completo* (um arquivo `.json` com todas as coleções).
* **Pelo servidor:** `FAZER-BACKUP.bat` → gera `backend/backups/backup_AAAA-MM-DD_HH-MM/` com um arquivo por coleção (formato do Compass).
* Sugestão: agende o `FAZER-BACKUP.bat` diariamente no Agendador de Tarefas e copie a pasta para outro disco/nuvem.

---

## 10. Enviar o projeto para o GitHub
Repositório do projeto: **https://github.com/leosfilho08/almoxarifadoCAB** (privado). O pacote já vem com o Git inicializado e os commits da v3.

1. Instale o Git: https://git-scm.com/download/win
2. Dê dois cliques em **`ENVIAR-GITHUB.bat`** e pressione Enter para confirmar o endereço.
3. Na primeira vez, o Git abre o navegador para você entrar na sua conta do GitHub.

O script:
* cria a etiqueta **`versao-anterior-v2`** apontando para o código que estava no GitHub (para consultar ou voltar, se precisar);
* une os históricos preservando todos os commits antigos, e o conteúdo do repositório passa a ser o da v3;
* envia para o ramo principal do repositório (main ou master, detectado automaticamente).

No Linux/macOS (ou Git Bash no Windows):
```bash
./enviar-github.sh
```
> O `.gitignore` impede o envio de `node_modules`, `backend/.env` (senhas/chaves) e backups. Se o repositório antigo tinha um arquivo `.env` versionado, ele sai da versão atual, mas continua no histórico: nesse caso troque o `JWT_SECRET`.

---

## 11. Desenvolvimento
```bash
# Terminal 1 — servidor (API na porta 4000)
cd backend && npm run dev

# Terminal 2 — interface com recarga automática (http://localhost:3000, /api é redirecionado ao backend)
cd frontend && npm run dev

# Gerar a versão de produção (atualiza frontend/dist)
cd frontend && npm run build
```
Scripts úteis no backend: `npm run backup`, `npm run restore`, `npm run import-planilha`, `npm run create-indexes`.

---

## 12. Solução de problemas

| Problema | Solução |
|---|---|
| `ECONNREFUSED 127.0.0.1:27017` | O serviço MongoDB não está rodando: *Serviços do Windows → MongoDB Server → Iniciar*. |
| Sistema abre sem os dados antigos | O `.env` aponta para outro banco. Veja no Compass o nome do banco com os dados e ajuste `MONGO_URI` (ou `MONGO_DB=test`). |
| “Não foi possível conectar ao servidor” na tela | O `INICIAR.bat` foi fechado ou o firewall bloqueia a porta 4000. |
| Usuário restaurado não entra | Backups antigos não traziam senha: use `mudar123` e troque em *Usuários*. |
| Impressão não abre | Libere pop-ups para o endereço do sistema no navegador. |
| Relatório demora no primeiro acesso | Normal enquanto os índices são criados na primeira inicialização após restaurar. |
| MongoDB 4.x | Suportado: os relatórios detectam a versão e usam um cálculo alternativo automaticamente. |
| “O estoque mudou durante a autorização” em pedidos vindos de backup antigo | Corrigido na v3.0.1: os registros antigos não tinham os campos novos. A correção é automática ao iniciar o sistema ou ao restaurar um backup. |

---

## 13. Referência da API
Todas as rotas ficam em `/api` e exigem `Authorization: Bearer <token>` (exceto login e etiqueta pública).

| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/auth/login` | Login |
| GET | `/api/products` | Produtos (`fractionUnit`, `unitsPerPack`, `looseQuantity`) |
| POST | `/api/orders` | Cria pedido — itens `{ productId, quantity, unitType: 'pack'\|'fraction' }` |
| POST | `/api/orders/:id/items` | **Adiciona** itens a pedido pendente |
| PUT | `/api/orders/:id/items` | Substitui os itens de pedido pendente |
| PATCH | `/api/orders/:id/status` | Autoriza/nega (admin) |
| GET | `/api/reports/stock-movement?start=&end=` | Saídas, mais saída, mais reposição, série diária |
| GET | `/api/orders?since=<data>` | Pedidos com movimentação desde a data + todos os pendentes (sem `since`: todos) |
| GET | `/api/settings` | Configurações gerais (`lowStockDefault`: limite geral de estoque baixo e da lista de compras) |
| PUT | `/api/settings` | Altera as configurações (permissão de estoque) |
| GET | `/api/admin/export` | Backup completo (Extended JSON) |
| POST | `/api/admin/restore` | Restauração (multipart `files[]`, `mode=merge\|replace`) |
| GET | `/api/admin/db-status` | Contagem por coleção |
| POST | `/api/admin/import-planilha` | Importa a planilha patrimonial |
| GET | `/api/public/label/:productId` | Dados públicos da etiqueta (QR Code) |
