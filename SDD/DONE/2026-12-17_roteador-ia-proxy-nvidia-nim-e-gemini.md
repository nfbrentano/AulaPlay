# [FEAT] Seleção Configurável de Provedor de IA no Admin (Google Gemini vs NVIDIA NIM)

> **Status:** Concluída (validada com testes unitários, validação de regras Firestore, build Node e export estático; pendente apenas validação manual com chave `nvapi-...` real e deploy de `firestore.rules` caso publique)
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-17 · **Atualizada em:** 2026-12-17

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que o administrador escolha na configuração do painel `/admin` (aba **Chaves de IA**) qual provedor/modelo de IA será utilizado para gerar e variar questões no AulaPlay — **Google Gemini** (`gemini`) **ou** **NVIDIA NIM / Build** (`nvidia_nim`, endpoint OpenAI-compatible `https://integrate.api.nvidia.com/v1/chat/completions`), sem roteador automático complexo:
  1. **Seleção de Provedor no `/admin` (`AdminClient.tsx` + `admin-firestore.ts` + `firestore.rules`):** estender a coleção `/aiKeys` para aceitar `provider: "gemini" | "nvidia_nim"`, permitindo cadastrar chaves `nvapi-...` e escolher modelos gratuitos do catálogo `build.nvidia.com` (ex.: `meta/llama-3.3-70b-instruct`, `deepseek-ai/deepseek-v3.1`, `qwen/qwen2.5-72b-instruct`, `nvidia/llama-3.1-nemotron-70b-instruct`) e ativar exatamente a chave/provedor desejado para todos os professores ou por professor.
  2. **Adaptador NVIDIA NIM no Extrator e Cliente (`packages/quiz-extractor` + `client-ingest.ts`):** criar adaptador OpenAI-compatible que envia o mesmo prompt pedagógico estruturado e valida a saída contra `GameQuestionSchema` (mantendo todas as regras anti-genérico e BNCC).
  3. **Proxy Interno para contornar bloqueio CORS da NVIDIA (`POST /api/ai-proxy` + suporte a servidor Node ou proxy leve opcional):** como `https://integrate.api.nvidia.com/v1/chat/completions` **não envia cabeçalhos CORS** para chamadas diretas do navegador, implementar uma rota interna `apps/lousa-viva/src/app/api/ai-proxy/route.ts` (ativa quando o front roda em Node: `next dev` / `next start` / Vercel / Cloud Run / App Hosting) e suporte opcional a `NEXT_PUBLIC_NVIDIA_PROXY_URL` caso o front permaneça estático no Firebase Hosting Spark com um Worker externo leve.
  4. **Fallback seguro para imagens (multimodal):** se o provedor ativo for `nvidia_nim` com modelo somente-texto e o professor enviar imagens/PDF escaneado, exibir aviso claro ou usar modelo multimodal compatível / fallback local sem travar o fluxo.
- **Problema e evidência:** Hoje o AulaPlay aceita exclusivamente `provider: "gemini"` em `admin-firestore.ts:45` e `firestore.rules:258`, e chama `generativelanguage.googleapis.com` em `client-ingest.ts:795`. Quando o Gemini sofre instabilidades/limites (`429`/`503`) ou o administrador deseja testar modelos abertos gratuitos da NVIDIA (`build.nvidia.com`), não há opção na tela `/admin` para alternar o provedor ativo. Além disso, o servidor oficial da NVIDIA (`integrate.api.nvidia.com`) bloqueia requisições diretas de navegador via política CORS.
- **Impacto de não fazer:** O administrador não consegue trocar entre Gemini e NVIDIA NIM pela configuração do sistema, ficando dependente de um único provedor mesmo quando possui chave `nvapi-...` gratuita.
- **Para quem é destinado:** Administradores configurando chaves/provedores em `/admin` e professores usando a geração de quizzes em sala.
- **História de usuário:** Como administrador do AulaPlay, quero escolher na configuração do `/admin` entre usar a API do Google Gemini ou a API gratuita da NVIDIA NIM com o modelo selecionado, para alternar facilmente de provedor conforme disponibilidade e custo.
- **Como saberemos que deu certo:**
  - No `/admin`, o administrador consegue cadastrar uma chave com `provider = "nvidia_nim"` e modelo da NVIDIA, ativá-la e alternar entre Gemini e NVIDIA sem alterar código.
  - Em ambiente Node (ou com `NEXT_PUBLIC_NVIDIA_PROXY_URL`), `100%` das gerações textuais e variações de reforço passam pelo proxy interno até `integrate.api.nvidia.com/v1/chat/completions` retornando questões válidas por `GameQuestionSchema`.
  - Se o provedor selecionado estiver em ambiente estático Spark sem proxy configurado para NVIDIA, o sistema exibe orientação explícita ao administrador em `/admin` em vez de falhar silenciosamente por erro opaco de CORS.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Extensão de `/aiKeys` (`admin-firestore.ts`, `AdminClient.tsx`, `firestore.rules`):** ampliar `provider` de `"gemini"` para `"gemini" \| "nvidia_nim"` (atualizando `firestore.rules` obrigatoriamente via subagente `firestore-rules-author`), permitindo selecionar o provedor no formulário de criação/edição de chaves em `/admin`, escolher sugestões de modelos NVIDIA ou digitar ID customizado, e alternar qual chave está `active: true`. | P0 | CA01, CA05 |
