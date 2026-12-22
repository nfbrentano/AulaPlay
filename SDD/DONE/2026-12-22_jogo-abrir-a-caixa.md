# [FEAT] Dinâmica "Abrir a Caixa" (Open the Box com Caixas Numeradas e Surpresas)

> **Status:** Implementada (PR aberto)
> **Nota de conclusão:** motor, Lobby, Arena, grade de caixas e relatórios implementados; `typecheck`, `lint`, `test` (CT01–CT05), `build:static` e `scan-static-secrets` com 0 erros. Falta só o teste manual CT06 na lousa.
> **Autor:** Natanael · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar a dinâmica **"Abrir a Caixa"** (`open_the_box`) ao Lobby e Arena do AulaPlay, inspirada no template *Open the box* (Wordwall). Na lousa, é exibida uma grade de caixas numeradas fechadas (`1` a `N`, correspondentes às questões ativas do baralho, com opção de incluir caixas de bônus/surpresa). A equipe da vez (ou turma) escolhe um número de caixa; a caixa abre com animação revelando a pergunta (e um modificador opcional como `Bônus +200` ou `2x`), a equipe responde, e a caixa permanece marcada como aberta até todas serem abertas.
- **Problema e evidência:** Hoje as questões dos modos `team_battle` e `classic` seguem uma ordem linear fixa sem agência dos alunos na escolha. Na dinâmica *Open the box* (referência Wordwall enviada pelo usuário), deixar os alunos escolherem o número da caixa ("Professora, abre a caixa 7!") aumenta dramaticamente a atenção e a participação oral da turma.
- **Impacto de não fazer:** Professores continuam usando o Wordwall externo para atividades de sorteio/escolha por número de caixa, sem aproveitamento do banco de questões gerado no AulaPlay nem do Termômetro BNCC.
- **Para quem é destinado:** Professores projetando o AulaPlay na lousa digital ou TV com turmas do Ensino Fundamental e Médio.
- **História de usuário:** Como professor na lousa com a turma dividida em equipes (ou em grupo único), quero usar o jogo **Abrir a Caixa** para que os alunos escolham o número da caixa que querem abrir e respondam à pergunta revelada, tornando a revisão interativa e imprevisível.
- **Como saberemos que deu certo:** O card **Abrir a Caixa** aparece no Lobby; a grade exibe `N` caixas numeradas clicáveis (`>= 44px`); cada caixa só pode ser aberta uma vez e revela sua pergunta correspondente; ao abrir todas as caixas, a partida conclui com Termômetro BNCC preservado e `0` erros em `typecheck`, `lint`, `test` e `build:static`.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Contrato e estado do motor (`packages/contracts/src/game.ts` + `game-engine.ts`):** adicionar `"open_the_box"` ao `GameDynamicSchema` e a `GameDynamic`. Adicionar `openBoxBoard: { boxes: Array<{ boxNumber: number; questionId: string; bonusType: "none" | "plus_200" | "double"; opened: boolean; answeredCorrectly?: boolean }>; activeBoxNumber: number | null; currentTeamIndex: number } | null` ao `MatchState`. | P0 | CA01, CA02, CA06 |
| RF02 | **Card no Lobby (`LobbyClient.tsx`):** adicionar **"Abrir a Caixa"** em `DYNAMIC_CARDS`, permitindo configurar de `1` a `6` equipes (1 equipe = modo turma/cooperativo, 2–6 = alternância por turnos entre equipes) e toggle opcional **"Incluir caixas com bônus surpresa (`+200` / `2x`)"** (ativado por padrão). Ocultar seletor `simultaneous`/`turn_based` (sempre por turno da caixa selecionada). | P0 | CA01 |
| RF03 | **Geração da grade embaralhada (`game-engine.ts`):** ao iniciar (`START_GAME` com `dynamic === "open_the_box"`), mapear todas as questões ativas (até `20`, ou todas se `<= 20`) em caixas numeradas sequencialmente (`1..N`) com ordem embaralhada de `questionId` e distribuição balanceada de bônus (ex.: ~20% das caixas com `plus_200` ou `double`). | P0 | CA02 |
| RF04 | **Interação na Arena (`ArenaClient.tsx` + `OpenTheBoxBoard.tsx`):** na fase de seleção (`activeBoxNumber === null`), renderizar grade responsiva de caixas numeradas (`1..N`) coloridas e animadas. Ao clicar/tocar em uma caixa fechada (ação `OPEN_BOX_SELECT`), animar a abertura, destacar eventual selo de bônus e exibir o card da pergunta (`QUESTION_ACTIVE`) com as alternativas. Ao responder e avançar (`ADVANCE_STEP`), marcar a caixa como `opened = true` (com ícone discreto de ✓ ou ✕), passar a vez para a próxima equipe e retornar à grade de caixas restantes. | P0 | CA02, CA03, CA04 |
| RF05 | **Fim de jogo e Termômetro BNCC (`game-engine.ts` + `ResultsClient.tsx`):** quando todas as caixas estiverem abertas (`boxes.every((b) => b.opened)`), transitar para `FINISHED`. Exibir pódio por equipe, taxa de acerto por questão no Termômetro Pedagógico BNCC e rótulo `"Abrir a Caixa"` em `HistoryClient.tsx`. | P1 | CA05, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Responsividade e Touch:** grade adapta-se de `2×3` até `5×4` conforme a quantidade de caixas e largura da tela (tablet `768px+` e lousa `16:9`), com alvos de toque `>= 44px`, contraste WCAG AA nos temas claro e escuro, e animação de abertura respeitando `prefers-reduced-motion`. | P0 | CA02 |
| RNF02 | **100% offline-first e build estático:** zero chamadas externas; `build:static` e `scan-static-secrets.mjs` passam com `0` erros. | P0 | CA01–CA06 |
| RNF03 | **Zero regressão e testes unitários:** `typecheck`, `lint` (`0` erros) e `test` (cobrindo abertura de caixa, bloqueio de caixa já aberta, cálculo de bônus e término) passam integralmente. | P0 | CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` — adicionar `"open_the_box"` ao `GameDynamicSchema`
- `apps/lousa-viva/src/lib/game-engine.ts` — `openBoxBoard`, ação `OPEN_BOX_SELECT`, avanço de volta à grade e transição para `FINISHED`
- `apps/lousa-viva/src/components/LobbyClient.tsx` — novo card em `DYNAMIC_CARDS` e opção de bônus surpresa
- `apps/lousa-viva/src/components/OpenTheBoxBoard.tsx` (novo componente) — grade interativa das caixas numeradas
- `apps/lousa-viva/src/components/ArenaClient.tsx` — renderização da grade e da pergunta da caixa aberta
- `apps/lousa-viva/src/components/ResultsClient.tsx` e `HistoryClient.tsx` — suporte a `"open_the_box"`

### Recursos necessários

- Nenhuma dependência externa; utiliza os mesmos baralhos (`GameDeck`) existentes.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby de uma aula com ao menos `2` questões ativas, quando seleciona **"Abrir a Caixa"**, então o card é selecionado, permite definir de `1` a `6` equipes e exibe o toggle de caixas com bônus surpresa.
- [x] **CA02:** Dado que a partida iniciou em `open_the_box` com `6` questões ativas, quando a Arena renderiza, então exibe exatamente `6` caixas numeradas (`1` a `6`) fechadas em grade responsiva, indicando de qual equipe é a vez.
- [x] **CA03:** Dado que a Equipe 1 clica na caixa `4`, quando a ação `OPEN_BOX_SELECT` é executada, então a pergunta vinculada à caixa `4` é exibida (com eventual selo de bônus `2x` ou `+200`), e ao responder e avançar a caixa `4` retorna na grade marcada como aberta, passando a vez para a Equipe 2.
- [x] **CA04 (caso-limite — caixa já aberta e timer zerado):** Dado que a caixa `4` já está marcada como `opened = true`, quando alguém tenta clicar novamente nela, então o clique é ignorado; e se o timer da pergunta aberta zerar (`TICK_TIMER`), revela o gabarito sem pontuar e marca a caixa como aberta ao avançar.
- [x] **CA05 (fim de jogo e relatório):** Dado que a última caixa fechada foi aberta e respondida, quando o professor avança, então o jogo transita para `FINISHED` e `ResultsClient` exibe pódio, Termômetro BNCC e exportação CSV sem erros.
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor seleciona qualquer dinâmica existente (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `memory_game`), quando conduz uma partida completa, então nenhuma grade de caixas aparece e o fluxo anterior permanece inalterado.

## O que a atividade não inclui

- Caixas vazias / armadilhas que zeram ou tiram pontos sem pergunta: motivo: em sala de aula, perder todos os pontos sem responder gera frustração desnecessária; apenas bônus positivos ou questões normais entram nesta versão.
- Modo individual no celular via QR/PIN para Abrir a Caixa: motivo: a graça principal do *Open the box* é a escolha coletiva na lousa projetada.

### Considerado para o futuro (P2)

- Caixas de "Desafio Relâmpago" ou "Trocar Pontuação" opcionais configuradas pelo professor.
- Edição manual de qual pergunta vai em qual número de caixa no Lobby.
- Suporte a imagens temáticas nas caixas (baús, presentes, envelopes).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Se o baralho tiver mais de `20` questões (ex.: `30`), devemos limitar a grade a `20` caixas sorteadas ou exibir todas em paginação? Limitar a `20` evita poluição visual na lousa. | PO / Design | Não | **Decisão aplicada:** limitar a `20` caixas sorteadas (`OPEN_BOX_MAX_BOXES = 20`), coberto no CT01 com baralho de `24` questões. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Geração da grade de caixas embaralhada | unit | CA01, CA02 | Iniciar partida `open_the_box` com `6` questões ativas. | `openBoxBoard.boxes.length === 6`, números `1..6` únicos, todas `opened: false`, `activeBoxNumber: null`. |
| CT02 | Seleção de caixa, resposta correta com bônus e bloqueio de reabertura | unit | CA03, CA04 | Disparar `OPEN_BOX_SELECT` para caixa `3`, responder corretamente, avançar e tentar `OPEN_BOX_SELECT` novamente para caixa `3`. | Caixa `3` fica `opened: true`, pontuação inclui bônus quando presente, `currentTeamIndex` avança e segunda abertura da caixa `3` é ignorada. |
| CT03 | Timeout em caixa aberta | unit | CA04 | Abrir caixa `2`, zerar `TICK_TIMER` e disparar `ADVANCE_STEP`. | Gabarito revelado sem pontos, caixa `2` marcada como `opened: true` após avançar. |
| CT04 | Conclusão ao abrir todas as caixas e contrato Zod | unit | CA05 | Abrir e concluir todas as `6` caixas. | `phase === "FINISHED"` e `buildGameSessionSummary` válido pelo `GameSessionSummarySchema`. |
| CT05 | Não regressão e build | unit / build | CA06 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos. |
| CT06 | Jogo completo na lousa | manual | CA01–CA05 | Selecionar Abrir a Caixa com 2 equipes, abrir todas as caixas fora de ordem, conferir animações e pódio final. | Grade responsiva, caixas abrem suavemente e relatório BNCC reflete os acertos. |

## URL Complementar

- Documentação técnica:
  - `packages/contracts/src/game.ts`
  - `apps/lousa-viva/src/lib/game-engine.ts`
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
- Protótipo / mockup: N/A
- Discussões relacionadas: Solicitação do usuário em 2026-12-22 baseada nos templates do Wordwall ("Switch template").
- Referências de design: `SDD/2026-12-22_jogo-da-memoria.md`
- Requisitos originais: `https://wordwall.net/resource/1483564/present-continuous-questions`
- Issue / PR relacionado: PR #6 — https://github.com/nfbrentano/AulaPlay/pull/6
