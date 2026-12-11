# TeamFlow — Initial Architecture

**Status:** Approved initial direction; incremental implementation in progress
**Scope:** MVP foundation
**Date:** 2026-11-23

## 1. Architectural decisions

- The backend starts as four independent Spring Boot services.
- The services communicate synchronously through REST initially.
- No messaging infrastructure is introduced in the MVP foundation.
- Each service has a separate PostgreSQL database and owns its migrations and data.
- The frontend is an independent React application using JavaScript and CSS.
- Docker Compose runs the local environment.
- Micro Frontends are not implemented in this stage.
- Team and Project services now contain their initial CRUD functionality; Planning workflows remain unimplemented.

## 2. Service responsibilities

| Service | Responsibility | Own database |
|---|---|---|
| Identity Service | Users, authentication and organizations. | `identity_db` |
| Team Service | Teams, aggregated composition, competencies and registered availability. Ownership of employee records and team memberships remains pending. | `team_db` |
| Project Service | Projects, services and locations. | `project_db` |
| Planning Service | Project-oriented planning, allocations, transportation and conflicts involving teams and employees. | `planning_db` |

The service boundaries remain limited to the approved responsibilities. Team and Project domains have initial CRUD entities and workflows; allocation, transportation and conflict workflows remain assigned to the Planning Service and are not implemented yet.

## 3. Data ownership

Each service owns its database and migration responsibility. Services must not read or write another service's tables directly.

Cross-service data access will use REST contracts and only the information necessary for the requested operation. Shared database tables, cross-service SQL joins and direct mutation of another service's data are not part of the approved foundation.

`organization_id` is considered from the beginning in the service configuration and future domain design, but the detailed multi-organization rules remain pending in the product documentation.

## 4. Communication

The initial communication style is synchronous REST:

- the frontend calls the service that owns the requested operation;
- Planning Service will later consult Team Service and Project Service for planning validations;
- Identity Service will later support authentication and organization context;
- contracts and authorization between services must be documented before business workflows are implemented.

Asynchronous communication may be evaluated later for derived views, notifications, or long-running work. It is deliberately not included in the MVP foundation.

## 5. Local execution

Docker Compose provides:

- one PostgreSQL container;
- four logical databases created by the PostgreSQL initialization script;
- one container for each backend service;
- one frontend container running the JavaScript development server;
- service-specific environment variables and ports;
- health checks for PostgreSQL and the application containers.

The single PostgreSQL container is a local infrastructure choice. Logical database ownership remains separated by service. A production topology has not been decided.

## 6. Initial dependency direction

```mermaid
flowchart LR
    UI[React Frontend]
    IAM[Identity Service]
    TEAM[Team Service]
    PROJECT[Project Service]
    PLAN[Planning Service]
    PG[(PostgreSQL container)]

    UI -->|REST| IAM
    UI -->|REST| TEAM
    UI -->|REST| PROJECT
    UI -->|REST| PLAN

    PLAN -.->|future REST validation calls| TEAM
    PLAN -.->|future REST validation calls| PROJECT

    IAM -->|identity_db| PG
    TEAM -->|team_db| PG
    PROJECT -->|project_db| PG
    PLAN -->|planning_db| PG
```

The dashed calls are future business integrations. They are not implemented in the current incremental stage.

## 7. Pending decisions

- Exact domain contracts between Planning, Team and Project services, including employee and membership data.
- Ownership of employee records, team memberships and individual availability.
- Authentication and authorization flows between services.
- Organization isolation and the final `organization_id` model.
- Migration tooling and migration execution policy per service.
- Conflict and availability rules that remain pending in `BUSINESS_RULES.md`.
- Production deployment and PostgreSQL topology.
- Whether a separate read/reporting service is needed.
- Whether Micro Frontends provide enough benefit to justify their complexity.

## 8. Núcleo operacional implementado

O Team Service mantém `employees`, `team_memberships` e `employee_unavailability` em seu próprio banco. O Project Service mantém os dados auxiliares existentes e recebeu os campos aditivos `priority`, `continuous_execution` e `desired_people`; a lista legada de localidades não é apagada nesta transição. O Planning Service mantém `allocations`, `transports` e `planning_proposals` em `planning_db`.

