# [FEAT] Ingestão Híbrida de Aulas, Conector Plug-and-Play e Simulador E-Stacy

> **Status:** Concluído
> **Autor:** Equipe Stacy Add-ons · **Revisor:** Equipe Stacy Add-ons · **Criada em:** 2026-11-25 · **Atualizada em:** 2026-11-25

## Detalhes da Atividade

- **O que precisa ser feito:** Construir a camada híbrida de busca/recebimento de dados de aulas na página apartada do Lousa Viva — permitindo uso **100% independente no MVP** (Catálogo Demo, Importação de JSON/Texto/PDF/PPTX e Bookmarklet de piloto) e **integração plug-and-play** com o botão "Apps" da E-Stacy (`postMessage` Nível 1 via nova aba `window.opener` sem backend e Deep Link + API Read-Only Nível 2), acompanhada de um simulador local do player E-Stacy para testes ponta a ponta.
- **Problema e evidência:** A E-Stacy (`beta.e-stacy.com.br`) ainda não expõe uma API pública dedicada para add-ons externos e o produto Lousa Viva não pode ficar bloqueado esperando sprints no backend principal. Ao mesmo tempo, quando a E-Stacy decidir plugar o botão "Apps", a integração precisa ser trivial (poucas linhas de código) e segura.
- **Impacto de não fazer:** O Lousa Viva dependeria de alterações prévias na E-Stacy para ser testado em pilotos escolares ou apresentado em vendas B2B/B2G, ou exigiria reescrita quando a integração oficial acontecesse.
- **Para quem é destinado:** Professores (uso via página apartada, bookmarklet ou botão "Apps"), time comercial B2B/B2G (demos rápidas) e engenheiros da E-Stacy (integração plug-and-play).
- **História de usuário:** Como professor usando uma aula da E-Stacy (ou um material próprio), quero abrir a aula no Lousa Viva em 1 clique ou por importação simples, para gerar o jogo imediatamente sem precisar digitar perguntas manualmente.
- **Como saberemos que deu certo:** `100%` dos 5 canais de entrada (Demo, Importação, Bookmarklet, `postMessage` Nível 1 e Deep Link Nível 2) convertendo dados para o mesmo `CanonicalLessonPayload` e redirecionando para o Lobby em `< 2s` (excluindo tempo de upload/IA); conector Nível 1 integrável na E-Stacy com `< 35` linhas de código e `0` dependências externas.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Criar página inicial Launcher (`/`) com 4 caminhos claros: (a) Testar com 4 Aulas Demo prontas, (b) Importar Aula (colar texto/JSON ou enviar arquivo `.pdf`/`.pptx`/`.json`/`.txt`), (c) Conectar com E-Stacy (botão arrastável do Bookmarklet + instruções em 2 passos), e (d) Entrar como Aluno via PIN de 6 dígitos redirecionando para `/j/{pin}`; exibir estado visual de carregamento/skeleton durante a extração (inclusive fallback IA). | P0 | CA01, CA02, CA12 |
| RF02 | Implementar `POST /api/ingest/payload` recebendo `CanonicalLessonPayload` (até `512 KB` validados em bytes reais no servidor), validando com Zod, sanitizando texto, validando `returnUrl` (`https:` em `ALLOWED_STACY_ORIGINS`, ou `http://localhost` em dev) e `callbackWebhook`, assinando `imageUrl` apenas para hosts em `ALLOWED_MEDIA_HOSTS` (preservando assets locais `/demos/...` e descartando silenciosamente hosts não autorizados), invocando `QuizExtractor` (mapeando `NO_EXTRACTABLE_CONTENT` → `422` e `AI_EXTRACTION_UNAVAILABLE` → `503`), salvando `GameSession` no `SessionStore` (TTL 24h) com cookie `hostSecret` (`HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`; `Secure` em produção) e retornando HTTP `201` com `{ sessionId, gameDeck }`. Expor também `GET /api/sessions/[sessionId]` e `GET /api/decks/[deckId]` para leitura do deck e metadados no Lobby e Resultados sem expor `hostSecretHash` nem `callbackWebhook.token`. | P0 | CA02, CA03, CA13 |
| RF03 | Implementar `POST /api/ingest/document` suportando upload `multipart/form-data` de `.pdf`, `.pptx`, `.json` e `.txt` (até `15 MB`) e `application/json` (`{ text, title? }`) para texto colado; diferenciar `.pptx` válido de `.zip` genérico inspecionando estrutura OOXML (`ppt/presentation.xml` + `ppt/slides/`), ordenar slides pela ordem oficial em `ppt/presentation.xml` (`p:sldIdLst` + `ppt/_rels/presentation.xml.rels`), quebrar texto colado/`.txt` de forma determinística (`---` ou `Slide N`, fallback por parágrafos/slide único) e normalizar para `CanonicalLessonPayload`. | P0 | CA04, CA05 |
| RF04 | Implementar página `/launch` (Server Component injetando `ALLOWED_STACY_ORIGINS` ao Client Component) e cliente de handshake `postMessage` (Nível 1) exclusivamente via nova aba (`window.opener`): lê `nonce` e `openerOrigin` opcional (validado contra `ALLOWED_STACY_ORIGINS`), envia `LOUSA_READY` com `nonce` exclusivamente para origens autorizadas (nunca `"*"`, com reenvio a cada `500ms` até receber resposta ou atingir timeout de `10s`), valida `event.origin` contra `ALLOWED_STACY_ORIGINS` e `nonce`, recebe `STACY_LESSON_PAYLOAD`, envia `LOUSA_ACK`, ingere em `POST /api/ingest/payload` (com skeleton de progresso) e abre `/lobby/{sessionId}` automaticamente. | P0 | CA06, CA07 |
| RF05 | Implementar pacote `packages/stacy-connector` contendo: (a) função `launchLousaViva(lessonPayload, lousaOrigin)` (`< 5 KB` gzip, `0` deps) abrindo nova aba via `window.open(url, "_blank")` (sem `windowFeatures` que forcem popup), passando `openerOrigin` na URL e timeout de cleanup de `15s`; (b) Bookmarklet (`< 4 KB`) para pilotos em `beta.e-stacy.com.br` (e `localhost` em dev) validando domínio, extraindo slides do DOM com fallback genérico e enviando `CanonicalLessonPayload` (`source: "bookmarklet"`) via o mesmo handshake `window.open` + `postMessage` (evitando bloqueio CORS/CSP); e (c) guia de integração de 1 página em `packages/stacy-connector/README.md` (Nível 1 e Nível 2). | P1 | CA06, CA10, CA14 |
| RF06 | Implementar fluxo Nível 2 em `/launch?lessonId=...&token=...&returnUrl=...` (suportando também leitura opcional de `#token=...` no fragmento) + `POST /api/ingest/stacy`: valida `lessonId` (regex estrita `^[a-zA-Z0-9_-]{1,128}$` + `encodeURIComponent`), valida `returnUrl` já na entrada de `/launch` antes de renderizar qualquer link de retorno (rejeitando `javascript:` e origens fora de `ALLOWED_STACY_ORIGINS`), limpa imediatamente o `token` da barra de endereços via `history.replaceState`, consulta `GET {STACY_API_BASE_URL}/api/v1/external/lessons/{lessonId}` com `Authorization: Bearer {token}`, mapeia resposta em `mapStacyResponse.ts` e cria sessão preservando `returnUrl` validada. | P1 | CA08, CA09 |
| RF07 | Criar página de desenvolvimento/validação `/dev/stacy-simulator` e rota mock da API E-Stacy habilitadas apenas quando `NODE_ENV !== "production"` ou `ENABLE_STACY_SIMULATOR=true`, retornando HTTP `404` quando desabilitadas; simula o player de slides da E-Stacy com o botão "Apps → Lousa Viva" testando Nível 1 (`postMessage`) e Nível 2 (Deep Link + mock API). | P1 | CA06, CA08, CA15 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Rate limiting em todas as rotas `/api/ingest/*` (`payload`, `document`, `stacy`) usando `SessionStore` (memória em dev / Redis em prod): padrão `20` requisições por IP a cada `10` minutos (configurável via env var para testes), respondendo HTTP `429 RATE_LIMITED` com header `Retry-After` sem acionar extração ou IA. | P0 | CA11 |
| RNF02 | Nível 2 (`/api/ingest/stacy`) deve aplicar timeout de `6000ms` por tentativa via `AbortController` (sem retry em timeout) e no máximo `1` retry curto apenas em HTTP `502/503/504` (teto total `<= 12s`), mapeando `401/403` → `401`/`403`, `404` → `404` e `5xx`/timeout → `502`; nunca gravar o `token` JWT em logs de aplicação ou acesso (incluindo `searchParams` de `/launch`), banco de dados ou `localStorage`. | P0 | CA08, CA09 |
| RNF03 | O handshake `postMessage` deve encerrar com mensagem amigável de timeout após `10 segundos` caso a janela de origem não responda (conector mantém cleanup de `15s`), oferecendo fallback para importação manual. | P1 | CA07 |
| RNF04 | O pacote `packages/stacy-connector` não pode ter dependências de runtime externas; o módulo `launchLousaViva` deve pesar `< 5 KB` minificado+gzip e o Bookmarklet gerado `< 4 KB`. | P1 | CA10 |
| RNF05 | Proteção anti-*zip bomb* em `/api/ingest/document`: upload `<= 15 MB`, conteúdo descompactado total `<= 50 MB` e no máximo `100` slides em `.pptx`, rejeitando excessos com HTTP `413` ou `400`. | P0 | CA05 |

