# TeamFlow — Redesenho operacional

**Etapa:** 37.0 — auditoria e consolidação documental  
**Data:** 2026-12-10  
**Status:** decisões funcionais aprovadas; implementação desta direção não iniciada

## 1. Escopo e precedência

As decisões R01–R22 registradas neste documento representam a nova direção operacional aprovada após as revisões funcionais. Elas suspendem a execução da Etapa 36.4.5 e das etapas posteriores do roadmap anterior até que a migração seja autorizada etapa por etapa.

O conteúdo anterior de `BUSINESS_RULES.md`, `BUSINESS_DECISIONS.md`, `DASHBOARD_DECISIONS.md` e `DASHBOARD_IMPLEMENTATION_PLAN.md` permanece como histórico. Quando houver conflito, R01–R22 são a referência de produto vigente para o novo fluxo; entidades, endpoints, tabelas e registros antigos não são removidos automaticamente.

Esta documentação não autoriza implementação. A implementação continua condicionada à autorização explícita de cada etapa do roadmap revisado.

## 2. Registro consolidado das decisões

### R01 — Edição direta

Alterações realizadas pelo usuário devem ser salvas automaticamente depois de cada operação concluída. Não existe aprovação global do planejamento. R20 prevalece sobre regras anteriores que impediam a persistência de conflitos operacionais.

### R02 — Menu rápido compacto

Clicar em uma barra abre somente ações contextuais, sem cabeçalho informativo redundante. Informações complementares podem aparecer no hover. As ações dependem do tipo do elemento; `Resolver conflito` aparece apenas quando existe conflito associado.

### R03 — Unificação de projetos e alocações

Para o usuário, projeto é o conceito principal. O fluxo não exige cadastrar projeto e depois criar uma alocação separada. O formulário rápido de alocação é referência para um formulário unificado. Projetos e alocações continuam entidades internas distintas, evitando alteração estrutural desnecessária. Projetos e Planejamento devem compartilhar criação e edição.

### R04 — Eliminação da interface de propostas

A UI deve remover Gerar proposta automática, listagens e cards de propostas, versões, aprovação integral/seletiva, indicadores de confirmado versus proposta, rascunhos nomeados e controles exclusivos do fluxo antigo. O conceito de compromisso fixado manualmente e seus cadeados também deve desaparecer da UI. Tabelas, endpoints, classes e registros históricos não devem ser excluídos automaticamente nesta etapa; suas dependências devem ser auditadas antes da descontinuação.

### R05 — Período compartilhado

Equipes associadas a um projeto herdam inicialmente o período do projeto. O gestor pode personalizar o período de participação de cada equipe. Compromissos individuais de funcionários continuam possíveis.

### R06 — Movimentação contextual

Arrastar projeto desloca seus recursos associados preservando durações e posições relativas. Arrastar equipe altera somente sua participação naquele projeto. Redimensionar projeto altera seu período e permite revisar recursos afetados; redimensionar equipe altera somente seu período de participação. Nenhuma dessas operações modifica permanentemente a composição cadastral da equipe.

### R07 — Resolução progressiva de conflitos

O algoritmo só é acionado quando o usuário seleciona `Resolver conflito`. Primeiro busca soluções localizadas com menor impacto em outros projetos; o usuário pode pedir análise abrangente. Alternativas reais devem ser selecionáveis e visualizáveis na timeline em `Original`, `Prévia` e `Comparação`. Selecionar não persiste; aplicar exige confirmação explícita e revalidação. Alternativas obsoletas não podem ser aplicadas.

### R08 — Painel inferior e modo de foco

A resolução usa painel inferior temporário, recolhível/expansível. Ao abrir, a timeline perde nitidez e o foco vai para alternativas. Ao selecionar uma alternativa, itens afetados recuperam nitidez e destaque; não afetados recebem opacidade reduzida e leve desfoque; a prévia atualiza. Clique fora ou Escape cancela a prévia, fecha o painel e remove o foco visual sem remover o conflito salvo.

Parâmetros de referência, ainda sujeitos a validação visual: desfoque inicial 3 px, opacidade inicial 45%, desfoque secundário 1,5 px, opacidade secundária 25%, transição 220 ms e abertura 240 ms.

### R09 — Recuperação do planejamento

O planejamento deve ser recuperável após fechar o navegador, recarregar ou interrupção. Planejamentos com conflitos são persistidos no servidor conforme R20. Alterações ainda não confirmadas podem ter recuperação local complementar, sem criar propostas ou rascunhos nomeados. Futuramente a recuperação será vinculada ao usuário autenticado e à organização.

### R10 — Histórico de operações

Implementar futuramente histórico híbrido: histórico permanente, desfazer/refazer, painel lateral direito temporário, ordem cronológica inversa, valores anterior/posterior, localização de compromissos relacionados e responsável autenticado. Atalhos: Cmd/Ctrl+Z e Cmd/Ctrl+Shift+Z. Movimentações coletivas são uma operação lógica. Desfazer executa operação inversa validada sem apagar histórico.

### R11 — Navegação contextual

Projetos é o módulo cadastral; Planejamento é o centro operacional. Futuramente será possível abrir planejamento a partir de Projetos, abrir projeto a partir da timeline, retornar preservando contexto, abrir planejamento a partir de Equipes/Funcionários e localizar compromissos a partir do histórico. Período, zoom, densidade, filtros e referência temporal devem ser preservados quando possível.

### R12 — Timeline hierárquica

