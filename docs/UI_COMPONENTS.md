# TeamFlow — Componentes reutilizáveis

**Etapa:** 36.3 · **Status:** implementado no frontend, sem iniciar timeline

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

Não foram implementados timeline, drag-and-drop, resize, histórico, rascunhos, alternativas ou estado global. A validação visual em navegador real continua pendente quando houver um browser disponível no ambiente.

## Execução

```bash
cd frontend
npm install
npm test -- --run
npm run build
npm run dev -- --host 127.0.0.1
```

Para executar o fluxo operacional completo, use `docker compose up --build` na raiz e acesse `http://localhost:5173`. Verifique manualmente as páginas Planejamento, Projetos, Equipes e Funcionários, incluindo criar/editar, cancelar, estados vazio/carregando/erro, aprovação de propostas e navegação compacta da sidebar.
