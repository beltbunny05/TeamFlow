# TeamFlow — Plano de implementação do dashboard

**Status:** plano documental; implementação não iniciada
**Data da auditoria:** 2026-12-09
**Escopo:** dashboard operacional desktop-first, React/JavaScript/CSS, consumindo os contratos existentes e sem duplicar regras do Planning Service.

## 1. Resultado da auditoria

O frontend atual é uma aplicação React/Vite sem roteador ou biblioteca de estado. `App.jsx` alterna quatro páginas por estado local; `httpClient.js` usa `fetch`, injeta `X-Organization-Id` e converte erros básicos; as páginas de equipes, projetos, funcionários e planejamento chamam diretamente os serviços Team, Project e Planning. Não existem testes frontend, timeline, drag-and-drop, resize, undo/redo, múltiplos rascunhos persistentes ou histórico consultável.

O CSS atual ainda usa a direção visual anterior (papel, marrom, Georgia, raios de borda e experiência mobile) e contém uma evolução parcial de sidebar. Isso conflita com Titanium Workspace/Electric Navy, Industrial Surface/Soft Contrast, Chakra Petch/Geist, ausência de tracejados e mobile fora do MVP. A adaptação deve ser incremental, sem manter duas linguagens visuais em paralelo.

O backend oferece alocações, transportes, disponibilidade, conflitos, exceções, propostas versionadas, aprovação integral/seletiva, snapshots, `RETAIN/CREATE/UPDATE/CANCEL`, lock por organização, detecção de obsolescência e o contrato agregado de leitura `GET /planning/timeline`. Não oferece múltiplos rascunhos nomeados, histórico de rascunhos, undo/redo ou comparação de alternativas como recurso independente. `REALLOCATE` existe no endpoint de exceções, mas o replanejamento de cadeias longas e sua revisão visual não estão demonstrados.

Classificações usadas abaixo:

- **Implementada:** há evidência concreta no código e/ou nos testes para o escopo da decisão.
- **Parcialmente implementada:** existe suporte relacionado, mas faltam partes relevantes ou validação completa.
- **Ausente:** não há suporte identificado.
- **Não verificável:** a decisão depende de especificação/protótipo/contrato ainda não existente.

Essas classificações não alteram decisões aprovadas nem confundem aprovação de produto com implementação ou teste.

## 2. Contratos disponíveis e limites

Contratos efetivamente identificados:

- Planning: `/planning/allocations`, `/planning/transports`, `/planning/availability`, `/planning/conflicts`, `/planning/proposals` e ações de edição, aprovação, rejeição e descarte.
- Team: CRUD de `/teams`, `/employees`, memberships, indisponibilidades e `/organization-settings/base-location`.
- Project: CRUD paginado de `/projects`.
- Todos os serviços de negócio dependem de `X-Organization-Id`; autenticação/autorização real não estão disponíveis.

Os contratos atuais agora oferecem uma consulta agregada de leitura por projeto/equipe/funcionário, mas não uma timeline visual completa, rascunhos múltiplos, histórico navegável, undo/redo, comparação formal de alternativas ou cadeia de replanejamento. Não devem ser inventados endpoints frontend para suprir essas lacunas; a necessidade deve ser avaliada como expansão explícita de contrato.

## 3. Matriz de rastreabilidade das decisões do dashboard

### 3.1 Decisões funcionais DD-21 a DD-33

