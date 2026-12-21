# TeamFlow — Design System

**Data:** 09/12/2026 · **Status:** direção visual aprovada; especificações numéricas complementares propostas, sujeitas à validação técnica. Este documento não autoriza implementação.

## 1. Identidade — DS-34.1 a DS-34.3

Titanium Workspace / Electric Navy. Aparência de software nativo de desktop, industrial minimalista, geométrica, precisa, firme. Base branca, azul profundo estrutural e verde ácido para ações e seleção. Direção editorial, serifas e paleta anterior substituídas. Não usar cantos arredondados, bordas tracejadas ou sombras decorativas. Não há logotipo definitivo aprovado; símbolos das prévias são provisórios.

### Tokens institucionais aprovados

| Token CSS sugerido | Valor | Uso |
|---|---|---|
| `--color-primary` | `#081B42` | estrutura, navegação, textos principais |
| `--color-accent` | `#BDF500` | ações principais, seleção |
| `--color-surface` | `#FFFFFF` | workspace e superfícies |
| `--color-surface-secondary` | `#F5F6F8` | campos e controles auxiliares |
| `--color-border` | `#DCE0E6` | divisórias finas |
| `--color-conflict` | `#D62F3F` | conflito bloqueante |

Texto navy sobre verde ácido; não usar branco sobre verde ácido. Propor tokens adicionais de texto secundário, foco, sucesso, alerta e indisponibilidade e validar contraste antes de fechar valores. A proporção visual de cores sugerida anteriormente não é regra rígida. Não espalhar hexadecimais nos componentes; cor de projeto recebida do modelo deve ser validada/mapeada de maneira consistente.

## 2. Tipografia — DS-34.4

| Uso | Família aprovada | Peso proposto |
|---|---|---|
| Títulos principais | Chakra Petch | 600–700 |
| Subtítulos | Geist | 500–600 |
| Interface operacional | Geist | 400–500 |
| Datas, métricas, identificadores | Geist Mono | 400–500 |

Chakra Petch restrita aos títulos principais; não usar como fonte de toda a timeline. Carregar fontes reais localmente em WOFF2 quando possível, verificar licenças e caracteres PT-BR; fallback explícito e testado. Definir escala tipográfica e line-height após inspecionar layout; não confundir prévias com fontes efetivamente carregadas. Usar números tabulares onde necessário.

## 3. Densidade — DS-34.5

Aplicação geral equilibrada; timeline compacta por padrão, independente, com opção de aumentar espaço e reintroduzir padding vertical. Escala de espaçamento proposta em múltiplos de 4 px. Geometria reta (`border-radius: 0`).

| Área/modo | Altura da linha (referência) | Padding vertical | Padding horizontal (referência) | Altura da barra |
|---|---:|---:|---:|---:|
| Geral equilibrada | 44 px | 8 px | 12 px | — |
| Timeline compacta | 30 px | **0 px** | 8 px | 30 px |
| Timeline equilibrada | 44 px | 8 px | 8 px | 28 px |
| Timeline espaçosa | 60 px | 12 px | 8 px | 36 px |

Os valores são referências aprovadas na direção visual, não restrição para textos que precisem de mais espaço ou controles acessíveis. Padding vertical da timeline significa inset da barra em relação à linha; no compacto, preencher a altura útil e separar por divisória fina. Garantir hit targets adequados, sem mudar datas/escala temporal ao mudar densidade. Revisar medidas reais antes de fixar tokens finais.

## 4. Elevação — DS-34.6

Componentes estáticos planos; borda de 1 px quando necessária. Sem sombra em sidebar, botões, tabelas e cards estáticos. Popovers, menus contextuais, modais, arraste e conflitos usam elevação funcional com sombra de opacidade 5%. Referência proposta: `0 4px 8px rgb(0 0 0 / 5%)`. Definir níveis de z-index centralizados para evitar colisões, clipping e foco encoberto. Não confundir sombra de elevação com overlay de modal.

## 5. Iconografia — DS-34.7

