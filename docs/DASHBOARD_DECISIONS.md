# TeamFlow — Decisões do dashboard

**Data:** 09/12/2026 · **Status:** decisões de produto aprovadas; implementação não autorizada por este documento.

## 1. Contexto e precedência

Workspace B2B de planejamento por projetos simultâneos, com equipes e funcionários, localidades, alocações e transportes em dias de calendário. React/JavaScript/CSS; backend Java/Spring Boot REST, PostgreSQL e Docker Compose. O backend é autoridade sobre regras de negócio. Este registro consolida as decisões 21–33 discutidas com o gestor; não comprova implementação nem substitui os requisitos e regras de negócio existentes. Em divergências, registrar a inconsistência e solicitar decisão antes de alterar contratos. A regra visual mais recente elimina tracejados, inclusive em prévias e transportes.

## 2. Registro de decisões

### DD-21 — Visões integradas
- Timeline única com visão Projetos como padrão; alternar entre Projetos, Equipes e Funcionários.
- Mesmos dados, compromissos e regras; alternância não altera o planejamento. Exibir participação individual e exceções conforme os contratos de domínio.
- Aceite: uma alteração refletida consistentemente nas três visões; nenhuma duplicação de regra de negócio.

### DD-22 — Escala temporal
- Mês por padrão; semana, mês, trimestre e período personalizado; navegação anterior/próximo e retorno a hoje.
- Dias de calendário, incluindo fins de semana e feriados. Não confundir densidade vertical com escala temporal.
- Cabeçalho de datas e identificação dos recursos fixos durante a rolagem nos eixos respectivos.
- Aceite: navegar e alterar escala sem mudar datas persistidas, seleção ou semântica das alocações.

### DD-23 — Identificação visual
- Cor estável por projeto nas três visões, independente da paleta institucional. Fundo suave, texto navy e faixa lateral de identificação, conforme DESIGN_SYSTEM.md.
- Confirmados e propostas devem ser distinguíveis por tratamento de superfície/contorno sólido e indicador textual/ícone; tratamento exato ainda precisa de protótipo. Nunca tracejado.
- Transporte, fixação e conflitos têm símbolos próprios; indisponibilidade em cinza. Espaço vazio não comprova disponibilidade.
- Conflito bloqueante: vermelho, sobreposição vertical, sombra de 5%; hover branco com texto/ícone/borda vermelhos. Não alterar datas, linha lógica ou dimensões por causa do efeito.
- Aceite: reconhecer projeto e estado sem depender apenas de cor.

### DD-24 — Interação progressiva
- Hover apresenta informações rápidas; clique abre popover de detalhes e ações; modal para edição complexa. Não criar painel permanente de detalhes à direita.
- Acesso equivalente por teclado; preservar foco ao fechar elementos sobrepostos.

### DD-25 — Edição e rascunho
- Drag-and-drop e resize com edição rápida e edição em lote no rascunho, sem modal a cada movimento.
- Conflitos temporários permitidos apenas no rascunho. Revisar depois de concluir movimentos; persistir rascunho não equivale a confirmar compromissos.
- Confirmação explícita e validação autoritativa; jamais efetivar compromissos inválidos.

### DD-26 — Painel lateral de revisão
- Abre automaticamente no primeiro conflito; pode ser compactado, mantendo contador visível.
- Contadores clicáveis filtram itens; abaixo deles, cards individuais compactos (duas colunas se couberem, uma em largura reduzida), não linhas horizontais extensas.
- Painel contextual de revisão, não sidebar de detalhes permanente.

### DD-27 — Validação em dois níveis
- Durante arraste: feedback preliminar apenas com informação local disponível, sem REST por movimento de ponteiro e sem motor de regras paralelo.
- Após drop/resize: validar com backend; antes de confirmar: revalidar integralmente, tratando concorrência e propostas obsoletas.
- Posicionamento inválido pode ser exibido em rascunho; não pode ser confirmado.
- Aceite: respostas atrasadas não sobrescrevem edição mais recente; falha de validação não é tratada como sucesso.

### DD-28 — Alternativas explicáveis
- Hover sobre card mostra alternativas compactas; clique abre comparação detalhada dos impactos em prazos, recursos, logística, projetos e conflitos.
- Alternativas reais do backend; sem eficiência fictícia, métricas de produtividade ou sugestões inventadas.
- Prévia sobreposta por padrão; alternar atual/proposto/comparação; sem tracejados. Aplicar alternativa somente ao rascunho e revalidar.
- Aceite: prévia não altera compromissos; aplicação é explícita; impactos correspondem aos dados retornados.

### DD-29 — Navegação bidirecional
- Hover destaca itens relacionados; clique no card localiza recurso/data na timeline e abre detalhes; clique em indicador da timeline localiza card correspondente.
- Próximo/anterior conflito; Esc limpa foco contextual. Destaque contextual padrão, isolamento opcional apenas visual, sem excluir itens da validação.

### DD-30 — Histórico e múltiplos rascunhos
- Auto-save e recuperação após fechar navegador; rascunhos nomeados, criação, renomeação, duplicação e exclusão, com histórico independente.
- Undo/redo, restaurar original, operações agrupadas e revalidação. Cmd/Ctrl+Z; Cmd/Ctrl+Shift+Z. Histórico em toolbar, não painel permanente.
- Rascunhos não são compromissos confirmados. Persistência, versionamento, isolamento e recuperação precisam de contrato explícito; não pressupor que a API atual suporte tudo.
- Aceite: alternar rascunhos não mistura alterações; restaurar e desfazer não modificam compromissos confirmados.

