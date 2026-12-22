# [AI] Tradução Automática do Baralho para Outros Idiomas

> **Status:** Rascunho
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
| RF02 | **Função de tradução em `client-ingest.ts`:** nova função `translateDeckClient(deck: GameDeck, targetLanguage: string, apiKey: string): Promise<GameDeck>` que envia um prompt estruturado ao Gemini via `buildApiUrl` / `shouldUseClientSideIngest` com instrução de traduzir apenas os campos `prompt`, `options[].text` e `explanation` de cada questão, mantendo `id`, `correctOptionId`, `bnccCode`, `timeLimitSeconds`, `points`, `type`, `sourceSlideIndex` e `confidence` inalterados. | P0 | CA02, CA03 |
| RF03 | **Validação do retorno:** o resultado da tradução deve ser validado com `GameDeckSchema` (ou equivalente em `packages/contracts/src/game.ts`) antes de ser exibido ao professor. Se a validação falhar, exibir mensagem de erro com opção de tentar novamente. | P0 | CA03 |
| RF04 | **Pré-visualização e salvamento:** após a tradução, exibir um modal com prévia das primeiras 3 questões traduzidas e dois botões: "Salvar como nova aula" (cria nova sessão com `saveTeacherDeck`) e "Substituir baralho atual" (sobrescreve o baralho em andamento no `MatchState`). | P1 | CA04 |
| RF05 | **Indicador de progresso:** durante a chamada ao Gemini, exibir spinner e texto "Traduzindo X questões…" para o professor. Botão "Cancelar" aborta a requisição (via `AbortController`). | P1 | CA01, CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Tempo de resposta:** tradução de 10 questões em `< 30s` em condições normais de rede; tradução de 20 questões em `< 60s`. | P0 | CA02 |
| RNF02 | **Integridade do baralho:** após a tradução, `correctOptionId` referencia obrigatoriamente uma das `options` traduzidas; se a validação Zod falhar, o baralho original é preservado sem mutação. | P0 | CA03 |
| RNF03 | **100% compatível com build estático:** sem nova rota de API obrigatória em produção; usa o proxy existente `apps/lousa-viva/src/app/api/ai-proxy/route.ts` ou chamada client-side direta; `build:static` e `scan-static-secrets.mjs` passam com `0` erros. | P0 | CA01–CA05 |
| RNF04 | **Zero regressão:** `typecheck`, `lint`, `test` passam integralmente; fluxo de ingestão e regeneração de questões existentes não é afetado. | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/ai-providers.ts` — `callGemini` ou equivalente
- `apps/lousa-viva/src/lib/client-ingest.ts` — nova função `translateDeckClient`
- `apps/lousa-viva/src/lib/admin-firestore.ts` — `getActiveAiKeyForTeacher`
- `apps/lousa-viva/src/components/LobbyClient.tsx` — botão e popover de tradução
- `apps/lousa-viva/src/lib/teacher-firestore.ts` — `saveTeacherDeck` para salvar baralho traduzido
- `packages/contracts/src/game.ts` — `GameDeck`, `GameDeckSchema` para validação

### Recursos necessários

- Chave de API Gemini ativa no projeto (configurada pelo professor em `/admin`).
- Nenhuma nova dependência de biblioteca externa.

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado que o professor está no Lobby com um baralho carregado e uma chave de AI ativa, quando clica em "Traduzir baralho" e seleciona "Inglês", então o botão exibe um spinner com o texto "Traduzindo N questões…" e um botão "Cancelar" funcional durante o processamento.
- [ ] **CA02:** Dado que a tradução foi concluída com sucesso, quando o `LobbyClient` recebe o resultado, então `prompt`, `options[].text` e `explanation` de todas as questões estão em inglês, enquanto `correctOptionId`, `bnccCode`, `timeLimitSeconds`, `points` e `id` são idênticos ao baralho original.
- [ ] **CA03:** Dado que o Gemini retorna uma resposta malformada (campo faltando ou `correctOptionId` inválido), quando `translateDeckClient` valida o retorno, então a validação `GameDeckSchema` falha, o baralho original é preservado sem mutação e o professor vê uma mensagem de erro com opção de tentar novamente.
- [ ] **CA04:** Dado que a tradução foi validada com sucesso, quando o modal de prévia aparece com as 3 primeiras questões traduzidas, então o professor pode clicar "Salvar como nova aula" (cria entrada em Firestore via `saveTeacherDeck`) ou "Substituir baralho atual" (atualiza o `MatchState` sem recarregar), em ambos os casos em `≤ 2 cliques`.
- [ ] **CA05 (sem chave de AI):** Dado que o professor não tem chave de AI configurada, quando clica em "Traduzir baralho", então o botão exibe uma mensagem "Configure uma chave de AI em Configurações para usar esta função" com link para `/admin`, sem abrir o popover de seleção de idioma.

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
| D01 | A tradução deve ser feita em uma única chamada (todo o baralho em um prompt) ou em chamadas individuais por questão? Uma chamada é mais eficiente em tokens, mas pode ultrapassar o limite de contexto para baralhos grandes (> 30 questões). | Dev | Sim | | |
| D02 | O `bnccCode` (código BNCC brasileiro) deve ser preservado na versão traduzida? Faz sentido para turmas bilíngues no Brasil, mas não para uso fora do país. | PO | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Tradução bem-sucedida preserva campos imutáveis | unit | CA02 | Mockar `callGemini` retornando baralho traduzido; comparar `correctOptionId`, `bnccCode`, `points` com o original. | Todos os campos imutáveis são idênticos; textos traduzidos diferem do original. |
| CT02 | Validação falha com retorno malformado | unit | CA03 | Mockar `callGemini` retornando JSON com `correctOptionId` inválido; executar `translateDeckClient`. | `GameDeckSchema.parse` lança `ZodError`; baralho original não é mutado; erro propagado ao componente. |
| CT03 | Cancelamento da requisição | unit / manual | CA01 | Iniciar tradução e clicar "Cancelar" antes da resposta. | `AbortController.abort()` é chamado; spinner desaparece; baralho original permanece. |
| CT04 | Fluxo sem chave de AI | integração / manual | CA05 | Remover chave de AI e clicar "Traduzir baralho". | Mensagem de aviso aparece com link para `/admin`; nenhuma chamada à API é feita. |
| CT05 | Salvar como nova aula após tradução | integração / manual | CA04 | Traduzir baralho de 5 questões, clicar "Salvar como nova aula". | Nova entrada aparece no `LauncherClient` com título indicando o idioma traduzido. |
| CT06 | Build estático e não regressão | build | CA05 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/lib/ai-providers.ts`
  - `apps/lousa-viva/src/lib/client-ingest.ts`
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `packages/contracts/src/game.ts`
- Protótipo / mockup: N/A
- Discussões relacionadas: Proposta de novas features do AulaPlay em 2026-12-22.
- Referências de design: `SDD/DONE/2026-12-16_resiliencia-retry-e-fallback-modelos-gemini.md`
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
