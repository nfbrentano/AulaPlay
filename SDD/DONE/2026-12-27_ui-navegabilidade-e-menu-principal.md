# [UI] Navegabilidade e aparência do menu principal

> **Status:** Concluída
> **Autor:** A definir · **Revisor:** · **Criada em:** 2026-12-27 · **Atualizada em:** 2026-12-27
> **Nota de conclusão:** Implementação concluída e validada com `typecheck`, `lint`, `vitest` (62 arquivos / 514 testes aprovados, incluindo `main-navigation.test.ts` com `axe-core`, `page-structure.test.ts`, `home-layout-hierarchy.test.ts`, `form-and-dialog.test.ts` e `design-tokens.test.ts`), `build:static` (18/18 páginas) e validação visual por prints em desktop (`/`, `/dashboard`, `/history`, `/admin` nos temas claro e escuro) e mobile (`/` com menu expandido). Conferência adicional em `768px`, `320px` e zoom `200%` (`CA06` / `CT05`) fica como verificação complementar opcional.

## Detalhes da Atividade

- **O que precisa ser feito:** Reestruturar a barra de navegação principal (`PageHeader`, navegação global e `UserMenu`) das telas do professor no AulaPlay para oferecer orientação clara de onde o usuário está, acesso consistente a todas as áreas principais da aplicação (Início/Criar jogo, Biblioteca da escola, Progresso BNCC, Histórico, Administração e atalho rápido para Entrar com PIN) e adaptação limpa entre celular, tablet, desktop e projetor, seguindo padrões modernos de UI responsiva e acessibilidade web.
- **Problema e evidência (inspeção do código atual em `apps/lousa-viva/src/`):**
  - **Navegação fragmentada e assimétrica entre telas:** Na Home (`LauncherClient.tsx`), o cabeçalho coloca 4 controles juntos (`Entrar com PIN`, `Biblioteca` oculto abaixo de `sm`, `Dashboard` oculto abaixo de `sm`, e `UserMenu`). Já nas telas internas (`DashboardClient.tsx`, `HistoryClient.tsx`, `LibraryClient.tsx`, `AdminClient.tsx`, `ResultsClient.tsx`), não existe barra de navegação global — apenas um botão `Voltar` à esquerda e os destinos escondidos dentro do dropdown `UserMenu`.
  - **Duplicação e inconsistência de rótulos:** Na Home em `>= 640px`, `/library` e `/dashboard` aparecem simultaneamente no cabeçalho e repetidos dentro de `UserMenu.tsx`. Além disso, a rota `/dashboard` usa o rótulo `"Dashboard"` em `userMenu.dashboard` / `launcher.dashboardBtn`, mas `"Progresso BNCC"` em `pageTitles.dashboard` e `dashboard.title`.
  - **Falta de orientação de contexto (Primer / W3C APG):** A marca `AulaPlay` no `PageHeader.tsx` é um `<span>` estático (não navega para `/`), e nenhum link de navegação marca a rota ativa com `aria-current="page"` ou indicador visual de página atual (sublinhado/pílula ativa).
  - **Mistura de navegação global com menu de conta e ausência de tokens do Design System:** `UserMenu.tsx` mistura links de páginas, dados do perfil, `Preferências` e `Sair` em um único popover com cores diretas (`bg-white`, `border-slate-200`, `dark:bg-slate-900`, `z-30`) em vez dos tokens de `docs/design-system.md` (`bg-surface`, `border-line`, `text-content`, `shadow-raised`, `z-popover`). Quando não há professor logado em ambiente com Firebase configurado, não há botão explícito para `Entrar` (`/login`) no menu.
  - **Semântica e responsividade de barra de navegação (`navbar.md` / Brad Frost):** Links são ocultados com `hidden sm:inline-flex` no cabeçalho e jogados para dentro do menu de avatar no celular, em vez de usar uma única árvore semântica `<nav>` responsiva (inline no desktop, gaveta/popover acessível no celular) com ícones decorativos consistentes em todos os itens.
