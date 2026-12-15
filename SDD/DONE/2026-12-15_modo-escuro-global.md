# [FEAT] Modo Escuro Global (Claro / Escuro / Sistema) em Todas as Rotas e Modais

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-15 · **Atualizada em:** 2026-12-15

## Detalhes da Atividade

- **O que precisa ser feito:** Implementar **Modo Escuro global** em toda a aplicação **AulaPlay** (`apps/lousa-viva`), cobrindo `/`, `/login`, `/launch`, `/lobby/[sessionId]`, `/results/[sessionId]`, `/history`, `/admin`, `UserMenu`, `QuestionReviewDrawer`, `ReviewMissedModal`, Termômetro Pedagógico e estados de carregamento/erro, com botão alternador acessível (`ThemeToggle`) e persistência local, mantendo o modo claro e a impressão A4 intactos.
- **Problema e evidência:**
  - Hoje apenas a `ArenaClient` (`/play/[sessionId]`) possui alternância de tema claro/escuro (`data-arena-theme`). Todas as demais rotas e modais (`LauncherClient`, `LobbyClient`, `ResultsClient`, `HistoryClient`, `AdminClient`, `LoginClient`, `LaunchClient`, `QuestionReviewDrawer`, `ReviewMissedModal`) renderizam exclusivamente superfícies claras (`bg-slate-50`, `bg-white`, `text-slate-900`), causando desconforto visual em ambientes com pouca luz ou em dispositivos com Modo Escuro do sistema operacional ativado.
