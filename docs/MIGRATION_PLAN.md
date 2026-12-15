# TeamFlow — Plano de migração operacional

**Etapa:** 37.0 — auditoria técnica e planejamento  
**Data:** 2026-12-10  
**Status:** plano proposto; nenhuma migração ou implementação executada

## 1. Objetivo e premissas

Este plano transforma o fluxo atual, centrado em propostas, em planejamento operacional direto, preservando os quatro microsserviços e os dados existentes. A ordem abaixo evita retirar a UI antiga antes de existir persistência direta equivalente e evita usar o algoritmo de resolução antes de haver versionamento, idempotência e revalidação confiáveis.

R01–R22 em `docs/OPERATIONAL_REDESIGN.md` são a referência funcional. A migração é incremental, aditiva e reversível enquanto os contratos antigos forem mantidos. Nenhum registro de proposta será incorporado automaticamente ao planejamento confirmado.

## 2. Inventário técnico real

### 2.1 Frontend

- `frontend/src/App.jsx`: navegação hash-based, workspace, sidebar e seleção de módulos.
- `frontend/src/features/planning/PlanningPage.jsx`: estado de alocações, transportes e propostas; geração, edição, aprovação e descarte de propostas; fixação/liberação; cancelamento; modal de criação manual de alocação; carregamento paginado de projetos, equipes e funcionários.
- `frontend/src/features/planning/timeline/Timeline.jsx`: carregamento de `GET /planning/timeline`, visões Projetos/Equipes/Funcionários, densidade, zoom, coluna redimensionável, barras, transportes, conflitos retornados e preferências locais.
- `frontend/src/features/planning/timeline/{calendar,periods,geometry,normalize,index}.js`: motor puro de calendário, períodos, geometria e normalização.
- `frontend/src/components/ui/`: `Button`, `IconButton`, `FormField`, campos nativos, estados, paginação, `Tooltip`, `Popover`, `Modal`, `ConfirmDialog` e feedback/toasts.
- `frontend/src/features/projects/ProjectPage.jsx`: cadastro, edição, detalhes, localidades e serviços auxiliares.
- `frontend/src/features/teams/TeamPage.jsx` e `frontend/src/features/employees/EmployeePage.jsx`: cadastros e operações REST de equipes/funcionários.
- `frontend/src/services/httpClient.js`: `fetch`, `X-Organization-Id`, JSON e erros; não há autenticação, retry ou fila de sincronização.

Componentes exclusivos do fluxo a descontinuar na UI: `ProposalCard` e seus estados/handlers em `PlanningPage.jsx`, botão `Gerar proposta automática`, listagem de propostas, campos/ações de aprovação seletiva, indicadores de revisão-base, `fixed`/`Fixar`/`Liberar`, e o texto que condiciona alocação à aprovação. A tabela legada de alocações e a edição de transporte devem ser refatoradas antes de remoção, pois contêm operações úteis ao novo fluxo.

### 2.2 Backend e contratos

**Identity Service**

- Apenas `GET /health` e CORS em `backend/identity-service/src/main/java/com/teamflow/identity/config/CorsConfig.java`.
- Não há login, logout, usuário autenticado, organização ativa ou autorização real.

**Team Service**

- `TeamController`: `POST/GET/GET{id}/PUT /teams`.
- `EmployeeController`: CRUD/inativação, memberships por funcionário/equipe e indisponibilidade individual.
- `OrganizationSettingsController`: `GET/PUT /organization-settings/base-location`.
- Dados pertencentes a `team_db`: `teams`, `employees`, `team_memberships`, `employee_unavailability`, `organization_settings`.
- `TeamService`/`EmployeeService` validam organização pelo cabeçalho temporário e não conhecem alocações do Planning.

**Project Service**

- `ProjectController`: `POST/GET/GET{id}/PUT /projects`.
- `ProjectService` e `JdbcProjectRepository` persistem projeto, período, duração manual, prioridade, continuidade, quantidade desejada, localidades e serviços auxiliares.
- Dados pertencentes a `project_db`: `projects`; não existe exclusão lógica nem relação persistida com equipes/alocações.

**Planning Service**

