# [UX] Melhorias de Interação para Dispositivos Touch (Celular, Tablet, Lousa Digital) e Mouse (Desktop)

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-14 · **Atualizada em:** 2026-12-14

## Detalhes da Atividade

- **O que precisa ser feito:** Padronizar e evoluir as interações de ponta a ponta no front-end **AulaPlay** (`apps/lousa-viva`) para oferecer resposta física imediata, precisão ergonômica e acessibilidade tanto em **dispositivos touch** (smartphones de alunos em `/j`, tablets e lousas digitais interativas em `/lobby` e `/play`) quanto em **mouse/teclado** (notebooks e desktops de professores em `/`, `/lobby`, `/play`, `/results` e `/admin`).
- **Problema e evidência (auditoria executada no front-end atual):**
  1. **Zero feedback tátil/pressão (`:active`) e `touch-action` ausente:** a auditoria em `apps/lousa-viva/src/components/` e `app/globals.css` encontrou `0` usos de `touch-action: manipulation` e `0` usos de feedback de pressão (`active:scale-*` / `:active`), além de apenas `1` uso de `select-none`. Em celulares e lousas touch, toques rápidos nas opções da Arena (`ArenaClient.tsx:597-660`) e do Controle do Aluno (`StudentControllerClient.tsx:456-480`) ficam sujeitos a seleção acidental de texto, atraso de gesto e falta de confirmação tátil imediata.
  2. **Estados `:hover` não isolados para ponteiro fino ("sticky hover") e feedback fraco no mouse:** há mais de 50 classes `hover:*` aplicadas incondicionalmente sem `@media (hover: hover)`, causando efeito de *hover preso* após toques no iOS/Android. Em contrapartida, os botões principais de resposta na Arena (`ArenaClient.tsx`) e no Controle do Aluno não possuem destaque nítido de elevação/borda no hover do mouse nem `cursor-pointer` padronizado.
  3. **Foco visível removido em 12 campos de formulário (`focus:outline-none`):** `LoginClient.tsx` (linhas 203, 234), `AdminClient.tsx` (linhas 360, 378, 397, 509, 524, 547, 569, 588), `LauncherClient.tsx` (linha 1170) e `LobbyClient.tsx` (linha 736) usam `focus:outline-none` alterando apenas a cor de borda sem anel `:focus-visible` com contraste `>= 3:1` (WCAG 1.4.11 / 2.4.7).
  4. **Alvos de toque incompletos em controles secundários:** `globals.css:394-403` define `--target-size: 44px` em `@media (pointer: coarse)`, mas omite `nav a` e `label:has(input[type="checkbox"], input[type="radio"])`; no `LobbyClient.tsx:722`, o seletor de cor de equipe usa `h-7 w-7` (`28px`), abaixo do mínimo de `44×44px` para toque (WCAG 2.5.5).
  5. **Viewport estático (`min-h-screen` / `100vh`) e grade fixa na Arena:** 14 arquivos (`LoginClient`, `LobbyClient`, `ResultsClient`, `AdminClient`, `LaunchClient`, `layout.tsx`, `page.tsx`) ainda usam `min-h-screen` em vez de `min-h-dvh`, gerando cortes sob barras de endereço móveis no iOS Safari / Android Chrome. Além disso, `ArenaClient.tsx:597` fixa `grid-cols-2` mesmo em telas retrato estreitas, e a barra de equipes (`ArenaClient.tsx:480-513`) não possui rolagem horizontal com `scroll-snap`.
  6. **Controles dependentes de mouse expostos em touch e teclados móveis sem `enterKeyHint`:** o bookmarklet arrastável (`LauncherClient.tsx:1090`, `draggable`) exibe instrução de arrastar mesmo em telas touch (`pointer: coarse`), e formulários móveis (`StudentPinEntryClient.tsx`, `StudentControllerClient.tsx`, `LoginClient.tsx`) não especificam `enterKeyHint` (`go`, `send`, `done`).
