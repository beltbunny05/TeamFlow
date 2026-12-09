# Prompt para Codex — Etapa 35: consolidação documental

Estamos continuando o TeamFlow, TCC de Engenharia de Software. O dashboard e seu Design System foram definidos com o gestor. Esta sessão é **exclusivamente documental e de análise técnica**. Não implemente frontend, backend, migrations, dependências ou funcionalidades. Não faça commits, não altere o histórico Git, não reverta alterações existentes.

## Entrada

Coloquei os arquivos `docs/DASHBOARD_DECISIONS.md` e `docs/DESIGN_SYSTEM.md` com as decisões consolidadas. Se já houver arquivos nesses caminhos, não os sobrescreva cegamente: compare, preserve conteúdo válido e registre divergências. Leia ambos integralmente.

## Tarefas

1. Leia AGENTS.md e instruções locais aplicáveis. Execute `git status --short` e identifique alterações existentes sem modificá-las. Leia README e os documentos de projeto disponíveis, em especial PROJECT_BRIEF, BUSINESS_RULES, BUSINESS_DECISIONS (se existir), REQUIREMENTS, ARCHITECTURE, DEVELOPMENT_STATUS, DASHBOARD_CONTRACTS, TESTING e ACCEPTANCE_RESULTS. Não presuma existência de arquivos ausentes.
2. Valide os documentos novos contra decisões de negócio vigentes, código e contratos reais. Preserve as decisões aprovadas; marque conflitos, lacunas e parâmetros ainda propostos. Não reintroduza estética editorial, tracejados, arredondamentos, sidebar totalmente escondida, mobile no MVP ou TypeScript. Não confunda rascunho com compromisso confirmado. Não substitua decisões por preferências suas.
3. Crie uma matriz de rastreabilidade DD-21–33 e DS-34.1–34.14 (incluindo 34.10.1): requisitos/regras, contratos reais, componentes/páginas existentes, testes existentes, lacunas, evidência com caminhos/símbolos. Classifique cada item como implementado, parcial, ausente ou não verificável. Diferencie aprovação de design de implementação e de testes executados.
4. Analise o frontend atual: estrutura, estilos, dependências, rotas, componentes reutilizáveis, estado, chamadas REST, scroll e testes. Proponha adaptação incremental para tokens CSS, fontes locais Chakra Petch/Geist/Geist Mono, Tabler Icons, Industrial Surface e workspace integrado. Não escreva CSS/JS nem instale dependências agora. Identifique pontos de contraste/acessibilidade a validar.
5. Analise o backend e contratos para as três visões, edição/resize, validação depois do drop, rascunhos múltiplos e recuperação, undo/redo, alternativas explicáveis, dependências, transportes e cadeias, aprovações seletivas, fixação, concorrência, isolamento e obsolescência. Verifique suporte real de REALLOCATE e cadeias longas; não invente endpoints, mocks como produção, dados de produtividade ou regras de negócio no frontend. Registre limitações de auth e consistência entre serviços.
6. Proponha um plano de implementação incremental: fundação do Design System e workspace; componentes comuns; timeline e visões; edição/rascunho; conflitos/alternativas/transportes; revisão/aprovação; testes e acessibilidade. Para cada etapa, liste dependências, arquivos prováveis, critérios de aceite, testes e bloqueios. Indique o que precisa de decisão do gestor. Não inicie a etapa 36.
7. Atualize somente documentação necessária, preservando histórico e regras existentes. Sugestão: matriz/plano em `docs/DASHBOARD_IMPLEMENTATION_PLAN.md`, atualização pontual dos índices/status se necessário. Não altere decisões de negócio sem autorização. Execute `git diff --check` e revise o diff documental. Não declare testes funcionais executados se não foram.

## Entrega

Relatório em português com: arquivos lidos e alterados; inconsistências; matriz resumida com referências concretas; estado real de contratos/backend/frontend; lacunas de implementação; plano sequencial e critérios de aceite; decisões pendentes; verificações realizadas; estado Git final. Declare explicitamente que não houve implementação nem commits. Encerre aguardando autorização para a etapa 36. Não peça nova aprovação para a análise documental já autorizada.
