# Contratos operacionais para o dashboard

O dashboard deve consumir o Planning Service como fonte das regras de negócio. Não deve recalcular conflitos, duração ou disponibilidade no frontend. Todas as chamadas devem enviar `X-Organization-Id` enquanto a autenticação definitiva não estiver implementada.

## Consultas

| Endpoint | Filtros/entrada | Resposta relevante |
|---|---|---|
| `GET /allocations` | `project`, `resourceType`, `resource`, `from`, `to` | alocações inclusivas; `memberIds` contém o snapshot efetivo quando existir; registros legados retornam lista vazia |
| `GET /transports` | organização | origem, destino, período, `durationDays`, `arrivalDate`, `status` (`PENDING`/`CONFIRMED`) |
| `GET /availability` | `resourceType`, `resourceId`, `from`, `to` | `AVAILABLE`, `UNAVAILABLE` ou `PENDING`, razões e compromissos relacionados |
| `POST /conflicts` | `AllocationRequest` | conflitos explicáveis, severidade e compromissos envolvidos |
| `GET /proposals` / `GET /proposals/{id}` | organização e id | versão, status, payload com itens, projetos não atendidos e pendências |
| `GET /organization-settings/base-location` | organização | cidade base; `baseLocation: null` representa pendência explícita |

Team Service fornece equipes, funcionários, indisponibilidades e memberships. Project Service fornece projetos, período, continuidade, prioridade, localidades e duração manual. As respostas são paginadas em `GET /teams`, `GET /employees` e `GET /projects`; o cliente deve respeitar `page`, `size`, `totalElements` e `totalPages`.

## Escrita controlada

`POST /proposals` apenas gera DRAFT. `PUT /proposals/{id}` edita itens antes da aprovação; transportes podem receber `durationDays`, `arrivalDate` derivada, `origin`, `destination` e status `CONFIRMED_TRANSPORT`, sem criar ou alterar transporte confirmado durante a edição. Itens fixados devem permanecer inalterados.

Os itens da proposta podem ter as operações `CREATE`, `RETAIN`, `CANCEL`, `UPDATE` e `TRANSPORT`. `relatedId` identifica o compromisso substituído quando aplicável. Um item `TRANSPORT` pendente usa `status: PENDING_TRANSPORT` e `durationDays: null`; ele não é duração zero e bloqueia a aprovação de alocações dependentes. Transportes confirmados na proposta são persistidos junto com as alocações dependentes durante a aprovação local.

`POST /proposals/{id}/approve` aceita `itemIds` para aprovação seletiva e revalida a proposta; transporte pendente, dependência não selecionada, conflito bloqueante, revisão alterada ou composição de equipe modificada impedem confirmação. Aprovação parcial usa `status: PARTIALLY_APPROVED`, registra `approvedItemIds` e `unapprovedItemIds` e mantém `approvalComplete: false`. `POST /proposals/{id}/reject` e `/discard` encerram o ciclo sem alterar compromissos.

Os períodos múltiplos de projetos fracionáveis são representados por múltiplas alocações do mesmo projeto; a integração visual deve agrupá-las por `projectId`, sem presumir que o intervalo entre elas seja execução. No replanejamento, uma mudança de recurso ou período é representada por `CANCEL` do compromisso flexível anterior e `CREATE` do novo compromisso; compromissos fixados só podem ser `RETAIN`.

As operações de escrita do Planning Service serializam mutações por organização com bloqueio transacional do estado de planejamento. Isso protege o ciclo local contra duas aprovações simultâneas ou uma alocação manual concorrente; não cria atomicidade distribuída com Team Service ou Project Service.

## Contrato agregado da timeline — Etapa 36.4.1

O Planning Service é o agregador de leitura: Planning fornece compromissos, transportes e propostas; Project Service fornece projetos/localidades; Team Service fornece equipes, funcionários, memberships e indisponibilidades. Nenhum banco remoto é acessado diretamente.

### `GET /planning/timeline`

Parâmetros obrigatórios: `from` e `to` no formato ISO `yyyy-MM-dd`, com limites inclusivos e `to >= from`. Parâmetro opcional: `proposalId`. Sem `proposalId`, `source` é `CONFIRMED` e somente o planejamento confirmado é retornado. Com `proposalId`, `source` é `PROPOSAL`, o metadata da proposta é retornado e os itens da proposta ficam em `proposalAllocations`/`proposalTransports`; propostas DRAFT não são combinadas implicitamente.

