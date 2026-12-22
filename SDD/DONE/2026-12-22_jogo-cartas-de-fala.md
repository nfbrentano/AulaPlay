# [FEAT] Dinâmica "Cartas de Fala" (Speaking Cards para Prática Oral em Sala)

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar a dinâmica **"Cartas de Fala"** (`speaking_cards`) ao Lobby e Arena do AulaPlay, inspirada no template *Speaking cards* (Wordwall). Na lousa, as questões do baralho são apresentadas como um baralho físico de cartas grandes distribuídas uma a uma para prática oral/conversação (ex.: perguntas em *Present Continuous* como *"Are you reading a book right now?"* ou temas de debate). O professor sorteia/compra a próxima carta, pode exibir um **modelo de resposta / dica opcional** no verso, usar um cronômetro opcional de fala, devolver a carta ao monte ou marcar a rodada como concluída (com registro de participação por equipe/turma).
- **Problema e evidência:** Todas as dinâmicas atuais do AulaPlay exigem que o professor clique em uma alternativa (`A/B/C/D`) e forçam um modelo de quiz objetivo. Em aulas de línguas estrangeiras (Inglês, Espanhol), Língua Portuguesa (oralidade) e Filosofia/Debate, o professor precisa apenas projetar cartas grandes de estímulo oral (*Speaking cards* do Wordwall) para que os alunos respondam falando em voz alta, sem alternativas visíveis distraindo.
- **Impacto de não fazer:** Professores de idiomas continuam recorrendo ao Wordwall para atividades de conversação e *warm-up* oral porque o AulaPlay não oferece um modo focado em carta de estímulo falado sem opções fechadas.
- **Para quem é destinado:** Professores de idiomas, alfabetização e humanidades conduzindo atividades de conversação, leitura em voz alta ou debate na lousa.
- **História de usuário:** Como professor de inglês conduzindo prática oral com perguntas de *Present Continuous*, quero selecionar **Cartas de Fala** no Lobby para distribuir cartas grandes na lousa uma a uma e avaliar oralmente as respostas dos alunos sem exibir alternativas A/B/C/D.
- **Como saberemos que deu certo:** O card **Cartas de Fala** aparece no Lobby; as cartas são compradas com animação suave exibindo o enunciado em tipografia grande de lousa; é possível revelar dica/exemplo de resposta opcional, devolver carta ao monte e encerrar sessão com registro no histórico; `typecheck`, `lint`, `test` e `build:static` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Contrato e estado do motor (`packages/contracts/src/game.ts` + `game-engine.ts`):** adicionar `"speaking_cards"` ao `GameDynamicSchema` e a `GameDynamic`. Adicionar `speakingState: { deckOrder: string[]; currentIndex: number; dealtCount: number; cardFlipped: boolean; spokenQuestionIds: string[]; returnedQuestionIds: string[]; useTimer: boolean } | null` ao `MatchState`. | P0 | CA01, CA02, CA06 |
| RF02 | **Card no Lobby (`LobbyClient.tsx`):** incluir **"Cartas de Fala"** em `DYNAMIC_CARDS`, permitindo configurar: (a) embaralhar cartas (`true` padrão); (b) timer de fala opcional (`Sem timer` padrão, ou `15s`/`30s`/`45s`/`60s`); e (c) modo **Turma (sem placar competitivo)** ou **Equipes (professor registra "Mandou bem ✓" / "Passar")**. Ocultar curingas `50/50` e `2x`. | P0 | CA01 |
| RF03 | **Palco de Cartas de Fala na Arena (`ArenaClient.tsx` + `SpeakingCardsStage.tsx`):** renderizar: (a) monte visual de cartas restantes (`N restantes`); (b) **carta ativa em destaque** com tipografia grande e legível do fundo da sala exibindo `prompt` (e imagem quando houver `imageUrl`); (c) botão **"Mostrar Exemplo / Dica"** (vira/expande o verso exibindo o texto da resposta modelo `correctOptionId` + `explanation`, oculto por padrão para estimular a fala espontânea); e (d) controles grandes (`>= 44px`): **"✓ Concluída / Próxima Carta"**, **"↻ Devolver ao Monte"**, **"Embaralhar Restantes"** e **"Encerrar Atividade"**. | P0 | CA02, CA03, CA04 |
| RF04 | **Avaliação oral e alternância opcional de equipes (`game-engine.ts`):** no modo com equipes, permitir que o professor clique **"✓ Acertou na Fala"** (incrementa pontos/acertos da equipe da vez e avança equipe) ou **"Próxima sem pontuar"**; no modo turma única, registra conclusão da carta em `QuestionOutcomeRecord` para manter compatibilidade com `GameSessionSummarySchema`. | P0 | CA03, CA05 |
| RF05 | **Encerramento, Resumo e Histórico (`ResultsClient.tsx` + `HistoryClient.tsx`):** ao concluir todas as cartas ou clicar em **"Encerrar Atividade"**, transitar para `FINISHED`, exibir resumo das cartas trabalhadas, Termômetro BNCC (com `bnccCode` das cartas praticadas) e rótulo `"Cartas de Fala"` em `/history`. | P1 | CA05, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Legibilidade de lousa e acessibilidade:** fonte do enunciado na carta com escala responsiva grande (mínimo `28px–40px` em desktop/lousa), contraste WCAG AA nos temas claro e escuro, suporte a atalhos de teclado (`Space`/`ArrowRight` = próxima carta, `Enter` = revelar exemplo) e animação de saque/virada respeitando `prefers-reduced-motion`. | P0 | CA02 |
| RNF02 | **100% offline-first e build estático:** nenhuma API externa nem microfone/gravação de voz obrigatória (LGPD); `build:static` e `scan-static-secrets.mjs` passam com `0` erros. | P0 | CA01–CA06 |
| RNF03 | **Zero regressão:** `typecheck`, `lint` (`0` erros) e `test` passam integralmente. | P0 | CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` — adicionar `"speaking_cards"` ao `GameDynamicSchema`
- `apps/lousa-viva/src/lib/game-engine.ts` — `speakingState`, ações `SPEAKING_DEAL_NEXT`, `SPEAKING_RETURN_CARD`, `SPEAKING_TOGGLE_HINT`, `SPEAKING_MARK_RESULT`, `SPEAKING_SHUFFLE`
- `apps/lousa-viva/src/components/SpeakingCardsStage.tsx` (novo componente) — palco de monte + carta ativa + controles
- `apps/lousa-viva/src/components/LobbyClient.tsx` — novo card em `DYNAMIC_CARDS`
- `apps/lousa-viva/src/components/ArenaClient.tsx` — renderização do `SpeakingCardsStage`
- `apps/lousa-viva/src/components/ResultsClient.tsx` e `HistoryClient.tsx` — suporte a `"speaking_cards"`

### Recursos necessários

- Nenhuma dependência externa; utiliza os baralhos (`GameDeck`) existentes no AulaPlay.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby de uma aula, quando seleciona **"Cartas de Fala"**, então o card aparece selecionado, exibe o seletor de timer de fala opcional (`Sem timer` por padrão) e oculta controles de curingas `50/50` e `2x`.
- [x] **CA02:** Dado que a partida `speaking_cards` iniciou na Arena, quando a 1ª carta é exibida, então apenas o enunciado (`prompt`) aparece em destaque na carta grande (sem alternativas `A/B/C/D`), junto do contador de cartas restantes no monte.
- [x] **CA03:** Dado que uma carta está ativa, quando o professor clica em **"Mostrar Exemplo / Dica"**, então o verso/rodapé da carta revela o texto da resposta modelo e explicação; e ao clicar em **"✓ Concluída / Próxima Carta"**, a carta é marcada como trabalhada e a próxima carta do monte aparece.
- [x] **CA04 (caso-limite — devolver carta e baralho esgotado):** Dado que o professor clica em **"↻ Devolver ao Monte"**, quando a ação é executada, então a carta atual volta para o final do monte restante para ser praticada novamente depois; e quando todas as cartas são concluídas, a partida transita para `FINISHED`.
- [x] **CA05 (relatório e histórico):** Dado que a atividade foi encerrada após trabalhar ao menos 1 carta, quando `ResultsClient` e `HistoryClient` exibem a sessão, então validam pelo `GameSessionSummarySchema` sem erro de `totalAnswers` ou `accuracyPercent` e exibem o rótulo `"Cartas de Fala"`.
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor seleciona qualquer dinâmica de quiz ou jogo de tabuleiro existente, quando inicia uma partida, então nenhuma interface de Cartas de Fala é exibida e todas as dinâmicas anteriores continuam funcionando normalmente.

## O que a atividade não inclui

- Gravação de áudio dos alunos ou reconhecimento de fala (Speech-to-Text) por microfone: motivo: privacidade de voz de menores (LGPD) e indisponibilidade offline consistente em navegadores de lousas escolares.
- Modo QR/PIN individual para Cartas de Fala: motivo: prática oral é conduzida coletivamente pelo professor na lousa; pode ser avaliada em P2.

### Considerado para o futuro (P2)

- Roleta rápida opcional integrada para sortear qual equipe/aluno responde à carta comprada.
- Modo de "Cartas em 2 montes" (ex.: Carta de Sujeito + Carta de Ação/Verbo combinadas para formar perguntas em *Present Continuous*).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Se o professor clicar em **"Encerrar Atividade"** antes de passar por todas as cartas do baralho, as cartas não exibidas devem entrar no `questionStats` com `totalAnswers: 0` (já aceito pelo `GameSessionQuestionStatSchema`) para manter o contrato íntegro? Sim, `totalAnswers: 0` já é válido no schema atual. | Dev | Não | Confirmado: cartas não exibidas entram no `questionStats` com `totalAnswers: 0` mantendo o baralho completo no Termômetro BNCC. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Inicialização e saque sequencial de cartas | unit | CA01, CA02, CA03 | Iniciar `speaking_cards` com 4 questões; acionar `SPEAKING_TOGGLE_HINT` e `SPEAKING_MARK_RESULT` sucessivamente. | `cardFlipped` alterna corretamente; `dealtCount` incrementa e `spokenQuestionIds` registra cada carta concluída. |
| CT02 | Devolver carta ao monte | unit | CA04 | Com 3 cartas restantes, disparar `SPEAKING_RETURN_CARD` na 1ª carta. | A carta atual sai do topo e é reposicionada no final de `deckOrder` sem concluir a partida prematuramente. |
| CT03 | Embaralhamento das cartas restantes | unit | CA02, CA04 | Disparar `SPEAKING_SHUFFLE` no meio do baralho. | Cartas já faladas não retornam ao monte; apenas as restantes são reordenadas. |
| CT04 | Contrato Zod e encerramento parcial/total | unit | CA05 | Encerrar sessão após concluir todas as cartas (e também após concluir apenas 2 de 4). | `phase === "FINISHED"` e `GameSessionSummarySchema.parse` valida em ambos os casos. |
| CT05 | Não regressão e build estático | unit / build | CA06 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos os comandos. |
| CT06 | Prática oral na lousa | manual | CA01–CA05 | Selecionar Cartas de Fala com baralho de *Present Continuous*, navegar por 5 cartas, devolver 1 ao monte, revelar dica e encerrar. | Cartas ficam legíveis à distância, animações fluem e histórico registra `"Cartas de Fala"`. |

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
