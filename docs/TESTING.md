# TeamFlow — Estratégia de testes e validação técnica

**Data da validação:** 2026-11-26  
**Escopo:** Etapa 3/4 — testes, integração e desempenho  
**Banco de integração:** PostgreSQL 16 (`postgres:16-alpine`)  
**Runtime dos testes Maven:** Java 21 no container `maven:3.9.11-eclipse-temurin-21`

## Execução rápida

Os testes unitários não dependem do Docker:

```bash
docker run --rm \
  -v /Users/vitorcoelho/.m2:/root/.m2 \
  -v "$PWD/backend/planning-service":/build -w /build \
  maven:3.9.11-eclipse-temurin-21 mvn -B test
```

O comando acima inclui o teste de integração e exige Docker. Para executar somente a suíte rápida do algoritmo:

```bash
docker run --rm \
  -v /Users/vitorcoelho/.m2:/root/.m2 \
  -v "$PWD/backend/planning-service":/build -w /build \
  maven:3.9.11-eclipse-temurin-21 mvn -B -Dtest=PlanningServiceTest test
```

## Testcontainers e PostgreSQL real

O host macOS possui Docker Desktop, mas não possui Maven nem `mvnw`. Por isso, o Maven é executado em um container de testes. O socket é montado somente nesse runner, que é o processo autorizado a criar containers PostgreSQL de teste; os containers da aplicação não recebem o socket.

No Docker Desktop observado, o runner sem configuração adicional encontrou o Docker, mas os testes falharam com:

```text
Connection to 172.17.0.1:60161 refused
```

O ajuste reproduzível é:

```bash
export TESTCONTAINERS_RYUK_DISABLED=true
export TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal

docker run --rm \
  -e TESTCONTAINERS_RYUK_DISABLED \
  -e TESTCONTAINERS_HOST_OVERRIDE \
  -v /Users/vitorcoelho/.m2:/root/.m2 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD/backend/planning-service":/build -w /build \
  maven:3.9.11-eclipse-temurin-21 mvn -B test
```

`TESTCONTAINERS_HOST_OVERRIDE` faz o JDBC do PostgreSQL publicado usar `host.docker.internal`. O Ryuk não conseguiu estabelecer o callback a partir do runner nesse Docker Desktop; por isso ele é desabilitado somente para esse processo isolado. Os containers de teste ficam identificados pelo runner e devem ser removidos ao final caso algum processo seja interrompido.

Os testes usam banco criado pelo próprio Testcontainers, sem dados da organização local e sem H2. As quatro migrações do Planning Service, quatro do Team Service e duas do Project Service foram aplicadas em bancos descartáveis durante as execuções aprovadas.

## Testes executados

| Serviço | Testes | Resultado |
|---|---:|---|
| Planning Service | 18 unitários/comportamentais | 18 aprovados |
| Planning Service | 4 integração PostgreSQL/Flyway | 4 aprovados |
| Planning Service | 1 benchmark técnico | 1 aprovado |
| Planning Service | 1 health | 1 aprovado |
| Team Service | 1 unitário, 3 integração PostgreSQL, 1 health | 5 aprovados |
| Project Service | 1 unitário, 3 integração PostgreSQL, 1 health | 5 aprovados |
| Identity Service | 1 health | 1 aprovado |
| **Total** | **35** | **35 aprovados, 0 falhas, 0 erros** |

Os testes de integração do Planning verificam migrações, snapshots de integrantes, transportes pendentes e confirmados, exceções, isolamento organizacional, versionamento de propostas, rollback conjunto e bloqueio transacional por organização.

## Concorrência

`PlanningRepositoryIntegrationTest.serializesOrganizationMutationsWithDatabaseLock` mantém uma transação segurando `SELECT ... FOR UPDATE` na linha de `planning_state` e verifica que uma segunda transação permanece bloqueada até a liberação.

Os testes unitários também cobrem proposta obsoleta e aprovação repetida. O lock é por banco e por organização; ele protege instâncias do Planning Service que compartilham o mesmo PostgreSQL. Não há garantia equivalente para alterações concorrentes nos serviços remotos nem transação distribuída entre bancos.

## Benchmark do algoritmo

O benchmark é sintético e não é o cenário de aceitação da Etapa 4. Ele usa equipes, funcionários e projetos em volume igual, janela contínua de cinco dias, sem indisponibilidades e sem transportes, com duas execuções de aquecimento e cinco amostras medidas.

Ambiente: Docker Desktop 4.100.1, Docker Engine 29.9.3, container Java 21, Apple Silicon, sem meta de desempenho aprovada.

| Volume | Antes: média | Antes: Team calls | Depois: média | Depois: Team calls | Project calls |
|---:|---:|---:|---:|---:|---:|
| 10 | 102 ms | não separado | 38 ms | 110 | 5 |
| 20 | 245 ms | não separado | 59 ms | 210 | 5 |
| 40 | 459 ms | 102.710 | 140 ms | 410 | 5 |

As medições anteriores foram coletadas antes do carregamento antecipado. A comparação é indicativa, pois o benchmark não controla completamente aquecimento de JIT e carga do Docker. A otimização carregou uma vez por geração os funcionários, equipes, memberships e indisponibilidades; a aprovação continua revalidando dados remotos e não usa esses dados de geração como fonte obsoleta.

Na repetição final após a correção de respostas remotas incompletas, as médias foram 114/217/228 ms para os volumes 10/20/40, com as mesmas 110/210/410 chamadas de Team e 5 chamadas de Project. A variação reforça que os números são observacionais, não uma meta contratual.

O gargalo restante é o custo de consultas e verificações de conflitos proporcional ao número de projetos, recursos, dias e compromissos. Não foi introduzido cache distribuído, Redis, mensageria ou novo serviço.

## Comunicação REST

Os clientes REST do Planning propagam `X-Organization-Id`, usam timeouts configuráveis e diferenciam referência remota inexistente de indisponibilidade técnica. O benchmark mediu chamadas dos clientes por geração; a geração faz uma chamada de listagem ao Project Service e carrega dados do Team Service uma vez por execução, com reutilização interna durante os loops.

Validações executadas:

- Team e Project aceitaram e isolaram organizações em testes de integração reais.
- Planning gerou proposta por REST contra os serviços locais em smoke test.
- Health checks dos quatro serviços e frontend retornaram estado saudável.
- A configuração de timeout permanece `1500 ms` para conexão e `3000 ms` para leitura por padrão.

Ainda não há teste automatizado de timeout remoto usando servidor controlado nem contrato Pact/consumer-driven. A indisponibilidade remota permanece tratada como erro técnico, não como disponibilidade confirmada.

## Matriz histórica de rastreabilidade RN-DEC-01 a RN-DEC-20

Esta matriz foi registrada antes da consolidação de `docs/BUSINESS_DECISIONS.md` e preserva o histórico da etapa anterior. Como alguns identificadores tinham interpretação diferente, a matriz normativa para o TCC é a seção “Matriz reconciliada com `BUSINESS_DECISIONS.md`”, abaixo.

