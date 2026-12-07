# [FEAT] Conector Universal de Slides no Navegador (Google Slides, Canva, PDF, PowerPoint e Web)

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-06 · **Atualizada em:** 2026-12-06

## Detalhes da Atividade

- **O que precisa ser feito:** Expandir a extensão Chrome (`@lousa-viva/stacy-extension`) e a camada de ingestão do Lousa Viva (`@lousa-viva/quiz-extractor` e `apps/lousa-viva`) para extrair slides e gerar jogos diretamente de abas abertas fora da E-Stacy — especificamente **Google Slides**, **Canva**, **PDFs abertos no navegador**, **PowerPoint Online** e **apresentações/páginas HTML** — mantendo intacta a integração automática em `*.e-stacy.com.br`.
- **Problema e evidência:** Atualmente o `manifest.json` e o `service-worker.js` bloqueiam qualquer URL que não seja `*.e-stacy.com.br` ou `localhost`, os seletores são calibrados apenas para Froala HTML, o visualizador nativo de PDF do Chrome não expõe texto ao DOM, e plataformas como Canva e PowerPoint Online frequentemente renderizam slides em `<canvas>`, imagens ou `iframe` isolados sem texto selecionável.
- **Impacto de não fazer:** Professores que preparam aulas no Google Slides, Canva, PowerPoint ou PDF precisam exportar manualmente arquivos ou copiar textos, e PDFs exportados do Canva sem camada de texto falham na importação atual.
- **Para quem é destinado:** Professores usando o Lousa Viva em sala de aula com apresentações hospedadas em diferentes plataformas web ou PDFs locais/online.
- **História de usuário:** Como professor com slides abertos no Google Slides, Canva, PowerPoint Online ou PDF no Chrome, quero clicar na extensão do Lousa Viva e transformar esses slides em um jogo interativo sem precisar reconstruir a aula manualmente, para dinamizar qualquer apresentação em sala.
- **Como saberemos que deu certo:** A extensão identifica corretamente cada fonte (`e-stacy`, `google_slides`, `canva`, `powerpoint`, `pdf`, `web`), envia conteúdo textual/binário ou capturas visuais de até 15 slides para o backend (`POST /api/ingest/document` ou `POST /api/ingest/vision`), o Gemini gera o baralho calibrado de questões e todas as suítes de teste e build MV3 passam sem erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Remover trava exclusiva de host no popup da extensão mantendo o botão flutuante automático apenas na E-Stacy (`*.e-stacy.com.br`), utilizando permissões escopadas para Google Slides, Canva, OneDrive/SharePoint/OfficeApps, E-Stacy e `localhost`, além de `activeTab` e `optional_host_permissions` para demais sites sob demanda. | P0 | CA01, CA07 |
| RF02 | Suportar **Google Slides** (`docs.google.com/presentation/...`) via exportação autenticada `/export/pptx` (ou `/export/pdf`) e fallback `/htmlpresent` / DOM acessível antes de recorrer à captura visual. | P0 | CA02 |
| RF03 | Suportar **PDF aberto no navegador** (`application/pdf`, URL `.pdf`, Google Drive PDF viewer ou `<embed type="application/pdf">`) enviando o binário diretamente para `/api/ingest/document`, e adicionar fallback de leitura via Gemini Document Understanding quando o PDF contiver conteúdo visual sem camada de texto selecionável (ex.: Canva/escaneado). | P0 | CA03 |
| RF04 | Suportar **Canva**, **PowerPoint Online** (`allFrames: true`) e slides em imagem/canvas por meio de extração textual sem poluição de barras do editor e **Captura Visual (1 slide em 1 clique ou Capturador Multi-Slide via HUD flutuante ocultada no instante do print)** com endpoint `POST /api/ingest/vision` usando Gemini multimodal. | P0 | CA04, CA05 |
| RF05 | Suportar **apresentações/aulas HTML genéricas** (ex.: Reveal.js, slides `.slide`, seções e artigos educacionais) agrupando headings e blocos de texto em `CanonicalSlide[]` válidos. | P1 | CA06 |
| RF06 | Atualizar o card da extensão na tela inicial (`LauncherClient`) e o popup (`popup.html`) para apresentar claramente os novos formatos suportados e orientar casos de `file:///` local. | P1 | CA01, CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Manter `manifest_version: 3`, zero `<all_urls>` obrigatório em `host_permissions`, sem `<script>` ou handlers inline, e armazenar fila de capturas em `chrome.storage.local` (nunca em variáveis globais voláteis do Service Worker). | P0 | CA07 |
| RNF02 | Garantir limites rígidos no endpoint `/api/ingest/vision`: máximo de 15 imagens, MIME restrito (`image/jpeg`, `image/png`, `image/webp`), payload JSON máximo de 12 MB, rate limiting existente aplicado e sanitização integral de slides/perguntas retornadas pelo Gemini. | P0 | CA04, CA08 |
| RNF03 | Não regredir testes existentes de bookmarklet (`< 4 KB`), E-Stacy Froala DOM e rejeição `422` de PDFs genuinamente em branco sem conteúdo visual. | P0 | CA03, CA08 |