- **Impacto de não fazer:** Em sala de aula, professores em lousas digitais touch e alunos no celular sofrem com toques perdidos, seleção acidental de texto, hover "travado" e alvos pequenos, enquanto professores no desktop/mouse têm baixa clareza visual de foco, hover e ações rápidas.
- **Para quem é destinado:** Professores operando no computador (mouse/trackpad/teclado) ou em lousa digital touch/tablet, e alunos jogando pelo celular em `/j` e `/j/<pin>`.
- **História de usuário:** Como professor ou aluno usando o AulaPlay no celular, tablet, lousa digital ou computador, quero que cada toque ou clique responda instantaneamente com feedback visual claro, alvos confortáveis e sem interferência de gestos ou zoom acidental do navegador.
- **Como saberemos que deu certo:**
  - `100%` dos botões de jogo, cards clicáveis e controles interativos com `touch-action: manipulation`, `user-select: none` nos botões de resposta e feedback físico (`:active { scale: 0.97 }`) respeitando `prefers-reduced-motion`.
  - `0` ocorrências de *sticky hover* em touch (`@media (hover: hover)`) e `100%` dos elementos clicáveis com feedback distinto entre *hover*, *press* e `:focus-visible` (contraste `>= 3:1`).
  - `100%` dos alvos interativos `>= 44×44px` em `@media (pointer: coarse)` (incluindo labels de radio/checkbox, links de navegação e seletor de cor do Lobby) e `>= 24×24px` em ponteiro fino.
  - `0` cortes por barra de endereço móvel (`min-h-dvh` + `env(safe-area-inset-*)`) em iOS Safari e Android Chrome.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Camada global de interação natural (`globals.css`):** aplicar `touch-action: manipulation` e `-webkit-tap-highlight-color: transparent` em controles interativos (`button`, `a`, `[role="button"]`, `summary`, `label`); adicionar feedback de pressão `:active` (`scale: 0.97`, transição `120ms ease-out` apenas no compositor) condicionado a `@media (prefers-reduced-motion: no-preference)`; isolar efeitos de elevação `:hover` em `@media (hover: hover) and (pointer: fine)` para eliminar *sticky hover* em telas touch. | P0 | CA01, CA02 |
