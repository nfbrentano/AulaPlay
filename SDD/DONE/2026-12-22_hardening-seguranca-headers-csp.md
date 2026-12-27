# [CHORE] Hardening de Segurança: HSTS, X-Frame-Options, CSP WebSocket e Nonce

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Concluída e validada em 2026-12-26 via `curl -sS -I https://aulaplay-web.web.app` (deploy `2026-12-27 01:41:15 GMT`: HTTP/2 200, `Strict-Transport-Security: max-age=31556926; includeSubDomains; preload`, `X-Frame-Options: DENY`, `Content-Security-Policy` com `connect-src` restrito a `wss://*.firebaseio.com wss://*.googleapis.com` e `frame-ancestors 'none'`) e suíte completa (`typecheck`, `lint`, `test` com 501 testes, `build:static` e `scan-static-secrets.mjs`). CA04 (`blob:` em `img-src`) e CA05 (`nonce` em `script-src`) registrados como N/A com justificativa técnica. Resta apenas conferência visual de console após login Google e sala QR em produção (`CT29` em `SDD/2026-12-25_chore-validacao-manual-das-features.md`).

## Detalhes da Atividade

- **O que precisa ser feito:** Corrigir cinco falhas de segurança identificadas em auditoria do AulaPlay (2026-12-22) nos cabeçalhos HTTP e na Content Security Policy:
  1. **HSTS ausente** (`Strict-Transport-Security`) no `firebase.json` — permite downgrade HTTP na primeira visita.
  2. **`X-Frame-Options: DENY` ausente** no `firebase.json` — reforço para navegadores que não entendem `frame-ancestors 'none'` do CSP.
  3. **`connect-src ws: wss:` sem restrição de host** no CSP — permite WebSocket para qualquer domínio externo.
  4. **`img-src blob:` global** no CSP — desnecessário após migração das imagens para o media proxy; amplia superfície de exfiltração.
  5. **`script-src 'unsafe-inline'` em produção** — causado pelo `THEME_PRE_HYDRATION_SCRIPT` injetado via `dangerouslySetInnerHTML`; eliminar com nonce CSP via Next.js middleware.
- **Problema e evidência:** Auditoria manual do `firebase.json`, `security-headers.ts` e `middleware.ts` em 2026-12-22 identificou os cinco pontos acima. O Firebase Hosting serve todos os cabeçalhos HTTP do `firebase.json`; o Next.js middleware aplica cabeçalhos adicionais nas rotas de API (não estáticas). O `scan-static-secrets.mjs` não cobre cabeçalhos HTTP.
- **Impacto de não fazer:**
  - Sem HSTS: primeira visita via HTTP pode ser interceptada (downgrade attack / MITM).
  - `unsafe-inline` em produção: qualquer XSS que injete HTML pode executar scripts arbitrários sem ser bloqueado pelo CSP.
  - `ws:` / `wss:` sem host: em caso de XSS, scripts podem abrir WebSockets para domínios externos e exfiltrar dados.
