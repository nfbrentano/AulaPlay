# [FEAT] Respostas curtas com IA para o jogo Anagrama

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-26 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26 na `main` (PR #51, `c1fa905`): `anagram-short-answer.test.ts`, `game-engine.test.ts`, `deck-translation.test.ts`, `form-and-dialog.test.ts`, `i18n.test.ts`, `page-structure.test.ts`, `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Conferência visual do aviso no lobby e teste real com chave de IA ativa (`CA01`, `CA02` / `CT03`) ficaram diferidos para `SDD/2026-12-25_chore-validacao-manual-das-features.md`.
> **Validação:** `tsc --noEmit`, `eslint` e 80/80 testes (`anagram-short-answer`, `game-engine`, `deck-translation`, `form-and-dialog`, `i18n`, `page-structure`) passaram localmente; falta CT03 (teste real com IA no preview).

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que, ao selecionar a dinâmica **Anagrama** no lobby com respostas longas (acima de `ANAGRAM_MAX_RECOMMENDED_CHARS = 28` letras), o professor acione um botão **"Encurtar com IA"** que gera uma versão curta (`targetAnswer`) para cada resposta longa, preservando a alternativa completa nas demais dinâmicas.
- **Problema e evidência:** Hoje o lobby apenas exibe um aviso amarelo (`anagramLongWarning`) quando há respostas com mais de 28 letras. Montar frases longas letra por letra na lousa deixa o Anagrama lento e cansativo. O contrato `GameQuestionSchema` e `resolveAnagramTargetText()` já suportam o campo opcional `targetAnswer`, que o Anagrama usa automaticamente no lugar do texto da alternativa correta.
- **Impacto de não fazer:** Professores precisam reescrever manualmente respostas curtas ou desistir de usar o Anagrama em baralhos gerados com alternativas longas.
- **Para quem é destinado:** Professores que preparam jogos na dinâmica Anagrama a partir de baralhos com respostas longas.
- **História de usuário:** Como professor, quero encurtar com IA apenas as respostas usadas no Anagrama, para manter o jogo dinâmico sem estragar as alternativas completas dos outros modos.
- **Como saberemos que deu certo:** No lobby com Anagrama e respostas > 28 letras, o botão "Encurtar com IA" preenche `targetAnswer` com termos curtos válidos (<= 28 letras e mais curtos que o original), o aviso desaparece quando todas são encurtadas, e as alternativas A–D permanecem intactas.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Adicionar o botão "Encurtar com IA" dentro do aviso de respostas longas do Anagrama no lobby (`LobbyClient.tsx`) | P0 | CA01 |
| RF02 | Criar `shortenAnagramAnswersWithKeyClient` em `client-ingest.ts`, enviando à IA apenas as perguntas ativas com resposta > `ANAGRAM_MAX_RECOMMENDED_CHARS` letras e pedindo termo curto fiel (1–2 palavras, idealmente até 16 letras, máx. 28 letras) no mesmo idioma da pergunta | P0 | CA02, CA03 |
| RF03 | Validar rigorosamente o retorno via helper puro `filterValidShortAnagramAnswers`: não vazio, `>= 2` letras, `<= ANAGRAM_MAX_RECOMMENDED_CHARS` e estritamente menor que o original | P0 | CA03 |
| RF04 | Permitir `targetAnswer` no patch da ação `UPDATE_QUESTION` em `game-engine.ts` e atualizar apenas `targetAnswer`, mantendo `prompt`, `options`, `correctOptionId`, `explanation` e `bnccCode` intactos | P0 | CA02, CA04 |
| RF05 | Exibir mensagens claras de progresso, sucesso, ausência de chave de IA e falha parcial/total em `pt-BR` e `en-US` | P0 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Não altera `packages/contracts`, `firestore.rules` nem `firestore.indexes.json` (`targetAnswer` já existe no schema) | P0 | CA04 |
| RNF02 | Alvos de toque de 44 px (`GameButton`) e anúncios `role="status"` / `role="alert"` | P0 | CA05 |
| RNF03 | Não faz chamadas de IA sem clique explícito do professor (evita gasto inesperado de cota) | P0 | CA01 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/game-engine.ts` (`UPDATE_QUESTION` patch inclui `targetAnswer`)
- `apps/lousa-viva/src/lib/client-ingest.ts` (`filterValidShortAnagramAnswers`, `shortenAnagramAnswersWithKeyClient`)
- `apps/lousa-viva/src/components/LobbyClient.tsx`
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` e `apps/lousa-viva/src/lib/i18n/en-us.ts`
- `apps/lousa-viva/src/__tests__/game-engine.test.ts` (ou novo teste unitário `anagram-short-answer.test.ts`)

### Recursos necessários

- N/A — reutiliza a chave de IA ativa do professor (`getActiveAiKeyForTeacher`).

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado um baralho no lobby com Anagrama selecionado e pelo menos 1 pergunta ativa acima de 28 letras, quando olho o aviso amarelo, então vejo o botão "Encurtar com IA" (ou "Shorten with AI" em en-US). *(Implementado em `LobbyClient.tsx`; falta conferência manual no preview — CT03.)*
- [ ] **CA02:** Dado que clico em "Encurtar com IA" com chave ativa, quando a IA retorna respostas curtas válidas, então `targetAnswer` é atualizado naquelas perguntas, o Anagrama passa a usar o texto curto e o aviso diminui ou some. *(Fluxo implementado e `UPDATE_QUESTION` + `buildAnagramState` testados; falta teste real com IA — CT03.)*
- [x] **CA03:** Dado que a IA devolve resposta vazia, com 1 letra, maior que 28 letras ou não menor que o original, quando `filterValidShortAnagramAnswers` valida, então ela é descartada e o usuário é avisado.
- [x] **CA04:** Dado que uma pergunta recebeu `targetAnswer`, quando jogo em outro modo (ex.: Clássico ou Batalha de Equipes), então o texto completo da alternativa correta continua intacto.
- [x] **CA05:** Dado que o professor não tem chave de IA ativa ou ocorre erro de rede, quando clica em "Encurtar com IA", então vê uma mensagem clara em pt-BR ou en-US e o baralho não é alterado.

## O que a atividade não inclui

- Gerar `targetAnswer` automaticamente em toda importação inicial: motivo: aumenta custo de tokens e risco de erro em quem não vai jogar Anagrama; o botão sob demanda resolve na hora certa com zero custo extra.
- Alterar o limite `ANAGRAM_MAX_RECOMMENDED_CHARS` (28 letras): motivo: já calibrado para a lousa.

### Considerado para o futuro (P2)

- Campo de edição manual de `targetAnswer` dentro de "Revisar perguntas" para ajustes finos.
- Botão semelhante para encurtar frases no modo "Desembaralhar Frases" (`unjumble`).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Gerar sempre duas respostas na importação ou usar botão sob demanda? | PO | Não | Usuário deixou ambas opções em aberto ("pode ser um botão para ia tratar as respostas, ou sempre gerar duas"); botão sob demanda reaproveita `targetAnswer`, evita custo extra de tokens e resolve baralhos já salvos | 2026-12-26 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Validação `filterValidShortAnagramAnswers` | unit | CA03 | Testar resposta válida curta, vazia, 1 letra, > 28 letras, >= tamanho original e ID desconhecido | Apenas válidas e mais curtas são aceitas |
| CT02 | `UPDATE_QUESTION` com `targetAnswer` | unit | CA02, CA04 | Despachar `UPDATE_QUESTION` com `{ targetAnswer: "FOTOSSÍNTESE" }` e verificar `buildAnagramState` + alternativa original | Anagrama usa `targetAnswer`; alternativa A–D intacta |
| CT03 | Fluxo real com IA no lobby | manual | CA01, CA02, CA05 | No preview, abrir baralho com respostas longas em Anagrama e clicar "Encurtar com IA" | Aviso some/diminui, Anagrama joga com respostas curtas |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/components/LobbyClient.tsx`, `apps/lousa-viva/src/lib/client-ingest.ts`, `apps/lousa-viva/src/lib/game-engine.ts`
- Protótipo / mockup: N/A — botão dentro do aviso amarelo existente no lobby
- Discussões relacionadas: solicitação do PO em 2026-12-26
- Referências de design: botão de aviso existente em `apps/lousa-viva/src/components/LobbyClient.tsx`
- Requisitos originais: "criar uma opção quando usar anagrama para que as respostas fiquem menores, pois com respostas grandes o jogo [e muito ruim"
- Issue / PR relacionado: PR #51 (`c1fa905`)
