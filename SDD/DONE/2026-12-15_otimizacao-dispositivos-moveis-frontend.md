# [UI] Experiência Mobile-First e Adaptação Completa para Smartphones e Tablets no Front-end

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-15 · **Atualizada em:** 2026-12-15

## Detalhes da Atividade

- **O que precisa ser feito:** Evoluir o front-end do **AulaPlay** (`apps/lousa-viva`) para operar com fluidez real em **smartphones (`360px–430px`) e tablets (`768px–1024px`)** em orientação retrato e paisagem, cobrindo todas as rotas ativas (`/`, `/login`, `/launch`, `/lobby/[sessionId]`, `/play/[sessionId]`, `/results/[sessionId]`, `/history`, `/admin`), além de modais, drawers e fluxos de importação por toque.
- **Problema e evidência (auditoria técnica do código atual em 2026-12-15):**
  1. **Arena (`/play/[sessionId]`) trava e corta conteúdo em celular e tablet retrato (`ArenaClient.tsx`):**
     - `ArenaClient.tsx:321` aplica `h-dvh w-screen overflow-hidden`, bloqueando rolagem vertical quando enunciado + explicação + barra de equipes + 4 opções em coluna única excedem a altura da viewport (crítico em celular retrato e paisagem de baixa altura como `844×390`).
     - `ArenaClient.tsx:329-417` renderiza um `<header>` sem `flex-wrap`, com até 6 badges/botões lado a lado em `shrink-0` (`Meta 80%`, cronômetro, `+15s`, `Pausar`, `Tema Escuro`, `Som: Ligado (M)`, `Tela Cheia (F)`), causando overflow horizontal ou esmagamento do título em `< 640px`. Além disso, `Tela Cheia (F)` aparece mesmo em iOS Safari mobile onde `requestFullscreen` em `div` não é suportado.
     - `ArenaClient.tsx:618-657` coloca enunciado e miniatura de imagem (`w-72`, `288px` fixos) lado a lado em linha horizontal (`flex` sem `flex-col md:flex-row`). Em uma tela de `375px`, a imagem fixa consome quase toda a largura útil do enunciado.
  2. **Cabeçalho e barra de usuário com risco de overflow e botões de link menores que `44px` (`UserMenu.tsx`, `HistoryClient.tsx`, `ResultsClient.tsx`, `LobbyClient.tsx`):**
     - `UserMenu.tsx:59` usa `inline-flex items-center gap-3` sem `flex-wrap`; com avatar + nome + `Histórico` + `Admin` + `Sair` (cada um com `min-inline-size: 44px` em `pointer: coarse`), ultrapassa `360px` no mobile.
     - `globals.css:404` aplica `min-block-size: var(--target-size)` (`44px` em touch) a `button` e `nav a`, mas **não** aos links estilizados como botão fora de `<nav>` (`Ver Relatório` com `min-h-[40px]` em `HistoryClient.tsx:374`, `← Nova Aula` em `HistoryClient.tsx:174`, `Abrir Nova Aula` / `Voltar para a Aula` em `ResultsClient.tsx:468-475`, `Trocar aula` em `LobbyClient.tsx:535`).
     - `.mobile-safe-shell` (`globals.css:476`) é usada hoje apenas nos componentes desativados `StudentControllerClient.tsx` e `StudentPinEntryClient.tsx`; nenhuma rota ativa do professor aplica padding responsivo com `env(safe-area-inset-left/right/top/bottom)`.
  3. **Zoom involuntário no iOS Safari em campos de formulário (`font-size < 16px`):**
     - Campos `<input>`, `<select>` e `<textarea>` em `HistoryClient.tsx:295`, `LobbyClient.tsx:518`, `AdminClient.tsx:588`, `QuestionReviewDrawer.tsx` e `LauncherClient.tsx` usam `text-sm` (`14px`) ou `text-xs` (`12px`), fazendo o iOS Safari aplicar zoom automático ao focar.
  4. **Modais e Drawer apertados no mobile (`QuestionReviewDrawer.tsx`, `ReviewMissedModal.tsx`):**
     - `QuestionReviewDrawer.tsx:135-212` empilha título, subtítulo, 4 botões de ação e barra de salvamento (`Salvar alterações` + `Salvar como cópia`) com `px-6 py-4` fixos no topo antes da lista rolável, consumindo ~`220px` verticais em telas pequenas e exibindo visual de painel lateral (`border-l`) em vez de folha mobile (`rounded-t-2xl` / ações compactadas).
     - `ReviewMissedModal.tsx:47` não possui `max-h-[92dvh]`, margem externa (`w-[calc(100%-1.5rem)]`) nem região interna rolável (`overflow-y-auto`), arriscando cortar botões de rodapé em celulares menores.
  5. **Home (`LauncherClient.tsx`), Resultados (`ResultsClient.tsx`) e Histórico (`HistoryClient.tsx`) sem priorização mobile-first:**
     - `LauncherClient.tsx:1145-1240` dá destaque em tela cheia para instalação de **Extensão Chrome desktop** (`chrome://extensions` + `.zip` + snippet de Console DevTools) no celular, onde extensões de Chrome desktop não funcionam, enquanto instruções de importação focam em `Ctrl+V / Cmd+V` e arrastar arquivos.
     - `LauncherClient.tsx:1095-1133` e `HistoryClient.tsx:323-388` colocam conteúdo `min-w-0 flex-1` lado a lado com 2–3 botões sem `flex-col sm:flex-row` e com `truncate` em títulos importantes no mobile.
     - `ResultsClient.tsx:680` mantém `.table-wrapper` (`globals.css:262`) com `max-block-size: min(500px, 80vh)` mesmo quando `< 600px` já transformou a tabela em cards empilhados, gerando *scroll* duplo preso dentro da página no celular.
     - `layout.tsx` não possui metadados de Web App instalável (`manifest.webmanifest` / ícones / título mobile) para uso recorrente em tablets e celulares.