### Dependências técnicas

- `@google/genai` (`interactions.create` com blocos `image`, `document` e `text`)
- `packages/quiz-extractor` (`src/multimodal.ts`, `src/layer3-ai.ts`, `src/index.ts`)
- `packages/stacy-extension` (`manifest.json`, `service-worker.js`, `popup/*`, `content.ts`, `universal-extractor.ts`, `capture-hud.ts`)
- `packages/stacy-connector/scripts/build-extension.mjs`
- `apps/lousa-viva` (`src/lib/document-parser.ts`, `src/app/api/ingest/document/route.ts`, `src/app/api/ingest/vision/route.ts`, `src/components/LauncherClient.tsx`)

### Recursos necessários

- Chave `GEMINI_API_KEY` configurada em `apps/lousa-viva/.env.local` e servidor local rodando com acesso externo à API do Gemini (`generativelanguage.googleapis.com`).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está fora da E-Stacy em uma apresentação suportada e abre o popup da extensão, então a extensão identifica a fonte da aba atual e oferece a extração automática e a captura visual sem bloquear pelo domínio.
- [x] **CA02:** Dado que o professor está em um slide do Google Slides (`docs.google.com/presentation/d/<ID>/...`), quando aciona a extração, então a extensão tenta exportar `/export/pptx` (ou `/export/pdf`/`/htmlpresent`) com as credenciais da aba e cria uma sessão no Lousa Viva com os slides da apresentação.
- [x] **CA03:** Dado que um PDF (com texto selecionável ou apenas visual/Canva) está aberto no navegador ou é enviado em `/api/ingest/document`, quando processado, então PDFs com texto são extraídos localmente via `unpdf`, PDFs visuais sem texto usam Gemini multimodal quando disponível e PDFs realmente em branco sem conteúdo continuam retornando `422`.
- [x] **CA04:** Dado que o professor captura de 1 a 15 imagens de slides (Canva, PowerPoint Online ou captura de aba) e envia para `POST /api/ingest/vision`, quando processadas pelo extrator multimodal Gemini, então o servidor valida formatos/limites e cria uma sessão jogável com perguntas em PT-BR retornando `201`.
- [x] **CA05:** Dado que o professor ativa o Capturador Multi-Slide em uma aba do Canva ou PowerPoint Online, quando clica em `Capturar Slide`, então o HUD se oculta momentaneamente para não aparecer no print, salva o frame em `chrome.storage.local` e envia toda a fila ao clicar em `Gerar Jogo`.
- [x] **CA06:** Dado que uma apresentação HTML genérica ou Reveal.js é aberta fora da E-Stacy, quando extraída pelo extrator universal, então o payload gerado segue o schema `CanonicalLessonPayload v1.0` filtrando barras de navegação e scripts.
- [x] **CA07:** Dado os artefatos compilados da extensão (`dist/` e `.zip`), quando validados pelo teste MV3, então `host_permissions` não contém `<all_urls>`, os ícones PNG existem com dimensões exatas e o HTML do popup é 100% compatível com CSP.
- [x] **CA08:** Dado uma tentativa de envio inválida para `/api/ingest/vision` (ex.: array vazio, MIME inválido `image/svg+xml`, mais de 15 imagens ou JSON acima de 12 MB), então o endpoint rejeita com `400` ou `413` sem invocar o Gemini.

