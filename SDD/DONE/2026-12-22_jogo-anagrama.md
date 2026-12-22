# [FEAT] Dinâmica "Anagrama" (Formar Palavras com Letras Embaralhadas)

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar a dinâmica **"Anagrama"** (`anagram`) ao Lobby e Arena do AulaPlay, inspirada no template *Anagram* (Wordwall). A partir de cada questão do baralho, o enunciado (`prompt`) funciona como pista e o texto da resposta correta é embaralhado em blocos de letras clicáveis na lousa. Os alunos/equipes clicam nas letras (ou digitam no teclado) na ordem correta para reconstruir a palavra ou termo-chave antes do fim do tempo.
- **Problema e evidência:** Todas as dinâmicas de quiz do AulaPlay exibem alternativas prontas (`A/B/C/D`), permitindo acerto por eliminação ou chute sem exigir que o aluno lembre a grafia correta do vocabulário ou conceito (muito usado em aulas de Inglês, Português, Ciências e termos históricos, como mostrado no modal *Switch template* do Wordwall).
- **Impacto de não fazer:** Professores de idiomas e alfabetização/vocabulário continuam usando o template *Anagram* no Wordwall fora do AulaPlay, sem aproveitar o mesmo baralho já criado pela IA e sem registrar acertos no Termômetro BNCC.
- **Para quem é destinado:** Professores de línguas, alfabetização e disciplinas conceituais usando o AulaPlay na lousa digital ou tablet.
- **História de usuário:** Como professor na lousa, quero transformar meu baralho no jogo **Anagrama** para que os alunos desembaralhem as letras da resposta correta a partir da pista, praticando vocabulário e ortografia de forma lúdica.
- **Como saberemos que deu certo:** O card **Anagrama** aparece no Lobby; as letras de cada palavra são embaralhadas de forma diferente da ordem original; clicar/tocar ou digitar preenche os espaços da resposta e valida corretamente; `typecheck`, `lint`, `test` e `build:static` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Contrato e estado do motor (`packages/contracts/src/game.ts` + `game-engine.ts`):** adicionar `"anagram"` ao `GameDynamicSchema` e a `GameDynamic`. Adicionar `anagramState: { targetText: string; tiles: Array<{ tileId: string; char: string; used: boolean }>; placedTileIds: string[]; hintsUsed: number; attempts: number } | null` ao `MatchState`. | P0 | CA01, CA02, CA06 |
| RF02 | **Extração e normalização da palavra-alvo (`game-engine.ts`):** para cada questão ativa, utilizar o texto da `correctOptionId` (ou campo opcional `targetAnswer` quando definido no baralho). Preservar espaços entre palavras como separadores visuais fixos nos slots de resposta e embaralhar apenas os caracteres alfanuméricos, garantindo que o embaralhamento nunca coincida com a palavra original (para termos com `>= 2` letras distintas). Filtrar/avisar no Lobby se alguma questão possuir resposta excessivamente longa (`> 28` caracteres) para o formato de anagrama. | P0 | CA01, CA02, CA04 |
| RF03 | **Card no Lobby (`LobbyClient.tsx`):** incluir **"Anagrama"** em `DYNAMIC_CARDS`, permitindo configurar `1..6` equipes, timer por questão e toggle **"Permitir botão Dica (revela 1ª letra livre)"**. Ocultar curingas `50/50` incompatíveis com letras. | P0 | CA01 |
| RF04 | **Arena interativa de Anagrama (`ArenaClient.tsx` + `AnagramBoard.tsx`):** exibir: (a) pista (`prompt`); (b) fileira de espaços vazios (com separador visual entre palavras, se houver); (c) teclado/grade de blocos de letras embaralhadas clicáveis (`>= 44px`). Suportar clique para colocar letra, clique no slot preenchido (ou `Backspace`) para devolver letra, botão **"Limpar"**, botão **"Dica"** (coloca a próxima letra correta com pequena penalidade opcional de pontos) e entrada via teclado físico (`A–Z` / acentuadas, `Backspace`, `Enter`). | P0 | CA02, CA03 |
| RF05 | **Validação, pontuação e fim de jogo (`game-engine.ts` + `ResultsClient.tsx`):** ao completar todos os slots (ação `ANAGRAM_SUBMIT` ou validação automática ao preencher o último slot), comparar normalizando maiúsculas/minúsculas: se correto, pontua a equipe ativa, registra acerto em `QuestionOutcomeRecord` e vai para `REVEAL_ANSWER`; se incorreto, sinaliza erro visual/sonoro (`playTeamErrorSound`) mantendo ou devolvendo as letras erradas para nova tentativa até o tempo acabar. Ao fim das questões, exibe pódio, Termômetro BNCC e rótulo `"Anagrama"` em `HistoryClient.tsx`. | P0 | CA03, CA04, CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Acessibilidade e Touch:** blocos de letras com tamanho mínimo `44×44px`, fonte legível de alto contraste (WCAG AA nos temas claro e escuro) e suporte completo a mouse, touch na lousa e teclado físico. | P0 | CA02, CA03 |
| RNF02 | **Tratamento de letras repetidas:** controle por `tileId` único (nunca por valor do caractere), garantindo que palavras com letras repetidas (ex.: `BANANA`, `RUNNING`) funcionem sem travar nem duplicar letras. | P0 | CA03, CA04 |
| RNF03 | **100% offline-first e build estático:** zero chamadas externas; `build:static`, `scan-static-secrets.mjs`, `typecheck`, `lint` (`0` erros) e `test` passam integralmente. | P0 | CA01–CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` — adicionar `"anagram"` ao `GameDynamicSchema`
- `apps/lousa-viva/src/lib/game-engine.ts` — `anagramState`, ações `ANAGRAM_PICK_TILE`, `ANAGRAM_REMOVE_TILE`, `ANAGRAM_CLEAR`, `ANAGRAM_HINT`, `ANAGRAM_CHECK`
- `apps/lousa-viva/src/components/AnagramBoard.tsx` (novo componente) — slots + blocos de letras interativos
- `apps/lousa-viva/src/components/LobbyClient.tsx` — novo card em `DYNAMIC_CARDS` e alerta caso haja respostas muito longas
- `apps/lousa-viva/src/components/ArenaClient.tsx` — renderização do `AnagramBoard` quando `dynamic === "anagram"`
- `apps/lousa-viva/src/components/ResultsClient.tsx` e `HistoryClient.tsx` — suporte a `"anagram"`

### Recursos necessários

- Nenhuma dependência externa; reutiliza os baralhos do AulaPlay.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby de uma aula, quando seleciona **"Anagrama"**, então o card é ativado, os controles incompatíveis de `50/50` ficam ocultos e o sistema informa caso alguma questão tenha resposta longa demais para anagrama.
- [x] **CA02:** Dado que a partida `anagram` iniciou com resposta `"PLAYING"`, quando a Arena exibe a questão, então mostra a pista (`prompt`), `7` espaços vazios e `7` blocos de letras embaralhados em ordem diferente de `"PLAYING"`.
- [x] **CA03 (letras repetidas e remoção):** Dado uma palavra com letras repetidas (ex.: `"RUNNING"`), quando o aluno/equipe clica nos blocos de letras na ordem correta (ou devolve uma letra clicando no slot e recoloca outra), então apenas os blocos específicos selecionados (`tileId`) mudam para `used = true` e ao completar a palavra correta a pontuação é creditada e transita para `REVEAL_ANSWER`.
- [x] **CA04 (caso-limite — tentativa errada, Dica e timeout):** Dado que o aluno monta ordem incorreta ou aciona o botão **"Dica"**, então o erro permite corrigir antes de acabar o timer (sem crash), a Dica preenche a próxima posição correta travando a letra correspondente, e se o timer zerar (`TICK_TIMER`), revela a resposta correta sem pontuar.
- [x] **CA05 (fim de jogo e BNCC):** Dado que todas as questões do baralho foram concluídas, quando a partida transita para `FINISHED`, então `ResultsClient` exibe pódio, Termômetro Pedagógico BNCC e exportação CSV corretamente.
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor seleciona qualquer dinâmica de múltipla escolha (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`), quando joga uma partida, então nenhum bloco de letras de anagrama aparece e o fluxo anterior permanece intacto.