| Decisão | Requisitos/regras | Contratos e componentes atuais | Testes/evidências | Lacunas e dependências | Status |
|---|---|---|---|---|---|
| DD-21 Visões integradas | RF-045–047; RN-BR-001, 002, 025 | `GET /planning/timeline`; `PlanningPage`, páginas cadastrais | `TimelineServiceTest` e smoke HTTP confirmado/proposta/isolamento | timeline visual, filtros e navegação ainda dependem da etapa frontend | Implementada parcialmente |
| DD-22 Escala temporal | RF-019–022, 045–047; RN-BR-021–024 | nenhum componente de escala/timeline | testes de intervalos são backend | cabeçalho, escalas, hoje, scroll fixo e limites de datas; depende de timeline | Ausente |
| DD-23 Identificação visual | RF-047; RN-BR-041 | CSS antigo e tabelas; payload traz estados | estados backend testados; identidade visual não testada | tokens, cor estável, proposta/confirmado, transporte, conflito e acessibilidade cromática | Parcialmente implementada |
| DD-24 Interação progressiva | RF-045–047; RN-BR-041, 050 | botões e tabelas; não há popover/modal contextual comum | foco básico em CSS; sem teste de teclado | hover, popover, foco restaurado e edição complexa | Parcialmente implementada |
| DD-25 Edição e rascunho | RF-021, 023, 043–044; RN-BR-027, 029, 048–050 | `PUT /planning/proposals/{id}`, aprovação; `ProposalCard` edita datas/duração | aceitação editou proposta e aprovou seletivamente | drag/resize, lote, conflitos temporários e estado de rascunho visual; depende de semântica de edição | Parcialmente implementada |
| DD-26 Painel lateral de revisão | RF-038, 047; RN-BR-041 | proposta aparece como card abaixo da página | pendências foram verificadas no cenário REST | painel contextual, contador, filtros e cards compactos | Ausente |
| DD-27 Validação em dois níveis | RF-025, 031, 034–039, 043–044; RN-BR-039–048 | `POST /planning/conflicts`, revalidação na aprovação, revisão-base | conflitos, obsolescência e timeout testados | validação local sem motor paralelo, controle de respostas atrasadas e UX de falha | Parcialmente implementada |
| DD-28 Alternativas explicáveis | RF-040–044; RN-BR-043–047 | explicações em itens e projetos não atendidos | `PlanningServiceTest` e aceitação verificam explicações | comparação de impactos e aplicação de alternativa ao rascunho; não há endpoint independente de alternativas | Parcialmente implementada |
| DD-29 Navegação bidirecional | RF-045–047 | nenhum vínculo de seleção entre lista e timeline | não testado | IDs/âncoras, foco contextual e navegação entre recursos e cards | Ausente |
| DD-30 Histórico e múltiplos rascunhos | RF-048; RN-BR-048–053 | versões de propostas e `planning_change_log` no backend, sem consulta frontend | versionamento/obsolescência testados; undo/redo não | API para rascunho nomeado, autosave, recuperação, histórico, restauração e operações agrupadas | Parcialmente implementada |
| DD-31 Seleção múltipla e dependências | RF-023, 043–044; RN-BR-026–029, 048–050 | `itemIds` na aprovação e checkbox em `ProposalCard` | aprovação seletiva e dependências testadas | seleção de timeline, teclado, movimento relativo, dependências visíveis e undo agrupado | Parcialmente implementada |
| DD-32 Transporte e replanejamento em cadeia | RF-028–035, 047; RN-BR-033–038 | CRUD de transportes, chegada, `PUT` de proposta, `RETAIN/CANCEL/CREATE` | transportes pendentes/confirmados e replanejamento básico testados | cadeia longa, sincronização de equipe/funcionário, prévia e alteração apenas no transporte | Parcialmente implementada |
| DD-33 Revisão e aprovação | RF-021, 023, 043–044; RN-BR-029, 048–053, 057 | aprovação integral/seletiva, rejeição e descarte | aceitação validou bloqueio, seletividade, duplicidade e obsolescência | painel de revisão, estados de falha completos e dependências exibidas no frontend | Parcialmente implementada |

### 3.2 Decisões visuais DS-34.1 a DS-34.14