- **Impacto de não fazer:** Professores que preparam aulas no celular, aplicam quizzes pelo tablet conectado ao projetor/TV sem fio ou consultam `/history` e `/results` fora da sala enfrentam cortes verticais na Arena, overflow horizontal nos headers, zoom involuntário do iOS ao digitar, perda de área útil nos editores e excesso de instruções desktop no celular.
- **Para quem é destinado:** Professores usando o AulaPlay em smartphones Android/iOS (preparo rápido, edição, histórico, reforço pós-aula e importação de fotos/arquivos) e em tablets/iPads (condução direta da Arena em sala de aula).
- **História de usuário:** Como professor usando o AulaPlay no celular ou tablet, quero navegar, importar fotos/arquivos, editar baralhos, conduzir a lousa e consultar o histórico sem cortes na tela, sem rolagem horizontal, sem zoom involuntário e com ações principais sempre acessíveis ao polegar.
- **Como saberemos que deu certo:**
  - `0` ocorrências de overflow horizontal (`document.documentElement.scrollWidth <= window.innerWidth`) em todas as rotas ativas nas larguras `360×800`, `390×844` (retrato), `844×390` (paisagem) e `768×1024` (tablet).
  - `100%` dos botões e links-botão clicáveis nas rotas ativas com altura/largura `>= 44×44px` em `pointer: coarse`.
  - `100%` dos `<input>`, `<select>` e `<textarea>` com `font-size >= 16px` em viewports `< 640px` (`text-base sm:text-sm`).
  - `ArenaClient` 100% operável (header, imagem da questão, 4 opções, curingas e rodapé visíveis/acessíveis) em `360×640`, `390×844`, `844×390` e `1920×1080` (mantendo zero rolagem no modo projetor desktop `>= 1024px`).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Responsividade real da `ArenaClient` para Celular e Tablet sem regredir o Modo Projetor Desktop:** substituir o bloqueio rígido `h-dvh overflow-hidden` em telas pequenas por `min-h-dvh lg:h-dvh lg:overflow-hidden`, removendo `w-screen` em favor de `w-full`; empilhar enunciado e ilustração em `< md` (`flex-col md:flex-row`) com imagem responsiva (`w-full max-h-44 md:max-h-56 md:w-72`); transformar os controles secundários do cabeçalho (`Tema`, `Som`, `Tela Cheia`) em grupo compacto/menu dobrável em `< sm` (ocultando `Tela Cheia` quando `document.fullscreenEnabled` for falso, como no iOS Safari); manter o CTA principal (`Revelar Gabarito` / `Próxima Questão`) fixo/visível com `safe-area-inset-bottom`. | P0 | CA01, CA02 |