| ID | Regra aprovada | Implementação | Testes relacionados | Resultado | Limitação | Status |
|---|---|---|---|---|---|---|
| RN-DEC-01 | Organizações isolam dados | `organization_id`, filtros JDBC e cabeçalho REST | Team/Project integration; PlanningServiceTest | aprovado | autenticação ainda temporária | Implementada e validada |
| RN-DEC-02 | Funcionário pode pertencer a várias equipes | memberships e conflitos por integrante | PlanningServiceTest compartilhado; Team integration | aprovado | sem cenário de escala ampliada | Implementada e validada |
| RN-DEC-03 | Alocação coletiva compromete integrantes | `allocation_member_snapshots` | PlanningRepositoryIntegrationTest | aprovado | alocações legadas não são reconstruídas | Implementada e validada |
| RN-DEC-04 | Exceções temporárias não alteram composição | `allocation_exceptions` e avaliação efetiva | integração de persistência; testes de conflitos | aprovado parcialmente | fluxo completo de REALLOCATE ainda assistivo | Implementada parcialmente |
| RN-DEC-05 | Conflitos físicos bloqueiam | conflitos `BLOCKING` e validação antes de persistir | PlanningServiceTest | aprovado | regras especiais de chegada ainda pendentes | Implementada e validada |
| RN-DEC-06 | Alertas são explicáveis | severidade, descrição e alternativa | testes de capacidade, individual e conflitos | aprovado | sem métrica formal de explicabilidade | Implementada e validada |
| RN-DEC-07 | Transporte pendente não é zero | `PENDING_TRANSPORT`, `PLANNING_PENDING` | PlanningServiceTest; integração de transporte | aprovado | duração segue manual | Implementada e validada |
| RN-DEC-08 | Duração de projeto é manual | duração consumida sem produtividade automática | testes de intervalos | aprovado | precedência entre campos continua pendente | Implementada e validada |
| RN-DEC-09 | Prazo e prioridade orientam avaliação | comparator lexicográfico | prazo/prioridade/determinismo | aprovado | não é ótimo global | Implementada e validada |
| RN-DEC-10 | Continuidade e fracionamento | períodos contínuos ou múltiplos intervalos | testes contínuo/fracionado/persistência | aprovado | sem otimização combinatória | Implementada e validada |
| RN-DEC-11 | Dias corridos inclusivos | datas inclusivas nas APIs e SQL | testes de duração e integração | aprovado | calendário futuro não é modelado | Implementada e validada |
| RN-DEC-12 | Uma localidade por projeto | localidade consultada e transportes | smoke e testes de transporte | aprovado | múltiplas localidades fora do MVP | Implementada e validada |
| RN-DEC-13 | Cidade base organizacional | Team Service base location | Team integration; smoke | aprovado | configuração visual pendente | Implementada parcialmente |
| RN-DEC-14 | Localização inicial excepcional | localização inicial do recurso | testes de transporte e benchmark | aprovado | não há cadeia histórica de locais | Implementada parcialmente |
| RN-DEC-15 | Compromissos fixados são preservados | `RETAIN`, snapshot e validação | testes de fixados e edição | aprovado | replanejamento remoto não é distribuído | Implementada e validada |
| RN-DEC-16 | Objetivos têm ordem aprovada | avaliação lexicográfica determinística | prazo, prioridade, determinismo, benchmark | aprovado parcialmente | ociosidade/deslocamento não têm métrica independente | Implementada parcialmente |
| RN-DEC-17 | Aprovação é explícita | DRAFT e aprovação antes da persistência | aprovação de intervalos e integração de repository | aprovado | nenhum fluxo de autorização real | Implementada e validada |
| RN-DEC-18 | Aprovação seletiva respeita dependências | seleção de itens e dependências | transportes/dependências unitários | aprovado parcialmente | integração vertical seletiva ainda não automatizada | Implementada parcialmente |
| RN-DEC-19 | Localização planejada posterior | transporte identificado e pendente | testes de transporte | aprovado parcialmente | cadeia completa de deslocamentos pendentes | Implementada parcialmente |
| RN-DEC-20 | Nenhuma aplicação automática | geração somente DRAFT; confirmação explícita | geração, edição e aprovação | aprovado | aplicação distribuída não é atômica | Implementada e validada |

## Builds e ambiente

```bash
docker compose config --quiet
docker compose build planning-service frontend
npm --prefix frontend run build
docker compose up -d
docker compose ps
curl -fsS http://localhost:8081/health
curl -fsS http://localhost:8082/health
curl -fsS http://localhost:8083/health
curl -fsS http://localhost:8084/health
git diff --check
```

O build do frontend usa React/Vite. O build Docker não monta o socket Docker nos containers da aplicação.

## 11. Aceitação operacional — 2026-12-09

O cenário reproduzível está em `scripts/acceptance_scenario.py` e os resultados completos estão em `docs/ACCEPTANCE_RESULTS.md`. Ele usa Compose descartável, PostgreSQL real, uma organização sintética, 40 funcionários, 8 equipes, 13 projetos ao final, quatro cidades e horizonte de 28 dias. A execução REST aprovou geração, transporte pendente, edição, aprovação seletiva, snapshots, exceção temporária, obsolescência, replanejamento, duplicidade e isolamento.

Resultado do cenário: **PASS**. Foram observados 9 transportes pendentes na proposta inicial, 2 confirmados após revisão, 4 alocações persistidas, 698,6 ms na geração inicial e 99/14/27 chamadas acumuladas para Team/Project/Planning. A proposta permaneceu `DRAFT` até aprovação; a aprovação parcial permaneceu explicitamente parcial.

O timeout controlado (`RemoteClientTimeoutTest`) foi aprovado. Os testes Testcontainers executados dentro do runner Maven permaneceram bloqueados porque o container Maven não recebeu o socket Docker: `NoSuchFileException (/var/run/docker.sock)`. O cenário Compose executado externamente ao runner validou a integração real com PostgreSQL e REST. Não foi montado socket Docker nos containers de aplicação.

### Matriz final das 20 decisões

| ID | Evidência de aceitação | Resultado e limitação | Status final |
|---|---|---|---|
| RN-DEC-01 | organização sintética e consulta secundária | isolamento aprovado; autenticação temporária | Implementada e validada |
| RN-DEC-02 | 8 equipes e vínculos múltiplos | conflito por integrante aprovado; sem escala ampliada | Implementada e validada |
| RN-DEC-03 | alocações e snapshots confirmados | snapshot preservado após mudança cadastral | Implementada e validada |
| RN-DEC-04 | exceção temporária antes/durante/depois | vínculo permanente preservado; REALLOCATE completo assistivo | Implementada parcialmente |
| RN-DEC-05 | conflito e sobreposição verificados | bloqueios aprovados; chegada ainda limitada | Implementada e validada |
| RN-DEC-06 | conflitos REST com severidade e causa | explicação presente; sem métrica formal | Implementada e validada |
| RN-DEC-07 | 9 pendências e bloqueio de aprovação | duração manual, nunca zero implícito | Implementada e validada |
| RN-DEC-08 | durações manuais e intervalos | sem produtividade automática; revisão formal manual | Implementada e validada |
| RN-DEC-09 | prazos, prioridades e proposta urgente | comparação determinística; não é ótimo global | Implementada e validada |
| RN-DEC-10 | projetos contínuos/fracionáveis | intervalos separados e persistidos | Implementada e validada |
| RN-DEC-11 | datas inclusivas e contagem de execução | transporte não contado como execução | Implementada e validada |
| RN-DEC-12 | localidades e transportes sintéticos | uma localidade por projeto no MVP | Implementada e validada |
| RN-DEC-13 | cidade base de Franca | endpoint validado; Identity não cria organização | Implementada parcialmente |
| RN-DEC-14 | localizações excepcionais | cadeia histórica completa não demonstrada | Implementada parcialmente |
| RN-DEC-15 | compromisso fixado e replanejamento | `RETAIN` e snapshot preservados | Implementada e validada |
| RN-DEC-16 | geração determinística e projeto urgente | ociosidade/deslocamento sem métrica independente | Implementada parcialmente |
| RN-DEC-17 | aprovação integral/seletiva explícita | sem autorização definitiva | Implementada e validada |
| RN-DEC-18 | dependência de transporte e parcial | seleção vertical validada; realocações parciais | Implementada parcialmente |
| RN-DEC-19 | transporte pendente e confirmação | cadeia de três deslocamentos não coberta integralmente | Implementada parcialmente |
| RN-DEC-20 | geração não altera confirmado; duplicidade bloqueada | sem atomicidade distribuída | Implementada e validada |

