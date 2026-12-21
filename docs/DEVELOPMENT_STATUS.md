# TeamFlow — Development Status

**Data de referência:** 2026-11-25
**Escopo:** MVP incremental  
**Status:** Núcleo operacional e algoritmo heurístico do MVP implementados; endurecimento de produção permanece fora do escopo

## 1. Objetivo e visão

O TeamFlow é uma plataforma web SaaS B2B para organizar a participação de equipes e funcionários em projetos simultâneos, considerando projetos, localidades, durações informadas e, futuramente, alocações, deslocamentos e conflitos de planejamento.

A direção de produto agora exige considerar funcionários individualmente. O cadastro, a disponibilidade, os vínculos com equipes, a alocação individual e os deslocamentos individuais ainda não foram implementados e permanecem dependentes de decisões de negócio detalhadas. O gestor permanece responsável pelas decisões de planejamento.

## 2. Arquitetura aprovada

O backend utiliza quatro microsserviços independentes:

- Identity Service: usuários, autenticação e organizações.
- Team Service: equipes, composição agregada, competências, qualificações e disponibilidade cadastrada.
- Project Service: projetos, serviços e localidades.
- Planning Service: alocações, transporte, conflitos e planejamento.

Os serviços possuem bancos lógicos separados no PostgreSQL e não acessam diretamente as tabelas uns dos outros. A comunicação REST é síncrona nesta etapa. Não há mensageria nem Micro Frontends implementados.

## 3. Stack tecnológica

- Frontend: React, JavaScript e CSS.
- Backend: Java, Spring Boot e APIs REST.
- Persistência: PostgreSQL.
- Execução local: Docker e Docker Compose.
- Migrações dos serviços funcionais: Flyway.

TypeScript não faz parte da implementação.

## 4. Estado da infraestrutura

Verificado com Docker Compose:

- PostgreSQL está executando com persistência local.
- `identity_db`, `team_db`, `project_db` e `planning_db` existem e são acessíveis.
- Os quatro serviços backend e o frontend possuem containers independentes.
- Os containers estavam saudáveis na última execução de `docker compose ps`.
- O Project Service aplica a migração Flyway `V1__create_projects.sql` e cria a tabela `projects`.
- O Team Service aplica sua migração `V1__create_teams.sql` e possui a tabela `teams`.
- O frontend é servido em `http://localhost:5173`.
- O Team Service é exposto em `http://localhost:8082`.
- O Project Service é exposto em `http://localhost:8083`.

O contexto de organização usado localmente é temporário e enviado pelo cabeçalho `X-Organization-Id`. Isso não representa autenticação ou segurança de produção.

## 5. Estado do Identity Service

O serviço está presente no ambiente Docker Compose e possui health check funcional em `/health`.

Autenticação real, autorização e gestão completa de organizações ainda não foram implementadas.

## 6. Estado do Team Service

Implementado:

- Cadastro de equipes.
- Listagem paginada.
- Consulta individual.
- Edição.
- `organization_id` em todas as operações.
- Composição agregada por funções e quantidades.
- Competências, qualificações, disponibilidade e situação como dados cadastráveis.
- Validação e tratamento padronizado de erros.
- Persistência PostgreSQL com migração Flyway.
- CORS local para integração com o frontend.
- Funcionários individuais com função principal, situação e localização inicial opcional.
- Listagem paginada, consulta, edição e inativação lógica de funcionários.
- Memberships de funcionários em múltiplas equipes com função específica por vínculo.
- Consulta dos vínculos por funcionário e por equipe.
- Cadastro e consulta de indisponibilidades individuais.

Ainda não participam da disponibilidade derivada: indisponibilidades, composição coletiva, alocações e deslocamentos do Planning Service.

## 7. Estado do Project Service

Implementado e testado nesta sessão:

- Cadastro de projetos.
- Listagem paginada.
- Consulta individual.
- Edição.
- Identificação, cliente e descrição.
- Datas previstas de início e término como campos independentes.
- Duração estimada informada manualmente, sem cálculo automático.
- Competências e qualificações necessárias.
- Localidades agregadas vinculadas ao projeto.
- Serviços agregados vinculados ao projeto.
- Dias de serviço e duração estimada informados manualmente por serviço.
- `organization_id` em todas as operações.
- Validação e tratamento padronizado de erros.
- Persistência PostgreSQL com migração Flyway.
- CORS local para integração com o frontend.
- Prioridade `LOW`, `NORMAL`, `HIGH` ou `CRITICAL`.
- Continuidade de execução.
- Quantidade desejada opcional.

O campo legado de localidades foi preservado para transição segura. Projetos novos devem usar uma única localidade; registros antigos com múltiplas localidades não são reduzidos arbitrariamente. Serviços continuam sendo informações auxiliares.

## 8. Estado do Planning Service

Implementado o primeiro núcleo persistente:

- alocações de equipes e funcionários, inclusive períodos inclusivos e filtros;
- fixação/liberação e cancelamento lógico de alocações;
- transportes individuais/coletivos com duração manual opcional, chegada e situação `PENDING`/`CONFIRMED`;
- conflitos iniciais de sobreposição e transporte pendente;
- propostas versionadas em estado `DRAFT` e aprovação integral;
- tratamento padronizado de validação e falhas de requisição;
- Flyway e banco próprio do serviço.

O serviço ainda não consulta Team/Project por REST, não executa a heurística completa, não deriva disponibilidade integral e não implementa aprovação seletiva/replanejamento detalhado.

## 9. Estado do frontend

O frontend React existente foi evoluído, sem criar uma aplicação separada:

- Navegação entre Equipes e Projetos.
- Listagem, cadastro, edição e detalhes de equipes.
- Listagem, cadastro, edição e detalhes de projetos.
- Cadastro de localidades e serviços dentro do formulário de projeto.
- Estados de carregamento, lista vazia e erros.
- Consumo das APIs REST usando o contexto temporário de organização.
- Interface com navegação lateral e área central de trabalho, preparada para receber futuramente uma visão operacional centralizada.
- Módulo simples de Funcionários com cadastro/edição/listagem.
- Módulo simples de Planejamento com consulta de alocações/transportes e geração de proposta.

Dashboard, calendário de planejamento, alocações, transportes e conflitos ainda não estão disponíveis.

## 10. Funcionalidades concluídas e testadas

Comandos e verificações realizados:

- `npm run build` no frontend: aprovado.
- Testes unitários do Team Service em container Maven: 2 testes, 0 falhas, 0 erros.
- Testes unitários do Project Service em container Maven: 2 testes, 0 falhas, 0 erros.
- Testes do Planning Service em container Maven: 3 testes, 0 falhas, 0 erros.
- Integrações Testcontainers Team/Project: tentadas, mas não concluídas porque o container Maven não alcançou a porta publicada do PostgreSQL de teste; não classificadas como aprovadas.
- Build Docker do Team Service: aprovado.
- Build Docker do Project Service: aprovado.
- Build Docker do Planning Service: aprovado.
- Build Docker do frontend: aprovado.
- `docker compose config --quiet`: aprovado.
- `docker compose up -d`: executado com containers saudáveis.
- Health checks dos serviços: aprovados para Identity, Team, Project e Planning.
- CRUD real do Team Service: criação, listagem, consulta, edição e isolamento organizacional verificados.
- CRUD real do Project Service: criação, listagem, consulta, edição e isolamento organizacional verificados.
- Migrações V2 de Team/Project e V1/V2 de Planning aplicadas no PostgreSQL.
- Smoke REST: funcionário, projeto, alocação fixa, conflito bloqueante, transporte pendente, proposta DRAFT e aprovação integral.

## 11. Limitações conhecidas

- Não há autenticação real nem autorização de produção; `X-Organization-Id` é apenas contexto de desenvolvimento.
- O Planning Service ainda não consulta Team Service e Project Service por REST e, portanto, não valida referências remotas nem compõe disponibilidade completa.
- A geração de propostas ainda é um esqueleto persistente: não materializa alocações heurísticas nem alternativas por projeto.
- Transporte possui criação e consulta, mas ainda não possui edição, cancelamento e revalidação completa após mudanças de alocação.
- Indisponibilidade individual possui persistência e endpoints de cadastro/consulta, mas ainda não participa do mecanismo de conflitos.
- Propostas ainda não têm snapshot detalhado, edição, aprovação seletiva, comparação de versões ou proteção contra obsolescência.
- Não há auditoria operacional completa com usuário autenticado.
- Dashboard operacional, calendário, Gantt, gráficos e drag-and-drop permanecem fora desta etapa.
- Dados sintéticos usados em testes locais devem permanecer identificados como dados de teste.

## 12. Próximo incremento

Adicionar clientes REST isolados para Team/Project com timeout e propagação do contexto organizacional; completar disponibilidade, revalidação, transportes e algoritmo heurístico determinístico; depois criar aprovação seletiva com controle de versão e testes de integração PostgreSQL.

## 13. Instruções para continuar

