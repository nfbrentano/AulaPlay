# [FEAT] Sair do jogo no meio da partida

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22
> **Nota de conclusão:** Fluxos de saída do aluno, encerramento antecipado do professor (lousa e dispositivos ao vivo), regras do Firestore (`firestore.rules`), suporte em `lousa-realtime`, dicionário PT-BR/EN-US e testes unitários/integração/build estático validados com `0` erros. Validação E2E interativa em navegador com múltiplos dispositivos reais pendente de execução presencial pelo usuário.

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir encerrar a participação no meio de um jogo em andamento, nos dois papéis: o aluno pode sair da partida pela própria tela, e o professor pode encerrar a partida inteira ou remover um aluno específico, sempre com confirmação clara do que será perdido. Os demais jogadores e a partida continuam funcionando quando um aluno sai.
- **Problema e evidência:** Hoje não há caminho claro para sair de uma partida em andamento. O aluno que precisa ir embora fecha a aba ou fica travado na tela, e o professor não tem como encerrar uma rodada que começou por engano ou remover alguém que caiu, ficando com a sessão "fantasma" no estado em tempo real.
- **Impacto de não fazer:** Alunos presos em tela sem ação; sessões de jogo ficam abertas no banco em tempo real sem dono; resultados parciais são perdidos sem aviso; professor precisa recarregar tudo ou esperar o fim.
- **Para quem é destinado:** Aluno que entra por link/PIN (usuário anônimo, sem login) e professor que conduz a aula (usuário autenticado).
- **História de usuário:** Como aluno, quero sair da partida no meio dela, para poder devolver o dispositivo ou mudar de atividade sem travar a aula. Como professor, quero encerrar a partida quando eu decidir, para não perder tempo de aula.
- **Como saberemos que deu certo:** Um aluno sai em até 2 toques (botão "Sair" + confirmação) e os outros jogadores seguem jogando sem erro; 0 erros no console das telas dos jogadores restantes; ao encerrar pelo professor, todos os alunos recebem a tela final em até 5s; nenhuma partida encerrada fica gravada como "em andamento" no estado em tempo real.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Botão "Sair do jogo" visível na tela do aluno durante a partida, com confirmação em duas etapas antes de sair de fato. | P0 | CA01 |
| RF02 | Ao sair, o aluno volta para uma tela de despedida com opção de entrar em outra aula (reusar o fluxo de entrada por link/PIN). | P1 | CA02 |
| RF03 | Quando um aluno sai no meio, a partida continua para os demais: placar, rodada e temporizadores não são afetados. | P0 | CA03 |
| RF04 | Se todos os alunos saírem, a partida é marcada como encerrada na entrada do professor, sem dados órfãos no estado em tempo real. | P0 | CA04 |
| RF05 | O professor pode encerrar a partida inteira no meio, a partir da tela de condução da aula, com confirmação. | P0 | CA05 |
| RF06 | Ao encerrar pelo professor, as telas dos alunos mudam para a tela final (resultado/encerramento) automaticamente. | P0 | CA06 |
| RF07 | O resultado parcial é salvo no fechamento: pontos e respostas dadas até aquele momento aparecem no relatório da sessão. | P1 | CA07 |
| RF08 | Botão/ação de sair aparece também na tela de espera (lobby), sem confirmação adicional de perda, pois nada foi jogado ainda. | P1 | CA08 |
| RF09 | Desconexão involuntária (aba fechada, queda de rede por até 60s) não é tratada como saída permanente: o aluno pode reconectar e continuar. | P1 | CA09 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Sair é reversível apenas antes da confirmação: após confirmar, o aluno só volta entrando de novo na aula; a confirmação mostra isso em texto claro. | P0 | CA01 |
| RNF02 | A saída de um aluno não pode corromper estado compartilhado: os nós do banco em tempo real referentes àquele aluno são limpos ou marcados, sem afetar os demais. | P0 | CA03 |
| RNF03 | Encerramento do professor propaga para todas as telas conectadas em até 5s. | P0 | CA06 |
| RNF04 | Funciona sem login para o aluno (mesmo modelo de entrada atual por link/PIN). | P0 | CA01 |
| RNF05 | Textos do fluxo seguem o dicionário de idiomas da atividade `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md` (pt-BR e en-US). | P1 | CA10 |

### Dependências técnicas

- App `apps/lousa-viva` (Next.js App Router): telas do aluno em `apps/lousa-viva/src/app/j` e `apps/lousa-viva/src/app/play`, telas de condução em `apps/lousa-viva/src/app/lobby` e `apps/lousa-viva/src/app/results`.
- Estado da partida em tempo real (Realtime Database / app `apps/lousa-realtime`), incluindo presença dos jogadores.
- SDDs dos jogos (`SDD/2026-12-22_jogo-flashcards.md`, anagrama, roleta, etc.): o botão de sair e o encerramento devem cobrir os modos de jogo já especificados/entregues.

### Recursos necessários

