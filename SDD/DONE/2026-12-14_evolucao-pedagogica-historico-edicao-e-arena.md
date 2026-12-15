# [FEAT] Evolução Pedagógica: Histórico de Partidas, Quiz de Reforço, Edição Persistente de Baralhos e Controles Avançados da Lousa

> **Status:** Concluído
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-14 · **Atualizada em:** 2026-12-14

## Detalhes da Atividade

- **O que precisa ser feito:** Evoluir a utilidade pedagógica e a fluidez de uso do **AulaPlay** (`apps/lousa-viva`) em sala de aula sobre a base já existente (Firestore, `GameDeck`, `QuestionReviewDrawer`, `ResultsClient` e `ArenaClient`), entregando 4 capacidades integradas:
  1. **Histórico de Partidas e Evolução da Turma (`/history`):** listar partidas finalizadas já salvas em `/teachers/{uid}/sessions` para reabrir relatórios completos (Pódio, Termômetro Pedagógico, CSV e PDF) e acompanhar desempenho por habilidade BNCC.
  2. **Quiz de Reforço em 1 Clique (pós-jogo):** a partir dos *Pontos de Atenção* (`< 70%` de acerto) em `ResultsClient.tsx`, permitir criar imediatamente um novo jogo focado apenas nas questões difíceis (ou gerar variações inéditas desses tópicos via Gemini quando houver chave ativa).
  3. **Edição Completa Persistente e Compartilhamento de Baralhos:** expandir `QuestionReviewDrawer.tsx` para adicionar, duplicar e excluir questões, editar explicação e código BNCC, regenerar questão individual com IA e salvar as alterações de volta no Firestore (`/teachers/{uid}/decks/{deckId}`), além de exportar/importar baralhos via arquivo `.aulaplay.json` entre professores.
  4. **Controles Avançados de Lousa na Arena (`ArenaClient.tsx`):** adicionar desfazer/limpar seleção antes da revelação, botão `+15s` no cronômetro, sorteio aleatório da equipe da vez no modo por turnos e ampliação (lightbox/zoom) da imagem ilustrativa da questão.
- **Problema e evidência:**
  1. `saveTeacherSession` (`teacher-firestore.ts:203`) já persiste o resumo de toda partida finalizada (`status: "finished"`, `summaryJson`), mas não existe nenhuma página ou listagem na UI para o professor consultar aulas passadas após fechar a aba `/results/<sessionId>`.
  2. Ao identificar questões com baixo acerto (`< 70%`) no Termômetro Pedagógico, o professor só consegue revisar passivamente no `ReviewMissedModal`, sem opção de transformar aqueles pontos em uma rodada de reforço imediata.
  3. `QuestionReviewDrawer.tsx` permite editar enunciado, alternativas, gabarito e tempo apenas em memória da sessão (`MatchState`), sem botão para adicionar/excluir questões, editar explicação/BNCC ou persistir melhorias no baralho salvo em `/teachers/{uid}/decks/{deckId}`.
  4. Na `ArenaClient.tsx`, cliques acidentais em lousas touch antes de revelar o gabarito não têm ação rápida de limpar/desfazer, a imagem da questão fica limitada a `w-72` (`ArenaClient.tsx:588`, pequena para gráficos/mapas no fundo da sala) e não há extensão rápida de tempo (`+15s`) nem sorteio de equipe.
- **Impacto de não fazer:** Professores perdem acesso prático aos relatórios salvos no Firestore, precisam re-editar os mesmos quizzes toda vez que reabrem um baralho e não aproveitam os dados do Termômetro Pedagógico para gerar reforço ativo em sala.
- **Para quem é destinado:** Professores autenticados preparando aulas, conduzindo jogos na lousa digital/projetor e analisando o aprendizado das turmas ao longo do bimestre.
- **História de usuário:** Como professor usando o AulaPlay com minhas turmas, quero consultar partidas anteriores, refinar e salvar meus baralhos de forma definitiva, gerar um quiz de reforço a partir dos erros da turma e ter controles ágeis na lousa para conduzir debates em sala.
- **Como saberemos que deu certo:**
  - Professores conseguem localizar e reabrir qualquer uma das últimas `20` partidas finalizadas em até `2 cliques` a partir da Home (`/history`), com `0` leituras desnecessárias na tela inicial (consulta sob demanda).
  - Gerar um **Quiz de Reforço** a partir dos Pontos de Atenção abre um novo `/lobby/<sessionId>` em `< 1s` (modo direto) ou `< 15s` (variações IA).
  - Edições feitas no `QuestionReviewDrawer` persistem ao reabrir o baralho em outra sessão ou computador (`saveTeacherDeck`).
  - Exportar e importar um arquivo `.aulaplay.json` preserva `100%` das perguntas, gabaritos, explicações e códigos BNCC.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Página de Histórico de Partidas (`/history`) e acesso pela Home:** implementar consulta paginada (`listTeacherSessions`, `limit <= 20`) em `/teachers/{uid}/sessions` ordenada por `updatedAt desc`, exibindo título, data, modo/dinâmica, taxa geral de acerto (`%`), habilidades BNCC e ações para **Ver Relatório** (`/results/<sessionId>`) ou **Aplicar Novamente** (`/lobby/<newSessionId>`), com filtro local por título/disciplina e agregação resumida por código BNCC. | P1 | CA01, CA02 |