| Decisão | Evidência concreta atual | Lacunas e dependências | Status |
|---|---|---|---|
| DS-34.1 Titanium Workspace | `App.jsx` possui shell e sidebar, mas CSS usa `--paper`/marrom | substituir identidade sem quebrar páginas; tokens aprovados | Parcialmente implementada |
| DS-34.2 Electric Navy | não há `#081B42`/`#BDF500` como tokens institucionais | centralizar tokens e validar contraste | Ausente |
| DS-34.3 Identidade sem arredondamento/tracejado | há bordas retas em parte do CSS, mas também `border-radius` e direção anterior | inventário e remoção de estilos conflitantes | Parcialmente implementada |
| DS-34.4 Tipografia | uso de `system-ui` e Georgia; fontes locais não existem | WOFF2, licença, PT-BR, fallback e escala | Ausente |
| DS-34.5 Densidade | variáveis de espaçamento existem; não há modos de timeline | tokens de densidade, hit targets e linha temporal | Parcialmente implementada |
| DS-34.6 Elevação | há sombra de sidebar mobile; níveis não centralizados | z-index, sombra funcional 5% e overlays | Parcialmente implementada |
| DS-34.7 Tabler Icons | uso de texto/símbolo `☰`, sem Tabler | integração compatível com a stack e nomes acessíveis | Ausente |
| DS-34.8 Componentes | `Feedback`, `FormActions`, `PageHeader` são reutilizáveis | sistema de variantes, estados, tooltip/popover/modal/toast/tabs | Parcialmente implementada |
| DS-34.9 Timeline | não existe timeline; há tabelas | visualizações, paleta estável, proposta/confirmado e conflito sem depender de cor | Ausente |
| DS-34.10 Movimento | transição CSS de tabela e sidebar; tempos aprovados não centralizados | motion tokens, reduced motion e arraste imediato | Parcialmente implementada |
| DS-34.10.1 Conflitos | `danger` e mensagens existem, sem barra elevada/inversão | tratamento visual completo e teste de geometria/foco | Ausente |
| DS-34.11 Navegação | sidebar expandida e modo móvel com transformação; preferência não persiste | modo compacto desktop, preferência entre sessões; mobile está fora do MVP | Parcialmente implementada |
| DS-34.12 Workspace | shell integrado existente, mas páginas são tabelas/formulários | cabeçalhos/colunas fixos, rolagem única e painel contextual | Parcialmente implementada |
| DS-34.13 Responsividade | media queries incluem experiência móvel | manter desktop-first e retirar escopo de operação mobile; validar breakpoints | Parcialmente implementada |
| DS-34.14 Acessibilidade | `focus-visible`, `role=alert/status` e alguns labels existem | auditoria WCAG 2.2 AA, teclado, drag alternativo, contraste e toast | Parcialmente implementada |

## 4. Auditoria técnica resumida

### Frontend

- Estrutura plana por features (`teams`, `projects`, `employees`, `planning`) e componentes comuns pequenos; reutilização existe, mas páginas concentram carregamento, estado, formulários e efeitos.
- Navegação é estado local em `App.jsx`; não há rotas, deep links, histórico de navegação ou estado global.
- Comunicação é `fetch` direto nas páginas, com base URLs e organização vindas de `import.meta.env`. Não há abort de requisições, fila, controle de versão de edição ou proteção contra respostas atrasadas.
- Tratamento de erro mostra mensagens simples; não há classificação de 409/422/503, retry seguro, toast persistente ou foco em erro.
- Não existem testes frontend identificados. O build Vite é a única verificação automatizada observada.
- O CSS combina a direção antiga com a sidebar da etapa anterior; não há tokens semânticos Titanium/Electric Navy nem fontes/iconografia aprovadas.
- O comportamento atual inclui adaptação mobile, enquanto DS-34.13 define mobile fora do MVP. Isso é uma divergência a resolver no plano, não uma autorização para decisão própria.

### Backend

- O Planning Service é autoridade para alocações, transportes, conflitos e propostas; Team e Project mantêm seus próprios dados e são consultados por REST.
- Há persistência de snapshots, exceções, revisões, propostas e log local; há lock PostgreSQL por organização e revalidação de proposta obsoleta.
- `REALLOCATE` está representado em exceções (`allocation_exceptions`), mas não foi identificado como operação completa de edição de cadeia na proposta. O cenário aceito cobriu replanejamento básico, não uma cadeia longa.
- Não há contratos identificados para múltiplos rascunhos nomeados, histórico/undo/redo, comparação de alternativas ou operação de drag/resize; a timeline agregada de leitura foi implementada em `GET /planning/timeline`.
- A aprovação é local e síncrona; não existe transação distribuída, autenticação definitiva ou garantia de consistência quando Team/Project mudam concorrentemente.
- A aceitação anterior demonstrou transportes, snapshots, aprovação seletiva, fixados e isolamento; não transforma as lacunas acima em funcionalidades existentes.

## 5. Plano incremental de implementação

As etapas abaixo são uma sequência de planejamento, não autorização de execução. A ordem pode ser revista somente mediante decisão registrada.