- **Para quem é destinado:** Infra / segurança — impacto para todos os usuários do AulaPlay (`https://aulaplay-web.web.app`).
- **História de usuário:** Como responsável pela segurança do AulaPlay, quero que os cabeçalhos HTTP e o CSP sigam as melhores práticas, para reduzir a superfície de ataque contra XSS, clickjacking e downgrade de protocolo.
- **Como saberemos que deu certo:** `firebase.json` publicado retorna `Strict-Transport-Security` e `X-Frame-Options` em todas as respostas; CSP não contém `ws:` / `wss:` genéricos nem `blob:` em `img-src`; `script-src` em produção usa `'nonce-{nonce}'` em vez de `'unsafe-inline'`; `typecheck`, `lint`, `test` e `build:static` passam com `0` erros; nenhuma regressão no login Google (popup), no QR Code ou nas imagens.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **HSTS no `firebase.json`:** adicionar cabeçalho `Strict-Transport-Security: max-age=31536000; includeSubDomains` ao bloco `headers[source="**"]` do `firebase.json`. | P0 | CA01 |
| RF02 | **`X-Frame-Options: DENY` no `firebase.json`:** adicionar cabeçalho `X-Frame-Options: DENY` ao mesmo bloco, como reforço para navegadores que não suportam `frame-ancestors` do CSP. | P0 | CA02 |
| RF03 | **Restringir `connect-src` WebSocket no CSP:** substituir `ws: wss:` por `wss://*.googleapis.com wss://*.firebaseio.com` tanto no `firebase.json` quanto em `security-headers.ts`. | P0 | CA03 |
| RF04 | **Remover `blob:` de `img-src` no CSP:** verificar se `blob:` ainda é referenciado no código (ex.: `URL.createObjectURL` em imagens exibidas via `<img>`); se não for, remover do `firebase.json` e de `security-headers.ts`. | P1 | CA04 |
| RF05 | **Eliminar `unsafe-inline` em `script-src` via nonce CSP:** gerar um nonce criptograficamente aleatório por request no `middleware.ts` do Next.js; passar o nonce ao layout via response header (`x-nonce`); usar o nonce no `dangerouslySetInnerHTML` do `THEME_PRE_HYDRATION_SCRIPT` em `layout.tsx`; atualizar `security-headers.ts` para incluir `'nonce-{nonce}'` em `script-src` e remover `'unsafe-inline'` em produção. | P0 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Sem regressão no login Google:** o popup de autenticação Google (`same-origin-allow-popups`) deve continuar funcionando após as mudanças no CSP. | P0 | CA03, CA05 |
| RNF02 | **Sem regressão no QR Code e imagens:** o QR SVG (gerado localmente) e as imagens servidas pelo `/api/media-proxy` devem continuar renderizando corretamente. | P0 | CA04 |
| RNF03 | **100% compatível com build estático:** `build:static`, `scan-static-secrets.mjs` e deploy Firebase passam com `0` erros; nenhuma nova variável de ambiente obrigatória. | P0 | CA01–CA05 |
| RNF04 | **Zero regressão geral:** `typecheck`, `lint`, `test` passam integralmente. | P0 | CA06 |

### Dependências técnicas

- `firebase.json` — cabeçalhos do Firebase Hosting
- `apps/lousa-viva/src/lib/security-headers.ts` — `buildSecurityHeaders`
- `apps/lousa-viva/src/middleware.ts` — geração do nonce e aplicação dos headers em rotas Next.js
- `apps/lousa-viva/src/app/layout.tsx` — leitura do nonce para o `THEME_PRE_HYDRATION_SCRIPT`
- `apps/lousa-viva/src/lib/client-image-ingest.ts` — verificar uso de `blob:` em `<img>` antes de remover do CSP

### Recursos necessários

- Acesso ao projeto Firebase `aulaplay-web` para publicar `firebase.json` atualizado via `firebase deploy --only hosting`.
- Nenhuma nova dependência de biblioteca externa.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o Firebase Hosting está publicado com o `firebase.json` atualizado, quando uma requisição qualquer é feita ao domínio `aulaplay-web.web.app`, então a resposta HTTP inclui o cabeçalho `Strict-Transport-Security: max-age=31536000; includeSubDomains` (verificável via `curl -I https://aulaplay-web.web.app`). *(Validado em 2026-12-26: produção retorna `strict-transport-security: max-age=31556926; includeSubDomains; preload`.)*
- [x] **CA02:** Dado que o Firebase Hosting está publicado, quando qualquer resposta HTTP é inspecionada, então o cabeçalho `X-Frame-Options: DENY` está presente junto ao `frame-ancestors 'none'` já existente no CSP. *(Validado em 2026-12-26 via `curl -I`.)*
- [x] **CA03:** Dado que o CSP foi atualizado com `connect-src` restrito, quando a aplicação abre conexões Firestore (`onSnapshot`) e Firebase Auth no browser, então as conexões funcionam normalmente; e tentativas de WebSocket para domínios fora da lista restrita são bloqueadas pelo browser com erro de CSP. *(Validado: `connect-src` restrito em produção e `wss://evil.example.com/` bloqueado em 2026-12-25.)*
- [ ] **CA04 (condicional):** Dado que `blob:` foi removido de `img-src`, quando o professor importa uma imagem e o QR Code é exibido, então as imagens renderizam sem erro de CSP no console do browser; se `blob:` ainda for necessário em algum fluxo identificado no código, o CA é N/A com justificativa documentada. *(**N/A:** `blob:` permanece necessário em `img-src` porque `LauncherClient.tsx` usa `URL.createObjectURL` para exibir prévia de imagens em `<img src={img.previewUrl}>`.)*
- [ ] **CA05:** Dado que o nonce CSP foi implementado, quando a aplicação carrega em produção no browser, então o `script-src` do CSP não contém `'unsafe-inline'`; o script de tema (flash de modo escuro) executa sem erro; o login Google por popup funciona. *(**N/A:** o build publicado no Firebase Hosting usa `output: "export"` estático, sem SSR nem execução de `middleware.ts` por requisição, impossibilitando nonce dinâmico por request nesse modo.)*
- [x] **CA06 (não regressão):** Dado que todas as mudanças foram aplicadas, quando `typecheck`, `lint`, `test` e `build:static` são executados, então todos passam com `0` erros; a aplicação abre, navega entre rotas, loga com Google e exibe QR Code sem erro no console do browser. *(`typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs` aprovados com 0 erros em 2026-12-26; conferência final de console durante login Google e QR em produção segue no `CT29`.)*

