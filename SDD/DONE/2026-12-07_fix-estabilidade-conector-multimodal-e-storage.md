# [FIX] Estabilidade e Resiliência do Conector Universal, Ingestão Multimodal e Armazenamento Local

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-07 · **Atualizada em:** 2026-12-07

## Detalhes da Atividade

- **O que precisa ser feito:** Corrigir 12 bugs e cenários de erro de borda identificados na auditoria técnica da extensão Chrome (`@lousa-viva/stacy-extension`), da extração multimodal Gemini (`@lousa-viva/quiz-extractor`) e do app web (`apps/lousa-viva`), garantindo previsibilidade em uso real em sala de aula (telas Retina, múltiplas contas Google, PDFs sem extensão, servidor offline, cliques rápidos e uso contínuo offline).
- **Problema e evidência:** A auditoria direta do código revelou falhas reais que podem ocorrer em produção ou em testes prolongados:
  1. **Cota de 10 MB no `chrome.storage.local` e 12 MB no `/api/ingest/vision` (`service-worker.js:390-401`, `capture-hud.ts`):** capturas `captureVisibleTab` em telas Retina (2880×1800) chegam a ~1,2 MB cada; ao acumular 8–15 slides no HUD multi-slide, ocorre `QUOTA_BYTES quota exceeded` ou rejeição `413`.
  2. **Perda do prefixo multi-conta `/u/N/` no Google Slides e Google Drive (`universal-extractor.ts:54-95`, `service-worker.js:55-63,248-261`):** professores logados com conta escolar em `/u/1/` recebem `403` ou HTML de login ao tentar exportar `/presentation/d/<ID>/export/pptx` sem preservar `/u/1/`.
  3. **Ausência de timeout e erro bruto em `fetch()` na extensão (`service-worker.js:75,104,128,169,264`):** sem `AbortSignal.timeout`, se o servidor local estiver desligado ou um PDF travar, o popup trava ou mostra `"Failed to fetch"`.
  4. **Rate limit de captura do Chrome (`service-worker.js:586`):** cliques rápidos ou `Alt+Shift+L` repetido disparam `MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND` (limite de 2 chamadas/s do Chrome).
  5. **Race condition na abertura do popup (`popup.js:113-156,186-290`):** botões iniciam habilitados antes de `initPopup()` concluir `chrome.permissions.contains`, podendo pular `chrome.permissions.request()` se clicados nos primeiros milissegundos.
  6. **PDFs sem extensão `.pdf` na URL (`service-worker.js:49-53,222-235`):** URLs como `https://arxiv.org/pdf/2301.00001` abrem no Chrome PDF Viewer (onde `executeScript` falha) e não caem para `fetchPdfDirectly`.
  7. **Validação tudo-ou-nada e erro silencioso no `GeminiMultimodalSlideExtractor` (`multimodal.ts:243-252,342-363`):** erros reais da API Gemini (`429`, `401`, timeout) não são logados; além disso, se 1 de 6 questões geradas violar uma regra, todas as 6 são descartadas forçando uma segunda chamada à IA.
  8. **Magic bytes ausentes em `/api/ingest/vision` (`vision-ingest.ts:45-84`):** valida apenas o prefixo `data:image/...;base64,`, sem validar assinatura binária real de JPEG/PNG/WebP.
  9. **Falha precoce de PDFs peculiares no `unpdf` (`document-parser.ts:304-317`):** se `unpdf` lançar erro em PDF com fontes não-padrão (ex.: Canva), não tenta o fallback multimodal Gemini.
  10. **Crescimento ilimitado do `localStorage` (`match-storage.ts:48-56,97-105`):** chaves `lousa:match:*` e `lousa:summary:*` nunca são podadas, podendo atingir o limite de 5 MB e falhar silenciosamente no modo offline.
  11. **Botão "Jogar Novamente" offline em `ResultsClient.tsx` (`ResultsClient.tsx:82-100`):** quando a sessão expirou no servidor ou está offline, não reseta o estado local salvo (`phase: "FINISHED"` -> `"LOBBY"`).
  12. **Ruído de `[aria-label]` e código morto (`universal-extractor.ts:192,254,634` e `popup.js:264`):** `querySelectorAll("[aria-label]")` captura rótulos de botões/ícones de UI em páginas web comuns; variável `EXCLUDED_CHROME_SELECTOR` e regex `/\.pdf/` sobre `originPattern` são código morto.