- `PlanningController` expõe `GET /planning/timeline`, CRUD de `/planning/allocations`, fixação/cancelamento, `/planning/transports`, exceções, `/planning/conflicts`, `/planning/availability` e o ciclo `/planning/proposals` com edição, aprovação, rejeição e descarte.
- `PlanningService` executa validação, clientes REST (`ProjectClient`, `TeamClient`), heurística, snapshots, conflitos, transportes e propostas.
- `PlanningRepository` é proprietário de `allocations`, `transports`, `allocation_exceptions`, `planning_proposals`, `planning_state`, `planning_change_log` e `allocation_member_snapshots`.
- `TimelineService` agrega leitura sem acessar bancos remotos diretamente.

### 2.3 Persistência e restrições observadas

- `allocations` possui `CHECK (end_date >= start_date)` e tipos `TEAM`/`EMPLOYEE`, mas não há constraint SQL que impeça sobreposição.
- `transports` permite `duration_days` nulo; `arrival_date` é nula em pendência; não há associação direta com um projeto.
- `planning_proposals` tem versão única por organização, payload JSONB, `base_revision` e status; a proteção de obsolescência está na camada de serviço/revisão.
- `allocation_exceptions` possui `EXCLUDE`/`REALLOCATE` e referências internas; `REALLOCATE` não representa ainda uma operação geral de movimentação em cadeia.
- `allocation_member_snapshots` preserva integrantes confirmados; registros antigos sem snapshot não devem receber integrantes inventados.
- `planning_state` e `SELECT ... FOR UPDATE` serializam mutações do Planning por organização. Isso não cobre atomicidade com Team/Project.
- `planning_change_log` existe, mas não representa ainda histórico de operações inversas, usuário autenticado ou agrupamento lógico de movimentos.
- Migrations observadas: Project `V1`/`V2`; Team `V1`–`V4`; Planning `V1`–`V4`. Nesta etapa nenhuma migration será executada.

## 3. Situação atual versus direção aprovada

| Área | Implementação atual | Necessidade da migração |
|---|---|---|
| Persistência | Alocação válida exige ausência de conflito bloqueante | Separar integridade estrutural de validade operacional; salvar com conflito conforme R20 |
| Usuário | Cria projeto e alocação separadamente | Formulário unificado mantendo entidades internas |
| Algoritmo | Geração automática de proposta | Resolver conflito somente sob comando, com prévia e aplicação confirmada |
| UI | Propostas, aprovação, fixação e cadeados visíveis | Retirar UI antiga após fluxo direto equivalente existir |
| Período | Projeto e alocação têm períodos independentes | Herança inicial do período para equipes e override por participação |
| Timeline | Leitura agregada, três visões | Hierarquia de projeto, menu rápido, edição e operações coletivas futuras |
| Histórico | Log técnico sem usuário/undo | Histórico híbrido e operações inversas validadas |
| Recuperação | Estado remoto sem fila/local draft | Auto-save confirmado e recuperação de alterações não sincronizadas |
| Segurança | `X-Organization-Id` temporário | Identidade, sessão e organização ativa antes de exposição pública |

## 4. Impacto por microsserviço

### Identity Service

Será necessário definir e implementar identidade mínima antes de vincular histórico ao responsável: login, sessão/token, logout e organização ativa. Não deve ser inventado nesta etapa. R19 não pede RBAC avançado. Enquanto ausente, qualquer auditoria deve identificar que o ator não é confiável para produção.

### Team Service

A composição cadastral permanece fonte dos vínculos. Operações de participação em projeto não devem alterar `team_memberships`. O Planning continuará consultando memberships e indisponibilidades por REST. Deve ser avaliada uma consulta em lote antes da migração de escala, pois hoje a agregação pode realizar chamadas individuais. Exceções de participação pertencem ao Planning, não ao cadastro da equipe.

### Project Service

Deve suportar o projeto como conceito cadastral e exclusão lógica reversível, preservando `projects` e referências históricas. A associação de equipe/funcionário ao período do projeto deve permanecer no Planning, salvo aprovação de novo limite de propriedade. A criação unificada entre serviços exige estratégia de compensação ou estado pendente; não há transação distribuída disponível.

### Planning Service

É o principal serviço da migração: edição direta, conflito persistível, versionamento/idempotência, operações de projeto/participação, histórico, revalidação e resolução assistida. Reaproveitar `PlanningRepository`, snapshots, lock por organização, clientes REST, calendário de dias inclusivos e heurística. Não transformar o Planning em dono de dados de Team/Project.

