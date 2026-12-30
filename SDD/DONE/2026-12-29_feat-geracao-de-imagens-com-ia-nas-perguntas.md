# [FEAT] Geração sob demanda de ilustrações e diagramas com IA nas perguntas

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-29 · **Atualizada em:** 2026-12-30

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que o professor gere **sob demanda** (em perguntas específicas escolhidas por ele no editor/Lobby, nunca em lote automático oculto) recursos visuais pedagógicos com IA acompanhados automaticamente de descrição acessível (`imageAlt`), oferecendo duas modalidades complementares:
  1. **Diagrama Vetorial Didático (SVG sanitizado via `gemini-3.5-flash-lite`):** funciona inclusive em chaves do **Free Tier** do Google AI Studio (`US$ 0,00`), ideal para geometria, frações, gráficos, ciclos naturais, linhas do tempo e esquemas conceituais, ocupando apenas `2 KB a 5 KB` por questão.
  2. **Ilustração Rica Raster (`gemini-3.1-flash-lite-image` — Nano Banana 2 Lite):** para chaves com faturamento ativo (*Paid Tier*), gerando ilustração didática contextualizada (`1K`) automaticamente convertida e comprimida no cliente para WebP compacto (`<= 15 KB`) compatível com o limite de `145 KB` por baralho no Firestore Spark Free, com governança e teto mensal próprio por escola no `/admin`.
- **Problema e evidência (Estudo de Tokens, Custos e Armazenamento):**
  - Hoje, aulas importadas de texto puro, PDFs sem recorte, tópicos criados do zero ou quizzes de reforço nascem `100%` textuais, reduzindo o engajamento visual especialmente no Ensino Fundamental I e II.
  - Porém, **gerar imagens raster com IA altera substancialmente o perfil de consumo e exige cautela arquitetural** conforme apurado na documentação oficial de preços da Gemini API (dez/2026):
    1. **Disponibilidade no Free Tier:** enquanto os modelos textuais usados hoje no AulaPlay (`gemini-3.5-flash-lite` e `gemini-3.1-flash-lite`) possuem **Free Tier gratuito (`US$ 0,00`)**, **todos os modelos nativos de imagem raster (`gemini-3.1-flash-lite-image`, `gemini-nano-banana-2.1`, `gemini-3.1-flash-image`, `gemini-nano-banana-3`) são exclusivos do Paid Tier** (*Free Tier: Not available*). Uma chave gratuita do Google AI Studio receberá erro `403`/`429` ao chamar modelos raster.
    2. **Consumo de tokens e preço unitário (Paid Tier):**
       - **1 baralho de 10 perguntas (somente texto em `gemini-3.5-flash-lite`):** `~3.000` tokens de entrada (`US$ 0,30 / 1M`) + `~1.200` tokens de saída (`US$ 2,50 / 1M`) = **`~4.200` tokens** → **`US$ 0,0039` por baralho** (~**R\$ 0,022** a R\$ 5,70/US\$).
       - **1 imagem raster em `gemini-3.1-flash-lite-image` (Nano Banana 2 Lite — opção mais econômica atual):** `~150` tokens de entrada (`US$ 0,25 / 1M`) + **`1.120` tokens de saída de imagem tarifados a `US$ 30,00 / 1M tokens`** (`12x` a `20x` mais caro por token que texto!) = **`US$ 0,0336` por imagem** (~**R\$ 0,19 por imagem**). *(Para comparação: `gemini-nano-banana-2.1` custa os mesmos `US$ 0,0336`/imagem 1K com input a `US$ 1,50/1M`, e `gemini-3.1-flash-image` custa `US$ 0,045` em 0.5K e `US$ 0,067` em 1K).*
       - **1 diagrama SVG didático em `gemini-3.5-flash-lite`:** `~350` tokens de entrada + `~1.000` tokens de saída textual = `~1.350` tokens → **`US$ 0,00` no Free Tier** ou **`US$ 0,0026` (~R\$ 0,015) no Paid Tier** (**~13x mais barato** que uma imagem raster).
    3. **Comparativo de aumento de gasto (escola com 100 baralhos de 10 perguntas/mês no Paid Tier):**
       - **Base atual (só texto):** `US$ 0,39 / mês` (~R\$ 2,22).
       - **Com Diagrama SVG sob demanda em 3 perguntas/baralho (300 SVGs/mês):** `+US$ 0,78` → **`US$ 1,17 / mês`** (~R\$ 6,67 · **3x** o gasto base; **US\$ 0,00** no Free Tier).
       - **Com Ilustração Raster sob demanda em 3 perguntas/baralho (300 imagens/mês):** `+US$ 10,09` → **`US$ 10,48 / mês`** (~R\$ 59,75 · **~27x** o gasto textual, aumento de **+2.587%**).
       - **Se fosse Raster Automático em todas as 10 perguntas (1.000 imagens/mês):** `+US$ 33,64` → **`US$ 34,03 / mês`** (~R\$ 194,00 · **~87x** o gasto textual, aumento de **+8.625%**), além de estourar o limite de `145 KB` do documento Firestore caso as imagens não sejam fortemente comprimidas.