### Etapa 1 — Fundação do Design System

- **Objetivo:** criar tokens, reset e primitives visuais em CSS/React sem TypeScript.
- **Escopo:** Titanium Workspace, Electric Navy, tokens semânticos, tipografia local quando licenciada, estados de foco, densidade, elevação, Tabler Icons e `prefers-reduced-motion`.
- **Dependências:** DS-34.1–34.10.1; verificar assets/fontes e licença; decidir tokens adicionais de sucesso/alerta/foco.
- **Arquivos prováveis:** `frontend/src/styles.css`, novos arquivos em `frontend/src/styles/`, `frontend/src/components/ui/`, `frontend/package.json` somente se a integração Tabler for aprovada.
- **Contratos:** nenhum novo contrato; apenas estados já retornados pela API.
- **Aceite/testes:** contraste, foco, teclado, sem tracejados, `border-radius: 0`, fontes carregadas, reduced motion e build.
- **Riscos/bloqueios:** fontes e Tabler ainda não são dependências aprovadas; não instalar sem justificativa.
- **Aprovação pendente:** valores finais de tokens complementares, estratégia de fonte e integração de ícones.

### Etapa 2 — Workspace e navegação

- **Objetivo:** consolidar shell integrado conforme DS-34.11/12.
- **Escopo:** sidebar expandida/compacta desktop, preferência persistida, cabeçalho, toolbar e navegação sem ocultação total.
- **Dependências:** Etapa 1; decisão sobre rota/deep link e preferência contextual da sidebar.
- **Arquivos prováveis:** `App.jsx`, `components/layout/`, `styles/`, eventualmente configuração de roteamento somente se justificada.
- **Contratos:** nenhum novo; organização e serviços continuam via configuração atual.
- **Aceite/testes:** navegação por teclado, foco, reload, viewport desktop, sem scroll duplicado e sem perder contexto.
- **Riscos/bloqueios:** não transformar navegação em Micro Frontend; mobile permanece fora do MVP.
- **Aprovação pendente:** comportamento de preferência manual versus viewport/rota.

### Etapa 3 — Componentes reutilizáveis

- **Objetivo:** reduzir duplicação das páginas atuais e preparar estados operacionais.
- **Escopo:** Button, Input, Select, DateControl, Tooltip, Popover, Modal, Toast, Tabs, Table, Empty/Loading/Error.
- **Dependências:** Etapa 1; contratos de erros e estados HTTP.
- **Arquivos prováveis:** `frontend/src/components/ui/`, `Feedback.jsx`, `FormActions.jsx`, `PageHeader.jsx`.
- **Contratos:** respostas de erro atuais; mapear 409, 422, 503 sem inventar payloads.
- **Aceite/testes:** estados normal/hover/active/focus/disabled/loading, submit único, foco preservado e mensagens acessíveis.
- **Riscos/bloqueios:** evitar transformar componentes em regras de domínio ou abstração genérica excessiva.
- **Aprovação pendente:** cores/durações finais de toast e comportamento de popover/modal.

### Etapa 4 — Timeline e visões integradas

- **Objetivo:** oferecer Projetos como padrão e alternância Equipes/Funcionários.
- **Escopo:** escala mês/semana/trimestre/período customizado, intervalos inclusivos, linhas fixas, rolagem horizontal/vertical, agrupamento de intervalos fracionados e estados visuais.
- **Dependências:** Etapas 1–3; DD-21/22/23/29; contratos agregados ou composição de consultas existentes.
- **Arquivos prováveis:** `features/planning/timeline/`, `PlanningPage.jsx`, `components/layout/`.
- **Contratos:** `GET /planning/timeline` para a leitura agregada; demais endpoints de alocações, transportes, disponibilidade e propostas para detalhes/ações. O frontend não deve recompor o agregado com chamadas por recurso.
- **Aceite/testes:** três visões com os mesmos dados, projetos contínuos/fracionados, transporte, fixados, indisponibilidade, datas e navegação bidirecional.
- **Riscos/bloqueios:** payload atual pode não conter nomes/localidades suficientes; frontend não pode recalcular conflitos.
- **Aprovação pendente:** escala default detalhada e filtros visuais; o contrato REST agregado está definido, testado e documentado.