Tabler Icons exclusivamente, via integração React apropriada à estrutura existente; sem emojis. Traço proposto 1,5 px; timeline 14 px, ações 16 px, navegação 20 px, estados vazios 32 px. Tamanho visual não é tamanho do alvo interativo. Ícone decorativo oculto a leitores de tela, botão somente ícone com nome acessível e tooltip contextual.

## 6. Componentes — DS-34.8

Industrial Surface:
- Primário sólido verde ácido com texto navy; secundário sólido navy com texto branco; auxiliar cinza-claro.
- Inputs/selects/date controls cinza-claro, borda inferior, label e estado de foco visível; mensagens de erro junto ao campo. Preservar contraste das bordas/indicadores de interação.
- Abas com indicador inferior verde ácido e texto/semântica de seleção; tabelas com divisórias horizontais; cards compactos de revisão conforme DD-26.
- Toolbar agrupada, botões de ícones, tooltip, popover, modal, toast e estados vazio/carregando/erro. Variantes e tokens comuns, evitando CSS duplicado.
- Estados normal, hover, active, focus-visible, disabled, loading; manter dimensões, bloquear duplicação de submit e conservar foco. Tratamento cromático do hover de botões comuns ainda é proposta; conflito tem regra explícita.

## 7. Timeline — DS-34.9

Industrial Soft Contrast. Fundo suave por projeto, texto navy e faixa lateral sólida (3 px como referência); cor estável nas visões Projetos, Equipes, Funcionários. Verde ácido para seleção/ações, vermelho para bloqueio. Não usar cor como único identificador. Paleta inicial proposta (valores a validar e ampliar para quantidade real de projetos):

| Par | Fundo | Faixa |
|---|---|---|
| Azul | #D6E2FA | #244BC5 |
| Turquesa | #C5E7E6 | #008A91 |
| Violeta | #E0D7F4 | #7048BD |
| Âmbar | #F0DFBC | #C27616 |
| Verde suave | #D2E8D0 | #357B48 |
| Azul cinza | #CED9EB | #4566A3 |
| Magenta suave | #ECD3E6 | #A84C91 |
| Azul petróleo suave | #CCE0E9 | #497C95 |

Os últimos três pares combinam fundos e faixas das prévias anteriores; são propostas, não valores finais. Definir estratégia estável de atribuição de cores, sem promessa de cores infinitamente distinguíveis. Representar seleção preservando identificação do projeto sempre que possível. Proposta vs confirmado, transporte, indisponibilidade, fixação e alerta precisam de diferenciação sem tracejados e sem depender apenas da cor; validar protótipo antes de consolidar tratamento exato.

## 8. Movimento — DS-34.10

Meio-termo entre equilibrado e fluido; referência de tempos definida na discussão:

| Evento | Duração |
|---|---:|
| Hover | 140 ms |
| Seleção | 160 ms |
| Popover | 200 ms |
| Elevação de conflito | 200 ms |
| Reorganização de alocações | 220 ms |
| Painel lateral | 240 ms |
| Modal | 240 ms |
| Arraste | 0 ms |

Transições suaves, sem bounce, parallax ou entradas decorativas. Arraste acompanha ponteiro imediatamente, sem interpolação. Respeitar `prefers-reduced-motion`. Curva de easing a validar; evitar animar layout em massa durante arraste.

### DS-34.10.1 — Conflitos

Estado normal: fundo #D62F3F, texto/ícone branco, borda vermelha. Hover e foco: fundo branco, texto/ícone/borda #D62F3F. Inversão sem alterar dimensões. Alocação conflitante sobreposta para cima (4 px como referência), sombra 5%, sem tracejado; camada acima das barras próximas, sem mudar sua posição lógica. Restaurar cor original ao resolver. Aplicar inversão ao botão/elemento interativo de conflito; elevação especificamente às barras conflitantes, não deslocar botões comuns. Usar ícone/texto de bloqueio também. Priorizar estado de conflito sobre cor de seleção.

## 9. Navegação — DS-34.11

Sidebar navy, expandida por padrão no primeiro acesso, modo compacto disponível (particularmente no planejamento); preferência entre sessões. Sem modo totalmente oculto. Alternância manual e adaptação quando viewport exigir; não sobrescrever preferência persistida por adaptação temporária. Larguras de referência 224/56 px. Estado ativo destacado em verde ácido; ícones com tooltip no compacto e foco acessível. Confirmar comportamento contextual exato se a preferência manual e a rota entrarem em conflito.