| RF02 | **Adaptador NVIDIA NIM (`packages/quiz-extractor` / `client-ingest.ts`):** implementar função que converte a solicitação pedagógica em chamada `POST /v1/chat/completions` (OpenAI-compatible) com `response_format` / instrução estrita JSON, extrai o conteúdo e valida cada questão via `GameQuestionSchema` e filtros anti-genérico existentes. | P0 | CA02 |
| RF03 | **Rota de Proxy Interno Next.js (`apps/lousa-viva/src/app/api/ai-proxy/route.ts`):** criar endpoint interno que recebe `{ provider, model, apiKey?, messages, maxTokens, temperature }` (ou usa `NVIDIA_API_KEY` de ambiente no servidor quando não enviada), valida que o chamador está autenticado, encaminha server-to-server para `https://integrate.api.nvidia.com/v1/chat/completions` (sem restrição de CORS) e devolve o JSON normalizado sem expor tokens em logs. | P0 | CA02, CA03 |
| RF04 | **Roteamento por Configuração no Cliente (`client-ingest.ts`):** ao buscar `getActiveAiKeyForTeacher(user.uid)`, verificar `activeKey.provider`: se `"gemini"`, mantém o fluxo atual (`generativelanguage.googleapis.com`); se `"nvidia_nim"`, envia para `/api/ai-proxy` (quando rodando em Node, `isStaticExportMode() === false`) ou para `NEXT_PUBLIC_NVIDIA_PROXY_URL` (quando configurado no export estático), tratando erros `401`/`429`/`503` de forma amigável e caindo no fallback determinístico local em falha final. | P0 | CA02, CA03, CA04 |
| RF05 | **Compatibilidade Multimodal e Aviso de Ambiente no `/admin`:** quando a chave ativa for `nvidia_nim` com modelo texto-only e o professor enviar imagens/slides visuais, informar claramente que o provedor/modelo atual suporta apenas texto (ou encaminhar apenas texto extraído quando disponível); e no `/admin`, alertar se `nvidia_nim` for ativado em build estático sem `NEXT_PUBLIC_NVIDIA_PROXY_URL` configurada. | P1 | CA04, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Segurança e Zero Vazamento de Chaves:** o scanner `apps/lousa-viva/scripts/scan-static-secrets.mjs` deve ser atualizado para bloquear também `NVIDIA_API_KEY` e tokens `nvapi-` no bundle estático `out/`; logs de erro em `ai-proxy` e `client-ingest.ts` devem redigir cabeçalhos `Authorization: Bearer ...` e chaves `nvapi-`. | P0 | CA03, CA05 |
| RNF02 | **Compatibilidade Dupla (Node + Export Estático):** `build:static` continua funcionando (movendo `src/app/api/*` automaticamente como já faz em `scripts/build-static.mjs`), e `next build` / `next start` em Node habilita `/api/ai-proxy` nativamente sem erros de build. | P0 | CA02, CA06 |
| RNF03 | **Latência e Timeout:** chamadas ao proxy NVIDIA NIM devem usar timeout de `30s` (`AbortController`) e limites de payload seguros (`<= 256 KB` de texto por requisição), sem bloquear a UI em caso de lentidão. | P1 | CA02, CA04 |
| RNF04 | **Qualidade e Zero Regressão:** `typecheck`, `lint` (`0` erros), `test` e validação de `firestore.rules` passam integralmente, preservando 100% os fluxos atuais do Gemini e do Banco Vetorial de Fatos. | P0 | CA01–CA06 |

