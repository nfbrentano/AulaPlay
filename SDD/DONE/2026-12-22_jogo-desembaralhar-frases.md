# [FEAT] Dinâmica "Desembaralhar Frases" (Unjumble com Ordenação de Palavras)

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar a dinâmica **"Desembaralhar Frases"** (`unjumble`) ao Lobby e Arena do AulaPlay, inspirada diretamente no template *Unjumble* do Wordwall (como a atividade de referência *"Present Continuous - Questions"*, onde o aluno ordena blocos como `Are / you / watching / TV?`). Na lousa, cada questão exibe uma pista opcional (ou contexto da pergunta) e um conjunto de blocos de palavras embaralhadas para os alunos/equipes clicarem na ordem sintática correta até formar a frase completa.
- **Problema e evidência:** Questões de ordem de palavras e estrutura sintática (ex.: formação de perguntas em inglês no *Present Continuous*, estrutura de orações em português, ordem cronológica de processos ou fórmulas) não podem ser praticadas de forma autêntica com múltipla escolha (`A/B/C/D`), pois o aluno apenas reconhece a frase pronta em vez de construí-la palavra por palavra.
- **Impacto de não fazer:** Professores de idiomas (como no link de referência do Wordwall) e de Língua Portuguesa continuam dependentes do Wordwall para exercícios de ordenação de palavras (*Unjumble*), fora do fluxo unificado do AulaPlay e sem dados no Termômetro BNCC.
- **Para quem é destinado:** Professores de línguas estrangeiras, Língua Portuguesa e demais áreas que trabalham construção de frases ou sequências ordenadas na lousa digital ou tablet.
- **História de usuário:** Como professor ensinando estrutura de perguntas (como *Present Continuous - Questions*), quero usar a dinâmica **Desembaralhar Frases** no AulaPlay para que os alunos cliquem nas palavras embaralhadas na ordem certa e formem a frase completa na lousa.
- **Como saberemos que deu certo:** O card **Desembaralhar Frases** aparece no Lobby; frases com `3` a `14` palavras são divididas em tokens únicos embaralhados; cliques montam a frase respeitando palavras repetidas; `typecheck`, `lint`, `test` e `build:static` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Contrato e estado do motor (`packages/contracts/src/game.ts` + `game-engine.ts`):** adicionar `"unjumble"` ao `GameDynamicSchema` e a `GameDynamic`. Adicionar `unjumbleState: { targetSentence: string; tokens: Array<{ tokenId: string; text: string; used: boolean }>; placedTokenIds: string[]; attempts: number; lastError: boolean } | null` ao `MatchState`. | P0 | CA01, CA02, CA06 |
| RF02 | **Tokenização inteligente da frase-alvo (`game-engine.ts`):** extrair a frase-alvo do texto da `correctOptionId` (ou campo opcional `targetSentence` quando houver no baralho; caso a questão tenha resposta de 1 só palavra, usar fallback seguro ou indicar no Lobby quais questões têm `< 2` palavras). Dividir em tokens por espaço preservando pontuação final anexa ou separada de forma consistente, atribuindo `tokenId` único (para lidar com palavras repetidas como `"is"` ou `"the"`) e embaralhando de modo garantidamente distinto da ordem original quando houver `>= 2` tokens distintos. | P0 | CA01, CA02, CA04 |
| RF03 | **Card no Lobby (`LobbyClient.tsx`):** incluir **"Desembaralhar Frases"** em `DYNAMIC_CARDS`, permitindo configurar `1..6` equipes, modo por turnos, timer por questão e toggle **"Verificação imediata ao completar todos os blocos"** (ativado por padrão; se desativado, exibe botão **"Verificar Frase"**). Ocultar curingas `50/50`. | P0 | CA01 |
| RF04 | **Arena interativa de Unjumble (`ArenaClient.tsx` + `UnjumbleBoard.tsx`):** exibir: (a) pista/enunciado contextual (`prompt`, ocultando texto se coincidir literalmente com a frase-alvo para não dar cola); (b) **zona de montagem da frase** onde os blocos selecionados aparecem alinhados em sequência (clicar em um bloco montado devolve-o ao banco); (c) **banco de blocos embaralhados** com botões táteis (`>= 44px`); e (d) ações **"↺ Limpar"** e **"✓ Verificar"** (além de botão opcional **"Dica: próxima palavra"**). | P0 | CA02, CA03 |
| RF05 | **Validação, feedback e relatório BNCC (`game-engine.ts` + `ResultsClient.tsx`):** ao verificar (`UNJUMBLE_CHECK`), comparar a sequência de textos dos `placedTokenIds` com a sequência original: se exata, soma pontos da equipe ativa, reproduz som positivo, registra acerto em `QuestionOutcomeRecord` e transita para `REVEAL_ANSWER`; se errada, marca `lastError = true`, reproduz `playTeamErrorSound` e permite reorganizar antes do fim do timer. Ao concluir o baralho, exibe pódio, Termômetro BNCC e rótulo `"Desembaralhar Frases"` em `HistoryClient.tsx`. | P0 | CA03, CA04, CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Responsividade e Touch:** blocos de palavras com `min-height >= 44px` e `flex-wrap` limpo sem cortar palavras em lousas `16:9` ou tablets `768px+`; contraste WCAG AA nos temas claro e escuro; animações respeitam `prefers-reduced-motion`. | P0 | CA02 |
| RNF02 | **Controle de palavras duplicadas:** uso estrito de `tokenId` único por ocorrência na frase (ex.: `"Is she eating what he is eating?"` mantém ambos os tokens `"is"`/`"eating"` independentes). | P0 | CA03 |
| RNF03 | **100% offline-first e build estático:** zero chamadas externas; `build:static`, `scan-static-secrets.mjs`, `typecheck`, `lint` (`0` erros) e `test` passam integralmente. | P0 | CA01–CA06 |