- **Impacto de não fazer:** Professores que preparam aulas à noite ou utilizam o tablet/notebook em sala com iluminação reduzida sofrem ofuscamento ao navegar entre Home, Lobby, Editor do Baralho, Resultados e Histórico.
- **Para quem é destinado:** Professores usando o AulaPlay em desktop, tablet ou smartphone.
- **História de usuário:** Como professor usando o AulaPlay no celular, tablet ou computador, quero alternar entre Modo Claro e Modo Escuro (e respeitar a preferência do meu sistema por padrão) em todas as telas e modais, sem perder contraste nem afetar a impressão de relatórios.
- **Como saberemos que deu certo:**
  - Botão `ThemeToggle` (`>= 44×44px` em `pointer: coarse`) disponível nos cabeçalhos das rotas ativas (`/`, `/login`, `/lobby`, `/results`, `/history`, `/admin`), alternando a classe `.dark` no elemento `<html>` e `<meta name="color-scheme">` sem erro de hidratação React #418.
  - `100%` das páginas ativas, cartões, formulários, badges, tabelas responsivas e modais `<dialog>` legíveis e com contraste adequado no Modo Escuro e no Modo Claro.
  - Impressão `@media print` em `/results/[sessionId]` continua gerando relatório A4 branco com texto preto mesmo quando o Modo Escuro está ativo.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Infraestrutura de Tema (`tailwind.config.ts`, `ThemeProvider`, `ThemeToggle`, `layout.tsx`):** habilitar `darkMode: "class"` no Tailwind; criar `ThemeProvider` + `ThemeToggle` com persistência em `localStorage` (`lousa:app-theme`) e detecção inicial de `prefers-color-scheme: dark` via script pré-hidratação seguro (`beforeInteractive` / sem mismatch React #418), sincronizando `.dark` em `<html>` e `<meta name="color-scheme">`. | P0 | CA01, CA02, CA05 |
| RF02 | **Estilos Globais Escuros e Impressão A4 (`globals.css`):** adicionar suporte `.dark` para `body`, `.loading-spinner`, `.thermometer-table` (desktop e cards `@container (width < 600px)`), `.pin-input` e backdrops de `<dialog>`, garantindo em `@media print` a restauração forçada de fundo branco e texto escuro para impressão A4 limpa. | P0 | CA03, CA04 |
| RF03 | **Adaptação Visual Dark Mode em Todas as Rotas e Modais Ativos:** aplicar variantes `dark:*` com contraste WCAG AA em `LauncherClient`, `LobbyClient`, `ResultsClient`, `HistoryClient`, `AdminClient`, `LoginClient`, `LaunchClient`, `UserMenu`, `QuestionReviewDrawer`, `ReviewMissedModal`, `page.tsx`, `login/page.tsx`, `admin/page.tsx` e `ArenaClient` (estados de erro/loading e restauração do tema ativo do app ao desmontar). | P0 | CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Zero Erro de Hidratação (React #418):** o HTML inicial renderizado no servidor e na hidratação do cliente deve ser 100% idêntico independentemente do tema salvo no `localStorage` ou de `prefers-color-scheme`. | P0 | CA02 |
| RNF02 | **Zero dependências externas e orçamento estático:** implementar sem bibliotecas externas de tema (`next-themes`, etc.), mantendo `output: "export"`, `build:static` e `scan-static-secrets.mjs` íntegros. | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/tailwind.config.ts`
- `apps/lousa-viva/src/app/{layout.tsx,globals.css,page.tsx,login/page.tsx,admin/page.tsx}`
- `apps/lousa-viva/src/components/{ThemeProvider.tsx,ThemeToggle.tsx,UserMenu.tsx,LauncherClient.tsx,LobbyClient.tsx,ResultsClient.tsx,HistoryClient.tsx,AdminClient.tsx,LoginClient.tsx,LaunchClient.tsx,QuestionReviewDrawer.tsx,ReviewMissedModal.tsx,ArenaClient.tsx}`
- `apps/lousa-viva/src/__tests__/{hydration-safety.test.ts,arena-accessibility.test.ts}`

### Recursos necessários

- Node 20+ / `corepack pnpm` e Firebase CLI.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o professor acessando `/`, `/login`, `/lobby/<id>`, `/results/<id>`, `/history` ou `/admin`, quando clica no botão alternador de tema (`ThemeToggle`), então a interface alterna imediatamente entre Modo Claro e Modo Escuro, salva a escolha em `localStorage` e atualiza `<meta name="color-scheme">` e controles nativos (`radio`, `select`, scrollbars).
- [x] **CA02 (zero erro de hidratação e FOUC):** Dado o navegador com `lousa:app-theme="dark"` salvo ou `prefers-color-scheme: dark` ativo, quando qualquer rota pré-renderizada é carregada ou recarregada, então o `ThemeProvider` hidrata sem divergência entre SSR e cliente (paridade validada em `hydration-safety.test.ts`).
- [x] **CA03:** Dado o Modo Escuro ativado em todas as rotas ativas e nos modais `QuestionReviewDrawer` e `ReviewMissedModal`, quando inspecionados textos, inputs, botões, alertas e Termômetro Pedagógico, então todos possuem superfícies escuras (`slate-950`/`slate-900`/`slate-800`) e textos legíveis de alto contraste.
- [x] **CA04:** Dado o professor em `/results/<sessionId>` com o Modo Escuro ativado, quando aciona **Imprimir / Salvar PDF** (`@media print`), então o relatório impresso mantém fundo branco e texto preto legível em formato A4.
- [x] **CA05:** `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `pnpm --filter @lousa-viva/web build:static` e `scan-static-secrets.mjs` passam sem erros nem vazamentos.

## O que a atividade não inclui

- Editor de paleta customizável pelo usuário (além de Claro/Escuro): motivo: escopo focado em acessibilidade e conforto visual consistente.

### Considerado para o futuro (P2)

- Opção explícita de 3 estados (`Sistema` / `Claro` / `Escuro`) no menu do usuário caso solicitado após feedback.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | N/A | Dev | Não | Alternância direta Claro/Escuro com detecção inicial automática de `prefers-color-scheme` cobre todos os cenários sem complexidade extra. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Paridade SSR vs Hidratação com Modo Escuro salvo e `prefers-color-scheme: dark` | unit | CA02 | Renderizar todas as rotas com `ThemeProvider` e `lousa:app-theme="dark"` em `localStorage`. | HTML inicial idêntico entre SSR e cliente; zero erro React #418. |
| CT02 | Cobertura de `darkMode: "class"`, `ThemeToggle`, `globals.css` e `@media print` | unit | CA01, CA03, CA04 | Verificar `tailwind.config.ts`, classes `dark:` nos componentes ativos, regras `.dark` e `@media print` em `globals.css`. | Configuração completa, `.touch-target` no toggle e print forçando claro. |
| CT03 | Pipeline completo e export estático | CI / CLI | CA05 | Executar `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`. | Todos passam com exit code `0`. |

## URL Complementar

- Configuração Tailwind: [tailwind.config.ts](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/tailwind.config.ts)
- Estilos globais: [globals.css](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/app/globals.css)