| RF02 | **Navegação, `UserMenu` e Botões-Link compatíveis com `360px` e `44×44px`:** atualizar `UserMenu.tsx` para permitir quebra limpa (`flex-wrap`, compacto em `< sm` exibindo avatar + ações essenciais sem estourar largura); padronizar todos os `<Link>`/`<a>` com aparência de botão nas rotas ativas (`HistoryClient`, `ResultsClient`, `LobbyClient`, `LauncherClient`, `AdminClient`) com classe utilitária `.touch-target` (`min-h-[44px]` em `pointer: coarse`) e aplicar `.mobile-safe-shell` (ou paddings responsivos `px-4 py-5 sm:px-6 sm:py-8` com `safe-area-inset`) em todas as páginas ativas. | P0 | CA03, CA04 |
| RF03 | **Prevenção de Zoom Automático do iOS Safari e Melhoria de Formulários Móveis:** padronizar `text-base sm:text-sm` (`16px` no mobile) em todos os `<input>`, `<select>` e `<textarea>` editáveis (`LauncherClient`, `LobbyClient`, `QuestionReviewDrawer`, `HistoryClient`, `AdminClient`, `LoginClient`), evitando zoom forçado ao digitar em iPhone/iPad. | P0 | CA05 |
| RF04 | **Adaptação Mobile de Modais e Drawers (`QuestionReviewDrawer`, `ReviewMissedModal`, Lightbox):** tornar `QuestionReviewDrawer` adaptado para telas pequenas (cabeçalho/sub-barra compactos em `< sm`, ações secundárias agrupadas sem ocupar > 25% da altura útil, padding `px-4 sm:px-6` e comportamento estilo folha responsiva `w-full sm:max-w-2xl`); adicionar `max-h-[92dvh] w-[calc(100%-1.5rem)] sm:w-full overflow-hidden` + corpo interno `flex-1 overflow-y-auto` em `ReviewMissedModal.tsx`. | P0 | CA06 |
| RF05 | **Adaptação Contextual da Home (`LauncherClient`), Lobby, Resultados e Histórico para Celular:** em `LauncherClient.tsx`, recolher automaticamente os passos desktop da **Extensão Chrome / Console DevTools** dentro de um `<details>` em telas touch/pequenas (`< lg`) com nota clara de que a extensão é para computador, destacando captura/seleção de fotos da galeria/câmera (`Selecionar ou tirar foto`), upload de arquivos, importação `.aulaplay.json`, Aulas Demo e Baralhos Recentes; converter cards de lista com ações (`HistoryClient`, `LauncherClient` Baralhos Recentes) de linha apertada para `flex-col sm:flex-row` com `line-clamp-2` nos títulos; remover `max-block-size` do `.table-wrapper` quando `@container (width < 600px)` em `globals.css` para eliminar *scroll* duplo no Termômetro Pedagógico mobile; adicionar barra inferior fixa mobile (`sticky bottom-0`) com CTA primário no `LobbyClient` quando em `< lg`. | P1 | CA04, CA07, CA08 |
| RF06 | **Metadados de Web App Instalável (sem Service Worker caching intrusivo):** adicionar `manifest.webmanifest` estático (`name`, `short_name: "AulaPlay"`, `display: "standalone"`, `theme_color`, `background_color`, ícones derivados de `icon.svg`/PNG) e metadados `appleWebApp` em `layout.tsx`, mantendo `ServiceWorkerCleanup` sem registrar cache offline conflituoso neste ciclo. | P2 | CA09 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Zero regressão no Modo Projetor Desktop (`>= 1024px`) e Impressão A4:** `ArenaClient` em desktop/lousa `16:9` (`>= 1024px`) deve permanecer 100% contido em `100dvh` sem rolagem vertical, e `@media print` em `ResultsClient` deve continuar gerando relatório A4 limpo. | P0 | CA01, CA08 |
| RNF02 | **Zero overflow horizontal e conformidade WCAG 2.5.5 / 2.5.8:** nenhuma rota ativa pode apresentar `scrollWidth > innerWidth` entre `360px` e `1920px`; todos os alvos interativos ativos em `pointer: coarse` devem ter `>= 44×44px` e espaçamento `>= 8px`. | P0 | CA03, CA04 |
| RNF03 | **Performance e Bundle Estático Spark-Free:** zero dependências JS externas de UI/gestos; manter `output: "export"`, compatibilidade total com `build:static`, `scan-static-secrets.mjs` e orçamento de JS compartilhado próximo ao atual (`~103 kB`). | P0 | CA09 |
| RNF04 | **Qualidade e Verificação Automatizada:** `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `pnpm --filter @lousa-viva/web build:static` e `scan-static-secrets.mjs` devem passar integralmente, acompanhados de testes automatizados verificando classes/regras mobile e regressão desktop. | P0 | CA01–CA09 |

### Dependências técnicas

- Continuidade direta sobre a base entregue em `SDD/DONE/2026-12-14_melhorias-interacao-touch-e-mouse.md` (`globals.css`, `use-accessible-dialog.ts`).
- Arquivos impactados:
  - `apps/lousa-viva/src/app/{globals.css,layout.tsx}` e opcionalmente `apps/lousa-viva/public/manifest.webmanifest` (+ ícones)
  - `apps/lousa-viva/src/components/{ArenaClient.tsx,UserMenu.tsx,LauncherClient.tsx,LobbyClient.tsx,QuestionReviewDrawer.tsx,ResultsClient.tsx,ReviewMissedModal.tsx,HistoryClient.tsx,AdminClient.tsx,LoginClient.tsx}`
  - `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts` (e/ou novo teste de layout mobile)

### Recursos necessários

- Ambiente local Node 20+ / `pnpm` e, para validação visual pós-implementação, emulação mobile no Chrome DevTools (`360×800`, `390×844`, `844×390`, `768×1024`) ou dispositivo real Android/iOS acessando a URL publicada.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado uma partida aberta em `/play/<sessionId>` num smartphone (`360×800` retrato e `844×390` paisagem), quando o professor visualiza uma questão com `imageUrl` e revela a explicação do gabarito, então a ilustração é exibida acima/abaixo do enunciado (`flex-col md:flex-row`) sem comprimir o texto, todas as 4 opções e o botão de ação ficam totalmente acessíveis com rolagem vertical fluida e sem overflow horizontal (`scrollWidth <= innerWidth`), enquanto em `1280×720` (`lg+`) a lousa mantém enquadramento 100% em `h-dvh` sem rolagem.
- [x] **CA02 (caso negativo de capacidade de plataforma):** Dado um navegador móvel onde `document.fullscreenEnabled` seja `false` (ex.: iPhone iOS Safari), quando o professor abre a `ArenaClient`, então o botão `Tela Cheia (F)` não é exibido de forma inoperante no cabeçalho mobile, e os controles de Tema/Som continuam acessíveis em menu/barra compacta.
- [x] **CA03:** Dado um professor (incluindo perfil Admin com avatar, nome, `Histórico`, `Admin` e `Sair`) autenticado em `/`, `/lobby`, `/history`, `/results` ou `/admin` em tela de `360px` de largura, quando visualiza o cabeçalho e o `UserMenu`, então todos os itens quebram de forma organizada sem extrapolar a largura da tela e mantêm área clicável `>= 44×44px` em `pointer: coarse`.
- [x] **CA04:** Dado qualquer link estilizado como botão fora de `<nav>` (`Ver Relatório`, `Aplicar Novamente`, `← Nova Aula`, `Abrir Nova Aula`, `Voltar para a Aula`) ou lista de cartões no Histórico e Baralhos Recentes em tela `375×812`, quando inspecionados os controles em `pointer: coarse`, então `100%` possuem área mínima `>= 44×44px` e títulos exibem até 2 linhas legíveis (`line-clamp-2`) com botões empilhados abaixo em `< sm`.
- [x] **CA05:** Dado qualquer campo editável (`<input>`, `<select>`, `<textarea>`) nas rotas ativas (`LauncherClient`, `LobbyClient`, `QuestionReviewDrawer`, `HistoryClient`, `AdminClient`, `LoginClient`), quando renderizado em viewport `< 640px`, então possui `font-size >= 16px` (`text-base sm:text-sm`), evitando zoom involuntário do iOS Safari ao focar.
- [x] **CA06 (caso-limite de modais em tela pequena):** Dado `QuestionReviewDrawer` ou `ReviewMissedModal` abertos em smartphone (`360×640` retrato ou `844×390` paisagem) com questões longas e mensagens de alerta, então o cabeçalho compacto + rodapé permanecem sempre alcançáveis, o corpo interno rola suavemente (`max-h-[92dvh]` + `overflow-y-auto` sem vazar scroll para o fundo) e o editor de baralho mantém área útil confortável para digitação.
- [x] **CA07:** Dado um smartphone acessando `/` (`LauncherClient`) e `/lobby/<sessionId>` (`LobbyClient`), quando visualiza a Home, então a seção de **Extensão Chrome Desktop** aparece recolhida com indicação clara de uso em computador, priorizando upload de fotos/arquivos, `.aulaplay.json`, Aulas Demo e Baralhos Recentes; e no Lobby o CTA **Iniciar Jogo →** permanece acessível em barra inferior fixa adaptada à *safe area* em `< lg`.
- [x] **CA08:** Dado a página `/results/<sessionId>` aberta em smartphone (`< 600px`) com 10+ questões no Termômetro Pedagógico, quando o usuário rola a página até os cards de questões, então não há *scroll* duplo preso dentro de `.table-wrapper` (os cards fluem diretamente com a página), mantendo o formato tabela com rolagem em desktop e a impressão A4 intacta.
- [x] **CA09:** `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `pnpm --filter @lousa-viva/web build:static` e `scan-static-secrets.mjs` passam sem erros nem regressões.

