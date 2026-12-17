# [FEAT] Dinâmica de Jogo "Cabo de Guerra" nas Opções de Jogo (Lobby, Arena e Resultados)

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-17 · **Atualizada em:** 2026-12-17

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar a nova dinâmica competitiva **"Cabo de Guerra"** (`tug_of_war`) entre as opções de jogos do Lobby (`LobbyClient`), inspirada no jogo *Cabo de Guerra do Conhecimento* (`https://www.elizeubarbosa.com.br/games/cabo-de-guerra.html`), integrando:
  1. **Seleção e configuração no Lobby (`LobbyClient`):** quarto card em `DYNAMIC_CARDS`, ajuste automático para `2` equipes duelistas (Lado Esquerdo vs Lado Direito, mantendo edição de nomes e cores) e seletor de meta de puxadas para vitória (ex.: `3`, `5` ou `8` puxadas, com padrão proporcional ao número de questões do baralho).
  2. **Arena visual de Cabo de Guerra (`ArenaClient` + `game-engine`):** palco superior animado com campo esquerdo, linha central divisória, campo direito, corda com nó/marcador central e personagens de cada equipe que se deslocam a cada puxada; e área inferior dividida lado a lado com painéis simultâneos de alternativas para as duas equipes competirem em tempo real na lousa/tela.
  3. **Mecânica de duelo "quem acertar primeiro puxa":** na mesma questão, a primeira equipe que clicar na alternativa correta resolve a rodada imediatamente, puxa a corda `1` passo para o seu lado (com animação de puxão no vencedor e arrasto no adversário) e marca pontos; se uma equipe errar, apenas ela fica bloqueada naquela rodada, dando à equipe adversária a chance de responder e puxar; se ambas errarem (ou o tempo acabar), a corda permanece parada e o gabarito é exibido antes de avançar.
  4. **Condição de vitória, desempate e relatório pedagógico (`ResultsClient` + `pedagogical-report`):** vitória imediata quando uma equipe puxa a corda até cruzar a linha central com o adversário (`±targetPulls`), ou vitória por vantagem na corda ao fim das questões (com opção/modo de desempate em caso de empate exato na linha central), mantendo intactos o Termômetro Pedagógico, códigos BNCC, histórico (`/history`) e criação de Quiz de Reforço.
- **Problema e evidência:** Hoje o AulaPlay oferece apenas `3` dinâmicas em `LobbyClient.tsx:45-64` (`Batalha de Equipes`, `Clássico / Relâmpago` e `Desafio Coletivo`), todas baseadas em marcação sequencial/compartilhada no mesmo bloco único de alternativas. Professores que usam lousas interativas touch ou competição rápida entre dois grupos querem uma dinâmica visual de duelo simultâneo lado a lado com feedback espacial imediato (corda se movendo), nos moldes de `cabo-de-guerra.html`.
- **Impacto de não fazer:** O AulaPlay fica sem uma opção de duelo visual rápido 1v1 / metade-da-turma vs metade-da-turma com toque simultâneo lado a lado, reduzindo o engajamento em aulas presenciais de revisão rápida.
- **Para quem é destinado:** Professores projetando o AulaPlay em lousas digitais, TVs ou notebooks em sala de aula, com a turma dividida em duas equipes.
- **História de usuário:** Como professor usando o AulaPlay em sala de aula, quero selecionar o jogo **Cabo de Guerra** nas opções do Lobby para dividir a turma em dois lados e disputar perguntas em painéis espelhados com uma corda animada na lousa até uma equipe puxar a outra além da linha central.
- **Como saberemos que deu certo:**
  - A opção **Cabo de Guerra** aparece no Lobby ao lado das `3` dinâmicas atuais, configurando exatamente `2` equipes editáveis e a meta de puxadas.
  - Em uma partida completa na Arena, painéis lado a lado funcionam de forma independente para Equipe 1 (esquerda) e Equipe 2 (direita), aplicando bloqueio individual no erro, puxão imediato no acerto e encerramento automático ao atingir a meta de puxadas (ou decisão por posição ao fim do baralho).
  - Resultados, Termômetro BNCC, Histórico (`/history`) e "Jogar Novamente" funcionam sem regressão nos modos existentes (`team_battle`, `classic`, `collective_challenge`).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Contrato e estado do motor (`packages/contracts/src/game.ts` + `game-engine.ts`):** estender `GameDynamic` / `GameSessionSummarySchema.dynamic` para aceitar `"tug_of_war"`; adicionar ao `MatchState` o estado do cabo de guerra (`tugOfWar: { position: number; targetPulls: number; lockedTeamIds: string[]; lastWinnerTeamId: string | null; lastOutcome: "pull" | "both_wrong" | "timeout" | null }`), preservando a posição (`0` = centro, negativo = Equipe 1/Esquerda, positivo = Equipe 2/Direita) e resetando corretamente em `START_GAME` e `resetMatchStateToLobby`. | P0 | CA01, CA03, CA04 |
