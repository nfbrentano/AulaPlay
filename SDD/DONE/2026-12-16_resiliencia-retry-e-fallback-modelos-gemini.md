# [FIX] Resiliência contra Erro 503 (Alta Demanda) com Retry e Fallback Automático de Modelos Gemini

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-16 · **Atualizada em:** 2026-12-16

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar política de retry com backoff curto e fallback automático entre modelos Flash equivalentes nas chamadas à API Gemini (`apps/lousa-viva/src/lib/client-ingest.ts` e `packages/quiz-extractor/src/layer3-ai.ts`), além de atualizar a lista de modelos disponíveis no painel `/admin` (`AdminClient.tsx`) e distinguir erros transitórios de capacidade (`503`/`429`) de erros de chave/permissão (`401`/`403`) na mensagem exibida ao professor.
- **Problema e evidência:**
  1. Em produção (`https://aulaplay-web.web.app`), quando o modelo configurado na chave (ex.: `gemini-3.5-flash-lite`) sofre pico momentâneo de demanda, a API retorna HTTP `503` (*"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later."*).
  2. `callGeminiGenerateContentJson` (`apps/lousa-viva/src/lib/client-ingest.ts:729-799`) executa apenas 1 tentativa contra 1 único modelo e aborta imediatamente exibindo *"Verifique a chave e o modelo no painel Admin"*, derrubando a geração via IA para o fallback local mesmo quando outros modelos Flash da mesma chave (ex.: `gemini-3.8-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-flash`) estão disponíveis.
- **Impacto de não fazer:** Professores enfrentam falha imediata de geração com IA durante picos pontuais de tráfego em um único modelo e recebem mensagem confusa sugerindo problema na chave cadastrada no `/admin`.
- **Para quem é destinado:** Professores usando o AulaPlay em produção e administradores gerenciando chaves em `/admin`.
- **História de usuário:** Como professor gerando um quiz com IA em produção, quero que o sistema contorne picos temporários de demanda (`503`) tentando automaticamente modelos alternativos após breve espera, para não perder a geração inteligente da minha aula.
- **Como saberemos que deu certo:**
  - Quando o modelo principal retornar `503` ou `429`, o cliente tenta automaticamente até `3` modelos alternativos (`gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gemini-flash-lite-latest`) com backoff curto antes de desistir.
  - Em erros de autenticação/requisição (`400`/`401`/`403`), nenhuma tentativa extra com modelos alternativos é desperdiçada.
  - Quando todos os modelos estiverem indisponíveis por `503`/`429`, a mensagem orienta aguardar alguns instantes em vez de culpar a chave do `/admin`.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Lista ordenada de fallback de modelos Gemini (`buildCandidateGeminiModels`):** a partir do modelo configurado na chave, montar fila deduplicada de até `4` modelos equivalentes (`gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gemini-flash-lite-latest`). | P0 | CA01, CA02 |
| RF02 | **Retry com backoff e fallback automático em `client-ingest.ts` e `layer3-ai.ts`:** ao receber status transitório (`503`, `429`, `500`, `502`, `504` ou `404` de modelo indisponível) ou timeout/rede, aguardar backoff curto com jitter e tentar o próximo modelo da fila, notificando `onProgress` quando disponível. | P0 | CA01, CA03 |
| RF03 | **Fail-fast em erros não transitórios e mensagem clara ao usuário:** não repetir em `400`, `401` ou `403`; quando todas as tentativas falharem por `503`/`429`, informar explicitamente que houve pico temporário de demanda mesmo após tentar modelos alternativos, mantendo o fallback local dos slides. | P0 | CA02, CA04 |
| RF04 | **Atualização do seletor de modelos em `/admin` (`AdminClient.tsx`):** incluir `gemini-3.8-flash`, `gemini-2.5-flash-lite` e `gemini-flash-lite-latest` como opções no cadastro de chaves. | P1 | CA01 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Latência controlada:** backoff curto (`~650–900ms` em produção; `<= 10ms` em ambiente de teste `VITEST`) e teto de `4` modelos por chamada para evitar bloqueio longo da interface. | P0 | CA01, CA03 |
| RNF02 | **Compatibilidade total:** `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `build:static` e `scan-static-secrets.mjs` passam com exit code `0`. | P0 | CA01–CA04 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/client-ingest.ts`
- `apps/lousa-viva/src/components/AdminClient.tsx`
- `packages/quiz-extractor/src/layer3-ai.ts`

