# [UI] Unificar botão de upload de imagens e arquivos (PDF, PPTX, TXT, JSON)

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-26 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26 na `main` (PR #50, `8e5479d`): `unified-upload.test.ts`, `home-layout-hierarchy.test.ts`, `form-and-dialog.test.ts`, `i18n.test.ts`, `page-structure.test.ts`, `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Conferência visual no navegador (`CA01`, `CA02` / `CT02`) ficou diferida para `SDD/2026-12-25_chore-validacao-manual-das-features.md` (checagem local bloqueada por `EPERM` no Chrome DevTools).
> **Validação:** `tsc --noEmit`, `eslint` e 43/43 testes (`unified-upload`, `home-layout-hierarchy`, `form-and-dialog`, `i18n`, `page-structure`, `ingest-vision`) passaram localmente; falta CT02 (conferência visual no preview).

## Detalhes da Atividade

- **O que precisa ser feito:** Reunir em uma única área e um único botão o envio de imagens/prints de slides e de arquivos de aula (`.pdf`, `.pptx`, `.txt`, `.json`) na tela inicial (`LauncherClient.tsx`).
- **Problema e evidência:** Hoje a tela inicial exibe dois seletores separados: uma área tracejada com "Selecionar ou tirar foto (0/15)" para imagens e, mais abaixo ao lado do título, um segundo botão "Escolher arquivo" para PDF/PPTX/TXT/JSON. Isso divide a atenção e gera dúvida sobre qual botão usar.
- **Impacto de não fazer:** O professor perde tempo procurando o botão certo e o formulário inicial fica mais poluído visualmente.
- **Para quem é destinado:** Professores importando aulas pela tela inicial no celular ou computador.
- **História de usuário:** Como professor, quero um único botão e uma única área de arraste para enviar imagens ou o arquivo da aula, para começar mais rápido e com menos dúvida.
- **Como saberemos que deu certo:** Existe apenas um `<input type="file">` e um único botão principal de upload na importação; selecionar ou arrastar imagens mostra a grade de slides, selecionar ou arrastar PDF/PPTX/TXT/JSON mostra o chip do arquivo com botão de remover, e o campo de título ganha largura total limpa.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Unificar os dois campos `<input type="file">` em um único `<input>` múltiplo que aceita imagens (`.png`, `.jpg`, `.jpeg`, `.webp`) e documentos (`.pdf`, `.pptx`, `.txt`, `.json`, `.aulaplay.json`) | P0 | CA01, CA02 |
| RF02 | Ao selecionar ou arrastar imagens, adicioná-las na fila `selectedImages` (até 15) limpando `selectedFile`; ao selecionar ou arrastar um documento suportado, defini-lo em `selectedFile` limpando `selectedImages` | P0 | CA01, CA02 |
| RF03 | Exibir claramente o estado selecionado dentro da própria área unificada: grade de miniaturas para imagens ou chip com nome do arquivo e botão `Remover` para documento | P0 | CA01, CA02 |
| RF04 | Se o usuário misturar imagens e documento na mesma seleção, ou enviar mais de 1 documento, ou formato não suportado, exibir aviso claro sem falha silenciosa | P1 | CA03 |
| RF05 | Manter `Ctrl+V` / `Cmd+V` para colar prints/imagens e ampliar o campo "Título da aula (opcional)" para a largura total | P0 | CA04 |
| RF06 | Alinhar rótulos e mensagens em `pt-BR` e `en-US` | P0 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Passa em `form-and-dialog.test.ts` (nenhum `<input>` de texto/número fora de `Field`) e `i18n.test.ts` | P0 | CA05 |
| RNF02 | Alvos de toque mínimos de 44 px (`GameButton`) e anúncios `role="status"` / `role="alert"` | P0 | CA05 |
| RNF03 | Não altera contratos, APIs de ingestão nem `firestore.rules` | P0 | CA01 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/client-image-ingest.ts` (helper puro `classifyUnifiedUploadFiles`)
- `apps/lousa-viva/src/components/LauncherClient.tsx`
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` e `apps/lousa-viva/src/lib/i18n/en-us.ts`
- `apps/lousa-viva/src/__tests__/ingest-vision.test.ts` (ou novo teste unitário `unified-upload.test.ts`)

### Recursos necessários

- N/A — ajuste local de interface e helper puro.

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado que estou na tela inicial, quando seleciono ou arrasto uma ou mais imagens no botão/área única, então elas aparecem na grade de slides (até 15) e qualquer arquivo anterior é limpo. *(Implementado e helper coberto por teste unitário; falta conferência visual no preview — CT02.)*
- [ ] **CA02:** Dado que estou na tela inicial, quando seleciono ou arrasto um `.pdf`, `.pptx`, `.txt` ou `.json`, então ele aparece como arquivo selecionado dentro da mesma área com opção de remover, e quaisquer imagens anteriores são limpas. *(Implementado e helper coberto por teste unitário; falta conferência visual no preview — CT02.)*
- [x] **CA03:** Dado que seleciono arquivos misturados (imagens + documento), mais de um documento, ou um arquivo não suportado, quando o app processa a seleção, então exibe um aviso claro explicando o ocorrido.
- [x] **CA04:** Dado que colo uma imagem com `Ctrl+V`/`Cmd+V`, quando o evento ocorre, então ela continua sendo adicionada à fila de slides normalmente.
- [x] **CA05:** Dado o app em `pt-BR` ou `en-US`, quando inspeciono o formulário inicial, então existe apenas um botão principal de upload, o título ocupa a largura toda e os textos estão traduzidos nos dois idiomas.

## O que a atividade não inclui

- Misturar imagens + PDF na mesma geração com IA: motivo: as pipelines de visão e de documento são distintas hoje.
- Permitir múltiplos PDFs/PPTXs de uma vez: motivo: fora do escopo do pedido.

### Considerado para o futuro (P2)

- Combinar páginas de PDF e fotos avulsas em uma única aula antes da geração.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Se o usuário selecionar imagens e um documento ao mesmo tempo, qual deve prevalecer? | dev | Não | Selecionar o documento e avisar claramente que deve ser enviado ou imagens ou 1 arquivo por vez | 2026-12-26 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Helper `classifyUnifiedUploadFiles` | unit | CA01, CA02, CA03 | Testar só imagens, só 1 PDF/PPTX/TXT/JSON, múltiplos docs, mistura imagem+PDF e formato inválido | Classificação e avisos exatos |
| CT02 | Interface unificada no navegador | manual | CA01, CA02, CA04, CA05 | No preview, enviar fotos e PDF pelo mesmo botão e por arraste, colar print e alternar pt-BR/en-US | Um único botão claro; estados certos; sem regressão |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/components/LauncherClient.tsx`, `apps/lousa-viva/src/lib/client-image-ingest.ts`
- Protótipo / mockup: N/A — consolida a área tracejada existente
- Discussões relacionadas: solicitação do PO em 2026-12-26 ("juntar o botão de upload de imagens e PDFs simplificando a experiencia do usuário")
- Referências de design: dropzone tracejada de `LauncherClient.tsx`
- Requisitos originais: "juntar o botão de upload de imagens e PDFs simplificando a experiencia do usuário"
- Issue / PR relacionado: a preencher após abrir o PR