## 5. Consistência distribuída e criação unificada

A criação/edição unificada pode envolver Project e Planning, que possuem bancos independentes. Alternativas:

1. **Orquestração síncrona com compensação** — criar/alterar projeto, depois participação; em falha, executar compensação lógica. Simples para o MVP, mas a compensação pode falhar e exige estados `PENDING_SYNC`/erro explícito.
2. **Persistência local de comando/outbox** — registrar intenção idempotente no serviço proprietário e processar/reconciliar chamadas REST. Aumenta confiabilidade e observabilidade, mas adiciona tabelas, reprocessamento e contrato de status.
3. **Endpoint de operação composta em um serviço coordenador** — Planning coordena, mas não fornece atomicidade; reduz chamadas do frontend e centraliza a operação, aumentando acoplamento e responsabilidade distribuída.

Recomendação: começar com orquestração síncrona idempotente e estado explícito de sincronização, evoluindo para outbox se falhas reais justificarem. Em nenhuma opção uma transação local deve ser apresentada como transação distribuída. A UI deve diferenciar salvo, pendente de sincronização e erro.

Riscos a testar: projeto criado sem participação, participação referenciando projeto que falhou, repetição após timeout, resposta duplicada, atualização concorrente em Team/Project e perda de ordem em operação coletiva.

## 6. Estratégia de preservação e migração de dados

- Projetos existentes: manter IDs, organização, datas, localidades e campos legados; adicionar exclusão lógica somente após análise aditiva e backfill auditado.
- Alocações existentes: manter IDs, períodos, estados e snapshots disponíveis. Não recalcular composição histórica ausente.
- Transportes: manter entidade, status, duração nula e datas; não converter transporte pendente em duração zero.
- Snapshots: preservar `allocation_member_snapshots`; não criar integrantes retroativos.
- Fixados: manter coluna/registros para compatibilidade e histórico; retirar apenas a representação na UI após política de transição aprovada.
- Propostas DRAFT, aprovadas e descartadas: manter tabelas, payloads e registros; não incorporá-las automaticamente ao planejamento direto. Definir somente leitura/arquivamento depois de medir dependências.
- Log de alterações: preservar registros; estender formato somente com migration aditiva e contrato de auditoria aprovado.
- Dados de teste: manter; separar futuras fixtures por organização e prefixo, sem apagar registros existentes.

## 7. Ordem revisada do roadmap

A ordem original precisa antecipar fundamentos de persistência confiável e concorrência. A sequência recomendada é:

### 37.0 — Auditoria e consolidação documental

Entregável: inventário, R01–R22, mapa de dependências, decisões pendentes e plano. Critério: nenhuma remoção estrutural sem impacto documentado. **Esta etapa.**

### 37.1 — Fundação de persistência direta e compatibilidade

Definir estados de sincronização, idempotência, versão de planejamento, semântica de conflito persistível e compatibilidade dos endpoints atuais. Critério: alocação estruturalmente válida salva mesmo com conflito, sem duplicação em retry, com reconsulta consistente. Depende de aprovação de R20 operacional e contrato de concorrência.

### 37.2 — Backend de edição direta e persistência de conflitos

Adicionar/ajustar operações de edição, cancelamento lógico, revalidação e resposta de conflitos; preservar propostas como legado. Critério: salvar conflito operacional, rejeitar somente erro estrutural, retornar estados e razões. Depende de 37.1.

### 37.3 — Criação e edição unificadas de projetos

Implementar fluxo coordenado Project/Planning com compensação/idempotência escolhida. Critério: criar projeto sem alocação, projeto com equipes herdando período, override por equipe e falhas parciais explícitas. Depende de 37.1–37.2 e aprovação da propriedade de dados.

### 37.4 — Remoção progressiva da UI de propostas e cadeados

Ocultar/remover somente controles que tenham equivalente direto; manter leitura histórica se necessário. Critério: nenhum fluxo operacional depende de proposta/fixed, sem endpoints ou dados apagados. Depende de 37.2–37.3 e validação de regressão.

### 37.5 — Timeline hierárquica e menu rápido

Projetos recolhidos por padrão, níveis de recursos, pendências, menu contextual e ações por tipo. Critério: consistência entre visões e acessibilidade, sem regras duplicadas no frontend. Depende do contrato direto de 37.2.

