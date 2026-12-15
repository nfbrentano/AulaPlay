# Título da Atividade
[UI] Evolução da paleta de cores para engajamento, participação e concentração nos jogos

## Detalhes da Atividade
- **Status:** Concluída
- **Contexto:** Com base no estudo cromático realizado no AulaPlay, identificou-se que: (1) as cores das equipes (`TEAM_PRESETS`) colidem diretamente com as cores das alternativas A–D (`OPTION_PALETTE`), camuflando tags de equipe dentro das opções; (2) a alternativa C usa marrom-ocre (`#92400E`) pouco atrativo em projetores; (3) `StudentControllerClient` duplica a paleta de opções sem compartilhar `OPTION_PALETTE` e carece de modo escuro junto com `QrLiveArenaClient` e `StudentPinEntryClient`; (4) o cronômetro salta diretamente de neutro para vermelho aos `<= 5s` sem estágio intermediário; e (5) selos `bg-emerald-600 text-white` no Lobby apresentam contraste `3.77:1` abaixo de WCAG AA.
- **Arquivos afetados:**
  - `apps/lousa-viva/src/lib/option-palette.ts`
  - `apps/lousa-viva/src/app/globals.css`
  - `apps/lousa-viva/src/lib/game-engine.ts`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
  - `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`
  - `apps/lousa-viva/src/components/StudentControllerClient.tsx`
  - `apps/lousa-viva/src/components/StudentPinEntryClient.tsx`
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts`

## Requisitos da Atividade
1. **Alternativas A–D mais luminosas e acessíveis (`OPTION_PALETTE`):**
   - A (Triângulo): `#D91E48` (borda `#9F1239`, texto `#FFFFFF`, contraste `4.96:1`).
   - B (Losango): `#2563EB` (borda `#1D4ED8`, texto `#FFFFFF`, contraste `5.17:1`).
   - C (Círculo): `#F59E0B` (borda `#D97706`, texto `#0F172A`, contraste `8.31:1`).
   - D (Quadrado): `#0F766E` (borda `#115E59`, texto `#FFFFFF`, contraste `5.47:1`).
2. **Superfícies de palco da Arena (`ARENA_THEME_TOKENS` e `globals.css`):**
   - Claro: `--arena-bg: #F3F6FC`, `--arena-surface: #FFFFFF`, `--arena-text: #0F172A`, `--arena-muted: #475569`, `--arena-border: #CBD5E1`.
   - Escuro: `--arena-bg: #0B1224`, `--arena-surface: #162036`, `--arena-text: #F8FAFC`, `--arena-muted: #CBD5E1`, `--arena-border: #334155`.
3. **Equipes sem colisão visual com A–D (`TEAM_PRESETS`):**
   - `team_1`: `"Equipe Azul"` (`#0369A1`), `team_2`: `"Equipe Verde"` (`#4D7C0F`), `team_3`: `"Equipe Laranja"` (`#C2410C`), `team_4`: `"Equipe Magenta"` (`#BE185D`), `team_5`: `"Equipe Roxa"` (`#7C3AED`), `team_6`: `"Equipe Índigo"` (`#312E81`) — todos com contraste $\ge 4{,}99:1$ sobre branco e distintos de A–D.
4. **Foco e leitura durante o jogo (`ArenaClient.tsx` e `QrLiveArenaClient.tsx`):**
   - Cronômetro em 3 estágios: normal (`> 10s`), atenção (`6s–10s`, âmbar `#D97706`/`bg-amber-500 text-slate-950`) e urgência (`<= 5s`, `bg-red-600 text-white`).
   - Tag das equipes dentro das opções em pílula de alto contraste (`bg-white text-slate-950`) com indicador circular colorido da equipe (`t.color`).
   - Destaque de correta adaptativo no gabarito (inclusive anel de alto contraste quando a opção C dourada for a correta) e caixas de explicação/controles compatíveis com o tema escuro da Arena.
   - Controles secundários do cabeçalho com peso visual mais discreto (`var(--arena-muted)`).
5. **Consistência no fluxo mobile / QR e acessibilidade (`StudentControllerClient`, `StudentPinEntryClient`, `QrLiveArenaClient`, `LobbyClient`):**
   - `StudentControllerClient` passa a consumir `OPTION_PALETTE` diretamente, eliminando `OPTION_UI` duplicado e aplicando `spec.text` (texto escuro na alternativa C).
   - Adicionar suporte a modo escuro (`dark:`) em `StudentControllerClient`, `StudentPinEntryClient` e `QrLiveArenaClient`.
   - Substituir selos `bg-emerald-600 text-white` por `bg-emerald-700 text-white` em `LobbyClient.tsx`.

## Critérios de Aceitação / Entregas
- [x] Dado que a paleta `OPTION_PALETTE` e `ARENA_THEME_TOKENS` são verificadas, quando os testes de acessibilidade calculam o contraste WCAG, então todas as 4 opções e ambos os temas da Arena atendem `>= 4.5:1`.
- [x] Dado que uma equipe escolhe qualquer alternativa na Arena, quando o badge da equipe aparece no cartão da opção, então ele é exibido em pílula de alto contraste com marcador colorido próprio sem se misturar ao fundo A–D.
- [x] Dado que o cronômetro atinge 10s e 5s na Arena ou no modo QR Live, quando o tempo diminui, então o indicador transiciona de neutro para âmbar (`<= 10s`) e vermelho (`<= 5s`).
- [x] Dado que o usuário ou aluno utiliza o app em modo escuro no celular (`/j`, `/j/[pin]`) ou no painel QR Live, quando as telas renderizam, então as superfícies acompanham o tema escuro com contraste adequado.
- [x] Dado que `typecheck`, `lint`, `test` e `build:static` rodam, quando toda a suíte executa, então todos os checks passam sem erros.

## O que a atividade não inclui
- Alteração nos nomes de marca/domínio ou remoção da seleção manual de cor no editor de equipes do Lobby.

## Considerado para o futuro (P2)
- Seletor rápido de paletas temáticas por faixa etária (Anos Iniciais vs. Ensino Médio).

## Dúvidas em aberto
N/A — escopo aprovado pelo usuário após estudo de cores.

## Sugestões de casos de teste
1. Validar via `arena-accessibility.test.ts` que todas as cores de `OPTION_PALETTE`, `TEAM_PRESETS` (contraste `>= 4.5:1` sobre `#FFFFFF` e sem colisão exata com `OPTION_PALETTE`) e `ARENA_THEME_TOKENS` passam em WCAG AA.
2. Verificar via teste que `StudentControllerClient.tsx` usa `OPTION_PALETTE` (sem paleta duplicada) e que `ArenaClient.tsx` contém o timer em 3 estágios (`<= 5`, `<= 10`).
3. Executar `corepack pnpm -r typecheck`, `corepack pnpm -r lint`, `corepack pnpm -r test`, `corepack pnpm --filter @lousa-viva/web build:static` e `node apps/lousa-viva/scripts/scan-static-secrets.mjs`.

## URL Complementar
N/A
