# [FEAT] Dinâmica de Jogo da Memória (Pares Pergunta ↔ Resposta)

> **Status:** Concluída
> **Autor:** kirocrew / Antigravity · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22
> **Nota de conclusão:** Implementação e testes unitários/contrato/relatório/build estático validados (`0` erros). Validação manual em navegador/lousa (CT06) pendente de execução presencial pelo usuário.

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar a dinâmica **"Jogo da Memória"** (`memory_game`) ao Lobby do AulaPlay, gerando pares de cards (pergunta ↔ resposta correta) a partir do baralho da aula. Equipes ou turma inteira viram dois cards por rodada na lousa; acertar o par deixa-o descoberto; errar vira ambos de volta. A partida termina quando todos os pares forem encontrados.
- **Problema e evidência:** O AulaPlay dispõe de quatro dinâmicas (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`), todas baseadas em escolha de alternativa múltipla. Não há formato que explore memorização e associação de conceitos (vocabulário, datas, pares terminológicos). Professores de línguas, história e ciências que trabalham com pares de conceitos não têm uma dinâmica adequada.
- **Impacto de não fazer:** Professores que ensinam vocabulário, fórmulas ou correspondências conceituais continuam sem uma ferramenta de fixação por associação, usando alternativas externas (Quizlet, Word Wall) e saindo do AulaPlay.
- **Para quem é destinado:** Professores que usam o AulaPlay na lousa/projetor e querem atividades de fixação por associação com a turma.
- **História de usuário:** Como professor usando o AulaPlay na lousa, quero selecionar o Jogo da Memória no Lobby para que minha turma associe pares de conceitos virando cards em dupla, fixando o conteúdo de forma lúdica.
- **Como saberemos que deu certo:** A dinâmica aparece no Lobby ao lado das 4 existentes; uma partida completa com 6 pares termina sem erros no console; `typecheck`, `lint` e `test` passam com `0` erros; Termômetro BNCC e histórico são preservados.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Novo valor de `GameDynamic`:** adicionar `"memory_game"` ao tipo `GameDynamic` em `game-engine.ts` e ao schema `GameSessionSummarySchema` em `packages/contracts/src/game.ts`. | P0 | CA01, CA06 |
| RF02 | **Card no Lobby (`LobbyClient.tsx`):** incluir o card **"Jogo da Memória"** em `DYNAMIC_CARDS`, com seletor de tamanho do tabuleiro (4, 6 ou 8 pares; padrão = `Math.min(questões ativas, 8)`). Ao selecionar, ocultar controles incompatíveis (turnos, número de equipes > 2 não aplicável, curingas). | P0 | CA01 |
| RF03 | **Geração do tabuleiro (`game-engine.ts`):** ao iniciar (`START_GAME` com `dynamic === "memory_game"`), embaralhar e gerar um tabuleiro de `N × 2` cards (N pares), cada par composto por um card de pergunta (exibe `prompt`) e um card de resposta (exibe o texto da `correctOptionId` da questão correspondente). O estado do tabuleiro (`MemoryBoardState`) deve registrar: `cards[]` com `{id, pairId, face: "question"|"answer", isFlipped, isMatched}`, `flippedCardIds: string[]`, `matchedPairIds: string[]`, `currentTeamIndex` (alternância por equipe, se houver equipes). | P0 | CA02, CA03 |
| RF04 | **Arena visual (`ArenaClient.tsx`):** quando `dynamic === "memory_game"`, renderizar o tabuleiro de cards em grade responsiva (2×N ou adaptada à tela), cada card com face virada para baixo (mostrando padrão neutro) ou para cima (exibindo pergunta ou resposta). Suportar clique e toque; animar a virada (flip CSS 3D) respeitando `prefers-reduced-motion`. | P0 | CA02, CA03 |
| RF05 | **Regras de virada e correspondência (`game-engine.ts`):** ação `MEMORY_FLIP_CARD`: (a) se 0 cards virados, vira o card clicado; (b) se 1 card virado, vira o segundo e verifica o par: se `pairId` coincide, marca ambos como `isMatched`, incrementa `score` e `correctCount` da equipe/turma atual e permite virar novamente; se não coincide, exibe ambos por `1,5s` (ação `MEMORY_HIDE_CARDS`) e então vira de volta, passando a vez para a próxima equipe (modo equipes) ou mantendo a mesma turma (modo coletivo). Bloquear cliques durante a espera de `1,5s`. | P0 | CA03, CA04 |
| RF06 | **Fim de jogo e resultados (`game-engine.ts` + `ResultsClient.tsx`):** quando `matchedPairIds.length === N` (todos os pares encontrados), transitar para `FINISHED`. Exibir em `ResultsClient` o pódio por equipe (pares encontrados + pontuação), Termômetro Pedagógico BNCC (usando `bnccCode` de cada par), conquistas e exportação CSV. | P1 | CA05, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Responsividade e acessibilidade:** tabuleiro funciona em lousa widescreen (16:9) e em tablet (768px+); alvos de toque `>= 44px`; contraste WCAG AA nos temas claro e escuro; animação de flip respeita `prefers-reduced-motion`. | P0 | CA02 |
| RNF02 | **100% offline-first e compatível com build estático:** nenhuma chamada de API nova; `build:static` e `scan-static-secrets.mjs` passam com `0` erros. | P0 | CA01–CA06 |
| RNF03 | **Zero regressão e cobertura de testes:** `typecheck`, `lint` (`0` erros), `test` (incluindo testes unitários de todas as transições `memory_game` no motor) passam integralmente. | P0 | CA01–CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` — adicionar `"memory_game"` ao `GameDynamic` e ao `GameSessionSummarySchema`
- `apps/lousa-viva/src/lib/game-engine.ts` — novo `MemoryBoardState`, ações `MEMORY_FLIP_CARD` e `MEMORY_HIDE_CARDS`
- `apps/lousa-viva/src/components/LobbyClient.tsx` — novo card em `DYNAMIC_CARDS`
- `apps/lousa-viva/src/components/ArenaClient.tsx` — branch de renderização para `memory_game`
- `apps/lousa-viva/src/components/ResultsClient.tsx` — suporte a `memory_game` no pódio
- `apps/lousa-viva/src/lib/pedagogical-report.ts` — verificar que `analyzeThermometer` funciona com `memory_game`
- `apps/lousa-viva/src/app/globals.css` — animação de flip CSS 3D com `prefers-reduced-motion`

### Recursos necessários

- Nenhuma dependência externa nova; utiliza os mesmos baralhos (`GameDeck`) importados ou gerados pelo AulaPlay.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby de uma aula com ao menos 4 questões ativas, quando seleciona **"Jogo da Memória"**, então o card aparece entre as opções de dinâmica, o tabuleiro exibe o seletor de pares (4/6/8) e os controles de curingas e número de equipes > 2 ficam ocultos.
- [x] **CA02:** Dado que a partida de Jogo da Memória iniciou, quando `ArenaClient` renderiza o tabuleiro, então todos os cards aparecem com a face voltada para baixo em uma grade responsiva, suportando clique e toque em lousa e tablet sem overflow ou sobreposição.
- [x] **CA03:** Dado um tabuleiro com `N` pares, quando o jogador/equipe vira dois cards de `pairId` igual, então ambos permanecem com a face para cima (`isMatched = true`), a pontuação da equipe/turma é incrementada e o próximo clique já pode virar novos cards.
- [x] **CA04:** Dado um tabuleiro em andamento, quando o jogador/equipe vira dois cards de `pairId` diferente, então ambos ficam visíveis por `1,5s`, depois viram de volta, e a vez passa para a próxima equipe (modo equipes) sem permitir cliques durante a espera.
- [x] **CA05 (fim de jogo e resultado):** Dado que todos os pares foram encontrados (`matchedPairIds.length === N`), quando a partida transita para `FINISHED`, então `ResultsClient` exibe o pódio por equipe ordenado por pares encontrados/pontuação, o Termômetro Pedagógico BNCC e a exportação CSV funcionam sem erro.
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor seleciona `"Batalha de Equipes"`, `"Clássico"`, `"Desafio Coletivo"` ou `"Cabo de Guerra"`, quando conduz uma partida completa, então nenhum card de memória, estado `MemoryBoardState` ou lógica de flip aparece e o comportamento anterior de cada dinâmica permanece intacto.

## O que a atividade não inclui

- Cards com imagem (somente texto): motivo: questões com `imageUrl` já existem no baralho, mas renderizar imagens nos cards de memória aumenta a complexidade de layout e está fora do escopo desta entrega.
- Modo QR/PIN (alunos nos celulares jogando memória): motivo: o modo multi-dispositivo exigiria sincronização adicional via Firestore para o estado do tabuleiro; prioridade é a versão Zero-Celular na lousa.
- Tempo limite por rodada: motivo: o Jogo da Memória por natureza não tem penalidade de tempo; adicionar timer reduziria o espaço cognitivo necessário para a memorização.

### Considerado para o futuro (P2)

- Cards com imagem (pergunta ou resposta visual).
- Modo QR/PIN com cada aluno virando cards individualmente no celular.
- Timer opcional por rodada para aumentar a pressão em revisões rápidas.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | No modo **"Batalha de Equipes"** com Jogo da Memória, as equipes alternam a vez a cada par tentado (correto ou não) ou apenas a cada acerto? | PO / Dev | Não | Mantém a mesma equipe ao acertar o par; alterna apenas ao errar (regra clássica, conforme RF05). | 2026-12-22 |
| D02 | O card de **resposta** exibe o texto completo da alternativa correta ou apenas uma palavra-chave? Para pares conceituais longos pode cortar o texto. | PO / Design | Não | Exibe o texto completo da alternativa correta com `line-clamp-3`, `title` para leitura completa e `aria-label` acessível. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Geração do tabuleiro com N pares e embaralhamento | unit | CA01, CA03 | Chamar `START_GAME` com `dynamic = "memory_game"` e baralho de 6 questões; inspecionar `memoryBoard`. | `cards.length === 12`, cada `pairId` aparece exatamente 2 vezes, faces distribuídas em question/answer, nenhum card `isFlipped` ou `isMatched`. |
| CT02 | Virada de par correto incrementa pontuação e mantém cards abertos | unit | CA03 | Disparar `MEMORY_FLIP_CARD` para dois cards com mesmo `pairId`. | `isMatched === true` em ambos, `correctCount` da equipe incrementado, `matchedPairIds` contém o par. |
| CT03 | Virada de par errado mantém cards visíveis e passa a vez | unit | CA04 | Disparar `MEMORY_FLIP_CARD` para dois cards com `pairId` diferente; esperar `MEMORY_HIDE_CARDS`. | Após `MEMORY_HIDE_CARDS`, ambos têm `isFlipped === false`; `currentTeamIndex` avança para a próxima equipe. |
| CT04 | Fim de jogo ao completar todos os pares | unit | CA05 | Simular N acertos consecutivos até `matchedPairIds.length === N`. | `phase === "FINISHED"`, `buildGameSessionSummary` gera `dynamic: "memory_game"` válido pelo `GameSessionSummarySchema`. |
| CT05 | Não regressão das dinâmicas existentes | unit / build | CA06 | Executar `typecheck`, `lint`, `test`, `build:static`. | `0` erros em todos os comandos. |
| CT06 | Jogo completo na lousa (Lobby → tabuleiro → resultado) | manual | CA01–CA05 | Importar aula, escolher Jogo da Memória com 6 pares, jogar até descobrir todos os pares, conferir resultado. | Cards viram com animação, pares corretos ficam abertos, resultado exibe pódio e Termômetro BNCC. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/lib/game-engine.ts`
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
  - `packages/contracts/src/game.ts`
- Protótipo / mockup: N/A
- Discussões relacionadas: Proposta de novas features do AulaPlay em 2026-12-22.
- Referências de design: `SDD/DONE/2026-12-17_jogo-cabo-de-guerra.md` (padrão de nova dinâmica)
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