1. Ler `AGENTS.md`, `docs/PROJECT_BRIEF.md`, `docs/REQUIREMENTS.md`, `docs/BUSINESS_RULES.md` e `docs/ARCHITECTURE.md`.
2. Executar `docker compose config --quiet` e `docker compose up -d`.
3. Usar `http://localhost:5173` para acessar a interface.
4. Enviar `X-Organization-Id` como contexto temporário de desenvolvimento.
5. Executar os testes e builds do serviço alterado antes da próxima integração.
6. Não alterar automaticamente compromissos confirmados nem aplicar propostas sem aprovação.

## 16. Atualização de finalização do núcleo — 2026-11-26

## 17. Endurecimento incremental — 2026-11-26

Implementado nesta retomada:

- migração aditiva `V4__allocation_member_snapshots.sql`, com snapshot de integrantes em novas alocações coletivas e individuais;
- conflitos entre equipes usam o snapshot efetivo quando disponível e aplicam exceções temporárias; alocações anteriores à V4 não recebem integrantes inventados;
- `V4__organization_base_location.sql` no Team Service, com `GET/PUT /organization-settings/base-location` e pendência explícita quando ausente;
- propostas registram a composição consultada e a aprovação recusa proposta obsoleta quando memberships mudam;
- ordenação da heurística alinhada ao objetivo aprovado de prazo antes de prioridade;
- contrato inicial para a próxima etapa visual em `docs/DASHBOARD_CONTRACTS.md`.

Estado honesto: snapshot e cidade base estão implementados e compilados, mas ainda faltam o cenário automatizado de 40 funcionários, execução fracionada completa, avaliação de alternativas individuais, medição de chamadas REST e a matriz final das 20 decisões. O núcleo operacional não deve ser declarado concluído antes desses testes e da confirmação de aprovação seletiva em integração.

## 18. Matriz de conformidade RN-DEC-01 a RN-DEC-20

| Decisão | Estado atual |
|---|---|
| RN-DEC-01 isolamento organizacional | implementada e coberta nos CRUDs/REST; integração ampliada pendente |
| RN-DEC-02 funcionários em múltiplas equipes | implementada; cenários ampliados pendentes |
| RN-DEC-03 alocação coletiva compromete integrantes | implementada; snapshot persistente implementado nesta retomada |
| RN-DEC-04 exceções temporárias | implementada parcialmente; realocação automática ainda é proposta assistiva |
| RN-DEC-05 conflitos físicos bloqueiam | implementada |
| RN-DEC-06 alertas operacionais explicáveis | implementada |
| RN-DEC-07 transporte pendente não é zero | implementada |
| RN-DEC-08 duração manual do projeto | implementada |
| RN-DEC-09 prazo e prioridade | implementada; heurística revisada |
| RN-DEC-10 continuidade/fracionamento | implementada no algoritmo de propostas e aprovação por intervalos |
| RN-DEC-11 dias corridos inclusivos | implementada |
| RN-DEC-12 localidades | implementada |
| RN-DEC-13 cidade base organizacional | implementada no Team Service; configuração frontend pendente |
| RN-DEC-14 localização inicial excepcional | implementada |
| RN-DEC-15 compromissos fixados | implementada |
| RN-DEC-16 objetivos da heurística | implementada como avaliação lexicográfica determinística; não garante ótimo global |
| RN-DEC-17 aprovação explícita | implementada |
| RN-DEC-18 aprovação seletiva/dependências | implementada parcialmente; integração ampliada pendente |
| RN-DEC-19 localização planejada posterior | parcial; base e localização inicial disponíveis, cadeia completa de deslocamentos pendente |
| RN-DEC-20 sem aplicação automática | implementada |

Esta seção supersede as descrições de parcialidade dos itens 8 a 13 acima. O histórico foi preservado para rastreabilidade.

### Implementado

- Planning Service funcional com clientes REST síncronos para Team Service e Project Service, propagação de `X-Organization-Id`, timeouts configuráveis e distinção entre referência inexistente (404) e falha técnica (503).
- Alocações de equipes e funcionários com criação, edição, cancelamento, filtros, fixação/liberação, validação de referências e revalidação de conflitos.
- Exceções temporárias de integrantes (`EXCLUDE` e `REALLOCATE`) preservando a composição cadastral original da equipe.
- Transportes individuais e coletivos com origem, destino, início, duração manual opcional, chegada derivada, situação `PENDING`/`CONFIRMED`, edição, cancelamento e revisão em conflitos.
- Disponibilidade derivada por período com estados `AVAILABLE`, `UNAVAILABLE` e `PENDING`, razões compreensíveis e compromissos relacionados.
- Conflitos classificados por tipo e gravidade, incluindo sobreposição, recurso inativo, indisponibilidade, múltiplos vínculos, transporte pendente e alocação durante deslocamento.
- Propostas versionadas DRAFT com revisão-base, edição, aprovação integral ou seletiva, rejeição, descarte, registro de alteração e proteção contra proposta desatualizada.
- Heurística determinística `priority-deadline-greedy-v1`: ordena por prioridade descendente, prazo ascendente, margem ascendente, identificação e UUID; preserva itens fixados; produz itens concretos `CREATE`, `RETAIN` e `TRANSPORT`; identifica projetos não atendidos e alternativas.
- Quantidade desejada insuficiente é representada como `ALERT_CAPACITY`, sem bloqueio físico. Transporte sem duração é `PENDING_TRANSPORT` e impede aprovação integral até sua definição.
- Frontend operacional para consulta e manutenção básica de alocações, fixação, cancelamento, transportes pendentes e ciclo de propostas. Dashboard, calendário, Gantt, gráficos e drag-and-drop continuam fora do escopo.

### Regras de datas e consistência

- Intervalos de alocação são inclusivos e usam dias corridos: `startDate` e `endDate` pertencem ao compromisso.
- Para transporte confirmado, a chegada é `startDate + durationDays`; durante o intervalo entre saída e chegada o recurso é considerado indisponível.
- Propostas nunca alteram alocações confirmadas durante a geração. A aprovação revalida referências e conflitos e incrementa a revisão da organização.
- A composição de uma equipe não é copiada para a alocação; o registro mantém o vínculo da equipe e exceções temporárias. Alterações futuras de composição não atualizam linhas persistidas, mas a avaliação de conflitos ainda consulta a composição atual. A criação de um snapshot de integrantes por compromisso é risco conhecido antes de produção.

### Algoritmo e limites

A implementação usa uma heurística gulosa determinística adequada ao MVP, não garante ótimo matemático e não inventa produtividade. A escolha de equipes é feita em ordem estável, evitando conflitos bloqueantes e dupla contagem de funcionários compartilhados. A complexidade prática é aproximadamente O(P × R × (A + M × U)), onde P é o número de projetos, R de equipes candidatas, A de alocações, M de integrantes e U de consultas de indisponibilidade; as consultas REST repetidas tornam a versão atual inadequada para grande escala sem cache/agregação.

A cidade base da organização ainda não possui entidade/endpoint no Identity Service. Enquanto essa decisão de cadastro não for modelada, a origem automática usa localização inicial explícita da equipe/recurso; ausência dessa informação gera uma pendência de localização em vez de transporte confirmado.

### Validação desta retomada

- `docker compose build` dos serviços e frontend: aprovado.
- `docker compose up -d`: aprovado; PostgreSQL, quatro serviços e frontend saudáveis.
- `docker compose ps`: todos os containers em estado `healthy`.
- `npm run build` no frontend: aprovado, Vite gerou o bundle de produção.
- Planning Service Maven: 3 testes, 0 falhas, 0 erros.
- Team Service Maven: testes unitários aprovados; `TeamApiIntegrationTest` falhou por ambiente Testcontainers sem socket Docker dentro do container Maven.
- Project Service Maven: testes unitários aprovados; `ProjectApiIntegrationTest` falhou pelo mesmo motivo (`NoSuchFileException /var/run/docker.sock`).
- Smoke REST local: health checks, consultas paginadas, geração e persistência de proposta DRAFT aprovados.
- `git diff --check`: aprovado.

### Próximo incremento obrigatório antes do dashboard

Adicionar snapshot imutável dos integrantes no compromisso, modelar a cidade base da organização no serviço proprietário e ampliar a suíte com um cenário automatizado de aproximadamente 40 funcionários, além de corrigir a configuração de Testcontainers para execução Maven com Docker Desktop.

## 14. Decisões e limites ainda abertos

- Autenticação, autorização, auditoria e observabilidade de produção.
- Política final de edição/cancelamento de transportes e disponibilidade no dia de chegada.
- Critérios detalhados para conflitos derivados de composição, múltiplas equipes e alocação individual/coletiva.
- Formato completo de alternativas, revisão de duração e aprovação seletiva de propostas.
- Escala máxima esperada do algoritmo heurístico e métricas operacionais de avaliação.

## 15. Retomada da implementação — 2026-11-25

### Concluído nesta sessão

