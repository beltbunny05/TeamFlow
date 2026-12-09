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

## Matriz de rastreabilidade RN-DEC-01 a RN-DEC-20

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

### Comandos de reprodução

Testes rápidos, sem Testcontainers:

```bash
docker run --rm -v /Users/vitorcoelho/.m2:/root/.m2 \
  -v "$PWD/backend/planning-service":/build -w /build \
  maven:3.9.11-eclipse-temurin-21 \
  mvn -B -Dtest=PlanningServiceTest,RemoteClientTimeoutTest,HealthControllerTest,PlanningServiceBenchmarkTest test
```

Testes completos com Testcontainers devem ser executados no host macOS com Maven/Java disponíveis e Docker Desktop ativo. O runner Maven em container só pode executar esses testes se receber explicitamente uma configuração Docker autorizada; não se deve montar o socket nos containers de aplicação. Para a aceitação integrada, use a reprodução de `docs/ACCEPTANCE_RESULTS.md`.