### Etapa 5 — Edição de alocações e seleção múltipla

- **Objetivo:** permitir edição assistida no rascunho.
- **Escopo:** drag/resize, edição rápida, edição em lote, Shift/Cmd/Ctrl conforme DD-31, alternativa por teclado, preview de conflitos.
- **Dependências:** Etapa 4; DD-25/27/31; semântica de update e seleção de dependências.
- **Arquivos prováveis:** `features/planning/timeline/`, `PlanningPage.jsx`, hooks de estado/requests.
- **Contratos:** `PUT /planning/proposals/{id}`, `POST /planning/conflicts`, aprovação com `itemIds`; verificar suporte a todas as operações.
- **Aceite/testes:** movimento relativo preservado, conflito temporário não confirmável, resposta atrasada não sobrescreve edição recente, undo agrupado planejado.
- **Riscos/bloqueios:** contratos não definem completamente dependências de seleção; não aplicar alterações automaticamente.
- **Aprovação pendente:** semântica de resize e política de conflitos temporários.

### Etapa 6 — Rascunhos e histórico

- **Objetivo:** suportar múltiplos rascunhos, recuperação e histórico sem confundir confirmado com proposto.
- **Escopo:** nomear, criar, duplicar, excluir, autosave, restaurar original, undo/redo e operações agrupadas.
- **Dependências:** DD-30; backend precisa expor persistência, versionamento e isolamento de rascunhos.
- **Arquivos prováveis:** `features/planning/drafts/`, estado de planejamento, `PlanningPage.jsx`; backend/DB somente após autorização específica.
- **Contratos:** atualmente insuficientes; não implementar somente no frontend como solução definitiva.
- **Aceite/testes:** fechar/reabrir sem perder rascunho, alternar sem mistura, undo/redo, concorrência e isolamento organizacional.
- **Riscos/bloqueios:** provável expansão de backend e migração; histórico atual não é contrato de recuperação.
- **Aprovação pendente:** escopo de histórico, retenção, autoria e modelo de múltiplos rascunhos.

### Etapa 7 — Conflitos e alternativas

- **Objetivo:** tornar conflitos e alternativas explicáveis e acionáveis.
- **Escopo:** painel automático, contadores, cards, filtros, hover/comparação, preview atual/proposto e estados de bloqueio/alerta.
- **Dependências:** Etapas 3–6; DD-26–29; classificação de conflitos aprovada em `BUSINESS_RULES.md`.
- **Arquivos prováveis:** `features/planning/review/`, `ConflictCard`, `AlternativeComparison`, `PlanningPage.jsx`.
- **Contratos:** `POST /planning/conflicts`, payload de proposta e itens não atendidos; avaliar contrato explícito para alternativas.
- **Aceite/testes:** explicação corresponde à API, preview não persiste, aplicação é explícita, teclado e foco funcionam.
- **Riscos/bloqueios:** não inventar eficiência, produtividade ou alternativa que o backend não retornou.
- **Aprovação pendente:** modelo final de comparação e critérios de alerta reconhecível.

### Etapa 8 — Transportes e replanejamento em cadeia

- **Objetivo:** revisar deslocamentos e impactos sem confirmar cadeia automaticamente.
- **Escopo:** origem/destino/duração/chegada, equipe/funcionário, cadeia posterior, preview, preservação de fixados e conflitos afetados.
- **Dependências:** DD-32; regras de chegada, múltiplas etapas/localidades e `REALLOCATE` ainda precisam de fechamento.
- **Arquivos prováveis:** `features/planning/transport/`, `review/`, `PlanningPage.jsx`; backend somente se contratos forem aprovados.
- **Contratos:** `GET/PUT /planning/transports`, propostas e conflitos existentes; insuficientes para cadeia longa completa.
- **Aceite/testes:** transporte pendente bloqueia dependentes, chegada respeitada, alteração não altera confirmado/fixado sem aprovação, falha remota explícita.
- **Riscos/bloqueios:** consistência distribuída e chegada continuam limitadas; não estimar duração.
- **Aprovação pendente:** modelo de dependência de cadeia, múltiplos transportes e operação `REALLOCATE` na proposta.

### Etapa 9 — Revisão e confirmação

