# TeamFlow — Registro de decisões de negócio

**Natureza:** registro histórico e referência de requisitos para o TCC de Engenharia de Software.  
**Versão:** 1.0 — consolidação de 09/12/2026.  
**Status:** decisões de produto aprovadas nas discussões de descoberta; validação operacional final pendente.  
**Fonte:** discussões de produto entre o responsável pelo TeamFlow e o assistente, prompts de implementação e relatórios do Codex reproduzidos na conversa. Não constitui auditoria do repositório nem evidência independente de execução.

## 1. Contexto e justificativa do produto

O TeamFlow é uma plataforma web SaaS B2B para planejamento operacional de equipes e funcionários em projetos simultâneos, inclusive em localidades distintas. O cenário que motivou o produto é uma operação sazonal com aproximadamente 40 integrantes e trabalhos concorrentes em três ou quatro cidades. Esse cenário é uma referência de descoberta, não uma restrição do produto nem resultado de validação empírica.

O problema gerencial consiste em decidir quem deve executar cada projeto, em quais períodos e em quais localidades, considerando compromissos concorrentes, indisponibilidades, deslocamentos, duração necessária e prazos. O objetivo é reduzir inconsistências de planejamento, antecipar entregas e aproveitar os recursos disponíveis, preservando a decisão final do gestor.

A unidade preferencial de alocação é a equipe, com possibilidade de intervenção individual. O planejamento é orientado por projetos, não por serviços, atividades produtivas ou indicadores de instalações. O sistema não pretende substituir um ERP, um sistema de RH ou a gestão da execução real dos trabalhos.

## 2. Método de registro e governança

As decisões foram discutidas individualmente, com apresentação de alternativas e escolha explícita pelo responsável pelo produto. Os identificadores RN-DEC-01 a RN-DEC-20 preservam a sequência adotada nas instruções ao Codex. As justificativas abaixo são sínteses do contexto e das alternativas discutidas; não são transcrições literais nem justificativas acadêmicas comprovadas. Onde a formulação original das alternativas não está disponível integralmente, elas são descritas como contrastes conceituais, sem reconstruir votos ou frases exatas.

**Aprovação de negócio** significa escolha do comportamento desejado. **Implementação** significa existência do comportamento no software. **Validação** exige evidência verificável de que o comportamento atende à regra. Esses três estados não são equivalentes.

## 3. Decisões aprovadas

### RN-DEC-01 — Organizações e segregação
**Decisão:** SaaS multi-organização com isolamento de dados. Cada organização possui seus funcionários, equipes, projetos e planejamentos. Não existe compartilhamento global de funcionários entre organizações.

**Alternativas consideradas:** aplicação restrita a uma empresa versus plataforma com organizações independentes. A opção aprovada mantém a possibilidade de atender empresas distintas sem misturar suas operações.

**Justificativa gerencial:** preservar autonomia, confidencialidade e responsabilidade sobre os recursos de cada empresa.

**Critério de aceitação:** uma organização não consegue consultar, modificar ou alocar recursos de outra; referências cruzadas são rejeitadas. O contexto organizacional temporário usado em desenvolvimento não equivale a autenticação segura.

### RN-DEC-02 — Funcionários, equipes e funções
**Decisão:** cadastro individual, função principal e possibilidade de exercer função distinta em cada equipe. Um funcionário pode integrar múltiplas equipes.

**Alternativas:** função exclusivamente individual, função exclusivamente vinculada à equipe ou modelo híbrido, aprovado.

**Justificativa:** refletir a flexibilidade operacional sem duplicar pessoas nem transformar o cadastro em sistema de RH.

**Critério:** um mesmo funcionário pode possuir vínculos distintos e funções específicas, mantendo identidade única e sem dupla contagem de disponibilidade.

### RN-DEC-03 — Alocação coletiva e individual
**Decisão:** a equipe é a unidade preferencial; sua alocação compromete os integrantes por padrão. O gestor pode excluir ou realocar temporariamente funcionários por período, inclusive individualmente, sem modificar os vínculos permanentes.