## O que a atividade não inclui

- Reescrita de gestos complexos via bibliotecas externas (ex.: `framer-motion` ou `hammerjs`): motivo: CSS nativo + Flexbox/Grid + `<dialog>` nativo preservam leveza de bundle e melhor INP.
- Reativação do modo QR Code Ao Vivo / celular do aluno (`/j` e `apps/lousa-realtime`): motivo: mantido desligado por decisão de produto enquanto não houver migração para Cloudflare Workers / PartyServer.
- Cache offline avançado com Service Worker customizado para partidas não carregadas: motivo: `ServiceWorkerCleanup.tsx` limpa SWs legados para evitar problemas de atualização no Firebase Hosting Spark; foco aqui é usabilidade/layout mobile-first (Web App Manifest opcional sem SW offline).

### Considerado para o futuro (P2)

- Modo "Controle Remoto do Professor" no celular sincronizando slides/lousa aberta em outro navegador (ex.: via Firestore listener pontual ou WebSocket em Cloudflare Workers).
- Gesto de arrastar para baixo (*swipe-to-dismiss*) opcional via Pointer Events em modais estilo bottom-sheet caso haja demanda após validação com professores.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | Na Home (`/`) em telas de celular (`< lg`), prefere recolher o bloco **2. Conectar Slides do Navegador (Extensão Chrome)** dentro de um `<details>` colapsado ou ocultá-lo totalmente em dispositivos touch? | PO / UX | Não | Sugerido recolher em `<details>` com rótulo "Usar Extensão no Computador (Chrome Desktop)" para não esconder a descoberta caso o professor esteja planejando no celular para usar depois no notebook. |
| D02 | Deseja incluir também o `manifest.webmanifest` + ícone PNG para permitir "Adicionar à Tela Inicial" (atalho fullscreen estilo app em iPad/Android) nesta entrega? | PO / Dev | Não | Pendente confirmação antes da implementação (ou entra como `RF06` P2 nesta mesma SDD). |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Responsividade da `ArenaClient` em retrato, paisagem curto e desktop | unit / DevTools mobile | CA01, CA02 | Inspecionar classes de `ArenaClient` e emular `360×800`, `844×390` e `1280×720` com questão contendo `imageUrl` longa e explicação revelada. | Sem `overflow-hidden` travando `< lg`, imagem empilhada em `< md`, `Tela Cheia` oculto se `fullscreenEnabled === false`, e `h-dvh` preservado em `lg+`. |
| CT02 | Ausência de overflow horizontal e `UserMenu` em `360px` | unit / DevTools mobile | CA03, CA04 | Renderizar/emular `/`, `/lobby`, `/history`, `/results`, `/admin` como Admin em `360×800`. | `scrollWidth <= innerWidth` em todas as telas; `UserMenu` quebra sem sobrepor nem cortar links; links-botão possuem `>= 44px`. |
| CT03 | Prevenção de zoom no iOS (`font-size >= 16px` em campos mobile) | unit / manual iOS | CA05 | Auditar/inspecionar classes de `input`, `select` e `textarea` nos componentes ativos e testar foco no iOS Safari / WebKit. | Todos os campos possuem `text-base sm:text-sm` (`>= 16px` em `< 640px`), sem zoom automático ao tocar. |
| CT04 | `QuestionReviewDrawer` e `ReviewMissedModal` em viewport mobile | unit / DevTools | CA06 | Abrir ambos os `<dialog>` em `360×640` com questão longa, alerta ativo e teclado virtual aberto. | Modais contidos em `max-h-[92dvh]` com área de conteúdo rolável e botões de salvar/fechar/reforço sempre acessíveis. |
| CT05 | Priorização da Home (`/`) e CTA fixo do `LobbyClient` em `< lg` | unit / DevTools | CA07 | Abrir `/` e `/lobby` em `375×812` verificando bloco da Extensão Chrome e botão `Iniciar Jogo →`. | Bloco desktop da extensão inicia colapsado em `< lg`; botão `Iniciar Jogo →` fica acessível na barra inferior com `safe-area`. |
| CT06 | Termômetro Pedagógico sem scroll duplo em `< 600px` | unit / DevTools | CA08 | Abrir `/results` com 10+ questões em `375×812` e verificar CSS `.table-wrapper` em `@container (width < 600px)` e `@media print`. | Cards fluem sem barra de rolagem interna presa no mobile; tabela e impressão A4 permanecem íntegras. |
| CT07 | Pipeline completo e export estático sem regressões | CI / CLI | CA09 | Executar `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `pnpm --filter @lousa-viva/web build:static` e `scan-static-secrets.mjs`. | Todos os comandos concluem com exit code `0` e `0` segredos vazados em `out/`. |

## URL Complementar

- Documentação técnica base: [SDD/DONE/2026-12-14_melhorias-interacao-touch-e-mouse.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/DONE/2026-12-14_melhorias-interacao-touch-e-mouse.md)
- CSS global e utilitários mobile: [apps/lousa-viva/src/app/globals.css](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/app/globals.css)
- Componentes auditados: `apps/lousa-viva/src/components/{ArenaClient,UserMenu,LauncherClient,LobbyClient,QuestionReviewDrawer,ResultsClient,ReviewMissedModal,HistoryClient,AdminClient}.tsx`
- Protótipo / mockup: N/A
- Discussões relacionadas: Estudo e SDD solicitados em 2026-12-15 após publicação das features pedagógicas em produção.
- Referências de design: WCAG 2.5.5 / 2.5.8 (Target Size), iOS Safari WebKit Safe Area & Input Zoom Prevention.
- Issue / PR relacionado: N/A