### 37.6 — Toolbar e navegação temporal

Semana/Mês/Trimestre, intervalo personalizado, busca, filtros e ajustes visuais. Critério: preservar referência temporal, sem misturar período consultado e visível. Depende de 37.5 e completude do agregado.

### 37.7 — Drag-and-drop, resize e seleção coletiva

Implementar operações como comandos lógicos, com preview, teclado, idempotência e revalidação. Critério: posições/durações preservadas, nenhum movimento duplicado, conflito salvável conforme R20. Depende de 37.1, 37.2, 37.5 e histórico de operação mínimo.

### 37.8 — Transportes e conexões visuais

Detectar mudança de localidade, preservar duração manual, representar conexão e pendência. Critério: nenhuma duração inventada, chegada respeitada, impactos explícitos. Depende do contrato de edição e completude dos dados.

### 37.9 — Resolução contextual do algoritmo

Reusar a heurística determinística como análise localizada/abrangente sob comando. Critério: alternativas reais, comparáveis, prévias não persistidas e aplicação confirmada/revalidada. Depende de 37.1, 37.2, 37.7 e contrato de versão.

### 37.10 — Painel inferior, prévias e modo de foco

Implementar Original/Prévia/Comparação e foco visual. Critério: cancelar não persiste, alternativa obsoleta é bloqueada, acessibilidade e movimento reduzido. Depende de 37.9.

### 37.11 — Histórico lateral, undo/redo e operações inversas

Registrar operações lógicas e executar inversas validadas. Critério: histórico permanente, agrupamento coletivo, responsável quando autenticado, sem apagar eventos. Depende de 37.1 e 37.12.

### 37.12 — Recuperação e concorrência distribuída

Recuperar alterações não sincronizadas, revalidar versões, tratar conflitos remotos e, se justificado, outbox. Critério: retry idempotente, estados explícitos e nenhuma confirmação silenciosa após timeout. Depende de 37.1–37.3 e evidências de falhas.

### 37.13 — Autenticação simplificada

Login/logout, organização ativa, histórico por usuário e proteção de exposição. Critério: `X-Organization-Id` deixa de ser a única barreira de contexto. Depende de decisão de contrato do Identity.

### 37.14 — Desempenho, segurança e aceitação

Resolver paginação limitada, memberships/indisponibilidades individuais, completude do timeline, benchmark endpoint-específico, navegador real, auditoria de segurança e cenário operacional. Critério: evidências reproduzíveis; sem metas inventadas.

## 8. Dependências críticas antecipadas

Antes de drag-and-drop, resolução contextual ou remoção definitiva da UI antiga, devem existir:

- versão/ETag ou revisão de planejamento e rejeição de operações obsoletas;
- idempotency key ou identificador de operação para retries;
- log de operação suficiente para correlacionar alterações;
- resposta explícita de conflito persistido versus erro estrutural;
- completude paginada do agregado da timeline;
- política de falha parcial entre Project, Team e Planning;
- testes concorrentes em uma e múltiplas instâncias;
- estratégia de recuperação de alterações não confirmadas;
- decisão sobre autenticação antes de atribuir responsabilidade histórica.

## 9. Estratégia de testes e classificação

### Preservar

- `frontend/src/features/planning/timeline/timeline.test.js`: aritmética de calendário e geometria.
- `frontend/src/features/planning/timeline/Timeline.test.jsx`: contrato agregado, três visões, transportes, conflitos retornados, estados vazios/erro.
- `frontend/src/features/planning/PlanningPage.test.jsx`: integração de seletores e chamadas existentes, enquanto o fluxo legado estiver ativo.
- Testes de isolamento dos serviços Team/Project e `PlanningRepositoryIntegrationTest` com PostgreSQL/Flyway.
- `RemoteClientTimeoutTest`, health checks, benchmarks e testes de CORS/REST documentados.

### Adaptar

- `PlanningServiceTest`: conflitos deixam de ser sempre impeditivos para persistência direta; aprovação de proposta deve continuar coberta como compatibilidade histórica até a remoção.
- `PlanningRepositoryIntegrationTest`: adicionar persistência de conflito, idempotência, revisão, cancelamento lógico e preservação de snapshots.
- Testes de timeline: incluir projetos sem recursos, períodos herdados/customizados e estados `SAVED_WITH_CONFLICTS`/`NOT_SYNCED` quando o contrato existir.
- `ProjectApiIntegrationTest` e `TeamApiIntegrationTest`: incluir exclusão lógica somente após contrato e migration aprovados.

