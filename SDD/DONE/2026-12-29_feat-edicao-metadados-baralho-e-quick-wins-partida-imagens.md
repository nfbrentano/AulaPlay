# [FEAT] Edição de metadados do baralho e quick wins de partida, resultados e imagens

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-29 · **Atualizada em:** 2027-01-01

## Detalhes da Atividade

- **O que precisa ser feito:** Entregar o pacote de *Quick Wins* de autoria, partida ao vivo e suporte completo a imagens existentes nas perguntas (com custo **zero** de tokens extras de IA):
  1. **Edição completa de metadados e acervo:** permitir editar `Título`, `Disciplina` (`subject`) e `Ano escolar` (`grade`) no Lobby, no `QuestionReviewDrawer` e diretamente em *Meus Baralhos* na Home (incluindo o campo `Disciplina` em *Criar jogo do zero*), adicionar reordenação manual de perguntas, busca/paginação além de 50 baralhos salvos e incluir **Português (`pt`)** como destino de tradução de baralhos.
  2. **Imagens acessíveis em todo o fluxo (QR Code, Editor, Biblioteca e Exportação):** adicionar `imageAlt` opcional em `GameQuestionSchema`, propagar `imageUrl` + `imageAlt` para `LiveRoomPublicQuestionSchema` (exibindo imagens no telão `QrLiveArenaClient` e no celular `StudentControllerClient`), permitir anexar/remover imagem compactada ou URL segura + texto alternativo no `QuestionReviewDrawer`, e preservar imagens na Biblioteca da Escola e na exportação PPTX/PDF.
  3. **Quick Wins de partida e diagnóstico pedagógico:** adicionar na `QrLiveArenaClient` os controles de palco já presentes na Arena Zero-Celular (Tela Cheia, Pausar cronômetro, `+15s`, atalhos de teclado/passador USB e `<LiveRegion />`), e incluir a **Análise de Distratores (contagem A/B/C/D)** por questão no Termômetro Pedagógico (`ResultsClient`).
- **Problema e evidência:**
  - Jogos criados em `apps/lousa-viva/src/components/StartFromScratch.tsx:79-119` nascem sem `subject` (ficando invisíveis nos filtros por disciplina de `HistoryClient` e `LibraryClient`), e títulos/disciplinas/séries gerados na importação não podem ser corrigidos em `LobbyClient.tsx` nem em `QuestionReviewDrawer.tsx`.
  - Em `LauncherClient.tsx:207` e `SavedDecksOrganizer.tsx`, o professor não consegue editar ou exportar um baralho salvo sem abrir um Lobby, não há busca textual e a lista para silenciosamente em 50 baralhos. Em `client-ingest.ts:2002-2024`, `DECK_TRANSLATION_LANGUAGES` traduz apenas para `en`, `es` e `fr`, faltando `pt`.
  - Em `packages/contracts/src/realtime.ts:238-255`, `LiveRoomPublicQuestionSchema` descarta `imageUrl`: questões com gráficos, mapas ou tirinhas perdem a imagem tanto no telão QR (`QrLiveArenaClient.tsx:1910-1957`) quanto no celular do aluno (`StudentControllerClient.tsx:1005-1081`), além de não existir campo de edição de imagem/`imageAlt` em `QuestionReviewDrawer.tsx`.
  - A `QrLiveArenaClient.tsx` carece de controles essenciais de sala de aula (pausa, `+15s`, tela cheia e atalhos para passador de slides), e `ResultsClient.tsx:1281-1351` exibe apenas `%` de acerto sem mostrar qual alternativa errada (A, B, C ou D) atraiu os alunos.