## O que a atividade não inclui

- Drag-and-drop obrigatório com ponteiro para reordenar letras: motivo: clique/toque direto + devolução por toque funciona de forma muito mais confiável em lousas digitais e telas touch escolares.
- Modo individual no celular via QR/PIN para Anagrama nesta entrega: motivo: escopo focado na lousa presencial; versão QR/PIN entra em P2.

### Considerado para o futuro (P2)

- Suporte a modo Anagrama via QR/PIN no celular (`StudentControllerClient`).
- Opção de "Anagrama em Blocos de Sílabas" para alfabetização.
- Gerador automático de baralho otimizado para Anagrama via IA (`quiz-extractor` / `client-ingest`).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Como tratar acentos gráficos em palavras em Português/Espanhol no teclado físico (ex.: digitar `A` deve casar com `Á` ou exigir o bloco clicado)? Sugestão: comparação case-insensitive mantendo os blocos originais para clique e normalizando acento apenas no atalho de teclado físico. | Dev / PO | Não | Adotado: blocos originais mantêm acentos gráficos (case-insensitive na validação); teclado físico tenta correspondência exata e faz fallback via `normalizeAnagramCharForKey` (NFD sem diacríticos). | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Embaralhamento e preservação de letras repetidas | unit | CA02, CA03 | Inicializar anagrama com `"RUNNING"`; verificar `tiles.length === 7`, contagem de `'N'` === 2 e ordem diferente de `"RUNNING"`. | `tiles` contém exatamente as 7 letras com `tileId` únicos e embaralhados. |
| CT02 | Seleção, devolução e limpeza de letras | unit | CA03 | Clicar 3 `tileId`, remover o 2º slot e depois acionar `ANAGRAM_CLEAR`. | Remoção libera apenas o `tileId` correspondente; `ANAGRAM_CLEAR` reseta `placedTileIds` e `used: false` em todos os blocos. |
| CT03 | Validação de acerto, erro e botão Dica | unit | CA03, CA04 | Submeter ordem errada, depois acionar `ANAGRAM_HINT` e completar com a ordem correta. | Ordem errada mantém `QUESTION_ACTIVE` com feedback de erro; Dica coloca letra certa no próximo slot; ordem correta vai para `REVEAL_ANSWER` e soma pontos. |
| CT04 | Timeout e conclusão do baralho | unit | CA04, CA05 | Zerar `TICK_TIMER` em 1 questão e concluir todas as restantes. | Timeout revela resposta sem pontos; ao concluir última questão, `phase === "FINISHED"` e `GameSessionSummarySchema` valida. |
| CT05 | Não regressão e build estático | unit / build | CA06 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos os comandos. |
| CT06 | Partida na lousa | manual | CA01–CA05 | Importar baralho de vocabulário, selecionar Anagrama, usar toque na tela e teclado físico para montar palavras com letras repetidas e acentos. | Letras respondem rápido, animações funcionam e resultados exibem Termômetro BNCC. |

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
