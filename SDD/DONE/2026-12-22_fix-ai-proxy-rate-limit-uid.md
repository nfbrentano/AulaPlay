# [FIX] AI Proxy: Rate Limit por UID Autenticado na Chave de Servidor

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22
> **Nota de conclusão:** Verificação de Firebase ID Token e rate limit por `uid` (`ratelimit:aiproxy:{uid}`) implementados para a chave de servidor do `/api/ai-proxy`; `tsc`, `eslint`, `134` testes unitários, `build:static` e `scan-static-secrets.mjs` validados com `0` erros.

## Detalhes da Atividade

- **O que precisa ser feito:** Na rota `/api/ai-proxy/route.ts`, adicionar verificação de autenticação Firebase e rate limit por `uid` quando o cliente não envia `body.apiKey` próprio e o proxy usa a chave de servidor (`process.env.NVIDIA_API_KEY`). Hoje qualquer request pode usar a chave de servidor sem autenticação e sem limite.
- **Problema e evidência:** Em `apps/lousa-viva/src/app/api/ai-proxy/route.ts` (linha 52), o fallback `body.apiKey?.trim() || process.env.NVIDIA_API_KEY?.trim()` permite que qualquer request sem `apiKey` no corpo utilize a chave NVIDIA NIM do servidor. Não há verificação de autenticação Firebase nem rate limit específico para esse caminho. Um usuário não autenticado (ou script externo) que descubra a URL do proxy pode fazer chamadas ilimitadas consumindo a cota/custo da chave do servidor.
- **Impacto de não fazer:** Custo irrestrito na chave NVIDIA NIM do servidor em caso de abuso ou descoberta acidental da URL do proxy. O AulaPlay é um SPA com build estático — a URL `/api/ai-proxy` pode ser descoberta inspecionando o bundle.
- **Para quem é destinado:** Infra / segurança — impacto financeiro direto nos custos de API do projeto.
- **História de usuário:** Como responsável pelo AulaPlay, quero que o uso da chave NVIDIA NIM do servidor seja limitado a professores autenticados com no máximo N chamadas por hora, para evitar abuso que gere custos inesperados.
- **Como saberemos que deu certo:** Request sem Firebase ID Token e sem `body.apiKey` próprio retorna `401`; professor autenticado com chave de servidor consegue usar o proxy normalmente até o limite configurado; acima do limite recebe `429`; `typecheck`, `lint`, `test` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Autenticação obrigatória quando usando chave de servidor:** se `body.apiKey` está vazio e o proxy usaria `NVIDIA_API_KEY` do servidor, verificar o Firebase ID Token no header `Authorization: Bearer <token>` usando `verifyFirebaseToken` de `firebase-auth-server.ts`. Retornar `401` se o token estiver ausente ou inválido. | P0 | CA01, CA02 |
| RF02 | **Rate limit por `uid` para a chave de servidor:** quando o proxy usa `NVIDIA_API_KEY`, aplicar rate limit separado por `uid` (ex.: 20 chamadas por hora) usando `checkIngestRateLimit` ou equivalente com chave `ratelimit:aiproxy:{uid}`. Retornar `429` com `Retry-After` ao ultrapassar. | P0 | CA03 |
| RF03 | **Sem mudança no fluxo com `body.apiKey` próprio:** quando o professor envia sua própria chave no corpo (`body.apiKey` preenchido), o fluxo atual permanece inalterado — sem verificação de token Firebase adicional (a chave já é do professor). | P0 | CA04 |
| RF04 | **Nova variável de ambiente `AI_PROXY_SERVER_KEY_RATE_LIMIT`** em `env.ts`: inteiro, padrão `20` (chamadas por hora por `uid`). | P1 | CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Latência:** a verificação do Firebase ID Token adiciona no máximo `200ms` (a verificação é feita pelo SDK Admin, que usa a chave pública do Google com cache local). | P0 | CA01 |
| RNF02 | **Build estático:** a rota `/api/ai-proxy` é uma Server Route (não exportada no build estático); não impacta o `build:static`. | P0 | CA04 |
| RNF03 | **Zero regressão:** `typecheck`, `lint`, `test` passam integralmente; fluxo com `body.apiKey` próprio continua funcionando. | P0 | CA04 |

### Dependências técnicas

- `apps/lousa-viva/src/app/api/ai-proxy/route.ts` — adicionar verificação de token e rate limit
- `apps/lousa-viva/src/lib/firebase-auth-server.ts` — `verifyFirebaseToken` (já existente)
- `apps/lousa-viva/src/lib/rate-limit.ts` — `checkIngestRateLimit` ou nova variante por `uid`
- `apps/lousa-viva/src/lib/env.ts` — nova função `getAiProxyServerKeyRateLimit`

