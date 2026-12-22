# [AI] Tradução Automática do Baralho para Outros Idiomas

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar um botão **"Traduzir baralho"** no `LobbyClient.tsx` (menu de ações do baralho) que envia todos os campos textuais das questões ao Gemini e devolve um novo `GameDeck` com os textos traduzidos para o idioma escolhido pelo professor. O professor pode salvar o resultado como nova aula ou substituir a atual.
- **Problema e evidência:** O AulaPlay permite importar conteúdo em qualquer idioma, mas não tem forma de converter um baralho já criado em português para uso em turmas bilíngues ou de língua estrangeira. Professores de inglês, espanhol ou escolas bilíngues precisam recriar todo o baralho manualmente ou usar uma ferramenta externa.
- **Impacto de não fazer:** Professores de línguas estrangeiras e escolas bilíngues têm experiência degradada — precisam duplicar o trabalho de criação de conteúdo para cada idioma que ensinam.
- **Para quem é destinado:** Professores de línguas estrangeiras, escolas bilíngues ou professores que querem adaptar o mesmo conteúdo para turmas em idiomas diferentes.
- **História de usuário:** Como professor de inglês, quero traduzir meu baralho de revisão de português para inglês com um clique, para aplicar a mesma atividade na turma bilíngue sem recriar as questões.
- **Como saberemos que deu certo:** Baralho de 10 questões traduzido em `< 30s`; `correctOptionId`, `bnccCode`, `timeLimitSeconds` e `points` preservados idênticos ao original; professor consegue salvar como nova aula em `≤ 2 cliques` após a tradução; `typecheck`, `lint`, `test` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Botão "Traduzir baralho" no `LobbyClient.tsx`:** adicionar ao menu de ações do baralho (ao lado de "Editar questões") um botão que abre um popover com seletor de idioma destino (Inglês, Espanhol, Francês) e botão "Traduzir". Requer chave de AI ativa (`getActiveAiKeyForTeacher`); exibir aviso se não houver chave configurada. | P0 | CA01, CA05 |
| RF02 | **Função de tradução em `client-ingest.ts`:** nova função `translateDeckClient(deck: GameDeck, targetLanguage: string, apiKey: string): Promise<GameDeck>` seguindo o padrão de `regenerateSingleQuestionWithKeyClient` (mesma camada de chamada ao modelo, com `buildApiUrl` / `shouldUseClientSideIngest` e proxy `app/api/ai-proxy/route.ts` respeitando os limites por `uid` já implementados) com instrução de traduzir apenas os campos `prompt`, `options[].text`, `explanation` e o `title` do baralho, mantendo `id`, `correctOptionId`, `bnccCode`, `timeLimitSeconds`, `points`, `type`, `sourceSlideIndex`, `confidence`, `imageUrl` e todo o `metadata` (incluindo `bnccCodes`) inalterados. | P0 | CA02, CA03 |
| RF03 | **Validação do retorno:** o resultado da tradução deve ser validado com `GameDeckSchema` (ou equivalente em `packages/contracts/src/game.ts`) antes de ser exibido ao professor. Se a validação falhar, exibir mensagem de erro com opção de tentar novamente. | P0 | CA03 |
| RF04 | **Pré-visualização e salvamento:** após a tradução, exibir um modal com prévia das primeiras 3 questões traduzidas e dois botões: "Salvar como nova aula" (gera novos `deckId`, `lessonId`, `contentHash` e `createdAt`, acrescenta sufixo de idioma ao `title` e grava via `saveTeacherDeck`, sem sobrescrever o baralho original) e "Substituir baralho atual" (atualiza os textos traduzidos no `MatchState` mantendo os identificadores da sessão, sem recarregar). | P1 | CA04 |
| RF05 | **Indicador de progresso:** durante a chamada ao modelo, exibir spinner e texto "Traduzindo X questões…" para o professor. Botão "Cancelar" aborta a requisição (via `AbortController`). | P1 | CA01, CA03 |
| RF06 | **Tradução em lotes para baralhos grandes:** para baralhos com mais de 30 questões, dividir a tradução em lotes (por exemplo, 10 questões por chamada), somando o progresso por lote e mantendo a ordem das questões ao final; nenhuma questão fica duplicada ou perdida na junção dos lotes. | P1 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Tempo de resposta:** tradução de 10 questões em `< 30s` em condições normais de rede; 20 questões em `< 60s`; 40 questões em lotes em `< 2min`. | P0 | CA02, CA06 |
| RNF02 | **Integridade do baralho:** após a tradução, `correctOptionId` referencia obrigatoriamente uma das `options` traduzidas; se a validação Zod falhar, o baralho original é preservado sem mutação. | P0 | CA03 |
| RNF03 | **100% compatível com build estático:** sem nova rota de API obrigatória em produção; usa o proxy existente `apps/lousa-viva/src/app/api/ai-proxy/route.ts` ou chamada client-side direta; `build:static` e `scan-static-secrets.mjs` passam com `0` erros. | P0 | CA01–CA05 |
| RNF04 | **Zero regressão:** `typecheck`, `lint`, `test` passam integralmente; fluxo de ingestão e regeneração de questões existentes não é afetado. | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/client-ingest.ts` — nova função `translateDeckClient`; camada de chamada ao modelo segue o padrão de `regenerateSingleQuestionWithKeyClient`
- `apps/lousa-viva/src/lib/ai-proxy.ts` + `apps/lousa-viva/src/app/api/ai-proxy/route.ts` — proxy existente com limites por `uid` (ver `SDD/2026-12-22_fix-ai-proxy-rate-limit-uid.md`)
- `apps/lousa-viva/src/lib/ai-providers.ts` — utilitários de provedores (modelos, sanitização de segredos); não expõe `callGemini`, por isso a chamada fica em `client-ingest.ts`
- `apps/lousa-viva/src/lib/admin-firestore.ts` — `getActiveAiKeyForTeacher`
- `apps/lousa-viva/src/lib/deck-portability.ts` — padrão existente de validação com `GameDeckSchema` e derivação de identificadores para novos baralhos
- `apps/lousa-viva/src/components/LobbyClient.tsx` — botão e popover de tradução
- `apps/lousa-viva/src/lib/teacher-firestore.ts` — `saveTeacherDeck` para salvar baralho traduzido
- `packages/contracts/src/game.ts` — `GameDeck`, `GameDeckSchema` para validação

### Recursos necessários

- Chave de API Gemini ativa no projeto (configurada pelo professor em `/admin`).
- Nenhuma nova dependência de biblioteca externa.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby com um baralho carregado e uma chave de AI ativa, quando clica em "Traduzir baralho" e seleciona "Inglês", então o botão exibe um spinner com o texto "Traduzindo N questões…" e um botão "Cancelar" funcional durante o processamento.
- [x] **CA02:** Dado que a tradução foi concluída com sucesso, quando o `LobbyClient` recebe o resultado, então `prompt`, `options[].text`, `explanation` e o `title` do baralho estão no idioma escolhido, enquanto `id`, `correctOptionId`, `bnccCode`, `timeLimitSeconds`, `points`, `imageUrl`, `metadata.bnccCodes` e a ordem das questões são idênticos ao baralho original.
- [x] **CA03:** Dado que o Gemini retorna uma resposta malformada (campo faltando ou `correctOptionId` inválido), quando `translateDeckClient` valida o retorno, então a validação `GameDeckSchema` falha, o baralho original é preservado sem mutação e o professor vê uma mensagem de erro com opção de tentar novamente.
- [x] **CA04:** Dado que a tradução foi validada com sucesso, quando o modal de prévia aparece com as 3 primeiras questões traduzidas, então o professor pode clicar "Salvar como nova aula" (gera novos `deckId`/`lessonId`/`contentHash`/`createdAt`, título com sufixo do idioma e grava via `saveTeacherDeck`, sem alterar o baralho original) ou "Substituir baralho atual" (atualiza o `MatchState` mantendo os identificadores da sessão, sem recarregar), em ambos os casos em `≤ 2 cliques`.
- [x] **CA05 (sem chave de AI):** Dado que o professor não tem chave de AI configurada, quando clica em "Traduzir baralho", então o botão exibe uma mensagem "Configure uma chave de AI em Configurações para usar esta função" com link para `/admin`, sem abrir o popover de seleção de idioma.
- [x] **CA06 (caso-limite de baralho grande):** Dado um baralho com 40 questões, quando a tradução executa em lotes, então todas as 40 questões retornam traduzidas, na mesma ordem do original, sem duplicar ou omitir questão, e o progresso é exibido por lote até o fim.

## O que a atividade não inclui

- Tradução com preservação de imagens das questões: motivo: questões com `imageUrl` têm conteúdo visual que não pode ser traduzido automaticamente; os cards com imagem serão enviados sem tradução de imagem.
- Idiomas além de inglês, espanhol e francês na primeira entrega: motivo: limitar o escopo para validar a qualidade da tradução antes de ampliar para outros idiomas.
- Tradução automática ao importar um arquivo: motivo: a tradução pós-ingestão é uma ação explícita do professor; traduzir automaticamente ao importar mudaria o fluxo de ingestão sem confirmação.

### Considerado para o futuro (P2)

- Suporte a mais idiomas (alemão, italiano, mandarim, japonês).
- Tradução por questão individual (no `QuestionReviewDrawer`) além do baralho inteiro.
- Histórico de versões traduzidas com opção de reverter para o original.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | A tradução deve ser feita em uma única chamada (todo o baralho em um prompt) ou em chamadas individuais por questão? Uma chamada é mais eficiente em tokens, mas pode ultrapassar o limite de contexto para baralhos grandes (> 30 questões). | Dev | Sim | Até 30 questões, chamada única; acima disso, lotes de 10 questões com junção em ordem (RF06/CA06). | 2026-12-22 |
| D02 | O `bnccCode` (código BNCC brasileiro) deve ser preservado na versão traduzida? Faz sentido para turmas bilíngues no Brasil, mas não para uso fora do país. | PO | Não | Sim, preservar `bnccCode` e `metadata.bnccCodes` sempre (conforme RF02/CA02). Decisões adicionais de 2026-12-22: traduzir também `targetAnswer` e `targetSentence` quando presentes; aceitar `string | ClientAiKey` (suportando Gemini e NVIDIA NIM) com `AbortSignal` e `onProgress`; em "Substituir baralho atual", atualizar `MatchState` local e sobrescrever o baralho salvo no Firestore se logado; sufixo curto `(EN)`/`(ES)`/`(FR)` no título de cópias. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Tradução bem-sucedida preserva campos imutáveis | unit | CA02 | Mockar a camada de chamada ao modelo (mesmo ponto onde `regenerateSingleQuestionWithKeyClient` aciona o provedor) retornando baralho traduzido; comparar `correctOptionId`, `bnccCode`, `points`, `imageUrl`, `metadata.bnccCodes` e a ordem das questões com o original. | Todos os campos imutáveis são idênticos; textos traduzidos diferem do original. |
| CT02 | Validação falha com retorno malformado | unit | CA03 | Mockar a camada de chamada ao modelo retornando JSON com `correctOptionId` inválido; executar `translateDeckClient`. | `GameDeckSchema.parse` lança `ZodError`; baralho original não é mutado; erro propagado ao componente. |
| CT03 | Cancelamento da requisição | unit / manual | CA01 | Iniciar tradução e clicar "Cancelar" antes da resposta. | `AbortController.abort()` é chamado; spinner desaparece; baralho original permanece. |
| CT04 | Fluxo sem chave de AI | integração / manual | CA05 | Remover chave de AI e clicar "Traduzir baralho". | Mensagem de aviso aparece com link para `/admin`; nenhuma chamada à API é feita. |
| CT05 | Salvar como nova aula após tradução | integração / manual | CA04 | Traduzir baralho de 5 questões, clicar "Salvar como nova aula". | Nova entrada aparece no `LauncherClient` com título indicando o idioma traduzido. |
| CT06 | Baralho grande em lotes | unit / manual | CA06 | Traduzir baralho de 40 questões (em lotes de 10) e inspecionar o resultado. | 40 questões traduzidas, mesma ordem, sem duplicar/omitir; progresso por lote visível. |
| CT07 | Build estático e não regressão | build | CA05 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs` (scripts em `apps/lousa-viva/scripts/`). | `0` erros em todos. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/lib/ai-providers.ts`
  - `apps/lousa-viva/src/lib/client-ingest.ts`
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `packages/contracts/src/game.ts`
- Protótipo / mockup: N/A
- Discussões relacionadas: `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md` (idioma da interface; esta SDD traduz o conteúdo do baralho, sem sobreposição), `SDD/DONE/2026-12-16_resiliencia-retry-e-fallback-modelos-gemini.md`, `SDD/2026-12-22_fix-ai-proxy-rate-limit-uid.md` (limites do proxy usados pela tradução).
- Referências de design: `SDD/DONE/2026-12-16_resiliencia-retry-e-fallback-modelos-gemini.md`
- Requisitos originais: pedido de 2026-12-22 — traduzir baralhos para aulas em outros idiomas; arquivo enviado pelo usuário anexado nesta sessão.
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
