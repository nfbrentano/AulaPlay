# [FEAT] Histórico completo de partidas

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26: `match-history.test.ts` (9/9), `match-history.emulator.test.ts` (7/7, incluindo os novos testes `CA08`, `CA19` legado e `CA26` período por término), `test-firestore-rules.mjs` (165 ok), `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros; índice composto `sessions` (`status` ASC, `createdAt` DESC) confirmado `READY` em produção; `CT35` (falha Offline + `Tentar de novo`) validado em produção em `iPhone SE 375×667`. Itens diferidos para `SDD/2026-12-25_chore-validacao-manual-das-features.md`: fluxos autenticados completos em produção e corte de rede (`CT30`, `CT34`, `CT36`), abrir CSV no Excel/Google Planilhas e leitor de tela em en-US (`CT31`).
> **Nota:** o problema de sobrescrita foi identificado por leitura do código e ainda não foi reproduzido. O CT01 deve ser rodado antes da correção, para confirmá-lo.
> **Situação em 2026-12-25:** código na branch `feat/historico-completo-de-partidas`. Falta validar: leitor de tela e en-US na tela (CT13), CSV no Excel e no Google Planilhas (CT09), registros no formato antigo na tela (CT11), falhas de rede na interface (CT03, CT08) e o índice novo, que o emulador não exige. Registros de sala anteriores a esta atividade não guardam o PIN: apagá-los não remove a sala de origem.

## Detalhes da Atividade

- **O que precisa ser feito:** Guardar cada partida terminada como um registro próprio e permitir que o professor encontre, organize por turma, apague e exporte todas elas.
- **Problema e evidência:**
  - **Partidas antigas inacessíveis:** `HistoryClient.tsx` pede só 20 registros, e não há como ver os demais.
  - **Jogos não terminados ocupam vagas:** todo jogo importado ou reaberto grava uma sessão com status `lobby`. A busca conta essas sessões entre as 20 e só depois as esconde. Quem prepara muitos jogos vê menos de 20 partidas.
  - **Resultado sobrescrito:** o registro usa o código da sessão do lobby. "Jogar novamente" (`ResultsClient.tsx`) e uma nova sala por QR Code (`LobbyShareDevicesPanel.tsx`) mantêm esse código, e o segundo resultado grava por cima do primeiro.
  - **Turma desconhecida:** a partida guarda título, disciplina e ano. Duas turmas do mesmo ano ficam iguais na lista.
  - **Ordem instável:** abrir o relatório no aparelho em que o jogo foi jogado grava o registro de novo e o leva para o topo.
  - **Painel incompleto:** `DashboardClient.tsx` usa no máximo 50 registros, inclusive na opção "Tudo".
  - **Falha silenciosa:** acima de 145.000 caracteres, `saveTeacherSession` não grava. Os erros de gravação também são ignorados, e o professor só descobre quando procura a partida.
  - **Sem exclusão:** partidas por QR Code guardam os apelidos dos alunos, e a tela não permite apagá-las. Além disso, `deleteLiveRoom` remove só o documento da sala: jogadores e respostas ficam no banco.
  - **Apelidos que sobram:** fechar a sala (`LauncherClient.tsx` e `LobbyShareDevicesPanel.tsx`) usa o mesmo `deleteLiveRoom`. Depois disso, o professor não tem mais permissão para apagar jogadores e respostas.
  - **Gravação ao abrir o relatório:** `ResultsClient.tsx` grava o registro a cada abertura. Uma partida apagada voltaria se o relatório fosse aberto em outro aparelho que ainda guarda o resultado.
- **Impacto de não fazer:** O professor perde resultados sem saber, não compara turmas e toma decisões no painel BNCC com dados parciais.
- **Para quem é destinado:** Professor com login que aplica jogos ao longo do ano, em uma ou mais turmas.
- **História de usuário:** Como professor, quero encontrar qualquer partida que já apliquei, por turma e período, para acompanhar a evolução e planejar a próxima aula.
- **Como saberemos que deu certo:** Com 120 partidas em 3 turmas, o professor encontra uma partida do início do ano em até 1 minuto, e nenhuma partida terminada falta na lista.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Cada partida terminada vira um registro próprio, na lousa e na sala por QR Code, mesmo quando sai do mesmo lobby | P0 | CA01, CA02 |
| RF02 | A partida é gravada na conta quando termina, ou pelo "Tentar de novo" (RF14). Abrir, recarregar ou reabrir um relatório nunca grava, não cria registro e não muda a posição na lista | P0 | CA03, CA22 |
| RF03 | O histórico mostra as 20 partidas terminadas mais recentes e um botão "Carregar mais", que traz as 20 seguintes, até acabar. Jogos não terminados não contam | P0 | CA04, CA05 |
| RF04 | Campo opcional "Turma" no lobby, de até 40 caracteres, com sugestão das turmas já usadas pelo professor. Vale para a lousa e para a sala por QR Code | P0 | CA06 |
| RF05 | A turma aparece na lista e no relatório, e pode ser corrigida ou apagada no histórico | P0 | CA07 |
| RF06 | A turma nunca aparece para os alunos, nem fica em dado que o celular deles consiga ler | P0 | CA08 |
| RF07 | Filtros por período, turma, tipo de jogo e disciplina, combináveis entre si e com a busca por texto, e botão para limpar | P1 | CA09, CA10 |
| RF08 | Busca e filtros valem para todo o histórico, não só para o que já está na tela. O app continua buscando até achar 20 resultados ou acabar, mostra até que data procurou e pode ser interrompido | P1 | CA09, CA11 |
| RF09 | Apagar uma partida, com confirmação que informa título, turma e data e avisa que não há como desfazer | P0 | CA12, CA13 |
| RF10 | Ao apagar, o resultado também sai deste aparelho e a sala por QR Code de origem é removida, se ainda existir, com os apelidos e as respostas. A sala é identificada pelo PIN e pela data de criação: uma sala mais nova que reaproveite o PIN não é tocada | P0 | CA12, CA23 |
| RF11 | O painel BNCC considera todas as partidas do período escolhido, ganha filtro por turma e mostra o andamento da busca | P1 | CA14, CA15 |
| RF12 | O resumo por habilidade BNCC no histórico informa quantas partidas considera e segue os filtros aplicados | P1 | CA10 |
| RF13 | Exportar CSV com uma linha por partida de todo o resultado filtrado: data, título, turma, disciplina, ano, tipo de jogo, participantes, quantidade de perguntas e taxa de acerto. Sem nomes nem apelidos | P1 | CA16, CA17 |
| RF14 | Se a partida não puder ser salva, por tamanho ou por falha, o relatório avisa e oferece "Tentar de novo". O resultado continua no aparelho | P0 | CA18 |
| RF15 | Cada partida nova tem um identificador próprio, e o relatório abre em `/results/{código da sessão}?partida={identificador}`. Sem o parâmetro, o endereço abre o registro antigo daquele código, como hoje | P0 | CA01, CA19, CA24 |
| RF16 | Fechar uma sala pelo lançador ou pelo lobby apaga jogadores, respostas e demais dados antes do documento da sala. Se a limpeza falhar, a sala permanece e o professor pode tentar de novo | P0 | CA25 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Partidas salvas antes continuam na lista, com relatório e endereço funcionando, sem migração | P0 | CA19 |
| RNF02 | Abrir o histórico lê no máximo 21 partidas do banco. O restante só é lido quando o professor carrega mais, filtra, exporta ou abre o painel | P0 | CA04 |
| RNF03 | Só o próprio professor lê, altera e apaga suas partidas. Cada consulta continua limitada a 50 registros | P0 | CA20 |
| RNF04 | Utilizável por teclado, com alvos de 44 px. Resultados carregados, erros e exclusão são anunciados por leitor de tela | P0 | CA21 |
| RNF05 | Textos novos em pt-BR e en-US, com datas no formato do idioma | P0 | CA21 |
| RNF06 | O filtro por período, no histórico, no painel e no CSV, usa a data de término. A lista é ordenada por `createdAt`, e a busca não para só porque `createdAt` saiu do período | P0 | CA26 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/teacher-firestore.ts`: `saveTeacherSession`, `loadTeacherSession` e `listTeacherSessions`
- `apps/lousa-viva/src/components/`: `HistoryClient.tsx`, `DashboardClient.tsx`, `ResultsClient.tsx`, `LobbyClient.tsx`, `ArenaClient.tsx`, `QrLiveArenaClient.tsx` `LobbyShareDevicesPanel.tsx` e `LauncherClient.tsx`
- `apps/lousa-viva/src/lib/pedagogical-report.ts`: filtros, resumo BNCC e CSV
- `apps/lousa-viva/src/lib/match-storage.ts`: o resultado no aparelho também usa o código da sessão e precisa acompanhar o registro por partida
- `apps/lousa-viva/src/lib/finish-session.ts`: a rota de encerramento exige que o código do resumo seja igual ao da sessão. Por isso o identificador da partida (RF15) é um valor à parte e o código da sessão não muda. O envio ao sistema externo deve continuar igual
- `apps/lousa-viva/src/lib/live-room-firestore.ts`: a sala é legível pelos alunos, por isso a turma não pode ficar nela (RF06). Para o RF10, jogadores, respostas e demais dados precisam ser apagados antes do documento da sala, porque as regras conferem o dono por ele. O registro da partida precisa guardar o PIN e a data de criação da sala de origem. O código da sessão não serve para isso, porque salas do mesmo lobby o repetem. A limpeza é uma só, usada ao apagar a partida (RF10) e ao fechar a sala (RF16)
- `firestore.rules`: hoje só aceita campos conhecidos na sessão, então o campo da turma exige mudança. As sugestões de turma também, se ficarem nas preferências
- `firestore.indexes.json`: buscar só partidas terminadas, por data, exige um índice novo
- **Identificador da partida:** é o ID do documento em `sessions`. As regras exigem que o campo `sessionId` seja igual a esse ID, então nos registros novos ele guarda o identificador, e o código da sessão continua dentro do resumo. Nos registros antigos os dois são o mesmo valor. O `?partida=` mantém a rota atual, que no export estático gera um único caminho
- **Ordem da lista:** proposta de ordenar por `createdAt`, que não muda e existe nos registros antigos. Neles, essa é a data em que o jogo foi criado, e não a do fim da partida. A data exibida e o filtro por período usam a data de término (`summary.completedAt`), que hoje fica dentro do JSON e não pode ser consultada no banco. Como um jogo pode ser criado muito antes de ser aplicado, o filtro por período precisa percorrer o histórico até o fim (RNF06, ver D07)
- **Publicação:** índice e regras precisam estar ativos antes do app. A versão antiga do app deve continuar funcionando com as regras novas. Uma aba aberta com a versão antiga ainda grava ao abrir o relatório e pode recriar uma partida antiga apagada, até ser recarregada
- **Relação com outros SDDs:** o rascunho previsto em `SDD/2026-12-24_feat-verdadeiro-ou-falso-e-criar-do-zero.md` usa o mesmo armazenamento do aparelho

