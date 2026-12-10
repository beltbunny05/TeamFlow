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

Os arrays `allocations` e `proposalAllocations` são as fontes canônicas dos compromissos. As visões `projects`, `teams` e `employees` referenciam os mesmos identificadores por `allocationIds` e `proposalAllocationIds`. `memberIds` de alocações confirmadas vem do snapshot persistido. Para um item de proposta de equipe, os integrantes atuais são apenas uma referência de leitura e não substituem o snapshot histórico.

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
