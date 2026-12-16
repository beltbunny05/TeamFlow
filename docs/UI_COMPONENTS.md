# TeamFlow — Componentes reutilizáveis

**Etapa:** 36.3–36.4.3 · **Status:** componentes internos implementados; primeira timeline somente leitura integrada

## Organização

Os componentes ficam em `frontend/src/components/ui/` e usam os tokens de `frontend/src/styles/tokens.css`:

| Arquivo | Componentes | Uso atual |
|---|---|---|
| `Button.jsx` | `Button`, `IconButton` | cabeçalhos, formulários, propostas e ações somente com ícone |
| `Form.jsx` | `FormField`, `Input`, `Textarea`, `Select`, `DateInput`, `Checkbox`, `Radio` | campos de funcionários e composição para futuros formulários |
| `DataDisplay.jsx` | `Table`, `LoadingState`, `ErrorState`, `EmptyState`, `StatusIndicator`, `Pagination` | tabela de equipes e estados comuns |
| `Overlay.jsx` | `Tooltip`, `Popover`, `Modal`, `ConfirmDialog` | infraestrutura acessível para ações contextuais |
| `Feedback.jsx` | `ToastContainer`, `useToast` | feedback temporário não bloqueante |

## Contratos principais

- `Button`: `variant` (`primary`, `secondary`, `auxiliary`, `ghost`, `danger`), `loading`, `icon`, atributos nativos e `type`.
- `IconButton`: `icon`, `label` obrigatório e `tooltip` opcional; o nome acessível permanece no botão.
- `FormField`: `label`, `description`, `error`, `required`, `id` e um controle nativo como filho. Gera associação de `label`, `aria-describedby` e `aria-invalid`.
- `Table`: `caption`, `columns`, `rows`, `rowKey` e `onRowClick`. A tabela não calcula paginação, filtros ou regras de negócio.
- `Pagination`: `page`, `totalPages` e `onChange`; não renderiza controles quando há apenas uma página.
- `Modal`: `open`, `title`, `children`, `actions` e `onClose`; possui `aria-modal`, fechamento por Escape, contenção de Tab e retorno de foco.
- `Popover`: `open`, `label`, `children` e `onClose`; fecha por Escape ou clique externo e não contém o foco.
- `ToastContainer`/`useToast`: mensagens de sucesso ou erro no canto inferior direito, dispensáveis e anunciadas por região viva.

## Integração realizada

`PageHeader`, `FormActions` e `Feedback` passaram a consumir os componentes internos. `TeamPage` usa `Table` para a listagem de equipes; `EmployeePage` usa `FormField`/`Input`; `PlanningPage` usa `Button` nas ações de aprovação. As operações REST, filtros, paginação existente, validações e regras de negócio não foram alterados.

As tabelas especializadas de projetos, funcionários e planejamento permanecem com suas marcações locais por enquanto, pois possuem colunas e ações específicas. A extração futura deve manter os contratos dos serviços e não criar uma data grid genérica.

## Acessibilidade e limitações

Foram implementados foco visível via estilos globais, semântica nativa, nomes acessíveis, mensagens de erro junto aos campos, `role="alert"`/`role="status"`, foco em modal, retorno do foco, Escape e contenção de Tab. A meta WCAG 2.2 AA permanece uma meta verificada por evidências, não uma declaração de conformidade integral.

Os componentes estruturais da timeline ficam na feature de planejamento, em `frontend/src/features/planning/timeline/`, e não foram transformados em componentes genéricos da biblioteca UI. `TimelinePanel` carrega o contrato agregado; `TimelineView` apresenta o mês confirmado; cabeçalho, linhas, barras e marcadores de transporte permanecem coesos para preservar alinhamento e rolagem.

O motor geométrico continua separado da apresentação. A timeline usa `dateToGeometry`, `transportGeometry` e `generatePeriods`, mantém barras acessíveis por foco e título, e não detecta conflitos nem altera regras de negócio. Foram implementados apenas leitura, sobreposição visual, conflitos explicitamente retornados, transportes pendentes e estados de carregamento/erro/vazio.

## Formulário operacional unificado — Etapa 37.4

`UnifiedProjectForm` (`frontend/src/features/projects/UnifiedProjectForm.jsx`) é compartilhado entre Projetos e Planejamento. Recebe `mode`, `initialValue`, `catalog`, `catalogLoading`, `formError`, `saving`, `onSubmit` e `onCancel`. Seleciona equipes e funcionários reais, permite projeto sem recursos e serializa participações `INHERITED` ou `CUSTOM`. `planningApi.js` centraliza idempotência, revisões, exclusão/restauração e consulta de operações.

O acompanhamento de `202 Accepted` usa polling cancelável por sessão e consulta por `operationId` ou pela mesma `Idempotency-Key`. O cancelamento do polling não cancela a Saga no servidor. IndexedDB, recuperação após fechamento do navegador, undo/redo e autenticação continuam fora desta etapa.

Não foram implementados drag-and-drop, resize, histórico, rascunhos, alternativas, seleção múltipla, navegação temporal ou edição da timeline. A validação visual em navegador real continua pendente quando houver um browser disponível no ambiente.

## Timeline compartilhada — Etapa 36.4.4

`TimelinePanel` mantém o carregamento e as preferências; `TimelineView` compartilha calendário, grid, cabeçalho, rolagem, zoom, densidade, coluna redimensionável, barras, transportes e estados. A transformação `buildRows` altera somente agrupamento e contexto de apresentação para Projetos, Equipes e Funcionários.

As chaves das linhas combinam a visão com o identificador estável do recurso. As chaves das alocações combinam a visão com o identificador da alocação, evitando confusão quando o mesmo compromisso aparece em perspectivas diferentes. Nenhum componente calcula disponibilidade, composição ou conflito de negócio.

As três visões estão implementadas em leitura. Drag-and-drop, resize de alocações, seleção múltipla, rascunhos, histórico, painel definitivo de conflitos e edição permanecem pendentes.

### Timeline hierárquica — Etapa 37.5

`TimelineView` continua compartilhando calendário, grid, barras e diagnósticos. `buildRows` cria uma linha principal por projeto e linhas filhas por participação, usando identidades do contrato. A barra principal usa o período cadastral real; projetos sem recursos exibem pendência âmbar. `TimelineContextMenu` é renderizado em portal e possui foco, Escape, clique externo e ações conectadas aos fluxos existentes. Não oferece resolução de conflitos antes das etapas 37.9/37.10.

## Execução

```bash
cd frontend
npm install
npm test -- --run
npm run build
npm run dev -- --host 127.0.0.1
```

Para executar o fluxo operacional completo, use `docker compose up --build` na raiz e acesse `http://localhost:5173`. Verifique manualmente as páginas Planejamento, Projetos, Equipes e Funcionários, incluindo criar/editar, cancelar, estados vazio/carregando/erro, exclusão lógica e navegação compacta da sidebar. Propostas e `fixed` permanecem apenas como compatibilidade histórica do backend.