**Alternativas:** apenas equipes, apenas indivíduos ou modelo híbrido, aprovado.

**Justificativa:** combinar simplicidade de planejamento coletivo com flexibilidade diante de necessidades pontuais.

**Critério:** uma exceção temporária altera os compromissos do período, não a composição cadastral; o mesmo indivíduo não é contado duas vezes. A composição efetivamente confirmada deve permanecer registrada. Snapshots são a solução técnica adotada para preservar essa informação.

### RN-DEC-04 — Gravidade dos conflitos
**Decisão:** distinguir impossibilidades físicas bloqueantes de alertas operacionais que podem ser reconhecidos pelo gestor. Um funcionário em duas cidades simultaneamente constitui conflito bloqueante.

**Alternativas:** bloquear qualquer conflito, permitir qualquer conflito ou classificar por gravidade, aprovado.

**Justificativa:** evitar compromissos impossíveis sem eliminar a autonomia gerencial diante de restrições não impeditivas.

**Critério:** um conflito bloqueante impede a confirmação; alertas apresentam motivos compreensíveis e não impedem necessariamente a aprovação. A classificação de casos não explicitamente decididos deve ser documentada, sem transformar um conflito físico em alerta.

### RN-DEC-05 — Deslocamentos
**Decisão:** identificar automaticamente a necessidade de transporte quando equipes ou funcionários precisam mudar de localidade. Representar a necessidade como pendência, com lacuna no cronograma e indicação visual por ícone de caminhão. O gestor informa a duração em dias corridos.

**Alternativas:** registro totalmente manual, estimativa automática ou identificação automática com duração manual, aprovada.

**Justificativa:** tornar a logística visível sem depender de estimativas de viagem não verificadas, mapas ou GPS.

**Critério:** duração desconhecida não significa zero; o recurso fica indisponível durante transporte; a chegada condiciona o próximo compromisso. Uma proposta pode conter transporte pendente, mas a alocação dependente não pode ser confirmada como viável antes da definição e validação do deslocamento.

### RN-DEC-06 — Replanejamento assistido
**Decisão:** calcular impactos e sugerir novas datas quando alterações comprometerem o planejamento, inclusive após mudanças nos transportes. O gestor confirma as mudanças.

**Alternativas:** ajuste exclusivamente manual, sugestão assistida ou alteração automática; foi aprovada a sugestão assistida.

**Justificativa:** reduzir esforço de reorganização e preservar responsabilidade gerencial.

**Critério:** a proposta identifica compromissos afetados e alternativas; o planejamento confirmado permanece inalterado até aprovação explícita.

### RN-DEC-07 — Cronograma e unidade temporal
**Decisão:** planejamento com início previsto, duração necessária e prazo limite. Utilizar dias de calendário, incluindo fins de semana e feriados, sem distinção de turnos ou dias úteis no MVP.

**Alternativas:** datas rígidas, duração flexível sem prazo definido ou combinação de início, duração e prazo, aprovada.

**Justificativa:** representar a janela disponível para reorganização e a margem temporal, compatível com operações sazonais.

**Critério:** propostas respeitam a janela de planejamento e identificam prazos comprometidos. A semântica exata de início/fim inclusivos e chegada deve estar nos contratos técnicos. Não se presume produtividade diária.

### RN-DEC-08 — Continuidade da execução
**Decisão:** cada projeto pode exigir execução consecutiva ou permitir execução fracionada.

**Alternativas:** continuidade obrigatória para todos, fracionamento universal ou configuração por projeto, aprovada.

**Justificativa:** acomodar trabalhos que exigem presença contínua e trabalhos que toleram interrupções.

**Critério:** um projeto de cinco dias pode ocupar os dias 1–3 e 7–8 somente se permitir fracionamento. Espera e deslocamento não contam como execução; dias sobrepostos não são contados duas vezes.

### RN-DEC-09 — Revisão manual da duração
**Decisão:** ao adicionar, remover ou transferir funcionários ou equipes, oferecer revisão manual da duração dos projetos afetados. Não modificar a duração automaticamente.

