# [FEAT] Banco Vetorial de Fatos para Arquivos Muito Grandes

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-16 · **Atualizada em:** 2026-12-16

## Detalhes da Atividade

- **O que precisa ser feito:** Criar um **Banco Vetorial de Fatos** (`VectorFactStore`) compartilhado entre `@lousa-viva/quiz-extractor` e `@lousa-viva/web` (com persistência local em `IndexedDB` no navegador e adapter em memória no servidor) para indexar semanticamente todos os fatos pedagógicos de arquivos grandes (`.pdf`, `.pptx`, `.txt`, `.json` e payloads extensos), permitindo que a IA recupere fatos relevantes e distribuídos ao longo de todo o documento ao gerar perguntas, substituir questões no Lobby ou criar quizzes de reforço nos Resultados.
- **Problema e evidência:**
  1. Em `apps/lousa-viva/src/lib/client-ingest.ts:722` (`generateQuestionsFromSlidesWithKeyClient`), o contexto enviado à IA é cortado abruptamente em `MAX_CONTEXT_CHARS = 26_000` (`break`), descartando todo o restante de arquivos grandes (PDFs, apostilas, apresentações longas ou textos extensos).
  2. Tanto `client-ingest.ts:41` quanto `document-parser.ts:14` limitam apresentações/PDFs a `MAX_PPTX_SLIDES = 100`, descartando ou rejeitando arquivos maiores, e `buildPayloadFromPlainText` não segmenta blocos gigantes sem quebras duplas.
  3. Em `packages/quiz-extractor/src/layer3-ai.ts:149-190`, `buildUserPrompt` concatena todos os slides em um único bloco bruto sem extração atômica de fatos nem recuperação vetorial, degradando a qualidade e causando perda de contexto ("lost in the middle") ou estouro de timeout em documentos longos.
  4. As funções `regenerateSingleQuestionWithKeyClient` (`LobbyClient`) e `generateReinforcementQuestionsWithKeyClient` (`ResultsClient`) não têm acesso ao conteúdo original completo do arquivo para ancorar novas questões em fatos reais do material.
- **Impacto de não fazer:** Ao importar apostilas, livros, PDFs extensos ou decks grandes (> 26 mil caracteres / > 50 slides), a IA ignora a maior parte do arquivo, concentra perguntas apenas nas primeiras páginas, perde precisão factual ao regenerar ou criar reforço e pode falhar por excesso de contexto ou timeout.
- **Para quem é destinado:** Professores usando o AulaPlay (`https://aulaplay-web.web.app` e modo servidor) com arquivos extensos (PDFs, PowerPoints, textos longos) e administradores que fornecem chaves Gemini.
- **História de usuário:** Como professor importando um arquivo muito grande (PDF, PPTX ou texto longo), quero que o sistema extraia e indexe todos os fatos importantes em um banco vetorial para que a IA consulte os trechos certos de todo o material sem se perder nem ignorar o conteúdo do meio e do fim do arquivo.
- **Como saberemos que deu certo:**
  - Arquivos de texto/slides > `26.000` caracteres (ex.: `80.000+` caracteres / `> 100` páginas/slides) têm fatos indexados de todas as regiões (início, meio e fim), com `100%` dos slides legíveis considerados na indexação até o novo teto seguro (`500` slides/páginas).
  - A geração de perguntas, regeneração unitária no Lobby e criação de quiz de reforço nos Resultados usam recuperação vetorial de fatos dentro do orçamento de contexto (`<= 24.000` caracteres), com fallback determinístico de vetor local quando embeddings da API não estiverem disponíveis (offline/erro/sem chave).
  - `0` alterações pagas de infraestrutura (100% compatível com Firebase Hosting Spark via `IndexedDB` + Gemini REST API).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Extrator de Fatos e Chunking Estruturado (`extractFactsFromPayload` / `chunkTextIntoFacts`):** segmentar `CanonicalLessonPayload` (e textos longos sem quebras) em fatos pedagógicos atômicos (`FactRecord`) preservando `factId`, `deckId`/`contentHash`, `slideIndex`, `slideTitle`, `text` e palavras-chave normalizadas, sem truncar arquivos > `26.000` caracteres ou > `100` slides (suportando até `500` slides/páginas). | P0 | CA01, CA02 |
