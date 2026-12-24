# [FIX] Pergunta sem resposta não é pergunta errada

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-24
> **Nota:** conferida por testes e, na tela de resultados, no navegador local sem Firebase. Histórico e Dashboard foram conferidos só por testes, porque exigem login. **Publicada em 2026-12-24 pelo PR 13.**

## Detalhes da Atividade

- **O que precisa ser feito:** Separar, nos relatórios, o que a turma errou do que ninguém respondeu.
- **Problema e evidência:** Pergunta com 0 respostas é gravada como 0% de acerto (`apps/lousa-viva/src/lib/game-engine.ts`, cálculo de `accuracyPercent`). Ela vira "Ponto de Atenção" e entra nas médias por BNCC. Em um jogo local encerrado sem marcar respostas, a tela mostrou "0% de acerto", "0/0" e quatro equipes em "1º Lugar" com 0 pontos.
- **Impacto de não fazer:** O professor pode retomar em sala um conteúdo que nem foi avaliado, e o Histórico e o Dashboard ficam com médias mais baixas que a realidade.
- **Para quem é destinado:** Professor que usa resultados, Histórico e Dashboard para decidir o que revisar.
- **História de usuário:** Como professor, quero ver só o que foi de fato respondido, para confiar no que o relatório manda revisar.
- **Como saberemos que deu certo:** 0 perguntas sem resposta em Pontos de Atenção, quiz de reforço e médias por BNCC.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Perguntas sem resposta ficam fora de Pontos de Atenção e do quiz de reforço | P0 | CA01, CA04 |
| RF02 | Médias por BNCC (resultados, Histórico, Dashboard) consideram só perguntas respondidas | P0 | CA02, CA05 |
| RF03 | Onde hoje aparece 0% sem respostas, mostrar "Sem respostas"; no CSV, taxa vazia | P0 | CA03 |
| RF04 | Com todas as equipes em 0 ponto, não anunciar 1º lugar | P1 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Partidas já salvas passam a ser lidas corretamente, sem migração de dados | P0 | CA05 |
| RNF02 | Textos novos em pt-BR e en-US | P0 | CA03 |

### Dependências técnicas

- `lib/pedagogical-report.ts` (pontos de atenção e agregações), `ResultsClient.tsx`, `HistoryClient.tsx`, `DashboardClient.tsx`

### Recursos necessários

- N/A: só código do repositório

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que uma pergunta teve 0 respostas, quando abro os resultados, então ela não aparece em Pontos de Atenção.
- [x] **CA02:** Dado que um código BNCC tem uma pergunta com 100% e outra sem respostas, quando vejo a média, então ela é 100%.
- [x] **CA03:** Dado que ninguém respondeu nada, quando abro os resultados, então a taxa geral mostra "Sem respostas" e não "0%".
- [x] **CA04:** Dado que só há perguntas sem resposta, quando abro os resultados, então não há botão de quiz de reforço nem mensagem de "tudo dominado".
- [x] **CA05:** Dado uma partida antiga salva com perguntas 0/0, quando abro Histórico e Dashboard, então elas não puxam a média para baixo. _(conferido por teste da agregação, não na tela)_
- [x] **CA06:** Dado que todas as equipes têm 0 ponto, quando abro o pódio, então nenhuma aparece como "1º Lugar".
- [x] **CA07:** Dado que a turma respondeu e errou tudo, quando abro os resultados, então a taxa continua 0% e a pergunta continua em Pontos de Atenção.

## O que a atividade não inclui

- Mudar a forma de pontuar os jogos: motivo: o problema é só de leitura dos dados
- Apagar ou reescrever partidas antigas: motivo: a leitura correta já resolve

### Considerado para o futuro (P2)

- Mostrar quantos alunos ou equipes responderam cada pergunta

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Sem respostas em nenhuma pergunta, a partida deve aparecer no Histórico? | PO | Não | Sim: continua no Histórico, marcada como "Sem respostas" (decisão adotada na implementação) | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Pergunta 0/0 fora da atenção | unit | CA01 | Gerar análise com 1 pergunta 0/0 | Lista vazia |
| CT02 | Média ignora 0/0 | unit | CA02, CA05 | Agregar 100% + 0/0 no mesmo BNCC | 100% |
| CT03 | Partida sem respostas | unit | CA03, CA04 | Encerrar sem marcar nada | "Sem respostas", sem reforço |
| CT04 | Pódio zerado | unit | CA06 | 4 equipes com 0 ponto | Sem 1º lugar |
| CT05 | Erro real continua contando | unit | CA07 | Pergunta 0 de 4 | 0% e em atenção |

## URL Complementar

- **Documentação técnica:** `apps/lousa-viva/src/lib/pedagogical-report.ts`
- **Protótipo / mockup:** N/A
- **Discussões relacionadas:** Revisão de UI/UX no navegador local em 2026-12-23
- **Referências de design:** N/A
- **Requisitos originais:** Pedido de sugestões de melhoria de UI/UX
- **Issue / PR relacionado:** N/A até abrir o PR