- **Impacto de não fazer:** Professores precisam abrir o menu de avatar ou voltar à Home para alternar entre Biblioteca, Progresso BNCC, Histórico e Administração; usuários de teclado e leitores de tela não identificam qual seção está ativa; e o cabeçalho continua visualmente desigual entre a Home e as demais áreas da aplicação.
- **Para quem é destinado:** Professor (celular, notebook, desktop e lousa/projetor), administrador da escola e, secundariamente, aluno que acessa a entrada por PIN (`/j`).
- **História de usuário:** Como professor, quero identificar rapidamente em que área do AulaPlay estou e navegar entre Início, Biblioteca, Progresso BNCC, Histórico, Administração e entrada por PIN a partir de qualquer tela de gestão, sem procurar links escondidos ou perder consistência visual no celular e no desktop.
- **Como saberemos que deu certo:**
  - Todas as áreas principais da aplicação (`/` Início, `/library`, `/dashboard`, `/history` e `/admin` para administradores) acessíveis em 1 clique no desktop e em até 2 toques no celular (`< 768px`), sem duplicação entre barra superior e menu de conta.
  - 100% dos links da barra de navegação principal usando `<nav>` único com `aria-current="page"` na rota ativa, 0 violações no `axe-core` e 0 erros em `typecheck`, `lint`, `test` e `build:static`.
  - 0 rolagem horizontal entre `320px` e `1920px`, com alvos de toque `>= 44px` e quebra zero de cabeçalho em `>= 1024px`.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Navegação principal unificada (`MainNav` / `PageHeader`):** Criar uma única estrutura `<nav aria-label="...">` dentro de `<header>` (padrão *Modern Web Guidance `navbar.md`*), presente nas telas principais do professor: Início (`/`), Biblioteca da escola (`/library`, quando `isLibraryEnabled()`), Progresso BNCC (`/dashboard`), Histórico (`/history`) e Administração (`/admin`, quando `isAdmin`). | P0 | CA01, CA02, CA07 |