- **Impacto de não fazer:** Sem geração visual assistida, professores sem acervo de imagens próprio continuam com aulas puramente textuais; por outro lado, implementar geração de imagens sem controle sob demanda, sem modo SVG gratuito e sem teto separado por escola multiplicaria a fatura de IA das escolas em até `87x` e causaria erros `403`/`429` em chaves Free Tier.
- **Para quem é destinado:** Professores autenticados editando perguntas no AulaPlay e administradores gerenciando custos de IA por escola em `/admin`.
- **História de usuário:** Como professor preparando um jogo, quero gerar em 1 clique um diagrama ou ilustração didática apenas para as perguntas que se beneficiam de apoio visual — sabendo antes se minha chave suporta ilustração ou diagrama — enquanto o administrador controla o consumo de imagens separadamente no painel da escola.
- **Como saberemos que deu certo:**
  - `0` imagens geradas sem ação explícita do professor (geração estritamente sob demanda por pergunta, com limite máximo de `6` imagens raster por baralho no plano Spark Free para nunca exceder `145 KB`);
  - `100%` das imagens/diagramas gerados já nascem com `imageAlt` descritivo preenchido automaticamente;
  - Painel `/admin` (aba **Consumo de IA** e **Escolas**) contabiliza separadamente `generate_diagram_svg` e `generate_image_raster`, respeitando permissão por escola (`allowAiRasterImages`).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Adicionar no editor de pergunta (`QuestionReviewDrawer.tsx`) a ação **"Ilustrar com IA"** com escolha explícita entre **Diagrama didático (SVG rápido · compatível com chave gratuita)** e **Ilustração gerada (Nano Banana 2 Lite · requer chave paga habilitada)**, exibindo campo opcional de instrução visual curta (ex.: *"pizza dividida em 8 fatias com 3 pintadas"*) | P0 | CA01, CA02, CA03 |
| RF02 | Implementar geração de **Diagrama SVG Didático** usando o modelo textual ativo (`gemini-3.5-flash-lite` / fallback configurado), retornando JSON `{ svg, imageAlt }`, aplicando sanitizador estrito de SVG (removendo `<script>`, `<foreignObject>`, `<image>`, links externos e atributos `on*`, limitando a `<= 12 KB`) e convertendo para `data:image/svg+xml;utf8,...` | P0 | CA01, CA04 |
| RF03 | Implementar geração de **Ilustração Raster** usando `gemini-3.1-flash-lite-image` (com opção de `gemini-nano-banana-2.1` no `/admin`), calibrando o estilo visual pela faixa etária (`grade`) sem texto embutido que entregue a resposta correta, convertendo o resultado via `canvas` para `data:image/webp;base64,...` (`<= 15 KB`, máx. `512×384`) e preenchendo `imageAlt` acessível | P0 | CA02, CA05 |
| RF04 | Adicionar governança por escola em `/schools/{schoolId}` e `/admin`: toggle `allowAiRasterImages: boolean` (padrão `false` para evitar cobrança inesperada em projetos Paid Tier ou erros `403` em chaves Free Tier) e campo opcional `monthlyAiImageLimit: number | null` | P0 | CA03, CA06 |
| RF05 | Registrar cada geração no ledger `/aiUsage` (`firestore.rules` + `ai-usage-firestore.ts` + `AdminAiUsagePanel.tsx`) com novos `usageType`: `'generate_diagram_svg'` e `'generate_image_raster'`, destacando no painel `/admin` e no CSV o total de imagens geradas e tokens de imagem (`1.120` output tokens por imagem 1K quando não informado diferente pela API) | P0 | CA06, CA07 |
| RF06 | Tratar graciosamente falha de chave Free Tier (`403`/`429` ao tentar `gemini-3.1-flash-lite-image`), oferecendo no próprio alerta um botão de 1 clique **"Gerar como Diagrama Didático (SVG)"** para não frustrar o professor | P1 | CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Respeito estrito ao limite do plano **Firebase Spark Free**: cada WebP gerado deve ter `<= 15 KB` (`<= 20.500` chars em base64), limitando a no máximo `6` imagens raster embutidas por baralho para manter `gameDeckJson <= 145.000` chars com folga para 50 perguntas | P0 | CA05 |
| RNF02 | Segurança contra XSS em SVG: nenhum SVG gerado por IA pode ser injetado via `dangerouslySetInnerHTML`; deve ser sempre renderizado exclusivamente via tag `<img src="data:image/svg+xml..." alt={imageAlt} />` após sanitização da árvore XML | P0 | CA04 |
| RNF03 | Acessibilidade e adequação pedagógica: prompt de sistema deve proibir conteúdo inadequado ao ambiente escolar, proibir exibir a letra/texto do gabarito dentro da arte e exigir `imageAlt` descritivo em português/idioma do baralho (`10..240` chars) | P0 | CA01, CA02 |

