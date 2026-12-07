# [FIX] Correção do Botão de Criar Jogo com Slides Reais da E-Stacy (Extensão MV3, Transporte Hash e Extração Froala)

> **Status:** Concluída
> **Autor:** Equipe Stacy Add-ons · **Revisor:** Equipe Stacy Add-ons · **Criada em:** 2026-11-30 · **Atualizada em:** 2026-11-30

## Detalhes da Atividade

- **O que precisa ser feito:** Corrigir de ponta a ponta o fluxo de criação de jogo a partir de slides reais da plataforma E-Stacy (`beta.e-stacy.com.br`), entregando: (1) pacote de **Extensão Chrome Manifest V3** (`packages/stacy-extension`) que injeta diretamente na página do slide da E-Stacy o botão **"Criar Jogo na Lousa Viva"** (imune a CSP e bloqueios de drag-and-drop de bookmarklet), (2) correção do **Bookmarklet** e do seu arraste na tela inicial com transporte de payload via fragmento de URL (`#payload=...`) imune a `Cross-Origin-Opener-Policy` (`window.opener === null`), (3) correção do extrator DOM para HTML real do Froala (`<li><p>`, `<br>`, `<div>`, `<td>`, listas CSS e decks virtualizados), (4) preservação de quebras de bloco HTML em `sanitizeText` e normalização flexível de payloads nativos da E-Stacy, (5) resiliência do `QuizExtractor` (Camadas 2 e 3 + fallback heurístico local quando `GEMINI_API_KEY` não estiver configurada) e (6) hidratação imediata da sessão no cliente antes de abrir o Lobby.
- **Problema e evidência:** No teste real com aula da E-Stacy, o fluxo de arrastar o favorito ("Abrir na Lousa Viva") e clicá-lo na aba da E-Stacy não funciona: navegadores modernos bloqueiam/descaracterizam o drag-and-drop de links `javascript:` para a barra de favoritos e a política `Content-Security-Policy` (`script-src` sem `'unsafe-inline'`) bloqueia silenciosamente a execução de bookmarklets `javascript:` na página da E-Stacy. Além disso, mesmo após contornar o disparo inicial, a cadeia possui falhas subsequentes identificadas em auditoria: `window.opener` anulado por `COOP`, perda de letras `A)..D)` em listas Froala `<li><p>...</p></li>`, colagem de linhas em `<br>`/`<div>` e em `sanitizeText`, rejeição de aulas sem `GEMINI_API_KEY` (`503`) e descarte de `gameDeck` na navegação para `/lobby/{sessionId}`.
- **Impacto de não fazer:** Professores e o time interno ficam impossibilitados de transformar aulas reais de `beta.e-stacy.com.br` em jogos em 1 clique durante o piloto, invalidando a principal proposta de valor do MVP antes da integração no código-fonte da E-Stacy.
- **Para quem é destinado:** Professores pilotos usando `beta.e-stacy.com.br`, time comercial/produto validando aulas reais do acervo (+8.700 aulas) e engenheiros da E-Stacy.
- **História de usuário:** Como professor com um slide real aberto na E-Stacy, quero clicar no botão "Criar Jogo na Lousa Viva" (pela extensão de piloto ou conector) e cair diretamente no Lobby com as perguntas da minha aula prontas, sem travar por bloqueios de segurança do navegador nem exigir configuração manual.
- **Como saberemos que deu certo:** `100%` de sucesso ao extrair e abrir no Lobby slides reais em estrutura Froala (`section.fr-view.slide` com `<li><p>`, `<br>`, `<div>`, com ou sem gabarito explícito e mesmo sem `GEMINI_API_KEY` local); `0` dependência obrigatória de `window.opener` no transporte via `#payload=`; suíte automatizada (`typecheck`, `lint`, `test` e `build`) passando com `0` erros em todos os pacotes do monorepo.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Criar pacote `packages/stacy-extension` (Chrome Extension **Manifest V3**, zero código MV2) contendo: `manifest.json` com `permissions: ["storage", "tabs", "scripting"]` e `host_permissions` restritas a `*.e-stacy.com.br`, `e-stacy.com.br`, `localhost` e `127.0.0.1`; ícones PNG reais (`16x16`, `48x48`, `128x128`); Content Script em Isolated World (imune à CSP da E-Stacy) que detecta páginas de slides e injeta via Shadow DOM o botão flutuante **"Criar Jogo na Lousa Viva"**; Popup (`action.default_popup`) permitindo disparar a extração em 1 clique e configurar a URL da Lousa Viva (`chrome.storage.local`, padrão `http://localhost:3000`); e `service-worker.js` efêmero abrindo a nova aba da Lousa Viva com o payload extraído. Gerar também `.zip` instalável em `apps/lousa-viva/public/downloads/stacy-lousa-extension.zip`. | P0 | CA01, CA02 |
| RF02 | Implementar transporte de payload via fragmento de URL (`/launch?mode=fragment#payload=<base64url>`) em `packages/stacy-connector` e `LaunchClient.tsx`: quando o payload serializado em base64url tiver até `256 KB`, o Bookmarklet e a Extensão podem enviá-lo diretamente no hash da URL (que nunca trafega em headers HTTP e não depende de `window.opener` nem de `COOP`), limpando imediatamente o hash via `history.replaceState`, ingerindo em `POST /api/ingest/payload` e redirecionando ao Lobby; manter suporte integral ao handshake `postMessage` (`mode=postmessage`) como opção Nível 1 e fallback para payloads maiores. | P0 | CA03, CA04 |
| RF03 | Unificar e corrigir o extrator DOM de slides em `packages/stacy-connector` (compartilhado entre `extractSlidesFromDocument`, `buildBookmarkletHref` compilado e `packages/stacy-extension`): preservar quebras de linha em `<br>`, `<div>`, `<p>`, `<h1>`–`<h6>`, `<li>`, `<blockquote>` e separar células `<td>`/`<th>` com `" - "`; tratar `<li><p>...</p></li>` do Froala sem perder o nó `<li>` pai; rotular `A)`..`D)` em `<ol>` alfabéticas (incluindo `list-style-type` CSS) e em listas de 2–4 opções sob enunciados interrogativos; detectar marcação visual de alternativa correta no DOM (`.correct`, `[data-correct="true"]`); evitar que wrappers de palco com 2–3 slides virtualizados descartem o deck completo (`sc.length >= Math.ceil(els.length / 2)`); inspecionar `<iframe>` same-origin se o documento principal não tiver slides; e preencher `slide.kind` consistentemente. | P0 | CA05, CA06 |
| RF04 | Atualizar `LauncherClient.tsx` (`/`) no bloco **"3. Conectar com E-Stacy (Piloto)"**: oferecer em destaque o download/instruções da **Extensão Chrome de Piloto** (imune à CSP da E-Stacy, que injeta o botão direto no slide) e corrigir o link arrastável do Bookmarklet adicionando `draggable={true}` e `onDragStart` populando `text/uri-list` e `text/plain`, além de botão para copiar snippet executável no Console DevTools para diagnóstico rápido. | P1 | CA02, CA03 |
| RF05 | Corrigir `sanitizeText` (`packages/contracts/src/sanitize.ts`) para converter `<br>` e fechamentos de blocos HTML (`</p>`, `</div>`, `</li>`, `</tr>`, `</h1..6>`, `</blockquote>`) em `\n` e células adjacentes `</td><td>` em `" - "` antes de remover tags inline restantes, preservando 100% da proteção anti-XSS; e tornar a ingestão (`ingest-service.ts` / `mapStacyResponse.ts`) tolerante a payloads nativos da E-Stacy (`id` numérico, `index` 0-based ou ausente, e campos `html`/`content`). | P0 | CA07, CA08 |
| RF06 | Tornar `QuizExtractor` resiliente a slides reais da E-Stacy: (a) na Camada 2 (`layer2-heuristic.ts`), reconhecer cabeçalhos `"Respostas"`/`"Correção"`, slides de gabarito que repetem texto de alternativas (`1. B) ...`), travessões `–`/`—` nas opções, gabarito inline colado ao final da última opção e deduplicar linhas repetidas entre `title`, `bodyText` e `bulletPoints` (corrigindo também `document-parser.ts`); (b) na Camada 3 (`layer3-ai.ts`), truncar com segurança enunciados `> 180` chars e opções `> 90` chars em vez de abortar o deck inteiro, ampliar `max_output_tokens` para `4096` e logar erros reais; (c) quando `completeQuestions.length >= 1` em aulas curtas ou sem IA disponível, retornar as questões determinísticas; e (d) quando não houver `aiGenerator` customizado nem `GEMINI_API_KEY` configurada no ambiente, gerar questões de revisão locais (`confidence: "needs_review"`) a partir das perguntas abertas ou slides expositivos da aula em vez de falhar com HTTP `503`. | P0 | CA09, CA10 |
| RF07 | Hidratar imediatamente o estado inicial da partida (`saveMatchState`) no `sessionStorage`/`localStorage` a partir de `{ sessionId, gameDeck }` retornado por `POST /api/ingest/*` em `LaunchClient.tsx` e `LauncherClient.tsx` antes de navegar para `/lobby/{sessionId}`, eliminando falhas de *"Sessão não encontrada"* quando `InMemorySessionStore` operar sem Redis. | P1 | CA11 |
| RF08 | Atualizar `docs/specs/02-lousa-viva-spec.md` documentando o fluxo da Extensão MV3 de Piloto, o transporte via fragmento `#payload=` imune a COOP, a normalização HTML/Froala e o fallback heurístico local. | P1 | CA12 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | A Extensão Chrome em `packages/stacy-extension` deve seguir estritamente Manifest V3 (`manifest_version: 3`), sem `eval()`, sem scripts inline em HTML, sem variáveis globais de estado no service worker e com `host_permissions` restritas apenas aos domínios da E-Stacy e localhost. | P0 | CA01 |
| RNF02 | O módulo `launchLousaViva` deve permanecer `< 5 KB` gzip com `0` dependências externas de runtime, e o Bookmarklet gerado `< 4 KB` (com suíte de testes executando de fato o código decodificado do `javascript:` URI). | P0 | CA05 |
| RNF03 | Todos os 68 testes existentes do monorepo (incluindo `CT08` e `CT13` para `503` quando um `aiGenerator` configurado falha, e `CT09` para `422` em slide vazio) devem continuar passando sem regressão. | P0 | CA07, CA09, CA10 |