- **Impacto de não fazer:** Professores ficam presos a títulos/disciplinas incorretos, perdem acesso a baralhos antigos após o 50º jogo, não conseguem aplicar questões visuais no Modo QR Code e perdem o principal insumo pedagógico do pós-jogo (entender qual distrator confundiu a turma).
- **Para quem é destinado:** Professores criando, organizando e aplicando jogos (na Lousa ou via QR Code) e alunos participantes em dispositivos móveis ou leitores de tela.
- **História de usuário:** Como professor, quero editar livremente título, disciplina, ano escolar, ordem e imagens acessíveis das minhas perguntas, controlar a sala QR com a mesma fluidez da lousa e ver quantos alunos marcaram cada alternativa nos resultados, para conduzir aulas visuais e revisar exatamente a dúvida da turma.
- **Como saberemos que deu certo:**
  - Professor edita `Título`, `Disciplina`, `Ano escolar`, ordem e imagem (`imageUrl` + `imageAlt`) de qualquer baralho em até `2 cliques` (na Home ou no Lobby) e salva na conta sem estourar `145 KB`;
  - `100%` das questões com `imageUrl` válida exibem a imagem (com zoom e `alt` acessível) tanto na Arena Lousa quanto na Sala QR Code (telão e celular);
  - Na tela de Resultados, toda questão respondida exibe a distribuição por alternativa (`A`, `B`, `C`, `D`);
  - `0` violações de acessibilidade (`axe-core`) nos novos controles.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Adicionar campo `Disciplina` (`subject`, com sugestões rápidas + texto livre `<= 80` chars) em `StartFromScratch.tsx` e permitir editar `Título` (`1..180` chars), `Disciplina` e `Ano escolar` (`grade`) no `LobbyClient` / `QuestionReviewDrawer`, refletindo as alterações ao salvar o baralho e no histórico da partida | P0 | CA01 |
| RF02 | Adicionar em *Meus Baralhos* (`SavedDecksOrganizer.tsx` + `teacher-firestore.ts`): busca instantânea por título/disciplina/série, paginação *"Carregar mais"* (cursor Firestore de 50 em 50), e ações rápidas no menu do card para **Editar**, **Duplicar** e **Exportar PPTX/PDF** sem precisar iniciar partida | P0 | CA02, CA03 |
| RF03 | No `QuestionReviewDrawer.tsx`, permitir reordenar perguntas manualmente (`Mover para cima` / `Mover para baixo`), aplicar tempo em lote (*"Aplicar a todas"*) e incluir **Português (`pt`)** como idioma de destino em `DECK_TRANSLATION_LANGUAGES` (`DeckTranslationModal.tsx`) | P1 | CA04, CA05 |
| RF04 | Estender `GameQuestionSchema` com `imageAlt?: string` (`<= 240` chars) e `LiveRoomPublicQuestionSchema` com `imageUrl?: string` e `imageAlt?: string`; permitir no `QuestionReviewDrawer` anexar imagem local (comprimida automaticamente via `canvas` para WebP `<= 18 KB` / máx. `640×480`), colar/remover imagem e preencher `imageAlt`, alertando caso o baralho se aproxime do limite de `145 KB` | P0 | CA06, CA07 |
| RF05 | Renderizar a imagem da questão (com botão de ampliar em modal acessível e fallback limpo em erro de carregamento) em `QrLiveArenaClient.tsx` e `StudentControllerClient.tsx`, além de preservar imagens `data:image/*` / URLs permitidas na Biblioteca da Escola (`library-publication.ts`) e na exportação PPTX/PDF (`deck-export.ts`), ajustando `img-src` na CSP se necessário | P0 | CA07, CA08 |
| RF06 | Adicionar em `QrLiveArenaClient.tsx` (modo `live_sync`): botão **Pausar / Retomar** cronômetro (recalculando `deadlineMs` nos celulares), botão **`+15s`**, botão **Tela Cheia**, `<LiveRegion />` de anúncios de fase e atalhos de teclado (`Espaço` pausa/revela, `→`/`PageDown` avança, `F` tela cheia, `L` ouvir leitura) | P1 | CA09 |
| RF07 | Estender `GameSessionQuestionStatSchema` com `optionCounts?: Partial<Record<OptionId, number>>`, preenchendo a contagem de escolhas por alternativa tanto na Arena Lousa quanto na Sala QR Code e exibindo a barra/contagem por alternativa em `ResultsClient.tsx` | P0 | CA10 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Operação 100% compatível com o plano **Firebase Spark Free** (`0` chamadas de IA obrigatórias para os recursos desta SDD; imagens anexadas manualmente comprimidas no cliente para respeitar `gameDeckJson <= 145.000` chars e `questionsPublicJson <= 150.000` chars) | P0 | CA06, CA07 |
| RNF02 | Conformidade WCAG 2.1 AA: todos os botões de reordenação, palco QR, modal de zoom de imagem e barras de distratores navegáveis por teclado, com rótulos `pt-BR` e `en-US` completos e `0` violações no `axe-core` | P0 | CA04, CA07, CA09, CA10 |
| RNF03 | Compatibilidade retroativa total com baralhos, sessões e históricos antigos já salvos no Firestore (campos `imageAlt` e `optionCounts` opcionais no schema Zod) | P0 | CA10, CA11 |