“Validada” significa que o comportamento foi verificado no cenário ou em teste automatizado; não significa garantia fora das limitações registradas.

### Matriz reconciliada com `BUSINESS_DECISIONS.md`

Esta matriz usa os significados oficiais do registro consolidado de decisões. Ela é separada das justificativas históricas de `BUSINESS_DECISIONS.md` e não altera nenhuma decisão de negócio. Quando não há um requisito funcional específico, isso é indicado explicitamente.

| ID | Requisito(s) relacionado(s) | Regra(s) relacionada(s) | Evidência de implementação e teste | Resultado / limitação | Status |
|---|---|---|---|---|---|
| RN-DEC-01 | RF-001, RF-002, RF-050–055 | política de segregação; RN-BR-001, RN-BR-054–057 | cenário de aceitação com duas organizações e `X-Organization-Id`; testes de isolamento | isolamento validado, autenticação definitiva ausente | Implementada parcialmente |
| RN-DEC-02 | RF-004–010, RF-050–052 | RN-BR-005–010, RN-BR-054 | cadastro de 40 funcionários, 8 equipes, memberships múltiplos; `PlanningServiceTest` | funções por vínculo e escala ampliada não foram totalmente exercitadas | Implementada parcialmente |
| RN-DEC-03 | RF-050–055, RF-021, RF-027 | RN-BR-002, RN-BR-025, RN-BR-028, RN-BR-054–056 | alternativas coletivas/individuais, exceção temporária, snapshots; `PlanningServiceTest`, aceitação | composição permanente preservada; fluxo completo de realocação é parcial | Implementada parcialmente |
| RN-DEC-04 | RF-025, RF-026, RF-034–038 | RN-BR-039–042, RN-BR-056 | `POST /planning/conflicts`, conflitos bloqueantes e alertas; aceitação | classificação operacional validada nos casos cobertos; casos não decididos permanecem limitados | Implementada e validada |
| RN-DEC-05 | RF-028–033, RF-035 | RN-BR-033–038, RN-BR-055 | 9 transportes pendentes, edição, 2 confirmações; `PlanningServiceTest`, aceitação | cadeia sucessiva extensa e convenção completa do dia de chegada não foram demonstradas | Implementada parcialmente |
| RN-DEC-06 | RF-023, RF-031, RF-035, RF-043–044 | RN-BR-043–046, RN-BR-051–053 | replanejamento urgente, itens `RETAIN/CANCEL/CREATE`, confirmação explícita | fluxo principal aprovado; consistência distribuída permanece limitada | Implementada e validada |
| RN-DEC-07 | RF-013–015, RF-019–022 | RN-BR-013–024 | intervalos inclusivos, prazos e dias corridos; testes de intervalos e aceitação | precedência entre campos divergentes continua pendente em RF-018 | Implementada parcialmente |
| RN-DEC-08 | RF-019–022, RF-025 | RN-BR-017–024 | projetos contínuos/fracionáveis e persistência de intervalos; `PlanningServiceTest` | execução, espera e transporte separados; sem otimização combinatória | Implementada e validada |
| RN-DEC-09 | RF-015, RF-018, RF-021–023 | RN-BR-014, RN-BR-017–020 | duração manual no projeto/proposta e revalidação; testes de duração | não existe fluxo completo dedicado para revisar duração após toda alteração de composição | Implementada parcialmente |
| RN-DEC-10 | RF-011–017; nenhum requisito de prioridade dedicado | RN-BR-013, RN-BR-016 | projetos com prioridades e proposta urgente; `PlanningServiceTest`, aceitação | prioridade implementada; requisitos formais de prioridade não estão individualizados em `REQUIREMENTS.md` | Implementada parcialmente |
| RN-DEC-11 | RF-024, RF-034–035, RF-050–054 | RN-BR-030–032, RN-BR-056 | indisponibilidades, compromissos e exceções; testes de conflitos e aceitação | falha remota tratada como erro; alterações remotas concorrentes não são transacionais | Implementada e validada |
| RN-DEC-12 | RF-012, RF-017 | RN-BR-013, RN-BR-016 | quatro cidades e projetos simultâneos; aceitação | uma localidade por projeto conforme MVP | Implementada e validada |
| RN-DEC-13 | RF-012, RF-017; nenhum requisito específico de cidade base | RN-BR-008 | `GET/PUT /organization-settings/base-location`; aceitação | endpoint validado; criação da organização pertence à lacuna atual de Identity | Implementada parcialmente |
| RN-DEC-14 | RF-012, RF-050–053 | RN-BR-008, RN-BR-010–012 | competências/qualificações não obrigatórias e recursos individuais; testes de alternativas | simplificação aprovada; não inventa competências ausentes | Implementada e validada |
| RN-DEC-15 | RF-021, RF-023, RF-040–044 | RN-BR-025–029, RN-BR-043–047 | geração `DRAFT`, edição e aprovação; `PlanningServiceTest`, aceitação | automação assistida validada; sem aplicação automática | Implementada e validada |
| RN-DEC-16 | RF-040–044 | RN-BR-043–047 | comparator determinístico, benchmark e cenário urgente | prazo/prioridade/antecipação demonstrados; ociosidade e deslocamento não possuem métrica independente | Implementada parcialmente |
| RN-DEC-17 | RF-023, RF-043–044, RF-048 | RN-BR-029, RN-BR-048–053 | `RETAIN`, snapshots e replanejamento após mudança cadastral; aceitação | compromissos fixados preservados; auditoria distribuída não é garantida | Implementada e validada |
| RN-DEC-18 | RF-040–044 | RN-BR-043–047 | itens não atendidos, alternativas e aprovação parcial; aceitação | projeto parcial não foi apresentado como concluído; heurística não garante solução global | Implementada e validada |
| RN-DEC-19 | RF-012, RF-028–033 | RN-BR-008, RN-BR-033–038 | base, localizações excepcionais, transporte e pendências; aceitação | trajetória de três ou mais cidades não foi coberta integralmente | Implementada parcialmente |
| RN-DEC-20 | RF-021, RF-023, RF-043–044, RF-048 | RN-BR-048–053, RN-BR-057 | aprovação integral/seletiva, obsolescência e duplicidade; `RemoteClientTimeoutTest`, aceitação | confirmação local protegida; não há atomicidade distribuída | Implementada e validada |

Os nomes dos testes citados são classes efetivamente existentes no Planning Service; a aceitação REST está reproduzida em `scripts/acceptance_scenario.py`. Os estados distinguem decisão aprovada, implementação presente e evidência experimental disponível.

### Comandos de reprodução

Testes rápidos, sem Testcontainers:

```bash
docker run --rm -v /Users/vitorcoelho/.m2:/root/.m2 \
  -v "$PWD/backend/planning-service":/build -w /build \
  maven:3.9.11-eclipse-temurin-21 \
  mvn -B -Dtest=PlanningServiceTest,RemoteClientTimeoutTest,HealthControllerTest,PlanningServiceBenchmarkTest test
```