| RF02 | **Banco Vetorial de Fatos (`VectorFactStore`) com busca por similaridade de cosseno + diversidade (MMR/estratificação):** indexar vetores por fato, suportar busca semântica (`queryFacts`), e oferecer `retrieveBalancedFacts` para montar contexto compacto que cubra todo o documento (início, meio e fim) sem redundância. | P0 | CA01, CA03 |
| RF03 | **Provedor de Embeddings Gemini + Fallback Vetorial Local:** usar `gemini-embedding-2` (com `batchEmbedContents` via REST no navegador e `ai.models.embedContent` no SDK Node, formato assimétrico `title: ... | text: ...` para documentos e `task: ... | query: ...` para consultas, dimensão `768`) quando houver chave Gemini ativa, e cair automaticamente para vetorização lexical local determinística (hashing n-gram/TF-IDF normalizado) se a API de embeddings falhar, der timeout ou estiver offline. | P0 | CA03, CA04 |
| RF04 | **Integração na ingestão de arquivos grandes (`client-ingest.ts`, `document-parser.ts`, `layer3-ai.ts`, `quiz-extractor.ts`):** quando o conteúdo exceder o limite direto (`16.000` chars no cliente / `20.000` chars no extrator), indexar todos os fatos no banco vetorial e enviar à IA apenas o contexto recuperado e ancorado por fatos (`[Fato #... | Slide N]`), em vez de cortar com `break` ou enviar texto bruto ilimitado. | P0 | CA01, CA02, CA03 |
| RF05 | **Persistência local gratuita no navegador (`IndexedDB`) + uso no Lobby e Resultados:** persistir o banco vetorial do deck em `IndexedDB` (com fallback em memória e limpeza LRU/TTL), permitindo que `regenerateSingleQuestionWithKeyClient` (`LobbyClient`) e `generateReinforcementQuestionsWithKeyClient` (`ResultsClient`) consultem fatos reais do arquivo original por similaridade semântica. | P1 | CA05, CA06 |
| RF06 | **Transparência na UI:** atualizar mensagens de progresso no `LauncherClient` / `LaunchClient` durante a indexação vetorial de arquivos grandes e exibir indicador discreto de fatos indexados no `LobbyClient` quando houver banco vetorial disponível. | P1 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Compatibilidade 100% Spark Free e Client/Node:** nenhum módulo importado pelo cliente em `apps/lousa-viva` pode puxar `node:*` ou `@google/genai` (já bloqueado no webpack cliente em `next.config.ts`); persistência no navegador usa `IndexedDB` local sem custo no Firestore. | P0 | CA01–CA06 |
| RNF02 | **Orçamento de contexto e latência:** contexto montado via banco vetorial respeita o teto de `<= 24.000` caracteres; chamadas de embedding em lote respeitam lotes de até `50` fatos com timeout explícito (`<= 15s` por lote) e máximo de fatos indexáveis por arquivo (`600` fatos) para evitar travamento da aba. | P0 | CA01, CA04 |
| RNF03 | **Resiliência sem perda funcional:** falha, rate limit (`429`) ou erro de rede na API de embeddings nunca bloqueia a importação do arquivo; o sistema degrada suavemente para embeddings locais determinísticos mantendo a busca vetorial ativa. | P0 | CA04 |
| RNF04 | **Qualidade e validação contínua:** `pnpm -r typecheck`, `pnpm -r lint` (`0` erros), `pnpm -r test`, `pnpm --filter @lousa-viva/web build:static` e `scan-static-secrets.mjs` devem concluir com código `0`. | P0 | CA01–CA06 |

### Dependências técnicas

- Pacotes impactados:
  - `packages/quiz-extractor/src/` (`vector-fact-store.ts`, `layer3-ai.ts`, `quiz-extractor.ts`, `types.ts`, `index.ts`)
  - `apps/lousa-viva/src/lib/` (`fact-store-idb.ts`, `client-ingest.ts`, `document-parser.ts`)
  - `apps/lousa-viva/src/components/` (`LauncherClient.tsx`, `LaunchClient.tsx`, `LobbyClient.tsx`, `ResultsClient.tsx`)
- API Gemini Embeddings (`v1beta/models/gemini-embedding-2:batchEmbedContents` e `:embedContent`).

### Recursos necessários

- Chave Gemini ativa cadastrada em `/aiKeys` (ou `GEMINI_API_KEY` no servidor) para testes manuais com embeddings reais; testes automatizados usam mocks determinísticos de rede/SDK.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um arquivo ou aula grande com mais de `35.000` caracteres e conteúdo distribuído por múltiplos slides/páginas (início, meio e fim), quando o professor importa o material com IA ativa, então o sistema extrai fatos de todo o documento sem descartar o conteúdo após `26.000` caracteres e recupera fatos representativos de diferentes partes do arquivo dentro do orçamento de contexto (`<= 24.000` caracteres).
- [x] **CA02:** Dado um `.pptx`, `.pdf` textual ou `.txt` longo com mais de `100` slides/páginas (até `500`) ou blocos contínuos de texto extenso (> `2.500` caracteres sem quebra dupla), quando o arquivo é processado, então o parser segmenta todo o material em slides/blocos válidos sem truncar em `100` slides nem concentrar tudo em um único slide gigante.
- [x] **CA03:** Dado um conjunto de fatos indexados no `VectorFactStore`, quando é executada uma consulta semântica (`queryFacts`) ou recuperação balanceada (`retrieveBalancedFacts`), então os fatos retornados são ordenados por similaridade vetorial (com diversidade entre slides para não repetir o mesmo trecho) e preservam a referência ao `slideIndex` de origem.
- [x] **CA04 (cenário de erro/resiliência):** Dado que a API de embeddings Gemini retorna erro HTTP (`429`/`500`) ou falha de rede durante a indexação, quando o banco vetorial processa os fatos, então o sistema aplica fallback automático para embeddings vetoriais locais determinísticos e conclui a geração de perguntas sem abortar a importação.
- [x] **CA05:** Dado um deck importado cujo banco vetorial de fatos foi persistido no `IndexedDB`, quando o professor regenera uma questão no Lobby ou gera um quiz de reforço nos Resultados para conceitos específicos, então a IA recebe os fatos mais similares recuperados do banco vetorial daquela aula para manter fidelidade ao arquivo original.
- [x] **CA06 (caso-limite / negativo):** Dado um payload vazio ou com apenas rótulos triviais (ex.: `"Slide 1"`), quando o extrator de fatos é acionado, então nenhum fato inválido ou vazio é indexado no banco vetorial e nenhuma chamada desnecessária à API de embeddings é disparada.