| RF02 | **Padronização de `:focus-visible` acessível (WCAG 1.4.11 / 2.4.7):** criar regra global `:where(a, button, input, select, textarea, summary, [tabindex]):focus-visible` com `outline: 2px solid` de contraste `>= 3:1` e `outline-offset: 2px`, removendo `focus:outline-none` sem substituto visível nos 12 inputs de `LoginClient.tsx`, `AdminClient.tsx`, `LauncherClient.tsx` e `LobbyClient.tsx`. | P0 | CA02, CA06 |
| RF03 | **Alvos de toque completos em `@media (pointer: coarse)` (WCAG 2.5.5 / 2.5.8):** expandir a regra de `--target-size` em `globals.css` para cobrir `nav a` e `label:has(input[type="checkbox"], input[type="radio"])`, ajustar o seletor de cor de equipe em `LobbyClient.tsx` para mínimo `44×44px` em touch (ou hit-area estendida via `::after`) e garantir espaçamento mínimo de `8px` entre alvos adjacentes. | P0 | CA03 |
| RF04 | **Ergonomia da Arena (`/play`) e Controle do Aluno (`/j/<pin>`) para Touch + Mouse:** adicionar `select-none` e feedback tátil/hover distinto nos 4 cards de resposta (`ArenaClient.tsx`, `QrLiveArenaClient.tsx`, `StudentControllerClient.tsx`), tornar a grade de opções responsiva (`grid-cols-1 sm:grid-cols-2`), habilitar rolagem horizontal com `scroll-snap-type: x proximity` na barra de equipes em telas estreitas e exibir dicas de atalho de teclado (`[1]–[4]`, `Espaço`) apenas em `@media (hover: hover) and (pointer: fine)`. | P0 | CA01, CA04 |
| RF05 | **Adaptação de viewport dinâmico (`dvh`) e Safe Area:** migrar `min-h-screen` para `min-h-dvh` nas telas de fluxo principal (`layout.tsx`, `page.tsx`, `LoginClient`, `LobbyClient`, `ResultsClient`, `AdminClient`, `LaunchClient`) e aplicar `env(safe-area-inset-*)` nas barras ancoradas da Arena e do Controle do Aluno, com `scroll-padding-bottom` para evitar foco encoberto (WCAG 2.4.11). | P1 | CA05 |
| RF06 | **Adaptação por tipo de ponteiro no Launcher e formulários móveis:** em `LauncherClient.tsx`, ocultar/adaptar a instrução de arrastar bookmarklet (`draggable`) em `@media (pointer: coarse)` priorizando o botão de cópia/extensão, aprimorar o destaque visual de drag-and-drop no mouse (borda tracejada ativa + clique em toda a área), e adicionar `enterKeyHint` (`"go"` no PIN, `"send"` no apelido, `"done"` no login) + `cursor-pointer` consistente em elementos interativos. | P1 | CA04, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Performance de interação (INP):** todas as transições de hover/press/foco devem animar apenas propriedades de compositor (`transform`/`scale`, `opacity`, `box-shadow`), sem causar *layout thrashing* nem adicionar bibliotecas JS de gesto. | P0 | CA01, CA07 |
| RNF02 | **Acessibilidade e Preferências do SO:** respeitar integralmente `@media (prefers-reduced-motion: reduce)` (desativando `scale` e transições de movimento) e manter navegação completa por teclado (`Tab`, `Enter`, `Space`, `Esc`) sem dependência de mouse ou gesto touch exclusivo. | P0 | CA06, CA07 |
| RNF03 | **Compatibilidade Cross-Browser (Baseline):** utilizar exclusivamente recursos CSS/HTML Baseline Widely Available (`pointer: coarse`, `hover: hover`, `touch-action`, `dvh`, `focus-visible`, `scroll-snap-type`, `env(safe-area-inset-*)`), com fallback natural sem polyfills pesados. | P0 | CA05, CA07 |

### Dependências técnicas

- Arquivos impactados na implementação futura:
  - `apps/lousa-viva/src/app/globals.css`
  - `apps/lousa-viva/src/app/{layout.tsx,page.tsx,login/page.tsx,admin/page.tsx}`
  - `apps/lousa-viva/src/components/{ArenaClient.tsx,QrLiveArenaClient.tsx,StudentControllerClient.tsx,StudentPinEntryClient.tsx,LobbyClient.tsx,LauncherClient.tsx,LoginClient.tsx,AdminClient.tsx,ResultsClient.tsx}`
  - Testes em `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts` (e novo teste de regras CSS/interação).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado qualquer botão de resposta em `/play/<sessionId>` ou `/j/<pin>`, quando acionado por toque rápido no celular/lousa ou clique no mouse, então há feedback imediato de pressão (`scale: 0.97` sem seleção de texto nem zoom de duplo toque), respeitando `prefers-reduced-motion: reduce`.