Testes completos com Testcontainers devem ser executados no host macOS com Maven/Java disponíveis e Docker Desktop ativo. O runner Maven em container só pode executar esses testes se receber explicitamente uma configuração Docker autorizada; não se deve montar o socket nos containers de aplicação. Para a aceitação integrada, use a reprodução de `docs/ACCEPTANCE_RESULTS.md`.

## Checkpoint de integração HTTP — 2026-12-09

### CORS

O erro original `403 Invalid CORS request` foi reproduzido no Planning Service com `Origin: http://localhost:5173`. A causa foi a ausência de configuração CORS no Planning e a lista incompleta de origens em Team/Project. Após a correção e reconstrução, os preflights com `Access-Control-Request-Method: GET` e `Access-Control-Request-Headers: x-organization-id,content-type` retornaram HTTP 200 em Identity, Team, Project e Planning para `localhost:5173` e `127.0.0.1:5173`, com `Access-Control-Allow-Origin` correspondente.

Requisições reais também foram executadas: GET nos quatro serviços, POST/PUT de Team e Project e POST de alocação no Planning. Todas retornaram HTTP 200 com contexto organizacional. `http://evil.example` permaneceu bloqueado com HTTP 403. Health checks dos quatro serviços retornaram HTTP 200.

### Dados isolados e isolamento organizacional

O checkpoint usou a organização sintética `cccccccc-cccc-4ccc-8ccc-cccccccccccc`, criou e atualizou uma equipe e um projeto e criou uma alocação. As leituras com essa organização retornaram exatamente os registros criados. As mesmas leituras com `dddddddd-dddd-4ddd-8ddd-dddddddddddd` retornaram listas vazias. Nenhum registro existente foi excluído.

Os dados `Snapshot smoke team`, `Snapshot smoke project`, `Equipe Smoke` e `Projeto Smoke` foram encontrados no PostgreSQL, mas não possuem referência no código versionado nem metadado de origem. Sua classificação é apenas inferida por nome, timestamp e organização. A recomendação é manter uma organização exclusiva por execução, prefixar fixtures e registrar provenance em mecanismo futuro, sem misturar validação com a organização operacional padrão.

### Estados de interface

Os testes frontend verificam estados de carregamento, erro e ausência de registros, além de anúncios acessíveis. A validação manual registrou pendências visuais: títulos duplicados, títulos grandes, espaçamento externo incompatível, verde ácido como texto em superfícies claras, fundo cinza predominante e componentes legados de propostas. Esses componentes não foram redesenhados neste checkpoint; os cards de propostas serão substituídos pela timeline.

### Resultado do checkpoint

- Frontend: 2 arquivos, 13 testes aprovados;
- Backend: `HealthControllerTest` aprovado em Identity, Team, Project e Planning, executado em containers Maven 3.9.11/JDK 21;
- Build dos quatro serviços afetados: aprovado pelos Dockerfiles Maven;
- Build React: aprovado;
- `docker compose config`, health checks e `git diff --check`: aprovados.

Este checkpoint não valida a suíte completa de integração Testcontainers nem a consistência distribuída entre bancos. Ele confirma a integração HTTP local e o isolamento organizacional para o cenário executado.

## Etapa 36.4.1 — contrato agregado da timeline

O teste unitário `TimelineServiceTest` cobre intervalo inválido, interseção inclusiva, exclusão de compromissos fora do intervalo, separação entre confirmado e proposta explícita, referências compartilhadas nas visões de equipe/funcionário e transporte pendente sem duração inventada. O agregado utiliza somente os clientes REST existentes e não altera o estado operacional.

Comando reproduzível:

```bash
docker run --rm -v "$PWD/backend/planning-service:/build" -v /Users/vitorcoelho/.m2:/root/.m2 -w /build \
  maven:3.9.11-eclipse-temurin-21 mvn -B test
```

Smoke HTTP:

```bash
curl -sS -H 'X-Organization-Id: cccccccc-cccc-4ccc-8ccc-cccccccccccc' \
  'http://localhost:8084/planning/timeline?from=2027-03-01&to=2027-03-31'
```

A suíte Testcontainers continua dependente de Docker acessível ao processo Maven; quando esse acesso não estiver disponível, isso deve ser reportado separadamente, sem classificar a suíte como aprovada.

Resultado desta etapa: `TimelineServiceTest` 3/3; `PlanningServiceTest` 19/19; `PlanningRepositoryIntegrationTest` 4/4; `RemoteClientTimeoutTest` 1/1; `HealthControllerTest` 1/1; benchmark técnico 1/1. Total do Planning Service: 29 testes aprovados, 0 falhas, 0 erros e 0 ignorados. A integração PostgreSQL usou Testcontainers 1.21.4, PostgreSQL 16 e Flyway v1–v4 reais.

Execução Testcontainers reproduzível no Docker Desktop macOS quando o Maven host não está instalado:

```bash
docker run --rm \
  -e TESTCONTAINERS_RYUK_DISABLED=true \
  -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD/backend/planning-service:/build" \
  -v /Users/vitorcoelho/.m2:/root/.m2 -w /build \
  maven:3.9.11-eclipse-temurin-21 mvn -B test
```

Sem `TESTCONTAINERS_HOST_OVERRIDE`, o runner encontrou o Docker, mas a aplicação de teste não alcançou a porta publicada do PostgreSQL (`Connection ... refused`). Com o override, a suíte passou. Ryuk foi desabilitado somente no runner efêmero para evitar a falha de conexão de retorno observada; a execução termina o PostgreSQL de teste e não altera o PostgreSQL do Compose. Não foram removidos volumes ou containers do ambiente operacional.

O endpoint agregado foi validado por HTTP após reconstrução do Planning Service: preflights para `localhost:5173` e `127.0.0.1:5173` retornaram `200`; leitura confirmada da organização sintética retornou um projeto, uma equipe e uma alocação; proposta explícita retornou `source: PROPOSAL`, versão e itens separados; outra organização retornou listas vazias; intervalo inválido retornou `400`; origem não autorizada retornou `403`. O build React continuou aprovado com 13 testes frontend.

## Motor de calendário — Etapa 36.4.2

Os testes do frontend incluem o módulo puro em `frontend/src/features/planning/timeline/`. `calendar.js` valida datas ISO estritas e implementa comparação, adição/subtração de dias, diferença, duração inclusiva, intervalos, limites de mês/semana/trimestre, fins de semana e data atual com timezone explícito. `periods.js` gera períodos semanais, mensais, trimestrais e personalizados. `geometry.js` calcula posição, largura inclusiva, conversão coordenada/data, interseção, recorte e continuidade. `normalize.js` preserva intervalos e mantém transportes pendentes sem duração ou geometria inventadas.

As fórmulas principais são `x = diferençaEmDias(data, origem) × larguraDoDia` e `largura = duraçãoInclusiva(início, fim) × larguraDoDia`. O recorte visual não altera o intervalo original. Operações aritméticas e geométricas são `O(1)`; geração de dias e períodos é linear na quantidade gerada e usa espaço linear. Não há loop por dia para posicionar cada alocação.

O arquivo `frontend/src/features/planning/timeline/timeline.test.js` cobre datas inválidas, ano bissexto, mudanças de mês/ano, trimestres, intervalos invertidos, interseções, limites exatos, dimensões inválidas, preservação de datas e transportes pendentes. Resultado: 26 testes aprovados no timezone padrão, 26 em `America/Sao_Paulo` e 26 em `America/New_York`. O build de produção passou. Nenhuma dependência foi adicionada e a validação visual continua fora do escopo desta subetapa.

## Timeline visual — Etapa 36.4.3