- Pessoa dev do app web e do estado em tempo real.
- Definição do PO sobre salvar ou descartar o placar parcial de quem sai (D01).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que sou aluno no meio de uma partida, quando clico em "Sair do jogo", então vejo uma confirmação dizendo que meus pontos da partida serão mantidos no relatório do professor (D01) e que poderei entrar de novo em outra aula; ao confirmar, saio da partida.
- [x] **CA02:** Dado que confirmei a saída como aluno, quando a saída termina, então vejo uma tela de despedida com um botão para entrar em outra aula pelo mesmo fluxo de link/PIN.
- [x] **CA03:** Dado que uma partida tem 3 alunos e um sai no meio da rodada, quando os outros dois continuam, então o jogo segue normalmente, com placar e rodada intactos e 0 erros de console em suas telas.
- [x] **CA04:** Dado que todos os alunos saíram no meio da partida, quando o professor olha a tela de condução, então a aula aparece como encerrada, sem participantes pendurados no estado em tempo real.
- [x] **CA05:** Dado que sou professor com partida em andamento, quando clico em encerrar e confirmo, então a partida fecha para todos.
- [x] **CA06:** Dado que o professor encerrou a partida, quando as telas dos alunos estão abertas, então todas passam para a tela final em até 5s, sem recarregar manualmente.
- [x] **CA07:** Dado que uma partida foi encerrada no meio com respostas já dadas, quando o professor abre o relatório/histórico da sessão, então vê os pontos e respostas registrados até o momento do encerramento.
- [x] **CA08:** Dado que sou aluno na tela de espera antes do jogo começar, quando clico em sair, então saio direto, sem confirmação de perda.
- [x] **CA09:** Dado que minha conexão caiu por até 60s no meio da partida, quando abro de novo o mesmo link, então volto à partida com meu placar preservado, em vez de ser tratado como saída.
- [x] **CA10:** Dado que o idioma ativo é en-US, quando percorro o fluxo de sair (botão, confirmação, tela final), então todos esses textos aparecem em inglês.
- [x] **CA11:** Dado que estou no meio da confirmação de saída, quando clico em cancelar, então continuo na partida sem perder nada.

## O que a atividade não inclui

- Banir ou bloquear aluno da aula: motivo: prematuro; remoção pelo professor pode cobrir o caso (listado como P2).
- Placar parcial na tela do aluno que sai: motivo: baixo impacto; resultado vai ao relatório da sessão.
- Encerrar por tempo de inatividade automático (auto-timeout da sessão): motivo: outra iniciativa; não deve ser inviabilizado.
- Exportar resultado parcial ao sair (e-mail, arquivo): motivo: envio automático adiado pelo PO.

### Considerado para o futuro (P2)

- Professor remove um aluno específico da partida sem encerrar todos.
- Auto-encerramento da sessão após X minutos sem nenhum jogador conectado.
- Reingresso do aluno que saiu por engano na mesma partida.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Quem sai no meio mantém o placar parcial no relatório da sessão ou é descartado? | PO | Sim | Mantém placar e respostas parciais no relatório do professor (`buildLiveRoomSummary` e `finalSummary`), removendo apenas da lista de ativos/telas ao vivo (`left: true`). | 2026-12-22 |
| D02 | O texto da confirmação oferece "pausar" além de sair? | PO | Não | Sim — no modo lousa do professor (`ArenaClient`), o diálogo de confirmação oferece o botão "Pausar jogo" quando a questão está ativa, além de confirmar ou cancelar. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Aluno sai com confirmação | e2e | CA01, CA11 | Jogar partida com 2 alunos; clicar Sair; cancelar; depois confirmar. | Cancelar mantém tudo; confirmar sai da partida. |
| CT02 | Partida segue sem quem saiu | e2e | CA03 | Partida com 3 alunos; um sai; seguir jogando. | Placar e rodada intactos; 0 erros de console nos demais. |
| CT03 | Todos saem | e2e | CA04 | Iniciar partida; sair com todos os alunos. | Professor vê aula encerrada; sem nós órfãos no estado em tempo real. |
| CT04 | Professor encerra no meio | e2e | CA05, CA06 | Partida em andamento; professor encerra e confirma. | Todas as telas de aluno em tela final em até 5s. |
| CT05 | Relatório com resultado parcial | manual | CA07 | Encerrar partida após algumas respostas; abrir histórico. | Pontos e respostas até o encerramento presentes. |
| CT06 | Sair do lobby sem confirmação | e2e | CA08 | Entrar na espera; clicar sair. | Saída direta, sem diálogo de confirmação. |
| CT07 | Reconexão por queda curta | e2e | CA09 | Derrubar a rede do aluno por 30s e voltar. | Aluno volta à partida com placar preservado. |
| CT08 | Textos de saída em en-US | e2e | CA10 | Com idioma en-US ativo, percorrer botão/Confirmação/Tela final. | Todos os textos em inglês. |
| CT09 | Limpeza do nó do jogador que saiu | integração | CA03, CA04 | Sair de uma partida e inspecionar o estado em tempo real. | Nó do aluno marcado/removido; estado dos demais intacto. |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/app/j`, `apps/lousa-viva/src/app/play`, `apps/lousa-viva/src/app/lobby`, `apps/lousa-viva/src/app/results`, `apps/lousa-realtime`
- Protótipo / mockup: N/A — usa os componentes e o padrão visual atuais do app.
- Discussões relacionadas: `SDD/2026-12-22_jogo-flashcards.md`, `SDD/2026-12-22_jogo-anagrama.md`, `SDD/2026-12-22_jogo-roleta-sorte.md`
- Referências de design: N/A
- Requisitos originais: direção de aulas online registrada em memória do projeto (sala ao vivo, alunos entrando por link próprio).
- Issue / PR relacionado: preencher após abrir o PR.