Os contratos usam REST síncrono e `X-Organization-Id` em todas as operações de negócio. A primeira versão do Planning Service usa JDBC, Flyway e transações locais; referências de projetos, equipes e funcionários são UUIDs sem chaves estrangeiras entre bancos. Falhas de comunicação externa devem ser tratadas como indisponibilidade técnica antes de confirmar propostas; a validação remota completa e timeouts configuráveis são próximos passos.

### Estratégia heurística

A proposta inicial é um esqueleto determinístico de prioridade-prazo: projetos são ordenados por prioridade descendente, prazo ascendente e identificador como desempate; recursos e períodos viáveis são avaliados sem modificar compromissos fixados. Conflitos bloqueantes são restrições obrigatórias. A complexidade esperada da versão completa é O(P × R × D + A), onde P é o número de projetos, R de recursos, D de dias candidatos e A de compromissos existentes. A abordagem não garante ótimo matemático; deve ser avaliada por atendimento de prazo, prioridade, antecipação, ociosidade, deslocamentos e projetos não atendidos.

### Pendências técnicas

Ainda faltam clientes REST efetivamente usados pelo Planning Service para Team/Project com timeout, controle otimista de versão de propostas, endpoints completos de edição de alocações e transportes, e testes de integração do fluxo vertical. Essas lacunas estão registradas como trabalho restante.

## 9. Atualização arquitetural — núcleo operacional

O texto histórico acima permanece preservado. A implementação atual do Planning Service usa `RestClient` para consultar os contratos públicos do Team Service e Project Service. Cada chamada propaga `X-Organization-Id`, valida o `organization_id` retornado quando disponível e possui timeout de conexão e leitura configuráveis por `TEAMFLOW_CLIENT_CONNECT_TIMEOUT_MS` e `TEAMFLOW_CLIENT_READ_TIMEOUT_MS`. Falhas técnicas são tratadas como indisponibilidade, nunca como disponibilidade confirmada.

O Planning Service é o proprietário de alocações, exceções, transportes, estado de revisão, propostas e log de alterações. A migração `V3__complete_planning_lifecycle.sql` adicionou revisões otimistas, exceções, estado por organização e metadados de proposta. Não há acesso direto aos bancos dos demais serviços.

As propostas são geradas sem mutação do planejamento confirmado. A aprovação integral ou seletiva exige proposta DRAFT não obsoleta, rejeita transporte pendente e conflitos bloqueantes, revalida cada item selecionado e persiste em transação local. A revisão da organização protege contra aprovação de proposta gerada sobre estado antigo.

### Estratégia da heurística

`priority-deadline-greedy-v1` usa ordenação lexicográfica por prazo limite ascendente, prioridade descendente, margem ascendente, identificação e UUID. Para cada projeto, percorre equipes ativas em ordem estável, ignora candidatos com conflito bloqueante e deduplica integrantes quando uma pessoa aparece em mais de uma equipe. A proposta registra o snapshot da composição consultada e a aprovação o compara novamente. A duração usa dias corridos inclusivos e nunca é calculada por produtividade. Projetos sem recursos são listados como não atendidos com alternativas; quantidade desejada insuficiente vira alerta. A heurística é O(P × R × (A + M × U)) na implementação atual, não garante ótimo global e ainda pode produzir resultados subótimos quando uma alternativa posterior exigiria realocação combinatória.

O custo prático é aproximadamente O(P × R × (A + M × U)), devido às consultas de compromissos e aos vínculos/indisponibilidades remotos. A principal limitação é a ausência de cache/agregação, aceitável para o MVP, mas relevante no cenário de escala.

Intervalos são inclusivos. A chegada de transporte confirmado ocorre em `startDate + durationDays`; transporte sem duração é pendência e não pode ser aprovado como plenamente viável. Alocações novas persistem integrantes efetivos em `allocation_member_snapshots`; exceções temporárias são aplicadas na avaliação sem alterar a composição permanente. Registros anteriores à V4 não são preenchidos artificialmente e permanecem identificados pela ausência de snapshot.

### 9.1 Algoritmo de intervalos e alternativas individuais

O Planning Service avalia cada projeto na ordem lexicográfica de prazo, prioridade, margem, identificação e UUID. Para cada recurso, percorre os dias da janela inclusiva e rejeita dias com conflito bloqueante ou ocupação já reservada na proposta em construção. Em projetos contínuos, somente uma sequência consecutiva com a duração completa é aceita. Em projetos fracionáveis, os dias viáveis são agrupados em intervalos consecutivos; a soma das durações dos intervalos é a duração efetiva do projeto.