Foram adicionados testes de comportamento para `TimelineView` e `TimelinePanel`: renderização com o contrato agregado, alocação de um dia, recorte, múltiplas alocações na mesma linha, conflitos explicitamente relacionados, transportes confirmados/pendentes, separação de propostas e distinção entre erro e estado vazio.

Resultado da suíte frontend: 4 arquivos de teste e 32 testes aprovados. O build Vite foi aprovado e a validação HTTP real de `GET /planning/timeline?from=2027-03-01&to=2027-03-31`, com `X-Organization-Id` e origem local, retornou HTTP 200; a resposta observada foi `source: CONFIRMED` com listas vazias para a organização consultada. `git diff --check` foi aprovado.

A validação em navegador real e nas quatro resoluções de desktop não foi executada neste ambiente. Deve ser feita manualmente com `npm run dev -- --host 127.0.0.1` e os serviços Docker ativos, verificando sticky, rolagem, alinhamento e contraste. A ausência de benchmark específico do endpoint e as limitações de paginação e chamadas remotas continuam pendentes.

## Refinamento operacional — Etapa 36.4.3.2

Foram adicionados testes para calendário sem registros, altura mínima, controles independentes de densidade/zoom, restauração, redimensionamento de coluna por teclado, localização e preservação de datas. A `PlanningPage` também é testada com respostas paginadas reais em formato de contrato para projetos, equipes e funcionários, incluindo troca de tipo de recurso, nomes exibidos e envio dos UUIDs selecionados na criação.

Resultado atual: 5 arquivos de teste e 38 testes aprovados; build de produção aprovado; `git diff --check` aprovado. A validação automática não comprova sticky ou dimensões reais de CSS. A validação manual deve usar:

```bash
cd frontend
npm run dev -- --host 127.0.0.1
```

Com os serviços ativos, verificar as resoluções 1920×1080, 1440×900, 1366×768 e 1024×768, além de zoom, largura da coluna, Hoje, Localizar compromisso, menu Criar, Modal e rolagem após atualização.

## Visões integradas — Etapa 36.4.4

Foram adicionados testes para a visão padrão Projetos, alternância entre as três perspectivas, reutilização da resposta agregada sem nova requisição, preservação da alocação coletiva em equipe/funcionário sem duplicação, identidade de projeto e estados vazios.

Resultado: 5 arquivos de teste e 40 testes aprovados; build de produção aprovado; smoke HTTP de `GET /planning/timeline` retornou HTTP 200 com dados da organização local; `git diff --check` aprovado. A suíte usa fixtures somente nos testes e a aplicação operacional continua consumindo APIs reais.

Limitações verificadas: o contrato não associa transportes diretamente a projetos, então eles são apresentados como faixa geral na visão Projetos; indisponibilidades de equipes não são inventadas; funcionários fora do conjunto retornado pelo agregado não podem ser localizados sem nova consulta. A validação de sticky, overflow e alinhamento entre visões ainda requer navegador real.

## Refinamentos de interface — Etapa 36.4.4.1

Foram adicionados testes de regressão para marca da sidebar nos estados expandido/compacto, botão Criar sem seta, fechamento do menu por clique externo e Escape, fechamento temporizado por saída do mouse, cancelamento ao retornar e preservação do fluxo de criação.

Resultado: 5 arquivos de teste e 42 testes aprovados; build de produção aprovado; `git diff --check` aprovado. A validação de alinhamento visual, rolagem e transições CSS ainda depende de navegador real e não foi declarada como concluída.

## Impacto da Etapa 37.0 na estratégia de testes

Os testes de propostas, aprovação e `fixed` permanecem preservados como cobertura de compatibilidade histórica até a migração. Eles não devem ser interpretados como evidência de que o fluxo R01–R22 está implementado. Na migração, devem ser adaptados testes de conflito para distinguir erro estrutural de conflito operacional persistível e adicionados cenários de auto-save, idempotência, revisão obsoleta, retry, falha parcial entre microsserviços, operações coletivas e recuperação. A classificação detalhada de preservar/adaptar/substituir/descontinuar está em `docs/MIGRATION_PLAN.md`.

## Etapa 37.1 — evidências da fundação de operações

Foi adicionada `PlanningOperationRepositoryIntegrationTest` com PostgreSQL 16 real via Testcontainers. Os 5 cenários cobrem persistência/replay, fingerprint incompatível, transições inválidas, concorrência, rollback sem efeito, isolamento e consulta HTTP do estado. A execução conjunta com `PlanningRepositoryIntegrationTest` resultou em 8 testes aprovados, 0 falhas e 0 erros; Flyway aplicou V1–V5 em banco isolado.

O runner reproduzível foi:

```bash
docker run --rm \
  -e TESTCONTAINERS_RYUK_DISABLED=true \
  -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD/backend/planning-service:/build" \
  -v "$HOME/.m2:/root/.m2" -w /build \
  maven:3.9.11-eclipse-temurin-21 \
  mvn -B -Dtest=PlanningOperationRepositoryIntegrationTest,PlanningRepositoryIntegrationTest test
```

Ryuk foi desabilitado somente no runner efêmero, conforme a estratégia documentada anteriormente; não foram removidos containers/volumes do Compose operacional. O teste não demonstra Saga nem atomicidade distribuída.

### Etapa 37.2 — edição direta

A classe `PlanningOperationRepositoryIntegrationTest` possui 8 testes aprovados com PostgreSQL 16/Testcontainers. A cobertura adicional verifica persistência de sobreposição como diagnóstico, replay idempotente sem duplicação, consulta e isolamento dos diagnósticos, rejeição de revisão obsoleta e transporte pendente até duração manual. A migration isolada aplica V1–V6.

Resultado da suíte direcionada: 8 testes, 0 falhas e 0 erros. A suíte Planning completa teve 37 testes aprovados. O resultado não demonstra coordenação distribuída nem completude acima dos limites atuais dos clientes remotos.

### Etapa 37.2.1 — paginação, completude e reconciliação

Os clientes paginados usam no máximo 100 registros por requisição e percorrem `page=0..totalPages-1`. O resultado só é aceito quando sequência, tamanho, totais, organização e identificadores únicos são consistentes. Falha em qualquer página, duplicidade ou metadado inconsistente causa erro explícito.

`RemotePaginationTest` cobre 101/250 registros, conjunto vazio, página curta, duplicidade, metadados incompletos, falha na segunda página e isolamento organizacional. O cenário de benchmark mede localmente 40, 100 e 250 registros, quantidade de páginas/chamadas, tempo e completude; os valores devem ser registrados como medições experimentais, não como metas.

Medição executada no runner Maven/Testcontainers: 40 registros, 1 página e 1 chamada em 70 ms; 100 registros, 1 página e 1 chamada em 47 ms; 250 registros, 3 páginas e 3 chamadas em 134 ms. O cenário usa servidor HTTP local sintético, não representa latência de rede ou produção.

Edições e exclusões reconciliam compromissos relacionados. Falhas remotas após a validação estrutural produzem estado explícito `INCOMPLETE`/`OPERATIONAL_EVALUATION_INCOMPLETE`; falhas estruturais continuam revertendo a transação. Memberships e indisponibilidades permanecem sem paginação por limitação contratual.

Ainda não há versionamento explícito de projetos, Saga entre bancos, contratos batch para memberships/indisponibilidades ou reconciliação distribuída de alterações originadas em Team/Project.

## Etapa 37.3 — Saga e versionamento