### Dependências técnicas

- Subagente obrigatório **`firestore-rules-author`** para atualizar `isValidAiKey` em `firestore.rules` (`data.provider in ['gemini', 'nvidia_nim']`).
- `apps/lousa-viva/src/lib/{admin-firestore.ts,client-ingest.ts}`
- `apps/lousa-viva/src/components/AdminClient.tsx`
- `apps/lousa-viva/src/app/api/ai-proxy/route.ts`
- `packages/quiz-extractor/src/{types.ts,layer3-ai.ts}`
- `apps/lousa-viva/scripts/scan-static-secrets.mjs`
- `firebase.json` (caso `NEXT_PUBLIC_NVIDIA_PROXY_URL` seja usada em `connect-src`)

### Recursos necessários

- Chave gratuita da NVIDIA NIM (`nvapi-...`) obtida em `https://build.nvidia.com`.
- Para usar `nvidia_nim` em produção: rodar o front em ambiente Node (`next start` / Vercel / Cloud Run / App Hosting) **ou** apontar `NEXT_PUBLIC_NVIDIA_PROXY_URL` para um micro-proxy se mantiver o Firebase Hosting Spark estático.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o administrador está em `/admin` na aba **Chaves de IA**, quando seleciona o provedor `"NVIDIA NIM"` e informa rótulo, modelo (ex.: `meta/llama-3.3-70b-instruct`) e chave `nvapi-...`, então a configuração é salva em `/aiKeys` e validada pelas `firestore.rules`, podendo ser ativada/desativada no lugar da chave Gemini.
- [x] **CA02:** Dado que a chave ativa do professor tem `provider = "nvidia_nim"` e o app roda em Node (ou com `NEXT_PUBLIC_NVIDIA_PROXY_URL`), quando o professor gera um quiz a partir de `.pptx`, `.pdf` textual, texto colado ou Quiz de Reforço, então a requisição passa pelo proxy `/api/ai-proxy`, consulta `integrate.api.nvidia.com/v1/chat/completions` sem erro de CORS e gera questões válidas conforme `GameQuestionSchema`.
- [x] **CA03 (segurança e redação de logs):** Dado uma requisição para `/api/ai-proxy` com erro HTTP (`401`/`429`/`500`) da API NVIDIA, quando o erro é tratado e registrado, então nenhuma chave `nvapi-...` aparece nos logs nem na resposta enviada ao navegador, e `scan-static-secrets.mjs` passa com `0` vazamentos.
- [x] **CA04 (fallback em erro ou imagem sem VLM):** Dado que o provedor ativo é `nvidia_nim` (somente texto) e o envio falha (`429`/`503`) ou contém imagens sem suporte multimodal no modelo selecionado, então o fluxo não trava e aciona o fallback determinístico local ou exibe mensagem clara ao professor.
- [x] **CA05 (caso negativo — provedor inválido nas regras):** Dado uma tentativa direta no Firestore de gravar `/aiKeys/{id}` com `provider: "desconhecido"` ou sem permissão de admin, quando a regra é avaliada, então o Firestore rejeita com `PERMISSION_DENIED`.
- [x] **CA06 (não regressão Gemini):** Dado que a chave ativa configurada em `/admin` tem `provider = "gemini"`, quando qualquer fluxo de geração (texto, multimodal ou Quiz de Reforço) é executado no Firebase Spark estático ou Node, então o comportamento atual do Gemini permanece intacto.

## O que a atividade não inclui

- Roteamento automático / balanceamento dinâmico multi-provedor por requisição (a escolha entre Gemini e NVIDIA NIM é feita explicitamente pela configuração ativa no `/admin`).
- Migração automática de hospedagem do projeto `aulaplay-web` para Firebase App Hosting / Cloud Run Blaze nesta tarefa (a escolha de onde hospedar em Node ou usar `NEXT_PUBLIC_NVIDIA_PROXY_URL` fica a critério do deploy).
- Substituição do modelo de embeddings do Banco Vetorial de Fatos (`gemini-embedding-001` permanece inalterado).

### Considerado para o futuro (P2)

