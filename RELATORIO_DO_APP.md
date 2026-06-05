# Relatorio do App Controle Beneficente

## Visao Geral

O Controle Beneficente e um aplicativo desktop local para administracao do evento. Ele usa Electron para abrir a janela, React/Vite no frontend, Express no backend local e SQLite como banco de dados.

Estrutura principal:

```text
electron/
  main.cjs
  run.cjs
server/
  db.cjs
  index.cjs
  routes/crud.cjs
  database/controle-beneficente.sqlite
src/
  components/
  config/modules.js
  pages/
  services/
  styles/
```

O banco inicia vazio. A funcao `seedDemoData()` existe apenas para desenvolvimento manual e nao roda automaticamente.

## Livro-Caixa Oficial

O modulo Financeiro e o livro-caixa oficial do evento. Receitas e despesas oficiais devem ser lancadas nele. Os demais modulos registram controles operacionais e nao devem ser somados automaticamente ao financeiro para evitar duplicidade.

No dashboard:

- Financeiro oficial: valores vindos da tabela `financeiro`.
- Controles operacionais: ingressos, pulseiras, doacoes, leilao e fechamento do bar.

## Modulos

- Dashboard
- Ingressos/Pulseiras
- Doacoes
- Estoque
- Fechamento do Bar
- Leilao
- Financeiro
- Voluntarios
- Pessoas
- Pendencias e Observacoes
- Relatorio Final

## Tabelas SQLite

- `pessoas`
- `voluntarios`
- `ingressos`
- `doacoes`
- `estoque`
- `fichas`
- `leilao`
- `financeiro`
- `ocorrencias`

Observacao: `fichas` continua sendo o nome tecnico da tabela do Fechamento do Bar, e `ocorrencias` continua sendo o nome tecnico da tabela de Pendencias e Observacoes para evitar uma migracao destrutiva.

## Campos por Modulo

### Pessoas

- `nome`
- `telefone`
- `tipo`
- `observacao`

Pessoas ainda nao esta integrado como cadastro-mestre nos demais modulos. Os outros cadastros ainda usam nomes em texto livre.

### Voluntarios

- `nome`
- `telefone`
- `setor`
- `funcao`
- `horario`
- `responsavel`
- `observacao`

### Ingressos/Pulseiras

- `numero_pulseira`
- `tipo_pulseira`: consumidor, voluntario_funcionario
- `nome_comprador`
- `responsavel_venda`
- `valor`
- `forma_pagamento`: dinheiro, pix, cartao, outro, nao_informado
- `status_pagamento`: pago, pendente, cancelado
- `status_pulseira`: entregue, nao_entregue
- `entrou_evento`: sim, nao
- `observacao`

Pulseiras de equipe nao contam como ingresso vendido.

### Doacoes

- `codigo`
- `doador`
- `item`
- `quantidade`
- `unidade`
- `valor_estimado`
- `status_recebimento`: prometido, recebido, cancelado
- `destino`: almoco, bar, leilao, venda direta, estrutura, estoque reserva, outro
- `resultado_final`: pendente, usado, vendido, leiloado, sobrou, descartado, devolvido
- `observacao`

O campo antigo `status` foi preservado no banco caso exista, mas os formularios e calculos usam os campos novos.

### Estoque

- `item`
- `categoria`
- `entrada`
- `saida`
- `saldo`
- `origem`
- `observacao`

No frontend, `entrada` aparece como quantidade recebida, `saida` como quantidade usada e `saldo` como sobra. O saldo e recalculado pelo backend como `entrada - saida`.

### Fechamento do Bar

- `tipo`
- `responsavel`
- `turno`
- `forma_pagamento`
- `valor_unitario`
- `quantidade_emitida`
- `quantidade_vendida`
- `quantidade_recebida_bar`
- `observacao`

Este modulo e operacional. Ele nao cria receita oficial automaticamente no Financeiro.

### Leilao

- `codigo_lote`
- `item`
- `doador`
- `valor_estimado`
- `comprador`
- `valor_arrematado`
- `forma_pagamento`
- `status_pagamento`
- `status_retirada`
- `observacao`

### Financeiro

- `tipo`: receita, despesa
- `categoria`
- `descricao`
- `valor`
- `forma_pagamento`
- `status`: confirmado, pendente, cancelado
- `responsavel`
- `observacao`

Este e o modulo oficial para receita, despesa, pendencias financeiras e lucro liquido.

