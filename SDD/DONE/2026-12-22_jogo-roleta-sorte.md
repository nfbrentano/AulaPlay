# [FEAT] Dinâmica "Roleta da Sorte" (Spin the Wheel com Sorteio na Lousa)

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar a dinâmica **"Roleta da Sorte"** (`spin_the_wheel`) ao Lobby e Arena do AulaPlay, inspirada no template *Spin the wheel* (Wordwall). A Arena exibe uma roleta giratória colorida em SVG na lousa onde cada fatia representa uma questão ativa do baralho (numerada ou com trecho curto do enunciado). Ao clicar/tocar em **"Girar Roleta"**, o disco gira com desaceleração realista até parar em uma fatia sorteada e abre a pergunta correspondente para a equipe/turma responder, com opção do professor escolher **"Eliminar fatia após sortear"** (padrão) ou **"Manter todas na roleta"**.
- **Problema e evidência:** Nos modos atuais (`team_battle`, `classic`), as perguntas aparecem em sequência previsível. A roleta (*Spin the wheel* no modal do Wordwall) cria expectativa visual e sonora antes de revelar qual questão será respondida, sendo uma das ferramentas favoritas de professores para revisões e aquecimento em sala.
- **Impacto de não fazer:** Professores continuam abrindo o Wordwall apenas para girar uma roleta de perguntas ou desafios, desconectado das questões geradas no AulaPlay e sem registro no Termômetro BNCC.
- **Para quem é destinado:** Professores usando lousa digital, TV ou projetor em sala com a turma inteira ou dividida em equipes.
- **História de usuário:** Como professor usando o AulaPlay na lousa, quero girar uma **Roleta da Sorte** gerada a partir do meu baralho para sortear visualmente a próxima pergunta para cada equipe, mantendo os alunos atentos e participativos.
- **Como saberemos que deu certo:** O card **Roleta da Sorte** aparece no Lobby; a roleta SVG renderiza de `2` a `16` fatias legíveis sem sobreposição de texto; girar para exatamente na fatia sorteada pelo motor; `typecheck`, `lint`, `test` e `build:static` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Contrato e estado do motor (`packages/contracts/src/game.ts` + `game-engine.ts`):** adicionar `"spin_the_wheel"` ao `GameDynamicSchema` e a `GameDynamic`. Adicionar `wheelState: { remainingQuestionIds: string[]; selectedQuestionId: string | null; removeAfterSpin: boolean; spinning: boolean; rotationDeg: number; currentTeamIndex: number } | null` ao `MatchState`. | P0 | CA01, CA02, CA06 |
| RF02 | **Card no Lobby (`LobbyClient.tsx`):** incluir **"Roleta da Sorte"** em `DYNAMIC_CARDS`, com configuração de `1..6` equipes e checkbox **"Eliminar pergunta da roleta após ser respondida"** (ativado por padrão; se desativado, permite definir quantidade de giros/rodadas da partida). | P0 | CA01 |
| RF03 | **Componente visual da Roleta (`SpinWheelStage.tsx`):** renderizar roleta vetorial SVG responsiva com ponteiro fixo no topo, botão central **"Girar"** (`>= 48px`), fatias com paleta acessível de alto contraste (reaproveitando `TEAM_PRESETS` / `OPTION_PALETTE`) exibindo `#N` + rótulo curto truncado da pergunta. Ao disparar giro (`WHEEL_SPIN_START`), calcular ângulo alvo determinístico alinhado ao `selectedQuestionId` sorteado e animar com transição CSS `3s–3.5s` (`cubic-bezier(0.16, 1, 0.3, 1)`), ou transição instantânea quando `prefers-reduced-motion: reduce` estiver ativo. | P0 | CA02, CA03 |
| RF04 | **Fluxo giro → pergunta → pontuação (`game-engine.ts` + `ArenaClient.tsx`):** (a) enquanto `selectedQuestionId === null`, exibe a roleta na Arena; (b) após o giro finalizar (`WHEEL_SPIN_COMPLETE`), abre a questão sorteada (`QUESTION_ACTIVE`) para resposta normal das alternativas e timer; (c) ao avançar após a revelação (`ADVANCE_STEP`), se `removeAfterSpin === true`, remove `selectedQuestionId` de `remainingQuestionIds`; (d) se `remainingQuestionIds.length === 0` (ou total de giros atingido), transita para `FINISHED`. | P0 | CA03, CA04, CA05 |
| RF05 | **Resultados, Termômetro BNCC e Histórico (`ResultsClient.tsx`, `HistoryClient.tsx`):** exibir pódio por equipe, Termômetro Pedagógico BNCC com as questões sorteadas e rótulo `"Roleta da Sorte"` em `/history`. | P1 | CA05, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Legibilidade e acessibilidade:** texto das fatias legível em lousa `16:9` e tablet `768px+` (quando houver `> 12` questões, usar rótulo compacto `Q1`, `Q2`… com tooltip/legenda); atalho de teclado `Space` também dispara "Girar" quando na tela da roleta; respeita `prefers-reduced-motion` e temas claro/escuro. | P0 | CA02 |
| RNF02 | **100% offline-first e build estático:** roleta 100% em SVG/CSS nativo sem biblioteca pesada externa; `build:static` e `scan-static-secrets.mjs` passam com `0` erros. | P0 | CA01–CA06 |
| RNF03 | **Zero regressão:** `typecheck`, `lint` (`0` erros) e `test` passam integralmente. | P0 | CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` — adicionar `"spin_the_wheel"` ao `GameDynamicSchema`
- `apps/lousa-viva/src/lib/game-engine.ts` — `wheelState`, ações `WHEEL_SPIN_START`, `WHEEL_SPIN_COMPLETE` e conclusão ao esvaziar fatias
- `apps/lousa-viva/src/lib/sound-effects.ts` — efeito sonoro opcional de giro/parada respeitando `muted`
- `apps/lousa-viva/src/components/SpinWheelStage.tsx` (novo componente) — SVG da roleta e animação
- `apps/lousa-viva/src/components/LobbyClient.tsx` — novo card em `DYNAMIC_CARDS`
- `apps/lousa-viva/src/components/ArenaClient.tsx` — integração da roleta antes de cada questão
- `apps/lousa-viva/src/components/ResultsClient.tsx` e `HistoryClient.tsx` — suporte a `"spin_the_wheel"`

### Recursos necessários

- Nenhuma dependência externa; utiliza exclusivamente SVG/CSS e os baralhos existentes do AulaPlay.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby de uma aula com ao menos `2` questões ativas, quando seleciona **"Roleta da Sorte"**, então o card aparece selecionado, permite configurar `1..6` equipes e exibe a opção **"Eliminar pergunta após sortear"**.
- [x] **CA02:** Dado que a partida iniciou em `spin_the_wheel`, quando a Arena renderiza antes da 1ª questão, então exibe a roleta SVG com fatias proporcionais às questões ativas, o botão **"Girar Roleta"** e a equipe da vez destacada.
- [x] **CA03:** Dado que o professor clica em **"Girar Roleta"**, quando a animação conclui, então o ponteiro aponta exatamente para a fatia do `selectedQuestionId` sorteado, a questão correspondente abre na tela com timer e alternativas, e cliques duplicados em "Girar" ficam bloqueados durante o giro.
- [x] **CA04:** Dado que "Eliminar pergunta após sortear" está ativado e a Equipe 1 respondeu à questão sorteada, quando o professor avança, então a questão é removida da roleta (que passa a exibir `N - 1` fatias) e a vez passa para a próxima equipe.
- [x] **CA05 (caso-limite — última fatia e 1 única questão restante):** Dado que resta apenas `1` fatia na roleta, quando ela é sorteada/aberta e respondida, então ao avançar a partida transita para `FINISHED` exibindo o pódio e o Termômetro BNCC no `ResultsClient`.
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor seleciona qualquer outra dinâmica (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `memory_game`), quando inicia o jogo, então nenhuma roleta SVG é renderizada e os modos existentes operam sem alterações.

## O que a atividade não inclui

- Modo "Roleta de Nomes de Alunos" desconectado de um baralho de perguntas: motivo: o AulaPlay é centrado em baralhos pedagógicos com relatório BNCC; pode ser avaliado separadamente no futuro.
- Edição manual de pesos/probabilidades desiguais por fatia: motivo: todas as questões ativas têm probabilidade uniforme para manter o sorteio justo.

### Considerado para o futuro (P2)

- Sub-modo opcional "Roleta de Equipes/Desafios" (girar uma roleta secundária para sortear quem responde ou o multiplicador de pontos).
- Áudio de "tique-taque" sincronizado com a velocidade de passagem de cada fatia durante a desaceleração.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Quando restar apenas `1` fatia na roleta (`remainingQuestionIds.length === 1`), o professor ainda precisa clicar em "Girar" para efeito dramático ou a última pergunta abre diretamente? | PO / Design | Não | Confirmado: mesmo com 1 fatia restante a roleta permanece exibida e o professor clica em "Girar Roleta". Também definido: retorno direto da resposta para a roleta (sem tela SCOREBOARD), por turnos sem 50/50 e 2x, máximo de 16 fatias sorteadas e opções de giros quando mantidas. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Estado inicial da roleta e bloqueio durante giro | unit | CA01, CA02, CA03 | Iniciar `spin_the_wheel` com `5` questões; disparar `WHEEL_SPIN_START` duas vezes seguidas antes de `WHEEL_SPIN_COMPLETE`. | 1º giro define `spinning: true` e `selectedQuestionId`; 2º disparo enquanto `spinning === true` é ignorado. |
| CT02 | Remoção da fatia após resposta vs manutenção | unit | CA04 | Completar rodada com `removeAfterSpin = true` e repetir com `removeAfterSpin = false`. | Com `true`, `remainingQuestionIds.length` reduz de `5` para `4`; com `false`, permanece `5`. |
| CT03 | Cálculo geométrico do ângulo da fatia sorteada | unit | CA03 | Testar função pura `computeWheelTargetRotation(index, totalSlices, currentDeg)` para 4, 6 e 12 fatias. | Ângulo final posiciona o centro da fatia `index` sob o ponteiro do topo (`0°/360°`). |
| CT04 | Término ao esvaziar a roleta e relatório BNCC | unit | CA05 | Responder todas as fatias com `removeAfterSpin = true`. | `phase === "FINISHED"` após a última questão; `GameSessionSummarySchema` valida. |
| CT05 | Não regressão e build estático | unit / build | CA06 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos os comandos. |
| CT06 | Teste visual e tátil na lousa | manual | CA01–CA05 | Importar baralho, selecionar Roleta da Sorte, girar várias vezes até o fim, conferir alinhamento visual entre ponteiro e questão aberta. | Ponteiro para exatamente na fatia da questão que abre; animações suaves em tela grande e tablet. |

## URL Complementar

- Documentação técnica:
  - `packages/contracts/src/game.ts`
  - `apps/lousa-viva/src/lib/game-engine.ts`
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
  - `apps/lousa-viva/src/components/ResultsClient.tsx`
- Protótipo / mockup: N/A
- Discussões relacionadas: Solicitação do usuário em 2026-12-22 baseada nos templates do Wordwall ("Switch template").
- Referências de design: `SDD/DONE/2026-12-17_jogo-cabo-de-guerra.md`
- Requisitos originais: `https://wordwall.net/resource/1483564/present-continuous-questions`
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