### Dependências técnicas

- `packages/contracts/src/game.ts`, `packages/contracts/src/realtime.ts`
- `apps/lousa-viva/src/components/StartFromScratch.tsx`, `LobbyClient.tsx`, `QuestionReviewDrawer.tsx`, `SavedDecksOrganizer.tsx`, `DeckTranslationModal.tsx`
- `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`, `StudentControllerClient.tsx`, `ResultsClient.tsx`
- `apps/lousa-viva/src/lib/teacher-firestore.ts`, `live-room-firestore.ts`, `client-ingest.ts`, `deck-export.ts`, `library-publication.ts`, `i18n/pt-br.ts`, `i18n/en-us.ts`

### Recursos necessários

- Apenas ambiente local do repositório (nenhuma credencial ou serviço pago adicional).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um jogo criado do zero ou importado, quando o professor informa ou altera `Título`, `Disciplina` e `Ano escolar` na criação ou no Lobby/Drawer e salva o baralho, então os novos metadados persistem no Firestore e o jogo é encontrado pelos filtros de disciplina e série na Biblioteca e no Histórico.
- [x] **CA02:** Dado um professor com mais de 50 baralhos salvos na conta, quando acessa *Meus Baralhos* na Home, então pode filtrar por texto e clicar em *"Carregar mais"* para listar as páginas seguintes sem perder a organização de pastas e favoritos.
- [x] **CA03:** Dado um baralho salvo listado na Home, quando o professor aciona o menu de opções do card, então pode abrir a edição das perguntas/metadados, duplicar o baralho ou exportar em PPTX/PDF diretamente sem iniciar uma partida.
- [x] **CA04:** Dado o `QuestionReviewDrawer` aberto com 3 ou mais perguntas, quando o professor move a Pergunta 3 para cima ou aplica `45s` a todas as perguntas, então a ordem e os tempos atualizam imediatamente para a partida e para o salvamento.
- [x] **CA05:** Dado um baralho com perguntas em inglês ou espanhol, quando o professor abre *"Traduzir baralho"* com chave de IA ativa, então a opção **Português (`pt`)** está disponível como idioma de destino (e fica desabilitada apenas quando o baralho já está marcado como `pt`).
- [x] **CA06:** Dado o editor de uma pergunta no `QuestionReviewDrawer`, quando o professor seleciona ou cola uma imagem local (PNG/JPEG/WebP), então o navegador redimensiona e comprime a imagem para WebP compacto (`<= 18 KB`), permite informar a descrição `imageAlt` e bloqueia com mensagem clara caso a soma do baralho ultrapasse o limite de `145 KB` do Firestore.
- [x] **CA07:** Dado uma pergunta contendo `imageUrl` e `imageAlt`, quando a partida é jogada via **QR Code Ao Vivo** (`classic`, `speed_quiz` ou `crypto_hack`), então a imagem aparece com seu `alt` específico tanto no telão do professor quanto no celular do aluno, permitindo ampliação por toque/clique e ocultando o quadro sem quebrar o layout caso a imagem falhe ao carregar.
- [x] **CA08:** Dado um baralho com imagens compactadas (`data:image/webp;base64,...`) dentro do limite de `145 KB`, quando o professor publica na Biblioteca da Escola ou exporta em PPTX/PDF, então as imagens acompanham as respectivas questões.
- [x] **CA09:** Dado uma sala QR em modo `live_sync` durante `QUESTION_ACTIVE`, quando o professor pausa o tempo, adiciona `+15s` ou usa os atalhos `Espaço` / `→` / `F` / `L`, então o cronômetro sincroniza o novo `deadlineMs` com os celulares conectados e leitores de tela anunciam a mudança de estado via `LiveRegion`.
- [x] **CA10:** Dado uma partida encerrada (na Lousa ou via QR Code), quando o professor abre a tela de Resultados (`ResultsClient`), então cada questão exibe a contagem/proporção de respostas em `A`, `B`, `C` e `D` (destacando a correta e os distratores mais escolhidos).
- [x] **CA11:** Dado um registro antigo no Histórico salvo antes desta entrega (sem `optionCounts` ou `imageAlt`), quando o professor abre o relatório em `/results/[sessionId]`, então a tela renderiza normalmente sem erro de validação Zod, omitindo apenas o detalhamento por alternativa indisponível.

## O que a atividade não inclui