- migração aditiva do Team Service para funcionários, memberships e indisponibilidades;
- endpoints de cadastro, consulta paginada, edição, inativação e vínculos de funcionários;
- migração aditiva do Project Service para prioridade, continuidade e quantidade desejada;
- primeiro fluxo persistente do Planning Service para alocações, fixação, cancelamento, transportes pendentes/confirmados, consulta de conflitos e propostas DRAFT/APPROVED;
- proteção de unicidade para versões de propostas e normalização de tipo de recurso na validação de conflitos;
- telas React simples para Funcionários e Planejamento, preservando a navegação e a identidade visual existente;
- Flyway habilitado no Planning Service.

### Parcial ou não concluído

- indisponibilidade individual possui migração, service e endpoints de cadastro/consulta, mas ainda não participa da disponibilidade derivada;
- transporte ainda não possui edição, cancelamento e revalidação completa após alterações;
- Planning ainda não consulta efetivamente Team/Project por REST, não possui clientes com timeout e não implementa a heurística completa de geração de alocações;
- propostas ainda persistem metadados de estratégia e não possuem snapshot detalhado, edição, aprovação seletiva ou proteção por versão;
- há testes unitários iniciais do Planning Service; ainda falta cobertura proporcional de integração para os fluxos adicionados;
- frontend permite consultar e gerar propostas, mas ainda não oferece formulários completos de alocação e transporte;
- dashboard, calendário, Gantt, gráficos e drag-and-drop continuam fora desta etapa.

### Próxima retomada

Adicionar clientes REST isolados para Team/Project com timeout e propagação de organização; completar disponibilidade, revalidação e algoritmo heurístico; depois criar testes de integração com PostgreSQL para isolamento, conflitos, transporte pendente, fixação e aprovação.

## 19. Finalização do algoritmo de planejamento automático — 2026-11-26

O algoritmo do Planning Service passou a produzir intervalos de execução efetivos, sem alterar alocações confirmadas durante a geração da proposta:

- projetos contínuos procuram uma faixa única de dias consecutivos dentro da janela e do prazo;
- projetos fracionáveis selecionam os primeiros dias viáveis e os agrupam em faixas consecutivas, sem contar espera, indisponibilidade ou transporte como execução;
- cada faixa vira um item `CREATE` independente e, após aprovação, uma alocação persistida independente, permitindo consulta posterior pelo endpoint de alocações;
- compromissos existentes, inclusive fixados, e ocupações criadas anteriormente na mesma proposta são considerados como restrições;
- integrantes compartilhados entre equipes são tratados como ocupados no mesmo período;
- quando não há equipe viável, funcionários ativos são avaliados individualmente. A alternativa recebe `ALERT_INDIVIDUAL_REVIEW` e sua explicação deixa explícito que um funcionário isolado não comprova a execução do projeto;
- IDs de itens são derivados deterministicamente dos dados do item, permitindo comparar duas gerações equivalentes.

A função de avaliação é lexicográfica e assistiva: (1) prazo limite ascendente, (2) prioridade descendente como desempate, (3) menor margem, (4) identificação e UUID estáveis; dentro da janela, os dias mais antecipados são escolhidos. Conflitos `BLOCKING` continuam obrigatórios. Essa heurística não garante ótimo global.

Complexidade prática: aproximadamente `O(P × (R + E) × D × C)`, em que `P` é o número de projetos, `R` equipes, `E` funcionários avaliados como alternativa, `D` dias da janela e `C` o custo das consultas e verificações de conflitos. As chamadas REST repetidas continuam sendo uma limitação conhecida para escalas maiores.

### Validação específica desta etapa

- Planning Service Maven: 11 testes, 0 falhas, 0 erros.
- Cenários cobertos: execução contínua e fracionada, contagem de dias efetivos, indisponibilidade entre faixas, persistência separada das faixas após aprovação, alternativas individuais, equipes com funcionário compartilhado, snapshots e compromissos fixados, inviabilidade, prazo/prioridade, comparação determinística e isolamento organizacional.
- Permanecem fora desta etapa otimização global, cálculo de produtividade/competências não cadastradas, alterações automáticas de composição e confirmação automática de propostas.

## 20. Integridade operacional de propostas — 2026-11-26

Implementado nesta etapa:

- itens de proposta passaram a carregar rota, duração e chegada de transportes;
- a duração pode ser definida no rascunho por `PUT /planning/proposals/{id}`, sem criar transporte confirmado antecipadamente;
- aprovação persiste transportes confirmados e alocações dependentes em uma transação local, rejeitando pendências, dependências ausentes e conflitos bloqueantes;
- aprovação seletiva registra `PARTIALLY_APPROVED`, itens aprovados/não aprovados e `approvalComplete: false` quando o conjunto não é integral ou plenamente viável;
- replanejamento de compromissos flexíveis produz `RETAIN` quando o compromisso permanece, ou `CANCEL` + `CREATE` quando recurso/período muda; compromissos fixados só podem ser preservados;
- propostas editadas não podem remover ou alterar compromissos fixados;
- mutações do Planning Service usam lock transacional por organização, além da revisão-base e da revalidação final;
- conflitos de transportes individuais também são considerados quando uma equipe aloca seus integrantes;
- a tela operacional existente permite revisar duração de transporte, editar datas dos itens, selecionar itens e visualizar operações de replanejamento.

### Validação desta etapa

- Planning Service Maven: 16 testes, 0 falhas, 0 erros.
- Frontend React: `npm run build` aprovado.
- Cobertura comportamental: transportes pendentes/confirmados, dependências de aprovação, persistência conjunta, replanejamento flexível, preservação de fixados, edição protegida, transportes individuais, snapshots, determinismo e isolamento organizacional.

### Limitações e garantias

- A consistência serializada é local ao Planning Service. Não existe transação distribuída com Team Service ou Project Service; falhas remotas são tratadas antes da confirmação local, mas não há rollback de uma alteração já realizada em outro serviço.
- Aprovação parcial encerra a proposta como `PARTIALLY_APPROVED`; os itens não selecionados não são aplicados e o projeto não é apresentado como plenamente concluído.
- Alteração de duração do projeto continua sendo decisão manual do gestor e é representada na proposta por revisão dos intervalos; o Planning Service não altera diretamente o Project Service.
- O dia de chegada segue a regra operacional já implementada: chegada é incluída no intervalo indisponível. A política definitiva de disponibilidade no dia de chegada continua registrada como pendência de negócio.

## 21. Testes, integração e desempenho — 2026-11-26

### Concluído

- 24 testes do Planning Service aprovados: 18 unitários/comportamentais, 4 de integração PostgreSQL/Flyway, 1 de benchmark e 1 de health;
- 5 testes do Team Service, 5 do Project Service e 1 do Identity Service aprovados;
- integração real do Planning Service com PostgreSQL, incluindo isolamento, snapshots, transportes, rollback e lock por organização;
- benchmark técnico com carregamento antecipado dos dados remotos por geração, reduzindo consultas repetidas dentro dos loops;
- matriz RN-DEC-01 a RN-DEC-20 e comandos reproduzíveis centralizados em `docs/TESTING.md`;
- build Docker, build React, Compose, health checks e smoke REST foram executados após a reconstrução das imagens desta etapa.

### Limitações registradas

O Testcontainers exige `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal` quando o Maven é executado no container. Não há teste automatizado com servidor remoto controlado para timeout, nem transação distribuída entre microsserviços. O lock PostgreSQL não cobre mudanças concorrentes que ocorram dentro dos serviços remotos. A Etapa 4 e o dashboard permanecem fora do escopo.

## 22. Aceitação operacional — 2026-12-09

O cenário sintético da Etapa 4 foi executado com PostgreSQL real e REST: 40 funcionários, 8 equipes, 12 projetos iniciais, um projeto urgente, quatro cidades, compromissos fixados/flexíveis, indisponibilidades, exceções temporárias, propostas obsoletas, aprovação seletiva e isolamento organizacional. O resultado foi **PASS**; as evidências e métricas estão em `docs/ACCEPTANCE_RESULTS.md`.

Foi corrigida uma falsa obsolescência causada por ordenações diferentes dos UUIDs no snapshot de composição e na revalidação. O teste de regressão foi adicionado ao Planning Service. A aceitação confirmou bloqueio de transporte indefinido, preservação de snapshots/fixados, ausência de confirmação duplicada, separação entre execução e transporte e indicação explícita de aprovação parcial.

O núcleo está **APTO para iniciar o dashboard**. Permanecem limitações não críticas: autenticação e criação de organização ainda temporárias, ausência de transação distribuída, cadeia completa de transportes longos e fluxo completo de REALLOCATE ainda parciais, e testes Testcontainers no runner Maven bloqueados por ausência de `/var/run/docker.sock`. Nenhuma interface de dashboard foi iniciada.

## 23. Fundação do Design System — 2026-12-09

Implementada somente a Etapa 36.1 no frontend:

- tokens centralizados em `frontend/src/styles/tokens.css`;
- reset e estilos globais em `frontend/src/styles/reset.css` e `frontend/src/styles/globals.css`;
- compatibilização de `frontend/src/styles.css` com Titanium Workspace/Electric Navy, geometria reta, foco visível, movimento reduzido e sombras funcionais;
- carregamento local de Chakra Petch, Geist e Geist Mono por Fontsource;
- integração de `IconMenu2` por `@tabler/icons-react` no controle de menu existente.

Dependências adicionadas: `@fontsource/chakra-petch`, `@fontsource/geist`, `@fontsource/geist-mono` (OFL-1.1) e `@tabler/icons-react` (MIT). O Vite empacotou fontes locais em `dist/assets`, confirmando que a aplicação não depende de CDN.

Verificações: `npm run build` aprovado; contraste calculado para combinações institucionais e semânticas aprovado nas combinações avaliadas; inspeção estática confirmou ausência de `transition: all`, bordas tracejadas e fontes editoriais no CSS central. Não há testes frontend existentes nem validação automatizada em navegador disponível nesta etapa.

`npm audit --omit=dev --audit-level=high` não encontrou vulnerabilidades nas dependências de execução. `npm audit --audit-level=high` reporta uma vulnerabilidade alta na versão de desenvolvimento do Vite; a correção sugerida exige atualizar fora da faixa declarada e não foi aplicada nesta etapa.

Não foram iniciadas timeline, nova sidebar, componentes completos, alterações backend, migrations ou contratos. A Etapa 36.2 permanece aguardando autorização.

## 24. Workspace e navegação — Etapa 36.2 — 2026-12-09

Implementada a estrutura global do workspace no frontend, sem iniciar timeline ou planejamento avançado:

- `App.jsx` passou a fornecer sidebar, área principal, cabeçalho contextual, ferramentas de contexto e conteúdo reutilizados pelas páginas existentes;
- sidebar reta em Electric Navy com estados expandido/compacto, 224/56 px, preferência persistida em `teamflow.sidebar.mode`, foco visível, navegação por teclado e identificação acessível da seção ativa;
- rotas hash-based existentes preservadas para Planejamento, Projetos, Equipes e Funcionários; Configurações permanece desabilitada e identificada como pendência;
- layout preparado para rolagem independente e tabelas largas, sem sidebar totalmente oculta, navegação mobile ou alteração de contratos REST;
- imports de Fontsource otimizados para `latin` e `latin-ext`, mantendo os pesos utilizados e caracteres do português. O build passou de 55 arquivos de fonte observados anteriormente para 28 arquivos WOFF/WOFF2.

### Verificações

- `npm test -- --run`: 1 arquivo, 4 testes, 4 aprovados;
- `npm run build`: aprovado com Vite 7.1.12;
- `npm audit --omit=dev --audit-level=high`: 0 vulnerabilidades;
- `npm audit --audit-level=high`: 1 vulnerabilidade alta no Vite de desenvolvimento, com correção disponível fora da faixa declarada; não foi executado `npm audit fix --force`;
- `git diff --check`: aprovado;
- contraste institucional já verificado na Etapa 36.1 nas combinações documentadas;
- não há Chromium, Chromium Browser ou Google Chrome disponível no ambiente, portanto `document.fonts`, inspeção de fonte renderizada, requisições de rede em navegador e validação visual real nas resoluções 1920×1080, 1440×900, 1366×768 e 1024×768 não foram declarados como executados. O build e o smoke HTTP local são evidências de empacotamento/serviço, não substituem essa validação.

Limitações: não foram criados componentes reutilizáveis completos, timeline, drag-and-drop, rascunhos, histórico ou alterações backend. A Etapa 36.3 permanece não iniciada.

## 25. Componentes reutilizáveis — Etapa 36.3 — 2026-12-09

Implementada a biblioteca interna `frontend/src/components/ui/`, sem alteração de backend, contratos REST, migrations ou regras de negócio. Foram criados componentes de ações, campos, dados, overlays e feedback, com APIs explícitas e tokens do Design System.

Integrações efetivas: `PageHeader`, `FormActions` e feedback comum; `TeamPage` com tabela reutilizável; `EmployeePage` com `FormField`/`Input`; `PlanningPage` com `Button` nas ações de proposta. As páginas preservaram cadastro, edição, exclusão, filtros, paginação existente, validações e integrações REST.

### Vite e segurança

O Vite foi atualizado explicitamente de `7.1.12` para `7.3.8`, ainda na major 7. A versão corrigida atende Node 20.19+ ou 22.12+; o ambiente usado foi Node 24.14.0. O plugin React 5 aceita Vite 7 e Vitest 5.1.2 aceita Vite 7. Depois da atualização, ambos os comandos `npm audit --audit-level=high` e `npm audit --omit=dev --audit-level=high` retornaram `found 0 vulnerabilities`. Não foi usado `npm audit fix --force`.

### Testes e build

- `npm test -- --run`: 2 arquivos, 12 testes aprovados, 0 falhas;
- `npm run build`: aprovado com Vite 7.3.8;
- `git diff --check`: aprovado;
- nenhum navegador Chromium/Chrome está disponível neste ambiente; validação visual real, fontes renderizadas e screenshots não foram declaradas como concluídas.

Detalhes dos contratos e comandos estão em `docs/UI_COMPONENTS.md`. Permanecem fora da etapa timeline, drag-and-drop, resize, rascunhos, histórico e alternativas de planejamento.

## 26. Correção de CORS — 2026-12-09

### Causa raiz

O Planning Service não possuía `WebMvcConfigurer`, `CorsFilter` ou outra configuração CORS. Team Service e Project Service tinham configuração MVC, mas autorizavam somente `http://localhost:5173`; `http://127.0.0.1:5173` não estava incluído. Identity Service também não possuía configuração explícita. O erro `403 Invalid CORS request` era emitido pelo processador CORS antes do controller, não pelo filtro de isolamento organizacional. Sem o cabeçalho `Origin`, a consulta ao Planning Service retornava `200` e os dados da organização indicada.

### Correção

Os quatro serviços agora usam um único mecanismo `WebMvcConfigurer` por aplicação, sem `CorsFilter` duplicado e sem wildcard. A lista é parametrizada por `TEAMFLOW_CORS_ALLOWED_ORIGINS` e, no Compose de desenvolvimento, contém exatamente:

```text
http://localhost:5173,http://127.0.0.1:5173
```

Foram autorizados somente `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS` e os cabeçalhos `Accept`, `Content-Type` e `X-Organization-Id`. O isolamento continua sendo aplicado pelos controllers/repositórios e pelo contexto organizacional; CORS não substitui autenticação ou autorização.

### Evidências reais após reconstrução

- Planning, Team, Project e Identity foram reconstruídos pelos Dockerfiles Maven e recriados com `docker compose up -d --force-recreate`;
- preflight para as duas origens retornou `HTTP 200` e `Access-Control-Allow-Origin` correspondente à origem solicitante;
- requisições GET reais com `X-Organization-Id` retornaram `HTTP 200` nos quatro serviços;
- origem `http://evil.example` continuou recebendo `HTTP 403`;
- containers ficaram saudáveis e a variável efetiva foi confirmada nos containers;
- frontend: 12 testes aprovados, build Vite aprovado e `git diff --check` aprovado.

O Maven não está instalado no host e não há Maven Wrapper. A compilação Java foi executada dentro dos Dockerfiles com Maven 3.9.11/JDK 21; os testes HTTP reais foram executados contra os containers publicados.

## 27. Checkpoint de integração HTTP antes da Etapa 36.4 — 2026-12-09

### Causa raiz

O problema original era de configuração, não de banco ou isolamento: Planning não tinha `WebMvcConfigurer`; Team e Project aceitavam apenas `http://localhost:5173`; `http://127.0.0.1:5173` também era rejeitado. O processador CORS retornava `403 Invalid CORS request` antes do controller.

A correção foi reconstruída e aplicada nos containers. Identity, Team, Project e Planning usam configuração MVC parametrizada por `TEAMFLOW_CORS_ALLOWED_ORIGINS`, sem wildcard e sem `CorsFilter` adicional. O isolamento por `X-Organization-Id` não foi relaxado.

### Validação HTTP real

| Verificação | Resultado |
|---|---|
| Preflight `localhost:5173` nos quatro serviços | HTTP 200, origem refletida corretamente |
| Preflight `127.0.0.1:5173` nos quatro serviços | HTTP 200, origem refletida corretamente |
| GET real com `X-Organization-Id` nos quatro serviços | HTTP 200 |
| POST/PUT real isolado em Team e Project | HTTP 200 |
| POST real de alocação isolada em Planning | HTTP 200 |
| Origem `http://evil.example` | HTTP 403 |
| Health checks 8081–8084 | HTTP 200 |