- **Objetivo:** concluir revisão integral/seletiva com confirmação autoritativa.
- **Escopo:** painel/modal, seleção de dependências, aprovar tudo/seleção, rejeitar/descartar, estados 409/503 e confirmação após resposta.
- **Dependências:** Etapas 5–8; contratos de proposta e regras de aprovação.
- **Arquivos prováveis:** `features/planning/review/`, `PlanningPage.jsx`, cliente HTTP.
- **Contratos:** `POST /proposals/{id}/approve`, `/reject`, `/discard`, `PUT`, `GET`; não criar confirmação local fictícia.
- **Aceite/testes:** fixados preservados, duplicidade/obsolescência bloqueadas, parcial explícita, dependências obrigatórias, retry seguro.
- **Riscos/bloqueios:** ausência de autorização real e transação distribuída.
- **Aprovação pendente:** apresentação final de alertas e política de retry após falha remota.

### Etapa 10 — Testes, acessibilidade e validação final

- **Objetivo:** demonstrar que o dashboard respeita contratos, decisões visuais e regras operacionais.
- **Escopo:** testes unitários de componentes, integração de requests, acessibilidade, teclado, reduced motion, scroll, concorrência visual e smoke operacional.
- **Dependências:** todas as etapas anteriores e contratos fechados.
- **Arquivos prováveis:** `frontend/src/**/*.test.*` ou estrutura de testes aprovada, `docs/TESTING.md`, `docs/DASHBOARD_CONTRACTS.md`.
- **Contratos:** exemplos reais do cenário de aceitação e tratamento documentado de erros.
- **Aceite/testes:** nenhuma decisão declarada testada sem evidência; WCAG 2.2 AA como meta verificada por critérios, build React e smoke REST.
- **Riscos/bloqueios:** não declarar conformidade WCAG ou desempenho sem medição; não criar cenário operacional fora do escopo.
- **Aprovação pendente:** critérios finais de métricas, cobertura mínima e valores propostos do Design System.

## 6. Decisões pendentes antes da implementação

1. Contrato e modelo de timeline agregada nas três visões — concluído na Etapa 36.4.1 com `GET /planning/timeline`; a implementação visual continua posterior.
2. Múltiplos rascunhos, autosave, retenção, autoria, recuperação e undo/redo persistente.
3. Representação de dependências entre alocações, transportes, cancelamentos e exceções.
4. Escopo real de `REALLOCATE` e replanejamento de cadeias longas.
5. Regras de chegada e múltiplos transportes.
6. Contrato de alternativas comparáveis, se o payload atual não for suficiente.
7. Semântica de drag/resize, seleção múltipla e conflitos temporários.
8. Tokens complementares, fontes WOFF2, licença e integração Tabler Icons.
9. Preferência da sidebar, breakpoints desktop e tratamento de viewport menor sem iniciar mobile.
10. Tratamento frontend de autenticação, autorização, 409, 503, retry e falhas remotas.
11. Critérios de testes frontend, acessibilidade e métricas de desempenho.

## 7. Riscos técnicos

- O frontend pode duplicar regras se tentar calcular disponibilidade, conflitos ou duração; toda validação final deve continuar no Planning Service.
- O contrato atual é suficiente para operação tabular, mas não comprova uma timeline rica nem histórico de rascunhos.
- Respostas assíncronas fora de ordem podem corromper o rascunho se não houver controle de versão no cliente.
- Falhas entre bancos independentes não possuem rollback distribuído.
- `X-Organization-Id` não substitui autenticação/autorização.
- Arraste, scroll fixo e overlays podem gerar problemas de foco, clipping e desempenho; devem ser medidos, não presumidos.
- A direção visual proposta contém valores ainda não fechados; não transformá-los silenciosamente em requisitos rígidos.

## 8. Regra de execução

Este documento não autoriza implementação. A próxima etapa só deve começar após autorização explícita e após registrar, nos documentos de decisões, qualquer nova decisão de produto sobre contratos, estados ou comportamento.

## 9. Progresso real — Etapa 36.2

A Etapa 36.2 foi autorizada e concluída dentro do escopo de workspace e navegação. Foram implementados a estrutura global integrada, a sidebar expandida/compacta com preferência persistida, a navegação hash-based existente, cabeçalho contextual, área de ferramentas, regiões de conteúdo e testes automatizados mínimos do frontend.