| RF02 | **Quiz de Reforço em 1 Clique pós-jogo (`ResultsClient.tsx`):** quando `analysis.allAttentionQuestions.length > 0`, exibir duas opções na tela de resultados e no `ReviewMissedModal`: (a) **Rejogar apenas Pontos de Atenção** (cria nova sessão imediata com as questões abaixo de 70% de acerto) e (b) **Gerar Variações de Reforço com IA** (quando houver chave Gemini ativa em `/aiKeys`, gera novas questões inéditas sobre os mesmos conceitos errados). | P1 | CA03 |
| RF03 | **Editor completo e persistente no Lobby (`QuestionReviewDrawer.tsx` + `game-engine.ts`):** adicionar ações para **+ Nova Questão**, **Duplicar**, **Excluir** (garantindo mínimo de 1 questão ativa), editar `explanation` e `bnccCode`, solicitar **Regenerar questão com IA** (quando houver chave ativa) e botão **Salvar alterações no meu baralho** persistindo o `GameDeck` atualizado em `/teachers/{uid}/decks/{deckId}` via `saveTeacherDeck`. | P1 | CA04, CA05 |
| RF04 | **Exportação e Importação de Baralho Portátil (`.aulaplay.json`):** permitir baixar qualquer baralho do Lobby ou da lista "Meus baralhos recentes" em JSON validado por `GameDeckSchema` (sem PII) e reimportá-lo pelo formulário da Home em outra conta de professor da escola. | P1 | CA06 |
| RF05 | **Controles avançados na Arena (`ArenaClient.tsx`):** durante `QUESTION_ACTIVE`, disponibilizar (a) botão **Limpar seleção** para a equipe ativa/turma antes de revelar, (b) botão **`+15s`** para estender o tempo em debates, (c) botão **Sortear equipe** no modo `turn_based` e (d) clique/toque na imagem da questão para abrir visualização ampliada em `<dialog>` acessível (`Esc`/light-dismiss). | P1 | CA07, CA08 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Proteção de cota Spark Free (Firestore):** consultas em `/teachers/{uid}/sessions` devem ocorrer apenas ao abrir `/history` (nunca na Home) e respeitar `limit <= 20` (dentro do teto `<= 50` de `firestore.rules`); documentos devem permanecer `<= 150 KB` (`MAX_SERIALIZED_SESSION_CHARS`). | P0 | CA01, CA04 |
| RNF02 | **Compatibilidade com Export Estático (`output: "export"`):** todas as novas rotas (`/history`) e recursos devem operar 100% client-side sem exigir Route Handlers `/api/*` e passar por `scan-static-secrets.mjs`. | P0 | CA01–CA09 |
| RNF03 | **Privacidade / LGPD:** exportações `.aulaplay.json`, histórico e quizzes de reforço não podem conter dados pessoais de alunos (nomes, e-mails ou tokens). | P0 | CA01, CA06 |
| RNF04 | **Acessibilidade e Ergonomia Touch/Mouse:** modais/drawers usando `<dialog>` nativo com `closedby="any"` + fallback, alvos `>= 44×44px` em `pointer: coarse`, contraste WCAG AA (`>= 4.5:1`) e respeito a `prefers-reduced-motion: reduce`. | P1 | CA07, CA08, CA09 |

### Dependências técnicas