Os arrays `allocations` e `proposalAllocations` são as fontes canônicas dos compromissos. As visões `projects`, `teams` e `employees` referenciam os mesmos identificadores por `allocationIds` e `proposalAllocationIds`. Cada projeto também fornece `plannedStartDate`, `plannedEndDate` e `revision`; esses campos são a fonte da barra principal e não devem ser derivados das alocações. Alocações confirmadas fornecem ainda `revision`, necessária para ações diretas de edição/remoção. `memberIds` de alocações confirmadas vem do snapshot persistido. Para um item de proposta de equipe, os integrantes atuais são apenas uma referência de leitura e não substituem o snapshot histórico.

Exemplo correspondente ao contrato real:

```json
{
  "organizationId": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  "from": "2027-03-01", "to": "2027-03-31", "source": "CONFIRMED",
  "proposal": null,
  "projects": [{"id":"c7d19c83-2dde-4b9e-8047-dcc89f6efaf6","identification":"CORS checkpoint project updated","localities":[],"allocationIds":["5703948b-8dee-4acf-b14a-f683eb0f6f5b"],"proposalAllocationIds":[]}],
  "teams": [{"id":"dad29495-b2b0-4793-880d-635980ceec81","identification":"CORS checkpoint team updated","employeeIds":[],"allocationIds":["5703948b-8dee-4acf-b14a-f683eb0f6f5b"],"proposalAllocationIds":[]}],
  "employees": [],
  "allocations": [{"id":"5703948b-8dee-4acf-b14a-f683eb0f6f5b","projectId":"c7d19c83-2dde-4b9e-8047-dcc89f6efaf6","resourceType":"TEAM","resourceId":"dad29495-b2b0-4793-880d-635980ceec81","startDate":"2027-03-01","endDate":"2027-03-01","fixed":false,"status":"CONFIRMED","memberIds":[],"source":"CONFIRMED","operation":"RETAIN"}],
  "proposalAllocations": [], "transports": [], "proposalTransports": [], "issues": []
}
```

Alocações são incluídas quando `endDate >= from` e `startDate <= to`, preservando as datas originais mesmo quando atravessam os limites consultados. Transportes pendentes usam `durationDays: null`, `arrivalDate: null`, `pending: true` e não recebem duração estimada. Transportes confirmados intersectam o período pela data de saída até a chegada. Intervalos de um dia e mudanças de mês/ano seguem a mesma regra de calendário; fins de semana e feriados não têm semântica diferente no MVP. Datas inválidas retornam `400`.

Falhas ou timeouts de Team/Project retornam `503 REMOTE_DEPENDENCY_UNAVAILABLE`; referências ausentes retornam `404`. O endpoint não grava estado, não aprova propostas e mantém `X-Organization-Id` como contexto de isolamento, ainda não como autenticação definitiva. A paginação remota atual é limitada a 100 registros por serviço por execução; a ampliação para paginação agregada é uma lacuna conhecida.

## Validação no cenário de aceitação

Os contratos acima foram consultados no cenário sintético de `docs/ACCEPTANCE_RESULTS.md`. As respostas reais confirmaram consultas de alocações, transportes, disponibilidade e propostas, incluindo estados `DRAFT`, `PARTIALLY_APPROVED`, `PENDING_TRANSPORT`, `CONFIRMED` e conflitos bloqueantes. Os intervalos de projetos fracionados devem ser agrupados por `projectId`, mas nunca somados como um intervalo contínuo.

O dashboard deve diferenciar proposta de planejamento confirmado, representar pendências e projetos parcialmente atendidos, e informar erros `409` de proposta obsoleta ou aprovação repetida. A criação de organização e autenticação definitiva não são contratos disponíveis nesta versão.

## Transição para R01–R22

O contrato descrito acima é o contrato histórico do fluxo de propostas e continua válido para compatibilidade durante a migração. A nova direção não autoriza o frontend a remover endpoints ou assumir que propostas sejam planejamento operacional. Antes de retirar a UI antiga, será necessário definir e implementar um contrato de edição direta com:

- operação idempotente e revisão/versão do planejamento;
- persistência de conflitos operacionais com distinção de erro estrutural;
- estados `SAVING`, `SAVED`, `SAVED_WITH_CONFLICTS`, `NOT_SYNCED` e erro estrutural;
- revalidação após alteração remota e resposta explícita de obsolescência;
- participação de equipe herdada do período do projeto e override por equipe;
- exclusão lógica reversível de projetos;
- operação composta ou estado de sincronização entre Project e Planning.