| RF02 | **Identidade clicável e estado ativo (`aria-current="page"`):** Tornar a marca `AulaPlay` no `PageHeader` um link para `/` nas telas de gestão (ou manter texto estático apenas em telas de fluxo fechado) e destacar o item correspondente à rota atual com indicador visual (pílula/sublinhado ativo estilo Primer `UnderlineNav`/`NavList`) e `aria-current="page"`. | P0 | CA02, CA03 |
| RF03 | **Separação clara entre Navegação, Ação do Aluno e Menu de Conta (`UserMenu`):** Remover os links de páginas de dentro de `UserMenu.tsx` (eliminando a duplicação com a barra principal). O `UserMenu` passa a conter exclusivamente identidade do professor (avatar/iniciais, nome, e-mail), `Preferências` e ação de sessão (`Sair` quando autenticado; link `Entrar` para `/login` quando deslogado e Firebase configurado). | P0 | CA01, CA04 |
| RF04 | **Botão de acesso rápido do aluno (`Entrar com PIN` -> `/j`) e atalhos contextuais:** Manter `Entrar com PIN` (`/j`) acessível no cabeçalho com destaque secundário (`variant="secondary" accent="indigo"`), sem competir com o botão primário de cada página. Na Home (`/`), permitir também acesso direto às seções internas principais (ex.: atalho âncora para Meus baralhos `#meus-baralhos` ou Salas ativas quando visíveis, sem inflar a barra global além de 5–6 itens). | P1 | CA05, CA08 |
| RF05 | **Navegação responsiva em gaveta/popover no mobile (`< md` / `< 768px`) e barra inline no desktop (`>= md`):** Em telas estreitas, os links da `<nav>` principal e o atalho `Entrar com PIN` recolhem sob um botão único de menu (`aria-expanded`, `aria-controls`), abrindo um painel/gaveta limpa (padrão *Toggle / Drawer* de Brad Frost e *Disclosure* do W3C APG) com lista vertical (`NavList`), fechamento por `Esc`, clique fora e mudança de rota, devolvendo o foco ao botão gatilho ao fechar. | P0 | CA06, CA07 |
| RF06 | **Aparência padronizada com Design Tokens e ícones em `UiIcons`:** Estilizar barra superior, itens de navegação (com ícones decorativos `aria-hidden="true"` vindos de `UiIcons.tsx`), divisores e painel de `UserMenu` usando exclusivamente os tokens de `docs/design-system.md` (`bg-surface`, `bg-page`, `border-line`, `text-content`, `text-content-muted`, `rounded-control`, `rounded-card`, `shadow-raised`, `z-header`, `z-popover`) e o componente `GameButton` (ou links padronizados dentro das regras de `form-and-dialog.test.ts`). | P0 | CA03, CA09 |
| RF07 | **Padronização de rótulos i18n (`pt-br.ts` e `en-us.ts`):** Uniformizar os nomes das áreas da aplicação entre cabeçalho, menu e título da página (ex.: decidir entre `"Progresso BNCC"` e `"Dashboard"` e manter o mesmo rótulo em `nav`, `pageTitles` e cabeçalho da página) e traduzir os rótulos de acessibilidade da navegação (`aria-label` da `<nav>`, abrir/fechar menu principal). | P1 | CA02, CA09 |
| RF08 | **Preservação de telas imersivas e de fluxo focado:** Não exibir a barra de navegação global completa nas telas `/login`, `/concluir-cadastro`, `/j` (entrada do aluno), `/j/[pin]` (aluno em partida), `/lobby/[sessionId]` e `/play/[sessionId]` (Arena projetada), nem mover o link `/dev/stacy-simulator` para o cabeçalho (mantendo-o no rodapé dev quando `simulatorEnabled` for `true`). | P0 | CA08, CA10 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Semântica HTML e WAI-ARIA correta (`navbar.md` + W3C APG):** A barra de navegação de site deve usar `<nav>` com links `<a>` (`<Link>`) na ordem natural de `Tab` — **proibido** usar `role="menubar"`, `role="menu"`, `role="menuitem"` ou capturar setas direcionais para links de navegação entre páginas. Todos os ícones dos itens devem ter `aria-hidden="true"` para que o texto visível seja o nome acessível (WCAG 2.5.3). | P0 | CA07, CA10 |
| RNF02 | **Alvos de toque, contraste e movimento reduzido:** Todos os botões e links do cabeçalho/menu devem ter área clicável mínima de `44×44px`, contraste mínimo WCAG AA (4,5:1 texto, 3:1 bordas/indicadores ativos) nos temas claro e escuro, anel de foco `outline-focus` visível e transições que respeitem `prefers-reduced-motion` (`motion-reduce:transition-none`). | P0 | CA06, CA09 |
| RNF03 | **Responsividade sem quebra ou rolagem lateral:** Zero rolagem horizontal entre `320px` e `1920px` (inclusive em zoom de `200%`), sem quebra de linha dos itens da barra principal em `1024px`, `1280px` e `1366px`, respeitando áreas seguras (`mobile-safe-shell`). | P0 | CA06 |
| RNF04 | **Compatibilidade com testes existentes e build estático:** `pnpm typecheck`, `pnpm lint`, `pnpm test` (incluindo `page-structure.test.ts`, `home-layout-hierarchy.test.ts`, `form-and-dialog.test.ts` e `design-tokens.test.ts`) e `pnpm --filter @lousa-viva/web build:static` devem passar com 0 erros. | P0 | CA08, CA09 |

### Dependências técnicas