### Recursos necessários

- N/A (usa a mesma chave Gemini já cadastrada em `/aiKeys`).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o modelo principal configurado retorna HTTP `503` (*high demand*) na primeira chamada, quando `callGeminiGenerateContentJson` ou `GeminiAiQuestionGenerator` processa a requisição, então o sistema aguarda breve backoff e tenta automaticamente o próximo modelo alternativo da lista, retornando as questões geradas com sucesso sem erro ao usuário.
- [x] **CA02 (caso negativo):** Dado que a chave Gemini retorna HTTP `401` ou `403` (*API key not valid* / *permission denied*), quando a chamada falha, então o sistema interrompe imediatamente na primeira tentativa sem disparar novas requisições para modelos alternativos.
- [x] **CA03:** Dado que todos os modelos candidatos retornam `503` ou `429`, quando as tentativas se esgotam na ingestão de slides/documentos, então a mensagem de aviso explica tratar-se de pico temporário de demanda nos modelos Gemini (sem acusar chave inválida no Admin) e aciona o fallback local sem quebrar a importação.
- [x] **CA04:** Dado o painel `/admin` ao cadastrar uma nova chave Gemini, quando o administrador abre a seleção de modelos, então opções estáveis alternativas (`gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gemini-flash-lite-latest`) estão disponíveis.

## O que a atividade não inclui

- Alteração de schema no Firestore (`/aiKeys`) ou suporte a múltiplos provedores pagos (OpenAI/Anthropic): motivo: manter compatibilidade imediata com as chaves Gemini existentes e zero custo adicional.

### Considerado para o futuro (P2)

- Telemetria por modelo no `/admin` para exibir taxa de `503` recente de cada modelo.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | N/A | - | Não | Sem bloqueios. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Recuperação automática de HTTP `503` via fallback de modelo | unit | CA01 | Mockar `fetch` retornando `503` para `gemini-3.5-flash-lite` e `200` com JSON válido para o modelo alternativo seguinte. | `ingestPlainTextClient` retorna deck gerado com IA sem `aiWarning` e `fetch` foi chamado com o modelo alternativo. |
| CT02 | Fail-fast em HTTP `401`/`403`/`400` | unit | CA02 | Mockar `fetch` retornando `400` (`API key not valid`) ou `401`. | `fetch` é chamado apenas `1` vez (não tenta outros modelos) e propaga o erro imediatamente. |
| CT03 | Mensagem amigável quando todos os modelos retornam `503` | unit | CA03 | Mockar `fetch` retornando `503` em todas as chamadas durante ingestão de texto. | Retorna fallback local com `aiWarning` explicando alta demanda temporária, sem quebrar a sessão. |
| CT04 | Fallback de modelo em `GeminiAiQuestionGenerator` (`layer3-ai.ts`) | unit | CA01 | Mockar `interactions.create` falhando com `503 UNAVAILABLE` na 1ª chamada e respondendo na 2ª. | `generate()` retorna resultado válido usando o modelo alternativo. |

## URL Complementar

- Documentação técnica: Gemini API Troubleshooting (`retry-strategy`, `503 UNAVAILABLE` / `429 RESOURCE_EXHAUSTED`)
- Protótipo / mockup: N/A
- Discussões relacionadas: Relato do usuário em produção com erro `503` (*"This model is currently experiencing high demand"*)
- Referências de design: N/A
- Requisitos originais: Erro reportado pelo usuário em 2026-12-16
- Issue / PR relacionado: N/A
