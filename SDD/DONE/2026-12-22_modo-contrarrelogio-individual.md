# [FEAT] Modo Contrarrelógio Individual via QR/PIN (Speed Quiz)

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar o modo **"Contrarrelógio Individual"** (`speed_quiz`) ao fluxo QR/PIN do AulaPlay, onde cada aluno tem seu próprio temporizador regressivo visível no celular. O professor avança cada questão na lousa; quem responde mais rápido e certo acumula mais pontos. O ranking ao vivo é atualizado na lousa após cada questão.
- **Problema e evidência:** O modo QR/PIN ("Compartilhar para Dispositivos") reativado em dezembro de 2026 (`SDD/DONE/2026-12-17_compartilhamento-jogos-qrcode-pin-e-ranking.md`) suporta o `classic` com bônus de velocidade calculado pelo servidor. Porém o aluno não vê o timer contar no próprio celular — a experiência de competição individual em tempo real fica invisível. Professores que usam o modo QR relatam que os alunos não se sentem pressionados a responder rápido.
- **Impacto de não fazer:** A experiência do aluno no modo QR/PIN não transmite urgência nem competição individual real, reduzindo o engajamento em comparação com plataformas concorrentes (Kahoot!, Quizizz) onde o timer é o elemento central.
- **Para quem é destinado:** Professores que usam o AulaPlay no modo QR/PIN com turmas de alunos nos celulares e querem competição individual com ranking ao vivo.
- **História de usuário:** Como professor aplicando uma revisão com celulares em sala, quero ativar o modo Contrarrelógio para que cada aluno veja o timer no próprio dispositivo e o ranking ao vivo apareça na lousa após cada questão, tornando a competição individual palpável.
- **Como saberemos que deu certo:** Timer visível e contando regressivamente no `StudentControllerClient` durante cada questão; ranking na lousa (`QrLiveArenaClient`) atualizado em `< 2s` após o fim da questão; `typecheck`, `lint`, `test` passam com `0` erros; nenhuma regressão no modo `classic` Zero-Celular.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Novo `GameDynamic`: `"speed_quiz"`** em `game-engine.ts` e `GameSessionSummarySchema` em `packages/contracts/src/game.ts`. No `LobbyShareDevicesPanel.tsx`, adicionar opção "Contrarrelógio Individual" ao lado do Classic quando no modo QR/PIN. | P0 | CA01, CA06 |
| RF02 | **Timer individual no dispositivo do aluno (`StudentControllerClient.tsx`):** quando `dynamic === "speed_quiz"` e `phase === "QUESTION_ACTIVE"`, exibir barra de progresso e contador regressivo baseado em `timeLimitSeconds` da questão. O timer é calculado localmente no browser do aluno a partir do `startedAt` publicado no documento Firestore da sala (`/liveRooms/{pin}/state`), eliminando drift de relógio. | P0 | CA02 |
| RF03 | **Cálculo de pontuação por velocidade no cliente do professor (`QrLiveArenaClient.tsx`):** ao encerrar a questão (`REVEAL_ANSWER`), calcular para cada resposta correta o bônus de velocidade com base em `responseMs = answeredAt - startedAt` (já registrado em `/liveRooms/{pin}/answers/{playerId}_{questionId}`). Fórmula compatível com a do `classic`: `points = basePoints × max(0.5, 1 - responseMs / (timeLimitSeconds × 1000))`. | P0 | CA03 |
| RF04 | **Ranking ao vivo na lousa após cada questão (`QrLiveArenaClient.tsx`):** exibir tabela dos top-5 jogadores com posição, apelido e pontuação acumulada assim que `phase === "REVEAL_ANSWER"` para a questão em andamento (antes de avançar para a próxima). Ranking completo disponível na tela de resultados final. | P1 | CA04 |
| RF05 | **Resultados e Termômetro BNCC (`ResultsClient.tsx`):** ao encerrar a sessão `speed_quiz`, exibir ranking completo `playerRankings` (já suportado pelo contrato `GameSessionPlayerRanking`) com posição, apelido, pontuação, acertos e tempo médio de resposta (`avgResponseMs`). | P1 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Latência do timer:** a diferença entre o timer exibido no celular do aluno e o real não deve ultrapassar `500ms` em condições normais de Wi-Fi escolar (calculado por `startedAt` do Firestore, não por sincronização de relógio). | P0 | CA02 |
| RNF02 | **100% Firebase Spark Free:** sem servidor WebSocket externo; toda sincronização via `onSnapshot` no Firestore; zero rotas `/api/*` novas obrigatórias. | P0 | CA01–CA05 |
| RNF03 | **Privacidade e acessibilidade:** timer com contraste WCAG AA; alunos anônimos sem login; apelido seguro por padrão (compatível com LGPD). | P0 | CA02 |
| RNF04 | **Zero regressão:** `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs` passam com `0` erros; modos Zero-Celular (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`) não são afetados. | P0 | CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` — adicionar `"speed_quiz"` ao `GameDynamic` e ao `GameSessionSummarySchema`
- `apps/lousa-viva/src/lib/game-engine.ts` — suporte a `speed_quiz` no motor
- `apps/lousa-viva/src/lib/live-room-firestore.ts` — campo `startedAt` no documento de questão da sala
- `apps/lousa-viva/src/lib/room-provisioning.ts` — publicar `startedAt` ao avançar para `QUESTION_ACTIVE`
- `apps/lousa-viva/src/components/StudentControllerClient.tsx` — timer regressivo local
- `apps/lousa-viva/src/components/QrLiveArenaClient.tsx` — cálculo de pontos por velocidade e ranking ao vivo
- `apps/lousa-viva/src/components/LobbyShareDevicesPanel.tsx` — opção `speed_quiz` na seleção de dinâmica
- `apps/lousa-viva/src/components/ResultsClient.tsx` — suporte a `playerRankings` para `speed_quiz`
- `firestore.rules` — verificar que regras existentes cobrem leitura de `startedAt` pelo aluno anônimo

### Recursos necessários

- Dois dispositivos (lousa/notebook + celular) para validação manual ponta a ponta.
- Projeto Firebase `aulaplay-web` com Cloud Firestore ativo.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no painel "Compartilhar para Dispositivos" (QR/PIN), quando seleciona a opção **"Contrarrelógio Individual"**, então a sala é criada com `dynamic: "speed_quiz"` e os alunos que entrarem via `/j/<pin>` recebem a experiência de contrarrelógio.
- [x] **CA02:** Dado que uma questão está ativa no modo `speed_quiz`, quando o aluno visualiza a questão no `StudentControllerClient`, então uma barra de progresso e um contador regressivo (calculado a partir de `startedAt` publicado no Firestore) aparecem no topo da tela e contam de `timeLimitSeconds` até `0` sem travar a UI.
- [x] **CA03:** Dado que a questão encerrou e o professor avança para `REVEAL_ANSWER`, quando o `QrLiveArenaClient` processa as respostas, então a pontuação de cada aluno é calculada com bônus de velocidade proporcional ao `responseMs`, e alunos que responderam mais rápido e certo recebem mais pontos que os que responderam mais tarde.
- [x] **CA04:** Dado que a questão entrou em `REVEAL_ANSWER`, quando a tela do professor exibe o gabarito, então o ranking dos top-5 jogadores por pontuação acumulada aparece na lousa em `< 2s`, com posição, apelido e pontuação.
- [x] **CA05 (resultado final):** Dado que a sessão `speed_quiz` encerrou, quando `ResultsClient` abre, então exibe o ranking completo `playerRankings` ordenado por pontuação, com `avgResponseMs` por jogador, Termômetro Pedagógico BNCC e exportação CSV funcionando.
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor usa qualquer dinâmica Zero-Celular (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`) ou o modo QR com `classic`, quando conduz uma partida completa, então nenhum timer de `speed_quiz` ou lógica de `startedAt` interfere no comportamento.

## O que a atividade não inclui

- Timer sincronizado via NTP ou relógio do servidor: motivo: o cálculo local a partir de `startedAt` publicado no Firestore é suficiente para a precisão necessária em sala de aula e evita complexidade de sincronização de relógio.
- Modo "Ritmo Próprio" com contrarrelógio (aluno avança no próprio ritmo): motivo: o Contrarrelógio Individual faz mais sentido no modo "Ao Vivo" onde o professor controla o ritmo; combinar com ritmo próprio cria ambiguidade de quando o timer começa.
- Efeitos sonoros de contagem: motivo: fora do escopo desta entrega; coberto como P2.

### Considerado para o futuro (P2)

- Efeitos sonoros no dispositivo do aluno (tick final dos últimos 5 segundos).
- Modo "Ritmo Próprio" com contrarrelógio por questão (aluno avança, timer reinicia).
- Penalidade por erro (desconto de pontos) como opção configurável no Lobby.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O `speed_quiz` deve ser um novo `GameDynamic` independente ou uma flag/opção de configuração dentro do `classic` QR? Um novo valor de `GameDynamic` é mais limpo no contrato, mas aumenta os branches no motor. | Dev | Sim | Novo `GameDynamic` `"speed_quiz"` em `packages/contracts` e `game-engine.ts`, selecionável apenas no painel QR/PIN (`LobbyShareDevicesPanel.tsx`, sem card Zero-Celular nos cards principais do Lobby). | 2026-12-22 |
| D02 | O ranking ao vivo após cada questão substitui a fase `SCOREBOARD` existente ou é exibido dentro do `REVEAL_ANSWER`? | PO / Dev | Não | Exibir o Top-5 já dentro do `REVEAL_ANSWER` na lousa (junto ao gabarito) e o CTA avança direto para a próxima questão (ou resultados finais na última), sem etapa intermediária de `SCOREBOARD`. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Cálculo de pontos por velocidade | unit | CA03 | Simular 3 alunos com `responseMs` de 2000ms, 5000ms e 10000ms em questão de 15s com `basePoints = 1000`. | Pontuações decrescentes; aluno a 2s recebe mais que a 5s, que recebe mais que a 10s; nenhum recebe abaixo de `basePoints × 0.5`. |
| CT02 | Timer local calculado a partir de `startedAt` | unit | CA02 | Simular `startedAt = Date.now() - 5000` e `timeLimitSeconds = 15`. | Timer exibe `10s` restantes; ao atingir `0`, bloqueia novas respostas. |
| CT03 | Ranking ao vivo após questão | unit | CA04 | Simular 5 jogadores com pontuações distintas após `REVEAL_ANSWER`. | Top-5 listados corretamente em ordem decrescente com posição, apelido e pontuação. |
| CT04 | Contrato Zod para `speed_quiz` | unit | CA05 | Validar `GameSessionSummarySchema.parse` com `dynamic: "speed_quiz"` e `playerRankings` preenchidos. | Schema valida sem erros; `avgResponseMs` está presente nos rankings. |
| CT05 | Não regressão Zero-Celular e build | unit / build | CA06 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos. |
| CT06 | Fluxo completo ponta a ponta (lousa + celular) | manual | CA01–CA05 | Professor cria sala `speed_quiz`; aluno entra via QR; professor avança questão; aluno responde; verificar timer no celular, ranking na lousa e resultado final. | Timer conta visível no celular, ranking aparece na lousa após cada questão, resultado final exibe `avgResponseMs`. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/lib/live-room-firestore.ts`
  - `apps/lousa-viva/src/lib/room-provisioning.ts`
  - `apps/lousa-viva/src/components/StudentControllerClient.tsx`
  - `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`
  - `apps/lousa-viva/src/components/LobbyShareDevicesPanel.tsx`
- Protótipo / mockup: N/A
- Discussões relacionadas: Proposta de novas features do AulaPlay em 2026-12-22.
- Referências de design: `SDD/DONE/2026-12-17_compartilhamento-jogos-qrcode-pin-e-ranking.md`
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