### Dependências técnicas

- Depende da entrega prévia de `SDD/2026-12-29_feat-edicao-metadados-baralho-e-quick-wins-partida-imagens.md` (que introduz `imageAlt`, editor de imagem no `QuestionReviewDrawer` e renderização de `imageUrl` nas salas QR Code, Biblioteca e exportações).
- `firestore.rules` (atualização do enum `usageType` em `isValidAiUsage` e campos opcionais `allowAiRasterImages` / `monthlyAiImageLimit` em `isValidSchool`).
- `apps/lousa-viva/src/lib/client-ingest.ts`, `ai-providers.ts`, `ai-usage-firestore.ts`, `schools-firestore.ts`.
- `apps/lousa-viva/src/components/QuestionReviewDrawer.tsx`, `AdminSchoolsPanel.tsx`, `AdminAiUsagePanel.tsx`.

### Recursos necessários

- Para **Diagramas SVG**: funciona com as chaves atuais (inclusive Free Tier do Google AI Studio).
- Para **Ilustrações Raster (`gemini-3.1-flash-lite-image`)**: chave Google AI Studio vinculada a projeto com faturamento Paid Tier habilitado.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um professor com chave Gemini ativa (mesmo no Free Tier) editando uma pergunta no `QuestionReviewDrawer`, quando clica em **"Ilustrar com IA → Diagrama didático (SVG)"**, então o sistema gera em uma única chamada um diagrama vetorial coerente com o enunciado e o ano escolar, preenche automaticamente `imageAlt` e exibe o preview na questão.
- [x] **CA02:** Dado um professor vinculado a uma escola com `allowAiRasterImages = true` e chave Gemini Paid Tier ativa, quando clica em **"Ilustrar com IA → Ilustração gerada"**, então o sistema chama `gemini-3.1-flash-lite-image`, comprime a imagem para WebP (`<= 15 KB`), preenche `imageAlt` e anexa o resultado à questão sem revelar a resposta correta escrita na imagem.
- [x] **CA03:** Dado uma escola com `allowAiRasterImages = false` (padrão) ou uma chave Free Tier que retorne erro de permissão/cota no modelo raster, quando o professor abre ou aciona a geração visual, então a opção raster aparece bloqueada (ou exibe fallback amigável em falha) oferecendo imediatamente a geração por **Diagrama didático (SVG)**.
- [x] **CA04:** Dado um retorno da IA contendo tags potencialmente perigosas em um SVG (como `<script>`, `onload=`, `<foreignObject>` ou URL externa), quando o sanitizador processa o SVG antes de anexar à questão, então os elementos/atributos proibidos são removidos (ou o SVG inválido é rejeitado) e a renderização ocorre apenas dentro de `<img>`.
- [x] **CA05:** Dado um baralho que já possui `6` imagens raster embutidas (ou cujo `gameDeckJson` ultrapassaria `145.000` caracteres), quando o professor tenta gerar uma `7ª` imagem raster, então o sistema informa preventivamente o limite de armazenamento gratuito por baralho e sugere usar Diagrama SVG ou substituir a imagem de outra questão.
- [x] **CA06:** Dado o painel `/admin` na aba **Escolas** e na aba **Consumo de IA**, quando o administrador habilita `allowAiRasterImages` com limite mensal opcional de imagens e professores geram diagramas ou ilustrações, então os usos `generate_diagram_svg` e `generate_image_raster` aparecem discriminados no painel e no CSV, disparando alerta em `80%` e `100%` do limite.
- [x] **CA07:** Dado que o professor apenas importa um PDF, texto ou cria perguntas com IA na Home, quando o baralho é gerado, então **nenhuma** chamada de geração de imagem é disparada automaticamente em segundo plano (`0` tokens de imagem gastos sem clique explícito do professor na pergunta).

## O que a atividade não inclui