### Dependências técnicas

- `packages/contracts/src/game.ts` — adicionar `"unjumble"` ao `GameDynamicSchema`
- `apps/lousa-viva/src/lib/game-engine.ts` — `unjumbleState`, ações `UNJUMBLE_PICK_TOKEN`, `UNJUMBLE_REMOVE_TOKEN`, `UNJUMBLE_CLEAR`, `UNJUMBLE_CHECK`
- `apps/lousa-viva/src/components/UnjumbleBoard.tsx` (novo componente) — zona de montagem + banco de palavras
- `apps/lousa-viva/src/components/LobbyClient.tsx` — novo card em `DYNAMIC_CARDS` e aviso para questões de palavra única
- `apps/lousa-viva/src/components/ArenaClient.tsx` — renderização do `UnjumbleBoard`
- `apps/lousa-viva/src/components/ResultsClient.tsx` e `HistoryClient.tsx` — suporte a `"unjumble"`

### Recursos necessários

- Nenhuma dependência externa; utiliza os baralhos do AulaPlay (e compatível com frases importadas ou geradas por IA).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby com um baralho de frases (ex.: perguntas de *Present Continuous*), quando seleciona **"Desembaralhar Frases"**, então o card fica ativo, oculta curinga `50/50` e alerta discretamente caso alguma questão tenha menos de `2` palavras.
- [x] **CA02:** Dado que a partida `unjumble` iniciou com a frase `"Are you watching TV?"`, quando a Arena renderiza a questão, então os `4` blocos (`"Are"`, `"you"`, `"watching"`, `"TV?"`) aparecem embaralhados no banco de palavras em ordem distinta da frase correta.
- [x] **CA03 (montagem e devolução de palavras):** Dado o banco de palavras embaralhado, quando o aluno/equipe clica nos blocos na ordem `"Are"` → `"you"` → `"watching"` → `"TV?"` (podendo remover e recolocar blocos antes de validar), então os blocos aparecem na zona de montagem e, ao completar corretamente, a pontuação é somada e a fase avança para `REVEAL_ANSWER`.
- [x] **CA04 (caso-limite — ordem errada, palavras repetidas e timeout):** Dado uma frase com palavras repetidas ou uma tentativa em ordem incorreta, quando a verificação ocorre, então a ordem errada sinaliza erro sem travar permitindo corrigir (inclusive devolvendo tokens específicos por `tokenId`); e se o timer zerar (`TICK_TIMER`), revela a frase correta sem pontuar.
- [x] **CA05 (fim de jogo e BNCC):** Dado que todas as frases do baralho foram concluídas, quando transita para `FINISHED`, então `ResultsClient` exibe pódio, Termômetro Pedagógico BNCC e exportação CSV corretamente.
- [x] **CA06 (caso negativo / não regressão):** Dado que o professor seleciona qualquer dinâmica existente (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `memory_game`), quando conduz uma partida, então nenhuma zona de montagem de palavras aparece e o comportamento anterior segue intacto.