Esses contratos não existem ainda. `GET /planning/timeline` continua sendo leitura do estado confirmado atual; não deve ser reinterpretado como suporte a edição direta. A análise de alternativas continua ligada a `proposalId` até que R07 tenha um contrato próprio.

## Fundação de operações — Etapa 37.1

### `GET /planning/operations/{operationId}`

Consulta uma operação persistida no Planning Service. Exige `X-Organization-Id`; uma operação de outra organização é tratada como inexistente (`404`). Resposta real do modelo:

```json
{
  "id": "uuid",
  "organizationId": "uuid",
  "operationType": "CREATE_ALLOCATION",
  "status": "COMPLETED",
  "correlationId": "uuid",
  "createdAt": "2026-12-10T12:00:00Z",
  "updatedAt": "2026-12-10T12:00:01Z",
  "resultStatus": 200,
  "result": { "id": "allocation-uuid" },
  "errorCode": null,
  "errorMessage": null
}
```

Estados possíveis: `RECEIVED`, `PROCESSING`, `COMPLETED`, `RETRYABLE_FAILURE` e `FAILED`. O resultado só aparece após confirmação durável. O registro não expõe a chave idempotente, fingerprint ou credenciais.

### Idempotência em `POST /planning/allocations`

O header opcional `Idempotency-Key` identifica a operação dentro da organização; `X-Correlation-Id` é opcional para rastreabilidade. Com a chave, o Planning retorna `X-Operation-Id`. Repetição com o mesmo payload retorna o resultado original; payload incompatível retorna `409 IDEMPOTENCY_KEY_REUSED`; operação em processamento retorna `409 OPERATION_IN_PROGRESS`. O resultado mantém o corpo histórico de `AllocationResponse`.

Esse contrato é uma fundação técnica e não altera ainda a rejeição de conflitos operacionais, o fluxo de propostas ou a semântica de compromissos fixados.

### Edição direta — Etapa 37.2

Os endpoints diretos usam `X-Organization-Id`, `Idempotency-Key` e, opcionalmente, `X-Correlation-Id`: `POST /planning/direct/allocations`, `PUT /planning/direct/allocations/{id}`, `DELETE /planning/direct/allocations/{id}`, `POST /planning/direct/transports`, `PUT /planning/direct/transports/{id}`, `DELETE /planning/direct/transports/{id}` e `GET /planning/allocations/{id}/diagnostics`.

Atualizações e exclusões exigem `expectedRevision`. Uma criação ou edição pode responder `persistenceStatus` como `SAVED` ou `SAVED_WITH_CONFLICTS`, e `evaluationStatus=COMPLETE`. O campo `diagnostics` informa `code`, `category` (`CONFLICT` ou `PENDING`), `severity`, recurso, projeto, intervalo, compromissos relacionados, estado e revisão.

Exemplo reduzido:

```json
{
  "allocation": { "id": "uuid", "revision": 1, "periodMode": "CUSTOM", "fixed": false },
  "diagnostics": [{ "code": "OVERLAPPING_ALLOCATION", "category": "CONFLICT", "severity": "BLOCKING", "state": "ACTIVE" }],
  "persistenceStatus": "SAVED_WITH_CONFLICTS",
  "evaluationStatus": "COMPLETE"
}
```

Conflitos salvos são dados operacionais e não devem ser tratados pelo frontend como falha HTTP. Erros estruturais retornam `400`, referências remotas inexistentes `404`, indisponibilidade remota `503` e revisão obsoleta `409`.

Uma resposta de escrita direta pode retornar `persistenceStatus: "SAVED_WITH_INCOMPLETE_EVALUATION"` e `evaluationStatus: "INCOMPLETE"` quando o compromisso estruturalmente válido foi salvo, mas uma dependência remota não permitiu concluir o diagnóstico operacional. O diagnóstico usa o código `OPERATIONAL_EVALUATION_INCOMPLETE`, categoria `PENDING` e deve ser reconciliado posteriormente. Esse estado não declara disponibilidade nem ausência de conflitos.