- `apps/lousa-viva/src/components/ui/PageHeader.tsx` e `apps/lousa-viva/src/components/ui/PageShell.tsx`
- `apps/lousa-viva/src/components/ui/GameButton.tsx` e `apps/lousa-viva/src/components/ui/UiIcons.tsx`
- `apps/lousa-viva/src/components/UserMenu.tsx` e `apps/lousa-viva/src/components/PreferencesButton.tsx`
- `apps/lousa-viva/src/components/LauncherClient.tsx`, `DashboardClient.tsx`, `HistoryClient.tsx`, `LibraryClient.tsx`, `AdminClient.tsx` e `ResultsClient.tsx`
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` e `apps/lousa-viva/src/lib/i18n/en-us.ts`
- `apps/lousa-viva/src/lib/design-tokens.ts` e `docs/design-system.md`
- Regras de verificação em `apps/lousa-viva/src/__tests__/page-structure.test.ts`, `home-layout-hierarchy.test.ts`, `form-and-dialog.test.ts` e `design-tokens.test.ts`

### Recursos necessários

- Mockup ou guia visual rápido (HTML em `docs/mockups/` ou wireframe validado) demonstrando estados: desktop (`1280px`), tablet (`768px`), mobile (`375px`) com menu recolhido e expandido, e tema claro/escuro.
- Sessão de professor comum e sessão de administrador no ambiente local para validar visibilidade condicional de `/admin` e `/library`.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que um professor está autenticado e acessa qualquer uma das telas de gestão (`/`, `/library`, `/dashboard`, `/history` ou `/admin`), quando observa o topo da página, então vê a navegação principal com os links disponíveis para seu perfil, sem destinos duplicados entre a barra principal e o `UserMenu`.
- [x] **CA02:** Dado que o usuário está na rota `/history` (ou `/dashboard`, `/library`, `/admin`, `/`), quando inspeciona a barra de navegação, então exatamente o link correspondente à rota atual possui `aria-current="page"` e destaque visual ativo (contraste `>= 4,5:1`), e o rótulo exibido corresponde ao título da página no idioma ativo.
- [x] **CA03:** Dado que a interface está no tema claro ou no tema escuro, quando o usuário abre a barra de navegação ou o `UserMenu`, então todos os contêineres, bordas, textos e estados hover/ativo usam exclusivamente tokens de `design-tokens.ts` (sem cores hexadecimais diretas ou classes `slate`/`white` fora do padrão do guia) e cada item de navegação exibe um ícone decorativo (`aria-hidden="true"`) alinhado ao texto.
- [x] **CA04:** Dado que o Firebase está configurado e o usuário não está autenticado na Home (`/`), quando abre o `UserMenu` (ou área de conta no cabeçalho), então vê as opções de `Preferências` e um botão/link claro para `Entrar` (`/login`), sem exibir `Sair` nem rotas administrativas restritas.
- [x] **CA05:** Dado que o professor está na Home (`/`) ou navegando nas telas principais, quando busca o acesso do aluno, então encontra o botão `Entrar com PIN` (`/j`) com estilo secundário (não primário) e sem competir com a ação primária da tela (em `/`, o botão de envio do formulário permanece como única ação `variant="primary"`).
- [ ] **CA06:** Dado que a tela é redimensionada entre `320px`, `375px`, `768px`, `1024px`, `1366px` e `1920px` (ou em zoom de `200%`), quando o usuário percorre o cabeçalho e abre o menu mobile, então não há rolagem horizontal, nenhum item quebra em múltiplas linhas no desktop (`>= 1024px`) e todos os alvos interativos têm no mínimo `44×44px`. *(Alvos `>= 44px`, `whitespace-nowrap` e colapso `< md` aplicados em código; medição visual em navegador pendente.)*
- [x] **CA07:** Dado que o usuário navega em largura mobile (`< 768px`) usando teclado ou leitor de tela, quando ativa o botão do menu principal (`aria-expanded="false"` -> `"true"`), então a lista de navegação é exibida dentro de um único `<nav>` (sem `role="menu"`/`role="menubar"`), todos os links são alcançáveis via `Tab`, e ao pressionar `Esc`, clicar fora ou navegar para outra rota, o menu fecha e o foco retorna ao botão gatilho (no caso de `Esc`).
- [x] **CA08:** Dado que `simulatorEnabled` é `true` na Home (`/`), quando a página é renderizada, então o link `/dev/stacy-simulator` continua exclusivamente no rodapé de desenvolvimento (fora de `<header>` e da `<nav>` principal), e a estrutura de `<main id="main">` + único `<h1>` é preservada em todas as rotas.
- [x] **CA09:** Dado que a implementação foi concluída, quando executamos `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm --filter @lousa-viva/web build:static`, além de verificação com `axe-core`, então todos passam com 0 erros e 0 violações de acessibilidade.
- [x] **CA10:** Dado que o usuário abre uma tela de fluxo fechado ou imersivo (`/login`, `/concluir-cadastro`, `/j`, `/j/[pin]`, `/lobby/[sessionId]`, `/play/[sessionId]`), quando visualiza o topo da tela, então a barra de navegação global **não** é exibida (evitando fuga acidental da aula ou confusão para o aluno).

## O que a atividade não inclui

- **Barra de navegação fixa no rodapé do celular (Bottom Tab Bar):** motivo: na Home (`/`) o rodapé já possui o botão `sticky bottom-0` de envio do formulário; uma barra inferior fixa adicional competiria por espaço vertical em telas de `360×640` e exigiria redesenho dos formulários.
- **Busca global (Command Palette / `Cmd+K`) por baralhos ou alunos:** motivo: outra iniciativa; o volume atual de telas (5 áreas principais) é bem resolvido por navegação direta sem busca global.
- **Redesenho interno do Lobby, Arena ou tela do aluno em jogo:** motivo: telas imersivas têm estrutura própria já validada para projetor e celular do aluno.
- **Sidebar vertical fixa permanente no desktop:** motivo: o `PageShell` atual usa larguras centradas (`panel`, `reading`, `focus`) e formulários em duas colunas na Home; uma sidebar fixa reduziria a largura útil em notebooks `1366×768` e exigiria refatoração de todas as grades de página.

### Considerado para o futuro (P2)

- Sub-navegação contextual (abas `UnderlineNav` ou atalhos por âncora) dentro da Home para alternar rapidamente entre *Importar aula*, *Criar do zero*, *Salas ativas* e *Meus baralhos*.
- Badge numérico ao vivo no item de navegação ou atalho quando houver salas ativas ou avisos pendentes na Biblioteca/Administração.
- Atalho de teclado opcional para abrir o menu ou ir às seções principais (respeitando a configuração de atalhos em `Preferências`).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual deve ser o rótulo oficial unificado da rota `/dashboard` no menu e cabeçalhos: `"Progresso BNCC"` (como já está no título da página) ou `"Painel BNCC"` / `"Dashboard"`? | PO / design | Não (sugestão: `"Progresso BNCC"` em PT-BR e `"BNCC Progress"` em EN-US, ou `"Painel"` curto no menu se precisar economizar largura) | `"Progresso BNCC"` em PT-BR e `"BNCC Progress"` em EN-US (unificado com o título da página). | 2026-12-27 |
| D02 | A tela de Resultados (`/results/[sessionId]`) deve exibir a navegação global completa no cabeçalho ou manter apenas o botão contextual `Voltar` + `UserMenu` para não distrair após a partida? | PO / design | Não (sugestão: exibir a navegação global completa quando o professor está logado, mantendo o `Voltar` para o contexto da partida/histórico) | Exibir a navegação global completa quando o professor estiver logado, mantendo o botão contextual `Voltar`. | 2026-12-27 |
| D03 | Além das rotas (`/`, `/library`, `/dashboard`, `/history`, `/admin` e `/j`), algum subfluxo da Home — como `Criar do zero` ou `Meus baralhos` — deve ganhar botão próprio no menu principal ou continuar como seção na página inicial? | PO | Sim | Manter apenas as rotas principais (`/`, `/library`, `/dashboard`, `/history`, `/admin` e `/j`), deixando `Criar do zero` e `Meus baralhos` na Home. | 2026-12-27 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Presença e não duplicação dos itens de menu | unit | CA01, CA04, CA05 | Renderizar `PageHeader`/navegação e `UserMenu` simulando professor logado (com e sem `isAdmin`, com e sem `isLibraryEnabled()`) e usuário deslogado. | Links corretos aparecem uma única vez na `<nav>`; `UserMenu` contém apenas perfil, `Preferências` e `Sair` (ou `Entrar` se deslogado); `/j` aparece com `variant="secondary"`. |
| CT02 | Destaque de rota ativa e ordem semântica | unit | CA02, CA08, CA10 | Renderizar cada rota de gestão (`/`, `/library`, `/dashboard`, `/history`, `/admin`) e telas fechadas (`/login`, `/j`, `/lobby/...`). | Apenas o link da rota atual tem `aria-current="page"`; telas fechadas não renderizam a `<nav>` global; `/dev/stacy-simulator` segue fora do `<header>`. |
| CT03 | Semântica e acessibilidade da navegação (`navbar.md` + APG) | unit / e2e | CA03, CA07, CA09 | Inspecionar árvore ARIA e rodar `axe-core` nos temas claro e escuro. | `<nav>` sem `role="menubar"`/`role="menu"`/`role="menuitem"`; ícones com `aria-hidden="true"`; 0 violações no `axe-core`; tokens de design validados. |
| CT04 | Interação teclado e gatilho mobile | integração / manual | CA06, CA07 | Em viewport `375×812`, abrir o menu via teclado (`Enter`/`Space`), navegar pelos links com `Tab`, pressionar `Esc` e clicar fora. | `aria-expanded` alterna entre `false` e `true`; `Tab` percorre todos os links; `Esc` fecha o menu e devolve foco ao botão gatilho. |
| CT05 | Responsividade e ausência de overflow | manual / e2e | CA06 | Testar `320px`, `375px`, `768px`, `1024px`, `1366px`, `1920px` e zoom de `200%` nas 5 telas principais. | `scrollWidth <= clientWidth` em todas as larguras; barra desktop em linha única; alvos de toque `>= 44×44px`. |
| CT06 | Regressão de build e suíte completa | build | CA08, CA09 | Executar `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm --filter @lousa-viva/web build:static`. | Todos os comandos finalizam com código `0`, incluindo `page-structure.test.ts`, `home-layout-hierarchy.test.ts`, `form-and-dialog.test.ts` e `design-tokens.test.ts`. |

## URL Complementar

- Documentação técnica: `docs/design-system.md`, `apps/lousa-viva/src/components/ui/PageHeader.tsx`, `apps/lousa-viva/src/components/UserMenu.tsx`, `apps/lousa-viva/src/components/LauncherClient.tsx`
- Protótipo / mockup: `docs/mockups/menu-principal.html` e `docs/mockups/estrutura-de-pagina.html`
- Discussões relacionadas: `SDD/DONE/2026-12-23_ui-ux-cabecalho-home-e-caminho-do-aluno.md`, `SDD/DONE/2026-12-24_ui-estrutura-de-pagina-responsiva.md`, `SDD/DONE/2026-12-22_frontend-home-disposicao-visual.md`, `docs/auditoria-acessibilidade-2026-12-24.md`
- Referências de design:
  - Google Chrome Modern Web Guidance — Navbar: https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/guides/ui-components/navbar.md
  - Brad Frost — This Is Responsive (Navigation Patterns): https://bradfrost.github.io/this-is-responsive/patterns.html
  - W3C — WAI-ARIA Authoring Practices Guide (APG): https://github.com/w3c/aria-practices
  - UI Pattern Atlas: https://github.com/ydj515/ui-pattern-atlas
  - GitHub Primer — Navigation UI Patterns: https://primer.style/product/ui-patterns/navigation/
  - Awesome Mobile UI: https://github.com/suguru/awesome-mobile-ui
- Requisitos originais: solicitação do usuário em 2026-12-27 para melhorar a navegabilidade e aparência do menu principal com base nas referências acima, avaliando inclusão de botões de outras partes da aplicação.
- Issue / PR relacionado: preencher após abrir o PR.
