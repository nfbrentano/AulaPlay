# [FEAT] Melhorias de Experiência na Captura Visual, Importação de Imagens e Geração de Perguntas

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-07 · **Atualizada em:** 2026-12-07

## Detalhes da Atividade

- **O que precisa ser feito:** Evoluir a experiência de criação de jogos a partir de slides externos (Canva, PowerPoint, PDFs e prints) adicionando: (1) prévia/desfazer na barra flutuante de Captura Multi-Slide, (2) upload e colagem direta (`Ctrl+V` / `Cmd+V`) de imagens de slides na tela inicial do Lousa Viva para funcionar também fora do Chrome, (3) feedback passo-a-passo com botão de tentar novamente na extensão, (4) seletor de quantidade de questões na geração por IA, e (5) correção da dependência `eslint-plugin-react-hooks` no build do app web.
- **Problema e evidência:** Hoje, no HUD Multi-Slide (`capture-hud.ts`), se o professor capturar um slide errado precisa clicar em `"Limpar"` e perder toda a fila; além disso, professores usando Safari, Firefox, Edge sem extensão ou iPad não conseguem usar `POST /api/ingest/vision` pela tela inicial (`LauncherClient.tsx`); e durante o `next build` o ESLint emite aviso de módulo ausente para `eslint-plugin-react-hooks`.
- **Impacto de não fazer:** Atrito desnecessário para professores que capturam vários slides no Canva/PowerPoint (ter que recomeçar do zero se errar um print), impossibilidade de usar leitura visual sem a extensão Chrome, e build com aviso de lint pendente.
- **Para quem é destinado:** Professores que preparam e projetam aulas em qualquer navegador ou dispositivo (desktop e tablet) usando slides visuais.
- **História de usuário:** Como professor preparando um quiz a partir de slides no Canva, PowerPoint ou imagens soltas, quero poder desfazer capturas erradas, colar prints direto na tela inicial e escolher quantas perguntas a IA deve gerar, para montar o jogo com agilidade e controle.
- **Como saberemos que deu certo:** Professor consegue colar ou enviar 1–15 imagens na tela inicial e abrir o Lobby em <= 15s; no HUD Multi-Slide consegue desfazer a última captura sem zerar a fila; e `next build` executa sem warnings de ESLint.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Adicionar no HUD Multi-Slide (`capture-hud.ts`) o botão **"Desfazer última"** (remove apenas o último frame da fila persistida) e contador visual da última captura realizada. | P0 | CA01 |
| RF02 | Adicionar na seção **"2. Importar Aula"** da tela inicial (`LauncherClient.tsx`) suporte a upload múltiplo e colagem (`Ctrl+V` / `Cmd+V`) de imagens de slides (`.png`, `.jpg`, `.webp`, até 15 imagens) enviando para `POST /api/ingest/vision`. | P0 | CA02 |
| RF03 | Exibir no popup da extensão e no HUD feedback claro de etapa (`Lendo slides...` -> `Gerando perguntas com IA...` -> `Abrindo Lobby...`) com opção de tentar novamente em caso de falha transitória sem perder a fila capturada. | P1 | CA03 |
| RF04 | Permitir ao professor selecionar a quantidade desejada de questões geradas por IA (`4`, `6` padrão ou `10`) na importação de aula e no envio visual, repassando `targetCount` ao `QuizExtractor` / `GeminiMultimodalSlideExtractor`. | P1 | CA04 |
| RF05 | Adicionar `eslint-plugin-react-hooks` às `devDependencies` de `apps/lousa-viva/package.json` para eliminar o aviso de carregamento do plugin durante `next build`. | P1 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Manter conformidade total de acessibilidade (WCAG AA): controles nativos `<button>`, regiões `role="status"` / `aria-live="polite"` para anúncios de captura/colagem e textos alternativos nas miniaturas. | P1 | CA01, CA02 |
| RNF02 | Comprimir imagens coladas/enviadas no navegador (canvas client-side máx. 1280px JPEG) antes do `POST /api/ingest/vision` para respeitar o limite de 12 MB com baixa latência. | P1 | CA02 |

### Dependências técnicas

- `packages/stacy-extension/src/{capture-hud.ts,service-worker.js,popup/popup.js}`
- `apps/lousa-viva/src/components/LauncherClient.tsx`
- `apps/lousa-viva/src/lib/vision-ingest.ts`
- `apps/lousa-viva/src/app/api/ingest/document/route.ts`
- `apps/lousa-viva/package.json`

### Recursos necessários

