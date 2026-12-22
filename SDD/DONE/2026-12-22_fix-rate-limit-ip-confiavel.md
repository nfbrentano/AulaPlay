# [FIX] Rate Limit: Validação de IP Confiável em x-forwarded-for

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22
> **Nota de conclusão:** `getTrustedProxyCount()`, validação com `isIP` (`node:net`) em `getClientIp()`, documentação em `.env.example` / `docs/deploy-producao.md` e testes CT01–CT05 validados junto ao `typecheck`, `eslint`, `build:static` e `scan-static-secrets.mjs` (`0` erros).

## Detalhes da Atividade

- **O que precisa ser feito:** Corrigir a função `getClientIp` em `rate-limit.ts` para que, em ambientes de deploy além do Firebase Hosting (ex.: Cloud Run, Node.js direto), o IP lido do `x-forwarded-for` seja validado com base em um número configurável de proxies confiáveis à frente, em vez de sempre usar o primeiro IP da lista.
- **Problema e evidência:** Em `apps/lousa-viva/src/lib/rate-limit.ts`, `getClientIp` usa `forwarded.split(",")[0]` — o primeiro IP do header `x-forwarded-for`. Um cliente malicioso pode forjar esse header enviando `X-Forwarded-For: 1.2.3.4, real-ip`, fazendo com que o rate limit seja aplicado ao IP forjado (`1.2.3.4`) em vez do IP real. No Firebase Hosting, o CDN do Google sanitiza o header e essa falha não é explorável em produção. Em deploys alternativos (Cloud Run, VPS), é explorável e permite bypass completo do rate limit de ingestão.
- **Impacto de não fazer:** Em qualquer deploy fora do Firebase Hosting, o rate limit de ingestão pode ser contornado por qualquer cliente que forje o header `x-forwarded-for`, permitindo abuso ilimitado das rotas de ingestão com IA (custo de API).
- **Para quem é destinado:** Infra / segurança — impacto indireto nos custos de API de IA em caso de deploy fora do Firebase Hosting.
- **História de usuário:** Como responsável pela segurança do AulaPlay, quero que o rate limit use o IP real do cliente independentemente do ambiente de deploy, para que o abuso das rotas de ingestão seja bloqueado mesmo em Cloud Run ou VPS.
- **Como saberemos que deu certo:** `getClientIp` com `TRUSTED_PROXY_COUNT=1` retorna o penúltimo IP do `x-forwarded-for`; com `TRUSTED_PROXY_COUNT=0` retorna o `x-real-ip` ou `127.0.0.1`; comportamento do Firebase Hosting (CDN sanitiza o header) é preservado; testes unitários cobrem os casos de bypass; `typecheck`, `lint`, `test` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Nova variável de ambiente `TRUSTED_PROXY_COUNT`** em `env.ts`: inteiro `>= 0`, padrão `1` (compatível com o comportamento atual no Firebase Hosting/Cloud Run com 1 proxy à frente). Documentar no `.env.example` ou `docs/deploy-producao.md`. | P0 | CA01, CA02 |
| RF02 | **Atualizar `getClientIp` em `rate-limit.ts`:** ler `TRUSTED_PROXY_COUNT` via `env.ts`; splittar `x-forwarded-for` em array; usar o IP na posição `length - TRUSTED_PROXY_COUNT` (contando da direita); se a posição for inválida ou o IP resultante estiver vazio, cair para `x-real-ip` ou `"127.0.0.1"`. | P0 | CA01, CA02 |
| RF03 | **Validação do IP resultante:** após extrair o IP candidato, verificar que é um endereço IPv4 ou IPv6 válido (usando `isIP` de `node:net` já importado em `media-proxy.ts`); se inválido, usar fallback `"127.0.0.1"`. | P1 | CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Sem quebra no Firebase Hosting:** o comportamento padrão (`TRUSTED_PROXY_COUNT=1`) deve ser idêntico ao atual para deploys no Firebase Hosting, onde o CDN do Google já sanitiza o header e o IP correto está na posição `[-1]`. | P0 | CA01 |
| RNF02 | **Zero regressão:** `typecheck`, `lint`, `test` passam integralmente; a rota de ingestão continua retornando `429` corretamente em testes de rate limit existentes. | P0 | CA04 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/rate-limit.ts` — `getClientIp`
- `apps/lousa-viva/src/lib/env.ts` — nova função `getTrustedProxyCount`
- `node:net` `isIP` (já disponível no ambiente Node.js do Next.js)

### Recursos necessários

- Nenhum acesso externo; mudança puramente em código e configuração de ambiente.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que `TRUSTED_PROXY_COUNT=1` (padrão) e um request com `X-Forwarded-For: 1.2.3.4, 203.0.113.5`, quando `getClientIp` é chamado, então retorna `203.0.113.5` (o IP real, na posição `length - 1`, não o forjado).
- [x] **CA02:** Dado que `TRUSTED_PROXY_COUNT=0` e um request com `X-Forwarded-For: 1.2.3.4, 203.0.113.5` e `X-Real-Ip: 203.0.113.5`, quando `getClientIp` é chamado, então retorna o valor de `X-Real-Ip` ou `"127.0.0.1"` (ignora `x-forwarded-for` completamente).
- [x] **CA03:** Dado que `x-forwarded-for` contém um valor inválido (ex.: `" "`, `"not-an-ip, 203.0.113.5"` ou `"not-an-ip"`) na posição calculada, quando `getClientIp` tenta usar o IP, então valida com `isIP` e cai para `"127.0.0.1"` sem lançar exceção.
- [x] **CA04 (não regressão):** Dado que a rota de ingestão recebe requests acima do limite configurado, quando `checkIngestRateLimit` é chamado, então retorna `allowed: false` e a rota responde com `429`; o comportamento é idêntico ao atual para deploys no Firebase Hosting.

## O que a atividade não inclui

- Validação de IPs privados na lista de proxies (ex.: bloquear `x-forwarded-for` com IPs RFC1918 nas posições confiáveis): motivo: o escopo é apenas corrigir a posição lida, não implementar uma lista de IPs de proxies confiáveis (seria necessário para ambientes muito controlados).
- Mudança no rate limit de outras rotas além de ingestão: motivo: `checkIngestRateLimit` é a única chamada atual; outros rate limits podem usar a função corrigida sem mudança adicional.

### Considerado para o futuro (P2)

- Configuração de lista explícita de IPs de proxies confiáveis (`TRUSTED_PROXY_IPS`) para ambientes Cloud Run com IP de ingress fixo.
- Logging estruturado do IP usado no rate limit para auditoria de abusos.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual o valor correto de `TRUSTED_PROXY_COUNT` para um deploy em Cloud Run atrás do Firebase Hosting? O Firebase Hosting adiciona 1 hop; o Cloud Run adiciona mais 1? Confirmar na documentação do Firebase Hosting sobre `x-forwarded-for`. | Dev | Sim | Para proxy único (Cloud Run direto ou rewrite direto no edge) usar `TRUSTED_PROXY_COUNT=1`. Para Cloud Run atrás do Firebase Hosting (Fastly CDN + frontend do Cloud Run, 2 hops), usar `TRUSTED_PROXY_COUNT=2` e restringir o ingress do Cloud Run para evitar acesso direto ao domínio `.run.app`. Documentado em `docs/deploy-producao.md`. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | IP correto com `TRUSTED_PROXY_COUNT=1` | unit | CA01 | Chamar `getClientIp` com request mockado contendo `X-Forwarded-For: 1.2.3.4, 203.0.113.5` e `TRUSTED_PROXY_COUNT=1`. | Retorna `"203.0.113.5"`. |
| CT02 | IP forjado bloqueado com `TRUSTED_PROXY_COUNT=1` | unit | CA01 | Request com `X-Forwarded-For: evil-forged, 203.0.113.5` e `TRUSTED_PROXY_COUNT=1`. | Retorna `"203.0.113.5"`, não `"evil-forged"`. |
| CT03 | Fallback para `x-real-ip` com `TRUSTED_PROXY_COUNT=0` | unit | CA02 | Request sem `X-Forwarded-For`, com `X-Real-Ip: 203.0.113.5` e `TRUSTED_PROXY_COUNT=0`. | Retorna `"203.0.113.5"`. |
| CT04 | IP inválido cai para `127.0.0.1` | unit | CA03 | Request com `X-Forwarded-For: not-an-ip` e `TRUSTED_PROXY_COUNT=1`. | `isIP("not-an-ip") === 0`; retorna `"127.0.0.1"`. |
| CT05 | Rate limit 429 preservado | unit / integração | CA04 | Executar `typecheck`, `lint`, `test`; verificar testes existentes de rate limit. | `0` erros; testes de rate limit passam. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/lib/rate-limit.ts`
  - `apps/lousa-viva/src/lib/env.ts`
- Referências externas:
  - [OWASP: IP Spoofing via X-Forwarded-For](https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Input_Validation_Testing/19-Testing_for_HTTP_Incoming_Requests)
  - [Firebase Hosting — cabeçalhos adicionados pelo CDN](https://firebase.google.com/docs/hosting/manage-hosting-resources)
- Protótipo / mockup: N/A
- Discussões relacionadas: Auditoria de segurança do AulaPlay em 2026-12-22.
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
