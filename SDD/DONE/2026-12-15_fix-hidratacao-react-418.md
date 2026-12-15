# [FIX] Eliminar Erro de Hidratação React #418 no Carregamento Estático

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-15 · **Atualizada em:** 2026-12-15

## Detalhes da Atividade

- **O que precisa ser feito:** Corrigir a divergência entre o HTML pré-renderizado no export estático (`output: "export"`) e a primeira renderização no cliente (hidratação React 19), eliminando o erro `Uncaught Error: Minified React error #418 (HTML)` em produção (`https://aulaplay-web.web.app`).
- **Problema e evidência:**
  - Erro capturado no console em produção (`2026-12-15`): `Minified React error #418; visit https://react.dev/errors/418?args[]=HTML&args[]=`.
  - Auditoria técnica em `apps/lousa-viva/src/components/LobbyClient.tsx`: a função `initState(sessionId, initialSession)` passada ao `useReducer` executa `loadMatchState(sessionId)` de forma síncrona durante a renderização inicial. No build estático (`out/lobby/session.html`), `typeof window === "undefined"` faz o HTML estático renderizar o spinner `<progress aria-label="Carregando lobby" />`, enquanto na hidratação do navegador (`typeof window !== "undefined"`), se houver partida salva em `sessionStorage`/`localStorage` para o `sessionId` da URL, o cliente renderiza o Lobby completo logo no primeiro render, divergindo do HTML do servidor e disparando o erro React #418.
  - Além disso, não há hoje nenhum teste automatizado validando a paridade entre renderização SSR (`window === undefined`) e renderização inicial de hidratação no cliente (`window` + `localStorage` populados) para as rotas da aplicação.
- **Impacto de não fazer:** Ao recarregar ou abrir diretamente `/lobby/<sessionId>` com partida salva localmente, o React aborta a hidratação com erro #418 e força a reconstrução completa da árvore no cliente, degradando desempenho e gerando erros não tratados no console.
- **Para quem é destinado:** Professores acessando o AulaPlay em produção (desktop, tablet ou smartphone).
- **História de usuário:** Como professor acessando ou recarregando o AulaPlay em produção, quero que todas as rotas hidratem sem erros do React no console, para garantir inicialização estável em qualquer navegador ou dispositivo.
- **Como saberemos que deu certo:**
  - `0` divergências entre HTML SSR (`window === undefined`) e renderização inicial no cliente (com `window`, `location.pathname` e `localStorage` preenchidos) em todas as rotas ativas (`/` `LauncherClient`, `/login`, `/launch`, `/lobby/[sessionId]`, `/play/[sessionId]`, `/results/[sessionId]`, `/history`, `/admin`).
  - `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `build:static` e `scan-static-secrets.mjs` passando sem erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Hidratação determinística em `LobbyClient.tsx`:** inicializar o estado inicial (`initState`) exclusivamente a partir de `initialSession` (retornando `null` quando `initialSession === null`, como no export estático), deixando a leitura de `loadMatchState(sessionId)` exclusivamente para o `useEffect` pós-hidratação já existente. | P0 | CA01, CA02 |
| RF02 | **Auditoria e teste automatizado de paridade SSR vs Hidratação Cliente:** adicionar suíte de teste automatizado renderizando os componentes ativos (`LauncherClient`, `LoginClient`, `HistoryClient`, `AdminClient`, `LaunchClient`, `LobbyClient`, `ArenaClient`, `ResultsClient`) em modo SSR (`window === undefined`) e em modo pré-efeito de cliente (com `window`, `location.pathname`, `matchMedia` e `localStorage` preenchidos), garantindo HTML inicial idêntico. | P0 | CA01, CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Zero regressão no carregamento offline-first e modo SSR:** partidas salvas em `localStorage`/`sessionStorage` ou no Firestore devem continuar carregando normalmente no Lobby logo após a montagem (`useEffect`), e sessões passadas via `initialSession` no modo Node/SSR continuam hidratando imediatamente. | P0 | CA02 |
| RNF02 | **Qualidade e build estático limpo:** `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `build:static` e `scan-static-secrets.mjs` devem concluir com código `0`. | P0 | CA04 |

### Dependências técnicas

- `apps/lousa-viva/src/components/LobbyClient.tsx`
- `apps/lousa-viva/src/__tests__/hydration-safety.test.ts` (novo teste)

### Recursos necessários

- Node 20+ / `corepack pnpm` e acesso à CLI do Firebase para republicação em `aulaplay-web.web.app`.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado `/lobby/<sessionId>` acessado ou recarregado em export estático com uma partida já gravada em `localStorage`/`sessionStorage`, quando o React realiza a hidratação inicial sobre `lobby/session.html`, então a árvore inicial renderizada no cliente corresponde exatamente ao HTML estático (`<progress aria-label="Carregando lobby" />`), sem erro React #418.
- [x] **CA02 (fluxo pós-montagem e modo SSR):** Dado `LobbyClient` montado no cliente sem `initialSession` (com partida salva em `localStorage`) ou com `initialSession` preenchido (modo SSR), então após o `useEffect` (ou imediatamente quando `initialSession !== null`) o Lobby exibe o baralho, dinâmicas, equipes e botão `Iniciar Jogo →`.
- [x] **CA03 (paridade global de hidratação):** Dado os componentes das rotas ativas (`/`, `/login`, `/launch`, `/lobby/[sessionId]`, `/play/[sessionId]`, `/results/[sessionId]`, `/history`, `/admin`) renderizados em ambiente SSR e em ambiente cliente pré-`useEffect` (com `localStorage`, `sessionStorage`, `matchMedia` e `location.pathname` simulados), então a saída HTML inicial é 100% idêntica em ambos os ambientes.
- [x] **CA04:** `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `pnpm --filter @lousa-viva/web build:static` e `scan-static-secrets.mjs` passam integralmente após a correção.

## O que a atividade não inclui

- Alterações em regras do Firestore ou motor de jogo (`game-engine.ts`): motivo: o problema é estritamente de inicialização de estado na hidratação da UI.

### Considerado para o futuro (P2)

- Testes E2E em navegador headless (Playwright) monitorando `pageerror` e `console.error` em produção/preview.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | N/A | Dev | Não | Causa raiz identificada diretamente na inicialização síncrona de `loadMatchState` em `LobbyClient.tsx`. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Paridade SSR vs Hidratação no `LobbyClient` com partida em `localStorage` | unit | CA01, CA02 | Gravar partida em `localStorage` simulado para `/lobby/sess_1` e comparar `renderToString` sem `window` vs com `window`. | HTML inicial 100% idêntico (`Carregando lobby`), sem mismatch de hidratação; e com `initialSession` preenchido renderiza o Lobby completo nos dois. |
| CT02 | Paridade SSR vs Hidratação em todas as rotas ativas | unit | CA03 | Renderizar `LauncherClient`, `LoginClient`, `HistoryClient`, `AdminClient`, `LaunchClient`, `ArenaClient`, `ResultsClient` em modo SSR vs cliente simulado. | `0` diferenças de HTML inicial em todos os componentes. |
| CT03 | Pipeline completo e export estático | CI / CLI | CA04 | Executar `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`. | Todos passam com exit code `0`. |

## URL Complementar

- Documentação React Error #418: https://react.dev/errors/418
- Componente corrigido: [LobbyClient.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/LobbyClient.tsx)
