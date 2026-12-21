# TeamFlow — Business Rules

**Status:** Consolidado para revisão das pendências
**Data:** 2026-11-24
**Escopo:** MVP  
**Documentos de origem:** `PROJECT_BRIEF.md` e `REQUIREMENTS.md`  
**Implementação:** incremental iniciada; regras de cadastro de equipes e projetos possuem implementação inicial

## 1. Identificação e conceitos fundamentais

### 1.1 Regras confirmadas

**RN-BR-001 — Projeto como unidade de planejamento**
O planejamento é orientado por projetos. Serviços são informações auxiliares dos projetos e não constituem a unidade principal de planejamento.

**RN-BR-002 — Recursos do planejamento**
Equipes e funcionários podem ser considerados individualmente na análise de participação em projetos.

**RN-BR-003 — Projetos simultâneos**  
Projetos podem ocorrer simultaneamente, inclusive em localidades diferentes.

**RN-BR-004 — Responsabilidade do gestor**  
O gestor cadastra e atualiza os dados operacionais e mantém a decisão final sobre as alocações.

**RN-BR-054 — Participação individual confirmada**
O produto deve permitir considerar funcionários individualmente, inclusive quando o funcionário participa de mais de uma equipe.

**RN-BR-055 — Deslocamento individual independente**
O deslocamento de um funcionário pode ocorrer independentemente do deslocamento da equipe à qual ele pertence.

**RN-BR-056 — Conflitos em múltiplos níveis**
O sistema deve permitir analisar conflitos envolvendo projetos, equipes e funcionários.

**RN-BR-057 — Confirmação explícita**
Nenhuma alteração de planejamento, inclusive alocação individual, deve ser aplicada sem aprovação explícita do gestor.

### 1.2 Regras que precisam de detalhamento

- O conjunto exato de entidades, estados e transições do planejamento ainda não foi fechado.
- Os perfis mínimos e as permissões correspondentes ainda precisam ser definidos.
- A representação de múltiplas organizações ainda depende de decisão sobre `organization_id` e segregação dos dados.

### 1.3 Decisões dependentes de aprovação

- Aprovar os perfis e permissões mínimos do MVP.
- Aprovar a representação de organizações no modelo operacional.

## 2. Regras de cadastro de equipes

### 2.1 Regras confirmadas

**RN-BR-005 — Identificação da equipe**  
Uma equipe deve possuir nome ou identificação.

**RN-BR-006 — Quantidade agregada**  
Uma equipe deve possuir a quantidade total de integrantes, sem exigir o cadastro dos nomes ou registros individuais.

**RN-BR-007 — Composição opcional**  
A composição por funções e respectivas quantidades pode ser registrada de forma agregada. Esse detalhamento é informativo e opcional.

**RN-BR-008 — Dados operacionais da equipe**  
Uma equipe pode possuir competências, qualificações, disponibilidade e situação atual cadastradas.

**RN-BR-009 — Proibição de divisão automática**  
O MVP não divide automaticamente uma equipe entre projetos.

### 2.2 Regras que precisam de detalhamento

- Quais campos são obrigatórios além do nome ou identificação.
- Quais valores e estados são válidos para a situação atual da equipe.
- Como registrar disponibilidade parcial, indisponibilidade ou alterações futuras da equipe.
- Como tratar a edição de uma equipe que já possui alocações ou transportes.

### 2.3 Decisões dependentes de aprovação

- Aprovar o conjunto mínimo de informações obrigatórias do cadastro.
- Aprovar os estados permitidos para a situação da equipe.

## 3. Regras de competências e qualificações

### 3.1 Regras confirmadas

**RN-BR-010 — Associação à equipe**  
Competências e qualificações podem ser associadas a uma equipe.

**RN-BR-011 — Compatibilidade com o projeto**  
As competências e qualificações cadastradas para a equipe devem ser consideradas ao avaliar sua compatibilidade com as exigências de um projeto.

**RN-BR-012 — Composição não altera cálculo**  
O detalhamento opcional da composição por funções não cria, por si só, qualquer cálculo automático adicional.

