# [FIX] Processamento de Imagens com Gemini em Produção (`/aiKeys` + Índices + Parser Resiliente)

> **Status:** Em execução
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-14 · **Atualizada em:** 2026-12-14

## Detalhes da Atividade

- **O que precisa ser feito:** Corrigir e validar de ponta a ponta o fluxo de **envio de imagens de slides com IA (Gemini)** na aplicação publicada em `https://aulaplay-web.web.app`, garantindo que:
  1. As queries de leitura de `/aiKeys` por professores (`active + scope` e `active + assignedToUid`) possuam **índices compostos** declarados e implantados em `firestore.indexes.json`.
  2. O parser de resposta do Gemini em `ingestSlideImagesWithKeyClient` (`apps/lousa-viva/src/lib/client-ingest.ts`) trate respostas com blocos markdown (```` ```json ... ``` ````), múltiplos `parts`, mensagens de erro detalhadas da API Gemini e timeout de rede.
  3. A mensagem orientativa em `STATIC_VISION_GUIDANCE_MESSAGE` oriente claramente sobre o cadastro de chave em `/admin` (aba **Chaves de IA**) quando nenhuma chave ativa existir em `/aiKeys`.
  4. O fluxo seja validado com testes automatizados (unitários + chamada real de validação do payload multimodal) e publicado em produção.
- **Problema e evidência:**
  1. A coleção `/aiKeys` em produção (`aulaplay-web`) estava vazia (`documents: []`), fazendo `getActiveAiKeyForTeacher` retornar `null` e exibir a mensagem genérica de ausência de suporte visual (`STATIC_VISION_GUIDANCE_MESSAGE`).
  2. `firestore.indexes.json` estava sem índices compostos para as consultas `where("active", "==", true)` + `where("scope", "==", "all_teachers")` e `where("active", "==", true)` + `where("assignedToUid", "==", uid)`, podendo gerar erro `FAILED_PRECONDITION` no Firestore em produção.
  3. `ingestSlideImagesWithKeyClient` fazia `JSON.parse(textResponse)` direto sem remover eventuais fences ```` ```json ```` e sem detalhar erros HTTP retornados pela API `generativelanguage.googleapis.com`.
- **Impacto de não fazer:** Professores autenticados em `https://aulaplay-web.web.app` não conseguem gerar quizzes a partir de capturas/prints de slides mesmo após o Admin cadastrar uma chave Gemini em `/admin`.

## Requisitos da Atividade

| ID | Descrição | Prioridade |
|----|-----------|------------|
| RF01 | Adicionar índices compostos em `firestore.indexes.json` para `aiKeys` (`active + scope` e `active + assignedToUid`) e implantar no projeto `aulaplay-web`. | P0 |
| RF02 | Tornar `ingestSlideImagesWithKeyClient` resiliente a respostas JSON com markdown fences, múltiplos `parts`, `data:image/*` válidos e erros detalhados da API Gemini (com timeout de 30s). | P0 |
| RF03 | Atualizar `STATIC_VISION_GUIDANCE_MESSAGE` para orientar o professor/admin a cadastrar uma chave Gemini em `/admin` (aba **Chaves de IA**), além das alternativas `.pptx` / `.pdf` textual. | P1 |
| RF04 | Validar com testes unitários em Vitest (cobrindo JSON puro, JSON com fence markdown e erro HTTP da API Gemini) e testar a chamada multimodal real contra o modelo configurado. | P0 |

## Critérios de Aceitação / Entregas

- [ ] **CA01:** `firestore.indexes.json` contém os 2 índices compostos de `aiKeys` e é implantado sem erros em `aulaplay-web`.
- [ ] **CA02:** `ingestSlideImagesWithKeyClient` extrai corretamente perguntas de imagens tanto com JSON puro quanto com JSON envolvido em ```` ```json ... ``` ````.
- [ ] **CA03:** Chamada real à API Gemini (`generateContent` com `inlineData` de imagem) retorna `HTTP 200` e JSON válido de perguntas.
- [ ] **CA04:** `typecheck`, `test`, `build:static`, `scan-static-secrets.mjs` e deploy no Firebase Hosting + GitHub passam sem erros.