## 10. Workspace — DS-34.12

Layout integrado em TODAS as páginas (não modular). Sidebar, cabeçalho e ferramentas integrados ao workspace, sem containers externos/margens decorativas. Padding interno necessário permanece. Na timeline, cabeçalho, toolbar, datas e coluna identificadora fixos nos respectivos eixos; área do cronograma rola horizontal e verticalmente. Painel lateral de revisão contextual, não painel de detalhes permanente. Evitar duplicação de scroll, clipping de overlays e perda de foco.

## 11. Responsividade — DS-34.13

Desktop first. Computadores/notebooks com adaptação de largura, controles agrupáveis e rolagem horizontal de timeline. Mobile depois, fora do MVP. Breakpoints propostos: ≥1440 completo; 1024–1439 adaptável; 768–1023 compacto; abaixo de 768 não implementar experiência operacional mobile agora. Definir fallback não destrutivo e validar em viewport real; não esconder acesso crítico.

## 12. Acessibilidade e feedback — DS-34.14

WCAG 2.2 AA como meta, não alegação de conformidade. Verificar contraste de texto e elementos interativos, foco visível/não encoberto, nomes acessíveis, navegação por teclado, estados sem depender apenas de cor, alvos de interação e alternativa a drag-and-drop. Referência normativa: https://www.w3.org/TR/WCAG22/ .

| Evento | Apresentação |
|---|---|
| Sucesso de operação | Toast temporário, canto inferior direito |
| Erro de formulário | Junto ao campo |
| Conflito operacional | Timeline + painel de revisão persistente |
| Falha de conexão | Mensagem persistente com retry quando seguro |
| Processamento | No próprio componente |
| Exclusão irreversível | Modal de confirmação |

Toasts não devem encobrir controles importantes, roubar foco ou ser o único registro de erro crítico. Usar anúncio acessível adequado, ação de fechar e respeitar tempo de leitura. Cores adicionais e duração dos toasts ainda não definidas. Não comunicar confirmação antes da resposta autoritativa do backend.

## 13. Fundação técnica proposta

Adaptar à estrutura real antes de criar pastas. Referência: `src/styles/{tokens,typography,reset,globals}.css`, componentes `ui/` (Button, Input, Select, Tooltip, Popover, Modal, Toast, Tabs, Table), `layout/` (Sidebar, Workspace) e `features/planning/` (timeline, revisão, ConflictCard se exclusivo do domínio). Evitar abstração prematura, separar UI de regras de domínio, React + JavaScript + CSS, sem TypeScript. Tokens semânticos centralizados; CSS com escopo consistente. Não impor nova dependência/estrutura sem verificar existentes.

## 14. Critérios de aceite e pendências

- Inventariar e remover estilos conflitantes com a nova direção sem quebrar funcionalidades existentes.
- Verificar fontes realmente carregadas, Tabler consistente, cantos retos, ausência de tracejado e cor via tokens.
- Validar barras sem padding vertical no modo compacto; densidade maior restaura padding; seleção e hover de conflito não alteram geometria lógica.
- Testar contraste e estados de foco, navegação por teclado, alternativa ao arraste, movimento reduzido, toasts, modais e scroll em desktop/notebook.
- Validar distinção proposta/confirmado e cores operacionais, tokens semânticos adicionais, tipografia em tamanhos reais, breakpoints e comportamento contextual de sidebar. Nenhum logo definitivo foi aprovado.
- Documentar valores ainda propostos e decisões técnicas antes de implementar. Nenhuma afirmação de conformidade ou aprovação de testes sem evidência.

## 15. Fundação implementada — Etapa 36.1

Implementada a fundação visual centralizada, sem iniciar timeline, nova sidebar, componentes completos ou reformulação das páginas:

- `frontend/src/styles/tokens.css` concentra cores institucionais, semânticas, operacionais propostas, tipografia, pesos, tamanhos, line-heights, espaçamentos de 4 px, bordas, elevação funcional, camadas, densidades, movimento e dimensões estruturais;
- `frontend/src/styles/reset.css` concentra box sizing, reset mínimo, elementos de formulário, imagens e comportamento básico de botões;
- `frontend/src/styles/globals.css` concentra tipografia base, foco visível, seleção e `prefers-reduced-motion`;
- `frontend/src/styles.css` importa a fundação e deixou de usar a paleta anterior, fontes editoriais, bordas arredondadas e sombras decorativas. As páginas existentes foram apenas compatibilizadas com os tokens;
- `main.jsx` carrega localmente pesos aprovados de Chakra Petch, Geist e Geist Mono;
- `App.jsx` usa `IconMenu2` de `@tabler/icons-react` no controle já existente, sem criar uma nova navegação.

As fontes são distribuídas pelos pacotes Fontsource sob OFL-1.1 e os ícones sob MIT. O build Vite comprovou que os arquivos WOFF/WOFF2 são empacotados em `dist/assets`; não há dependência de CDN. A biblioteca de ícones foi adicionada como dependência individual, sem biblioteca de componentes completa.

Os valores institucionais aprovados foram mantidos. Tokens complementares como foco, sucesso, alerta, indisponibilidade, hover do accent e curva de easing estão explicitamente marcados como técnicos/propostos e ainda dependem de validação visual. A razão de contraste calculada para combinações verificadas foi: navy/accent 13,02:1, branco/navy 16,86:1, branco/conflito 4,84:1 e texto secundário/superfície 6,34:1. Isso atende AA nas combinações avaliadas; não constitui auditoria WCAG completa.

Limitações desta etapa: não foi criada página de demonstração, não foram implementados os componentes de DS-34.8, não houve validação visual em navegador automatizado disponível no ambiente e não foram alterados contratos ou backend. A experiência mobile existente permanece no código legado; a decisão de mobile fora do MVP será tratada na etapa de workspace, não reinterpretada nesta fundação.

## 16. Workspace e navegação — Etapa 36.2

A estrutura global foi implementada em `frontend/src/App.jsx` e `frontend/src/styles.css`, preservando as páginas e chamadas existentes:

- sidebar Electric Navy, reta, com 224 px expandida e 56 px compacta;
- preferência persistida em `localStorage` pela chave `teamflow.sidebar.mode`, iniciando expandida quando ausente;
- alternância acessível por teclado, `aria-current="page"`, `aria-pressed`, nomes preservados no DOM e `title` no modo compacto;
- módulos existentes preservados: Planejamento, Projetos, Equipes e Funcionários; Configurações permanece explicitamente desabilitada como pendência, sem simular uma página inexistente;
- cabeçalho contextual, ferramentas de contexto e conteúdo dentro de um workspace único, sem estado de navegação totalmente oculto e sem menu hambúrguer;
- navegação hash-based preservada (`#planning`, `#projects`, `#teams`, `#employees`), incluindo recuperação após recarregamento suportada pela arquitetura atual.

A precedência implementada é: preferência manual persistida controla o modo da sidebar; a viewport adapta o conteúdo e os agrupamentos disponíveis, mas não sobrescreve essa preferência nem cria uma experiência mobile dedicada. As larguras abaixo de 768 px permanecem fora do MVP operacional, com comportamento desktop previsível e rolagem do conteúdo quando necessário.

Os imports de Fontsource foram reduzidos aos subsets `latin` e `latin-ext` dos pesos usados, preservando caracteres do português. O build de produção passou a empacotar 28 arquivos de fonte, contra 55 arquivos observados na fundação anterior. A verificação de carregamento efetivo em navegador não pôde ser executada porque não há binário de navegador disponível neste ambiente; o build e as requisições locais do Vite confirmam apenas o empacotamento, não a renderização no browser.

Foi adicionada infraestrutura mínima de Vitest, jsdom e React Testing Library. Os quatro testes do workspace foram aprovados. O `npm audit --omit=dev --audit-level=high` permanece limpo. O audit completo ainda reporta vulnerabilidades altas no Vite 7.1.12 de desenvolvimento; a correção disponível exige `vite@7.3.8`, fora da faixa atualmente declarada, e não foi aplicada sem aprovação para atualização incompatível.

