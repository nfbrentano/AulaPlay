# [FEAT] Dinâmica "Flash Cards" (Cartões Frente e Verso com Autoavaliação)

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar a dinâmica **"Flash Cards"** (`flash_cards`) ao Lobby e Arena do AulaPlay, inspirada no template *Flash cards* (Wordwall). Os itens do baralho são exibidos como cartões grandes de duas faces: a **Frente** mostra a pergunta/conceito (`prompt` + imagem opcional) e, ao clicar em **"Virar Cartão"**, gira em 3D revelando o **Verso** com a resposta correta (`correctOptionId` text) e a explicação (`explanation`). O professor/turma marca **"✓ Já dominamos"** (remove da fila) ou **"↻ Revisar depois"** (reinsere o cartão no final da fila para repetição ativa) até dominar todo o baralho.
- **Problema e evidência:** Apesar de o AulaPlay chamar seus conjuntos de questões de "baralhos" (`GameDeck`), ainda não oferece um modo clássico de *Flash cards* (como listado no modal *Switch template* do Wordwall) para revisão guiada e consolidação rápida antes ou depois de uma competição.
- **Impacto de não fazer:** Professores que desejam fazer uma revisão expositiva ou autoavaliação rápida de vocabulário/fórmulas sem pressão de tempo ou alternativas múltiplas precisam abrir ferramentas externas (Quizlet, Anki, Wordwall).
- **Para quem é destinado:** Professores usando o AulaPlay na lousa digital/projetor para revisão coletiva com a turma (ou estudo guiado).
- **História de usuário:** Como professor revisando conteúdo com minha turma na lousa, quero abrir meu baralho no modo **Flash Cards** para mostrar a pergunta na frente do cartão, virar para conferir a resposta no verso e recolocar na fila os cartões que a turma ainda precisa revisar.
- **Como saberemos que deu certo:** O card **Flash Cards** aparece no Lobby; os cartões viram com animação 3D acessível; cartões marcados como **"Revisar depois"** reaparecem ao final da fila; barra de progresso mostra quantos cartões únicos foram dominados; `typecheck`, `lint`, `test` e `build:static` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Contrato e estado do motor (`packages/contracts/src/game.ts` + `game-engine.ts`):** adicionar `"flash_cards"` ao `GameDynamicSchema` e a `GameDynamic`. Adicionar `flashCardsState: { queueQuestionIds: string[]; masteredQuestionIds: string[]; reviewCounts: Record<string, number>; isFlipped: boolean; flippedOnceOnCurrent: boolean } | null` ao `MatchState`. | P0 | CA01, CA02, CA06 |
| RF02 | **Card no Lobby (`LobbyClient.tsx`):** incluir **"Flash Cards"** em `DYNAMIC_CARDS`, com opções simples: **"Embaralhar cartões ao iniciar"** e **"Inverter frente/verso (mostrar resposta na frente)"** (opcional, desativado por padrão). Ocultar controles incompatíveis de equipes múltiplas, turnos, timer e curingas `50/50`/`2x`. | P0 | CA01 |
| RF03 | **Arena de Flash Cards (`ArenaClient.tsx` + `FlashCardsStage.tsx`):** renderizar: (a) barra de progresso **"X de N cartões dominados"** e contador de revisões; (b) cartão central grande com animação CSS 3D flip (respeitando `prefers-reduced-motion`) ao clicar no cartão, no botão **"Virar Cartão"** ou pressionar `Space`; (c) no verso, exibir a resposta correta destacada e `explanation` (quando existir), junto de dois botões grandes (`>= 44px`): **"✓ Já dominamos"** e **"↻ Revisar depois"**. Incluir botão **"Voltar cartão"** para corrigir clique acidental e **"Encerrar Revisão"**. | P0 | CA02, CA03, CA04 |
| RF04 | **Fila de repetição e pontuação pedagógica (`game-engine.ts`):** (a) ação `FLASHCARD_MARK_KNOWN`: adiciona `currentQuestionId` a `masteredQuestionIds`, remove da cabeça de `queueQuestionIds`, incrementa acerto na estatística e reseta `isFlipped = false`; (b) ação `FLASHCARD_MARK_REVIEW`: remove da cabeça de `queueQuestionIds`, reinsere no fim da fila, incrementa `reviewCounts[id]` e registra tentativa de revisão em `QuestionOutcomeRecord`; (c) quando `queueQuestionIds.length === 0`, transita para `FINISHED`. | P0 | CA03, CA04, CA05 |
| RF05 | **Resultados e Termômetro BNCC (`ResultsClient.tsx` + `HistoryClient.tsx`):** ao concluir (`FINISHED`), exibir resumo de revisão (total de cartões dominados, cartões que precisaram de revisão extra destacados no Termômetro BNCC como pontos de atenção) e rótulo `"Flash Cards"` em `/history`. | P1 | CA05, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Acessibilidade e responsividade:** cartão central adapta-se de tablet (`768px+`) a lousa `16:9` sem rolagem indesejada; contraste WCAG AA nos temas claro e escuro; suporte a teclado (`Space` vira cartão, `1` ou `ArrowRight` = Já dominamos, `2` ou `ArrowLeft` = Revisar depois); animação respeita `prefers-reduced-motion`. | P0 | CA02 |
| RNF02 | **100% offline-first e build estático:** sem chamadas externas; `build:static` e `scan-static-secrets.mjs` passam com `0` erros. | P0 | CA01–CA06 |
| RNF03 | **Zero regressão:** `typecheck`, `lint` (`0` erros) e `test` passam integralmente. | P0 | CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` — adicionar `"flash_cards"` ao `GameDynamicSchema`
- `apps/lousa-viva/src/lib/game-engine.ts` — `flashCardsState`, ações `FLASHCARD_FLIP`, `FLASHCARD_MARK_KNOWN`, `FLASHCARD_MARK_REVIEW`
- `apps/lousa-viva/src/components/FlashCardsStage.tsx` (novo componente) — cartão 3D frente/verso e barra de progresso
- `apps/lousa-viva/src/components/LobbyClient.tsx` — novo card em `DYNAMIC_CARDS`
- `apps/lousa-viva/src/components/ArenaClient.tsx` — renderização do `FlashCardsStage`
- `apps/lousa-viva/src/components/ResultsClient.tsx` e `HistoryClient.tsx` — suporte a `"flash_cards"`
- `apps/lousa-viva/src/app/globals.css` — classes de flip 3D (podendo compartilhar utilitário CSS do `memory_game`)

### Recursos necessários

- Nenhuma dependência externa; utiliza os mesmos baralhos (`GameDeck`) existentes.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby, quando seleciona **"Flash Cards"**, então os controles de equipes, turnos e curingas ficam ocultos e exibe as opções de embaralhar e inverter frente/verso.
- [x] **CA02:** Dado que a revisão iniciou com `5` cartões, quando a Arena renderiza o 1º cartão, então a Frente exibe apenas a pergunta (`prompt`) com progresso `0 de 5 dominados`, e ao clicar em **"Virar Cartão"** (ou no próprio cartão), revela o Verso com a resposta correta e explicação.
- [x] **CA03:** Dado que o cartão atual está virado para o verso, quando o professor clica em **"✓ Já dominamos"**, então o progresso avança para `1 de 5 dominados` e o próximo cartão da fila aparece voltado para a frente (`isFlipped = false`).
- [x] **CA04 (caso-limite — revisar depois e última revisão):** Dado que o cartão `Q1` é marcado como **"↻ Revisar depois"**, quando os demais cartões são dominados, então `Q1` reaparece no final da fila; e ao marcar todos como dominados (`queueQuestionIds.length === 0`), o jogo transita para `FINISHED`.
- [x] **CA05 (relatório BNCC):** Dado que `Q1` precisou de revisão (`FLASHCARD_MARK_REVIEW` antes de `FLASHCARD_MARK_KNOWN`), quando a sessão termina em `FINISHED`, então o Termômetro BNCC em `ResultsClient` reflete a menor taxa de acerto de `Q1` como ponto de atenção para a turma.
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor escolhe qualquer outra dinâmica (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `memory_game`), quando joga uma partida, então nenhum cartão de Flash Cards aparece e os fluxos existentes seguem inalterados.

## O que a atividade não inclui

- Algoritmo de repetição espaçada multi-dias persistido por aluno individual (estilo Anki SM-2 com conta de estudante): motivo: alunos não têm login nem histórico individual persistido por questões de LGPD/simplicidade em sala.
- Modo QR/PIN individual para Flash Cards nesta entrega: motivo: foco inicial na revisão coletiva projetada na lousa; modo individual no celular fica em P2.

### Considerado para o futuro (P2)

- Modo QR/PIN no celular para cada aluno estudar o baralho em Flash Cards no próprio ritmo antes da aula.
- Síntese de voz (Web Speech API) opcional no botão "Ouvir pronúncia" para aulas de idiomas.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Os botões **"✓ Já dominamos"** e **"↻ Revisar depois"** devem ficar habilitados apenas após virar o cartão pela primeira vez (`flippedOnceOnCurrent`) ou sempre visíveis para agilizar quando a turma já sabe de imediato? Sugestão: manter sempre acessíveis abaixo do cartão, destacando após virar. | PO / Design | Não | Confirmado: botões permanecem sempre ativos abaixo do cartão (destacados após virar). Também definido: desfazer passo-a-passo (`FLASHCARD_UNDO`), verso sem letra A/B/C/D e resumo sem placar competitivo mantendo restantes com `totalAnswers: 0`. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Inicialização da fila e virada do cartão | unit | CA01, CA02 | Iniciar `flash_cards` com 4 questões; disparar `FLASHCARD_FLIP` duas vezes. | `queueQuestionIds.length === 4`; `isFlipped` alterna `true` e `false`. |
| CT02 | Reenfileiramento em "Revisar depois" | unit | CA04 | No 1º cartão (`q1`), disparar `FLASHCARD_MARK_REVIEW`. | `q1` move para o final de `queueQuestionIds`, `reviewCounts["q1"] === 1`, `masteredQuestionIds` continua vazio e próximo cartão aparece com `isFlipped = false`. |
| CT03 | Conclusão ao dominar todos os cartões | unit | CA03, CA04, CA05 | Marcar todos os cartões como `FLASHCARD_MARK_KNOWN` após revisar `q1`. | `phase === "FINISHED"`, `GameSessionSummarySchema` valida e `q1` apresenta menor `accuracyPercent` no `questionStats`. |
| CT04 | Modo frente/verso invertido | unit | CA01, CA02 | Iniciar com opção `invertSides = true`. | Frente exibe texto da resposta e verso exibe `prompt`. |
| CT05 | Não regressão e build estático | unit / build | CA06 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos os comandos. |
| CT06 | Revisão completa na lousa | manual | CA01–CA05 | Selecionar Flash Cards no Lobby, virar cartões, enviar 1 para revisão, dominar todos e conferir Termômetro BNCC. | Flip 3D fluido, fila funciona corretamente e resultados exibem pontos de atenção. |

## URL Complementar

- Documentação técnica:
  - `packages/contracts/src/game.ts`
  - `apps/lousa-viva/src/lib/game-engine.ts`
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
  - `apps/lousa-viva/src/components/ResultsClient.tsx`
- Protótipo / mockup: N/A
- Discussões relacionadas: Solicitação do usuário em 2026-12-22 baseada nos templates do Wordwall ("Switch template").
- Referências de design: `SDD/2026-12-22_jogo-da-memoria.md`
- Requisitos originais: `https://wordwall.net/resource/1483564/present-continuous-questions`
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