O Planning Service consulta Project/Team em páginas de no máximo 100 elementos e somente aceita dados agregados após validar todos os metadados e registros. A ausência de uma página, falha ou inconsistência não é silenciosamente omitida. Memberships e indisponibilidades continuam seguindo os endpoints de lista existentes.

### Criação unificada — Etapa 37.3

`POST /planning/projects` cria o projeto cadastral e as participações em uma operação lógica.

Headers obrigatórios: `X-Organization-Id` e `Idempotency-Key`; `X-Correlation-Id` é opcional. O corpo contém `identification`, período, localidade, prioridade, continuidade, quantidade desejada e `participations`, cada uma com `resourceType`, `resourceId`, `startDate`, `endDate` e `periodMode` (`INHERITED` ou `CUSTOM`).

Resposta: `UnifiedProjectResponse` com `project`, `allocations`, `persistenceStatus` e `evaluationStatus`. Estados possíveis incluem `SAVED`, `SAVED_WITH_CONFLICTS`, `SAVED_WITH_PENDING` e `SAVED_WITH_INCOMPLETE_EVALUATION`. A resposta não representa atomicidade entre bancos; em caso de falha após criação remota, a compensação lógica é tentada e o `X-Operation-Id` permite recuperação.

O Project Service mantém compatibilidade com `POST /projects` sem idempotência e `PUT /projects/{id}` legado. Alterações versionadas usam `Idempotency-Key` e `If-Match`; exclusão lógica usa `DELETE /projects/{id}`, e restauração usa `POST /projects/{id}/restore`, ambos com revisão esperada.
### Estado da criação unificada (Etapa 37.3.1)

Além da resposta final de `POST /planning/projects`, uma operação pode permanecer pendente:

```http
POST /planning/projects
X-Organization-Id: <org>
Idempotency-Key: create-2026-001
```

Nesse caso o serviço retorna `202 Accepted`, `X-Operation-Id` e um `PlanningOperationResponse` com `RECEIVED`, `PROCESSING`, `WAITING_RETRY`, `COMPENSATING`, `RECOVERY_REQUIRED` ou estado terminal. O mesmo estado pode ser consultado por `GET /planning/operations/{id}` ou `GET /planning/operations/by-key?key=create-2026-001`, sempre com `X-Organization-Id`. O frontend não coordena retries e não deve considerar `202` como projeto concluído.

## Operações coordenadas de projetos — Etapa 37.3.2

`PUT /planning/projects/{projectId}` exige `X-Organization-Id`, `Idempotency-Key`, `If-Match` e corpo com `mode` (`UPDATE`, `MOVE` ou `RESIZE`) e `expectedProjectRevision`. `MOVE` exige nova data inicial; `RESIZE` exige novo período. `DELETE /planning/projects/{projectId}` e `POST /planning/projects/{projectId}/restore` exigem contexto, idempotência e revisão.

`200` só é retornado após passos obrigatórios concluídos; operações pendentes retornam `202` e `X-Operation-Id`. Estados: `RECEIVED`, `PROCESSING`, `WAITING_RETRY`, `COMPENSATING`, `COMPLETED`, `COMPENSATED`, `FAILED` e `RECOVERY_REQUIRED`. Datas são inclusivas; `INHERITED` acompanha `MOVE` e é ajustado em `RESIZE`, enquanto `CUSTOM` permanece. Mudanças de localidade não estimam transporte.

Para `RESIZE`, `plannedStartDate` e `plannedEndDate` devem ser enviados juntos. A resposta pode ser `200` com o resultado coordenado ou `202` com `X-Operation-Id`; nesse caso o cliente consulta `/planning/operations/by-key?key=...` e só interpreta o projeto como concluído em estado terminal. `DELETE` e `restore` usam a mesma regra de idempotência e `If-Match`.

Operações diretas atuais: `POST/PUT/DELETE /planning/direct/allocations` e `POST/PUT/DELETE /planning/direct/transports`, sempre com `X-Organization-Id`, `Idempotency-Key` e revisão esperada quando aplicável. Essas APIs retornam diagnósticos operacionais sem converter conflitos salvos em erro HTTP.

## Consumo frontend — Etapa 37.4

O frontend usa uma única intenção no Planning Service: criação em `POST /planning/projects`, edição em `PUT /planning/projects/{id}` com `If-Match`, `expectedProjectRevision` e modo explícito (`UPDATE` sem mudança de período, `RESIZE` para alteração de datas e `MOVE` para deslocamento), exclusão em `DELETE /planning/projects/{id}` e restauração em `POST /planning/projects/{id}/restore`. Todas as escritas usam `X-Organization-Id` e `Idempotency-Key`; `X-Correlation-Id` é encaminhado quando disponível.