- Roteamento automático com failover entre Gemini e NVIDIA NIM caso um deles retorne `429`/`503`.
- Suporte opcional a modelos vision da NVIDIA NIM para leitura de imagens de slides.
- Chave da NVIDIA armazenada apenas em variável de ambiente do servidor (`NVIDIA_API_KEY`) sem precisar gravar `nvapi-...` no `/aiKeys` do Firestore.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | O front-end em produção será migrado para **servidor Node** (ex.: Vercel / Cloud Run / App Hosting, onde `/api/ai-proxy` funciona nativamente) ou continuará no **Firebase Hosting Spark estático** (caso em que `nvidia_nim` precisará de `NEXT_PUBLIC_NVIDIA_PROXY_URL` por causa do bloqueio de CORS da NVIDIA)? | PO / Dev | Não | Implementação suportará ambos os modos: `/api/ai-proxy` nativo para Node e `NEXT_PUBLIC_NVIDIA_PROXY_URL` opcional para build estático, com aviso claro no `/admin` quando nenhum proxy estiver ativo no modo estático. |
| D02 | Quais modelos padrão da NVIDIA NIM devem aparecer nas sugestões rápidas do select no `/admin`? | PO / Dev | Não | Sugerido: `meta/llama-3.3-70b-instruct`, `deepseek-ai/deepseek-v3.1`, `qwen/qwen2.5-72b-instruct`, `nvidia/llama-3.1-nemotron-70b-instruct` e opção de digitar qualquer ID do `build.nvidia.com`. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Validação de `/aiKeys` com `provider: "nvidia_nim"` e rejeição de provider inválido | integração (Firestore rules) | CA01, CA05 | Testar gravação em `/aiKeys` com admin usando `provider: "nvidia_nim"` e `provider: "invalid"`. | `nvidia_nim` é aceito para admin; `invalid` e escrita por não-admin retornam `PERMISSION_DENIED`. |
| CT02 | Proxy `/api/ai-proxy` e adaptador NVIDIA NIM OpenAI-compatible | unit | CA02, CA03 | Mockar `fetch` para `integrate.api.nvidia.com/v1/chat/completions`, chamar `POST /api/ai-proxy` e validar retorno com `GameQuestionSchema`. | Retorna questões válidas sem expor `nvapi-...` em logs/erros. |
| CT03 | Seleção por configuração em `client-ingest.ts` (`gemini` vs `nvidia_nim`) | unit | CA02, CA04, CA06 | Testar `client-ingest.ts` com chave ativa `gemini` e com chave ativa `nvidia_nim` (sucesso via proxy, erro `503` com fallback local e caso estático sem proxy). | `gemini` mantém chamada atual; `nvidia_nim` usa proxy configurado e degrada graciosamente sem travar. |
| CT04 | Build Node, build estático Spark e scanner de segredos | build / unit | CA03, CA06 | Executar `typecheck`, `lint`, `test`, `next build`, `build:static` e `scan-static-secrets.mjs`. | Todos passam com exit `0` e `0` vazamentos de `nvapi-` ou `NVIDIA_API_KEY`. |
| CT05 | Alternância real no `/admin` entre Gemini e NVIDIA NIM | manual | CA01, CA02, CA06 | Em ambiente Node (`pnpm dev`), cadastrar chave `nvapi-...` em `/admin`, ativá-la, gerar quiz de um texto e depois reativar Gemini. | Ambos geram quizzes funcionais alternando apenas pela configuração no `/admin`. |

## URL Complementar

- Catálogo e API NVIDIA NIM / Build: `https://build.nvidia.com` (`https://integrate.api.nvidia.com/v1/chat/completions`)
- Arquivos relacionados:
  - [AdminClient.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/AdminClient.tsx)
  - [admin-firestore.ts](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/lib/admin-firestore.ts)
  - [client-ingest.ts](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/lib/client-ingest.ts)
  - [firestore.rules](file:///Users/natanaelfernandogattibrentano/stacy-addons/firestore.rules)
  - [scan-static-secrets.mjs](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/scripts/scan-static-secrets.mjs)
- SDD relacionado: [2026-12-16_resiliencia-retry-e-fallback-modelos-gemini.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/DONE/2026-12-16_resiliencia-retry-e-fallback-modelos-gemini.md)
- Protótipo / mockup: N/A
- Discussões relacionadas: Alinhamento do usuário em 2026-12-17 preferindo escolha direta na configuração entre Gemini e NVIDIA NIM.
- Issue / PR relacionado: N/A