### Substituir gradualmente

- Testes de aprovação como caminho principal por testes de edição direta, auto-save, retry e revalidação.
- Testes de `fixed`/cadeados na UI por testes de preservação histórica e compatibilidade de leitura.
- Fixtures de proposta por fixtures de projeto/participação, sem apagar as antigas.

### Descontinuar somente após aceite

- Testes que afirmem que qualquer conflito deve impedir o salvamento.
- Testes exclusivos de presença da UI de propostas ou cadeados.
- Testes que tratem geração automática como operação padrão.

Cobertura estrutural de datas inválidas, organização, referências, integridade referencial, isolamento e snapshots deve ser preservada em qualquer cenário.

## 10. Pendências de completude e riscos

- Paginação remota limitada a 100 registros e chamadas individuais de memberships/indisponibilidades podem ocultar recursos na timeline.
- O agregado ainda precisa de benchmark específico e garantia explícita contra truncamento.
- Localizar compromissos fora do período consultado não é possível sem ampliar a consulta.
- `X-Organization-Id` não é autenticação; exposição pública permanece proibida.
- Transações locais e locks do Planning não protegem atomicidade distribuída.
- Registros legados sem snapshots não permitem reconstruir integrantes.
- Propostas antigas podem ser confundidas com planejamento se a UI for removida sem estado de compatibilidade.
- A entidade `projects` ainda não oferece exclusão lógica.
- A criação unificada entre bancos pode falhar parcialmente.
- Não há navegador automatizado disponível para validar sticky, geometria e foco visual.

## 11. Perguntas para aprovação do responsável pelo produto

1. R20 permite que conflitos de sobreposição sejam salvos imediatamente, inclusive quando a integridade operacional histórica os classificava como bloqueantes? **Recomendação:** sim, mantendo bloqueios estruturais.
2. O período herdado do projeto é copiado para cada participação no momento da criação ou permanece referência dinâmica? **Recomendação:** copiar versão inicial e registrar override explícito.
3. A exclusão lógica será implementada no Project Service com `deleted_at` ou estado equivalente? **Recomendação:** estado aditivo com recuperação e filtros por padrão.
4. A criação unificada deve usar orquestração síncrona com compensação antes de outbox? **Recomendação:** sim para MVP, com estados de sincronização explícitos.
5. Propostas antigas devem ser somente leitura após a remoção da UI? **Recomendação:** sim, sem aprovação nova depois da transição.
6. O campo histórico `fixed` será preservado somente para compatibilidade ou terá semântica de proteção migrada para outra regra? **Recomendação:** preservar dados e retirar a semântica de UI até decisão específica.
7. Qual contrato identifica o usuário responsável antes da implementação de R19? **Recomendação:** nenhum; não atribuir responsabilidade fictícia.
8. O comando `Resolver conflito` poderá analisar somente a organização e o intervalo visível ou deve consultar horizonte ampliado? **Recomendação:** iniciar pelo intervalo consultado e declarar limites.
9. Que operações são consideradas uma unidade lógica para undo/redo? **Recomendação:** um gesto coletivo completo, incluindo dependências confirmadas.
10. Qual é a política de retry quando Project/Team respondem após timeout? **Recomendação:** idempotência obrigatória e estado não sincronizado, nunca sucesso presumido.

## 12. Critério de prontidão para 37.1

A Etapa 37.1 só deve iniciar após aprovação das perguntas que alteram contratos, especialmente R20, herança de períodos, exclusão lógica, operação composta, tratamento de propostas antigas e versionamento/idempotência. O estado atual está **documentalmente pronto para revisão**, mas não autoriza implementação automática.

## 13. Implementação efetiva da Etapa 37.1

As decisões DT01–DT08 foram aprovadas no início da etapa. A implementação desta etapa cobre somente a fundação de operações, sem alterar a persistência de conflitos, a Saga completa, a UI, propostas ou `fixed`.

### Migration