- Geração automática em lote de imagens para todas as perguntas na importação inicial: motivo: multiplica o custo de IA em até `87x` por baralho e esgota o limite de `145 KB` do documento Firestore no plano Spark Free.
- Edição conversacional multi-turno ou máscara de inpainting (`gemini-nano-banana-3` hard-mask) dentro do editor de perguntas: motivo: complexidade excessiva de UI e custo mais elevado para o caso de uso rápido de sala de aula.
- Geração de imagens via NVIDIA NIM nesta primeira entrega: motivo: padronizar inicialmente nos modelos nativos Gemini (`gemini-3.5-flash-lite` para SVG e `gemini-3.1-flash-lite-image` para raster) já integrados ao fluxo de chaves atual.

### Considerado para o futuro (P2)

- Botão *"Ilustrar até 3 perguntas sugeridas"* no Lobby (a IA indica quais 3 questões mais precisam de imagem e mostra a estimativa de consumo antes de o professor confirmar).
- Armazenamento das imagens geradas em Firebase Cloud Storage / CDN (em `1K` original sem limite de 6 imagens por baralho) ao migrar para o plano Blaze na Fase 2.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Deseja iniciar a implementação apenas com o modo **Diagrama Didático (SVG)** (custo US\$ 0,00 no Free Tier) + modo **Raster (`gemini-3.1-flash-lite-image`)** desligado por padrão por escola (`allowAiRasterImages = false`), permitindo ligar apenas nas escolas com chave Paid Tier? | PO | Sim | Sim: implementar SVG + Raster desligado por padrão (`allowAiRasterImages = false` por escola), com opção de `gemini-nano-banana-2.1` no `/admin`. | 2026-12-30 |
| D02 | Para professores sem escola vinculada (usando chave geral ou chave pessoal), a geração raster deve ficar liberada apenas quando a chave for pessoal (`scope == 'teacher'`)? | PO | Não | Sim: liberar raster em chave pessoal (`scope == 'teacher'`) e manter desligado na chave geral (`scope == 'all_teachers'`). | 2026-12-30 |
| D03 | Como tratar a dependência da SDD `2026-12-29_feat-edicao-metadados-baralho-e-quick-wins-partida-imagens.md` (ainda em rascunho)? | PO | Não | Implementar nesta entrega apenas o mínimo necessário de `imageAlt` + preview/edição de imagem no `QuestionReviewDrawer` (sem o restante da SDD de quick wins). | 2026-12-30 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Geração e sanitização estrita de Diagrama SVG Didático + `imageAlt` | unit | CA01, CA04 | Simular resposta da IA com SVG válido e SVG malicioso (`<script>`, `onload`, `<foreignObject>`) | SVG limpo vira `data:image/svg+xml` `< 12 KB` com `imageAlt` preenchido; tags/handlers perigosos são eliminados |
| CT02 | Geração de Ilustração Raster (`gemini-3.1-flash-lite-image`), compressão WebP `<= 15 KB` e trava de 6 imagens/`145 KB` | unit | CA02, CA05 | Mockar retorno base64 1K da API, comprimir e tentar adicionar 7ª imagem raster no baralho | Imagem convertida para WebP `<= 15 KB` com `imageAlt`; 7ª imagem bloqueada com sugestão de SVG |
| CT03 | Governança `allowAiRasterImages` e fallback amigável em chave Free Tier (`403`/`429`) | unit | CA03 | Testar escola com `allowAiRasterImages = false` e erro `403` de Paid Tier obrigatório na API | Botão raster bloqueado quando desligado; em erro `403`, oferece fallback em 1 clique para Diagrama SVG |
| CT04 | Contabilização de `generate_diagram_svg` e `generate_image_raster` em `/aiUsage` e regras do Firestore | integração / unit | CA06, CA07 | Validar `firestore.rules` no emulador com os novos `usageType`, agregação mensal e CSV; validar `0` chamadas de imagem na ingestão padrão | Regras aceitam novos `usageType`, painel/CSV discriminam tokens de imagem (`1.120`/img) e ingestão padrão faz `0` chamadas de imagem |

## URL Complementar

- Documentação técnica: Documentação oficial Gemini API Pricing (`gemini-3.1-flash-lite-image`, `gemini-nano-banana-2.1` e `gemini-3.5-flash-lite`)
- Protótipo / mockup: `docs/mockups/formulario-e-dialogo.html`
- Discussões relacionadas: Estudo comparativo de tokens e aumento de gasto com geração de imagens por IA (2026-12-29)
- Referências de design: `docs/skills/perguntas-por-ano-de-ensino.md` e `docs/auditoria-acessibilidade-2026-12-24.md`
- Requisitos originais: `SDD/DONE/2026-12-24_feat-chave-de-ia-por-escola.md` e `SDD/2026-12-29_feat-edicao-metadados-baralho-e-quick-wins-partida-imagens.md`
- Issue / PR relacionado: A preencher ao abrir PR
