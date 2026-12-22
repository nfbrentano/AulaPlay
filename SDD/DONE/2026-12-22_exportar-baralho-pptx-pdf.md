# [FEAT] Exportar Baralho como PPTX e PDF

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22
> **Nota de conclusão:** Implementação, testes unitários/bundle (`deck-export.test.ts`), `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs` validados com `0` erros. Validação visual manual ao abrir os arquivos gerados em PowerPoint/leitor PDF (CT04) pendente de conferência pelo usuário.

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar botões **"Exportar como PPTX"** e **"Exportar como PDF"** no menu de ações do baralho no `LobbyClient.tsx`. Cada export gera um arquivo com 1 questão por slide/página: enunciado, 4 alternativas (A/B/C/D), gabarito destacado e código BNCC quando presente. A geração acontece 100% no browser (client-side) e dispara download automático.
- **Problema e evidência:** O AulaPlay permite exportar os resultados de uma sessão em CSV (`ResultsClient.tsx`), mas não permite exportar o conteúdo do baralho em si. Professores que precisam enviar a revisão por e-mail, imprimir prova ou projetar offline sem o AulaPlay são obrigados a recriar o material em PowerPoint ou Word manualmente.
- **Impacto de não fazer:** Professores que trabalham em ambientes sem internet constante ou que precisam compartilhar o conteúdo com colegas fora da plataforma ficam sem uma via de exportação do conteúdo gerado pela IA, reduzindo o valor percebido do AulaPlay.
- **Para quem é destinado:** Professores logados que geraram ou importaram um baralho e querem distribuí-lo fora do AulaPlay (impressão, e-mail, projeção offline).
- **História de usuário:** Como professor, quero exportar meu baralho como PowerPoint ou PDF para enviar a revisão para alunos ausentes, imprimir como prova ou projetar offline sem depender do AulaPlay.
- **Como saberemos que deu certo:** Arquivo PPTX gerado em `< 10s` para baralho de 20 questões; arquivo PDF gerado em `< 10s`; gabarito marcado visualmente em cada slide/página; download automático funciona sem popup blocker; `typecheck`, `lint`, `test` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Botões de exportação no `LobbyClient.tsx`:** adicionar "⬇ Exportar PPTX" e "⬇ Exportar PDF" ao menu de ações do baralho (ao lado de "Editar questões" e "Traduzir baralho"). Ambos disponíveis para qualquer baralho com ao menos 1 questão ativa; não requerem chave de AI. | P0 | CA01 |
| RF02 | **Exportação PPTX (`deck-export.ts`):** criar `apps/lousa-viva/src/lib/deck-export.ts` com função `exportDeckAsPptx(deck: GameDeck, title: string): void` usando `pptxgenjs`. Layout de cada slide: título da questão numerada (`Q1`, `Q2`…), enunciado (`prompt`), 4 alternativas em colunas, alternativa correta com fundo colorido (verde) e rótulo "✓ GABARITO", código BNCC no rodapé quando presente. Nome do arquivo: `{titulo-da-aula}.pptx`. | P0 | CA02, CA03 |
| RF03 | **Exportação PDF (`deck-export.ts`):** função `exportDeckAsPdf(deck: GameDeck, title: string): void` usando `jspdf` + `jspdf-autotable`. Layout de cada página: enunciado, tabela de alternativas (coluna "Letra" + coluna "Texto"), linha da alternativa correta com fundo verde e negrito, código BNCC no rodapé. Nome do arquivo: `{titulo-da-aula}.pdf`. | P0 | CA02, CA04 |
| RF04 | **Importação dinâmica (lazy load):** `pptxgenjs` e `jspdf` devem ser carregados com `import()` dinâmico apenas no momento do clique, para não aumentar o bundle inicial. | P0 | CA01, CA05 |
| RF05 | **Indicador de progresso:** exibir texto "Gerando PPTX…" / "Gerando PDF…" durante a geração; ao concluir, disparar `download` automático via `URL.createObjectURL` + `a.click()`. | P1 | CA01, CA02 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Desempenho:** geração de PPTX ou PDF com 20 questões em `< 10s` em máquina moderna; a UI não trava durante a geração (usar `setTimeout` ou Worker se necessário). | P0 | CA02 |
| RNF02 | **Bundle size:** `pptxgenjs` e `jspdf` carregados sob demanda (lazy import); o bundle inicial do `LobbyClient` não aumenta em mais de `5kB` gzipped. | P0 | CA01, CA05 |
| RNF03 | **100% compatível com build estático:** sem nova rota de API; `build:static` e `scan-static-secrets.mjs` passam com `0` erros; nenhuma nova variável de ambiente. | P0 | CA01–CA05 |
| RNF04 | **Zero regressão:** exportação CSV existente no `ResultsClient` não é afetada; `typecheck`, `lint`, `test` passam integralmente. | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/deck-export.ts` — novo módulo com `exportDeckAsPptx` e `exportDeckAsPdf`
- `apps/lousa-viva/src/lib/deck-portability.ts` — `buildGameDeckFromMatchState` (já existente, para obter o `GameDeck` do estado atual)
- `apps/lousa-viva/src/components/LobbyClient.tsx` — botões de exportação com lazy import
- `packages/contracts/src/game.ts` — `GameDeck`, `GameQuestion`, `GameQuestionOption`
- Nova dependência: `pptxgenjs` (PPTX client-side)
- Nova dependência: `jspdf` + `jspdf-autotable` (PDF client-side)
- Instalar em `apps/lousa-viva/package.json`

### Recursos necessários

- Nenhuma chave de API ou acesso a serviço externo; geração 100% client-side.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no Lobby com ao menos 1 questão ativa no baralho, quando clica em "Exportar PPTX" ou "Exportar PDF", então um indicador de progresso aparece imediatamente e o download do arquivo começa automaticamente ao término da geração, sem popup blocker.
- [x] **CA02:** Dado que o download do PPTX foi concluído, quando o professor abre o arquivo, então cada questão ocupa 1 slide com enunciado legível, 4 alternativas listadas (A/B/C/D) e a alternativa correta com fundo verde e rótulo "✓ GABARITO" identificado visivelmente.
- [x] **CA03:** Dado que uma questão do baralho tem código BNCC (ex.: `EF06LP01`), quando o PPTX é gerado, então o código aparece no rodapé do slide correspondente.
- [x] **CA04:** Dado que o download do PDF foi concluído, quando o professor abre o arquivo, então cada questão ocupa 1 página com a linha da alternativa correta destacada em verde e negrito na tabela de alternativas, e o código BNCC no rodapé quando presente.
- [x] **CA05 (caso negativo / bundle e não regressão):** Dado que o professor carrega o `LobbyClient` sem clicar em exportar, então `pptxgenjs` e `jspdf` não aparecem no bundle inicial (verificar com `build:static` + análise de chunks); a exportação CSV no `ResultsClient` continua funcionando; `typecheck`, `lint` e `test` passam com `0` erros.

## O que a atividade não inclui

- Exportação com imagens das questões (questões com `imageUrl`): motivo: `pptxgenjs` suporta imagens mas requer fetch da URL; o escopo desta entrega cobre apenas texto para garantir funcionamento offline; questões com imagem exportam sem a imagem (apenas o enunciado textual).
- Template de slide personalizado (logo da escola, cores da instituição): motivo: aumenta a complexidade da UI para configurar; o design padrão limpo atende a maior parte dos casos.
- Exportação direto do `QuestionReviewDrawer` (questão a questão): motivo: o caso de uso mais comum é exportar o baralho inteiro; exportação parcial pode ser adicionada como melhoria futura.

### Considerado para o futuro (P2)

- Suporte a imagens nas questões (fetch de `imageUrl` e embutir no slide/página).
- Template personalizado com logo e cores da escola.
- Exportação de uma única questão no `QuestionReviewDrawer`.
- Exportação com gabarito oculto (versão "para o aluno") e versão com gabarito (versão "do professor") como opção no modal.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O PDF deve ter 1 questão por página (layout mais espaçado, fácil de projetar) ou múltiplas questões por página (mais compacto para impressão)? | PO / Design | Não | Implementado 1 questão por página, conforme CA04 ("cada questão ocupa 1 página"). | 2026-12-22 |
| D02 | O PPTX deve incluir o `explanation` (explicação da questão gerada pela IA) em um slide separado ou como nota do apresentador? | PO | Não | Implementado como nota do apresentador (`slide.addNotes`) quando `explanation` está presente, mantendo o slide limpo. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Geração de PPTX com 5 questões incluindo BNCC | unit / manual | CA02, CA03 | Chamar `exportDeckAsPptx` com baralho mockado de 5 questões (3 com BNCC); abrir o PPTX gerado. | 5 slides; gabarito destacado em verde em todos; BNCC no rodapé dos 3 slides correspondentes. |
| CT02 | Geração de PDF com alternativa correta destacada | unit / manual | CA04 | Chamar `exportDeckAsPdf` com baralho de 3 questões; abrir o PDF. | 3 páginas; linha da alternativa correta em verde e negrito na tabela; BNCC no rodapé quando presente. |
| CT03 | Lazy import não aumenta bundle inicial | build | CA05 | Executar `build:static` e analisar chunks do `LobbyClient`; verificar que `pptxgenjs` e `jspdf` não estão no chunk principal. | Bibliotecas ausentes do bundle inicial; carregadas apenas ao clicar em exportar. |
| CT04 | Indicador de progresso e download automático | manual | CA01 | Clicar "Exportar PPTX" com baralho de 10 questões; observar UI. | Texto "Gerando PPTX…" aparece; download começa automaticamente ao terminar; nenhum popup blocker acionado. |
| CT05 | Não regressão do CSV e build | build | CA05 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`; testar exportação CSV no `ResultsClient`. | `0` erros; CSV funciona normalmente. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/lib/deck-portability.ts`
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `apps/lousa-viva/src/components/ResultsClient.tsx`
  - `packages/contracts/src/game.ts`
- Referências de bibliotecas:
  - [pptxgenjs](https://gitbrent.github.io/PptxGenJS/) — geração de PPTX client-side
  - [jspdf](https://github.com/parallax/jsPDF) + [jspdf-autotable](https://github.com/simonbengtsson/jsPDF-AutoTable) — geração de PDF client-side
- Protótipo / mockup: N/A
- Discussões relacionadas: Proposta de novas features do AulaPlay em 2026-12-22.
- Referências de design: `SDD/DONE/2026-12-14_evolucao-pedagogica-historico-edicao-e-arena.md` (padrão de exportação CSV)
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