Foi criada `backend/planning-service/src/main/resources/db/migration/V5__planning_operations.sql`. A tabela `planning_operations` possui organização, identidade técnica do backend, tipo, chave idempotente, fingerprint SHA-256, correlação, estado, resultado JSON, erro e timestamps. Há unicidade `(organization_id, idempotency_key)` e índices por organização/data. Nenhuma migration anterior foi editada.

### Estados e contrato

Estados persistidos: `RECEIVED → PROCESSING → COMPLETED`, ou `PROCESSING → RETRYABLE_FAILURE`/`FAILED`. Transições inválidas são rejeitadas. O endpoint implementado é `GET /planning/operations/{id}`; a organização vem de `X-Organization-Id` e uma organização diferente recebe `404`. O `POST /planning/allocations` aceita opcionalmente `Idempotency-Key` e `X-Correlation-Id`; quando a chave é usada, retorna `X-Operation-Id` e o resultado permanece o mesmo JSON de alocação. O CORS do Planning expõe esses headers.

### Idempotência e transação

A primeira operação integrada é criação de alocação. O `PlanningOperationRepository` usa `INSERT ... ON CONFLICT DO NOTHING` e `SELECT ... FOR UPDATE`, compara fingerprint e reutiliza o resultado `COMPLETED`. Uma chave com payload diferente retorna `409 IDEMPOTENCY_KEY_REUSED`; operação concorrente aguarda o lock e reutiliza o resultado, sem duplicar alocação. A operação e o efeito da alocação são concluídos na mesma transação local. Falhas após rollback podem ser registradas como `FAILED` ou `RETRYABLE_FAILURE` em transação posterior; isso não reintroduz efeitos da operação.

O responsável é `development-system`, definido no backend por `TEAMFLOW_OPERATION_ACTOR`; não é aceito um ator arbitrário do frontend. O valor é uma identidade técnica temporária e não equivale a autenticação.

### Evidências

`PlanningOperationRepositoryIntegrationTest` cobre migration real, resultado e replay sem duplicação, fingerprint incompatível, transições inválidas, concorrência, rollback sem efeito, isolamento por organização e consulta HTTP. Esse registro é histórico da etapa anterior; a versão atual aplica Flyway v7 e possui a cobertura adicional descrita abaixo. DT02 permanece sem atomicidade distribuída, enquanto retry persistente foi implementado parcialmente em 37.3.1; DT03/DT04, DT06, DT07 e IndexedDB continuam futuros.

## 14. Implementação efetiva da Etapa 37.2

A migration aditiva `V6__direct_planning_diagnostics.sql` adiciona `allocations.period_mode` e a tabela `allocation_diagnostics`. Registros existentes recebem `CUSTOM`; nenhuma migration anterior, proposta, snapshot ou allocation foi removida.

Os contratos diretos são `POST /planning/direct/allocations`, `PUT /planning/direct/allocations/{id}`, `DELETE /planning/direct/allocations/{id}`, `POST /planning/direct/transports`, `PUT /planning/direct/transports/{id}` e `DELETE /planning/direct/transports/{id}`. Todos exigem `X-Organization-Id` e `Idempotency-Key`; alterações exigem `expectedRevision`. Diagnósticos podem ser consultados em `GET /planning/allocations/{id}/diagnostics`.

O fluxo direto valida datas, referências remotas e organização, salva a operação local e recalcula diagnósticos na mesma transação. Conflitos de sobreposição, transporte pendente ou incompatibilidade operacional são retornados como dados, não como erro HTTP. Falhas remotas e referências inválidas continuam revertendo a operação. O fingerprint inclui tipo da operação, alvo, precondições e payload normalizado.

A timeline agregada passou a incluir diagnósticos materializados das alocações confirmadas como `DIRECT`, sem misturar propostas. O escopo não altera a completude das listas remotas usadas pela timeline geral, que continua limitada a 100 registros e às consultas de memberships/indisponibilidades existentes.

### Etapa corretiva 37.2.1 — completude e confiabilidade operacional

Os clientes do Project Service e do Team Service percorrem todas as páginas usando o limite contratado de 100 registros, validando sequência, metadados, total declarado, organização e identificadores únicos. Página ausente, falha posterior, duplicidade ou metadado contraditório interrompe a operação; não há retorno silencioso de dados parciais.