**Alternativas:** duração invariável, ajuste automático por capacidade ou revisão pelo gestor, aprovada.

**Justificativa:** o impacto da composição sobre a duração depende de conhecimento operacional que não está representado no MVP.

**Critério:** o gestor consegue revisar a duração, consultar impactos e revalidar prazos. Nenhuma fórmula proporcional à quantidade de funcionários é aplicada automaticamente.

### RN-DEC-10 — Prioridade dos projetos
**Decisão:** prioridade manual baixa, normal, alta ou crítica, combinada com prazo e margem temporal.

**Alternativas:** somente prioridade manual, somente urgência calculada ou combinação de ambas, aprovada.

**Justificativa:** representar importância estratégica e urgência operacional sem permitir que prioridade ignore restrições físicas.

**Critério:** prioridades influenciam as alternativas, respeitando a hierarquia de objetivos da RN-DEC-16. Prioridade crítica não autoriza conflito bloqueante.

### RN-DEC-11 — Disponibilidade derivada
**Decisão:** funcionários ativos estão disponíveis por padrão, salvo compromissos, transporte ou indisponibilidade registrada. A disponibilidade é recalculada considerando vínculos, alocações e exceções.

**Alternativas:** cadastro manual integral, disponibilidade exclusivamente automática ou derivação automática com exceções manuais, aprovada.

**Justificativa:** evitar duplicação de manutenção do calendário e permitir restrições individuais reais.

**Critério:** consultar disponibilidade por período retorna resultado coerente com os compromissos e suas razões. Falha de comunicação não equivale a recurso disponível.

### RN-DEC-12 — Localidade única por projeto
**Decisão:** cada projeto possui uma única localidade. Trabalhos em cidades diferentes são projetos independentes.

**Alternativas:** localidade única, múltiplas localidades internas ou modelo híbrido; foi escolhida a localidade única.

**Justificativa:** simplificar o planejamento temporal e logístico, mantendo rastreabilidade por projeto.

**Critério:** o planejamento identifica uma localidade inequívoca para cada projeto. Dados legados com múltiplas localidades não devem ser descartados arbitrariamente.

### RN-DEC-13 — Quantidade desejada de pessoas
**Decisão:** não existe capacidade mínima obrigatória por padrão. O gestor pode informar uma quantidade desejada; insuficiência gera alerta não bloqueante e alternativas.

**Alternativas:** mínimo obrigatório, nenhuma informação de quantidade ou quantidade opcional, aprovada.

**Justificativa:** manter cadastro simples e permitir que o gestor avalie a adequação da equipe sem impor um modelo artificial de produtividade.

**Critério:** projeto sem quantidade desejada pode ser cadastrado; insuficiência sinaliza necessidade de avaliação. A ausência de mínimo não prova que qualquer quantidade de pessoas seja suficiente para executar o trabalho.

### RN-DEC-14 — Simplificação dos requisitos de projeto
**Decisão:** projetos não exigem competências, qualificações ou funções específicas como condições de alocação. Priorizar nome, localidade, início, duração, prazo e quantidade desejada opcional. Prioridade e continuidade são configurações do planejamento. Serviços cadastrados, quando existentes, são auxiliares.

**Alternativas:** requisitos detalhados de competências versus cadastro operacional simples; foi aprovado o segundo.

**Justificativa:** concentrar o MVP na organização de projetos e recursos, evitando transformar a descoberta em sistema de qualificação ou produtividade.

**Critério:** a ausência de competências cadastradas não impede a alocação. O motor planeja projetos, não serviços ou instalações. A decisão não elimina os campos temporais aprovados nas RN-DEC-07 e 08.

### RN-DEC-15 — Planejamento manual e automático
**Decisão:** permitir alocações manuais e geração automática de propostas por datas, recursos, disponibilidade, prioridades, prazos e deslocamentos. O gestor revisa, edita e confirma.

**Alternativas:** planejamento manual, automação com aplicação direta ou automação assistida, aprovada.