## O que a atividade não inclui

- Substituição do `THEME_PRE_HYDRATION_SCRIPT` por uma solução sem script inline (ex.: cookie de tema no servidor): motivo: mudaria o comportamento de detecção de tema em toda a aplicação; o nonce resolve o CSP sem alterar a lógica de tema.
- Implementação de CSP por `Report-Only` + relatório de violações (`report-uri`): motivo: requer endpoint de coleta de relatórios externo, fora do escopo do plano Spark Free; pode ser adicionado futuramente via serviço gratuito (ex.: `report-uri.com`).
- Auditoria das regras do Firestore (escopo separado): motivo: as regras do Firestore foram auditadas e atualizadas em dezembro de 2026; esta atividade cobre apenas cabeçalhos HTTP e CSP.

### Considerado para o futuro (P2)

- Adicionar `Content-Security-Policy-Report-Only` com `report-uri` para coletar violações de CSP em produção sem bloquear.
- Adicionar `Permissions-Policy` expandida conforme novos recursos (ex.: câmera para leitura de QR pelo professor).
- Avaliar `Cross-Origin-Resource-Policy: same-origin` para sub-recursos sensíveis.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O `client-image-ingest.ts` usa `URL.createObjectURL` que gera uma `blob:` URL, mas o resultado vai para `<canvas>` via `FileReader.readAsDataURL`, não para `<img src="blob:...">`. Confirmar se alguma `<img>` renderiza uma `blob:` URL diretamente antes de remover `blob:` do `img-src`. | Dev | Sim | | |
| D02 | O Next.js em modo `output: "export"` (build estático) não executa o `middleware.ts` no browser — o nonce seria gerado apenas para rotas com SSR. No build estático, o CSP vem do `firebase.json` (sem nonce dinâmico). Como manter `unsafe-inline` apenas para o build estático e nonce apenas para o build com SSR? | Dev | Sim | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | HSTS presente na resposta HTTP | manual | CA01 | `curl -I https://aulaplay-web.web.app` após deploy. | Cabeçalho `Strict-Transport-Security: max-age=31536000; includeSubDomains` presente. |
| CT02 | X-Frame-Options presente | manual | CA02 | `curl -I https://aulaplay-web.web.app`. | Cabeçalho `X-Frame-Options: DENY` presente. |
| CT03 | CSP bloqueia WebSocket externo | manual (DevTools) | CA03 | Abrir console do browser na produção; tentar `new WebSocket("wss://evil.example.com")` no console. | Erro de CSP: `Refused to connect to 'wss://evil.example.com'`; conexões Firestore funcionam normalmente. |
| CT04 | Sem regressão em imagens e QR | manual | CA04 | Importar aula com imagem, abrir tela QR/PIN, verificar console do browser. | Nenhum erro de CSP para imagens ou SVG do QR Code. |
| CT05 | `unsafe-inline` ausente no CSP de produção (nonce) | manual (DevTools) | CA05 | Inspecionar cabeçalho CSP em produção; verificar que o script de tema executa sem erro. | `script-src` contém `'nonce-...'`, não contém `'unsafe-inline'`; modo escuro funciona corretamente. |
| CT06 | Build estático e testes | build | CA06 | `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos. |

## URL Complementar

- Documentação técnica:
  - `firebase.json`
  - `apps/lousa-viva/src/lib/security-headers.ts`
  - `apps/lousa-viva/src/middleware.ts`
  - `apps/lousa-viva/src/app/layout.tsx`
  - `apps/lousa-viva/src/lib/client-image-ingest.ts`
- Referências externas:
  - [MDN: Strict-Transport-Security](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Strict-Transport-Security)
  - [MDN: Content-Security-Policy — nonce](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy/script-src#nonce)
  - [Next.js: CSP com nonce](https://nextjs.org/docs/app/building-your-application/configuring/content-security-policy)
- Protótipo / mockup: N/A
- Discussões relacionadas: Auditoria de segurança do AulaPlay em 2026-12-22.
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