A seleção coletiva de equipes é preferencial. Se nenhuma equipe produzir intervalos viáveis, funcionários ativos são avaliados como alternativas individuais, considerando seus vínculos, indisponibilidades, transportes, localização, compromissos e snapshots disponíveis. A alternativa individual é explicitamente marcada para revisão e não implica competência, produtividade ou suficiência automática.

Cada intervalo é um item de proposta e é persistido como uma alocação separada somente na aprovação. A geração não modifica o banco de planejamento. A ocupação transitória evita que projetos posteriores da mesma proposta reutilizem uma equipe ou um funcionário compartilhado no mesmo período. Os itens usam identificadores determinísticos para permitir comparação reprodutível entre gerações.

O ciclo de vida de propostas também representa replanejamento: compromissos flexíveis coincidentes são `RETAIN`; quando o recurso ou período muda, a proposta contém `CANCEL` do compromisso anterior e `CREATE` do substituto. Compromissos fixados são obrigatoriamente preservados. Transportes pendentes permanecem itens explícitos; a duração pode ser informada no rascunho e só é persistida na aprovação, juntamente com as alocações selecionadas que dependem dela.

As mutações do Planning Service adquirem `SELECT ... FOR UPDATE` na linha de estado da organização. Assim, criação, edição, cancelamento, transporte, geração e aprovação não avançam simultaneamente dentro da mesma organização. A revisão-base da proposta e a revalidação final complementam o lock. Essa garantia é local ao Planning Service; chamadas REST a Team Service e Project Service não participam de uma transação distribuída e falhas remotas podem impedir a aprovação antes da confirmação local.

Os critérios de qualidade usados pela heurística são, nesta ordem: cumprir prazos, respeitar prioridade quando houver empate de prazo, antecipar a execução dentro da janela, reduzir ociosidade por seleção dos primeiros dias viáveis e evitar deslocamentos desnecessários. Trata-se de uma heurística gulosa determinística do MVP, não de uma garantia de ótimo global. A complexidade prática é `O(P × (R + E) × D × C)`.

## 10. Validação técnica e desempenho — 2026-11-26

Os testes de integração usam PostgreSQL real em containers descartáveis e validam as quatro migrações do Planning Service, isolamento, snapshots, transportes, rollback e lock transacional por organização. A execução reproduzível e os resultados estão em `docs/TESTING.md`.

Durante uma geração, o Planning Service carrega projetos, equipes, funcionários, memberships e indisponibilidades uma vez e reutiliza esses dados nos loops de candidatos. No benchmark sintético com 10, 20 e 40 projetos, a média observada caiu de 102/245/459 ms para 38/59/140 ms; no volume 40, as chamadas de Team caíram de 102.710 para 410. São medições indicativas, sem meta de desempenho aprovada.

O lock de organização usa PostgreSQL e protege instâncias que compartilham o mesmo banco. Não existe transação distribuída com Team Service ou Project Service; falhas remotas são tratadas como erro e a aprovação revalida os dados, mas não há rollback distribuído.

## 11. Evidência de aceitação operacional — 2026-12-09

O cenário descartável `teamflow-acceptance` validou a arquitetura integrada com PostgreSQL, REST e quatro serviços, sem acesso direto do Planning aos bancos remotos. O Planning mantém a transação local e o lock por organização; referências remotas são consultadas com `X-Organization-Id`, timeouts e tratamento explícito de indisponibilidade. A aceitação não demonstra atomicidade distribuída: alterações em Team ou Project podem exigir reconciliação manual se uma comunicação falhar.

## 12. CORS de desenvolvimento — 2026-12-09

Cada microsserviço expõe CORS por seu próprio `WebMvcConfigurer`, respeitando a propriedade `teamflow.cors.allowed-origins`. O Docker Compose injeta `TEAMFLOW_CORS_ALLOWED_ORIGINS` com as origens explícitas `http://localhost:5173` e `http://127.0.0.1:5173`. Não há wildcard, `no-cors` ou desativação de segurança.

O escopo inclui somente os métodos usados pelos contratos atuais (`GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`) e `Accept`, `Content-Type` e `X-Organization-Id`. A política permite que o navegador leia respostas, mas não altera o isolamento organizacional, que continua nos serviços proprietários e no cabeçalho temporário de desenvolvimento. A autenticação/autorização definitiva permanece pendente.