### 3.2 Regras que precisam de detalhamento

- Como competências e qualificações serão cadastradas, nomeadas e mantidas.
- Se uma exigência de projeto será obrigatória, recomendada ou apenas informativa.
- Como será feita a comparação entre uma exigência e uma competência ou qualificação da equipe.
- Como tratar níveis, validade, equivalência ou ausência de uma qualificação.

### 3.3 Decisões dependentes de aprovação

- Aprovar o vocabulário e a estrutura mínima de competências e qualificações.
- Aprovar os critérios que definem atendimento ou não atendimento de uma exigência.

## 4. Regras de cadastro de projetos

### 4.1 Regras confirmadas

**RN-BR-013 — Identificação e contexto do projeto**  
Um projeto pode possuir nome ou identificação, cliente quando aplicável, localidade e descrição do serviço.

**RN-BR-014 — Datas e duração separadas**  
Data prevista de início, data prevista de término, duração estimada do projeto e informações auxiliares de serviços são informações distintas. O sistema não deve presumir que uma seja automaticamente calculada a partir de outra.

**RN-BR-015 — Exigências do projeto**  
Um projeto pode registrar competências e qualificações necessárias.

**RN-BR-016 — Projetos simultâneos**  
O cadastro deve permitir projetos simultâneos em localidades diferentes.

### 4.2 Regras que precisam de detalhamento

- Como tratar projetos com mais de uma equipe.
- Como tratar projetos com mais de uma etapa.
- Como tratar projetos com mais de uma localidade.
- Como relacionar a duração do projeto e as informações auxiliares de serviços à alocação.
- Quais validações mínimas são necessárias para criar ou editar um projeto.

### 4.3 Decisões dependentes de aprovação

- Aprovar a precedência entre datas previstas e duração estimada quando houver divergência.
- Aprovar se a duração informada pertence ao projeto, a uma informação auxiliar ou à alocação.
- Aprovar a forma de representar múltiplas equipes, etapas ou localidades.

## 5. Regras de duração e informações auxiliares

### 5.1 Regras confirmadas

**RN-BR-017 — Duração informada do projeto**
A duração informada representa a quantidade de dias considerada necessária para o planejamento de um projeto. Serviços podem manter informações auxiliares de duração.

**RN-BR-018 — Informação manual**  
O gestor informa manualmente a duração ou o período relevante do projeto com base em sua avaliação operacional.

**RN-BR-019 — Dias inteiros**  
As durações e períodos de planejamento são expressos em dias inteiros.

**RN-BR-020 — Sem cálculo de produção**  
O sistema não calcula produtividade, instalações por dia, produção por integrante ou capacidade produtiva para determinar a duração do serviço.

### 5.2 Regras que precisam de detalhamento

- Como tratar a diferença entre duração estimada do projeto e informações auxiliares de serviços quando ambas forem informadas.
- Como tratar alterações na duração depois de uma alocação confirmada.
- Como validar valores nulos, zero ou negativos.

### 5.3 Decisões dependentes de aprovação

- Aprovar a regra de precedência quando datas e duração estimada do projeto divergirem.
- Aprovar as regras de alteração da duração ou das informações auxiliares após confirmação da alocação.

## 6. Regras de calendário

### 6.1 Regras confirmadas

**RN-BR-021 — Unidade de calendário**  
O planejamento utiliza dias inteiros de calendário.

**RN-BR-022 — Equivalência das datas**  
Segundas-feiras, sábados, domingos e feriados contam como dias normais. Não há diferenciação entre dias úteis, fins de semana e feriados no MVP.

**RN-BR-023 — Aplicação uniforme**  
A regra de dias de calendário aplica-se a projetos, alocações, transportes e disponibilidade.

**RN-BR-024 — Período comprometido**  
As datas inicial e final de uma alocação representam o período em que o recurso está comprometido com o projeto.

### 6.2 Regras que precisam de detalhamento

- Como contar o intervalo quando as datas inicial e final forem iguais.
- Como validar uma data final anterior à data inicial.
- Como exibir ou tratar datas de fusos horários diferentes, caso esse cenário seja necessário.