O checkpoint criou dados sintéticos na organização `cccccccc-cccc-4ccc-8ccc-cccccccccccc`, sem excluir registros existentes: uma equipe, um projeto e uma alocação foram criados e equipe/projeto foram atualizados. Consultas com a organização do checkpoint retornaram os registros; a mesma consulta com `dddddddd-dddd-4ddd-8ddd-dddddddddddd` retornou listas vazias em Team, Project e Planning.

### Inventário dos dados smoke

Não existe metadado de provenance nem referência desses nomes no código versionado. A classificação abaixo é baseada apenas em identificação, timestamps e organização, portanto não prova o executor original:

- `Snapshot smoke team` e `Snapshot smoke project`: organização padrão `00000000-0000-0000-0000-000000000001`, criados em 26/11/2026 às 03:16 UTC;
- `Equipe Smoke` e `Projeto Smoke`: organização `11111111-1111-1111-1111-111111111111`, criados em 26/11/2026 às 01:04 UTC;
- `teste1` e `cidade teste`: organização padrão, criados em 24/11/2026;
- `Equipe Compose Editada` e `Projeto Compose Editado`: organizações `33333333-...` e `55555555-...`, criados em 24/11/2026;
- propostas e alocações existentes estão distribuídas principalmente entre a organização padrão e `11111111-...`, com conteúdo sintético de validações anteriores.

Nenhum registro foi apagado. A separação recomendada é usar uma organização exclusiva por execução de validação, identificadores com prefixo de cenário, script reproduzível e, em evolução futura, metadado de origem/auditoria. A organização padrão não deve continuar misturando operação manual e fixtures de testes.

### Estados e inconsistências visuais

Os estados de carregamento, erro e ausência de registros foram verificados por componentes/testes do frontend. Permanecem pendências visuais observadas manualmente, sem correção nesta etapa: títulos duplicados entre workspace e páginas, títulos excessivamente grandes, espaçamento externo incompatível com o workspace integrado, verde ácido usado como texto em superfícies claras, predominância de fundo cinza e componentes legados de revisão de propostas. Os cards de propostas não foram redesenhados, pois serão substituídos pela timeline.

### Testes e checkpoint

- Frontend: 2 arquivos, 13 testes aprovados;
- backend: `HealthControllerTest` aprovado nos quatro serviços via containers Maven/JDK 21;
- builds Docker dos quatro serviços afetados aprovados com Maven 3.9.11;
- build React aprovado;
- `docker compose config`, health checks e `git diff --check` aprovados.

O núcleo está tecnicamente **APTO para iniciar a Etapa 36.4.1**, condicionando a próxima etapa à manutenção da separação de dados e à correção visual planejada. A Etapa 36.4 não foi iniciada.

## 28. Contrato REST agregado da timeline — Etapa 36.4.1 — 2026-12-09

Foi implementado o endpoint de leitura `GET /planning/timeline?from=yyyy-MM-dd&to=yyyy-MM-dd[&proposalId=UUID]`. O Planning Service agrega o planejamento confirmado e, somente quando solicitado por identificador, uma proposta específica. As visões de projetos, equipes e funcionários referenciam as mesmas alocações canônicas, preservando snapshots confirmados, integrantes compartilhados, localidades, indisponibilidades, transportes pendentes/confirmados e alertas conhecidos do payload da proposta.

O intervalo é inclusivo, datas originais são preservadas e duração pendente permanece nula. A consulta não modifica o estado. A integração remota usa Project/Team Service sem acesso direto aos bancos. Falhas remotas são explícitas (`503`), referências são isoladas por organização e não há combinação automática de DRAFTs.

Validações adicionadas: `TimelineServiceTest`; 29 testes do Planning Service passaram (incluindo 4 Testcontainers com PostgreSQL real), build Docker e suíte Maven/JDK 21 aprovados. Smoke HTTP após reconstrução confirmou preflight CORS, planejamento confirmado, proposta explícita, isolamento organizacional, intervalo inválido e origem bloqueada. Limitações: clientes remotos atuais paginam até 100 registros e memberships/indisponibilidades ainda exigem chamadas por recurso devido aos contratos existentes; não foi introduzida nova API de lote nem migration. Não houve instrumentação endpoint-específica de quantidade/tempo de chamadas REST nesta etapa.

## Etapa 36.4.2 — Motor de calendário e posicionamento temporal

Foi criado o motor frontend puro em `frontend/src/features/planning/timeline/`, sem alteração da `PlanningPage`, do contrato REST ou do backend. A implementação separa calendário (`calendar.js`), períodos (`periods.js`), geometria (`geometry.js`) e normalização de dados temporais (`normalize.js`), com exportações centralizadas em `index.js`.

Datas de calendário são validadas estritamente e calculadas internamente em UTC, sem conversões implícitas de timezone. A semana técnica inicia na segunda-feira, a escala mensal é padrão e a função de data atual exige timezone explícito. A geometria usa limites inclusivos, preserva datas originais e recorta somente a representação visível. Transportes pendentes continuam sem largura arbitrária.

Validação executada: 26 testes frontend aprovados no timezone padrão, 26 em `America/Sao_Paulo`, 26 em `America/New_York`, build de produção aprovado e `git diff --check` aprovado. O motor não implementa visualização, drag-and-drop, resize, conflitos de negócio, chamadas REST ou virtualização. As dívidas da Etapa 36.4.1 sobre paginação, chamadas por recurso e benchmark do endpoint permanecem registradas.

## Etapa 36.4.3 — Estrutura visual da timeline

Foi integrada à `PlanningPage` a primeira visão somente leitura da timeline, por projetos, utilizando dados reais de `GET /planning/timeline` e o cliente HTTP existente. O período padrão é o mês corrente no timezone `America/Sao_Paulo`; propostas não são misturadas automaticamente. A requisição possui cancelamento e respostas de execuções desmontadas não atualizam o estado.

A estrutura visual usa um único contêiner de rolagem, cabeçalho temporal sticky, coluna de projetos sticky, divisões diárias, fins de semana diferenciados e indicador do dia atual. As barras preservam intervalos originais e usam o motor geométrico da Etapa 36.4.2. Alocações sobrepostas recebem níveis visuais distintos; conflitos só são destacados quando explicitamente relacionados no contrato. Transportes definidos recebem largura real e pendências não recebem duração inventada.

A estrutura aceita as densidades `compact` (padrão), `balanced` e `spacious` por prop, mantendo a mesma geometria temporal; o seletor e a persistência da preferência permanecem posteriores.

Também foi removida a duplicação do título de Planejamento na página, mantendo a ação de gerar proposta e os cards legados de revisão. A Etapa não implementa edição, navegação temporal, densidade configurável, Equipes/Funcionários, drag-and-drop, resize ou painel definitivo de conflitos.

Validação: 4 arquivos de teste frontend, 32 testes aprovados, build Vite aprovado, smoke HTTP do endpoint agregado retornando HTTP 200 e `git diff --check` aprovado. A inspeção visual em navegador e resoluções desktop permanece pendente por indisponibilidade de navegador automatizado no ambiente.

## Etapa 36.4.3.2 — Refinamento operacional da timeline

A timeline passou a ser a área principal do Planejamento, com toolbar integrada, fundo branco, altura mínima de 400 px, calendário preservado sem registros e espaçamento externo reduzido. O título principal duplicado e descrições operacionais excessivas foram removidos sem retirar os cards legados de revisão.

Foram implementados posicionamento inicial inteligente, botões Hoje e Localizar compromisso, densidade compacta/equilibrada/espaçosa, zoom horizontal, redimensionamento acessível da coluna de projetos e persistência local com validação e restauração. A posição temporal é recalculada somente por solicitação inicial ou ação explícita; atualizações HTTP não recentralizam a timeline automaticamente.

O botão Criar abre menu com Nova alocação, Novo projeto, Nova equipe e Novo funcionário. Nova alocação utiliza Modal e seletores reais de projetos, equipes e funcionários. As APIs paginadas são consultadas com `size=100` e todas as páginas indicadas por `totalPages`; não há uma chamada por opção. Os UUIDs são usados somente nos valores enviados ao backend, não expostos como campos de entrada.

Testes frontend: 5 arquivos, 38 testes aprovados. Build Vite e `git diff --check` aprovados. A validação visual CSS em navegador real permanece pendente neste ambiente. A consulta continua limitada ao período mensal atual; localizar compromissos fora desse período não é possível sem ampliar o intervalo consultado pelo backend.

## Etapa 36.4.4 — Visões integradas de planejamento

O seletor de visão foi integrado à toolbar com Projetos como padrão e abas para Equipes e Funcionários. As três perspectivas reutilizam a mesma resposta de `GET /planning/timeline`, sem requisições adicionais na alternância.

Na visão Projetos, cada linha é agrupada por projeto. Na visão Equipes, somente alocações coletivas explicitamente associadas à equipe são exibidas. Na visão Funcionários, alocações individuais e alocações coletivas com o funcionário presente em `memberIds` são exibidas uma única vez por compromisso. Esse uso preserva snapshots históricos e funcionários vinculados a múltiplas equipes sem inferir composição atual.