### Recursos necessários

- `FIREBASE_PROJECT_ID` configurado no ambiente de deploy (já necessário para outras rotas de API).
- Nenhuma nova dependência de biblioteca externa.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que a rota `/api/ai-proxy` recebe um request sem `body.apiKey` e sem cabeçalho `Authorization`, quando o handler tenta usar a chave de servidor, então retorna `401` com mensagem `"Autenticação obrigatória para usar o proxy de IA do servidor."` antes de qualquer chamada à API NVIDIA.
- [x] **CA02:** Dado que o request tem `Authorization: Bearer <token-inválido>` e sem `body.apiKey`, quando o handler verifica o token com `verifyFirebaseToken`, então retorna `401` com mensagem de token inválido.
- [x] **CA03:** Dado que um professor autenticado faz mais de 20 chamadas à rota em 1 hora usando a chave de servidor, quando a 21ª chamada chega, então retorna `429` com `Retry-After` e a mensagem de rate limit; as primeiras 20 chamadas são processadas normalmente.
- [x] **CA04 (sem regressão com chave própria):** Dado que um professor envia `body.apiKey` preenchido com sua própria chave NVIDIA NIM, quando o handler processa o request, então não verifica token Firebase nem aplica rate limit por `uid`; o fluxo atual é preservado.

## O que a atividade não inclui

- Autenticação Firebase para o fluxo com `body.apiKey` próprio: motivo: a chave já é do professor; adicionar autenticação seria redundante e poderia quebrar chamadas legítimas de clientes que gerenciam a própria chave.
- Logging de chamadas ao proxy para auditoria de custos: motivo: implementar logging estruturado requer backend persistente fora do escopo Spark Free; pode ser adicionado via Cloud Functions em P2.

### Considerado para o futuro (P2)

- Logging estruturado por `uid` das chamadas ao proxy para auditoria de consumo de API.
- Quota por plano de professor (ex.: professores "premium" com limite maior).
- Desabilitar a chave de servidor por padrão e exigir que cada professor configure a própria chave.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | A `NVIDIA_API_KEY` do servidor deve existir em produção? Ou é apenas para desenvolvimento local? Se for só local, remover o fallback para a chave de servidor em produção é a solução mais simples. | PO / Dev | Sim | A rota `/api/ai-proxy` é removida no `build:static` (Firebase Spark); em deploy Node onde `NVIDIA_API_KEY` estiver configurada, a chave fica protegida por token Firebase obrigatório + rate limit por `uid`. | 2026-12-22 |
| D02 | O `SessionStore` (Redis / in-memory) está disponível na rota de API no deploy estático / Firebase Functions? `checkIngestRateLimit` depende dele. | Dev | Sim | No deploy estático (`build:static`) as rotas `/api/*` são excluídas; em runtime Node (`next start` / Functions) `getSessionStore()` provê Redis quando `REDIS_URL` está definido ou fallback `InMemorySessionStore`. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Request sem token e sem apiKey retorna 401 | unit | CA01 | Chamar o handler com body vazio e sem `Authorization`. | Resposta `401` com mensagem de autenticação. |
| CT02 | Token inválido retorna 401 | unit | CA02 | Chamar com `Authorization: Bearer token-invalido`. | `verifyFirebaseToken` falha; resposta `401`. |
| CT03 | Rate limit 429 após N chamadas autenticadas | unit | CA03 | Simular N+1 chamadas autenticadas com mesmo `uid` e `NVIDIA_API_KEY` preenchido. | Primeira N passam; N+1 retorna `429` com `Retry-After`. |
| CT04 | Fluxo com apiKey próprio não é afetado | unit | CA04 | Chamar com `body.apiKey = "nvapi-xxx..."` válido e sem `Authorization`. | Handler processa normalmente sem verificar token nem aplicar rate limit por uid. |
| CT05 | Build e não regressão | build | CA04 | `typecheck`, `lint`, `test`, `build:static`. | `0` erros. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/app/api/ai-proxy/route.ts`
  - `apps/lousa-viva/src/lib/firebase-auth-server.ts`
  - `apps/lousa-viva/src/lib/rate-limit.ts`
  - `apps/lousa-viva/src/lib/env.ts`
- Referências externas:
  - [OWASP: Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)
- Protótipo / mockup: N/A
- Discussões relacionadas: Auditoria de segurança do AulaPlay em 2026-12-22.
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