### 6.3 Decisões dependentes de aprovação

- Aprovar a regra de inclusão das datas inicial e final no intervalo de uma alocação.
- Aprovar o tratamento de qualquer necessidade futura de múltiplos calendários.

## 7. Regras de alocação

### 7.1 Regras confirmadas

**RN-BR-025 — Alocação orientada por projeto**
Uma alocação representa o compromisso de uma equipe ou funcionário com um projeto durante determinado período.

**RN-BR-026 — Dados mínimos**  
Uma alocação deve relacionar projeto, recurso envolvido e período de alocação. A obrigatoriedade e a forma de relacionar equipe e funcionário ainda precisam ser definidas.

**RN-BR-027 — Operação manual**  
O gestor cria e edita alocações manualmente, com apoio do sistema para consultar disponibilidade e identificar conflitos.

**RN-BR-028 — Integridade da equipe**
Quando uma equipe for alocada, a regra de comprometimento da equipe inteira continua válida. O sistema não deve fracionar automaticamente uma equipe sem regra aprovada. Essa regra não impede que funcionários sejam analisados ou alocados individualmente.

**RN-BR-029 — Confirmação do gestor**  
Uma alocação ou alteração de planejamento só é efetivada após confirmação do gestor.

### 7.2 Regras que precisam de detalhamento

- Quais dados podem ser editados depois que a alocação foi confirmada.
- Como tratar duas alocações da mesma equipe com períodos parcialmente sobrepostos.
- Quais conflitos impedem a confirmação e quais permitem prosseguir após confirmação adicional.
- Como tratar alocações de projetos com múltiplas etapas ou localidades.

### 7.3 Decisões dependentes de aprovação

- Aprovar a classificação de cada conflito como bloqueio ou alerta.
- Aprovar as regras para alteração e cancelamento de alocações confirmadas.

## 8. Regras de disponibilidade

### 8.1 Regras confirmadas

**RN-BR-030 — Disponibilidade dos recursos**
A disponibilidade relevante pode existir no nível da equipe e no nível individual. O modelo, as exceções e a relação entre os dois níveis ainda precisam ser definidos.

**RN-BR-031 — Consulta antes da confirmação**  
O gestor deve poder consultar a disponibilidade dos recursos envolvidos antes de confirmar uma alocação.

**RN-BR-032 — Compromissos considerados**  
Projetos alocados e eventos de transporte de equipes ou funcionários são compromissos que devem ser considerados na análise da disponibilidade.

### 8.2 Regras que precisam de detalhamento

- Como cadastrar a disponibilidade inicial de uma equipe.
- Como representar disponibilidade parcial ou mudanças futuras.
- Como representar ausências da equipe.
- Como tratar exceções autorizadas de disponibilidade.
- Como a disponibilidade é afetada por um transporte no dia de chegada.

### 8.3 Decisões dependentes de aprovação

- Aprovar o modelo de disponibilidade da equipe.
- Aprovar as exceções permitidas e quem pode autorizá-las.
- Aprovar se a equipe fica disponível no dia de chegada do transporte.

## 9. Regras de transporte e deslocamento

### 9.1 Regras confirmadas

**RN-BR-033 — Evento próprio**  
O transporte é um evento próprio do planejamento, separado da alocação do projeto.

**RN-BR-034 — Dados do transporte**  
Um deslocamento registra o recurso envolvido, localidade de origem, localidade de destino, data de início e duração estimada em dias inteiros. O recurso pode ser uma equipe ou um funcionário.

**RN-BR-035 — Duração manual**  
A duração do transporte é informada manualmente pelo gestor.

**RN-BR-036 — Indisponibilidade durante deslocamento**  
O recurso envolvido fica indisponível para compromissos incompatíveis durante o período do deslocamento.

**RN-BR-037 — Chegada antes do próximo serviço**  
O recurso envolvido não pode iniciar outro compromisso incompatível antes de concluir o deslocamento e chegar ao destino, conforme regra ainda pendente.

**RN-BR-038 — Sem cálculo de rota**  
O MVP não calcula automaticamente rotas, distâncias ou tempos de deslocamento e não depende de serviços de mapas.