As cores continuam estáveis por `projectId` em todas as visões. Transportes são filtrados por recurso em Equipes/Funcionários e permanecem como faixa geral na visão Projetos, pois o contrato atual não fornece vínculo de transporte com projeto. Indisponibilidades são renderizadas somente para funcionários quando retornadas pelo contrato; linhas vazias não são tratadas como disponibilidade.

Validação: 5 arquivos de teste, 40 testes frontend aprovados, build Vite aprovado, smoke HTTP do endpoint agregado retornando HTTP 200 e `git diff --check` aprovado. A validação visual em navegador permanece pendente.

O agrupamento utiliza índices lineares por projeto, equipe e funcionário (`O(A + P + T + E)`), com deduplicação pelo identificador estável da alocação. A geometria continua `O(1)` por intervalo e a geração de dias permanece linear no período consultado.

## Etapa 36.4.4.1 — Refinamentos de interface

A sidebar foi corrigida para exibir `TeamFlow` no modo expandido e somente `TF` centralizado no modo compacto. O controle de compactação deixou de usar `margin-top: auto` e permanece imediatamente abaixo da navegação, preservando a preferência persistida e os dois estados existentes.

O botão Criar deixou de exibir a seta e mantém apenas o ícone de adição e o texto. O menu agora fecha por clique externo, Escape, seleção de item ou saída do mouse por 500 ms; o atraso é cancelado quando o cursor retorna e os temporizadores são limpos no desmontagem. A navegação por teclado não fecha o menu durante a interação.

A toolbar foi reorganizada em grupos funcionais e recebeu padding horizontal de 16 px no cabeçalho e nos controles da timeline. Os componentes continuam usando tokens, geometria reta, Tabler Icons, foco visível e movimento reduzido.

Validação: 5 arquivos de teste e 42 testes frontend aprovados; build Vite aprovado; `git diff --check` aprovado. A inspeção visual em navegador real permanece pendente neste ambiente.

## Etapa 37.0 — auditoria e reestruturação operacional

As decisões R01–R22 foram consolidadas em `docs/OPERATIONAL_REDESIGN.md` e o inventário/roadmap de migração em `docs/MIGRATION_PLAN.md`. A auditoria confirmou que a implementação atual ainda está centrada em propostas: `PlanningPage.jsx` carrega e exibe propostas, oferece geração, edição, aprovação/rejeição, e expõe `fixed`/cadeados. O Planning Service mantém os endpoints e as tabelas correspondentes.

A direção aprovada passa a ser edição direta com salvamento automático, persistência de conflitos operacionais e algoritmo acionado somente por `Resolver conflito`. Nada disso foi implementado nesta etapa. Não foram modificados código, contratos, migrations, banco ou dependências. Propostas, compromissos fixados e registros históricos permanecem preservados para migração segura.

O plano revisado antecipa versionamento, idempotência, estados de sincronização, revalidação e tratamento de falhas distribuídas antes da remoção da UI antiga ou da implementação de drag-and-drop. A autenticação continua ausente; `X-Organization-Id` permanece contexto temporário de desenvolvimento.

## Etapa 37.1 — Fundação de persistência, versionamento e idempotência

Implementada migration aditiva `V5__planning_operations.sql` no Planning Service, sem editar migrations anteriores. A tabela registra organização, ator técnico definido pelo backend, tipo, chave idempotente, fingerprint, correlação, estados, resultado e falhas.

`POST /planning/allocations` aceita `Idempotency-Key` opcional e retorna `X-Operation-Id`; `GET /planning/operations/{id}` consulta o estado com isolamento organizacional. Repetições equivalentes reutilizam o resultado; payload incompatível é rejeitado; concorrência usa unicidade PostgreSQL e `SELECT ... FOR UPDATE`. O efeito da criação e a conclusão da operação compartilham transação local.

Não foram implementadas nesta etapa: persistência de conflitos operacionais, Saga, alterações de períodos, remoção de propostas/fixed, IndexedDB, retry com backoff/jitter, undo/redo ou autenticação.

Validação: migration e 8 testes de integração Planning com PostgreSQL/Testcontainers aprovados (4 novos da fundação e 4 existentes); compilação Maven do Planning aprovada. A suíte frontend não foi alterada nesta etapa e permanece com 42 testes aprovados anteriormente.

## Etapa 37.2 — edição direta e persistência de conflitos

Implementada migration aditiva V6 com `period_mode` (`INHERITED`/`CUSTOM`) e `allocation_diagnostics`. O novo fluxo direto do Planning Service permite criar, alterar e cancelar alocações e transportes usando idempotência e revisão explícita. Conflitos operacionais são materializados e retornados como `SAVED_WITH_CONFLICTS`; o fluxo antigo de propostas permanece compatível e não foi removido.

Foram adicionados diagnósticos recuperáveis por allocation e integrados à resposta agregada da timeline. O fingerprint agora inclui tipo da operação, alvo, precondições e payload normalizado. `fixed` permanece histórico e não bloqueia a edição direta.

Validação concluída para o Planning: 37 testes aprovados, incluindo 8 testes de operações diretas/diagnósticos e Flyway V1–V6 em PostgreSQL isolado. Não foram implementados Saga, alterações coordenadas entre microsserviços, criação unificada, autenticação, IndexedDB ou undo/redo.

## Correções complementares — Etapa 36.4.4.1

Foi corrigida a sidebar sticky. A causa era o item de grid ocupar a altura da linha inteira por possuir somente `min-height: 100vh`; como não havia altura máxima nem rolagem própria, o sticky não permanecia efetivamente visível durante a rolagem do conteúdo principal. A sidebar agora usa viewport próprio (`height`/`max-height: 100vh`), `align-self: start`, rolagem vertical interna e bloqueio de overflow horizontal, sem `position: fixed` e sem alterar o fluxo da navegação ou a preferência persistida.

Também foi corrigida a cascata do seletor de densidade. O estilo anterior só alcançava selects descendentes de `.timeline-visual-controls`, mas a densidade está em grupo próprio. O controle agora usa o `Select` reutilizável, indicador Tabler, tokens de tipografia/superfície/borda e mantém a alteração funcional de `compact`, `balanced` e `spacious`.

Validação: suíte frontend com 5 arquivos e 42 testes aprovados; build Vite de produção aprovado; `git diff --check` aprovado. Não há navegador automatizado disponível neste ambiente, portanto a confirmação visual final de sticky, rolagem interna e aparência nativa substituída permanece pendente de execução manual.

## Etapa 37.2.1 — completude e confiabilidade operacional

Implementada paginação completa nos clientes do Project Service e Team Service para projetos, equipes e funcionários. Cada página usa `size=100`, valida sequência, metadados, total, organização e duplicidade; falhas posteriores ou respostas inconsistentes interrompem a consulta. A cobertura HTTP local inclui conjunto vazio, página curta, 101 e 250 registros, falha na segunda página, metadados inconsistentes, duplicidade e isolamento.

Diagnósticos relacionados são reconciliados após edição e exclusão. Falhas remotas após a validação estrutural produzem `SAVED_WITH_INCOMPLETE_EVALUATION` com pendência persistida, sem falsa indicação de disponibilidade. O log de exclusão direta preserva estado anterior e posterior.

Validação: suíte Planning completa com 44 testes aprovados, incluindo PostgreSQL/Testcontainers; teste de paginação com 7 testes aprovados; compilação Maven limpa aprovada. O benchmark HTTP mede 40, 100 e 250 registros. Permanecem chamadas individuais de memberships/indisponibilidades, limitações de consistência distribuída e versionamento de projetos reservado à Etapa 37.3.

Medição registrada: 40 registros/1 página/1 chamada/70 ms; 100/1/1/47 ms; 250/3/3/134 ms, em HTTP local sintético. Os testes dos demais serviços também passaram: Identity 1, Team 5 e Project 5.

## Etapa 37.3 — fundação da Saga de criação unificada

Implementados no Project Service: migration V3 com `revision`, `deleted_at` e `project_operations`; replay idempotente de criação; atualização versionada com `If-Match`; exclusão lógica e restauração idempotentes. O Planning Service passou a expor `POST /planning/projects`, que cria o projeto remoto, persiste participações locais, avalia diagnósticos e tenta compensação lógica idempotente em falha local.

A operação usa `planning_operations` como registro principal e chaves derivadas para os passos remotos. Esse parágrafo registra o estado inicial da Etapa 37.3, antes da implementação do executor persistente em 37.3.1; a ausência de atomicidade distribuída permanece válida. A alteração coordenada de períodos/localidades e a edição unificada completa ainda dependem de extensão posterior da Saga.

Validação parcial: Project Service com 6 testes aprovados, incluindo replay idempotente e rejeição de revisão obsoleta; Planning Service compilado e suíte anterior com 44 testes aprovada. O cenário integrado real entre Project e Planning ainda não foi executado nesta etapa.
## Etapa 37.3.1 — executor persistente e recuperação da Saga