O resultado detalhado, incluindo invariantes, métricas e limitações, está em `docs/ACCEPTANCE_RESULTS.md`. O dashboard deve consumir os contratos documentados, sem duplicar a heurística ou inferir execução entre intervalos fracionados.

## 13. Redesenho operacional — Etapa 37.0

As decisões R01–R22 em `docs/OPERATIONAL_REDESIGN.md` substituem o fluxo de propostas como experiência operacional futura. A arquitetura de quatro microsserviços permanece. O Planning Service continua proprietário dos compromissos, transportes, conflitos, snapshots e operações de planejamento; Project Service continua proprietário dos projetos; Team Service continua proprietário de equipes, funcionários, memberships e indisponibilidades; Identity Service será responsável pela autenticação e organização ativa quando R19 for implementada.

O novo fluxo exige separar integridade estrutural de validade operacional: datas/referências/organização/autorização continuam bloqueantes, enquanto conflitos operacionais poderão ser persistidos somente quando o contrato de edição direta, revisão, idempotência e concorrência estiver implementado. O lock PostgreSQL e a transação local do Planning não fornecem atomicidade entre os bancos. Criação unificada deverá usar orquestração com estados explícitos e compensação ou outbox aprovada; nenhuma dessas estratégias foi implementada nesta etapa.

Propostas, `fixed`, migrations e registros históricos permanecem compatibilidade histórica. Não serão removidos nem incorporados automaticamente ao planejamento direto. O algoritmo existente será reaproveitado como mecanismo assistido acionado explicitamente para resolução de conflitos, e não como gerador automático obrigatório.

### Fundação de operações — Etapa 37.1

O Planning Service agora possui `planning_operations` e expõe `GET /planning/operations/{id}`. A criação de alocação aceita `Idempotency-Key` opcional; o fingerprint é calculado no backend, a unicidade é por organização e o resultado concluído é armazenado em JSON para replay. O registro de operação e o efeito da alocação são transacionados localmente. O lock transacional e as revisões existentes permanecem; não foi criado um segundo mecanismo de locking.

Essa fundação não implementa Saga, conflitos persistíveis, histórico de undo/redo, IndexedDB, autenticação ou transação distribuída. `RETRYABLE_FAILURE` permite futura recuperação, mas o retry com política de backoff/jitter e a Saga participante continuam etapas posteriores.

### Edição direta e diagnósticos — Etapa 37.2

O Planning Service possui uma fronteira local de edição direta separada dos endpoints legados de propostas. As operações usam `planning_operations`, lock organizacional e revisões por entidade. A migration V6 adiciona `period_mode` e `allocation_diagnostics`; diagnósticos ativos são recalculados após alterações diretas de alocações e transportes e aparecem na leitura agregada da timeline.

Essa solução garante atomicidade somente dentro do banco do Planning Service. Project Service e Team Service continuam sendo fontes remotas e não são alterados por chamadas sequenciais consideradas transação. Uma indisponibilidade remota rejeita a operação quando a validação estrutural é indispensável; não é convertida em disponibilidade presumida.

### Completude das fontes remotas — Etapa 37.2.1

As listas paginadas do Project Service e do Team Service são consumidas iterativamente com `size=100`, que é o limite permitido pelos serviços. O Planning Service valida sequência, metadados, totais, organização e identificadores únicos. Falhas em qualquer página interrompem a consulta; o chamador não recebe uma coleção parcial marcada como completa. Memberships e indisponibilidades são listas não paginadas pelos contratos atuais e permanecem consultas por recurso.

Após uma edição, os diagnósticos relacionados são reconciliados localmente. Se referências estruturais foram confirmadas, mas a avaliação operacional remota falha, a alteração local pode ser confirmada com pendência `OPERATIONAL_EVALUATION_INCOMPLETE`; isso não oferece consistência distribuída e mudanças independentes nos serviços remotos exigirão reconciliação/Saga futura.

### Etapa 37.3 — Saga de criação unificada

O Planning Service atua como orquestrador da criação unificada em `POST /planning/projects`. O Project Service continua proprietário dos dados cadastrais e persiste `revision`, `deleted_at` e `project_operations`; o Planning Service persiste a operação principal em `planning_operations`, cria as participações e materializa diagnósticos. Cada requisição usa uma chave principal e uma chave derivada para o passo remoto.