- Depende da estabilização descrita em [SDD/2026-12-14_estabilizacao-producao-realtime-extensao-e-ia.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/2026-12-14_estabilizacao-producao-realtime-extensao-e-ia.md) para que chamadas Gemini e regras de usuário ativo operem com segurança em produção.
- Índice composto em `firestore.indexes.json` caso `/history` adicione filtros combinados no servidor (consulta simples `orderBy("updatedAt", "desc") + limit(20)` já funciona com índice padrão de campo único).
- Arquivos impactados:
  - `apps/lousa-viva/src/app/history/page.tsx` + `apps/lousa-viva/src/components/HistoryClient.tsx`
  - `apps/lousa-viva/src/lib/{teacher-firestore.ts,game-engine.ts,pedagogical-report.ts,client-ingest.ts}`
  - `apps/lousa-viva/src/components/{LauncherClient.tsx,LobbyClient.tsx,QuestionReviewDrawer.tsx,ArenaClient.tsx,ResultsClient.tsx,ReviewMissedModal.tsx,UserMenu.tsx}`
  - `apps/lousa-viva/src/lib/firebase-auth-shared.ts` (incluir `/history` em `isProtectedTeacherPage`)

### Recursos necessários

- Chave Gemini ativa em `/aiKeys` para testar os fluxos opcionais de variação de reforço e regeneração de questão com IA.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um professor autenticado com partidas finalizadas salvas em `/teachers/{uid}/sessions`, quando acessa `/history`, então visualiza até 20 partidas ordenadas da mais recente para a mais antiga com título, data, taxa de acerto e códigos BNCC, podendo reabrir `/results/<sessionId>` mesmo após limpar o `localStorage`.
- [x] **CA02 (caso vazio):** Dado um professor sem partidas registradas no Firestore, quando acessa `/history`, então visualiza estado vazio claro com CTA para iniciar uma nova aula em `/`.
- [x] **CA03:** Dado um resultado em `/results/<sessionId>` com 2 questões abaixo de 70% de acerto, quando o professor clica em **Criar Quiz de Reforço**, então é levado para um novo `/lobby/<newSessionId>` contendo exatamente essas 2 questões (ou variações inéditas geradas por IA quando selecionado), mantendo a sessão anterior inalterada.
- [x] **CA04:** Dado o professor editando perguntas no `QuestionReviewDrawer` (adicionando nova questão, duplicando, alterando `explanation`/`bnccCode` e clicando em **Salvar alterações no meu baralho**), quando recarrega ou reabre o baralho pela Home, então as alterações permanecem salvas em `/teachers/{uid}/decks/{deckId}`.
- [x] **CA05 (caso-limite):** Dado um baralho com apenas 1 questão restante no editor, quando o professor tenta excluir ou desativar essa última questão, então o sistema bloqueia a operação e exibe alerta explicando que o baralho precisa de no mínimo 1 questão ativa.
- [x] **CA06:** Dado um baralho exportado em `.aulaplay.json`, quando outro professor autenticado importa esse arquivo na Home (`/`), então o `GameDeckSchema` valida o JSON, cria uma nova sessão no Lobby preservando todas as questões, gabaritos e códigos BNCC, e rejeita arquivos JSON inválidos com mensagem amigável em PT-BR.
- [x] **CA07:** Dado uma partida ativa na `ArenaClient` durante `QUESTION_ACTIVE`, quando o professor clica em **Limpar seleção**, **`+15s`** ou **Sortear equipe** (no modo por turnos), então a seleção da equipe atual é limpa sem pontuar, o cronômetro soma 15 segundos respeitando limite máximo razoável e a equipe ativa alterna de forma justa sem repetir imediatamente a mesma equipe quando houver >= 2 times.
- [x] **CA08:** Dado uma questão com `imageUrl` na `ArenaClient`, quando o professor clica/toca na miniatura da imagem, então um `<dialog>` de zoom exibe a imagem ampliada em alto contraste com fechamento via `Esc`, botão Fechar ou clique externo.
- [x] **CA09:** `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `pnpm --filter @lousa-viva/web build:static` e `scan-static-secrets.mjs` passam sem erros nem regressões. *(Verificação automatizada via suítes unitárias/estáticas `CT01`–`CT06` e build estático; smoke test interativo com navegador contra Firestore em produção não foi executado neste ambiente devido a bloqueio `EPERM` do Chrome DevTools no macOS).*

## O que a atividade não inclui

- Criação de turmas nominais com cadastro/login de alunos para boletim individual: motivo: preserva a premissa arquitetural LGPD escolar do AulaPlay (alunos jogam sem cadastro e sem coleta de PII).
- Repositório público global com busca aberta de baralhos da comunidade: motivo: exige moderação de conteúdo e indexação avançada; nesta etapa o compartilhamento ocorre por arquivo `.aulaplay.json` sob controle dos professores.

### Considerado para o futuro (P2)

- **Modo Equipes no QR Code Ao Vivo (`/j/<pin>`):** alunos escolhem ou são sorteados em equipes no celular e somam pontos coletivos em tempo real, com feedback de progressão no aparelho (*"Você subiu 2 posições!"*).
- **Novos formatos de questão dedicados:** UI nativa de 2 botões largos para Verdadeiro/Falso, Ordenação de passos e Enquete rápida sem gabarito para debate em sala.
- **Banco institucional de baralhos da escola:** biblioteca compartilhada no Firestore por domínio/escola com curadoria do administrador.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | O botão **Salvar alterações no meu baralho** no Lobby deve sobrescrever o deck original em `/teachers/{uid}/decks/{deckId}` ou oferecer também "Salvar como cópia"? | PO / Design | Não | Padrão sugerido: atualizar o `deckId` atual com opção secundária "Salvar como novo baralho". |
| D02 | No `/history`, o filtro por turma/rótulo livre (ex.: `"7º Ano B"`) pode ser informado opcionalmente no Lobby antes de iniciar a partida? | PO / Product | Não | Pode ser adicionado como campo opcional leve (`classLabel`) no `PublicGameSession` em iteração futura ou junto ao RF01. |

## Sugestões de casos de teste

| # | Cenário | Tipo | Cobre | Passos | Resultado esperado |
|---|---------|------|-------|--------|--------------------|
| CT01 | Listagem de histórico `/history` e reabertura sem `localStorage` | unit / integração | CA01, CA02 | Mockar `listTeacherSessions` com 0 e com 5 sessões finalizadas; limpar `localStorage` e navegar para `/results/<id>`. | Lista ordenada por data exibe taxas e BNCC; estado vazio exibe CTA; relatório abre a partir do Firestore. |
| CT02 | Criação de Quiz de Reforço pós-jogo | unit | CA03 | Em `ResultsClient`, acionar criação de reforço a partir de um `GameSessionSummary` com 2 questões `< 70%` e 3 `>= 70%`. | Novo baralho criado contém apenas as 2 questões abaixo de 70% (ou variações IA mockadas). |
| CT03 | CRUD de questões no `gameReducer` + persistência no Firestore | unit | CA04, CA05 | Executar ações `ADD_QUESTION`, `DUPLICATE_QUESTION`, `DELETE_QUESTION` e `UPDATE_QUESTION`; tentar excluir última questão ativa. | Edições atualizam `GameDeck` e persistem via `saveTeacherDeck`; exclusão da última questão é impedida. |
| CT04 | Importação e exportação `.aulaplay.json` | unit | CA06 | Exportar um `GameDeck` validado e reimportá-lo via `LauncherClient`; testar também JSON inválido. | Deck válido recria partida intacta no Lobby; JSON inválido exibe erro amigável. |
| CT05 | Controles de Arena (`CLEAR_SELECTION`, `ADD_TIME`, `PICK_RANDOM_TEAM`, zoom de imagem) | unit / manual | CA07, CA08 | Disparar novas ações no `gameReducer` e simular clique na imagem da `ArenaClient`. | Seleção limpa, `+15s` aplicado, equipe sorteada e `<dialog>` de zoom abre/fecha com `Esc`. |
| CT06 | Proteção de rota `/history` e build estático completo | unit / CI | CA09 | Validar `isProtectedTeacherPage("/history") === true` e rodar `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`. | `/history` exige login de professor e toda a suíte + build estático passam com `0` erros. |

## URL Complementar

- Documentação técnica / SDDs relacionados:
  - [SDD/2026-12-14_estabilizacao-producao-realtime-extensao-e-ia.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/2026-12-14_estabilizacao-producao-realtime-extensao-e-ia.md)
  - [SDD/DONE/2026-11-25_lousa-viva-podio-e-termometro-pedagogico.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/DONE/2026-11-25_lousa-viva-podio-e-termometro-pedagogico.md)
  - [SDD/DONE/2026-11-25_lousa-viva-lobby-e-arena-equipes.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/DONE/2026-11-25_lousa-viva-lobby-e-arena-equipes.md)
- Protótipo / mockup: N/A
- Discussões relacionadas: Sugestões de evolução levantadas na validação da ferramenta em 2026-12-14.
- Referências de design: `apps/lousa-viva/src/lib/pedagogical-report.ts` e `apps/lousa-viva/src/components/QuestionReviewDrawer.tsx`
- Requisitos originais: Sugestões de melhorias de features solicitadas em 2026-12-14.
- Issue / PR relacionado: N/A