## O que a atividade não inclui

- Migração para banco vetorial externo pago (Pinecone, Qdrant Cloud, Cloud SQL `pgvector` ou Firestore Vector Search no plano Blaze): motivo: manter operação `100%` gratuita no Firebase Hosting Spark sem infraestrutura paga.
- Upload ou indexação de embeddings em documentos do Firestore (`/teachers/{uid}/decks`): motivo: `firestore.rules` limita `gameDeckJson` a `150.000` caracteres para proteger a cota gratuita Spark; vetores permanecem no `IndexedDB` local do navegador.

### Considerado para o futuro (P2)

- Compartilhamento opcional de banco de fatos entre dispositivos via Cloud Storage / backend dedicado caso o projeto migre para o plano Blaze.
- Extração multimodal direta de PDFs longos por janelas de páginas com indexação incremental de fatos visuais.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | Qual modelo de embedding utilizar como padrão na API Gemini? | Dev | Não | `gemini-embedding-2` (dimensão reduzida para `768` via `outputDimensionality` para compactação em `IndexedDB` e menor uso de memória), com fallback automático para vetorização lexical local em caso de indisponibilidade. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Extração de fatos e cobertura integral em arquivo > 35k chars | unit / integração | CA01, CA02 | Criar payload com 120 slides (início, meio e fim distintos, > 40k chars); processar via `client-ingest` e `QuizExtractor` com mock de embeddings/IA. | Todos os slides são indexados em fatos; o prompt enviado à IA contém fatos do início, do meio e do fim (`<= 24.000` chars), sem corte em 26k ou 100 slides. |
| CT02 | Segmentação de texto longo contínuo e PDF/PPTX > 100 páginas | unit | CA02 | Passar `.txt` contínuo de 12.000 chars sem `\n\n` e `.pptx` simulado com 120 slides para `buildPayloadFromPlainText` e `parseDocumentWithOptionalQuestions`. | Texto é dividido em múltiplos segmentos coerentes e todos os 120 slides do PPTX são preservados. |
| CT03 | Busca vetorial por similaridade + diversidade (MMR/estratificação) | unit | CA03 | Indexar fatos de slides variados no `VectorFactStore` e chamar `queryFacts` e `retrieveBalancedFacts`. | Resultados respeitam similaridade vetorial decrescente e limitam repetição excessiva do mesmo slide, preservando `slideIndex`. |
| CT04 | Resiliência e fallback local quando API de embedding falha | unit | CA04 | Simular `fetch` retornando `429` ou erro de rede para `:batchEmbedContents` enquanto `:generateContent` responde `200`. | Indexação cai para embeddings locais sem erro fatal e perguntas são geradas normalmente. |
| CT05 | Persistência no store + regeneração no Lobby e reforço nos Resultados | unit / integração | CA05 | Salvar fatos no `FactStore` para um `deckId`, chamar `regenerateSingleQuestionWithKeyClient` e `generateReinforcementQuestionsWithKeyClient` com mock de `fetch`. | Prompts enviados ao Gemini incluem fatos recuperados do banco vetorial correspondentes ao tema da questão/conceito. |
| CT06 | Caso negativo: payload vazio ou apenas rótulos triviais | unit | CA06 | Chamar `extractFactsFromPayload` e `VectorFactStore.indexLesson` com slides `"Slide 1"` / vazios. | Retorna `0` fatos indexados e `embedBatch` é chamado `0` vezes. |

## URL Complementar

- Documentação técnica: `docs/deploy-producao.md`, `SDD/DONE/2026-12-14_estabilizacao-producao-realtime-extensao-e-ia.md`
- Protótipo / mockup: N/A
- Discussões relacionadas: N/A
- Referências de design: Gemini API Embeddings (`gemini-embedding-2`, formato assimétrico `RETRIEVAL_DOCUMENT` / `RETRIEVAL_QUERY`)
- Requisitos originais: Solicitação do usuário ("criar um banco vetorial de fatos para a IA não se perder em arquivos muito grandes")
- Issue / PR relacionado: N/A