Também foram concluídas as verificações complementares da fundação visual: imports locais de fontes restritos aos subsets `latin`/`latin-ext`, auditoria de dependências sem correção forçada do Vite e build de produção. A validação em navegador real não foi possível por ausência de um binário disponível no ambiente e permanece pendência explícita.

Não foram iniciados timeline, drag-and-drop, componentes completos, rascunhos, histórico, revisão avançada ou a Etapa 36.3. A próxima etapa continua dependente de autorização explícita.

## 10. Progresso real — Etapa 36.3

A biblioteca interna de componentes foi implementada e integrada gradualmente. A etapa cobre ações, campos, tabela, estados de dados, paginação, overlays e feedback, com testes de comportamento e documentação em `docs/UI_COMPONENTS.md`.

O Vite foi atualizado controladamente para 7.3.8 após confirmação de compatibilidade. A suíte frontend conta com 12 testes aprovados e o build de produção foi concluído. A validação visual em navegador permanece pendente por indisponibilidade de browser no ambiente.

Timeline, drag-and-drop, resize, rascunhos, histórico, alternativas e a Etapa 36.4 não foram iniciados.

## 11. Progresso real — Etapa 36.4.2

Foi implementado um motor de calendário puro em `frontend/src/features/planning/timeline/`, separado da interface e das regras de negócio. Os módulos cobrem validação e aritmética de datas, geração de períodos semanal/mensal/trimestral/personalizado, geometria inclusiva e normalização de intervalos e transportes.

A estratégia técnica utiliza datas sem horário representadas internamente por UTC, semana de segunda-feira a domingo, escala mensal como padrão e `todayIso(timeZone)` com timezone explícito. O motor preserva as datas reais, recorta apenas a geometria visível e não atribui largura a transportes pendentes. Não foram iniciados timeline visual, drag-and-drop, resize, chamadas REST ou alterações no backend.

A suíte frontend passou nos testes existentes e nos testes do motor em três configurações de timezone; o build de produção também passou. Permanecem as limitações da Etapa 36.4.1 relativas à paginação remota, chamadas por recurso e ausência de benchmark específico do endpoint agregado.

## 12. Progresso real — Etapa 36.4.3

Foi implementada a primeira visão somente leitura da timeline, orientada a Projetos, em `frontend/src/features/planning/timeline/Timeline.jsx` e `timeline.css`. O componente consulta uma única vez `GET /planning/timeline` para o mês corrente, envia o contexto organizacional pelo cliente HTTP existente, exibe somente o planejamento confirmado e trata carregamento, erro, ausência de dados e cancelamento de requisição.

A estrutura utiliza um único contêiner de rolagem, cabeçalho temporal sticky, coluna de projetos sticky e uma grade CSS alinhada por dia. As barras usam `dateToGeometry`, preservam datas originais, têm identidade cromática estável por projeto e organizam sobreposições em níveis visuais sem duplicar a detecção de conflitos do backend. Transportes definidos são posicionados pela duração real; pendências aparecem como marcador, inclusive fora do eixo quando não há data suficiente.

A visão de Equipes e Funcionários, navegação temporal, densidade configurável, edição, drag-and-drop, resize, seleção múltipla e painel definitivo de conflitos permanecem para etapas posteriores.

## 13. Progresso real — Etapa 36.4.3.2

Foram refinados o espaço operacional, a altura mínima e a navegação inicial da timeline. O calendário ocupa ao menos 400 px, preserva sua grade mesmo sem registros e mantém o eixo disponível para o fluxo Criar. A posição inicial prioriza compromissos em andamento, depois o próximo compromisso futuro e, na ausência deles, o dia atual; a localização respeita somente o período consultado.

Foram adicionados controles persistidos para densidade, zoom horizontal, largura da coluna de projetos, Hoje, localização de compromissos e restauração. A alteração de zoom ou largura preserva uma referência temporal central sem alterar datas. O redimensionamento da coluna possui alternativa por teclado e não é resize de alocação.

O fluxo Criar usa a infraestrutura existente: Nova alocação abre Modal com seletores reais paginados de projetos, equipes e funcionários; as demais ações encaminham para os módulos de cadastro existentes. A Etapa 36.4.5 não deve reimplementar esses controles de densidade, zoom, coluna ou restauração.