### Dependências técnicas

- `SDD/DONE/2026-11-25_lousa-viva-setup-e-contratos.md`
- `SDD/DONE/2026-11-25_lousa-viva-ingestao-hibrida-e-conector.md`
- `SDD/DONE/2026-11-25_lousa-viva-quiz-extractor.md`

### Recursos necessários

- `esbuild` e `jszip` já disponíveis no workspace para empacotar os scripts da extensão MV3, o bookmarklet unificado e o arquivo `stacy-lousa-extension.zip`.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o pacote `packages/stacy-extension`, quando executo `pnpm build`, então gera em `packages/stacy-extension/dist` uma extensão Manifest V3 válida (com `manifest.json`, `service-worker.js`, `content/content.js`, `popup/popup.html`, `popup/popup.js` sem scripts inline e ícones `16`, `48` e `128` nas dimensões exatas) e publica o pacote `.zip` em `apps/lousa-viva/public/downloads/stacy-lousa-extension.zip`.
- [x] **CA02:** Dado que o Content Script da extensão roda em uma página de aula da E-Stacy (`beta.e-stacy.com.br/pt/app/slide/...`) mesmo sob `Content-Security-Policy` restritiva (`script-src 'self'`), quando os slides são renderizados no DOM, então o botão **"Criar Jogo na Lousa Viva"** aparece isolado em Shadow DOM e, ao ser clicado, envia os slides extraídos ao Service Worker para abrir a Lousa Viva.
- [x] **CA03:** Dado que o usuário abre `/launch?mode=fragment#payload=<base64url_valido>` a partir da Extensão ou do Bookmarklet em um navegador onde `window.opener` é `null` (por `Cross-Origin-Opener-Policy: same-origin`), quando a página `/launch` carrega, então decodifica o payload do fragmento, limpa imediatamente o `#payload` da barra de endereços, cria a sessão via `POST /api/ingest/payload` e redireciona para `/lobby/{sessionId}` sem depender de `window.opener`.
- [x] **CA04:** Dado um fragmento `#payload=` corrompido ou inválido em `/launch?mode=fragment`, quando `/launch` processa a entrada, então limpa o hash sensível da URL e exibe mensagem de erro amigável com botão para importação manual sem travar a tela.
- [x] **CA05:** Dado um DOM real do Froala (`section.fr-view.slide`) contendo opções em `<ol type="A"><li><p>...</p></li></ol>`, quebras com `<br>`, blocos em `<div>` e tabela `<tr><td>1</td><td>B</td></tr>`, quando processado tanto por `extractSlidesFromDocument` quanto pelo código decodificado de `buildBookmarkletHref`, então ambos preservam quebras de linha, rotulam `A)`..`D)`, definem `kind` e produzem slides extraíveis pela Camada 2.
- [x] **CA06:** Dado um DOM onde o palco principal renderiza apenas 2 slides virtualizados (`.slide.current`) mas o documento possui os 20 slides da aula, quando o extrator roda, então **não** descarta os 20 slides em favor do subconjunto de 2 slides, preservando os slides finais de perguntas.
- [x] **CA07:** Dado texto contendo HTML Froala (`<h2>Questão 1</h2><p>Enunciado?</p><p>A) Op1</p><p>D) Op4</p><p>Gabarito: A</p>`) e vetores XSS (`<script>alert(1)</script>`, `onerror=`), quando processado por `sanitizeText`, então todo código executável é removido **e** as quebras de linha entre blocos `<p>`/`<br>`/`<li>` são preservadas sem colar `"Gabarito: A"` na alternativa `D`.
- [x] **CA08:** Dado um payload nativo da E-Stacy enviado a `POST /api/ingest/payload` com `lesson.id` numérico (`43118`), slides com `index: 0` (0-based) e HTML no campo `content` ou `html`, quando ingerido pelo BFF, então é normalizado automaticamente para `CanonicalLessonPayload` v1.0 e cria a sessão com HTTP `201`.
- [x] **CA09:** Dado uma aula real da E-Stacy sem questões objetivas prontas (ex.: apenas slides expositivos ou perguntas discursivas) em um ambiente onde `GEMINI_API_KEY` está vazia (e nenhum `aiGenerator` customizado foi injetado), quando processada por `QuizExtractor`, então gera questões locais de revisão (`confidence: "needs_review"`) fiéis aos slides da aula e abre o Lobby em vez de falhar com HTTP `503`; quando um `aiGenerator` explícito falha por erro/timeout, mantém o retorno `503 AI_EXTRACTION_UNAVAILABLE`.
- [x] **CA10:** Dado que a Camada 3 (IA) retorna uma questão com enunciado de `210` caracteres ou alternativa de `105` caracteres, quando `validateAiQuestions` valida a resposta, então trunca o texto com reticências dentro dos limites (`<= 180` e `<= 90` chars) mantendo `confidence: "needs_review"`, sem descartar o baralho inteiro.
- [x] **CA11:** Dado que `LaunchClient` ou `LauncherClient` recebe HTTP `201 { sessionId, gameDeck }` de `/api/ingest/*`, quando redireciona para `/lobby/{sessionId}`, então o estado inicial da partida já está salvo em `sessionStorage`/`localStorage`, abrindo o Lobby mesmo se o `InMemorySessionStore` do servidor não encontrar a chave.
- [x] **CA12:** Dado a atualização do código e especificações, quando reviso `docs/specs/02-lousa-viva-spec.md` e rodo `typecheck`, `lint`, `test` e `build` em todo o monorepo, então documentação e código estão consistentes e todos os comandos finalizam com código `0`.