- [x] **CA02:** Dado um dispositivo com mouse (`hover: hover` + `pointer: fine`), quando o cursor passa sobre cards de opção, botões e itens de lista, então o estado de *hover* é visualmente distinto dos estados *press* e `:focus-visible`; em dispositivo touch (`hover: none`), nenhum botão fica com *hover preso* após o toque.
- [x] **CA03:** Dado um dispositivo touch (`pointer: coarse`), quando inspecionados todos os controles interativos (botões, links de navegação, labels de radio/checkbox, seletor de cor no Lobby e botões do `/admin`), então `100%` possuem área clicável `>= 44×44px` sem sobreposição.
- [x] **CA04:** Dado a Arena em tela estreita/retrato ou com 4+ equipes, quando acessada em tablet/celular, então a grade de alternativas se reorganiza sem cortar texto (`grid-cols-1 sm:grid-cols-2`), a barra de equipes permite deslize horizontal nativo com `scroll-snap` e dicas de atalhos de teclado aparecem apenas em dispositivos com ponteiro fino.
- [x] **CA05:** Dado um smartphone com barra de endereço dinâmica e *notch* (iOS Safari / Android Chrome), quando o usuário navega por `/login`, `/j`, `/j/<pin>`, `/lobby` e `/play`, então nenhum conteúdo ou botão primário é cortado (`min-h-dvh` + `env(safe-area-inset-*)`).
- [x] **CA06:** Dado um usuário navegando apenas via teclado (`Tab`/`Shift+Tab`) em `/login`, `/admin`, `/` e `/lobby`, então todos os campos de formulário e botões exibem anel `:focus-visible` de alto contraste (`>= 3:1`), e teclados virtuais móveis exibem o rótulo de ação correto via `enterKeyHint`.
- [x] **CA07:** `pnpm -r typecheck`, `pnpm -r test`, `pnpm --filter @lousa-viva/web build:static` e `scan-static-secrets.mjs` passam sem erros nem regressões.

## O que a atividade não inclui

- Criação de app nativo iOS/Android ou gestos proprietários em JS (ex.: bibliotecas pesadas de swipe/drag): motivo: recursos nativos de CSS (`touch-action`, `scroll-snap`, Pointer Events) entregam física nativa com zero custo de bundle e melhor INP.
- Alterações de regras de negócio do motor de jogo (`game-engine.ts`) ou regras do Firestore.

## Sugestões de casos de teste

| # | Cenário | Tipo | Cobre | Passos | Resultado esperado |
|---|---------|------|-------|--------|--------------------|
| CT01 | Alvos de toque `>= 44×44px` e ausência de *sticky hover* em modo touch | unit / DevTools mobile | CA01, CA02, CA03 | Emular dispositivo touch (`pointer: coarse`, `hover: none`, `375×812`) em `/`, `/login`, `/lobby`, `/play` e `/j/482910`; tocar nos botões e medir bounding boxes. | Todos os controles `>= 44×44px`, sem texto selecionado, sem *hover* preso após toque. |
| CT02 | Estados combinados de mouse e teclado (*hover* + *press* + `:focus-visible`) | manual / DevTools | CA02, CA06 | Navegar com `Tab` e passar o mouse sobre inputs de `/login`, `/admin` e opções da Arena. | Anel `:focus-visible` nítido (`>= 3:1`) ao tabular; elevação/borda no hover do mouse; compressão sutil no clique. |
| CT03 | Responsividade da Arena e Controle do Aluno em retrato e paisagem | e2e / manual | CA04, CA05 | Abrir `/play/<id>` e `/j/<pin>` em `360×740`, `768×1024` e `1920×1080` com 4 equipes. | Opções sem corte, barra de equipes rolável com `scroll-snap`, barras respeitando `safe-area` e `dvh`. |
| CT04 | Preferência `prefers-reduced-motion: reduce` | unit / DevTools | CA01, CA07 | Ativar `prefers-reduced-motion: reduce` e acionar botões da Arena e modais. | Nenhuma animação de escala/translação executada; feedback continua claro por cor/borda. |
| CT05 | Teclado virtual móvel (`inputMode` + `enterKeyHint`) e adaptação do bookmarklet | unit / manual | CA06 | Inspecionar atributos de inputs em `StudentPinEntryClient`, `StudentControllerClient` e `LoginClient`; verificar seção de bookmarklet em `pointer: coarse`. | `inputMode="numeric"` + `enterKeyHint="go"` no PIN; instrução de arrastar oculta/adaptada em touch. |
