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
1. Em *Almoxarifado → Setores*, confira a faixa que mostra o endereço do QR (verde = acessível na rede; vermelha = ainda aponta para “localhost” e o cartaz não abriria no celular), clique em **Cartaz com QR** e imprima em A4; fixe o cartaz no setor. Cada setor tem o seu código próprio.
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
* **Excluir** um pedido autorizado que não foi retirado **libera a reserva**.
* **Devolução** só depois da retirada (antes disso, basta excluir o pedido).
* Na lista de produtos aparece “N reservado(s)”; nos pedidos, o selo **Reservado · aguardando retirada há X dias** (vermelho a partir de 7 dias); no inventário, “inclui N reservado(s)”.
* Pedido pelo QR e o seletor de produtos mostram só o **disponível** (físico − reservado).
* Nos relatórios, a saída conta **na data da entrega**. Pedidos autorizados antes desta versão já tinham tido baixa na aprovação e foram marcados assim automaticamente (não são descontados de novo).

### HTTPS (opcional)
Com `HTTPS_CERT` e `HTTPS_KEY` no `backend/.env` (arquivos `.pem`), o sistema responde em `https://` na porta `HTTPS_PORT` (padrão 443), a porta antiga redireciona e os QR Codes novos passam a usar `https://`. Para a rede interna, a forma mais simples de gerar um certificado aceito pelos navegadores é o **mkcert** (instale a autoridade dele nos computadores e celulares da escola). Certificado autoassinado também funciona, mas mostra aviso no navegador.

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

### Ponto de reposição e lista de compras
* No cadastro do produto, **Ponto de reposição** (opcional, na unidade de estoque): abaixo dele o produto aparece como estoque baixo. Vazio usa o limite geral.
* *Relatórios → **Lista de compras***: produtos no ponto de reposição e a quantidade sugerida para cobrir N dias, pelo **consumo real** (saídas entregues menos devoluções, nos últimos 90 dias por padrão). Conta: `consumo diário × dias de cobertura − disponível`, nunca menos que o necessário para voltar ao ponto. Mostra quantos dias o estoque dura, o último fornecedor e o último preço; urgentes primeiro; exporta PDF e CSV.

### Repetir pedido
Em um pedido já atendido, **Repetir pedido** coloca os itens no carrinho, usando o cadastro atual e o **disponível de agora** (físico − reservado). O que precisou ser reduzido ou ficou de fora (sem estoque ou fora do catálogo) aparece num aviso.

### Padronizar unidades
Botão em *Produtos*: lista todas as unidades em uso (com quantidade de produtos e exemplos), sugere o nome padrão para siglas de nota (UN → Unidade, PCT → Pacote, CX → Caixa) e unifica as marcadas. Só o nome muda; estoque e quantidades ficam iguais. Fica registrado na auditoria.

### Fotos dos produtos
No cadastro do produto: **Tirar foto** (câmera do celular), **Enviar arquivo**, **Buscar pelo código de barras** e **Excluir foto**.

* **Regras:** JPG, PNG, WebP ou foto do celular; até **10 MB**; mínimo **300 × 300 px**. Fora disso, aparece a mensagem com o motivo.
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
* Formatos: A4 com 8, 10, 14, 21 ou 40 etiquetas, faixa larga, placa A4 e rolos térmicos 100×50 e 60×40 mm.
* **Começar na etiqueta nº** reaproveita folhas já usadas; **Calibrar impressora** corrige deslocamentos (fica salvo); **Contorno para recorte** para imprimir em papel comum.
* O tamanho da letra se ajusta sozinho ao espaço, sem cortar palavras.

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