**Justificativa:** reduzir trabalho de organização de múltiplos projetos sem delegar ao sistema a autoridade final sobre compromissos.

**Critério:** a geração produz alocações concretas e não altera o planejamento confirmado. O gestor consegue revisar e aplicar alterações explicitamente.

### RN-DEC-16 — Hierarquia dos objetivos do planejamento
**Decisão:** a ordem aprovada é: (1) cumprir prazos; (2) respeitar prioridades; (3) antecipar entregas; (4) reduzir ociosidade; (5) minimizar deslocamentos desnecessários. Restrições bloqueantes não são negociáveis.

**Alternativas:** privilegiar isoladamente prazo ou utilização dos recursos versus abordagem balanceada com ordem explícita, aprovada.

**Justificativa:** favorecer compromissos de entrega e, subordinadamente, a eficiência operacional.

**Critério:** comparar alternativas de planejamento segundo essa ordem. Ordenar projetos por prazo ou prioridade não basta para demonstrar a qualidade da solução completa. A heurística não precisa garantir ótimo global. Fórmulas, desempates e metodologia de avaliação pertencem à documentação técnica e devem ser verificados.

### RN-DEC-17 — Preservação seletiva do planejamento
**Decisão:** o gestor pode fixar compromissos; o replanejamento automático preserva os fixados e pode sugerir alterações nos flexíveis. Representação visual futura por cadeado.

**Alternativas:** preservar todos os compromissos, reorganizar todos ou permitir fixação seletiva, aprovada.

**Justificativa:** conciliar estabilidade operacional com capacidade de absorver projetos urgentes.

**Critério:** gerar replanejamento após inserir um projeto urgente não altera compromissos fixados. Alterações flexíveis são apresentadas para aprovação.

### RN-DEC-18 — Projetos sem solução viável
**Decisão:** produzir o melhor planejamento viável encontrado e identificar projetos não atendidos, oferecendo alternativas justificadas: adicionar recursos, realocar recursos, revisar duração ou revisar prazo.

**Alternativas:** apresentar apenas projetos viáveis, programar todos com atrasos ou apresentar planejamento parcial acompanhado de alternativas, aprovada.

**Justificativa:** apoiar a resolução de insuficiências operacionais sem ocultar riscos ou prometer entregas impossíveis.

**Critério:** projetos inviáveis são explicitamente identificados; alternativas não alteram automaticamente recursos, duração ou prazo. A confirmação parcial não pode ser apresentada como atendimento completo.

### RN-DEC-19 — Localização inicial e trajetória
**Decisão:** cada organização possui cidade base. Equipes e funcionários assumem essa localização por padrão, com possibilidade de exceções iniciais. A localização planejada posterior deriva dos projetos e deslocamentos confirmados.

**Alternativas:** base única sem exceções, cadastro individual obrigatório ou base padrão com exceções, aprovada.

**Justificativa:** reduzir esforço de cadastro e representar equipes já distribuídas em cidades diferentes.

**Critério:** a localização inicial é resolvida de forma consistente, respeitando exceções; mudanças sucessivas de cidade consideram transporte e chegada. Localização planejada não significa rastreamento real. A ausência de informação necessária gera pendência explícita.

### RN-DEC-20 — Aprovação flexível
**Decisão:** o gestor pode aprovar integralmente, selecionar alterações ou editar propostas antes da aprovação. O sistema revalida conflitos e dependências antes de persistir.

**Alternativas:** aprovação integral, aprovação item a item ou aprovação flexível, aprovada.

**Justificativa:** reduzir o esforço de confirmação de dezenas de compromissos mantendo controle sobre mudanças específicas.

**Critério:** seleção incompatível é rejeitada; dependências entre alocações, transportes, cancelamentos e exceções são respeitadas; propostas obsoletas ou repetidas não são confirmadas indevidamente. Uma aprovação parcial não equivale à conclusão integral de um projeto.

## 4. Políticas operacionais transversais