Na visão Projetos existe uma barra principal por projeto e níveis expansíveis de equipes e funcionários. Projetos começam recolhidos; conflitos e pendências permanecem visíveis. A seta expande/recolhe recursos; a barra abre menu rápido. As visões independentes de Equipes e Funcionários são preservadas.

### R13 — Projetos sem recursos

Projetos podem existir sem equipes ou funcionários. A ausência é pendência âmbar, não conflito bloqueante. O formulário unificado prioriza nome, localidade, início, fim, equipes, funcionários individuais opcionais e períodos personalizados. Duração é inclusiva. Prioridade, prazo, quantidade desejada e observações entram conforme compatibilidade com requisitos e contratos.

### R14 — Exclusão lógica

Projetos são excluídos logicamente e de forma reversível. Histórico e dados necessários à recuperação permanecem. A exclusão integral exige confirmação e exibição de impactos. Remover equipe ou funcionário afeta apenas sua participação no projeto. Desfazer exige revalidação; transportes associados devem ser reavaliados. A UI operacional não oferece exclusão física.

### R15 — Seleção múltipla

Implementar futuramente Shift+clique para alternar seleção, Cmd/Ctrl+clique para intervalo na mesma linha, seleção retangular por área vazia, movimento coletivo, Escape e clique vazio para limpar. A alternativa por teclado deve existir. Durações e posições relativas são preservadas, projetos/recursos selecionados não são movidos duas vezes e operações coletivas formam uma unidade lógica registrada.

### R16 — Transportes

Mudanças de localidade geram detecção automática de necessidade de transporte; duração permanece manual. O transporte é conexão discreta entre compromissos, com caminhão, inclusive quando definido; extensão visual não estima duração. Menu rápido apresenta origem, destino, duração e recursos. Pendentes têm sinalização própria; conflitantes, vermelha. A entidade interna e validações de disponibilidade/localização permanecem.

### R17 — Animações

Hover eleva barras 4 px por 200 ms com sombra de 5%; arraste usa referência de 6 px; conflitos são vermelhos, elevados e identificáveis, invertendo vermelho/branco no hover; pendências são âmbar; seleção usa contorno sólido; comparação reduz a opacidade da posição anterior. Não usar tracejado, não alterar geometria temporal e respeitar `prefers-reduced-motion`.

### R18 — Toolbar adaptativa

Remover controles de propostas e bloqueios manuais. Manter Criar, visões, navegação temporal, Hoje, busca, Semana/Mês/Trimestre, intervalo personalizado, desfazer/refazer e histórico. Escalas são botões segmentados, não dropdown. Densidade, zoom, ajustar à tela, largura da coluna e restaurar padrões podem ficar em popover. Filtros detalhados são sob demanda. Indicadores de conflito só aparecem quando existirem.

### R19 — Autenticação simplificada

Implementar futuramente login, logout, organização ativa, usuários autenticados com acesso completo, histórico por responsável e recuperação por usuário. Preservar isolamento organizacional; não implementar RBAC avançado nesta fase. `X-Organization-Id` é contexto temporário, não autenticação. O sistema não deve ser público antes de autenticação/autorização adequadas.

### R20 — Persistência automática de conflitos

Permitir persistir projetos sem conflitos, com conflitos, sobreposições de equipes/funcionários, transportes pendentes/incompatíveis e projetos sem recursos. Distinguir integridade estrutural de validade operacional. Continuar rejeitando datas inválidas, referências inexistentes, violações organizacionais e operações sem autorização. A UI deve distinguir salvando, salvo, salvo com conflitos, não sincronizado e erro estrutural. Alternativas permanecem prévias até aplicação explícita. Concorrência, idempotência e recuperação serão adotadas futuramente.

### R21 — Refatoração incremental

Preservar os quatro microsserviços, React/JavaScript/CSS, Java/Spring Boot, REST, PostgreSQL, Flyway, Docker Compose, Design System, motor de calendário, snapshots e testes relevantes. Adaptar incrementalmente Planning e Project conforme necessidade, reaproveitando algoritmos e regras úteis. Não reconstruir integralmente o sistema.

### R22 — Estratégia de transição

Executar auditoria técnica, consolidação documental, planejamento de migração e implementação incremental. Nenhuma exclusão estrutural ocorre antes da análise de impacto.

## 3. Decisões históricas substituídas

As regras anteriores de aprovação explícita para toda alteração, geração/aprovação de propostas, compromissos fixados e conflitos bloqueando toda persistência ficam preservadas como histórico em `BUSINESS_RULES.md`, `BUSINESS_DECISIONS.md`, `DASHBOARD_DECISIONS.md` e `DASHBOARD_CONTRACTS.md`. Para o novo fluxo:

| Tema histórico | Situação sob R01–R22 |
|---|---|
| Proposta como etapa obrigatória | Substituída por edição direta e salvamento automático. APIs antigas permanecem durante transição. |
| Aprovação integral/seletiva | Removida da UI futura; aplicação de alternativa ainda exige confirmação explícita. |
| Compromisso fixado/cadeados | Removido da UI futura; a proteção de dados históricos deve ser auditada antes de qualquer migração. |
| Conflito como impedimento de persistência | Substituído por persistência com conflito conforme R20; integridade estrutural continua bloqueante. |
| Rascunho nomeado | Não usado para recuperação; recuperação local/servidor futura segue R09. |
| Algoritmo na geração automática | Reposicionado para resolução assistida sob comando do usuário conforme R07. |

## 4. Limites desta etapa

Nenhum endpoint, entidade, migration, componente, configuração ou registro foi alterado nesta etapa. O inventário e a estratégia de transição estão em `docs/MIGRATION_PLAN.md`.