### Recursos necessários

- Emulador do Firestore com 120 partidas de teste em 3 turmas, incluindo registros no formato atual
- Autorização do PO para publicar regras e índice em produção

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado uma partida terminada na lousa, quando uso "Jogar novamente" e termino outra, então o histórico mostra as duas, cada uma com o próprio resultado. *(Validado em `match-history.emulator.test.ts`.)*
- [ ] **CA02:** Dado um lobby, quando abro uma sala por QR Code, encerro, abro outra e encerro, então há dois registros, com os alunos e as respostas de cada sala. *(IDs distintos validados em `match-history.test.ts`; conferência com salas reais diferida — `CT34`.)*
- [x] **CA03:** Dado um relatório aberto, quando recarrego a página ou o reabro depois, então não surge outro registro e a ordem da lista é a mesma. *(Validado em `match-history.emulator.test.ts`.)*
- [x] **CA04:** Dado 45 partidas terminadas e 30 jogos não terminados mais recentes, quando abro o histórico, então vejo 20 partidas. Com dois toques em "Carregar mais", vejo as 45, sem repetição, e o botão some. *(Validado em `match-history.emulator.test.ts`.)*
- [ ] **CA05:** Dado uma falha de rede ao carregar mais, quando ela ocorre, então as partidas já exibidas continuam na tela, e posso tentar de novo. *(Diferido para `CT30` em produção.)*
- [x] **CA06:** Dado que informo "7º B" no lobby, quando termino a partida na lousa ou na sala, então ela é salva com essa turma, que aparece como sugestão no próximo jogo. Sem turma, a partida é salva normalmente. *(Normalização e gravação validadas em `match-history.test.ts` e `match-history.emulator.test.ts`.)*
- [x] **CA07:** Dado uma partida salva, quando corrijo ou apago a turma no histórico, então a lista e o relatório mostram a mudança, e a posição na lista não muda. *(Validado em `match-history.emulator.test.ts`.)*
- [x] **CA08:** Dado uma sala com a turma informada, quando um aluno entra e joga, então a turma não aparece na tela nem nos dados que o celular recebe. *(Validado em `match-history.emulator.test.ts` — `classGroup` ausente em `liveRooms`.)*
- [x] **CA09:** Dado uma partida do início do ano ainda não carregada, quando filtro pela turma e pelo período dela, ou busco pelo título, então ela é encontrada. *(Lógica validada em `match-history.test.ts`.)*
- [x] **CA10:** Dado filtros aplicados, quando vejo a tela, então lista, contagem e resumo BNCC se referem só às partidas filtradas, com a quantidade considerada. Quando limpo, tudo volta. *(Validado em `match-history.test.ts`.)*
- [ ] **CA11:** Dado uma busca sem resultado, quando ela termina, então vejo que todo o histórico foi verificado. Se interrompo antes, vejo até que data procurou e posso continuar. *(Diferido para `CT30` em produção.)*
- [x] **CA12:** Dado uma partida por QR Code, quando confirmo a exclusão, então ela sai da lista, do painel, do aparelho e da sala de origem, e abrir o endereço do relatório não a recria. *(Validado em `match-history.emulator.test.ts` com 520 respostas; conferência em produção em `CT36`.)*
- [ ] **CA13:** Dado a confirmação de exclusão, quando cancelo, então nada muda. Se a exclusão falha, a partida continua na lista e vejo o erro. *(Diferido para `CT36` em produção.)*
- [ ] **CA14:** Dado 120 partidas no período, quando abro o painel nesse período, então as 120 entram no cálculo. *(Diferido para `CT30` em produção.)*
- [ ] **CA15:** Dado uma falha no meio da busca do painel, quando ela ocorre, então vejo que os dados estão incompletos, com a quantidade considerada, e posso tentar de novo. *(Diferido para `CT30` em produção.)*
- [x] **CA16:** Dado um filtro com 60 resultados e 20 na tela, quando exporto, então o CSV traz as 60 partidas, sem nomes nem apelidos. Se a busca falhar, nenhum arquivo parcial é baixado. *(Geração sem apelidos validada em `match-history.test.ts`; conferência em Excel/Google Planilhas em `CT31`.)*
- [x] **CA17:** Dado um título ou turma com acento, vírgula, aspas ou iniciado por "=", quando abro o CSV em uma planilha, então o texto aparece certo e não é executado como fórmula. *(Neutralização validada em `match-history.test.ts`; abertura em Excel/Planilhas em `CT31`.)*
- [x] **CA18:** Dado uma partida que não pôde ser salva, quando chego ao relatório, então vejo o aviso e o motivo. "Tentar de novo" salva uma única vez quando a rede volta. *(Validado em `match-history.emulator.test.ts` e em produção — `CT35`.)*
- [x] **CA19:** Dado partidas salvas antes desta atividade, quando abro o histórico, os relatórios e o painel, então todas aparecem com os mesmos resultados e sem turma. *(Validado em `match-history.emulator.test.ts` com registro legado.)*
- [x] **CA20:** Dado outro professor ou um visitante sem login, quando tenta ler, alterar ou apagar uma partida alheia, então as regras negam. Uma consulta sem limite ou acima de 50 também é negada. *(Validado em `match-history.emulator.test.ts` e `test-firestore-rules.mjs`.)*
- [ ] **CA21:** Dado só o teclado ou um leitor de tela, em pt-BR e em en-US, quando filtro, carrego mais, edito a turma e apago uma partida, então concluo tudo e ouço os resultados. *(Diferido para `CT31` com leitor de tela real.)*
- [x] **CA22:** Dado uma partida apagada, quando abro o relatório em outro aparelho que ainda guarda o resultado, então ela não volta à lista nem ao painel. *(Validado em `match-history.test.ts`.)*
- [x] **CA23:** Dado que o PIN da sala de origem foi reaproveitado por uma sala mais nova, quando apago a partida antiga, então a sala nova e os seus dados permanecem. *(Validado em `match-history.emulator.test.ts`.)*
- [x] **CA24:** Dado duas partidas do mesmo lobby, quando abro cada uma pelo histórico, então cada endereço mostra o próprio relatório, também após recarregar e em outro aparelho. *(Validado em `match-history.test.ts`.)*
- [x] **CA25:** Dado uma sala com alunos e respostas, quando a fecho pelo lançador ou pelo lobby, então não sobram jogadores, respostas nem outros dados no banco. Se a limpeza falhar, vejo o erro e a sala continua na lista. *(Validado em `match-history.emulator.test.ts`.)*
- [x] **CA26:** Dado uma partida antiga criada antes do período filtrado e terminada dentro dele, quando filtro por esse período no histórico, no painel ou no CSV, então ela é incluída. *(Validado em `match-history.emulator.test.ts`.)*