Implementado no Planning Service para `CREATE_UNIFIED_PROJECT`: migration V7, persistência do corpo da intenção, passos duráveis, estados explícitos, polling agendado, reivindicação com `SKIP LOCKED`, lease expirável, proteção contra executor obsoleto, retry configurável com backoff/jitter, replay por chave idempotente e compensação lógica durável. `POST /planning/projects` retorna `202` para operações não concluídas; a consulta por operação e por chave preserva a recuperação após perda da resposta HTTP.

Validação executada: build Maven do Planning aprovado; Flyway V1–V7 aplicado em PostgreSQL/Testcontainers; suíte Planning executada com 47 testes, sendo 47 aprovados após ajuste do teste de versão para V7; teste de reivindicação concorrente e testes unitários da política de retry aprovados. A suíte não demonstra os cenários distribuídos A–I com dois serviços reais e falhas controladas. A etapa permanece parcialmente validada para produção distribuída.

### Complemento obrigatório — execução distribuída real

Foi executado o runner isolado `tests/distributed/run-saga-acceptance.sh` com Planning, Project e Team reais, bancos PostgreSQL independentes e a organização sintética `77777777-7777-7777-7777-777777777777`. A criação normal (A), retry após indisponibilidade temporária do Project Service (D), compensação lógica (E) e persistência de conflitos sem rollback (H) foram observados com operações concluídas. A, H e D persistiram 2, 2 e 0 participações, respectivamente; E terminou `COMPENSATED` e o projeto foi marcado como excluído logicamente.

Os cenários B, C, F, G e I foram registrados como `BLOQUEADO`, pois o ambiente não possui proxy/hook de falha determinístico para descartar respostas ou interromper o executor em janelas específicas, nem uma segunda instância real declarada no Compose isolado. Não foram substituídos por mocks. A tabela, os operation IDs e os comandos estão em `docs/TESTING.md` e `tests/distributed/results/`.

Foi corrigido um defeito comprovado de recuperação: após uma compensação remota efetivamente concluída, uma resposta perdida podia deixar o Planning em `RECOVERY_REQUIRED` sem nova reivindicação do passo. Agora somente operações nesse estado e com `current_step=COMPENSATE_PROJECT` são recuperáveis pelo executor, usando a mesma chave idempotente. A suíte completa do Planning executou 48/48 e o teste PostgreSQL direcionado executou 10/10, ambos aprovados. A etapa continua parcialmente validada e não está liberada para a 37.3.2.

### Fechamento da validação distribuída da 37.3.1

Após a criação do proxy controlável e da segunda instância real do Planning Service no Compose isolado, os nove cenários A–I foram executados novamente em `tests/distributed/run-saga-acceptance.sh`, execução `1796947992`. Todos foram aprovados segundo seus critérios: A–H terminaram nos estados esperados e I terminou deliberadamente em `RECOVERY_REQUIRED` após rejeição segura da compensação obsoleta.

O ambiente utilizou Planning A/B, Project, Team e PostgreSQL reais. Foram preservados operation IDs, eventos do proxy, respostas HTTP e evidências de banco em `tests/distributed/results/`. B, C e F comprovaram resposta perdida/replay ou reinicialização entre o efeito remoto e o progresso local; G comprovou recuperação por segunda instância com a mesma chave; I comprovou preservação da alteração posterior após `409 STALE_PROJECT_REVISION`.

Defeitos encontrados foram corrigidos: parser de requisições chunked no proxy de teste e condição SQL com `IS DISTINCT FROM` para não confundir `NULL` com compensação obsoleta. Planning 49/49, Project 6/6, Team 5/5, Identity 1/1 e frontend 42/42/build aprovados. Permanecem não atomicidade distribuída, ausência de autenticação definitiva e avisos de encerramento Hikari/Surefire no runner.

A 37.3.1 está apta para revisão técnica final. A Etapa 37.3.2 continua não iniciada.

## Etapa 37.3.2 — operações coordenadas de projetos

Implementados `PUT /planning/projects/{id}`, `DELETE /planning/projects/{id}` e `POST /planning/projects/{id}/restore`, reutilizando executor, leases, idempotência, retry e recuperação da Saga. `MOVE` desloca projeto e participações em dias de calendário; `RESIZE` atualiza somente `INHERITED`, preservando `CUSTOM`. Exclusão e restauração são lógicas.

J–R foram executados com serviços reais em `1796953218` e todos aprovados; A–I foram reexecutados em `1796953236` e todos aprovados. Evidências estão em `tests/distributed/results/`. Limitações: sem atomicidade XA/2PC, autenticação definitiva ou reconciliação automática de alterações externas independentes.

Nota de consolidação: os parágrafos anteriores que registram a 37.3.2 como “não iniciada” descrevem estados históricos anteriores à autorização desta etapa. O estado vigente é o desta seção. A exclusão lógica preserva as participações e os diagnósticos para restauração/histórico; a leitura operacional exclui o projeto marcado como excluído. A mudança de localidade preserva transportes existentes e não cria duração inferida nem reconciliação distribuída automática.

Validação final da etapa: J–R `APROVADO` na execução `1796953218` e regressão A–I `APROVADO` na execução `1796953236`. O build Docker dos quatro serviços, `docker compose ... config --quiet` e `git diff --check` passaram. A suíte frontend existente permaneceu em 42/42 e o build Vite passou. As suítes Maven completas em containers foram tentadas com e sem socket Docker; os testes unitários passaram, mas as classes Testcontainers ficaram bloqueadas pelo alcance das portas efêmeras publicadas pelo Docker Desktop (`172.17.0.1:<porta> refused`).

### Aceitação final 37.3.3

A causa do bloqueio Maven foi corrigida no runner com `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`; Identity 1/1, Team 5/5, Project 6/6 e Planning 49/49 passaram com PostgreSQL 16 real. A–R foram reexecutados; o cenário integrado `run-operational-acceptance.py` aprovou 40 funcionários, 8 equipes, 12 projetos, quatro localidades, transportes, substituição/remoção de participações, operações coordenadas, exclusão/restauração e isolamento no run `1796995639`. Benchmark do agregado: cinco amostras, média 348,43 ms e 84.784 bytes. Relatório: `docs/BACKEND_OPERATIONAL_ACCEPTANCE.md`.

## Etapa 37.4 — transição operacional do frontend

Implementados `frontend/src/services/planningApi.js` e `frontend/src/features/projects/UnifiedProjectForm.jsx`. Projetos e Planejamento compartilham criação/edição com equipes e funcionários reais, participações `INHERITED`/`CUSTOM`, projeto sem recursos, idempotência, revisão e polling de operações `202`.

A interface ativa deixou de consultar propostas e de exibir cards, aprovação, descarte, fixed ou cadeados. O backend legado e seus dados continuam preservados. Validação local: 45 testes frontend aprovados e build Vite aprovado. Navegador real não estava disponível; a validação visual permanece pendente.

## Etapa 37.5 — timeline hierárquica e menus contextuais

Implementada a hierarquia operacional da visão Projetos: barra principal pelo período cadastral, projetos sem recursos visíveis com pendência âmbar e participações em linhas filhas expansíveis. Equipes e Funcionários continuam usando o mesmo renderer sem hierarquia artificial. Menus contextuais em portal conectam edição, participação, navegação e exclusão lógica aos fluxos existentes, com foco, Escape e fechamento externo. Drag-and-drop, resize, seleção coletiva e resolução contextual permanecem reservados às etapas posteriores.

### Refinamento de navegação contextual — 2026-12-16

As ações `Abrir em Projetos`, `Abrir em Equipes` e `Abrir em Funcionários` passaram a usar o identificador estável da entidade no hash, abrindo diretamente sua consulta de detalhes. A navegação permanece hash-based e cria uma entrada intermediária com o contexto do Planejamento antes de abrir a entidade.

O contexto preservado inclui período consultado, visão, zoom, densidade, largura da coluna, rolagem horizontal/vertical e projetos expandidos. O retorno usa o histórico do navegador e, portanto, mantém os comportamentos de voltar e avançar. Projetos e equipes reutilizam suas visões de detalhe existentes; funcionários passaram a possuir uma visão de detalhe contextual. Registros ausentes ou excluídos apresentam o `ErrorMessage` do Design System.

Não foram alterados contratos ou dados backend. A toolbar definitiva, drag-and-drop, seleção coletiva e resolução contextual continuam fora desta etapa.

## Aceitação final da Etapa 37.4

A validação manual do usuário aprovou a substituição operacional do fluxo de propostas: criação unificada, múltiplas equipes, projetos sem recursos, conflitos persistidos, edição coordenada, herança de períodos, atualização da timeline, barras conflitantes, `ConfirmDialog` e exclusão lógica.