Project Service: 6 testes aprovados, incluindo migration V3, replay da criação com a mesma chave, atualização com `If-Match` e rejeição de revisão obsoleta. Planning Service: compilação limpa aprovada e suíte existente com 44 testes aprovados.

Ainda não foi executado um teste distribuído com Project Service e Planning Service reais, nem uma matriz completa de interrupções durante cada passo da Saga. Portanto, a atomicidade distribuída, a recuperação após reinicialização, retry com backoff e compensação sob concorrência permanecem não validadas experimentalmente. O contrato implementado tenta compensação lógica, mas não deve ser classificado como garantia distribuída completa.
## Etapa 37.3.1 — testes do executor persistente

Runner reproduzível:

```bash
docker run --rm \
  -e TESTCONTAINERS_RYUK_DISABLED=true \
  -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD/backend/planning-service:/build" \
  -v "$HOME/.m2:/root/.m2" -w /build \
  maven:3.9.11-eclipse-temurin-21 mvn -B test
```

Os testes de PostgreSQL aplicam V1–V7 em banco efêmero e cobrem persistência da intenção, lease, reivindicação única, rejeição de proprietário obsoleto, replay e transações existentes. `SagaRetryPolicyTest` verifica backoff, limite e jitter sem `sleep`.

Resultado desta etapa: Planning Service, 47 testes executados, 47 aprovados, 0 falhas, 0 erros e 0 ignorados; build Maven aprovado. Os cenários distribuídos de resposta perdida, reinicialização entre serviços, compensação interrompida e múltiplas instâncias reais ainda não foram executados. Portanto, a recuperação persistente foi implementada e validada localmente com PostgreSQL, mas a garantia distribuída permanece não validada experimentalmente.

### Conclusão obrigatória da Etapa 37.3.1 — execução distribuída real

Foi criado o ambiente isolado `tests/distributed/docker-compose.saga.yml`, com o projeto Compose `teamflow-saga`, PostgreSQL próprio e portas `15432` (PostgreSQL), `18082` (Team), `18083` (Project) e `18084` (Planning). A organização sintética utilizada foi `77777777-7777-7777-7777-777777777777`; nenhum volume operacional foi removido. O runner é `tests/distributed/run-saga-acceptance.sh` e os resultados ficam em `tests/distributed/results/`.

Comandos executados:

```bash
docker info
docker compose version
docker compose ps
docker compose config --quiet
POSTGRES_PORT=15432 TEAM_SERVICE_PORT=18082 PROJECT_SERVICE_PORT=18083 PLANNING_SERVICE_PORT=18084 \
  docker compose -p teamflow-saga -f docker-compose.yml -f tests/distributed/docker-compose.saga.yml \
  build planning-service
bash tests/distributed/run-saga-acceptance.sh
```

O build isolado do Planning Service passou. A suíte completa do Planning executou 48 testes, com 48 aprovados, 0 falhas, 0 erros e 0 ignorados; a classe direcionada à recuperação da compensação executou 10/10. Os testes aplicaram Flyway V1–V7 em PostgreSQL real. Durante o encerramento foram observados avisos de conexão Hikari fechada e atraso do fork do Surefire; o processo terminou com `BUILD SUCCESS`. Ryuk permaneceu desabilitado apenas no runner efêmero.

Resultados distribuídos observados:

| Cenário | Resultado | Evidência principal |
|---|---|---|
| A — criação normal | APROVADO | Projeto `78aa602d-b825-4067-8431-2e881239b378`, operação `e87b9a48-00a3-4ce5-bfad-294edbf41a23` `COMPLETED`, 2 participações persistidas. |
| B — resposta remota perdida | BLOQUEADO | Não existe proxy ou ponto de falha determinístico no ambiente para descartar somente a resposta após o commit remoto. |
| C — reinicialização entre gravação remota e progresso local | BLOQUEADO | `docker kill` não identifica com segurança a janela entre os dois efeitos; falta hook exclusivo de teste. |
| D — Project Service indisponível | APROVADO | POST inicial retornou `202 WAITING_RETRY`; após reinício do Project Service, a operação `3b3ef94f-0baa-4198-870b-391ca80ed063` terminou `COMPLETED`, `attemptCount=6`, sem duplicação. |
| E — falha definitiva e compensação | APROVADO | Operação `4ef53fb3-1c53-45cf-b7cb-15252304b62f` terminou `COMPENSATED`; projeto `c75bc0be-e6b0-4255-8a8b-fdd759c4cc7c` permaneceu como exclusão lógica e sem alocações. |
| F — interrupção durante compensação | BLOQUEADO | Não existe hook de teste determinístico durante `COMPENSATE_PROJECT`. |
| G — duas instâncias reais | BLOQUEADO | O Compose isolado atual não declara uma segunda instância real do Planning Service para o executor. |
| H — conflitos operacionais | APROVADO | Projeto `d0cd33e9-e836-410a-8123-467a05a24e13`, operação `ececad19-4ff1-4598-8ad6-349413f56a34` `COMPLETED`, 2 participações e `SAVED_WITH_CONFLICTS`, sem compensação. |
| I — compensação insegura por revisão posterior | BLOQUEADO | Falta injeção de concorrência em janela determinística durante a compensação. |

Também foi validada a consulta pelo `operationId` e pela mesma `Idempotency-Key`, retornando a mesma operação e o mesmo projeto; a repetição não criou novo efeito. A consulta da operação com organização diferente retornou `404 NOT_FOUND`. O arquivo `operations.ndjson` contém as quatro execuções e os cinco bloqueios explícitos.

Durante uma execução distribuída anterior, foi observado um defeito real: o Project Service já havia concluído a exclusão lógica compensatória, mas o Planning Service permanecera em `RECOVERY_REQUIRED` após perder a resposta. A correção restringe a reivindicação de `RECOVERY_REQUIRED` ao passo `COMPENSATE_PROJECT` e repete a compensação com a mesma chave idempotente. A regressão PostgreSQL `reclaimsRecoveryRequiredCompensationForIdempotentReplay` foi aprovada; não foi feita uma nova simulação artificial de perda de resposta para declarar B ou F aprovados.

A etapa não pode ser classificada como integralmente concluída: B, C, F, G e I permanecem bloqueados por ausência de mecanismos de falha controlada necessários para demonstrar as janelas distribuídas. Isso não é substituído por mocks nem por testes transacionais locais.

### Conclusão da validação distribuída — execução 1796947992

Os bloqueadores de infraestrutura foram resolvidos exclusivamente no ambiente de teste. `tests/distributed/proxy/` contém um proxy Python de biblioteca padrão que encaminha para o Project Service real, preserva `Idempotency-Key`, `X-Organization-Id` e `If-Match`, retém/descarta/libera respostas e registra eventos. O proxy também interpreta `Transfer-Encoding: chunked`, correção necessária para que o corpo enviado pelo `RestClient` não chegasse vazio ao Project Service.

O Compose isolado executa duas instâncias reais do Planning Service (`planning-a` e `planning-b`) contra o mesmo PostgreSQL do Planning, além de Project e Team reais. O runner é `tests/distributed/run-saga-acceptance.sh`; os resultados ficam em `tests/distributed/results/`. A sincronização usa eventos do proxy, estado persistido, banco remoto e leases; somente a expiração deliberada do lease em G usa espera fixa.

Comando reproduzível:

```bash
docker info
docker compose version
docker compose ps
docker compose config --quiet
docker compose -p teamflow-saga -f docker-compose.yml -f tests/distributed/docker-compose.saga.yml build planning-service project-proxy
bash tests/distributed/run-saga-acceptance.sh
```