- Geração automática ou assistida de imagens inéditas por IA generativa: motivo: envolve consumo de tokens pagos e regras específicas de cota/modelo, tratadas na SDD dedicada `SDD/2026-12-29_feat-geracao-de-imagens-com-ia-nas-perguntas.md`.
- Upload de imagens em alta resolução (> 1 MB cada) em bucket Cloud Storage externo: motivo: manter 100% de operação no plano Firebase Spark Free sem exigir bucket Blaze.
- Suporte a imagens nas cartas do *Jogo da Memória*: motivo: exige redesign específico do grid de pares frente/verso para não comprometer legibilidade em telas pequenas (item P2).

### Considerado para o futuro (P2)

- Upload de imagens em Firebase Cloud Storage / CDN com URLs assinadas quando o projeto migrar do plano Spark Free para Blaze.
- Pares imagem ↔ conceito no *Jogo da Memória* e nos *Flash Cards*.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | No celular do aluno (`StudentControllerClient`), a miniatura da imagem da questão deve vir visível acima do enunciado por padrão (com toque para ampliar) em redes móveis? | design / PO | Não | Sugerido: sim, pois com compressão WebP `<= 18 KB` o peso total de 8 imagens é `< 145 KB` (carrega instantaneamente já na abertura da sala). | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Criação do zero com `Disciplina` e edição de `Título`, `Disciplina` e `Ano escolar` no Lobby/Drawer | unit / integração | CA01 | Criar baralho em `StartFromScratch` com disciplina `"Ciências"`, editar metadados no Lobby e salvar | `GameDeck.title`, `metadata.subject` e `metadata.grade` atualizados e filtráveis na Biblioteca/Histórico |
| CT02 | Busca, paginação (> 50 baralhos) e ações diretas em *Meus Baralhos* | unit | CA02, CA03 | Simular 65 baralhos salvos; filtrar por termo, clicar *"Carregar mais"*, duplicar e abrir edição | Paginação traz os 15 restantes via `startAfter`, filtro encontra os itens e ações funcionam sem abrir `/play` |
| CT03 | Reordenação de perguntas, tempo em lote e tradução para `pt` | unit | CA04, CA05 | Mover questão 2 para posição 1, aplicar `45s` em lote e acionar tradução de baralho `en` -> `pt` | Ordem e tempos atualizados; `DECK_TRANSLATION_LANGUAGES` inclui `pt` e gera prompt em português |
| CT04 | Compressão de imagem local, `imageAlt`, trava de `145 KB` e propagação para QR Code / Biblioteca / Exportação | unit | CA06, CA07, CA08 | Anexar imagem em questão com `imageAlt`, gerar `LiveRoomPublicQuestion`, publicar e exportar PPTX/PDF; testar excesso de tamanho | Imagem WebP compacta e `imageAlt` presentes no payload público QR, na publicação e no export; excesso de `145 KB` exibe aviso claro |
| CT05 | Controles de palco (Pausa, `+15s`, Tela Cheia, Teclado e `LiveRegion`) em `QrLiveArenaClient` | unit / manual | CA09 | Iniciar pergunta `live_sync`, pausar por 5s, somar `+15s` e usar `Espaço` / `→` | `deadlineMs` ajustado sem revelar antes da hora, atalhos respondem e `axe-core` passa com `0` violações |
| CT06 | Distribuição de distratores (`optionCounts`) nos Resultados e retrocompatibilidade com histórico legado | unit | CA10, CA11 | Finalizar partida com escolhas variadas (`A=5, B=2, C=8, D=0`) e abrir também um `GameSessionSummary` antigo sem `optionCounts` | Partida nova exibe barras A/B/C/D exatas; partida legada abre normalmente sem erro |

## URL Complementar

- Documentação técnica: `docs/design-system.md` e `docs/auditoria-acessibilidade-2026-12-24.md` (item `A12` sobre `imageAlt`)
- Protótipo / mockup: `docs/mockups/consistencia-telas-de-jogo.md` e `docs/mockups/formulario-e-dialogo.html`
- Discussões relacionadas: Auditoria de produto e UX (seções 3.2, 3.3, 3.4 e 5.1)
- Referências de design: `docs/voz-e-tom.md`
- Requisitos originais: `SDD/DONE/2026-12-24_feat-verdadeiro-ou-falso-e-criar-do-zero.md`, `SDD/DONE/2026-12-22_traducao-automatica-baralho.md` e `SDD/DONE/2026-12-17_compartilhamento-jogos-qrcode-pin-e-ranking.md`
- Issue / PR relacionado: A preencher ao abrir PR