### Dependências técnicas

- `SDD/2026-11-25_lousa-viva-setup-e-contratos.md` (schemas Zod `CanonicalLessonPayload`, `GameDeck`, `GameSession`, `SessionStore`, `signMediaUrl` e `/api/media-proxy`).
- `SDD/2026-11-25_lousa-viva-quiz-extractor.md` (interface `QuizExtractor.extract(payload)` — pode usar stub determinístico durante desenvolvimento paralelo).

### Recursos necessários

- 4 arquivos JSON de aulas demo cobrindo Fundamental I, Fundamental II e Ensino Médio (incluindo slides 17–22 de quiz e imagens locais em `public/demos/...` ou hosts explicitamente listados em `ALLOWED_MEDIA_HOSTS`, evitando falhas em uso offline).
- Bibliotecas de leitura de documentos no servidor (`unpdf` ou `pdf-parse`, `jszip`, `fast-xml-parser`).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor acessa `/` diretamente sem parâmetros, quando clica em uma das 4 aulas do Catálogo Demo, então a aplicação ingere o payload demo, cria a sessão e redireciona automaticamente para `/lobby/{sessionId}` em `< 2s`.
- [x] **CA02:** Dado que o usuário cola um JSON válido de `CanonicalLessonPayload` (ou envia via `POST /api/ingest/payload`), quando a ingestão é concluída, então a API retorna HTTP `201` com `{ sessionId, gameDeck }`, grava o cookie `HttpOnly` (`SameSite=Lax`) de host, disponibiliza a sessão em `GET /api/sessions/{sessionId}` sem expor `hostSecretHash` nem `callbackWebhook.token`, e abre o Lobby com as perguntas extraídas.
- [x] **CA03:** Dado um request para `POST /api/ingest/payload` com corpo maior que `512 KB` em bytes reais, JSON malformado ou inválido segundo `CanonicalLessonPayloadSchema`, quando processado pelo BFF, então retorna HTTP `413` ou `400` com mensagem clara e não cria sessão no `SessionStore`.
- [x] **CA04:** Dado um arquivo `.pptx` (com ordem oficial definida em `ppt/presentation.xml`), `.pdf`, `.txt`, `.json` válido (menor que `15 MB`) ou texto colado contendo slides com perguntas, quando enviado para `POST /api/ingest/document`, então o adaptador extrai o texto preservando a ordem dos slides/páginas e cria a sessão retornando HTTP `201` com `{ sessionId, gameDeck }`.
- [x] **CA05:** Dado um upload em `POST /api/ingest/document` de arquivo `.exe`/`.zip` não suportado (inclusive `.zip` renomeado para `.pptx` sem estrutura OOXML), arquivo maior que `15 MB`, `.pptx` acima do limite descompactado de `50 MB` / `100` slides, ou PDF sem texto extraível (vazio), quando submetido, então a API rejeita com HTTP `400`, `413` ou `422` exibindo orientação acionável na UI.
- [x] **CA06:** Dado que o Simulador E-Stacy (ou player oficial em origem autorizada) chama `launchLousaViva(lessonPayload)`, quando a nova aba `/launch?mode=postmessage&nonce=...` carrega, então ocorre o handshake `LOUSA_READY` → `STACY_LESSON_PAYLOAD` → `LOUSA_ACK` sem usar `"*"` e o usuário é levado ao Lobby sem nenhuma ação manual adicional.
- [x] **CA07:** Dado que uma página de origem **não autorizada** (fora de `ALLOWED_STACY_ORIGINS`) ou com `nonce` diferente envia `STACY_LESSON_PAYLOAD` via `postMessage`, quando `/launch` recebe o evento, então a mensagem é descartada silenciosamente e a sessão **não** é criada; após 10s sem origem válida exibe tela de erro com botão para voltar à Home.
- [x] **CA08:** Dado que o usuário abre `/launch?lessonId=lsn_8742&token=jwt_valido&returnUrl=...` (com `returnUrl` válida), quando a página inicializa, então o `token` é imediatamente removido da URL do navegador (`window.location.search` sem `token`), o BFF valida `lessonId` (rejeitando padrões inválidos como `../admin` com HTTP `400`), consulta a API configurada em `STACY_API_BASE_URL` e redireciona ao Lobby preservando `returnUrl`.
- [x] **CA09:** Dado que a API da E-Stacy responde `401`/`403` (token expirado/inválido), `404` ou fica indisponível (erro `500`/timeout > 6s), quando `/api/ingest/stacy` é chamado, então retorna erro mapeado (`401`/`403`, `404` ou `502`), exibe tela amigável com botão *"Voltar para a E-Stacy"* (apenas se `returnUrl` passar na validação de origem/protocolo, bloqueando `javascript:` e origens externas) ou *"Importar manualmente"* e não grava o token em nenhum log.
- [x] **CA10:** Dado o build do pacote `packages/stacy-connector`, quando verifico os artefatos gerados, então o módulo `launchLousaViva` tem `< 5 KB` gzipado sem dependências externas, o Bookmarklet gerado tem `< 4 KB` com validação de domínio `e-stacy.com.br` (e `localhost` em dev) e existe o guia de integração `packages/stacy-connector/README.md`.
- [x] **CA11:** Dado que um mesmo IP envia mais de `20` requisições em `10` minutos para qualquer rota em `/api/ingest/*` (`payload`, `document` ou `stacy`), quando a 21ª requisição chega, então o endpoint responde HTTP `429 RATE_LIMITED` com header `Retry-After` sem acionar extração ou IA.
- [x] **CA12:** Dado que o professor ou aluno acessa `/`, quando visualiza o card do Bookmarklet (com instruções em 2 passos) ou preenche o campo de PIN de 6 dígitos, então PINs válidos redirecionam para `/j/{pin}` enquanto formatos inválidos são bloqueados com aviso claro.
- [x] **CA13:** Dado que `QuizExtractor` retorna `NO_EXTRACTABLE_CONTENT` ou `AI_EXTRACTION_UNAVAILABLE`, ou que o payload contém `imageUrl` fora de `ALLOWED_MEDIA_HOSTS` ou asset local `/demos/...`, quando `/api/ingest/*` processa a aula, então os erros são mapeados respectivamente para HTTP `422` e `503`, URLs de mídia não autorizadas são descartadas silenciosamente e assets locais `/demos/...` são preservados sem proxy externo.
- [x] **CA14:** Dado que o Bookmarklet é executado em uma página simulada de domínio permitido (`beta.e-stacy.com.br` ou `localhost`), quando acionado, então extrai os slides visíveis do DOM e envia `CanonicalLessonPayload` (`source: "bookmarklet"`) via `postMessage` para `/launch`; quando executado em domínio fora da allowlist, aborta com alerta claro sem abrir `/launch`.
- [x] **CA15:** Dado que a aplicação roda com `NODE_ENV=production` e `ENABLE_STACY_SIMULATOR` desligada/ausente, quando um cliente acessa `/dev/stacy-simulator` ou sua rota mock de API E-Stacy, então ambos retornam HTTP `404`.