| Cenário | Resultado | Evidência observada |
|---|---|---|
| A — criação normal | APROVADO | Operação `13d6c400-d7c5-4469-b9f8-314a51949833` `COMPLETED`; projeto `8eae0663-3451-40aa-ac57-7d4b22526efc`; 2 participações. |
| B — resposta remota perdida | APROVADO | Operação `1cc67b78-4e9f-4c24-bad2-03ebf67dbef9` `COMPLETED`, `attemptCount=2`; `response_dropped` após HTTP 200 remoto e replay com a mesma chave; projeto único `5eec27e6-95a7-4d4e-a193-8e0e22add044`. |
| C — reinicialização após gravação remota | APROVADO | Operação `b2e4c000-eff7-4106-8691-f39fef771f97` `COMPLETED`, `attemptCount=2`; `response_held`, `SIGKILL`, reinício com o mesmo banco e replay; projeto único `08cbc44f-f16b-4457-a392-c4c8c6b0b7b5`. |
| D — indisponibilidade temporária | APROVADO | Operação `4ba29387-a931-4d72-a588-3144d06a69ca` `COMPLETED`, `attemptCount=5`; 4 falhas de encaminhamento e recuperação após o Project retornar. |
| E — falha definitiva e compensação | APROVADO | Operação `591549a1-c45d-4432-856e-e275305c6c43` `COMPENSATED`; projeto `4c1a05e9-093b-4e28-a991-564c5f0055b2` com exclusão lógica e sem exclusão física. |
| F — interrupção durante compensação | APROVADO | Operação `39ec8d6f-061a-404f-aab6-b5386c3fdf3f` `COMPENSATED`, `attemptCount=2`; DELETE remoto HTTP 200 retido, `planning-a` encerrado abruptamente e compensação retomada com a mesma chave. |
| G — disputa entre instâncias | APROVADO | Operação `5cc8d5af-2a99-4861-8a2d-1677470d9104` `COMPLETED`, `attemptCount=2`; A/B executaram o mesmo fluxo, o lease expirou e o segundo POST idempotente reutilizou o projeto `6ff0ec8b-1865-4f99-b101-7f8dc4b1e898`. |
| H — conflitos operacionais | APROVADO | Operação `aafc5a62-1e33-4ece-b4bd-822a857d8884` `COMPLETED`; 2 participações e conflito persistido sem compensação. |
| I — compensação obsoleta | APROVADO | Operação `beea6331-73f8-48d6-93cf-f200911a743f` `RECOVERY_REQUIRED`; atualização legítima elevou a revisão 0→1 e a compensação recebeu HTTP 409 `STALE_PROJECT_REVISION`, preservando o projeto. |

I é aprovado como comportamento seguro de concorrência; `RECOVERY_REQUIRED` não representa conclusão da compensação. A consulta do cenário A por `operationId` e por `Idempotency-Key` retornou HTTP 200 na organização de teste e HTTP 404 com `88888888-8888-8888-8888-888888888888`. Os quatro health checks isolados retornaram HTTP 200.

#### Defeitos encontrados e corrigidos

Além do parser chunked do proxy, foi corrigida a classificação de `409 STALE_PROJECT_REVISION` em `RemoteRevisionConflictException`, impedindo retry automático de compensação insegura. A suíte completa revelou ainda que `error_code <> 'COMPENSATION_STALE_REVISION'` excluía `NULL` pela semântica SQL e impedia replay normal. As consultas passaram a usar `IS DISTINCT FROM`; o teste de regressão foi aprovado.

Resultados finais: Planning 49/49, Project 6/6, Team 5/5, Identity 1/1, frontend 42/42 e build Vite aprovado. Compose operacional/isolado e `git diff --check` foram validados; o build Docker de Planning e do proxy passou. Os avisos Hikari/Surefire ocorreram no encerramento do runner Testcontainers, sem falha funcional. O `Terminated: 15` do cenário I é a interrupção deliberada do curl de teste.

Limitações restantes: não há atomicidade distribuída XA/2PC, autenticação definitiva ou proteção contra alterações externas fora da Saga. A Etapa 37.3.2 não foi iniciada.

Correção histórica: a frase imediatamente anterior pertence ao registro da validação da 37.3.1. Após a execução da 37.3.2, o estado vigente é o descrito na seção seguinte: operações J–R e regressão A–I aprovadas. A frase não significa que a 37.3.2 permaneça pendente.

## Aceitação distribuída da Etapa 37.3.2

Comando reproduzível: `python3 tests/distributed/run-coordinated-acceptance.py`. O runner usa Python padrão, Compose `teamflow-saga`, proxy exclusivo de teste, Project/Team reais, Planning A/B e PostgreSQL isolado.

Execução J–R `1796953218`: J movimentação, K redimensionamento, L localidade, M exclusão lógica, N restauração, O resposta perdida, P reinicialização, Q concorrência e R compensação obsoleta — todos APROVADOS. Regressão A–I `1796953236`: todos APROVADOS. Evidências estão em `tests/distributed/results/`.

Frontend: 42/42 testes e build Vite aprovados. Builds Docker dos quatro serviços aprovados. `docker compose ... config --quiet` e `git diff --check` aprovados. Testes Maven em containers não puderam iniciar Testcontainers porque o socket Docker não é montado: Identity 1/1 unitário aprovado; Team 2/3 aprovados e 1 erro de ambiente; Project 2/3 aprovados e 1 erro de ambiente; Planning 34/36 aprovados e 2 erros de ambiente. A aceitação distribuída via Compose real foi executada separadamente.

Nota da execução complementar: com o socket Docker montado e `TESTCONTAINERS_RYUK_DISABLED=true`, o Testcontainers criou os PostgreSQL, mas os testes não alcançaram as portas efêmeras publicadas no host Docker Desktop (`172.17.0.1:<porta> refused`). O Planning executou 49 testes, com 34 verificações não-Testcontainers aprovadas e 15 erros ambientais; Team e Project também tiveram erros exclusivamente nas classes de integração PostgreSQL. Isso permanece uma limitação de ambiente, não uma aprovação da suíte Testcontainers.

Atualização final: a configuração correta foi executada com `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`. Nessa execução, Identity 1/1, Team 5/5, Project 6/6 e Planning 49/49 passaram. A limitação anterior fica registrada como diagnóstico histórico; não deve ser usada como resultado final.

O cenário integrado final está em `tests/distributed/run-operational-acceptance.py`, run `1796995639`. Ele comprovou inclusão, substituição e remoção de participações, além de 40 funcionários, 8 equipes, 12 projetos, transportes e operações coordenadas. O benchmark real do agregado teve cinco amostras, média de 348,43 ms, payload de 84.784 bytes, 60 projetos, 40 equipes, 120 funcionários, 40 alocações, 10 transportes e 6 issues no banco sintético isolado. A–R foram reexecutados e aprovados; a regressão A–I usou paginação completa do helper de fixtures, evitando truncamento quando o banco de testes acumulou mais de 100 projetos.

## Etapa 37.4 — frontend operacional

`cd frontend && npm test -- --run` passou com 6 arquivos e 45 testes; `npm run build` passou. A cobertura inclui criação unificada, projeto sem recursos, recursos reais, `INHERITED`, ausência de propostas/fixed, idempotência, polling de `202` e cancelamento do polling.

Para validação manual: `docker compose up --build` na raiz e abrir `http://localhost:5173`. Verificar Planejamento e Projetos em 1920×1080, 1440×900, 1366×768 e 1024×768: criar sem recursos, múltiplas equipes, funcionário individual, editar, excluir logicamente, observar estados pendentes e confirmar atualização da timeline. A validação visual em navegador não foi executada neste ambiente.

