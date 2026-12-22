# [FEAT] Dinâmica "Gameshow Quiz" (Programa de TV com Rodadas Bônus e Ajudas)

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22
> **Nota de conclusão:** Implementação, testes unitários/contrato/relatório e build estático (`scan-static-secrets.mjs`) validados com `0` erros. Validação manual presencial em navegador/lousa (CT06) pendente de execução pelo usuário.

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar a dinâmica **"Gameshow Quiz"** (`gameshow_quiz`) ao Lobby e Arena do AulaPlay, inspirada no template *Gameshow quiz* (Wordwall). Apresenta o baralho em clima de programa de auditório na lousa: múltiplas equipes (ou turma inteira) disputam perguntas com pontuação crescente/bônus de tempo, ajudas clássicas (`50/50`, `2x Pontos`, `Tempo Extra +15s`) e **rodadas bônus periódicas** ("Cartas da Sorte") a cada bloco de questões, onde a equipe escolhe 1 carta misteriosa para ganhar pontos extras, multiplicador ou escudo.
- **Problema e evidência:** O AulaPlay possui `team_battle` e `classic`, mas não tem uma dinâmica com estética e ritmo de programa de TV (rodadas bônus entre blocos de perguntas e suspense na revelação) como no template *Gameshow quiz* mostrado na referência do Wordwall.
- **Impacto de não fazer:** Professores que buscam uma experiência mais festiva e de "auditório" para revisões gerais continuam recorrendo a templates externos do Wordwall.
- **Para quem é destinado:** Professores usando o AulaPlay na lousa digital/projetor em sala de aula com equipes ou turma inteira.
- **História de usuário:** Como professor conduzindo uma revisão em sala, quero escolher a dinâmica **Gameshow Quiz** para transformar o baralho em um programa de perguntas na lousa com ajudas e rodadas bônus, aumentando o entusiasmo dos alunos.
- **Como saberemos que deu certo:** O card **Gameshow Quiz** aparece no Lobby; a Arena exibe o palco de auditório, dispara a rodada bônus no intervalo configurado e aplica ajudas corretamente; `typecheck`, `lint`, `test` e `build:static` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Contrato e estado do motor (`packages/contracts/src/game.ts` + `game-engine.ts`):** adicionar `"gameshow_quiz"` ao `GameDynamicSchema` e a `GameDynamic`. Adicionar estado `gameshow: { bonusInterval: number; pendingBonusRound: boolean; bonusCards: Array<{ id: string; label: string; effect: "plus_300" | "plus_500" | "double_next" | "zero"; revealed: boolean }>; multiplierByTeamId: Record<string, number>; extraTimeUsedByTeamId: Record<string, boolean> }` ao `MatchState`. | P0 | CA01, CA03, CA06 |
| RF02 | **Card no Lobby (`LobbyClient.tsx`):** incluir **"Gameshow Quiz"** em `DYNAMIC_CARDS`, mantendo seleção de `1..6` equipes, modo por turnos ou simultâneo e seletor de intervalo de rodada bônus (a cada `3` ou `5` questões, padrão `3` quando o baralho tiver `>= 4` questões). | P0 | CA01 |
| RF03 | **Palco Gameshow na Arena (`ArenaClient.tsx`):** quando `dynamic === "gameshow_quiz"`, renderizar visual estilo auditório (placar luminoso, indicador de rodada e multiplicador ativo da equipe, barra de tempo com suspense sonoro opcional em `sound-effects.ts` respeitando `muted`) e botão de ajuda adicional **`+15s Tempo Extra`** além de `50/50` e `2x`. | P0 | CA02 |
| RF04 | **Rodada Bônus ("Cartas da Sorte") no motor (`game-engine.ts` + `ArenaClient.tsx`):** ao concluir cada múltiplo de `bonusInterval` questões (e ainda houver questões restantes), após `ADVANCE_STEP` entrar em uma etapa intermediária de bônus (`pendingBonusRound = true`), exibindo `3` cartas fechadas na tela. A equipe da vez (ou líder/sorteada) escolhe 1 carta (ação `GAMESHOW_PICK_BONUS`), aplica o efeito imediatamente (`+300`, `+500`, `2x na próxima questão` ou `Tente de novo`), revela todas as 3 cartas por breves instantes e prossegue para a próxima questão. | P0 | CA03, CA04 |
| RF05 | **Resultados, Termômetro BNCC e Histórico (`ResultsClient.tsx`, `HistoryClient.tsx`, `pedagogical-report.ts`):** ao finalizar todas as questões, transitar para `FINISHED`, exibir pódio das equipes, conquistas (incluindo destaque de pontuação bônus), Termômetro Pedagógico BNCC, exportação CSV e rótulo `"Gameshow Quiz"` em `/history`. | P1 | CA05, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Acessibilidade e animações:** cartas bônus e alternativas com área tátil `>= 44px`, contraste WCAG AA nos temas claro e escuro, e animações de brilho/revelação respeitando `prefers-reduced-motion`. | P0 | CA02, CA03 |
| RNF02 | **100% offline-first e build estático:** nenhuma dependência externa ou rota `/api/*` nova; `build:static` e `scan-static-secrets.mjs` passam com `0` erros. | P0 | CA01–CA06 |
| RNF03 | **Zero regressão:** `typecheck`, `lint` (`0` erros) e `test` (incluindo testes unitários das transições `gameshow_quiz` no `game-engine.ts`) passam integralmente. | P0 | CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` — adicionar `"gameshow_quiz"` ao `GameDynamicSchema`
- `apps/lousa-viva/src/lib/game-engine.ts` — estado `gameshow`, ação `GAMESHOW_PICK_BONUS`, ajuda `+15s` e lógica de multiplicador
- `apps/lousa-viva/src/lib/sound-effects.ts` — efeitos sonoros sutis de gameshow (opcional/reuso)
- `apps/lousa-viva/src/components/LobbyClient.tsx` — novo card em `DYNAMIC_CARDS`
- `apps/lousa-viva/src/components/ArenaClient.tsx` — palco Gameshow e modal/tela de Rodada Bônus
- `apps/lousa-viva/src/components/ResultsClient.tsx` e `HistoryClient.tsx` — suporte a `"gameshow_quiz"`

### Recursos necessários

- Nenhuma dependência externa nova; utiliza os baralhos (`GameDeck`) existentes no AulaPlay.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby de uma aula, quando seleciona **"Gameshow Quiz"**, então o card fica ativo, exibe o seletor de intervalo de rodada bônus (`3` ou `5` questões) e permite configurar de `1` a `6` equipes.
- [x] **CA02:** Dado que a partida `gameshow_quiz` iniciou na Arena, quando uma questão está em `QUESTION_ACTIVE`, então a equipe da vez pode acionar a ajuda `+15s` uma única vez (incrementando `timeLeftSeconds` em `15`), além de `50/50` e `2x`.
- [x] **CA03:** Dado que `bonusInterval = 3` e a 3ª questão foi concluída com questões restantes no baralho, quando o professor avança, então a Arena exibe a Rodada Bônus com `3` cartas misteriosas antes da 4ª questão.
- [x] **CA04:** Dado que a Rodada Bônus está ativa, quando uma carta é escolhida, então seu efeito (ex.: `+500 pontos` ou `2x na próxima questão`) é aplicado à equipe correspondente, as demais cartas são reveladas para transparência e o jogo segue para a próxima questão sem travamentos.
- [x] **CA05 (caso-limite — baralho curto e fim de jogo):** Dado um baralho com apenas `2` questões (menor que `bonusInterval`), quando todas as questões terminam, então a partida encerra normalmente para `FINISHED` sem exigir rodada bônus e exibe o pódio e Termômetro BNCC no `ResultsClient`.
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor seleciona `"Batalha de Equipes"`, `"Clássico"`, `"Desafio Coletivo"`, `"Cabo de Guerra"` ou `"Jogo da Memória"`, quando joga uma partida completa, então nenhuma rodada bônus ou botão `+15s` do `gameshow_quiz` aparece.

## O que a atividade não inclui

- Modo QR/PIN em tempo real específico de Gameshow Quiz para celulares: motivo: esta entrega prioriza a dinâmica presencial na lousa compartilhada pela turma.
- Apresentador com voz sintetizada (TTS) narrando as perguntas: motivo: escopo separado que exigiria controle de áudio/idioma adicional; P2 futuro.

### Considerado para o futuro (P2)

- Efeitos visuais de confete configuráveis e trilha sonora de suspense contínua durante o timer.
- Opção de "Roubar Pontos" ou "Trocar Placar" entre as cartas da Rodada Bônus.
- Adaptação multi-dispositivo via QR/PIN.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Na Rodada Bônus, quem escolhe a carta misteriosa quando há múltiplas equipes: a equipe com menor pontuação (efeito "virada" do jogo), a equipe que mais acertou no bloco, ou alternância por turno? | PO / Design | Não | Em modo por turnos escolhe a equipe ativa; em modo simultâneo escolhe a equipe com menor pontuação ("efeito virada", alternando em caso de empate), com suporte a `teamId` explícito em `GAMESHOW_PICK_BONUS`. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Seleção no Lobby e estado inicial `gameshow_quiz` | unit | CA01, CA06 | Disparar `SET_DYNAMIC` = `"gameshow_quiz"` e validar `state.gameshow`. | `dynamic === "gameshow_quiz"`, `pendingBonusRound === false`, `bonusInterval` válido. |
| CT02 | Ajuda `+15s` de uso único por equipe | unit | CA02 | Acionar ação de tempo extra para `team_1` duas vezes na mesma partida. | 1ª vez soma `15s` a `timeLeftSeconds` e marca `extraTimeUsedByTeamId["team_1"] = true`; 2ª vez é ignorada. |
| CT03 | Disparo da Rodada Bônus após bloco de N questões | unit | CA03, CA04 | Completar `3` questões em baralho de `5` questões e disparar `ADVANCE_STEP`; escolher carta `double_next` e acertar a 4ª questão. | `pendingBonusRound` ativa após a 3ª questão; carta aplica multiplicador `2x` na 4ª questão e limpa em seguida. |
| CT04 | Baralho menor que `bonusInterval` e término | unit | CA05 | Completar baralho de `2` questões com `bonusInterval = 3`. | Vai direto para `FINISHED` sem travar em rodada bônus; `GameSessionSummarySchema` valida. |
| CT05 | Não regressão e build estático | unit / build | CA06 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos os comandos. |
| CT06 | Fluxo completo na lousa | manual | CA01–CA05 | Selecionar Gameshow Quiz no Lobby, jogar 4 questões acionando ajuda `+15s` e escolhendo carta na rodada bônus após a 3ª questão. | Palco visual, rodada bônus e pódio final funcionam sem erros no console. |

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
- Issue / PR relacionado: PR #6 (`feat/jogo-abrir-a-caixa`)