## 17. Componentes reutilizáveis — Etapa 36.3

Foi criada a biblioteca interna em `frontend/src/components/ui/`, com `Button`, `IconButton`, campos nativos agrupados por `FormField`, `Table`, estados de carregamento/erro/vazio, `Pagination`, `Tooltip`, `Popover`, `Modal`, `ConfirmDialog`, `ToastContainer` e `useToast`. As APIs são compostas por props explícitas e atributos HTML, sem estado global ou regras de negócio nos componentes.

Os componentes utilizam somente tokens existentes, mantêm geometria reta, sombra funcional de 5%, transições individuais e `prefers-reduced-motion`. O `Modal` contém Tab, fecha por Escape e restaura foco; o `Popover` fecha por Escape/clique externo sem conter foco; campos relacionam label, descrição e erro.

`PageHeader`, `FormActions`, `Feedback`, a tabela de equipes, os campos de funcionários e as ações de aprovação do planejamento foram integrados gradualmente. As tabelas específicas de projetos, funcionários e planejamento não foram generalizadas artificialmente.

O Vite foi atualizado de 7.1.12 para 7.3.8 dentro da major 7. O advisory anterior cobria a série 7.0.0–7.3.6; a atualização foi compatível com Node 24, `@vitejs/plugin-react` 5 e Vitest 5.1.2. Após a atualização, `npm audit --audit-level=high` e o audit de produção retornaram 0 vulnerabilidades.

## Refinamento operacional da timeline — Etapa 36.4.3.2

A timeline utiliza o fundo branco como superfície operacional principal, sem container externo decorativo, sem bordas tracejadas e sem texto institucional verde ácido sobre superfície clara. A toolbar usa o verde ácido somente na ação primária `Criar`; a geração de proposta permanece ação secundária azul profunda.

As densidades aprovadas permanecem: compacta com linha de 30 px e padding vertical de 0 px, equilibrada com 44 px e 8 px, espaçosa com 60 px e 12 px. Zoom horizontal e largura da coluna de identificação são dimensões independentes da semântica temporal. Os limites atualmente usados para esses controles são parâmetros técnicos propostos e não tokens institucionais.

## Refinamentos de interface — Etapa 36.4.4.1

Na sidebar, o modo expandido apresenta `TeamFlow` e o modo compacto mantém somente `TF` centralizado, sem truncamento. O controle de compactação permanece no fluxo vertical imediatamente após a navegação; não utiliza `margin-top: auto`.

O botão `Criar` utiliza somente o ícone Tabler de adição e o texto, sem seta decorativa. A toolbar da timeline separa navegação, visão, densidade, zoom e restauração em grupos com espaçamento baseado nos tokens. Cabeçalho e toolbar usam padding horizontal de referência de 16 px, sem alterar o padding vertical compacto das alocações.

## Correções complementares — Etapa 36.4.4.1

A causa raiz da inconsistência da sidebar era a combinação de `position: sticky` com um item de grid esticado pela altura total do conteúdo: o elemento tinha apenas `min-height: 100vh`, sem viewport próprio nem rolagem interna. A correção aplica `height` e `max-height` de `100vh`, `align-self: start`, `overflow-y: auto` e `overflow-x: hidden`. Assim, a sidebar permanece visível na rolagem da área principal e navegação/controle continuam no mesmo fluxo vertical, mantendo as larguras de 224 px e 56 px.

O seletor de densidade estava fora do seletor legado `.timeline-visual-controls select`, portanto recebia a aparência nativa do navegador. Ele passou a reutilizar o componente `Select` interno, com indicador `IconChevronDown`, fonte Geist (`--font-ui`), superfície secundária, texto Electric Navy, borda inferior institucional e foco global acessível. A semântica nativa e o comportamento das densidades foram preservados.

### Refinamentos visuais — Etapa 37.8

As barras de participação usam `IconUser`, mantendo paleta e indicadores de conflito; transportes continuam usando `IconTruck`. Handles permanecem ocultos em hover e aparecem somente após seleção explícita. As conexões projeto–participação são SVG contínuas, finas, ortogonais e não interativas, usando os tokens existentes.