| Tema | Política consolidada |
|---|---|
| Autoridade | O sistema recomenda; o gestor confirma. |
| Unidade de planejamento | Projeto, com períodos em dias de calendário. |
| Recursos | Equipes preferenciais, com exceções e alocações individuais. |
| Integridade | Impossibilidades físicas não podem ser aprovadas. |
| Logística | Necessidade identificada automaticamente, duração informada manualmente. |
| Histórico | Compromissos confirmados não mudam silenciosamente por alterações cadastrais. |
| Prazo | Projetos não atendidos ou parcialmente atendidos são identificados explicitamente. |
| Capacidade | Quantidade desejada opcional; sem cálculo automático de produtividade. |
| Segregação | Dados e recursos pertencem a uma organização. |
| Escopo | Planejamento de trabalho futuro; não comprovação da execução real. |

## 5. Evolução das decisões e exclusões do MVP

O registro inicial de descoberta privilegiava equipes inteiras com composição agregada, sem cadastro individual. A revisão de 25/11/2026 passou a admitir funcionários individuais, vínculos múltiplos e realocações temporárias. A regra atual é RN-DEC-02/03; o modelo anterior não deve ser tratado como requisito vigente.

A proposta inicial também discutia capacidade produtiva, competências, atividades e produção. A direção posteriormente aprovada excluiu produtividade automática, instalações e competências obrigatórias de projeto. O modelo vigente usa dias de execução e quantidade desejada opcional. A existência de campos legados não altera essa decisão.

Fora do escopo atual: folha de pagamento, recrutamento, gestão financeira, automação sem confirmação, estimativas automáticas de transporte, GPS, mapas, otimização global obrigatória, IA generativa e aplicativos móveis. Autenticação definitiva e dashboard visual são etapas posteriores, não funcionalidades descartadas.

## 6. Decisões técnicas separadas das regras de negócio

A arquitetura aprovada utiliza quatro microsserviços (Identity, Team, Project e Planning), Java/Spring Boot, REST, PostgreSQL com propriedade de dados por serviço, React/JavaScript/CSS e Docker Compose. Não foi aprovada a adoção de Micro Frontends; sua investigação é separada. TypeScript não integra a stack vigente deste projeto.

Snapshots persistentes, propostas versionadas, lock transacional PostgreSQL por organização e heurística determinística são mecanismos técnicos para atender regras gerenciais. Não constituem novas decisões de negócio. A implementação relatada não oferece transação distribuída nem garantia de ótimo global. A ausência dessas garantias precisa ser apresentada como limitação técnica, não confundida com autorização para aceitar conflitos conhecidos.

O cabeçalho X-Organization-Id é mecanismo temporário de desenvolvimento; não constitui autenticação ou autorização segura para produção.

## 7. Situação de validação no encerramento da etapa 3

Segundo o relatório do Codex recebido antes da etapa 4, foram executados 35 testes aprovados (Planning 24, Team 5, Project 5, Identity 1), com PostgreSQL real e Flyway. O benchmark de 40 recursos reportou redução de 102.710 para 410 chamadas ao Team Service. Esses dados são evidências relatadas, não reprodução independente. As medições de latência variaram e não devem ser generalizadas.

A matriz individual existente em docs/TESTING.md foi mencionada pelo Codex, mas seu conteúdo integral não foi disponibilizado nesta conversa. Portanto, este registro não atribui status definitivo a cada uma das 20 decisões. A tabela abaixo preserva os pontos de atenção explicitamente relatados e seus critérios de fechamento.

| Decisões relacionadas | Ponto a confirmar na aceitação |
|---|---|
| 02, 03, 11 | Exceções temporárias, disponibilidade e compartilhamento de integrantes. |
| 05, 06, 19 | Trajetória de localização e cadeia de transportes sucessivos. |
| 09 | Revisão manual da duração após movimentação de recursos; confirmação explícita ainda necessária. |
| 10, 15, 16, 18 | Comparação de soluções e aderência à hierarquia completa dos objetivos. |
| 17, 20 | Preservação de fixados e aprovação seletiva com dependências reais. |
| 01, 04, 20 | Falhas remotas, revalidação, isolamento e concorrência no cenário integrado. |