## O que a atividade não inclui

- Bypass de apresentações com DRM ou bloqueio corporativo onde nem exportação nem captura visual estejam acessíveis pelo usuário: motivo: respeito estrito às permissões do navegador e controles de acesso.
- Automação cega clicando "Próxima Página" em domínios desconhecidos para tirar dezenas de prints sozinho: motivo: interfaces web como Canva/SharePoint bloqueiam eventos sintéticos (`isTrusted=false`) e mudam seletores frequentemente; o HUD manual com atalho visual garante 100% de previsibilidade ao professor.

### Considerado para o futuro (P2)

- Atalho global via `chrome.commands` para capturar slides sem clicar no botão do HUD flutuante.
- Suporte opcional de upload de múltiplas imagens diretamente na tela inicial (`LauncherClient`).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | N/A — Escopo confirmado pelo usuário ("google slides, canva e PDF no navegador, Power point pode ser tambem"). | PO / Usuário | Não | Implementar todos via extração híbrida + captura visual Gemini. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Extrator multimodal Gemini (`image` e `pdf`) com mock de `interactions.create` | unit | CA03, CA04 | Chamar `GeminiMultimodalSlideExtractor` com imagens JPEG e depois com PDF base64. | Envia partes `image`/`document` corretas, valida/limita enunciados/opções e retorna slides + questões válidas. |
| CT02 | Endpoint `POST /api/ingest/vision` válido e rejeições de segurança/limite | integração | CA04, CA08 | Enviar 2 imagens válidas, depois payloads inválidos (0 imagens, >15 imagens, MIME SVG, >limite). | `201` com `sessionId` no caso válido; `400`/`413` nos inválidos. |
| CT03 | Fallback de PDF visual em `document-parser` preservando `blank.pdf -> 422` | unit/integração | CA03 | Testar PDF sem texto com stream vazio vs PDF com `/XObject` usando mock multimodal e sem API key. | `blank.pdf` retorna `422`; PDF visual com extrator multimodal gera `CanonicalLessonPayload`. |
| CT04 | `universal-extractor` para Google Slides, PDF embed, Canva DOM/Canvas, PowerPoint e HTML | unit | CA01, CA02, CA05, CA06 | Executar extrator contra documentos simulados de cada plataforma. | Detecta corretamente plataforma, extrai ID do Google Slides, URL do PDF, limpa sidebars e sinaliza `needs_vision` quando só houver `<canvas>`. |
| CT05 | Validação MV3 da extensão (`manifest.json`, `content/*.js`, ZIP público e bookmarklet < 4KB) | integração | CA07 | Rodar `build-extension.mjs` + `verify-extension.test.mjs` + testes de `stacy-connector`. | Todos os artefatos MV3 e testes passam com sucesso. |

## URL Complementar

- Documentação técnica: `docs/specs/02-lousa-viva-spec.md`
- Protótipo / mockup: N/A
- Discussões relacionadas: Solicitação direta do usuário na sessão atual
- Referências de design: `packages/stacy-extension/src/popup/popup.css`
- Requisitos originais: `SDD/DONE/2026-11-30_fix-botao-criar-jogo-slide-real-e-stacy.md`
- Issue / PR relacionado: N/A
