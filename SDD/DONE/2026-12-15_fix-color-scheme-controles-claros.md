# [FIX] Forçar `color-scheme: light` padrão nas páginas claras e restaurar ao sair da Arena

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-15 · **Atualizada em:** 2026-12-15

## Detalhes da Atividade

- **O que precisa ser feito:** Ajustar o `color-scheme` padrão da aplicação para `light` em `layout.tsx` e `globals.css` (preservando alternância explícita `light`/`dark` apenas dentro da Arena) e restaurar `meta[name="color-scheme"]` para `light` ao sair da `ArenaClient`.
- **Problema e evidência:**
  - Print enviado em 2026-12-15 na rota `/lobby/sess_48b9f6850cee` com o `QuestionReviewDrawer` aberto em macOS com Modo Escuro ativo mostra os radio buttons não selecionados (`A)`, `C)`, `D)`) renderizados com preenchimento escuro/preto sobre fundo branco (`bg-white`).
  - Causa: `layout.tsx` (`viewport.colorScheme: "light dark"`) e `globals.css` (`:root { color-scheme: light dark; }`) permitem que o navegador aplique controles nativos de Modo Escuro (radios escuros, `<select>`, scrollbars e `CanvasText` branco no `:focus-visible`) sobre superfícies que usam cores claras fixas (`bg-white` / `bg-slate-50`). Além disso, ao sair da Arena com tema escuro, `meta[name="color-scheme"]` permanecia `"dark"` nas rotas seguintes.
- **Impacto de não fazer:** Controles nativos (`radio`, `checkbox`, `select`) ficam com visual escuro/ambíguo sobre cartões brancos e o anel `:focus-visible` (`CanvasText`) perde contraste em sistemas operacionais com Modo Escuro ativo.
- **Para quem é destinado:** Professores usando macOS, Windows, iOS ou Android com Modo Escuro do sistema operacional ativado.
- **História de usuário:** Como professor usando o sistema operacional em Modo Escuro, quero que os botões de rádio, seletores e anéis de foco das telas claras do AulaPlay tenham aparência clara e alto contraste consistente, sem distorção de cores nativas.
- **Como saberemos que deu certo:**
  - `viewport.colorScheme` em `layout.tsx` e `:root` em `globals.css` configurados como `light` por padrão.
  - `ArenaClient` continua suportando `Tema Escuro` (`data-arena-theme="dark"` + `meta[name="color-scheme"][content="dark"]`) e restaura `"light"` ao desmontar.
  - `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `build:static` e `scan-static-secrets.mjs` passam integralmente.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Padrão `color-scheme: light` nas rotas e modais claros:** alterar `viewport.colorScheme` para `"light"` em `layout.tsx` e `:root { color-scheme: light; }` em `globals.css`, mantendo `:root:has(> head > meta[name="color-scheme"][content="dark"])` e `[data-arena-theme="dark"]` para o modo escuro da Arena. | P0 | CA01, CA02 |
| RF02 | **Limpeza ao sair da Arena:** no `useEffect` de tema da `ArenaClient.tsx`, restaurar `meta[name="color-scheme"]` para `"light"` no retorno de limpeza (*cleanup*) para evitar vazamento do tema escuro para `/results` ou `/lobby`. | P0 | CA02 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Conformidade de contraste e hidratação:** manter paridade 100% SSR vs cliente (`hydration-safety.test.ts`) e anel `:focus-visible` visível (`CanvasText` escuro em fundos claros). | P0 | CA01, CA03 |

### Dependências técnicas

- `apps/lousa-viva/src/app/{layout.tsx,globals.css}`
- `apps/lousa-viva/src/components/ArenaClient.tsx`
- `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts`

### Recursos necessários

- Node 20+ / `corepack pnpm` e Firebase CLI.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado qualquer tela ou modal claro (`/`, `/login`, `/lobby`, `/results`, `/history`, `/admin`, `QuestionReviewDrawer`, `ReviewMissedModal`) aberto em SO com Modo Escuro ativo, quando o navegador renderiza controles nativos (`radio`, `select`, scrollbars) e `:focus-visible`, então o `color-scheme` efetivo é `light`, mantendo fundo claro nos radios não marcados e contorno de foco escuro.
- [x] **CA02:** Dado o professor alternando para `Tema Escuro` em `/play/<sessionId>` e em seguida concluindo ou saindo da partida para `/results/<sessionId>`, então a Arena aplica `color-scheme: dark` durante o jogo e restaura `meta[name="color-scheme"]` para `"light"` ao desmontar.
- [x] **CA03:** `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `pnpm --filter @lousa-viva/web build:static` e `scan-static-secrets.mjs` passam sem erros.

## O que a atividade não inclui

- Criação de tema escuro global completo para Home/Lobby/Admin/Histórico: motivo: decisão de produto mantém interface editorial clara fora da Arena de projeção.

### Considerado para o futuro (P2)

- Suporte opcional de tema escuro em todas as páginas administrativas com paleta dedicada.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | N/A | Dev | Não | Evidência direta na captura de tela do `QuestionReviewDrawer`. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Configuração padrão `color-scheme: light` e cleanup da Arena | unit | CA01, CA02 | Verificar `layout.tsx`, `globals.css` e `ArenaClient.tsx`. | `colorScheme: "light"` no root, `dark` apenas para Arena e cleanup restaurando `"light"`. |
| CT02 | Pipeline completo de qualidade e build estático | CI / CLI | CA03 | Executar `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`. | Todos passam com exit code `0`. |

## URL Complementar

- Editor do Baralho: [QuestionReviewDrawer.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/QuestionReviewDrawer.tsx)
- Estilos globais: [globals.css](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/app/globals.css)
