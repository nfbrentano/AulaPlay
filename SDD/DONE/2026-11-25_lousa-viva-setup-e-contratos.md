# [CHORE] Setup do Projeto Independente Lousa Viva, Contratos Canônicos e Proxy de Mídia

> **Status:** Concluído
> **Autor:** Equipe Stacy Add-ons · **Revisor:** Equipe Stacy Add-ons · **Criada em:** 2026-11-25 · **Atualizada em:** 2026-11-25

## Detalhes da Atividade

- **O que precisa ser feito:** Estruturar a base técnica independente da aplicação web apartada **Lousa Viva** (monorepo com pacote de contratos validados em runtime, aplicação web + BFF e endpoint seguro de proxy de imagens) sem qualquer acoplamento ao repositório, banco de dados ou ciclo de deploy da plataforma E-Stacy.
- **Problema e evidência:** Conforme o diagnóstico de produto (`beta.e-stacy.com.br`), os novos módulos de última milha precisam evoluir com velocidade e zero risco de regressão sobre a plataforma principal. Hoje não existe estrutura base, contrato compartilhado de dados de aula/jogo nem mecanismo seguro para projetar imagens do acervo (+59 mil imagens) em um domínio apartado sem bloqueio de CORS ou riscos de SSRF/XSS.
- **Impacto de não fazer:** As features de ingestão, extração de quiz, arena de jogo e modo QR Code ficariam sem contratos padronizados, gerando retrabalho entre frontend, BFF e integração futura com a E-Stacy, além de imagens quebradas na projeção.
- **Para quem é destinado:** Desenvolvedores do produto Lousa Viva e engenheiros da E-Stacy que consumirão os contratos de integração.
- **História de usuário:** Como desenvolvedor dos add-ons da E-Stacy, quero uma base de projeto independente com contratos canônicos validados e proxy seguro de mídia, para desenvolver e integrar o Lousa Viva de forma desacoplada e previsível.
- **Como saberemos que deu certo:** Build, lint e suíte de testes de contrato executando com `0` erros em `< 30s`; `100%` dos schemas validados via testes automatizados; proxy de mídia servindo imagens permitidas com `< 300ms` e bloqueando `100%` das URLs não assinadas ou fora da allowlist.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Inicializar estrutura do repositório independente com workspace para `packages/*` (incluindo `packages/contracts` e futuros pacotes como `packages/stacy-connector`) e `apps/lousa-viva` (Next.js App Router + TypeScript strict + Tailwind CSS). | P0 | CA01 |
| RF02 | Definir e exportar schemas Zod e tipos TypeScript canônicos: `CanonicalLessonPayload`, `CanonicalSlide`, `GameDeck`, `GameQuestion`, `GameSession` (`sessionId`, `hostSecretHash`, `gameDeck`, `source`, `returnUrl?`, `callbackWebhook?`, `createdAt`, `expiresAt`) e `GameSessionSummary`. | P0 | CA02, CA03 |
| RF03 | Implementar sanitizador de entrada de texto/HTML para remover tags potencialmente perigosas antes da persistência ou exibição na lousa. | P0 | CA04 |
| RF04 | Implementar endpoint `GET /api/media-proxy` com assinatura HMAC-SHA256, allowlist de hosts e validação de `Content-Type` para exibir imagens das aulas na página apartada, exportando também o helper server-side `signMediaUrl` para reutilização na camada de ingestão. | P0 | CA05, CA06, CA07 |
| RF05 | Configurar middleware de headers de segurança (`CSP` com `frame-ancestors 'none'` por padrão, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`) e endpoint `GET /api/health`. | P1 | CA01, CA08 |
| RF06 | Configurar camada abstrata de armazenamento efêmero de sessão/cache (`SessionStore`) com implementação em memória para desenvolvimento local e adaptador Redis (TTL configurável até 24h) para produção. | P1 | CA09 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | TypeScript em modo `strict: true` com `0` erros de compilação e `0` usos de `any` implícito em `packages/contracts`. | P0 | CA01, CA02 |
| RNF02 | `/api/media-proxy` deve rejeitar arquivos maiores que `5 MB`, bloquear `image/svg+xml` e recusar redirecionamentos para domínios fora da allowlist (proteção anti-SSRF/XSS). | P0 | CA06, CA07 |
| RNF03 | Respostas válidas do `/api/media-proxy` devem incluir `Cache-Control: public, max-age=86400, immutable`. | P1 | CA05 |
| RNF04 | Nenhuma variável de segredo (`MEDIA_PROXY_SECRET`, tokens) pode ser exposta em bundles client-side ou gravada em logs. | P0 | CA08 |

### Dependências técnicas

- Node.js >= 20 LTS e gerenciador de pacotes (`pnpm`).
- Especificação de produto [docs/specs/02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md).

### Recursos necessários

- Lista de domínios permitidos para `ALLOWED_MEDIA_HOSTS` (ex.: CDN da E-Stacy, domínios de demonstração) e `ALLOWED_STACY_ORIGINS`.
- Definição de variáveis de ambiente locais (`.env.example`) para `MEDIA_PROXY_SECRET`, `REDIS_URL` (opcional em dev) e `ALLOWED_STACY_ORIGINS`.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o repositório foi clonado e as dependências instaladas, quando executo os comandos de typecheck, lint, testes e build e consulto `GET /api/health`, então todos finalizam com sucesso (`exit code 0`) e `/api/health` responde HTTP `200` com `{ "status": "ok" }`.
- [x] **CA02:** Dado um JSON válido seguindo a versão `"1.0"` de `CanonicalLessonPayload` (com título, metadados BNCC e slides), quando submeto o objeto ao schema Zod de validação, então o parse retorna sucesso preservando todos os campos tipados.
- [x] **CA03:** Dado um payload com `slides` vazio (`[]`), `schemaVersion` diferente de `"1.0"` ou `GameQuestion` com apenas 1 alternativa, quando submeto ao validador de contrato, então a validação falha retornando lista legível dos campos inválidos.
- [x] **CA04:** Dado um slide contendo `<script>alert(1)</script>` ou atributos `onerror=` no título ou enunciado, quando passa pelo sanitizador de contratos, então todo código executável/tag HTML é removido mantendo apenas o texto seguro.
- [x] **CA05:** Dado uma URL HTTPS pertencente à `ALLOWED_MEDIA_HOSTS` que retorna `image/png` menor que `5 MB` acompanhada de assinatura HMAC válida (`sig`), quando faço `GET /api/media-proxy?url=...&sig=...`, então recebo HTTP `200`, os bytes da imagem e o header `Cache-Control: public, max-age=86400, immutable`.
- [x] **CA06:** Dado uma requisição a `GET /api/media-proxy` com assinatura `sig` ausente/inválida ou apontando para host fora da allowlist (incluindo `127.0.0.1`, `localhost` ou `169.254.169.254`), quando a rota é chamada, então a API rejeita imediatamente com HTTP `403` sem efetuar requisição externa.
- [x] **CA07:** Dado uma URL assinada na allowlist que retorna `image/svg+xml`, `text/html` ou payload superior a `5 MB`, quando faço `GET /api/media-proxy`, então a rota bloqueia a resposta retornando HTTP `415` ou `413` e não repassa o conteúdo ao cliente.
- [x] **CA08:** Dado qualquer resposta HTTP das rotas da aplicação web, quando inspeciono os headers da resposta, então estão presentes `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` e política `Content-Security-Policy` configurada, sem exposição de segredos no HTML ou bundle JS.
- [x] **CA09:** Dado um registro salvo no `SessionStore` com TTL configurado (ex.: 2 segundos em teste), quando consulto antes da expiração o valor é retornado, e quando consulto após a expiração o retorno é `null` (não deve permanecer persistido indefinidamente).

## O que a atividade não inclui

- Implementação dos adaptadores de ingestão (Demo, PDF/PPTX, Bookmarklet, `postMessage`, API E-Stacy): motivo: outra iniciativa (coberta na SDD de ingestão híbrida).
- Algoritmo de extração de perguntas (`QuizExtractor`) ou chamadas de IA: motivo: outra iniciativa (coberta na SDD do `QuizExtractor`).
- Telas de jogo, Lobby ou servidor WebSocket em tempo real: motivo: outra iniciativa (cobertas nas SDDs de Arena e Modo QR Code).
- Provisionamento de infraestrutura em nuvem / domínio customizado: motivo: prematuro nesta etapa inicial (será feito no go-live).

### Considerado para o futuro (P2)

- Reutilização do pacote `packages/contracts` por outros add-ons do ecossistema (Add-on 1 Stacy Inclusiva, Add-on 3 Stacy Scan, Add-on 4 FamíliaZap).
- Transformação/redimensionamento sob demanda de imagens no `/api/media-proxy` para otimizar consumo em 3G escolar.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | Qual é o domínio exato da CDN de imagens atualmente usado pela `beta.e-stacy.com.br` para incluir em `ALLOWED_MEDIA_HOSTS`? | dev / PO | Não (pode ser configurável por env var) | A confirmar com time E-Stacy |
| D02 | O app independente será hospedado em subdomínio próprio (`lousa.e-stacy.com.br`) ou domínio apartado (`lousa.stacy-addons.app`) no MVP? | PO | Não | Configurável via env var `NEXT_PUBLIC_APP_URL` |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Verificação de saúde e build do monorepo | integração | CA01 | Executar `pnpm typecheck && pnpm lint && pnpm test && pnpm build`, subir servidor local e chamar `GET /api/health`. | Comandos retornam código `0` e `/api/health` responde `200 { "status": "ok" }`. |
| CT02 | Validação de contrato canônico válido | unit | CA02 | Passar fixture completo de aula com 22 slides e códigos BNCC para `CanonicalLessonPayloadSchema.parse`. | Parse bem-sucedido sem perda de campos ou alteração de tipos. |
| CT03 | Validação de contratos inválidos e casos-limite | unit | CA03 | Submeter payload sem slides, versão `"2.0"`, questão com 1 alternativa e enunciado vazio. | Schemas lançam `ZodError` identificando cada campo inválido. |
| CT04 | Sanitização contra XSS | unit | CA04 | Passar strings com `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>` e texto normal com acentos PT-BR. | Tags/eventos removidos; texto legível em PT-BR preservado integralmente. |
| CT05 | Proxy de mídia com assinatura e host válidos | integração | CA05 | Gerar assinatura HMAC com segredo de teste para mock server na allowlist retornando PNG de 50KB e chamar `GET /api/media-proxy`. | HTTP `200`, payload binário idêntico e `Cache-Control` com `max-age=86400`. |
| CT06 | Bloqueio anti-SSRF e assinatura inválida | integração | CA06 | Chamar `/api/media-proxy` sem `sig`, com `sig` adulterada e com URL `http://169.254.169.254/latest/meta-data`. | HTTP `403` em todos os casos e 0 chamadas de saída registradas no mock/fetch. |
| CT07 | Bloqueio de SVG e arquivo acima do limite | integração | CA07 | Assinar URLs de mock retornando `image/svg+xml` e `image/png` de `6 MB` e chamar `/api/media-proxy`. | HTTP `415` para SVG e HTTP `413` para imagem > 5 MB. |
| CT08 | Verificação de headers de segurança e ausência de segredos | integração | CA08 | Fazer `GET /` e inspecionar response headers e arquivos gerados em `.next/static`. | Headers `nosniff`, `no-referrer` e `CSP` presentes; string `MEDIA_PROXY_SECRET` ausente dos assets públicos. |
| CT09 | Expiração automática no `SessionStore` | unit | CA09 | Salvar objeto com TTL de 1s no `SessionStore`, ler imediatamente e ler novamente após 1.2s. | Primeira leitura retorna objeto; segunda leitura retorna `null`. |

## URL Complementar

- Documentação técnica: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md)
- Protótipo / mockup: N/A (atividade fundacional de arquitetura e contratos sem telas finais).
- Discussões relacionadas: Diagnóstico de Produto — E-Stacy (Beta), módulo 2 (Lousa Viva).
- Referências de design: N/A (coberto na SDD de Lobby e Arena).
- Requisitos originais: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md) (Seções 2, 5, 8 e 9).
- Issue / PR relacionado: A criar na abertura da sprint 1.