## Etapa 37.5 — cobertura da timeline hierárquica

A suíte frontend cobre barra principal por projeto, projeto sem recursos, estado recolhido, expansão/recolhimento, menu contextual, Escape, associação de conflitos e preservação do fallback para fixtures sem datas cadastrais. O fallback existe apenas para respostas antigas/incompletas; o contrato atual fornece as datas cadastrais do projeto. Sticky, clipping, portal e rolagem exigem validação em navegador real; jsdom comprova semântica, interação e transformação dos dados.

### Navegação contextual e restauração — 2026-12-16

Foram adicionadas regressões para:

- abertura direta de projetos, equipes e funcionários por `entityId` no hash;
- navegação contextual da timeline com `Abrir em Projetos`, incluindo identificador e contexto serializado;
- restauração de período, visão, densidade, zoom e projetos expandidos ao retornar ao Planejamento;
- preservação do mecanismo hash-based usado pelo navegador para voltar e avançar;
- tratamento de entidade inexistente por estado de erro da interface.

O contexto de rolagem horizontal e vertical é capturado da região real da timeline e reaplicado após o carregamento do agregado. A validação automatizada não comprova dimensões físicas ou posição renderizada em navegador; essa parte continua dependente de validação visual manual.

### Aceitação final da Etapa 37.4

Executado com Docker socket montado e `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`: Identity 1/1, Team 5/5, Project 6/6 e Planning 50/50, todos sem erro ou falha. O frontend passou 53/53 testes e `npm run build`. `docker compose config --quiet`, build Docker relevante e `git diff --check` também foram executados com sucesso.

Os cenários distribuídos A–I foram executados por `tests/distributed/run-saga-acceptance.sh`; J–R por `tests/distributed/run-coordinated-acceptance.py`. Ambos utilizaram Project/Team/Planning reais, PostgreSQL isolado, proxy de falhas e duas instâncias do Planning. Todos foram registrados como APROVADO em `tests/distributed/results/operations.ndjson` e `coordinated-1797358382.ndjson`.

O cenário I/R terminou em `RECOVERY_REQUIRED` por revisão obsoleta, preservando a alteração posterior; isso é o resultado esperado, não uma falha. Durante o teardown do Testcontainers foram observados avisos de validação de conexões Hikari fechadas e espera do Surefire; os relatórios finais permaneceram verdes. A validação visual manual foi confirmada pelo usuário nesta etapa.

Reexecução de encerramento em 16/12/2026: A–I aprovados no run `1797440245` e J–R aprovados no run `1797440299`. O preflight CORS autorizou `If-Match` para `http://localhost:5173` e rejeitou `http://evil.example` com HTTP 403. A consulta real de timeline não encontrou alocações incompletas de `periodMode`.

### Etapa 37.6 — toolbar e navegação temporal

Os testes frontend cobrem:

- escalas Semana, Mês, Trimestre e intervalo personalizado;
- navegação para o período anterior e seguinte, incluindo mudança de mês;
- preservação do período consultado ao alternar escalas;
- rejeição visual de intervalo personalizado invertido sem chamada inválida;
- busca e filtros locais sem nova requisição ao backend;
- continuidade das funções existentes de visão, localização do compromisso, densidade, zoom e restauração.

Resultado desta implementação: `cd frontend && npm test -- --run` — 7 arquivos e 66 testes aprovados; `npm run build` — aprovado; `git diff --check` — aprovado.

Limitações: os testes em jsdom não comprovam a geometria física do cabeçalho sticky, a sincronização visual entre calendário e coluna fixa, nem o comportamento de rolagem em larguras reais. A validação visual da toolbar em navegador real deve confirmar esses pontos nas densidades compacta, equilibrada e espaçosa e nas visões de Projetos, Equipes e Funcionários. A Etapa 37.7 não foi iniciada.

### Refinamentos de usabilidade da Etapa 37.6

Foram adicionadas regressões para o cabeçalho mensal em intervalo trimestral atravessando dezembro/janeiro, incluindo o agrupamento por quantidade real de dias, e para intervalo personalizado atravessando fevereiro/março de ano bissexto. A escala de visualização não altera o agrupamento mensal do cabeçalho.

Também foi validada a estrutura CSS da toolbar com quebra por grupos, `min-width: 0`, preservação dos grupos funcionais e ausência de overflow horizontal próprio.

## Etapa 37.8 — transportes e conexões visuais

Regressões adicionadas ao frontend cobrem transporte pendente sem duração inventada, menu contextual, confirmação de edição, transporte confirmado com snap e persistência somente no fim do gesto, resize, cancelamento, conexões por associação explícita e ausência de conexão inferida. A API também é testada com revisão, contexto de projeto e corpo de exclusão.

Resultados reais desta etapa:

- `cd frontend && npm test -- --run`: 7 arquivos, **77/77 testes aprovados**.
- `cd frontend && npm run build`: build Vite aprovado.
- Planning Service em `maven:3.9.11-eclipse-temurin-21`, com socket Docker e `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`: **50 testes, 0 falhas, 0 erros**; Flyway aplicou oito migrations, incluindo V8.
- `git diff --check`: executado ao final da implementação.

Não houve validação visual/física em navegador real nesta sessão. Portanto, clipping, sticky, alinhamento de conexões durante scroll/zoom, auto-scroll e comportamento em resoluções reais continuam pendentes de roteiro manual. Não foram executados smoke REST ou rebuild Docker final após a implementação desta etapa.

Resultado: `cd frontend && npm test -- --run` — 7 arquivos e 68 testes aprovados; `npm run build` e `git diff --check` devem ser executados novamente após qualquer alteração subsequente. A validação visual deve ser feita em 1920×1080, 1440×900, 1366×768 e 1024×768, com sidebar expandida e compacta.

### Etapa 37.7 — interação e persistência

Foram adicionados testes para:

- distinção entre clique/menu e arraste;
- movimento de projeto com snap diário e preservação da duração;
- resize pela extremidade direita e duração mínima;
- seleção Shift + Cmd/Ctrl na mesma linha;
- movimento coletivo de participações sem duplicação;
- cancelamento da prévia por Escape;
- envio de revisão e `Idempotency-Key` nos clientes de projeto e participação.

Resultado atual: `cd frontend && npm test -- --run` — 7 arquivos e 73 testes aprovados; `npm run build` — aprovado; `git diff --check` — aprovado.

Limitações reais: jsdom não comprova a precisão física do auto-scroll, handles, clipping, sticky, zoom ou interação com sidebar em resoluções reais. O host não possui `mvn`; a suíte do Planning Service foi executada no container `maven:3.9.11-eclipse-temurin-21` com socket Docker e `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`, resultando em 50 testes aprovados, 0 falhas e 0 erros. Operações coletivas não possuem endpoint atômico: são sequenciais, com possibilidade de sucesso parcial e recarga para reconciliação. A validação manual de escrita pela interface em navegador real permanece pendente.

### Refinamentos da Etapa 37.8

Foram adicionados testes para criação apenas com nome, período inclusivo automático, datas parciais, handles ocultos até seleção, ícones de participação e conexões condicionadas à expansão/visibilidade. Resultado atual: frontend 8 arquivos e 84 testes aprovados; Project Service 8/8; Planning Service 50/50 com Testcontainers; build Vite, builds Docker, Compose e smoke de saúde aprovados. A validação física em navegador real continua necessária. Não há endpoint para validar atomicidade coletiva ou reavaliação automática de transportes; essas limitações não são mascaradas como cobertura funcional.