### Pendencias e Observacoes

- `setor`
- `descricao`
- `responsavel`
- `prioridade`: baixa, media, alta
- `status`: aberto, em_andamento, resolvido
- `observacao`

## Rotas API

Rotas gerais:

- `GET /api/health`
- `GET /api/dashboard`
- `GET /api/report`
- `GET /api/report/export/json`
- `GET /api/report/export/csv`
- `GET /api/export/:table`

Rotas CRUD:

- `/api/pessoas`
- `/api/voluntarios`
- `/api/ingressos`
- `/api/doacoes`
- `/api/estoque`
- `/api/fichas`
- `/api/leilao`
- `/api/financeiro`
- `/api/ocorrencias`

Cada rota CRUD aceita `GET`, `GET /:id`, `POST`, `PUT /:id` e `DELETE /:id`.

O `DELETE` faz cancelamento logico em:

- Financeiro: `status = cancelado`
- Doacoes: `status_recebimento = cancelado`
- Ingressos/Pulseiras: `status_pagamento = cancelado`
- Leilao: `status_pagamento = cancelado`

Nos demais modulos, a exclusao ainda e definitiva.

## Dashboard

### Financeiro oficial

Vem da tabela `financeiro`:

- Receita oficial confirmada: receitas confirmadas.
- Despesa oficial confirmada: despesas confirmadas.
- Lucro liquido oficial: receita oficial menos despesa oficial.
- Receitas oficiais pendentes: receitas pendentes.
- Despesas oficiais pendentes: despesas pendentes.

### Controles operacionais

Vem das tabelas operacionais:

- Ingressos pagos: ingressos de consumidor com pagamento pago.
- Ingressos operacional: soma do valor dos ingressos pagos de consumidores.
- Pulseiras consumidores: pulseiras de consumidor nao canceladas.
- Pulseiras equipe: pulseiras de equipe nao canceladas.
- Doacoes estimadas: doacoes nao canceladas.
- Leilao operacional: lotes pagos.
- Bar operacional: valor unitario vezes quantidade vendida.
- Pendencias operacionais a receber: ingressos pendentes de consumidores mais leiloes pendentes.
- Doacoes recebidas: doacoes com `status_recebimento = recebido`.
- Itens pendentes: contagem das listas de pendencias importantes.
- Voluntarios: total de voluntarios cadastrados.

## Relatorio Final

O relatorio final usa `GET /api/report` e consolida:

- resumo financeiro oficial;
- receitas oficiais por categoria;
- despesas oficiais por categoria;
- doacoes recebidas;
- pendencias importantes.

Exportacoes:

- JSON do relatorio consolidado;
- CSV do resumo;
- CSV das tabelas principais.

## Componentes Visuais

- `Layout`
- `Sidebar`
- `PageHeader`
- `StatCard`
- `DataTable`
- `Modal`
- `FormInput`
- `SelectInput`
- `Badge`
- `ConfirmDialog`
- `EntityPage`

## Pontos Ainda Superficiais

- Pessoas ainda nao e cadastro-mestre real.
- Estoque nao possui historico de movimentacoes, apenas saldo por item.
- Fechamento do Bar nao cria lancamentos financeiros automaticamente.
- Ingressos e Leilao nao criam receitas automaticamente.
- Relatorio Final ainda nao tem filtro por periodo ou fechamento formal.
- Nao ha login, permissao, auditoria ou historico de alteracoes.
- Nao ha backup pela interface.

## Riscos Tecnicos Restantes

- Porta fixa do backend em `3333` e Vite em `5173`.
- Banco SQLite fica dentro do projeto durante desenvolvimento.
- Exclusao definitiva ainda existe em Pessoas, Voluntarios, Estoque, Fechamento do Bar e Pendencias.
- Sem testes automatizados permanentes.
- Sem integridade relacional entre pessoas e os demais modulos.
- Risco administrativo de lancar receita operacional e tambem receita financeira sem conferencia.

## Melhorias Recomendadas

1. Criar backup manual do SQLite.
2. Criar fechamento financeiro por forma de pagamento.
3. Integrar Pessoas como cadastro-mestre.
4. Criar auditoria/historico de alteracoes.
5. Adicionar filtros por data.
6. Criar testes automatizados para dashboard e CRUD.
7. Definir regra clara para automatizar lancamentos financeiros sem duplicidade.