Em `202 Accepted`, a interface exibe processamento e consulta `/planning/operations/{id}` ou `/planning/operations/by-key?key=...` até estado terminal. `COMPLETED` confirma, `COMPENSATED` não confirma a criação e `RECOVERY_REQUIRED` exige recuperação explícita. `SAVED_WITH_CONFLICTS`, `SAVED_WITH_PENDING` e `SAVED_WITH_INCOMPLETE_EVALUATION` são resultados persistidos e não erros estruturais.

O agregado `GET /planning/timeline` inclui `periodMode` nas alocações confirmadas. Em edições coordenadas, o backend preserva o modo persistido quando o campo é omitido ou nulo para uma participação existente; uma participação nova sem modo segue o default de criação documentado. Isso evita converter silenciosamente `INHERITED` em `CUSTOM` durante retries ou payloads legados.

### Consumo da Etapa 37.7

O frontend usa os contratos existentes para interações da timeline: `PUT /planning/projects/{projectId}` com `mode: MOVE` ou `RESIZE`, `plannedStartDate`/`plannedEndDate`, `expectedProjectRevision`, `If-Match` e `Idempotency-Key`; e `PUT /planning/direct/allocations/{allocationId}` com projeto, recurso, período, `periodMode`, `expectedRevision` e `Idempotency-Key`. Não foi introduzido endpoint coletivo.

Uma seleção coletiva é uma unidade lógica de interação no frontend, mas suas escritas são comandos individuais sequenciais. O cliente recarrega o agregado após a conclusão ou falha e informa sucessos parciais; isso não é apresentado como atomicidade distribuída. Projetos selecionados absorvem suas participações selecionadas para evitar movimentação duplicada. `202` continua dependendo de consulta da operação até estado terminal; `409` permanece obsolescência/rejeição e conflitos operacionais persistidos continuam sendo resultado de negócio, não falha estrutural.

### Transportes e conexões visuais — Etapa 37.8

A migration aditiva `V8__transport_project_context.sql` acrescenta `origin_project_id` e `destination_project_id` à tabela de transportes. Os campos são opcionais e não possuem chave estrangeira entre bancos: representam somente relações explícitas conhecidas pelo Planning Service. Payloads antigos continuam válidos; no endpoint legado de atualização, a ausência desses campos preserva a associação existente.

`TransportResponse` e `TimelineTransport` expõem `revision`, `originProjectId` e `destinationProjectId`. A timeline desenha a conexão `projeto de origem → transporte → projeto de destino` somente quando os identificadores explícitos existem. O frontend não deduz vínculos por sobreposição temporal, localidade ou recurso.

Transportes diretos usam `POST/PUT/DELETE /planning/direct/transports`, com `X-Organization-Id`, `Idempotency-Key` e `expectedRevision` nas alterações e exclusões. A atualização aceita duração nula para manter um transporte pendente; duração preenchida representa a duração manual confirmada. Respostas `202` continuam sendo acompanhadas por `GET /planning/operations/{operationId}` e `409` permanece uma resposta de concorrência/estrutura. O cliente reconcilia a timeline após a confirmação do servidor.

As decisões 37.8.1–37.8.5 usam menu contextual para pendências, interação híbrida para confirmados, conexões ocultas por padrão e visíveis por hover/seleção, ajuste direto explícito, representação consistente nas três visões e preservação de transportes confirmados. O contrato atual ainda não fornece diagnóstico operacional específico de transporte nem cria automaticamente pendência após mudança de localidade; a interface não infere incompatibilidades ou duração de rota.

### Refinamentos da criação e da timeline

`UnifiedProjectRequest` aceita datas ausentes na entrada de criação. Planning Service e Project Service normalizam o período antes da persistência: cinco dias inclusivos sem datas, ou complemento de quatro dias quando apenas um extremo é informado. Não foi criada migration para esta alteração.

As conexões projeto–participação não são um contrato REST novo: o frontend utiliza `allocation.projectId` e identificadores já retornados pelo agregado, desenhando somente linhas filhas visíveis. Localidade ausente não é substituída por valor fictício e não autoriza inferência de transporte.