## O que a atividade não inclui

- Modo QR/PIN no celular para Desembaralhar Frases nesta entrega: motivo: escopo prioriza a dinâmica presencial na lousa; adaptação mobile para `StudentControllerClient` fica para P2.
- Aceitação automática de múltiplas variações gramaticais equivalentes sem cadastro prévio (ex.: `"Are you and Ana..."` vs `"Are Ana and you..."`): motivo: exigiria parser sintático complexo; a comparação segue a frase-alvo canônica do baralho.

### Considerado para o futuro (P2)

- Adaptação do Unjumble para dispositivos dos alunos via QR/PIN (`/j/<pin>`).
- Drag-and-drop opcional para reordenar blocos já posicionados na zona de montagem.
- Prompt dedicado na IA de ingestão/extensão para gerar baralhos específicos de *Unjumble* a partir de textos ou slides de idiomas.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Se a pergunta original do baralho já contiver a resposta no `prompt` ou for do formato `"Qual a forma interrogativa de 'You are watching TV'?"`, o `prompt` deve sempre aparecer como pista acima dos blocos? Sim, exibir `prompt` como pista (ocultando apenas se for idêntico à frase-alvo). | PO / Design | Não | Confirmado: exibir `prompt` como pista acima dos blocos e ocultar apenas se for idêntico à frase-alvo (case-insensitive). Também definido: blocos em MAIÚSCULAS com comparação em maiúsculas, erro mantém blocos montados para edição pontual, e Dica opcional com toggle no Lobby (-100 pts por dica). | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Tokenização e embaralhamento com palavras repetidas | unit | CA02, CA04 | Inicializar `unjumble` com `"Is he reading what he is writing?"`. | Gera `7` tokens com `tokenId` únicos; duas ocorrências de `"he"` e `"is"` distintas; ordem inicial diferente da original. |
| CT02 | Seleção, devolução e limpeza de tokens | unit | CA03 | Selecionar 3 tokens, remover o 2º token da zona de montagem e acionar `UNJUMBLE_CLEAR`. | Remoção devolve exatamente o `tokenId` clicado; `UNJUMBLE_CLEAR` restaura todos os tokens como `used: false`. |
| CT03 | Validação correta, errada e timeout | unit | CA03, CA04 | Submeter ordem errada, validar erro; corrigir para ordem exata e validar pontuação; testar também `TICK_TIMER` zerando. | Ordem errada marca `lastError: true` em `QUESTION_ACTIVE`; ordem correta vai para `REVEAL_ANSWER` com pontos; timeout revela gabarito sem pontos. |
| CT04 | Conclusão do baralho e contrato Zod | unit | CA05 | Concluir todas as frases e gerar resumo via `buildGameSessionSummary`. | `phase === "FINISHED"` e `GameSessionSummarySchema.parse` valida `dynamic: "unjumble"`. |
| CT05 | Não regressão e build estático | unit / build | CA06 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos os comandos. |
| CT06 | Atividade completa na lousa (*Present Continuous Questions*) | manual | CA01–CA05 | Criar baralho com perguntas como `"Are you watching TV?"`, selecionar **Desembaralhar Frases**, montar frases tocando nos blocos e conferir resultado final. | Blocos respondem ao toque, erro permite ajustar e Termômetro BNCC registra corretamente. |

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