Após edição ou exclusão direta, diagnósticos relacionados são reconciliados. Quando a validação estrutural já foi concluída, mas uma dependência remota falha durante a avaliação operacional, o compromisso pode ser salvo com `SAVED_WITH_INCOMPLETE_EVALUATION` e pendência `OPERATIONAL_EVALUATION_INCOMPLETE`. Isso não declara disponibilidade e não constitui Saga.

Memberships e indisponibilidades permanecem listas não paginadas nos contratos remotos atuais e continuam consultas por recurso. Versionamento de projetos, contratos batch e reconciliação de alterações originadas em Team/Project ficam reservados à Etapa 37.3.

## Etapa 37.3 — estado de implementação

Implementados: V3 aditiva no Project Service, revisão explícita de projetos, idempotência local do participante, exclusão lógica/restauração e `POST /planning/projects` com participações `INHERITED`/`CUSTOM`, diagnósticos e tentativa de compensação. Preservados os contratos legados de criação e atualização.

Não implementados nesta entrega: executor persistente de recuperação, lease entre instâncias, retry configurável com backoff/jitter, edição coordenada de período/localidade, movimentação integral, redimensionamento de participações herdadas, transporte automático associado à mudança de localidade e cenário distribuído com serviços reais. Esses pontos são bloqueadores para declarar a Saga pronta para produção e devem preceder a remoção da UI legada na Etapa 37.4.

Os testes de integração do Planning passaram a 37 testes; a classe de operações possui 8 testes, incluindo persistência com conflito, replay, isolamento, consulta HTTP, revisão obsoleta e transporte pendente confirmado manualmente. Saga, coordenação distribuída, criação unificada e recuperação local permanecem reservadas para etapas posteriores.
## Etapa 37.3.1 — executor persistente e recuperação da Saga

Foi adicionada a migration aditiva `V7__durable_unified_saga.sql`. Ela amplia os estados de `planning_operations`, preserva registros anteriores e adiciona apenas metadados de recuperação: corpo da intenção, etapa, tentativa, próxima tentativa, lease, projeto remoto e revisão. `planning_operation_steps` mantém o progresso dos passos com chave única por operação e sem credenciais.

O executor é um polling agendado dentro do Planning Service. A reivindicação é curta e transacional; `SKIP LOCKED`, lease e `lease_owner` evitam que instâncias concorrentes processem a mesma operação. O lease não é uma garantia distribuída absoluta: o efeito remoto continua protegido pela chave idempotente estável do Project Service, e um executor antigo não pode gravar transições sem ser o proprietário atual.

### Estados e recuperação

`RECEIVED` e `WAITING_RETRY` são elegíveis; `PROCESSING` e `COMPENSATING` abandonados podem ser retomados após expiração do lease. `COMPLETED`, `COMPENSATED` e `FAILED` são terminais. `RECOVERY_REQUIRED` exige reconciliação porque há efeito remoto ou compensação não confirmada. A consulta por `GET /planning/operations/{id}` e por chave em `GET /planning/operations/by-key?key=...` permite recuperação mesmo quando a resposta original perdeu o `X-Operation-Id`.

### Limites

O executor ainda cobre exclusivamente `CREATE_UNIFIED_PROJECT`. Não foram implementadas as operações coordenadas de movimentação, redimensionamento, localidade, restauração completa ou autenticação. Cenários distribuídos A–I com processos reais e falhas controladas não foram executados nesta etapa; portanto não há declaração de atomicidade ou recuperação distribuída experimentalmente validada.

### Complemento de validação distribuída da 37.3.1

O ambiente reproduzível em `tests/distributed/` executou Planning, Project e Team reais com PostgreSQL isolado. A, D, E e H foram aprovados: criação com múltiplas participações, retry após indisponibilidade, compensação lógica e persistência de conflito operacional. B, C, F, G e I permanecem bloqueados por falta de injeção determinística de falhas em pontos específicos e, no caso de G, de uma segunda instância real do executor no Compose de teste. A conclusão da 37.3.1 permanece condicionada a esses cenários.

Foi corrigida a recuperação de compensação em `RECOVERY_REQUIRED`: o executor pode reivindicar exclusivamente o passo persistido `COMPENSATE_PROJECT` e repetir a chamada com a chave idempotente original. Isso trata o caso observado de efeito remoto confirmado com resposta perdida, sem declarar atomicidade distribuída. O teste de integração PostgreSQL correspondente foi aprovado (10/10).