- Chave `GEMINI_API_KEY` configurada em `apps/lousa-viva/.env.local`.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor capturou 4 slides no HUD Multi-Slide, quando clica em **"Desfazer última"**, então apenas o 4º slide é removido da fila no `chrome.storage.local` e o contador passa para `3/15`.
- [x] **CA02:** Dado que o professor está na tela inicial (`/`), quando seleciona ou cola (`Ctrl+V`/`Cmd+V`) de 1 a 15 imagens (`.png`, `.jpg`, `.webp`) e clica em **"Importar e Gerar Jogo"**, então o app envia as imagens para `POST /api/ingest/vision` e redireciona para `/lobby/[sessionId]`.
- [x] **CA03:** Dado que uma submissão da fila de capturas falha por timeout ou erro `503`, quando o erro é exibido no HUD/popup, então a fila capturada **não** é apagada, permitindo tentar novamente em 1 clique.
- [x] **CA04:** Dado que o professor selecionou `10 questões` antes de importar slides expositivos ou imagens, quando a IA gera o baralho, então `targetCount: 10` é enviado ao extrator (limitado ao teto seguro de 10 questões).
- [x] **CA05:** Dado o comando `next build` em `apps/lousa-viva`, quando executado após instalar `eslint-plugin-react-hooks`, então o build finaliza com exit code `0` e sem erro `Cannot find module 'eslint-plugin-react-hooks'`.
- [x] **CA06:** Dado que o professor cola um arquivo não-imagem (ex.: `.exe` ou `.svg`) na área de importação da tela inicial, então o arquivo é rejeitado com mensagem clara sem enviar requisição inválida ao servidor (caso negativo).

## O que a atividade não inclui

- Edição gráfica de imagens (recorte/anotação de prints antes do envio): motivo: complexo demais agora e desnecessário porque o prompt multimodal já instrui o Gemini a ignorar barras de ferramentas e menus.
- Publicação automatizada na Chrome Web Store (geração de `CHROMEWEBSTORE.md`, política de privacidade pública e screenshots da loja): motivo: outra iniciativa, a ser feita quando a extensão sair do piloto local.

### Considerado para o futuro (P2)

- Atalho global do Chrome via `chrome.commands` para capturar slides mesmo com foco fora da página (ex.: em tela cheia do Canva/PowerPoint).
- Botão no Lobby **"Gerar +3 questões extras com IA"** aproveitando o contexto já extraído da aula.
- Preparação de publicação na Chrome Web Store (`CHROMEWEBSTORE.md` + política de privacidade hospedada).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | Deseja priorizar primeiro os bugfixes de estabilidade (`2026-12-07_fix-estabilidade-conector-multimodal-e-storage.md`) antes das melhorias de UX? | PO / Usuário | Não | Concluído anteriormente (`SDD/DONE/2026-12-07_fix-estabilidade-conector-multimodal-e-storage.md`). |
| D02 | Quais opções de quantidade de questões fazem mais sentido no seletor rápido (`4 / 6 / 10` ou `5 / 8 / 12`)? | PO / Usuário | Não | Adotado o padrão sugerido: `4 / 6 / 10`. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Remoção individual (`Desfazer última`) preservando demais capturas | unit/manual | CA01 | Capturar 3 slides no HUD, acionar `LOUSA_VISION_POP_LAST` e verificar contador e storage. | Fila mantém os 2 primeiros slides intactos e exibe `2/15`. |
| CT02 | Upload e colagem de imagens na tela inicial (`/`) | integração/manual | CA02, CA06 | Selecionar 2 `.png` válidos, depois tentar um `.svg`; acionar importação. | `.svg` é bloqueado localmente; `.png`s geram sessão `201` e abrem o Lobby. |
| CT03 | Preservação da fila em erro `503` no HUD | unit/manual | CA03 | Simular resposta `503` em `LOUSA_VISION_SUBMIT_QUEUE` e consultar fila no storage. | Fila permanece intacta permitindo reenvio imediato. |
| CT04 | Repasse de `targetCount` (`4`, `6`, `10`) até o extrator Gemini | unit/integração | CA04 | Enviar `targetCount: 10` para `/api/ingest/vision` e `/api/ingest/document` com mock do extrator. | Extrator recebe `targetCount: 10` (clamped entre 1 e 10). |
| CT05 | `next build` sem warning de `eslint-plugin-react-hooks` | integração | CA05 | Executar `next build` em `apps/lousa-viva`. | Compilação e lint concluem limpos sem erro de plugin ausente. |

## URL Complementar

- Documentação técnica: `docs/specs/02-lousa-viva-spec.md`
- Protótipo / mockup: N/A
- Discussões relacionadas: Auditoria técnica pós-entrega da extensão universal v0.2.0
- Referências de design: `apps/lousa-viva/src/components/LauncherClient.tsx`
- Requisitos originais: `SDD/2026-12-07_fix-estabilidade-conector-multimodal-e-storage.md`
- Issue / PR relacionado: N/A