### 9.2 Regras que precisam de detalhamento

- Como contar o dia de início e o dia de término do transporte.
- Se o dia de chegada deixa a equipe disponível para iniciar outro serviço.
- Como tratar múltiplos deslocamentos consecutivos.
- Como tratar deslocamentos entre etapas ou localidades do mesmo projeto.
- Como tratar alterações na duração de um transporte já relacionado a uma alocação.

### 9.3 Decisões dependentes de aprovação

- Aprovar a disponibilidade da equipe no dia de chegada.
- Aprovar a regra de bloqueio ou alerta para um serviço que começa no dia de chegada.
- Aprovar as regras para múltiplos deslocamentos e deslocamentos entre etapas.

## 10. Regras de conflitos e incompatibilidades

### 10.1 Regras confirmadas

**RN-BR-039 — Identificação de conflitos**  
O sistema identifica situações que impeçam ou comprometam uma alocação.

**RN-BR-040 — Tipos iniciais**  
As situações identificadas podem incluir projeto, equipe ou funcionário comprometido com outro projeto, deslocamento incompatível, indisponibilidade e competências ou qualificações não atendidas.

**RN-BR-041 — Explicação**  
O sistema apresenta ao gestor o motivo de cada incompatibilidade identificada.

**RN-BR-042 — Não confundir identificação com bloqueio**  
A identificação de um conflito não define, por si só, se a alocação será bloqueada. Essa consequência depende de regra ainda pendente.

### 10.2 Regras que precisam de detalhamento

- Como definir sobreposição entre períodos de alocação.
- Como diferenciar conflito de período, indisponibilidade, competência e transporte em todos os casos.
- Como tratar conflitos entre dois eventos de transporte.
- Como tratar múltiplas etapas ou localidades.
- Como registrar e explicar conflitos simultâneos.

### 10.3 Decisões dependentes de aprovação

- Aprovar quais conflitos bloqueiam uma alocação.
- Aprovar quais conflitos podem ser aceitos mediante confirmação do gestor.
- Aprovar se deve existir justificativa adicional para aceitar um alerta.

## 11. Regras de sugestões de alocação

### 11.1 Regras confirmadas

**RN-BR-043 — Funcionalidade assistida**  
O sistema pode apresentar sugestões para ajudar o gestor a encontrar equipes disponíveis. A funcionalidade tem prioridade `SHOULD` no documento de requisitos.

**RN-BR-044 — Dados considerados**  
As sugestões devem considerar dados reais cadastrados, como disponibilidade, período solicitado, competências, qualificações, compromissos e deslocamentos.

**RN-BR-045 — Justificativa**  
As sugestões devem apresentar justificativas compreensíveis.

**RN-BR-046 — Confirmação manual**  
O gestor seleciona e confirma a sugestão; a sugestão não altera o planejamento automaticamente.

**RN-BR-047 — Sem otimização complexa**  
O MVP não executa otimização automática complexa.

### 11.2 Regras que precisam de detalhamento

- Critérios mínimos para uma equipe aparecer como candidata.
- Forma de ordenar ou priorizar sugestões.
- Comportamento quando nenhuma equipe atender aos critérios.
- Dados que devem aparecer na justificativa.
- Tratamento de sugestões desatualizadas depois de uma alteração no planejamento.

### 11.3 Decisões dependentes de aprovação

- Aprovar a prioridade efetiva da funcionalidade `SHOULD` no MVP.
- Aprovar os critérios mínimos de seleção e ordenação.
- Aprovar se uma sugestão parcialmente compatível pode ser exibida como alerta.

## 12. Regras de confirmação e alterações

### 12.1 Regras confirmadas

**RN-BR-048 — Confirmação explícita**  
Nenhuma alteração de planejamento deve ser executada automaticamente sem confirmação do gestor.

**RN-BR-049 — Alocação manual**  
As alocações são manuais, mesmo quando o sistema oferece apoio ou sugestão.

**RN-BR-050 — Edição pelo gestor**  
O gestor pode cadastrar e atualizar equipes, projetos e alocações conforme as permissões definidas.