- **Impacto de não fazer:** Quedas inesperadas durante aulas ao vivo (cota excedida no Canva/MacBook, erro 403 em escolas com Google Workspace multi-conta, travamentos silenciosos sem feedback e perda de estado offline).
- **Para quem é destinado:** Professores usando a extensão Chrome e o Lousa Viva em sala de aula, e equipe de engenharia mantendo o projeto.
- **História de usuário:** Como professor usando Google Slides, Canva, PDFs ou modo offline na lousa, quero que a extensão e o backend lidem de forma resiliente com contas múltiplas, telas de alta resolução, PDFs variados e quedas de rede, para não enfrentar erros durante a aula.
- **Como saberemos que deu certo:** 0 erros de cota com 15 capturas em tela Retina (payload total <= 3 MB), 100% de sucesso em testes automatizados cobrindo os 12 cenários de borda e 0 regressões nas suítes existentes.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Redimensionar/comprimir capturas de `captureVisibleTab` (máx. largura 1280px, JPEG qualidade 0.72 via `OffscreenCanvas`/`createImageBitmap`) antes de gravar no `chrome.storage.local` e enviar ao `/api/ingest/vision`, validando orçamento acumulado de bytes. | P0 | CA01 |
| RF02 | Preservar o prefixo multi-conta `/u/<N>/` detectado em URLs de Google Slides e Google Drive ao montar URLs de exportação (`/export/pptx`, `/export/pdf`, `/htmlpresent`, `/uc?export=download`). | P0 | CA02 |
| RF03 | Adicionar `AbortSignal.timeout(...)` em todos os `fetch()` da extensão (`service-worker.js` e `universal-frame.ts`) e traduzir erros de rede/timeout para mensagens claras em PT-BR indicando o endereço configurado (`lousaOrigin`). | P0 | CA03 |
| RF04 | Adicionar fallback automático para `fetchPdfDirectly` quando `chrome.scripting.executeScript` falhar em abas `http(s)://` cujo `Content-Type` seja `application/pdf` (URLs de PDF sem sufixo `.pdf`). | P0 | CA04 |
| RF05 | Em `GeminiMultimodalSlideExtractor`, validar questões individualmente (preservando as válidas quando >= 1 passar na validação) e registrar logs estruturados de falha (sem vazar `GEMINI_API_KEY`) com mensagens diferenciadas para timeout, cota (`429`) e chave inválida (`401/403`). | P0 | CA05 |
| RF06 | Aplicar cooldown mínimo de 600ms em capturas consecutivas (`captureVisibleTab`) no HUD e no `service-worker.js`, evitando o erro `MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND`, e iniciar botões do popup desabilitados até `initPopup()` finalizar. | P1 | CA06 |
| RF07 | Validar magic bytes reais (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF....WEBP`) no endpoint `POST /api/ingest/vision`, e permitir fallback multimodal em `document-parser.ts` quando `unpdf` falhar em PDF com assinatura `%PDF-` válida e conteúdo visual. | P1 | CA07 |
| RF08 | Implementar poda automática (LRU/TTL: manter até 15 sessões mais recentes ou <= 7 dias) em `match-storage.ts`, e garantir que `handlePlayAgain` em `ResultsClient.tsx` resete o estado local para `phase: "LOBBY"` mesmo totalmente offline, preservando a dinâmica escolhida. | P1 | CA08 |
| RF09 | Restringir coleta de `[aria-label]` em `universal-extractor.ts` apenas a contêineres de slide/imagem (`[aria-roledescription='slide']`, `.SlideView`, `.WacSlide`, `[role='img'][aria-label]`) e remover código morto (`EXCLUDED_CHROME_SELECTOR` e regex inócua em `popup.js`). | P2 | CA09 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Cada captura comprimida deve ocupar <= 250 KB em média (15 slides <= 4 MB total), mantendo legibilidade total de textos em slides 16:9. | P0 | CA01 |
| RNF02 | Nunca expor `GEMINI_API_KEY`, tokens ou cookies em logs de erro do servidor ou mensagens exibidas no popup/HUD. | P0 | CA05 |
| RNF03 | Manter 100% de compatibilidade com os testes existentes (`contracts`, `quiz-extractor`, `stacy-connector`, `stacy-extension` e `apps/lousa-viva`). | P0 | CA01–CA09 |

### Dependências técnicas

- `packages/stacy-extension/src/{service-worker.js,popup/popup.js,popup/popup.html,capture-hud.ts,universal-extractor.ts,universal-frame.ts}`
- `packages/quiz-extractor/src/{multimodal.ts,layer3-ai.ts}`
- `apps/lousa-viva/src/lib/{vision-ingest.ts,document-parser.ts,match-storage.ts}`
- `apps/lousa-viva/src/components/ResultsClient.tsx`

### Recursos necessários

- Ambiente local Node.js 24, Vitest, TypeScript e Chrome para validação manual dos cenários de extensão.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor captura 15 slides consecutivos em tela Retina (2880×1800), quando cada frame é salvo no `chrome.storage.local`, então as imagens são redimensionadas para no máximo 1280px de largura sem estourar a cota de 10 MB e o envio para `/api/ingest/vision` fica abaixo de 12 MB.
- [x] **CA02:** Dado uma URL do Google Slides multi-conta (`https://docs.google.com/presentation/u/1/d/<ID>/edit`), quando a extensão inicia a exportação, então a requisição preserva `/presentation/u/1/d/<ID>/export/pptx` em vez de cair para `/u/0/`.
- [x] **CA03:** Dado que o servidor Lousa Viva local está desligado ou demora mais que o timeout configurado, quando o professor aciona a extensão, então o `fetch` é cancelado por `AbortSignal.timeout` e exibe mensagem clara em PT-BR indicando o endereço inacessível.
- [x] **CA04:** Dado uma aba `https://...` servindo `Content-Type: application/pdf` sem extensão `.pdf` na URL, quando `executeScript` falha no Chrome PDF Viewer, então o `service-worker.js` detecta o `Content-Type` e aciona `fetchPdfDirectly` automaticamente.
- [x] **CA05:** Dado uma resposta do Gemini multimodal com 5 questões válidas e 1 questão contendo `"Todas as anteriores"`, quando processada por `GeminiMultimodalSlideExtractor`, então as 5 questões válidas são preservadas sem descartar o lote nem disparar uma segunda chamada à IA; em caso de falha da API, o motivo real é logado no servidor sem vazar segredos.
- [x] **CA06:** Dado cliques rápidos repetidos no botão de captura ou no atalho `Alt+Shift+L`, quando ocorrem em intervalo < 600ms, então a extensão respeita o cooldown sem lançar `MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND`; e os botões do popup só ficam clicáveis após `initPopup()` concluir.
- [x] **CA07:** Dado um payload em `POST /api/ingest/vision` com header `data:image/jpeg;base64,` mas bytes de texto/HTML inválido, então o endpoint rejeita com `400 INVALID_IMAGE` (caso negativo); e dado um PDF `%PDF-` válido com conteúdo visual que lance erro no `unpdf`, então `document-parser.ts` aciona o fallback multimodal quando `GEMINI_API_KEY` estiver configurada.
- [x] **CA08:** Dado 20 sessões gravadas no `localStorage`, quando uma nova sessão é salva em `match-storage.ts`, então as entradas excedentes mais antigas são podadas automaticamente; e ao clicar `"Jogar Novamente"` offline em `ResultsClient`, o jogo reabre o Lobby com `phase: "LOBBY"` mantendo a dinâmica anterior.
- [x] **CA09:** Dado uma página HTML comum com botões e ícones com `aria-label` fora de slides, quando extraída por `universal-extractor.ts`, então esses rótulos de UI não poluem o texto dos slides.

## O que a atividade não inclui

- Novas telas ou redesenho visual do popup/HUD (coberto na especificação de melhorias UX `SDD/2026-12-07_melhorias-ux-captura-visual-e-importacao.md`): motivo: separar correções de estabilidade/bugs de evoluções de produto.
- Suporte a navegadores fora da família Chromium (Firefox/Safari): motivo: APIs `chrome.scripting` e `chrome.tabs.captureVisibleTab` são específicas de Chromium MV3; para outros navegadores, a importação manual/colagem de imagens será coberta na spec de melhorias.

### Considerado para o futuro (P2)

- Telemetria local anônima (somente opt-in / dev) para medir taxa de sucesso de extração por plataforma (Google Slides vs Canva vs PDF vs PowerPoint).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | O limite de 15 sessões mantidas no `localStorage` (`match-storage.ts`) atende ao uso típico semanal de um professor em sala? | PO / Usuário | Não | Sugestão padrão: 15 sessões ou 7 dias. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Redimensionamento e controle de cota para 15 frames Retina | unit/manual | CA01 | Simular captura de imagem 2880×1800 e verificar saída redimensionada <= 1280px e tamanho reduzido. | Frame <= 250 KB e 15 slides aceitos sem erro de cota. |
| CT02 | Extração de `accountPrefix` (`/u/1/`) em Google Slides e Drive | unit | CA02 | Testar `extractGoogleSlidesInfo` e `extractGoogleDriveInfo` com `/u/0/`, `/u/2/` e sem `/u/`. | Prefixos preservados corretamente na URL de exportação. |
| CT03 | Timeout de `fetch` e tratamento de servidor offline | unit | CA03 | Simular `fetch` travado e `TypeError: Failed to fetch` no serviço da extensão. | Retorna erro amigável em PT-BR com a URL configurada. |
| CT04 | PDF sem extensão `.pdf` via `Content-Type: application/pdf` | unit/manual | CA04 | Abrir URL de PDF sem sufixo (ex.: arXiv) e clicar em Extrair. | Fallback detecta PDF e envia para `/api/ingest/document`. |
| CT05 | Validação resiliente por questão em `GeminiMultimodalSlideExtractor` | unit | CA05 | Mockar resposta Gemini com 3 questões válidas + 1 proibida (`"Todas as anteriores"`). | Retorna as 3 questões válidas sem descartar o lote. |
| CT06 | Rejeição de magic bytes falsos em `/api/ingest/vision` e fallback de erro `unpdf` | integração | CA07 | Enviar texto disfarçado de `data:image/jpeg;base64,...` e PDF visual com falha simulada no `unpdf`. | `400` para imagem falsa; fallback multimodal bem-sucedido para PDF visual. |
| CT07 | Poda LRU/TTL no `match-storage` e replay offline | unit | CA08 | Salvar 20 partidas no storage em memória e simular `handlePlayAgain` sem rede. | Storage mantém <= 15 chaves recentes e estado volta para `LOBBY`. |
| CT08 | Filtro de `[aria-label]` ruidoso em página HTML genérica | unit | CA09 | Passar DOM com links/ícones `aria-label="Compartilhar"` ao `extractFromDocumentContext`. | Texto extraído contém apenas conteúdo pedagógico real. |

## URL Complementar

- Documentação técnica: `docs/specs/02-lousa-viva-spec.md`
- Protótipo / mockup: N/A
- Discussões relacionadas: Auditoria técnica pós-entrega da extensão universal v0.2.0
- Referências de design: N/A
- Requisitos originais: `SDD/DONE/2026-12-06_suporte-universal-slides-navegador.md`
- Issue / PR relacionado: N/A