## O que a atividade não inclui

- Recuperar resultados já sobrescritos: motivo: os dados anteriores não existem mais
- Cadastro de turmas com lista de alunos: motivo: a turma é só um nome; cadastrar alunos envolve dados pessoais e outra iniciativa
- Lista de jogos não terminados: motivo: o rascunho está no SDD de criar do zero
- Guardar na conta partidas jogadas sem login: motivo: continuam só no aparelho, como hoje
- Apagar várias partidas de uma vez ou desfazer a exclusão: motivo: decisão de escopo; a confirmação cobre o risco principal
- Histórico visto pela coordenação ou por outros professores: motivo: depende da Biblioteca da escola
- Limpar dados de salas apagadas antes desta atividade: motivo: sem o documento da sala, o professor não tem mais permissão para apagá-los; exige uma limpeza administrativa à parte
- Exclusão automática por tempo: motivo: exige uma política de retenção definida pela escola

### Considerado para o futuro (P2)

- Comparar duas turmas lado a lado
- Definir por quanto tempo os apelidos dos alunos ficam guardados

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Como chegar às partidas antigas? | PO | Sim | Botão "Carregar mais", de 20 em 20 | 2026-12-24 |
| D02 | Onde corrigir a sobrescrita de resultados? | PO | Sim | Neste SDD, como P0 | 2026-12-24 |
| D03 | O professor informa a turma? | PO | Sim | Sim, campo opcional no lobby, editável no histórico | 2026-12-24 |
| D04 | O que mais entra? | PO | Sim | Apagar partida, filtros, painel BNCC completo e CSV | 2026-12-24 |
| D05 | Qual período o painel abre por padrão? Hoje é "Tudo", que passaria a ler todo o histórico a cada abertura. A proposta é "Últimos 3 meses" | PO | Não | | |
| D06 | A turma do último jogo vem preenchida no próximo? A proposta é não, só como sugestão, para evitar gravar a turma errada | PO | Não | | |
| D07 | Enquanto houver registros antigos, filtrar por período lê todo o histórico. A proposta é aceitar, para não migrar dados (RNF01) | PO | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Mesmo lobby, duas partidas | integração (emulador) + e2e | CA01, CA02 | Terminar duas partidas na lousa e duas salas por QR Code a partir do mesmo lobby. Rodar primeiro no código atual | Antes: resultado sobrescrito. Depois: um registro por partida |
| CT02 | Recarregar o relatório | integração | CA03 | Recarregar 3 vezes, abrir em duas abas e reabrir pelo histórico | Um registro, na mesma posição |
| CT03 | Carregar mais | integração (emulador) | CA04, CA05 | Usar 45 terminadas e 30 não terminadas; derrubar a rede na segunda página; repetir com 0, 20 e 21 partidas | Sem repetição ou falta; botão certo; no máximo 21 leituras na abertura |
| CT04 | Turma | unit + e2e | CA06, CA07 | Informar, reutilizar, corrigir e apagar; testar vazio, só espaços e 41 caracteres | Turma salva limpa e dentro do limite |
| CT05 | Turma invisível ao aluno | integração | CA08 | Ler todos os documentos da sala com acesso de aluno | Turma ausente |
| CT06 | Filtros e busca | unit + integração | CA09, CA10, CA11 | Com 120 partidas, combinar filtros, buscar a mais antiga, buscar algo inexistente e interromper | Resultados de todo o histórico; estado da busca sempre claro |
| CT07 | Apagar | integração + e2e | CA12, CA13 | Cancelar, confirmar, falhar por rede e reabrir o endereço; repetir com a sala já expirada e com mais de 500 respostas; conferir jogadores e respostas no banco | Dados removidos, sem sobras; nada reaparece; falha mantém a partida |
| CT08 | Painel completo | integração | CA14, CA15 | Abrir com 120 partidas, por turma, e com falha na terceira página | 120 consideradas; aviso de dados incompletos na falha |
| CT09 | CSV | unit + manual | CA16, CA17 | Exportar 60 partidas filtradas com textos especiais; abrir em Excel e Google Planilhas | 60 linhas, textos certos, sem apelidos e sem fórmula |
| CT10 | Falha ao salvar | integração | CA18 | Terminar sem rede e com resultado acima do tamanho; tentar de novo | Aviso com motivo; um só registro após a rede voltar |
| CT11 | Registros antigos | integração (emulador) | CA19 | Carregar registros no formato atual e abrir lista, relatório e painel | Mesmos resultados de antes |
| CT12 | Regras de acesso | integração (emulador) | CA20 | Testar outro professor, visitante, conta desativada, consulta sem limite e com 51; gravar com o app antigo | Acessos indevidos negados; app antigo funciona |
| CT13 | Acessibilidade e idiomas | manual | CA21 | Percorrer o histórico com teclado e leitor de tela, nos dois idiomas | Todas as ações concluídas e anunciadas |
| CT14 | Apagada não volta | e2e | CA03, CA22 | Terminar a partida, abrir o relatório em um segundo aparelho, apagar no primeiro e recarregar no segundo | A partida não reaparece; abrir relatório não grava |
| CT15 | PIN reaproveitado | integração (emulador) | CA23 | Criar uma sala nova com o PIN da sala de origem e apagar a partida antiga | Sala nova intacta |
| CT16 | Endereço do relatório | e2e | CA19, CA24 | Abrir duas partidas do mesmo lobby e um registro antigo, recarregando em outro aparelho, no export estático | Cada endereço mostra o resultado certo |
| CT17 | Fechar sala | integração (emulador) | CA25 | Fechar pelo lançador e pelo lobby, com mais de 500 respostas e com falha no meio | Sem sobras; na falha, a sala permanece e dá para repetir |
| CT18 | Período em registro antigo | unit + integração | CA26 | Usar um registro criado há 6 meses e terminado há 1 semana, e filtrar os últimos 3 meses | Incluído no histórico, no painel e no CSV |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/lib/teacher-firestore.ts`, `apps/lousa-viva/src/components/HistoryClient.tsx`, `firestore.rules`, `docs/deploy-producao.md`
- Protótipo / mockup: N/A: usa as telas e os componentes que já existem
- Discussões relacionadas: `SDD/DONE/2026-12-22_dashboard-progresso-bncc.md`, `SDD/DONE/2026-12-14_evolucao-pedagogica-historico-edicao-e-arena.md`, `SDD/DONE/2026-12-23_fix-historico-formatacao-data.md`
- Referências de design: N/A: segue os padrões atuais do histórico e do painel
- Requisitos originais: levantamento de features e respostas do PO em 2026-12-24
- Issue / PR relacionado: a preencher após abrir o PR