### DD-31 — Seleção múltipla e dependências
- Shift+clique alterna seleção individual; Cmd/Ctrl+clique seleciona intervalo na mesma linha (decisão explícita, não inverter os atalhos).
- Arrastar em área vazia cria seleção retangular; Esc limpa seleção. Oferecer alternativa por teclado.
- Movimento coletivo preserva durações e diferenças relativas de datas; permitir transferência, fixação e cancelamento conforme regras/contratos; undo agrupado.
- Popover de dependências: compromissos flexíveis relacionados pré-selecionados, desmarcáveis; fixados protegidos. Incluir alocações e transportes. Revalidar antes de efetivar.

### DD-32 — Transporte e replanejamento em cadeia
- Mudança de cidade exige análise de transporte; evento próprio, duração manual em dias de calendário; intervalo visual não estima duração.
- Transporte indefinido: ícone contextual no intervalo; definido: barra proporcional à duração. Hover com origem/destino/duração/recursos; clique para editar e analisar impacto.
- Sincronizar efeitos entre equipes e funcionários. Alterar apenas transporte pode gerar conflitos; oferecer revisão dos compromissos posteriores com prévia da cadeia, preservando fixados.
- Não aplicar automaticamente. Nunca usar contorno tracejado. Conflito elevado e vermelho, sombra 5%, restaura aparência do projeto quando resolvido.
- Aceite: transporte indefinido bloqueia confirmação de dependentes; chegada respeitada; cadeia não altera compromisso fixado nem confirmado sem autorização.

### DD-33 — Revisão e aprovação
- Revisão inicial no painel lateral; expansão opcional para modal/janela maior com comparação e cards compactos filtráveis.
- Aprovação integral ou seletiva, com dependências e revalidação autoritativa. Bloqueios impedem confirmação dos itens afetados; alertas requerem ciência conforme regras existentes.
- Tratar respostas de conflito, obsolescência, duplicidade e falhas remotas explicitamente. Mostrar sucesso apenas após resposta confirmada.

## 3. Limites e dependências de implementação

Relatos anteriores do Codex indicaram propostas versionadas, operações RETAIN/CREATE/UPDATE/CANCEL, transportes pendentes, aprovações seletivas, snapshots, lock organizacional e testes de aceitação. Não houve inspeção direta do repositório nesta consolidação. Revalidar esses relatos. Rascunhos múltiplos, histórico persistente, alternativas de realocação e replanejamento de cadeias longas são pontos a verificar, sem assumir implementação completa. Autenticação real e transações distribuídas não foram demonstradas; cabeçalho de organização de desenvolvimento não substitui autorização de produção. Não mascarar lacunas com dados fictícios ou validação frontend.

## 4. Critérios transversais de aceite

- Contratos e rastreabilidade: mapear DD-21–33 a requisitos, endpoints, componentes, testes e lacunas reais.
- Testar três visões, limites de datas, calendário, scroll fixo, resize, seleção múltipla, dependências, undo/redo, recuperação, concorrência, falhas de rede e isolamento organizacional.
- Testar conflitos temporários, hover/foco, aprovação seletiva/integral, compromissos fixados, transportes indefinidos e replanejamento sem aplicação automática.
- Garantir interação por teclado e alternativa a operações exclusivamente por arraste; desempenho medido em cenário representativo, sem inventar metas de latência ainda não aprovadas.
- Desktop first; mobile fora do MVP. Implementação condicionada à autorização explícita.

## 5. Refinamentos operacionais aprovados — Etapa 36.4.3.2

Os seguintes refinamentos foram aprovados para a primeira visão da timeline:

- A timeline é a área principal do Planejamento, com fundo branco, toolbar integrada e espaçamento operacional reduzido.
- O calendário permanece visível mesmo sem registros, com altura mínima técnica de 400 px e ação Criar disponível.
- Hoje, localização de compromisso, densidade vertical, zoom horizontal e largura da coluna de projetos são controles independentes.
- A densidade compacta permanece padrão; preferências visuais podem ser persistidas localmente e restauradas.
- O botão Criar expõe Nova alocação e encaminhamentos para os cadastros existentes de projetos, equipes e funcionários.
- A criação manual de alocação deve usar seletores alimentados pelas APIs reais, nunca UUIDs digitados manualmente.

### Parâmetros técnicos propostos

Os limites de zoom de 48–120 px por dia, largura de coluna de 180–360 px, passo de 8 px e timezone `America/Sao_Paulo` são parâmetros técnicos da implementação atual, não novas regras de negócio. Devem ser reavaliados durante a validação visual e não alteram datas ou contratos.

## Suspensão e transição — Etapa 37.0

DD-21–DD-33 permanecem como decisões históricas da construção do dashboard e não são apagadas. A direção operacional vigente é R01–R22, que altera o fluxo de propostas/rascunhos para edição direta e resolução assistida de conflitos. A Etapa 36.4.5 e o roadmap visual posterior estão suspensos. Qualquer adaptação de contratos deve seguir `docs/MIGRATION_PLAN.md` e autorização explícita; não assumir que DD-25, DD-30 ou DD-33 continuam como fluxo principal.

## Refinamentos da Etapa 37.8

DD-34 — A criação unificada usa identificação como único campo obrigatório e período automático inclusivo de cinco dias, sem criar o conceito de “projeto rápido”.

DD-35 — Handles de redimensionamento são exibidos somente em barras selecionadas; snap, duração mínima, revisão e idempotência permanecem inalterados.

DD-36 — Participações usam `IconUser` e conexões SVG ortogonais discretas entre projeto e participação visíveis. As conexões dependem exclusivamente do `projectId` existente.
