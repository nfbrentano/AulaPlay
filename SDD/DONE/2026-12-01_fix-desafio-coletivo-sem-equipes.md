# [FIX] Modo Desafio Coletivo (Turma Toda) sem Exibição de Equipes

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-01 · **Atualizada em:** 2026-12-01

## Detalhes da Atividade

- **O que precisa ser feito:** Remover completamente qualquer configuração, selo, atalho textual, placar intermediário e pódio de equipes quando o professor seleciona a dinâmica cooperativa **"Desafio Coletivo"** (`collective_challenge`, dedicada à turma toda).
- **Problema e evidência:** Ao selecionar a dinâmica dedicada à turma toda (`collective_challenge`), a barra superior de seleção de equipes na Arena desaparece, porém: (1) o Lobby continua exibindo o card de configuração `Equipes (4)` com nomes e cores de times; (2) ao clicar em uma alternativa na Arena, a opção exibe o selo colorido do time padrão (`Azul`) e o rodapé instrui `marcar para Equipe Azul`; (3) entre uma questão e outra, o jogo entra na tela `Placar Parcial` listando todas as 4 equipes (`Equipe Azul`, `Equipe Verde`, `Equipe Amarela`, `Equipe Vermelha`); e (4) a tela final exibe `Pódio da Turma` com ranking das equipes.
- **Impacto de não fazer:** Confusão imediata em sala de aula: o professor escolhe jogar com a turma inteira sem divisão em times, não consegue trocar de equipe e mesmo assim vê selos de equipe na resposta marcada e placares/pódios com todas as equipes zeradas.
- **Para quem é destinado:** Professores e turmas que utilizam a Lousa Viva no modo cooperativo de turma inteira (`Desafio Coletivo`).
- **História de usuário:** Como professor conduzindo uma revisão cooperativa com a turma toda, quero que o modo Desafio Coletivo exiba apenas a resposta e o progresso coletivo da turma sem citar equipes em nenhuma tela, para que a experiência seja 100% coerente com uma dinâmica sem times.
- **Como saberemos que deu certo:** Em uma partida completa configurada como `Desafio Coletivo` (Lobby -> Arena -> Resultados), `0` nomes, seletores, selos, placares parciais ou pódios de equipes são exibidos, e `100%` dos testes unitários do motor de jogo e do relatório pedagógico passam sem erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | No Lobby (`LobbyClient`), quando `dynamic === "collective_challenge"`, ocultar a configuração de quantidade/nomes/cores de equipes e exibir um painel informativo do modo cooperativo de turma toda (meta coletiva de 80% de acertos), além de ajustar o rótulo do modo na lousa para refletir a turma. | P0 | CA01 |
| RF02 | No motor de jogo (`game-engine`), quando `dynamic === "collective_challenge"`, garantir que `SELECT_TEAM_OPTION` registre exclusivamente uma única resposta coletiva por questão (substituindo seleções anteriores) e limpar seleções pendentes ao trocar de dinâmica no Lobby. | P0 | CA02, CA06 |
| RF03 | Na Arena (`ArenaClient`), quando `dynamic === "collective_challenge"`, exibir o selo `"Resposta da Turma"` (sem cor/nome de equipe) na alternativa escolhida e atualizar textos de atalho e botões de avanço para vocabulário coletivo (`marcar resposta da turma`, `Próxima Questão (→)` e `Ver Resultado da Turma (→)`). | P0 | CA02 |
| RF04 | No motor de jogo (`game-engine`) e na Arena (`ArenaClient`), pular a fase intermediária de `Placar Parcial` por equipes ao avançar de `REVEAL_ANSWER` no modo `collective_challenge`, indo direto para a próxima questão ativa (ou `FINISHED` na última), mantendo fallback visual coletivo sem equipes caso o estado `SCOREBOARD` seja hidratado do armazenamento local. | P0 | CA03, CA05 |
| RF05 | Na geração do resumo (`buildGameSessionSummary`), análise pedagógica (`analyzeThermometer`) e tela de resultados (`ResultsClient`), omitir `teamRankings` e `podium` de equipes quando `dynamic === "collective_challenge"`, apresentando no lugar o card `"Desempenho Coletivo da Turma"` com barra de progresso semântica (`<progress>`), percentual geral e status da meta de 80%. | P0 | CA04, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Manter compatibilidade integral com o schema Zod `GameSessionSummarySchema` (`@lousa-viva/contracts`) sem quebrar os modos competitivos (`team_battle` e `classic`). | P0 | CA04, CA06 |
| RNF02 | Seguir padrões modernos de acessibilidade web (elemento nativo `<progress>` com `aria-label` e estilização cross-browser separada `-webkit-`/`-moz-`, `aria-pressed` em botões de estado e cabeçalhos semânticos). | P1 | CA04 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/game-engine.ts`
- `apps/lousa-viva/src/lib/pedagogical-report.ts`
- `apps/lousa-viva/src/components/LobbyClient.tsx`
- `apps/lousa-viva/src/components/ArenaClient.tsx`
- `apps/lousa-viva/src/components/ResultsClient.tsx`
- `apps/lousa-viva/src/app/globals.css`

### Recursos necessários

- Ambiente Node.js local com suíte Vitest e TypeScript do pacote `apps/lousa-viva`.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby de uma sessão, quando seleciona a dinâmica `"Desafio Coletivo"`, então o painel lateral de equipes (`2..6`, cores e nomes `Equipe Azul` etc.) deixa de aparecer e dá lugar ao resumo do modo cooperativo da turma toda (meta de 80%).
- [x] **CA02:** Dado que uma partida em `"Desafio Coletivo"` está em `QUESTION_ACTIVE`, quando o professor seleciona uma alternativa (por clique ou teclas `1–4`), então apenas uma única alternativa fica marcada com o selo `"Resposta da Turma"`, nenhum nome ou cor de equipe é exibido na opção e o rodapé instrui `marcar resposta da turma`.
- [x] **CA03:** Dado que o gabarito foi revelado (`REVEAL_ANSWER`) em uma questão não final no modo `"Desafio Coletivo"`, quando o professor clica em `"Próxima Questão (→)"` ou pressiona `ArrowRight`, então o jogo avança diretamente para a próxima questão ativa sem exibir `Placar Parcial` de equipes.
- [x] **CA04:** Dado que a última questão de uma partida em `"Desafio Coletivo"` é concluída, quando o resumo é gerado e aberto em `/results/[sessionId]`, então `summary.teamRankings` fica ausente (`undefined`), `analysis.podium` fica vazio (`[]`), e a tela exibe `"Desempenho Coletivo da Turma"` com progresso em direção à meta de 80% sem listar equipes.
- [x] **CA05:** Dado um estado persistido anteriormente em `SCOREBOARD` com `dynamic === "collective_challenge"` (caso-limite de recarregamento), quando a `ArenaClient` renderiza esse estado, então ela exibe o progresso coletivo da turma e nunca renderiza cartões de equipes.
- [x] **CA06:** Dado que o professor seleciona `"Batalha de Equipes"` ou `"Clássico / Relâmpago"`, quando joga uma partida normal, então a seleção de equipes, os selos por equipe, o `Placar Parcial` intermediário e o `Pódio da Turma` continuam funcionando normalmente sem regressão (caso negativo de escopo).

## O que a atividade não inclui

- Alteração do modo multiplayer em tempo real (`QR Code Ao Vivo` / `QrLiveArenaClient`): motivo: nesse modo os alunos respondem individualmente pelo celular com apelidos próprios, não por equipes fixas da lousa.
- Criação de novas metas percentuais customizáveis pelo professor (ex.: escolher 60%, 75%, 90%): motivo: fora do escopo desta correção; a meta cooperativa oficial definida na especificação do produto é 80%.

### Considerado para o futuro (P2)

- Permitir que o professor ajuste o percentual da meta coletiva no Lobby antes de iniciar a partida cooperativa.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | N/A — Comportamento esperado confirmado diretamente pelo relato do usuário ("quando é turma toda não aparecer time"). | PO / Usuário | Não | Ocultar equipes em todas as etapas do Desafio Coletivo. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Seleção única da turma e avanço direto sem placar de equipes no `gameReducer` | unit | CA02, CA03, CA04 | Iniciar sessão com `SET_DYNAMIC` = `collective_challenge`, marcar opções em Q1, revelar gabarito, disparar `ADVANCE_STEP`, responder Q2 e gerar `buildGameSessionSummary`. | Apenas 1 resposta coletiva contabilizada por questão; `ADVANCE_STEP` vai direto de `REVEAL_ANSWER` para `QUESTION_ACTIVE` (Q2) sem passar por `SCOREBOARD`; `summary.teamRankings` é `undefined` e `summary.totalParticipants` é `1`. |
| CT02 | Relatório pedagógico sem pódio nem conquistas de equipes no Desafio Coletivo | unit | CA04, CA05 | Executar `analyzeThermometer` com `dynamic: "collective_challenge"` (com 80%+ e <80%, inclusive passando `teamRankings` legado). | `analysis.podium` retorna `[]`, conquista `shared_podium` não é emitida, e conquista `collective_goal` é emitida quando acurácia >= 80%. |
| CT03 | Preservação do fluxo competitivo em `team_battle` e `classic` | unit | CA06 | Executar suíte completa de testes existentes (`game-engine.test.ts` e `pedagogical-report.test.ts`). | Placar parcial, curingas e pódio de equipes permanecem intactos nos modos competitivos. |
| CT04 | Verificação visual no Lobby, Arena e Resultados em modo Desafio Coletivo | manual | CA01, CA02, CA03, CA04 | Em `http://localhost:3000`, abrir aula demo, escolher `Desafio Coletivo`, iniciar jogo, marcar alternativa, avançar questões até resultados. | Nenhuma equipe aparece no Lobby, nos botões de alternativa, entre questões ou na tela final. |

## URL Complementar

- Documentação técnica: `docs/specs/02-lousa-viva-spec.md`
- Protótipo / mockup: N/A (interface existente da Lousa Viva)
- Discussões relacionadas: Solicitação direta na sessão atual de validação local
- Referências de design: `apps/lousa-viva/src/app/globals.css`
- Requisitos originais: `SDD/DONE/` (histórico de especificações da Lousa Viva)
- Issue / PR relacionado: N/A (repositório local sem tracker externo vinculado)