A sequência é: registrar operação local, criar o projeto idempotentemente no Project Service, persistir participações localmente, diagnosticar e concluir. Se a persistência local falhar após a criação remota, é solicitada compensação por exclusão lógica idempotente. A solução é uma Saga orquestrada por REST, não uma transação distribuída: durante falhas ou timeouts pode existir estado intermediário e a operação deve ser recuperada/reconciliada.
## Executor persistente da Saga de criação

Na Etapa 37.3.1, o Planning Service mantém `planning_operations` como fonte de verdade da operação lógica e `planning_operation_steps` como progresso dos passos. O executor agendado reivindica uma operação usando `FOR UPDATE SKIP LOCKED` em uma transação curta, grava um lease com expiração e libera a conexão antes das chamadas REST. A transição posterior exige o `lease_owner` atual.

Quando uma resposta de compensação é perdida depois de o Project Service confirmar a exclusão lógica, uma operação pode permanecer em `RECOVERY_REQUIRED` com `current_step=COMPENSATE_PROJECT`. O executor agora pode reivindicar somente esse estado/passo e repetir a compensação usando a chave idempotente original; o Project Service devolve o resultado já registrado. Essa recuperação é localmente persistente e idempotente, mas não equivale a atomicidade distribuída. A validação distribuída real executou A, D, E e H; B, C, F, G e I continuam bloqueados por ausência de injeções determinísticas de falha ou segunda instância real no ambiente de teste.

O passo remoto usa `operationId:project` como chave idempotente; a compensação usa `operationId:compensation`. As chaves não mudam entre tentativas ou reinicializações. O Project Service persiste o efeito e sua operação idempotente localmente. Assim, o desenho reduz duplicação, mas não equivale a XA/2PC nem resolve alterações externas independentes.

`POST /planning/projects` pode responder `202 Accepted` com `X-Operation-Id` quando a operação permanece pendente; `GET /planning/operations/{id}` e `GET /planning/operations/by-key?key=...` expõem o estado. A resposta `200` só é emitida quando os passos obrigatórios e o registro local de conclusão foram persistidos.

### Validação distribuída real da 37.3.1

O Compose de teste isolado inclui um proxy HTTP Python programável e duas instâncias do Planning Service. O proxy só existe em `tests/distributed/docker-compose.saga.yml`; ele encaminha ao Project Service real, registra eventos e pode reter ou descartar a resposta de uma regra selecionada. Isso permitiu observar resposta perdida, reinicialização abrupta, compensação interrompida e lease expirado sem adicionar mecanismos de falha ao produto.

Os nove cenários A–I foram executados com PostgreSQL independente e serviços reais. A estratégia comprovou replay pela mesma chave, ausência de duplicação de projeto/participações, recuperação após reinicialização, retry após indisponibilidade, compensação idempotente e rejeição de compensação com revisão obsoleta. A última condição permanece explicitamente `RECOVERY_REQUIRED` e exige recuperação segura futura; não é convertida em sucesso.

O proxy precisou interpretar corpos `chunked` enviados pelo cliente HTTP do Spring. O Planning Service também passou a distinguir `RemoteRevisionConflictException` de falha transitória, e o filtro SQL usa `IS DISTINCT FROM` para permitir recuperação de erros nulos sem reprocessar compensações obsoletas. Essas correções mantêm a proteção contra executor obsoleto e não oferecem atomicidade distribuída. A evidência detalhada está em `docs/TESTING.md` e nos resultados JSON/HTTP do runner.

## Operações coordenadas de projetos — Etapa 37.3.2

O Planning Service continua orquestrando por REST. Project Service mantém cadastro, período, localidade, revisão e exclusão lógica; Planning mantém participações, snapshots, transportes, diagnósticos e passos da Saga. Não foram introduzidos XA/2PC, mensageria ou novo serviço.

As operações usam `planning_operations` e passos `COORDINATED_BEFORE`, `COORDINATED_REMOTE`, `COORDINATED_LOCAL` e `COORDINATED_COMPENSATE`. `MOVE` aplica o deslocamento em dias a todas as participações; `RESIZE` modifica apenas `INHERITED`. A compensação usa revisão esperada e, diante de alteração posterior legítima, termina em `RECOVERY_REQUIRED` sem sobrescrever dados.

Aceitação final: o runner Maven com `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal` aprovou as quatro suítes completas. O cenário integrado real confirmou leitura agregada, isolamento e operações coordenadas. Não há garantia de atomicidade distribuída entre Project e Planning; estados intermediários permanecem consultáveis por operação.