A ausência de teste remoto controlado de timeout foi relatada. A aceitação completa de 40 funcionários ainda não havia sido executada no momento desta consolidação. Não se declara o núcleo apto para o dashboard com base apenas neste documento.

## 8. Questões de detalhamento ainda sujeitas a registro

Não foram estabelecidas nesta consolidação novas regras para: resolução de sobreposição no mesmo local em casos não cobertos pela exclusividade física; escolha de quantidade de recursos quando o projeto não informa headcount desejado; precedência entre exceções de localização individual e coletiva eventualmente contraditórias; métricas exatas de ociosidade e de antecipação; convenção completa de fronteiras de datas; tratamento de registros históricos sem composição reconstruível. A documentação técnica existente pode conter decisões sobre esses pontos e deve ser consultada antes de alterá-los. Não inventar consenso retroativo.

## 9. Aplicação na documentação acadêmica

O registro sustenta as seções de caracterização do problema, levantamento de requisitos, delimitação do escopo, decisões de produto e critérios de avaliação do TCC. A seleção de alternativas constitui uma evidência do processo de descoberta, mas não substitui pesquisa com usuários, revisão bibliográfica ou validação em ambiente empresarial real.

O cenário sintético proposto para a etapa 4 (40 funcionários, oito equipes, 12 projetos iniciais, quatro cidades e aproximadamente 30 dias) é um desenho experimental, não uma regra de negócio. Resultados devem ser registrados separadamente após execução, incluindo entradas, ambiente, metodologia, resultados observados, limitações e defeitos encontrados.

## 10. Rastreabilidade e manutenção

Manter este documento como registro de decisões e consultar os arquivos abaixo no repositório:

| Documento | Responsabilidade |
|---|---|
| docs/PROJECT_BRIEF.md | Contexto, propósito e escopo do produto. |
| docs/REQUIREMENTS.md | Requisitos funcionais e não funcionais. |
| docs/BUSINESS_RULES.md | Regras operacionais normativas e suas condições. |
| docs/BUSINESS_DECISIONS.md | Histórico de escolhas, alternativas e justificativas (este documento). |
| docs/ARCHITECTURE.md | Decisões e mecanismos técnicos. |
| docs/TESTING.md | Matriz de rastreabilidade e evidências de testes. |
| docs/DASHBOARD_CONTRACTS.md | Contratos de consumo da interface. |
| docs/DEVELOPMENT_STATUS.md | Estado de implementação e pendências. |
| docs/ACCEPTANCE_RESULTS.md | Resultados da etapa 4, quando efetivamente produzidos. |

Ao revisar uma decisão, preservar sua versão anterior e registrar data, responsável, motivo, alternativa escolhida, impacto em requisitos, testes e critérios de aceitação. Não substituir silenciosamente decisões anteriores. Vincular os identificadores RN-DEC aos identificadores reais de requisitos, regras e testes após inspeção dos arquivos; não fabricar numeração ou referências.

### Histórico deste registro

| Versão | Data | Alteração |
|---|---|---|
| 1.0 | 09/12/2026 | Consolidação histórica das 20 decisões aprovadas e separação entre regras, implementação e evidências. |

## Registro posterior — Etapa 37.0

As decisões funcionais R01–R22 e seu contexto de migração estão em `docs/OPERATIONAL_REDESIGN.md`. Este documento continua preservando o histórico RN-DEC-01–RN-DEC-20; não houve substituição silenciosa de justificativas, alternativas ou evidências. A matriz de implementação futura deve distinguir decisão aprovada, implementação e validação experimental.

## Refinamentos aprovados — Etapa 37.8

O fluxo unificado aceita somente o nome como obrigatório e aplica período inicial de cinco dias inclusivos, sem criar “Projeto rápido”. Handles de resize aparecem apenas após seleção explícita. Participações usam `IconUser`; conexões projeto–participação usam exclusivamente `projectId` do agregado, ficam ocultas por padrão e não representam dependência temporal.