## O que a atividade não inclui

- Alterações no código-fonte real da plataforma `beta.e-stacy.com.br`: motivo: fora do controle direto deste repositório (entregamos apenas o pacote `stacy-connector` e a documentação de integração).
- Incorporação via `iframe` cross-site (`window.parent`) no MVP: motivo: incompatibilidade com cookies `SameSite=Lax`/Safari ITP e necessidade de relaxar `CSP frame-ancestors`; no MVP usamos abertura em nova aba (`window.opener`).
- OCR de imagens escaneadas dentro de PDFs (PDFs compostos apenas de imagens sem camada de texto): motivo: complexo demais agora; no MVP informamos claramente quando o PDF não possui texto selecionável.
- Autenticação de conta de professor ou biblioteca pessoal de aulas salvas no Lousa Viva: motivo: prematuro (a fonte de verdade das aulas continua sendo a E-Stacy).

### Considerado para o futuro (P2)

- Suporte a incorporação via `iframe` (`window.parent`) com `CSP frame-ancestors` dinâmico e autenticação compatível com CHIPS (`Partitioned`) ou token em memória.
- Extensão publicada na Chrome Web Store (evolução do Bookmarklet caso o piloto ganhe escala antes do Nível 1/2).
- Sincronização bidirecional via OAuth2 com a E-Stacy para listar as aulas do professor diretamente dentro da página apartada.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | O endpoint read-only da E-Stacy (Nível 2) retornará o JSON no formato `CanonicalLessonPayload` ou em schema próprio da E-Stacy? | dev (E-Stacy) | Não (isolar mapeador em `mapStacyResponse.ts`) | A alinhar na Fase 2 |
| D02 | Os seletores DOM dos slides no player atual de `beta.e-stacy.com.br` usam estrutura fixa que possa ser inspecionada para calibrar o Bookmarklet? | PO / dev | Não (Bookmarklet tem fallback genérico de texto visível) | A validar durante piloto da Semana 2 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Abertura de aula demo pelo Launcher | e2e | CA01 | Abrir `/`, clicar no card da aula demo "Sistema Solar (6º Ano)". | Redireciona para `/lobby/{sessionId}` em `< 2s` exibindo título da aula e perguntas. |
| CT02 | Ingestão via `POST /api/ingest/payload` válido e leitura da sessão | integração | CA02 | Enviar JSON válido via POST, inspecionar status/body/`Set-Cookie` e chamar `GET /api/sessions/{sessionId}`. | HTTP `201` com `{ sessionId, gameDeck }`, cookie `HttpOnly; SameSite=Lax` presente, e `GET /api/sessions/{sessionId}` retorna sessão sem `hostSecretHash` nem `callbackWebhook.token`. |
| CT03 | Rejeição de payload gigante, malformado ou fora do schema | integração | CA03 | Enviar payload de `600 KB`, JSON quebrado e JSON sem `slides` para `/api/ingest/payload`. | HTTP `413` e `400` respectivamente; nenhuma chave criada no `SessionStore`. |
| CT04 | Importação de PPTX, PDF, TXT/JSON e texto colado | integração | CA04 | Fazer upload de `.pptx` (12 slides com `slide10.xml` em ordem oficial), `.pdf` (8 páginas), `.txt` e enviar texto colado via JSON para `/api/ingest/document`. | HTTP `201` com `{ sessionId, gameDeck }` e slides normalizados na ordem exata de 1..N. |
| CT05 | Rejeição de arquivo inválido, zip bomb ou PDF vazio | integração | CA05 | Submeter `.zip` renomeado para `.pptx`, arquivo de `16 MB`, `.pptx` zip bomb (`> 50 MB` descompactado) e PDF em branco para `/api/ingest/document`. | HTTP `400`, `413` e `422` com mensagens amigáveis. |
| CT06 | Handshake `postMessage` Nível 1 pelo Simulador | e2e | CA06 | Abrir `/dev/stacy-simulator`, clicar em "Apps → Lousa Viva (Nível 1)". | Nova aba abre `/launch`, troca `LOUSA_READY`/`STACY_LESSON_PAYLOAD`/`LOUSA_ACK` sem usar `"*"` e cai direto no Lobby. |
| CT07 | Segurança do `postMessage` (origem inválida e nonce errado) | e2e | CA07 | Disparar `postMessage` de origem não autorizada e com nonce divergente para `/launch`. | Mensagens ignoradas; nenhuma chamada a `/api/ingest/payload`; após 10s exibe fallback amigável. |
| CT08 | Fluxo Nível 2 (Deep Link + API), validação de `lessonId` e limpeza de token | e2e / integração | CA08 | Abrir `/launch?lessonId=lsn_1&token=fake_jwt&returnUrl=https://beta.e-stacy.com.br` com mock API ativo e testar `lessonId=../admin` em `/api/ingest/stacy`. | Query `token` desaparece da URL imediatamente; `lessonId` inválido retorna HTTP `400`; Lobby abre com botão "Voltar à Aula na E-Stacy" apontando para `returnUrl`. |
| CT09 | Falhas da API E-Stacy (401/403/404/timeout), `returnUrl` maliciosa e ausência de token em logs | integração / e2e | CA09 | Configurar mock da API E-Stacy para retornar `401`, `403`, `404` e atraso de `7s`; testar `returnUrl=javascript:alert(1)` e inspecionar logs. | Respostas `401`/`403`/`404`/`502` mapeadas; botão de retorno bloqueia `javascript:`; string `fake_jwt` ausente dos logs capturados. |
| CT10 | Validação de tamanho, zero-deps e README do `stacy-connector` | unit | CA10 | Rodar script de build de `packages/stacy-connector` e checar `package.json`, `README.md` e tamanho gzip dos bundles. | `dependencies` vazio, `README.md` presente, conector `< 5 KB` gzip e bookmarklet `< 4 KB`. |
| CT11 | Rate limit na camada de ingestão (`/api/ingest/*`) | integração | CA11 | Disparar 21 requests consecutivos do mesmo IP distribuídos entre `/api/ingest/payload`, `/document` e `/stacy`. | Primeiras 20 processadas; 21ª retorna HTTP `429 RATE_LIMITED` com header `Retry-After`. |
| CT12 | Launcher: card do Bookmarklet e validação de PIN do aluno | e2e | CA12 | Abrir `/`, verificar bloco do Bookmarklet, submeter PIN inválido `"12"` e depois PIN `"482910"`. | PIN inválido exibe erro; PIN de 6 dígitos navega para `/j/482910`. |
| CT13 | Mapeamento de erros do `QuizExtractor` e política de `imageUrl` | integração | CA13 | Enviar payload que dispara `NO_EXTRACTABLE_CONTENT`, payload com mock retornando `AI_EXTRACTION_UNAVAILABLE`, payload com `imageUrl` externa não autorizada e payload demo com `/demos/...`. | Retorna HTTP `422` e `503` respectivamente; host não autorizado é descartado e `/demos/...` é preservado. |
| CT14 | Execução do Bookmarklet em domínio permitido vs bloqueado | unit / e2e | CA14 | Executar script do Bookmarklet em DOM simulado sob `localhost` (permitido) e sob domínio externo não autorizado. | No permitido, extrai slides e envia `source: "bookmarklet"` via `postMessage`; no externo, aborta com alerta sem abrir `/launch`. |
| CT15 | Bloqueio de `/dev/stacy-simulator` e mock API em produção | integração | CA15 | Iniciar build/handler com `NODE_ENV=production` e sem `ENABLE_STACY_SIMULATOR`, requisitando `/dev/stacy-simulator` e a rota mock. | Ambos retornam HTTP `404`. |

## URL Complementar

- Documentação técnica: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md) (Seções 3, 4 e 5)
- Protótipo / mockup: N/A (a definir em conjunto com a SDD de Lobby e Arena).
- Discussões relacionadas: [2026-11-25_lousa-viva-setup-e-contratos.md](./2026-11-25_lousa-viva-setup-e-contratos.md), [2026-11-25_lousa-viva-quiz-extractor.md](./2026-11-25_lousa-viva-quiz-extractor.md), [2026-11-25_lousa-viva-lobby-e-arena-equipes.md](./2026-11-25_lousa-viva-lobby-e-arena-equipes.md)
- Referências de design: N/A
- Requisitos originais: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md)
- Issue / PR relacionado: A criar na sprint 1.