| RF02 | **Configuração no Lobby (`LobbyClient.tsx`):** incluir o card **"Cabo de Guerra"** em `DYNAMIC_CARDS`; ao selecioná-lo, ajustar a lista de equipes para exatamente `2` times (mantendo edição de nome e cor), ocultar o seletor `simultaneous`/`turn_based` e o seletor `2..6` equipes, e exibir o seletor de **Meta de Puxadas para Vencer** (`3`, `5` ou `8` puxadas, com padrão inteligente limitado ao tamanho do baralho quando o baralho for curto ou opção de reciclar questões caso acabe antes da meta). | P0 | CA01 |
| RF03 | **Palco Visual da Corda + Painéis Espelhados na Arena (`ArenaClient.tsx`):** quando `dynamic === "tug_of_war"`, renderizar no topo da Arena o campo do Cabo de Guerra com as duas áreas coloridas (cor da Equipe 1 à esquerda, cor da Equipe 2 à direita), linha central divisória, corda conectando os avatares/equipes e marcador central que se desloca proporcionalmente a `position / targetPulls` com animação CSS de puxão (`pull`) e desequilíbrio (`stumble`). Abaixo do enunciado, renderizar `2` painéis de alternativas lado a lado (Equipe 1 e Equipe 2), funcionando com clique, toque simultâneo e atalhos de teclado dedicados (ex.: `1–4` para Equipe 1 e `Q/W/E/R` ou `7/8/9/0` para Equipe 2, configurável sem conflitar com `Space`/`ArrowRight`/`M`/`F`). | P0 | CA02, CA03 |
| RF04 | **Regra de Resolução Imediata, Bloqueio por Erro e Vitória (`game-engine.ts`):** criar/adaptar ação específica no reducer (`TUG_OF_WAR_ANSWER` ou extensão de `SELECT_TEAM_OPTION` em `tug_of_war`) seguindo a mecânica: (a) se a opção escolhida estiver **correta**, trava a rodada, move `position` em `1` passo na direção da equipe vencedora (`-1` para Equipe 1, `+1` para Equipe 2), incrementa `score` e `correctCount` da equipe, registra `QuestionOutcomeRecord` e vai para `REVEAL_ANSWER`; (b) se estiver **errada**, adiciona o `teamId` em `lockedTeamIds` impedindo novos cliques daquela equipe na rodada e liberando a outra; (c) se **ambas** errarem ou o timer chegar a `0` (`TICK_TIMER`), revela o gabarito sem mover a corda; (d) ao avançar (`ADVANCE_STEP`), se `Math.abs(position) >= targetPulls`, encerra a partida imediatamente (`phase = "FINISHED"`), caso contrário avança para a próxima questão (ou encerra/desempata se acabarem as questões). | P0 | CA03, CA04, CA05 |
| RF05 | **Resultados, Pódio e Histórico (`pedagogical-report.ts`, `ResultsClient.tsx`, `HistoryClient.tsx`):** exibir no resumo final o campeão do Cabo de Guerra (ou empate na linha central se `position === 0` ao fim do baralho), mantendo o ranking por acertos/pontos, Termômetro Pedagógico, conquistas, exportação CSV/PDF e geração de Quiz de Reforço; exibir o rótulo `"Cabo de Guerra"` no histórico (`/history`). | P1 | CA06 |
| RF06 | **Curingas e Fluxo Limpo em `tug_of_war`:** definir comportamento consistente para curingas (`50/50` e `2x`) e fase `SCOREBOARD`: no modo `tug_of_war`, pular o `SCOREBOARD` intermediário (pois o placar espacial da corda já fica visível ao vivo em toda rodada) e ocultar curingas de turno único ou aplicá-los apenas se compatíveis (recomendado: desabilitar curingas no `tug_of_war` para manter duelo justo e instantâneo como no jogo de referência). | P1 | CA02, CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Responsividade e Touch em Lousa/Tablet/Desktop:** os painéis lado a lado devem suportar toque direto com alvos mínimos `>= 44px`, funcionando bem em telas widescreen de lousa e em modo empilhado/compacto em telas estreitas, respeitando o modo claro/escuro global e contraste WCAG AA. | P0 | CA02 |
| RNF02 | **100% Offline-first e Compatível com Export Estático Spark:** toda a mecânica do Cabo de Guerra roda localmente no cliente sem dependências externas, mantendo `build:static` e `scan-static-secrets.mjs` com `0` erros. | P0 | CA01–CA06 |
| RNF03 | **Zero Regressão e Cobertura de Testes:** `typecheck`, `lint` (`0` erros), `test` (incluindo testes unitários de todas as transições do motor `tug_of_war` e relatório) passam integralmente. | P0 | CA01–CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` (`GameSessionSummarySchema.dynamic`)
- `apps/lousa-viva/src/lib/game-engine.ts`
- `apps/lousa-viva/src/lib/pedagogical-report.ts`
- `apps/lousa-viva/src/components/LobbyClient.tsx`
- `apps/lousa-viva/src/components/ArenaClient.tsx`
- `apps/lousa-viva/src/components/ResultsClient.tsx`
- `apps/lousa-viva/src/components/HistoryClient.tsx`
- `apps/lousa-viva/src/app/globals.css` (animações de puxão/arrasto da corda, respeitando `prefers-reduced-motion`)

### Recursos necessários

- Nenhuma dependência externa ou variável de ambiente nova; utiliza os mesmos baralhos (`GameDeck`) importados ou gerados pelo AulaPlay.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby de uma aula, quando seleciona a opção **"Cabo de Guerra"**, então a configuração passa a exibir exatamente `2` equipes editáveis (Lado Esquerdo e Lado Direito) e permite definir a meta de puxadas para vitória (`3`, `5` ou `8`), ocultando os controles incompatíveis de `2..6` times e modo por turnos.
- [x] **CA02:** Dado que a partida iniciou em `"Cabo de Guerra"`, quando a `ArenaClient` renderiza uma questão em `QUESTION_ACTIVE`, então o topo exibe o palco visual da corda com marcador na posição atual e a área inferior exibe dois painéis de alternativas lado a lado (um para cada equipe), sem exibir curingas de turno ou botão manual de troca de equipe.
- [x] **CA03:** Dado uma questão ativa no `"Cabo de Guerra"` com `position = 0`, quando a Equipe 1 seleciona a alternativa correta antes da Equipe 2, então a rodada é revelada imediatamente, `position` passa para `-1`, a corda se desloca na direção da Equipe 1 com animação visual, a Equipe 2 fica impedida de pontuar nessa questão e ao avançar pula diretamente para a próxima questão sem exibir `SCOREBOARD` intermediário.
- [x] **CA04:** Dado uma questão ativa no `"Cabo de Guerra"`, quando a Equipe 1 seleciona uma alternativa incorreta, então apenas a Equipe 1 é marcada como bloqueada (`lockedTeamIds`) naquela rodada enquanto a Equipe 2 continua livre para responder; e se a Equipe 2 também errar (ou o timer chegar a `0`), então o gabarito correto é revelado sem alterar `position`.
- [x] **CA05 (vitória por nocaute e fim do baralho):** Dado que `targetPulls = 3` e `position = -2`, quando a Equipe 1 acerta mais uma questão atingindo `position = -3` e o professor avança (ou após a revelação), então a partida transita imediatamente para `FINISHED` declarando a Equipe 1 vencedora mesmo que ainda existam questões restantes; e caso todas as questões terminem antes de atingir `±targetPulls`, então a equipe com a corda puxada para o seu lado vence (ou registra empate se `position === 0`).
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor seleciona `"Batalha de Equipes"`, `"Clássico / Relâmpago"` ou `"Desafio Coletivo"`, quando conduz uma partida completa, então nenhuma regra, painel espelhado ou corda do `"Cabo de Guerra"` aparece e o comportamento anterior de cada dinâmica permanece intacto.

## O que a atividade não inclui

- Multiplayer remoto por celulares (`/j/<pin>` / WebSockets) específico para o Cabo de Guerra: motivo: o modo QR Code Ao Vivo encontra-se desativado em produção desde 14/12/2026 (`docs/deploy-producao.md`), e o foco é a disputa presencial na lousa digital.
- Banco fixo interno de perguntas hardcoded por série/matéria (como existe no `cabo-de-guerra.html` original): motivo: o AulaPlay já possui ingestão própria de arquivos (`.pptx`, `.pdf`, `.txt`, imagens/extensão) com geração por IA e Banco Vetorial de Fatos; qualquer baralho do AulaPlay funcionará automaticamente no Cabo de Guerra.

### Considerado para o futuro (P2)

- Modo "Morte Súbita / Ciclo Infinito" opcional no Lobby para reciclar questões embaralhadas caso o baralho acabe empatado (`position === 0`) antes de alguém cruzar a linha central.
- Efeitos sonoros dedicados de corda tensionando/apito de vitória em `sound-effects.ts`.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | Quando o baralho tiver menos questões do que `targetPulls` (ex.: `4` questões e meta `5`), devemos limitar a meta disponível ao total de questões ou reciclar as questões embaralhadas até alguém vencer (como no `cabo-de-guerra.html`)? | PO / Dev | Não | Sugerido no SDD: oferecer padrão seguro (`min(5, activeQuestions)` ou reciclagem opcional em P2) e, caso o baralho chegue ao fim com `abs(position) < targetPulls`, vencer quem estiver com a corda mais puxada para o seu lado. |
| D02 | Quais atalhos de teclado usar para a Equipe 2 (Lado Direito) além do clique/toque direto na lousa? | Dev / Design | Não | Sugerido: `1–4` para Equipe 1 (Esquerda) e `7–0` (ou `Q/W/E/R`) para Equipe 2 (Direita), exibindo a dica discreta no rodapé apenas em telas com ponteiro fino. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Seleção de `tug_of_war` no Lobby e estado inicial no motor | unit | CA01, CA06 | Criar estado inicial (`4` times) e disparar `SET_DYNAMIC` = `"tug_of_war"` e depois voltar para `"team_battle"`. | Em `tug_of_war`, `teams.length === 2` e `tugOfWar.position === 0`; modos anteriores permanecem inalterados ao alternar. |
| CT02 | Acerto rápido resolve rodada, move a corda e bloqueia adversário | unit | CA03 | Em `QUESTION_ACTIVE`, disparar resposta correta para `team_1`; tentar disparar resposta para `team_2` na mesma questão; disparar `ADVANCE_STEP`. | `phase` vai para `REVEAL_ANSWER`, `tugOfWar.position === -1`, `team_2` não pontua e `ADVANCE_STEP` vai direto para a próxima questão sem passar por `SCOREBOARD`. |
| CT03 | Erro bloqueia apenas o time que errou e erro duplo mantém corda parada | unit | CA04 | Em `QUESTION_ACTIVE`, disparar opção errada para `team_1`, verificar se `team_2` ainda pode responder e acertar; repetir cenário com ambos errando e com `TICK_TIMER` zerando. | Após erro de `team_1`, `lockedTeamIds` contém `team_1` e `phase` segue `QUESTION_ACTIVE`; se ambos errarem ou der timeout, `position` não muda e vai para `REVEAL_ANSWER`. |
| CT04 | Vitória imediata ao atingir `±targetPulls` e decisão ao fim do baralho | unit | CA05 | Configurar `targetPulls = 3` em baralho de `6` questões; fazer `team_1` acertar `3` seguidas e avançar; testar também baralho de `4` questões terminando com `position = +1` (`team_2` vence). | No nocaute (`-3`), encerra imediatamente para `FINISHED`; no fim do baralho em `+1`, `buildGameSessionSummary` e `analyzeThermometer` apontam `team_2` como campeão. |
| CT05 | Contrato Zod `GameSessionSummarySchema` e relatório pedagógico para `tug_of_war` | unit | CA05, CA06 | Validar resumo com `dynamic: "tug_of_war"` via `GameSessionSummarySchema.parse` e `analyzeThermometer`. | Schema valida sem erros, `podium` e `teamRankings` preservam as `2` equipes e as métricas BNCC continuam corretas. |
| CT06 | Verificação visual e tátil na lousa (Lobby → Arena → Resultados) | manual | CA01–CA05 | Importar aula, escolher **Cabo de Guerra**, editar nomes das `2` equipes, iniciar jogo, testar erro seguido de acerto do oponente e puxar até a vitória. | Corda e personagens animam suavemente entre os campos, painéis lado a lado respondem rápido e resultados exibem o vencedor. |

## URL Complementar

- Documentação técnica / referência do jogo: `https://www.elizeubarbosa.com.br/games/cabo-de-guerra.html` (*Cabo de Guerra do Conhecimento* — Prof. Elizeu Barbosa)
- Arquitetura atual do motor de jogo: [game-engine.ts](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/lib/game-engine.ts), [ArenaClient.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/ArenaClient.tsx), [LobbyClient.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/LobbyClient.tsx)
- SDD relacionado: [2026-12-01_fix-desafio-coletivo-sem-equipes.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/DONE/2026-12-01_fix-desafio-coletivo-sem-equipes.md)
- Protótipo / mockup: N/A
- Discussões relacionadas: Solicitação direta do usuário em 2026-12-17
- Issue / PR relacionado: N/A
