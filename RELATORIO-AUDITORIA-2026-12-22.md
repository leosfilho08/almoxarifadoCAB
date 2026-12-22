# GAP — Auditoria de telas, regras de negócio e código (22/12/2026)

**Como foi feito:** 27 telas percorridas em navegador automatizado (desktop claro 1366 px e celular escuro 390 px) com dados de exemplo, mais cliques nos fluxos principais (novo pedido, autorizar, negar, novo produto, busca Ctrl+K, sino, tema, modais de fornecedor e usuário) e leitura dos controllers de pedidos, reservas, entregas, produtos e entradas.
**Não testável aqui:** caminhos que dependem de MongoDB real, consulta à Receita e o instalador Windows (conferir no servidor da escola).

## 1. Corrigido nesta versão

| # | Problema | Correção |
|---|---|---|
| 1 | **Tela branca**: um erro em qualquer tela apagava a página inteira (Notas Fiscais e Configurações quebravam quando a resposta vinha incompleta) | `ErrorBoundary` em volta de todas as telas: menu e sessão continuam, aparece aviso com "Tentar de novo" / "Recarregar" e o erro é registrado no servidor. Acessos defensivos em Notas Fiscais e Configurações |
| 2 | **Autorização simultânea**: duas pessoas autorizando o mesmo pedido ao mesmo tempo reservavam o material duas vezes | A gravação só vale se o pedido ainda está *Pendente*; a segunda recebe aviso (409) e a reserva dela é devolvida |
| 3 | **Pedido negado sem explicação**: quem pediu não sabia o motivo | Campo "Motivo" ao negar (até 300 caracteres), exibido no cartão do pedido e na notificação do solicitante |
| 4 | Exclusão de produto e de entrada sem registro | Passam a constar na Auditoria (desativar/excluir produto; excluir entrada com estorno) |
| 5 | Botões só com ícone (editar/excluir em Fornecedores, Setores/Locais/Responsáveis de patrimônio, Categorias) sem nome para leitor de tela | `aria-label` e dica ao passar o mouse |
| 6 | Campos de busca e filtros sem rótulo (Pedidos, Patrimônio, Fichas, Etiquetas…) | `Input`/`Select` passam a usar o placeholder / primeira opção como nome acessível — vale para o sistema todo |

Testes: backend 241 aprovados (5 novos), frontend 92 aprovados (3 novos), TypeScript sem erros.

## 2. Recomendado (não alterado — precisa da sua decisão)

**Regras de negócio**
- **Pedidos são excluídos de verdade** (`DELETE /orders/:id`): o histórico some. Sugestão: "arquivar" em vez de apagar, mantendo auditoria e relatórios.
- **Lista de pedidos sem paginação** no servidor (hoje filtra no navegador). Com anos de histórico ficará lenta; sugestão: carregar últimos 90 dias + "ver mais".
- **Excluir entrada** estorna o estoque mesmo que parte já tenha saído (pode deixar o saldo negativo). Sugestão: bloquear ou pedir confirmação quando o saldo ficar negativo.
- **Exclusão genérica** (setores, fornecedores, categorias) não avisa quando há vínculos; produtos já fazem desativação automática — replicar o padrão.
- **Solicitações de compra** carregam até 1000 registros por vez; paginar quando passar de alguns meses de uso.
- **Contagem de inventário a partir da Conferência de lista**: gerar a contagem com os itens "vinculados" (hoje a decisão só fica na lista).

**UX/UI**
- **Produtos** tem 5 botões no topo (Revisar duplicados, Padronizar unidades, Sugerir apelidos, Categorias, Novo produto). Agrupar as 3 ferramentas de manutenção num menu "Ferramentas" deixa só *Categorias* e *Novo produto* à vista.
- **Celular:** alvos de toque abaixo de 30 px em Etiquetas, Formulário, Novo pedido e Patrimônio (botões "−/+", chips); abas em linha (Pedidos, Produtos, Etiquetas, Relatórios) rolam na horizontal sem indicar que há mais — adicionar sombra/seta na borda.
- **Tabelas** de Início e Patrimônio ultrapassam a largura no celular: converter em cartões abaixo de 640 px (como já é em Pedidos).
- **Novo pedido:** o botão "Enviar pedido" fica desabilitado até escolher o setor; a dica só aparece abaixo. Sugestão: realçar o campo "Setor" em laranja quando faltar.

**Código**
- `Products.tsx` (~800 linhas) e `Orders.tsx` (~480) concentram modais e regras: separar em componentes menores facilita testes.
- Muitos `(order as any)`: completar os tipos (`origin`, `requesterContact`, `denialReason`, `receipt`) em `types.ts`.
- Botões em HTML puro convivem com o componente `Button`: migrar gradualmente para o padrão único (foco, carregando, tamanho de toque).
- Operações de estoque em vários passos (entrada, devolução, baixa) não usam transação; exige MongoDB em *replica set* — avaliar quando o banco migrar.