### 12.2 Regras que precisam de detalhamento

- Quais alterações exigem nova verificação de conflitos.
- Se editar um projeto deve revalidar alocações já existentes.
- Como tratar uma confirmação quando existem alertas não bloqueantes.
- Como cancelar, desfazer ou corrigir uma alteração confirmada.

### 12.3 Decisões dependentes de aprovação

- Aprovar o fluxo de confirmação quando houver alertas.
- Aprovar as regras de edição, cancelamento e correção de alterações confirmadas.

## 13. Regras de histórico e auditoria

### 13.1 Regras confirmadas

**RN-BR-051 — Alterações relevantes**  
Alterações relevantes de planejamento devem ser registradas.

**RN-BR-052 — Responsável e momento**  
O registro deve identificar o responsável pela alteração e a data e horário em que ela ocorreu.

**RN-BR-053 — Validação de dados**  
Os dados informados devem ser validados antes de serem aceitos pelo sistema.

### 13.2 Regras que precisam de detalhamento

- Quais alterações são consideradas relevantes.
- Quais dados anteriores e posteriores devem ser preservados.
- Por quanto tempo o histórico deve ser mantido.
- Quem pode consultar o histórico.
- Como tratar correções administrativas e alterações rejeitadas.

### 13.3 Decisões dependentes de aprovação

- Aprovar o nível mínimo de detalhe do histórico.
- Aprovar retenção, consulta e tratamento de registros de auditoria.

## 14. Pendências e decisões necessárias

### 14.1 Pendências documentadas

As seguintes decisões continuam abertas e não devem ser inferidas:

1. Informações obrigatórias e estados válidos no cadastro de equipes.
2. Cadastro, níveis, validade e comparação de competências e qualificações.
3. Projetos que exigem mais de uma equipe.
4. Projetos com múltiplas etapas ou localidades.
5. Precedência entre data prevista de início, data prevista de término, duração estimada do projeto e informações auxiliares de serviços.
6. Inclusão das datas inicial e final no intervalo de alocação.
7. Disponibilidade parcial, ausências e alterações futuras da equipe.
8. Exceções de disponibilidade e respectivas autorizações.
9. Regra para a disponibilidade da equipe no dia de chegada do transporte.
10. Tipos de conflito que bloqueiam uma alocação.
11. Tipos de conflito que permitem prosseguir mediante confirmação.
12. Necessidade de justificativa adicional para aceitar alertas.
13. Critérios, ordenação e prioridade efetiva das sugestões `SHOULD`.
14. Perfis e permissões mínimos.
15. Representação de organizações e eventual `organization_id`.
16. Limites, responsabilidades e quantidade dos microsserviços.
17. Comunicação, autenticação e propriedade dos dados entre serviços.
18. Como identificar e cadastrar funcionários.
19. Se um funcionário pode pertencer a várias equipes simultaneamente, inclusive com funções diferentes.
20. Como representar a disponibilidade individual.
21. Como funciona a alocação individual em relação à alocação da equipe.
22. Se uma alocação individual pode existir sem alocação prévia da equipe.
23. Como representar o deslocamento individual.
24. Como identificar conflitos quando uma pessoa participa de múltiplas equipes.
25. Como tratar conflitos entre datas, localidades, projetos e deslocamentos.
26. Quando um conflito bloqueia uma operação e quando gera apenas alerta.

### 14.2 Decisões que dependem de aprovação

O responsável pelo produto deve aprovar, no mínimo:

- a precedência entre datas e duração estimada;
- as regras de início e término dos intervalos de alocação;
- o tratamento do dia de chegada do transporte;
- a classificação de conflitos como bloqueio ou alerta;
- o fluxo de confirmação quando houver alertas;
- o tratamento de projetos com múltiplas equipes, etapas ou localidades;
- o modelo de disponibilidade e suas exceções;
- os critérios mínimos e a prioridade das sugestões;
- os perfis e permissões do MVP;
- o nível de detalhe e retenção do histórico.

### 14.3 Rastreabilidade com `REQUIREMENTS.md`