### Atualização — conclusão distribuída da Etapa 37.3.1

Os bloqueios de validação foram resolvidos no ambiente de testes, sem alteração do Compose operacional: `tests/distributed/proxy/` fornece retenção, descarte e liberação determinísticos de respostas do Project Service real; `tests/distributed/docker-compose.saga.yml` executa duas instâncias reais do Planning Service sobre o mesmo PostgreSQL; `run-saga-acceptance.sh` sincroniza por eventos, estado persistido, projeto remoto e leases.

Na execução `1796947992`, os cenários A–I foram aprovados. A, B, C, D, E, F, G e H terminaram respectivamente em `COMPLETED`, `COMPLETED`, `COMPLETED`, `COMPLETED`, `COMPENSATED`, `COMPENSATED`, `COMPLETED` e `COMPLETED`. I terminou em `RECOVERY_REQUIRED` por motivo esperado: a compensação encontrou revisão obsoleta e foi rejeitada, preservando a alteração posterior. Esse estado é aprovação da proteção de concorrência, não conclusão da compensação.

A correção de `RemoteRevisionConflictException` e da consulta SQL com `IS DISTINCT FROM` foi incorporada ao planejamento de manutenção. A infraestrutura de teste usa Python padrão e não cria dependência de produção. Os testes reais dos quatro serviços, frontend, builds Docker/Maven e configurações Compose foram executados; os números e comandos estão em `docs/TESTING.md`.

O roadmap permanece em 37.3.1 concluída para revisão e 37.3.2 como próxima etapa ainda não autorizada. Não foram introduzidas XA/2PC, mensageria, autenticação ou novas operações de negócio.

## Etapa 37.3.2 — conclusão técnica

As operações coordenadas de atualização, movimentação, redimensionamento, exclusão lógica e restauração reutilizam V3/V6/V7 e não exigiram nova migration. Os critérios distribuídos J–R e a regressão A–I foram executados em ambiente isolado real. A próxima dependência é a revisão da Etapa 37.3.3; a Etapa 37.4 não foi iniciada.

Consolidação: os trechos anteriores deste documento que listam a 37.3.2 como futura são históricos e foram superados pela autorização e execução desta etapa. Não há nova migration nesta etapa. Permanecem como dependências para etapas posteriores a atomicidade distribuída, a reconciliação automática de alterações externas e a autenticação definitiva.

## Etapa 37.3.3 — aceite final do backend

Concluída a correção de execução do Testcontainers no Docker Desktop e validadas as suítes completas dos quatro serviços. A–R e o cenário integrado operacional foram aprovados. A transição para 37.4 pode consumir os contratos documentados, respeitando `202`, estados de operação, conflitos persistidos e avaliação incompleta.

## Etapa 37.4 — estado da transição frontend

Implementação frontend realizada: `UnifiedProjectForm` e `planningApi.js` substituem o fluxo ativo de propostas por intenções coordenadas de criação, edição e exclusão lógica. O formulário é compartilhado entre Projetos e Planejamento, carrega equipes/funcionários por paginação, permite `INHERITED`/`CUSTOM` e não exige recursos. A UI não exibe propostas ou fixed; endpoints, tabelas e registros legados permanecem preservados.

O acompanhamento de operações `202` é somente durante a sessão atual, com polling cancelável e replay pela mesma chave. IndexedDB, recuperação após fechamento do navegador, timeline hierárquica, drag-and-drop, histórico e autenticação permanecem fora desta etapa. O aceite visual depende de navegador real.

## Encerramento da Etapa 37.4

A aceitação manual foi concluída com sucesso e a regressão técnica final aprovou o frontend operacional, os quatro serviços com PostgreSQL/Testcontainers e os cenários distribuídos A–R. A interface de propostas e os controles de `fixed` não fazem parte do fluxo ativo; entidades, endpoints e dados históricos legados permanecem preservados. O estado `periodMode` foi protegido contra conversão silenciosa em payloads nulos ou ausentes.

As lacunas reservadas à Etapa 37.5 são exclusivamente a timeline hierárquica, barras principais de projetos sem recursos, expansão/recolhimento, menus contextuais e integração contextual entre Projetos e Planejamento.