## 14. Progresso real — Etapa 36.4.4

As visões Projetos, Equipes e Funcionários agora usam o mesmo `TimelineView`, cabeçalho, grid, motor geométrico, barras, transportes, densidades, zoom, coluna redimensionável e preferências persistidas. A diferença entre visões é uma transformação determinística das listas do contrato agregado para linhas e compromissos.

Projetos agrupam por `projectId`; Equipes agrupam somente alocações coletivas cujo `resourceId` corresponde à equipe; Funcionários agrupam alocações individuais e alocações coletivas cujo snapshot `memberIds` contém o funcionário, removendo duplicação causada por múltiplos vínculos. Indisponibilidades são exibidas somente quando retornadas pelo backend.

O seletor de visão não dispara nova consulta. A fonte confirmada/proposta, o intervalo, o zoom, a densidade e a identidade cromática permanecem compartilhados. A visão de Equipes e Funcionários não deriva disponibilidade, conflitos ou vínculos históricos além dos dados retornados.

O agrupamento cria índices por projeto, equipe e funcionário em `O(A)` para `A` alocações e percorre os recursos retornados em `O(P + T + E)`. A renderização permanece linear na quantidade de linhas, alocações, transportes e indisponibilidades visíveis; não há iteração por todos os dias para cada compromisso.

## 15. Supersão pela Etapa 37.0

Este plano permanece como histórico da construção visual das etapas 36.1–36.4.4. A Etapa 36.4.5 e as etapas posteriores do roadmap anterior estão suspensas. A implementação futura deve seguir `docs/MIGRATION_PLAN.md`, que antecipa persistência direta, idempotência, versionamento, consistência distribuída e recuperação antes de editar a timeline ou remover a UI de propostas.

## Etapa 37.4 — transição frontend

`UnifiedProjectForm` é compartilhado por Projetos e Planejamento. A criação usa uma única intenção em `POST /planning/projects`; a edição usa `PUT /planning/projects/{id}` com revisão e idempotência. A PlanningPage acompanha `202`, preserva a chave durante a sessão e atualiza a timeline após confirmação durável. A UI ativa não consulta mais propostas nem exibe aprovação, descarte, fixed ou cadeados; os artefatos backend legados permanecem preservados.

### Encerramento da Etapa 37.4

A transição para criação, edição e exclusão lógica diretas foi validada manualmente e por regressão automatizada. Permanecem preservados os contratos backend legados e os dados históricos. A próxima etapa deverá tratar somente as capacidades hierárquicas e contextuais explicitamente reservadas no roadmap.

## Etapa 37.5 — timeline hierárquica e menus contextuais

Implementada sobre o `TimelineView` compartilhado. Na visão Projetos, cada projeto possui barra principal baseada em `plannedStartDate`/`plannedEndDate`, inclusive sem recursos; participações aparecem em linhas subordinadas e os projetos iniciam recolhidos. O agrupamento usa índices por projeto, equipe e funcionário em `O(A)` para `A` alocações, sem alterar datas, snapshots, `periodMode` ou diagnósticos.

Menus contextuais usam portal para evitar clipping pelo track, mantêm um único menu aberto, fecham por Escape/clique externo e restauram foco. As ações disponíveis são apenas as suportadas: edição/adicionar recursos, exclusão lógica, edição de participação, alteração de período, abertura do módulo e remoção de participação. Resolução de conflitos, drag-and-drop, resize e seleção coletiva continuam fora da etapa.
# Nota de transição backend — Etapa 37.3.3

O backend operacional foi aceito para consumo pela Etapa 37.4. O frontend deverá usar `POST /planning/projects`, `PUT/DELETE/restore /planning/projects/{id}`, as operações diretas existentes e `GET /planning/timeline`. Deve consultar operações por `operationId` ou `Idempotency-Key` após `202`, distinguir `SAVED_WITH_CONFLICTS`/`SAVED_WITH_INCOMPLETE_EVALUATION` de erro estrutural e nunca inferir disponibilidade a partir de listas incompletas. A remoção da UI legada de propostas permanece uma etapa posterior autorizada separadamente.