| Regra ou grupo de regras | Requisitos relacionados | Situação |
|---|---|---|
| Projeto como unidade e recursos equipe/funcionário | RF-004 a RF-010, RF-050 a RF-055, RF-027 | Correspondente; detalhamento individual pendente |
| Competências e qualificações da equipe e do projeto | RF-007, RF-012, RF-036 | Correspondente; critérios de comparação pendentes |
| Cadastro e alterações manuais pelo gestor | RF-004, RF-009, RF-011, RF-021, RF-023, RF-028, RF-043 | Correspondente; permissões e confirmações pendentes |
| Cadastro de projetos e datas separadas | RF-011 a RF-018 | Correspondente; precedência pendente |
| Duração informada e serviços auxiliares | RF-015, RF-016 | Correspondente; precedência e relação com alocação pendentes |
| Calendário e período de alocação | RF-019 a RF-024 | Correspondente; regras de intervalo pendentes |
| Disponibilidade de equipes e funcionários | RF-008, RF-024, RF-034, RF-050 a RF-054 | Correspondente; modelo individual e relação entre níveis pendentes |
| Transporte de equipes e funcionários | RF-028 a RF-033, RF-053 | Correspondente; modelo individual e dia de chegada pendentes |
| Conflitos envolvendo projetos, equipes e funcionários | RF-025, RF-034 a RF-039, RF-054 | Correspondente; regras de identificação, bloqueio e alerta pendentes |
| Sugestões assistidas | RF-040 a RF-044 | Correspondente; prioridade `SHOULD` e critérios pendentes |
| Confirmação e alterações | RF-021, RF-023, RF-043, RF-044 | Correspondente; regras de confirmação com alertas pendentes |
| Histórico e auditoria | RF-048, RNF-018 | Correspondente; escopo do histórico pendente |
| Validação dos dados informados | RNF-015 | Correspondente; regras de validação pendentes |

### 14.4 Regras sem requisito correspondente completo

Não foi identificada regra operacional confirmada sem qualquer referência no `REQUIREMENTS.md`. A regra RN-BR-020 possui referência apenas como restrição de escopo nas premissas do documento, sem um requisito funcional dedicado. Alguns outros detalhes permanecem apenas parcialmente cobertos e dependem de refinamento:

- RN-BR-020: a proibição de cálculos de produtividade, instalações por dia ou capacidade produtiva está registrada como limite de escopo, não como requisito funcional independente;
- equipes diferentes podem ter durações de transporte diferentes para trajetos semelhantes;
- a forma de contar início e término de cada evento de transporte;
- a diferença entre duração estimada e quantidade de dias de serviço quando ambas forem informadas;
- retenção e nível de detalhe do histórico;
- exceções de disponibilidade.

Esses pontos estão registrados como pendências neste documento e não devem ser convertidos em comportamento implícito.

## 15. Decisões consolidadas RN-DEC-01 a RN-DEC-20

Esta seção registra as decisões aprovadas nesta etapa e substitui, nos pontos conflitantes, as pendências e regras anteriores das seções 1 a 14. Pendências não conflitantes permanecem válidas.

Para o núcleo operacional ficam aprovadas: organizações isolam todos os dados; funcionários podem pertencer a várias equipes e ter papel por vínculo; alocação coletiva compromete os integrantes, com exceções temporárias sem alteração da composição original; conflitos físicos são bloqueantes e problemas operacionais são alertas explicáveis; transporte pode ficar pendente sem duração e não deve ser tratado como duração zero; projetos têm início previsto, duração manual, prazo, prioridade, continuidade e capacidade desejada opcional; todos os dias do calendário têm o mesmo peso; localização é única por projeto; compromissos fixados são preservados; propostas e replanejamentos exigem confirmação do gestor.

### 10.1 Intervalos e transição de composição

O MVP usa períodos inclusivos. Uma alteração posterior de membership não reescreve alocações já persistidas, pois allocations armazenam o recurso e o período no Planning Service. A composição atual da equipe é consultada para novas validações, enquanto o histórico de compromissos permanece no Planning Service.