## O que a atividade não inclui

- Publicação efetiva na Chrome Web Store pública com conta de desenvolvedor paga: motivo: para o piloto escolar/interno a instalação via `.zip` / modo desenvolvedor ou política corporativa resolve imediatamente sem aguardar revisão da loja.
- Alteração direta no repositório privado da plataforma `beta.e-stacy.com.br`: motivo: repositório externo fora deste workspace.

### Considerado para o futuro (P2)

- Publicação oficial da extensão na Chrome Web Store listada como não-listada/pública para professores.
- Captura via API interna autenticada da E-Stacy caso o player futuro passe a renderizar slides exclusivamente em `<canvas>` WebGL sem DOM.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | Qual URL padrão a extensão de piloto deve usar antes de o professor configurar? | dev | Não | `http://localhost:3000` como padrão inicial, editável em 1 clique no Popup da extensão e persistido em `chrome.storage.local` |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Build e validação estrutural da Extensão MV3 | unit / integração | CA01 | Executar build de `packages/stacy-extension` e validar `manifest.json`, dimensões dos PNGs, ausência de scripts inline e geração do `.zip` em `public/downloads/`. | Artefatos MV3 válidos e `.zip` gerado com sucesso. |
| CT02 | Injeção do botão da extensão e extração em DOM Froala | unit | CA02, CA05, CA06 | Executar extrator/content script sobre DOM simulado de `beta.e-stacy.com.br/pt/app/slide/43118` com `<li><p>`, `<br>`, `<div>` e palco virtualizado de 2 slides + deck de 20 slides. | Botão injetado em Shadow DOM; todos os 20 slides extraídos com opções `A)..D)` e quebras preservadas. |
| CT03 | Execução real do código decodificado do Bookmarklet + transporte `#payload=` sem `window.opener` | unit / integração | CA03, CA04, CA05 | Executar `decodeURIComponent(buildBookmarkletHref(...))` em janela simulada; validar URL `/launch?mode=fragment#payload=...` e decodificação/limpeza de hash em `launch-protocol`. | `window.open` recebe `#payload=` válido; decodificador recupera `CanonicalLessonPayload` mesmo com `window.opener === null` e rejeita hash inválido com erro seguro. |
| CT04 | Sanitização HTML preservando blocos + normalização de payload nativo E-Stacy | unit / integração | CA07, CA08 | Passar HTML Froala com `<p>`, `<br>`, `<script>` em `sanitizeText` e enviar payload com `id: 43118`, `index: 0` e `html: "<p>...</p>"` para `/api/ingest/payload`. | XSS removido, `\n` preservado sem colar gabarito na alternativa D, e API retorna HTTP `201`. |
| CT05 | Fallback heurístico local sem `GEMINI_API_KEY` e truncamento resiliente na Camada 3 | unit | CA09, CA10 | Executar `new QuizExtractor({ apiKey: "" }).extract(fixtureExpository12)` e `validateAiQuestions` com prompt de `210` chars. | Retorna questões locais `needs_review` sem erro `503`, e trunca textos longos da IA sem descartar o deck; `CT08`/`CT13` com `aiGenerator` falhando continuam retornando `503`. |
| CT06 | Hidratação client-side imediata do Lobby | unit | CA11 | Hidratar `MatchState` a partir da resposta `{ sessionId, gameDeck }` e carregar `loadMatchState(sessionId)`. | Estado disponível imediatamente em `sessionStorage`/`localStorage` antes do carregamento do Lobby. |

## URL Complementar

- Documentação técnica: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md)
- Protótipo / mockup: N/A (extensão injeta botão flutuante padrão Lousa Viva e popup compacto).
- Discussões relacionadas: [2026-11-25_lousa-viva-ingestao-hibrida-e-conector.md](./DONE/2026-11-25_lousa-viva-ingestao-hibrida-e-conector.md), [2026-11-25_lousa-viva-quiz-extractor.md](./DONE/2026-11-25_lousa-viva-quiz-extractor.md)
- Referências de design: Diretrizes Manifest V3 Chrome Extensions e Web Security (CSP/COOP).
- Requisitos originais: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md)
- Issue / PR relacionado: Correção de integração com slides reais E-Stacy.
