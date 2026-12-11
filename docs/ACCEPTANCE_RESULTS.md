# Resultados da aceitação operacional

Data da execução: 2026-12-09

## Veredito

**APTO para iniciar o dashboard, com limitações documentadas.** O cenário operacional sintético foi executado contra PostgreSQL real, pelos endpoints REST dos quatro serviços, e passou pelas invariantes críticas. Nenhuma funcionalidade visual foi iniciada nesta etapa.

O resultado não representa uma operação real nem garante desempenho ou consistência distribuída para volumes não avaliados.

As decisões de negócio utilizadas nesta avaliação são as registradas em `docs/BUSINESS_DECISIONS.md`. Suas justificativas e alternativas permanecem históricas; os resultados abaixo são somente evidências experimentais da implementação. A matriz reconciliada entre RN-DEC-01–20, requisitos `RF-*`, regras `RN-BR-*` e testes está em `docs/TESTING.md`.

## Cenário e método

Foi usado o projeto Compose descartável `teamflow-acceptance`, em portas 18081–18084 e PostgreSQL na porta 55432. O cenário usou exclusivamente a organização sintética `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, 40 funcionários, 8 equipes, 12 projetos iniciais e um projeto urgente posterior, quatro localidades (Franca, Ribeirão Preto, São Paulo e Campinas) e janela de 28 dias em fevereiro de 2027.

Foram exercitados vínculos múltiplos de funcionários, indisponibilidades individuais, localidades iniciais excepcionais, compromissos fixados e flexíveis, projetos contínuos e fracionáveis, prioridades, prazos, quantidade desejada opcional, transportes coletivos e individuais, transporte pendente, alteração de duração, aprovação seletiva, exceção temporária, alteração cadastral, proposta obsoleta e replanejamento.

O cenário é reproduzível por `scripts/acceptance_scenario.py`. A API de Identity ainda não possui endpoint de criação de organização; por isso o contexto determinístico é provisionado nos serviços proprietários e isolado pelo cabeçalho `X-Organization-Id`. Essa é uma limitação de infraestrutura de desenvolvimento, não um acesso cruzado observado.

## Resultados observados

| Etapa | Resultado observado |
|---|---|
| Geração inicial | proposta `DRAFT`, 12 projetos com itens, 9 transportes pendentes; planejamento confirmado não foi alterado |
| Aprovação com pendências | bloqueada com HTTP 400; nenhum item dependente foi confirmado |
| Revisão e aprovação seletiva | durações informadas no rascunho, revalidação executada, 2 transportes confirmados e proposta `PARTIALLY_APPROVED` |
| Exceção temporária | disponibilidade mudou durante a exceção e voltou depois; vínculo permanente da equipe permaneceu igual |
| Snapshot e obsolescência | snapshot confirmado permaneceu igual após mudança cadastral; proposta antiga foi recusada com HTTP 409 |
| Aprovação repetida | recusada com HTTP 409; não houve confirmação duplicada |
| Projeto urgente | nova proposta gerada, compromisso fixado preservado e alterações viáveis aprovadas seletivamente |
| Isolamento | consultas com a organização sintética secundária não retornaram dados da organização do cenário |

As alocações persistidas foram verificadas por período, recurso e integrantes efetivos. Não foram observadas sobreposições incompatíveis, alocações durante transporte, dupla contabilização de integrantes compartilhados ou classificação de projeto parcial como plenamente concluído.

## Métricas experimentais

| Métrica | Antes do replanejamento | Após o replanejamento |
|---|---:|---:|
| Funcionários | 40 | 40 |
| Equipes | 8 | 8 |
| Projetos | 12 | 13 |
| Alocações produzidas/consultadas | 4 | 4 |
| Transportes pendentes | 9 | 0 |
| Transportes confirmados | 0 | 2 |
| Projetos com itens na proposta inicial | 12 | — |
| Projetos não atendidos na proposta inicial | 0 | — |
| Membros no snapshot fixado | 5 | 5 |
| Tempo de geração inicial | 698,6 ms | — |
| Chamadas REST acumuladas | Team 99; Project 14; Planning 27 | — |

“Proposto” e “confirmado” foram tratados separadamente: a geração somente cria `DRAFT`; os registros persistidos só foram contados como confirmados depois da aprovação. Dias de transporte não foram somados aos dias de execução.

## Defeito encontrado e correção

Na primeira execução completa, uma proposta foi falsamente considerada obsoleta porque a geração ordenava UUIDs pela ordem natural e a revalidação pela representação textual. A causa foi corrigida em `PlanningService.java`, a ordenação estável foi centralizada na construção do snapshot e foi adicionado teste de regressão em `PlanningServiceTest.java`. O cenário foi reconstruído e executado novamente com sucesso.

## Testes e validações

- Testes unitários rápidos: 27 testes aprovados nos quatro serviços (Planning 22; Identity 1; Team 2; Project 2), sem falhas ou ignorados.
- Planning: benchmark executado em volumes 10, 20 e 40; médias observadas nesta execução de 28 ms, 56 ms e 116 ms, respectivamente. São medições experimentais, não metas aprovadas.
- Teste controlado de timeout remoto: `RemoteClientTimeoutTest`, aprovado; timeout é tratado como `RemoteDependencyException`.
- Testes Testcontainers executados no runner Maven em container: bloqueados por ambiente, pois o container não possui o socket Docker (`NoSuchFileException (/var/run/docker.sock)`). O mesmo impedimento ocorre nos testes PostgreSQL do Planning, Team e Project.
- Integração real da aceitação: aprovada por Compose, PostgreSQL, migrações, REST, persistência e health checks.

## Limitações remanescentes

O lock transacional protege instâncias do Planning Service que compartilham o PostgreSQL, mas não cria transação distribuída com Team ou Project Service. Falhas remotas podem impedir a aprovação antes da persistência local; não há rollback distribuído. A heurística é determinística e assistiva, não garante ótimo global. A revisão formal da duração do projeto continua manual e sem cálculo de produtividade. A cadeia de transportes com muitas etapas e o fluxo completo de realocação permanecem parciais. Autenticação definitiva e criação de organização ainda não fazem parte dos contratos atuais.

### Divergências entre decisão aprovada e evidência disponível

- RN-DEC-01: o isolamento por organização foi exercitado, mas o contexto usa `X-Organization-Id`; autenticação segura ainda não está implementada.
- RN-DEC-05 e RN-DEC-19: transportes pendentes, revisão e confirmação foram validados, mas uma cadeia completa de três ou mais cidades não foi demonstrada.
- RN-DEC-09: a duração permanece manual e não é recalculada por produtividade; não há fluxo completo dedicado para revisar a duração após toda alteração de composição.
- RN-DEC-16: prazo, prioridade, antecipação e determinismo foram exercitados; não há métrica independente suficiente para concluir redução de ociosidade e deslocamentos em todas as alternativas.
- RN-DEC-03 e RN-DEC-06: snapshots, exceções e replanejamento principal foram validados, mas a consistência entre bancos independentes não é distribuída nem atômica.

Essas divergências não alteram silenciosamente as decisões de negócio e foram classificadas na matriz como implementação parcial quando aplicável.

## Reprodução

```bash
POSTGRES_PORT=55432 IDENTITY_SERVICE_PORT=18081 TEAM_SERVICE_PORT=18082 \
PROJECT_SERVICE_PORT=18083 PLANNING_SERVICE_PORT=18084 \
docker compose -p teamflow-acceptance up -d --build postgres identity-service team-service project-service planning-service

python3 scripts/acceptance_scenario.py \
  --team http://localhost:18082 \
  --project http://localhost:18083 \
  --planning http://localhost:18084

docker compose -p teamflow-acceptance down -v --remove-orphans
```

O último comando remove somente os containers, rede e volume do projeto Compose descartável `teamflow-acceptance`; não deve ser substituído pelo projeto Compose de desenvolvimento.
## Consolidação final do backend operacional — Etapa 37.3.3

As suítes Maven completas dos quatro microsserviços foram aprovadas usando PostgreSQL/Testcontainers com `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`. Os cenários A–R foram aprovados com serviços reais e o cenário integrado sintético de 40 funcionários, 8 equipes e 12 projetos foi aprovado no run `1796995639`.

O backend está APTO para a transição da Etapa 37.4. Permanecem fora desta aceitação frontend, autenticação definitiva, undo/redo, otimização ampla e atomicidade distribuída XA/2PC.