### 10.2 Classificação operacional implementada

Sobreposição de alocações é `BLOCKING`. Transporte sem duração é `PLANNING_PENDING` e impede considerar o planejamento plenamente validado, mas não é convertido automaticamente em bloqueio físico sem a confirmação dos dados faltantes. A classificação detalhada de chegada, indisponibilidade de equipe e conflitos derivados de múltiplas equipes continua pendente.

### 10.3 Limites

Não há cálculo de produtividade, estimativa de distância, GPS, autenticação definitiva, otimização matemática ou aplicação automática de propostas. A heurística inicial é assistiva e determinística.

## 16. Transição operacional aprovada — Etapa 37.0

As regras anteriores sobre confirmação, propostas, compromissos fixados e conflitos bloqueantes permanecem preservadas para histórico e compatibilidade. A direção vigente para a migração é R01–R22: conflitos operacionais poderão ser persistidos, mas datas inválidas, referências inexistentes, violações de organização e falta de autorização continuam rejeitadas. A alteração normativa só deve ser aplicada por etapa autorizada, com contratos e testes correspondentes; não inferir a nova persistência no código atual.

## Etapa 37.2 — aplicação controlada de R20

O fluxo de edição direta distingue validação estrutural de diagnóstico operacional. Alocações e transportes estruturalmente válidos podem ser salvos com sobreposições, indisponibilidades, transporte pendente ou outras incompatibilidades representadas em `allocation_diagnostics`. Esses diagnósticos não são equivalentes a autorização, disponibilidade ou execução real.

Datas inválidas, referências inexistentes, referências de outra organização, revisão obsoleta e falhas indispensáveis de comunicação continuam rejeitando a operação. O fluxo legado de propostas mantém sua semântica anterior durante a transição e não deve ser interpretado como implementação de R20.

### Completude e diagnóstico — Etapa 37.2.1

Uma consulta remota incompleta não pode fundamentar uma conclusão de disponibilidade ou ausência de conflito. A avaliação é completa somente após todas as páginas necessárias e dados dependentes disponíveis. Falhas posteriores à validação estrutural resultam em pendência operacional explícita; falhas indispensáveis à integridade estrutural rejeitam a operação sem alteração parcial.

### Criação unificada — Etapa 37.3

A criação unificada preserva o projeto como entidade cadastral do Project Service e as participações como entidades do Planning Service. Projetos sem recursos são estruturalmente válidos e permanecem como pendência operacional. Conflitos não acionam compensação. Falhas técnicas na persistência das participações podem acionar exclusão lógica compensatória do projeto, condicionada à identidade da operação e à revisão remota; se a compensação falhar, a operação permanece recuperável e não é apresentada como concluída.

### Aplicação técnica — Etapa 37.3.2

Conflitos operacionais não provocam compensação; referências inválidas, isolamento organizacional, intervalos inválidos e revisões obsoletas continuam rejeitados. Movimentações usam dias de calendário. `INHERITED` acompanha o projeto e `CUSTOM` não é alterado por redimensionamento. Mudanças de localidade não calculam duração de transporte. Este registro diferencia implementação e evidência experimental das decisões de negócio R01–R22.

### Aceitação backend — Etapa 37.3.3

As regras de períodos inclusivos, `INHERITED`/`CUSTOM`, persistência de conflitos, isolamento organizacional, exclusão lógica, restauração, snapshots e transportes manuais foram exercitadas com PostgreSQL e serviços reais. A aceitação não altera as regras históricas de propostas ou `fixed`; esses elementos permanecem compatíveis até a etapa de transição autorizada.

### Refinamentos da Etapa 37.8

Na criação unificada, o nome do projeto é o único campo obrigatório. Localidade, recursos, cliente, descrição, quantidade desejada e datas são opcionais. A criação sem datas recebe um período inclusivo de cinco dias, completando datas parciais por quatro dias; intervalos invertidos continuam inválidos. A persistência normaliza datas antes de gravar e não cria períodos nulos. Projetos sem localidade permanecem válidos, mas não fornecem base para inferir origem, destino ou compatibilidade logística.