Regressão técnica final: Identity 1/1, Team 5/5, Project 6/6 e Planning 50/50 testes aprovados com PostgreSQL real via Testcontainers e `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`; frontend 53/53 testes aprovados e build Vite aprovado. Os cenários distribuídos A–I e J–R foram reexecutados com serviços reais no ambiente isolado `teamflow-saga` e aprovados. A regressão confirmou CORS para `If-Match`, rejeição de origem não autorizada, `periodMode`, semântica `UPDATE`/`MOVE`/`RESIZE`, reconciliação, idempotência e exclusão lógica.

Foi corrigida uma proteção de compatibilidade: `periodMode` nulo ou ausente em uma participação existente não altera silenciosamente `INHERITED` para `CUSTOM`. Os avisos de Hikari/Surefire observados ocorrem durante o encerramento dos bancos efêmeros do Testcontainers; não produziram falhas nos relatórios. Ryuk permaneceu habilitado e não foram observados containers efêmeros órfãos. A timeline hierárquica e os menus contextuais são tratados na seção vigente da Etapa 37.5.

Regressão de encerramento em 16/12/2026: os cenários A–I foram aprovados no run `1797440245` e J–R no run `1797440299`, com os resultados preservados em `tests/distributed/results/`. As capacidades hierárquicas e contextuais foram posteriormente entregues na Etapa 37.5; permanecem reservados somente os itens explicitamente indicados na seção vigente.

## Etapa 37.6 — toolbar e navegação temporal — 2026-12-17

Implementada a toolbar temporal da timeline com escalas segmentadas de Semana, Mês e Trimestre, intervalo Personalizado, período anterior/seguinte e Hoje. Mês permanece como escala padrão. O intervalo personalizado é inclusivo e só substitui o período consultado quando está válido; durante a edição de um intervalo inválido, a interface preserva a última geometria válida e apresenta o diagnóstico sem emitir uma requisição inválida.

A consulta do `GET /planning/timeline` passou a usar o período selecionado. Busca e filtros contextuais são locais sobre o agregado carregado e não provocam chamadas adicionais. O contexto de escala e intervalo personalizado foi incluído na navegação contextual existente, preservando retorno ao Planejamento, preferências, visão, zoom, densidade, rolagem e linhas expandidas. Nenhum contrato backend ou dado operacional foi alterado.

A toolbar preserva `Localizar compromisso`, as visões de Projetos/Equipes/Funcionários, densidade, zoom e redimensionamento da coluna. Os controles reutilizam componentes e tokens existentes do Design System; drag-and-drop, resize de barras e seleção coletiva permanecem reservados à Etapa 37.7.

## Etapa 37.8 — transportes e conexões visuais — 2026-12-20

A Etapa 37.8 foi implementada sobre os contratos diretos e o motor de calendário existentes. A migration aditiva V8 registra associações opcionais entre transporte e projeto de origem/destino, sem criar dependência de banco entre microsserviços. A compatibilidade dos payloads legados foi preservada.

Decisões registradas:

- **37.8.1 — interação híbrida:** pendências usam menu contextual para completar a duração; transportes confirmados permitem mover e redimensionar com snap diário, prévia, datas resultantes, Escape e persistência ao concluir.
- **37.8.2 — conexões contextuais:** o vínculo explícito origem → transporte → destino é desenhado em SVG fino somente no hover ou seleção, sem inferência e sem bloquear ponteiros.
- **37.8.3 — reposicionamento assistido:** mudanças de projeto preservam os transportes existentes; eventual ajuste é explícito e direto, sem resolvedor geral.
- **37.8.4 — representação contextual:** o mesmo identificador, período e duração são usados nas visões de Projetos, Equipes e Funcionários, evitando duplicidade.
- **37.8.5 — transportes desnecessários:** pendências podem ser reavaliadas pelo contrato disponível; transportes confirmados são preservados e somente podem ser alterados ou cancelados por confirmação explícita.

Foram implementados o marcador pendente âmbar com ícone Tabler de caminhão, barra confirmada com geometria temporal, estado de conflito baseado no status/diagnóstico retornado, menu contextual, edição, cancelamento com `ConfirmDialog`, drag-and-drop, resize e conexões explícitas. A persistência reutiliza idempotência, revisão, polling de operações e reconciliação.

Evidências: frontend `77/77` testes, build Vite aprovado; Planning Service `50/50` testes aprovados em container Maven com Testcontainers e `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`; migration V8 validada pelo Flyway. A validação visual e física em navegador real não foi executada nesta sessão e permanece necessária para aceite manual.

Limitações reais: o contrato atual não retorna diagnóstico específico de transporte nem calcula necessidade, rota, duração ou pendência automaticamente após mudança de localidade. Conexões só aparecem quando as associações explícitas existem. Não foi implementado resolvedor geral de conflitos, atomicidade distribuída, undo/redo, mapas ou cálculo de rotas.

Validação executada: frontend 66/66 testes aprovados em 7 arquivos, incluindo transições semana/mês, períodos consecutivos, intervalo personalizado, busca/filtros sem requisição redundante e intervalo inválido; build Vite aprovado; `git diff --check` aprovado. A validação visual em navegador real após a toolbar não foi executada nesta sessão; alinhamento físico de sticky, calendário e coluna fixa permanece pendente de confirmação manual.

### Refinamentos de usabilidade — 2026-12-17

A toolbar passou a quebrar automaticamente por grupos funcionais, com `min-width: 0` nos containers e sem rolagem horizontal própria. Navegação temporal, escala, visão, busca/filtros e preferências permanecem agrupadas e preservam seus espaçamentos. O comportamento usa a largura real disponível do workspace, incluindo a redução causada pela sidebar, sem comprimir os controles abaixo de uma largura utilizável.

O cabeçalho da timeline passou a usar sempre períodos mensais derivados do motor de calendário existente, independentemente da escala selecionada. Cada mês visível ocupa exatamente a quantidade de colunas dos seus dias, com mês/ano na primeira linha e dia da semana na segunda. Isso cobre meses parciais, anos bissextos e viradas de ano sem larguras fixas ou alteração da geometria temporal.

Regressão executada: frontend 68/68 testes aprovados em 7 arquivos; build Vite e `git diff --check` aprovados. A inspeção em navegador real nas quatro resoluções e com sidebar expandida/compacta continua sendo a evidência manual pendente desta sessão.

## Etapa 37.7 — drag-and-drop, resize e seleção coletiva — 2026-12-17

Iniciada a implementação autorizada sobre o `TimelineView` existente. As barras agora distinguem clique de arraste, usam snap em dias inteiros, exibem prévia com datas, permitem cancelamento por Escape e possuem handles discretos para redimensionamento esquerdo/direito. O auto-scroll nas extremidades considera o scroll horizontal e o zoom atuais; nenhum `pointermove` realiza escrita.

Projetos geram comandos `MOVE`/`RESIZE` para `PUT /planning/projects/{id}` com revisão esperada e idempotência. Participações usam `PUT /planning/direct/allocations/{id}` com `expectedRevision` e `periodMode`. A implementação reutiliza a semântica backend existente: MOVE desloca recursos associados, RESIZE atualiza participações `INHERITED` e preserva `CUSTOM`. A seleção por Shift e Cmd/Ctrl é visual, permite movimento coletivo e elimina duplicação quando projeto e participações estão simultaneamente selecionados.

Não foi criado contrato coletivo novo. Operações coletivas são executadas como comandos individuais sequenciais; uma falha posterior pode produzir sucesso parcial, que é informado e seguido de recarga da timeline para reconciliação. Estados `202`, `409`, conflitos persistidos e recuperação permanecem tratados pelos clientes e operações existentes. Undo/redo, conexões visuais, resolução contextual e alterações backend não foram iniciados.

Validação local desta implementação: frontend 73/73 testes aprovados; build Vite aprovado; `git diff --check` aprovado. O comando `mvn` não está instalado no host, mas a suíte do Planning Service foi executada em `maven:3.9.11-eclipse-temurin-21`, com socket Docker e `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`: 50 testes, 0 falhas, 0 erros. Essa execução validou os testes de persistência com PostgreSQL real; a validação manual de uma escrita pela interface em navegador real continua pendente.

### Etapa 37.8 — refinamentos complementares

Implementados: criação unificada somente com nome, período automático de cinco dias, datas parciais, localidade opcional, localização e seleção automáticas após criação, handles contextuais, `IconUser` nas participações e conexões SVG projeto–participação. Não houve nova migration nem novo contrato coletivo; os vínculos usam somente `projectId` do agregado.

Frontend: 84/84 testes aprovados e build Vite aprovado. Project Service: 8/8 testes aprovados com Testcontainers. Planning Service: 50/50 testes aprovados com Testcontainers. Builds Docker do frontend, Project Service e Planning Service, Compose e smoke de saúde foram aprovados. A limitação de diagnósticos específicos e reavaliação automática de transportes permanece: os contratos atuais não expõem operação suficiente para inferir necessidade, rota ou cancelamento sem inventar regra. A validação visual em navegador real não foi executada nesta sessão.
