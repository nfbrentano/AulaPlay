# [FEAT] Equipes na sala por QR Code

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26: `live-room-teams.test.ts` (8/8), `live-room-teams-emulator.test.ts` (3/3, incluindo 30 e 200 alunos com duas abas simultâneas), `test-firestore-rules.mjs` (165 ok, incluindo regras de equipes), `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Itens diferidos para `SDD/2026-12-25_chore-validacao-manual-das-features.md`: validação visual em sala real com lousa e 3 celulares (`CT22`, `CT23`, `CT24`) e leitor de tela/daltonismo (`CA19` / `CT11`). A checagem de navegador local ficou bloqueada por permissão do macOS no Chrome DevTools (`EPERM`).

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que os alunos joguem em equipes pelo celular, com sorteio automático, ajuste pelo professor e placar por equipe.
- **Problema e evidência:**
  - **Equipes só na lousa:** `game-engine.ts` tem de 2 a 6 equipes com nome e cor, mas na sala por QR Code cada aluno joga sozinho. O registro do aluno (`firestore.rules`, `isValidLiveRoomPlayer`) não tem equipe.
  - **Exposição individual:** a lousa mostra os 5 melhores apelidos ou a lista inteira, conforme o ritmo, e a sala envia a classificação de todos os alunos para cada celular (`rankingsJson`).
  - **O pódio também expõe:** ao encerrar, a tela projetada vai direto para o relatório, com o pódio individual.
  - **Já estava previsto:** `SDD/DONE/2026-12-14_evolucao-pedagogica-historico-edicao-e-arena.md` deixou este modo como item futuro.
- **Impacto de não fazer:** Quem quer cooperação precisa abrir mão dos celulares. Quem usa celulares só tem a competição individual, que desestimula os alunos com mais dificuldade.
- **Para quem é destinado:** Professor que usa a sala por QR Code e alunos sem login, em turmas de até 200 participantes.
- **História de usuário:** Como professor, quero dividir a turma em equipes na sala por QR Code, para que todos participem e ninguém seja exposto pelo próprio resultado.
- **Como saberemos que deu certo:** Com 30 alunos, o professor forma as equipes e começa o jogo em até 1 minuto depois da entrada do último, e pelo menos 90% dos alunos respondem a cada pergunta.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Ao abrir a sala, o professor escolhe "Individual" (padrão) ou "Equipes", com 2 a 6 equipes (4 marcadas por padrão). Vale para Clássico, nos dois ritmos, e Contrarrelógio | P0 | CA01, CA02 |
| RF02 | Cada aluno que entra é sorteado para uma das equipes com menos alunos | P0 | CA03 |
| RF03 | Antes de começar, o professor pode mover um aluno e "Sortear de novo" | P0 | CA04, CA05 |
| RF04 | O jogo só começa com pelo menos 2 equipes com alunos. Equipe vazia não entra no placar | P0 | CA06 |
| RF05 | Depois do início, ninguém muda de equipe. Quem chega atrasado vai para uma das menores e conta com zero nas perguntas que perdeu | P0 | CA07 |
| RF06 | O aluno que recarrega a página ou volta no mesmo aparelho continua na mesma equipe | P0 | CA08 |
| RF07 | O celular mostra a equipe do aluno, com nome, cor e símbolo, na espera, durante o jogo e no fim | P0 | CA03, CA09 |
| RF08 | Pontos da equipe = média dos pontos dos seus alunos, arredondada. Quem não responde conta com os pontos que tem, inclusive zero. Acertos da equipe = soma dos acertos dos alunos que entram na média, e não servem para desempate | P0 | CA10, CA11 |
| RF09 | Aluno removido pelo professor sai do cálculo. Quem saiu por conta própria continua no cálculo se respondeu a alguma pergunta, com os pontos atualizados a cada placar, inclusive os da pergunta respondida antes de sair | P0 | CA12 |
| RF10 | Com o mesmo valor exibido, as equipes empatam na mesma posição | P1 | CA10 |
| RF11 | A lousa mostra o placar das equipes no lugar da classificação individual: entre perguntas, no ritmo do aluno e no fim, com quantos alunos de cada equipe já responderam. No Contrarrelógio, que não tem tela de placar, ele aparece na revelação da resposta | P0 | CA09, CA13 |
| RF12 | Cada aluno vê os próprios pontos, a posição da equipe e o placar das equipes, sem pontos nem apelidos de colegas | P0 | CA09, CA14 |
| RF13 | O relatório abre com o pódio das equipes. O resultado por aluno, com a equipe de cada um, só aparece quando o professor toca em "Ver por aluno" | P0 | CA13, CA15 |
| RF14 | O registro da partida guarda o placar das equipes e a equipe de cada aluno | P0 | CA15 |
| RF15 | Em sala de equipes, o professor também pode remover um aluno com o jogo em andamento | P0 | CA20 |
| RF16 | A sala comporta 200 registros de alunos, contando removidos e quem saiu. Ao atingir o limite, a lousa avisa. Quem entrar depois não recebe equipe nem entra no placar, e o celular mostra que está aguardando equipe | P1 | CA21 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | A classificação individual não é enviada aos celulares quando há equipes, nem escondida nos dados | P0 | CA14 |
| RNF02 | O aluno não consegue escolher nem trocar de equipe por fora da tela. Só o dono da sala grava equipes | P0 | CA16 |
| RNF03 | O placar é sempre recalculado a partir das respostas. Recarregar, abrir em duas abas ou perder a rede não muda o resultado | P0 | CA11, CA17 |
| RNF04 | Trocar o professor de aparelho mantém o modo e as equipes | P1 | CA17 |
| RNF05 | Na entrada, no máximo duas gravações a mais por aluno (equipe no aluno e contagem na sala), feitas juntas. Mover um aluno segue o mesmo limite. "Sortear de novo" grava em lote | P1 | CA05 |
| RNF06 | Salas individuais, o Crypto Hack, salas já abertas e relatórios antigos funcionam como hoje | P0 | CA02, CA18 |
| RNF07 | Equipe identificada por nome e símbolo, não só pela cor. Tudo utilizável por teclado e com alvos de 44 px, em pt-BR e em en-US | P0 | CA19 |

### Dependências técnicas

- `firestore.rules`: campos novos na sala (modo, equipes, contagem de alunos por equipe e placar) e no aluno (equipe). O aluno não pode enviar a equipe ao entrar, e o modo não pode mudar depois de criada a sala. As regras precisam ser publicadas antes do app
- `apps/lousa-viva/src/lib/live-room-firestore.ts` e `live-room-grading.ts`: criação da sala, entrada, placar e resumo. O modo precisa ficar na sala, porque os dados do professor são guardados só no aparelho dele
- O aluno não pode listar os colegas, por isso o sorteio é feito pela tela do professor. Com ela fechada, quem entra espera pela equipe
- Com duas abas abertas, cada atribuição é uma transação que lê o aluno e a contagem por equipe na sala: se o aluno já tem equipe, nada muda. Mover, sortear, remover e saída sem resposta atualizam a mesma contagem
- `QrLiveArenaClient.tsx` hoje só permite remover na sala de espera (RF15) e, no ritmo do professor, recalcula entre perguntas só quem continua na sala (RF09)
- `apps/lousa-viva/src/components/`: `LobbyShareDevicesPanel.tsx`, `QrLiveArenaClient.tsx`, `StudentControllerClient.tsx` e `ResultsClient.tsx`
- `apps/lousa-viva/src/lib/pedagogical-report.ts`: o pódio hoje ignora equipes na sala por QR Code
- `apps/lousa-viva/src/lib/game-engine.ts`: reaproveitar as 6 equipes de `TEAM_PRESETS`. Os nomes existem só em português
- `packages/contracts/src/game.ts`: `teamRankings` já existe; falta a equipe no resultado de cada aluno, como campo opcional. `correctCount` é obrigatório em `teamRankings` (RF08)
- **Relação com o histórico:** `SDD/2026-12-24_feat-historico-completo-de-partidas.md` muda o registro da partida. Se vier antes, usar o registro novo
- **Base:** esta atividade parte da correção de contagem de respostas em `SDD/DONE/2026-12-24_fix-limite-de-respostas-na-sala-ao-vivo.md`

### Recursos necessários

- Emulador do Firestore com salas de 30 e de 200 alunos simulados
- Autorização do PO para publicar as regras em produção
- Uma turma para validar o uso com celulares reais

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o Clássico ou o Contrarrelógio, quando escolho "Equipes" e 4 equipes, então a sala abre com 4 equipes de nome, cor e símbolo diferentes. *(Validado em `live-room-teams.test.ts` e regras no emulador.)*
- [ ] **CA02:** Dado o Crypto Hack, quando abro a sala, então a opção de equipes não está disponível e vejo o motivo. Dado que não mexi na opção, então a sala é individual, como hoje. Dado que escolho "Equipes", então 4 equipes vêm marcadas. *(Regra de banco que nega equipes em Crypto Hack validada em `test-firestore-rules.mjs`; conferência visual diferida — `CT22`/`CT24`.)*
- [x] **CA03:** Dado uma sala com 4 equipes, quando 30 alunos entram, inclusive ao mesmo tempo, então cada um está em uma única equipe, os tamanhos diferem em no máximo 1, e cada celular mostra a equipe. *(Validado em `live-room-teams.test.ts` e `live-room-teams-emulator.test.ts` com 30 e 200 alunos em duas abas.)*
- [x] **CA04:** Dado a espera, quando movo um aluno de equipe, então a lousa e o celular dele mostram a nova equipe. *(Lógica e transação validadas em `live-room-teams-emulator.test.ts`; conferência em celulares reais no `CT22`.)*
- [x] **CA05:** Dado a espera, quando toco em "Sortear de novo", então todos são redistribuídos, com tamanhos que diferem em no máximo 1. Se a gravação falhar, as equipes anteriores continuam e vejo o erro. *(Validado em `live-room-teams.test.ts`.)*
- [x] **CA06:** Dado que só uma equipe tem alunos, quando tento começar, então o jogo não começa e vejo o motivo. Dado 3 alunos em 4 equipes, então o jogo começa e a equipe vazia não aparece no placar. *(Validado em `live-room-teams.test.ts`.)*
- [x] **CA07:** Dado um jogo em andamento, quando um aluno chega atrasado, então ele entra em uma das menores equipes e pode responder. Os demais não mudam, e o professor não consegue mais mover alunos. As perguntas perdidas contam como zero na média. *(Validado em `live-room-teams-emulator.test.ts`.)*
- [ ] **CA08:** Dado um aluno na equipe Verde, quando ele recarrega a página ou perde a rede e volta, então continua na Verde, com os mesmos pontos. *(Diferido para `CT23` com celulares reais.)*
- [ ] **CA09:** Dado o placar entre perguntas (no Contrarrelógio, na revelação da resposta), quando ele aparece, então a lousa e os celulares mostram as mesmas equipes, pontos e posições. *(Diferido para `CT22` com lousa e 3 celulares.)*
- [x] **CA10:** Dado uma equipe com 900, 600 e 0 pontos e outra com 700 e 300, quando o placar é calculado, então as duas mostram 500 e dividem a posição. *(Validado em `live-room-teams.test.ts`.)*
- [x] **CA11:** Dado um aluno que não respondeu a nenhuma pergunta, quando o placar é calculado, então ele conta como zero na média. Recalcular com as mesmas respostas dá o mesmo placar. *(Validado em `live-room-teams.test.ts`.)*
- [x] **CA12:** Dado um aluno com respostas, quando ele sai por conta própria, então seus pontos continuam na média, e o placar seguinte já inclui a pergunta respondida antes de sair. Quando o professor o remove, ou quando ele sai sem ter respondido, então ele deixa de contar. *(Validado em `live-room-teams.test.ts` e `live-room-teams-emulator.test.ts`.)*
- [ ] **CA13:** Dado uma sala em equipes, quando jogo do início ao relatório com a tela projetada, então nenhuma tela mostra pontos ou posição de um aluno sem que eu toque em "Ver por aluno". *(Diferido para `CT22` com lousa projetada.)*
- [x] **CA14:** Dado uma sala em equipes, quando examino os dados que o celular recebe, então há só o placar das equipes e o registro do próprio aluno. *(Regra de banco que bloqueia `rankingsJson` em sala de equipes validada em `test-firestore-rules.mjs`.)*
- [x] **CA15:** Dado uma partida em equipes encerrada, quando reabro o relatório pelo histórico, então vejo o mesmo pódio e, em "Ver por aluno", a equipe de cada um. O Termômetro Pedagógico é igual ao de uma sala individual com as mesmas respostas. *(Validado em `live-room-teams.test.ts`.)*
- [x] **CA16:** Dado um aluno ou outro professor, quando tenta gravar ou trocar uma equipe direto no banco, então as regras negam. *(Validado em `test-firestore-rules.mjs`.)*
- [ ] **CA17:** Dado que recarrego a tela, abro a sala em outra aba ou continuo em outro aparelho, quando o jogo segue, então modo, equipes e placar são os mesmos, e ninguém muda de equipe. *(Concorrência em duas abas coberta no emulador; continuidade entre aparelhos reais diferida para `CT23`.)*
- [x] **CA18:** Dado uma sala individual, uma sala aberta pela versão anterior ou um relatório antigo, quando uso a versão nova, então tudo funciona como antes. *(Validado em `live-room-teams.test.ts` e `test-firestore-rules.mjs`; regressão manual em `CT24`.)*
- [ ] **CA19:** Dado só o teclado ou um leitor de tela, em pt-BR e em en-US, quando formo equipes e acompanho o placar, então concluo tudo, e cada equipe é reconhecida sem depender da cor. *(Nomes/símbolos validados em `live-room-teams.test.ts`; leitor de tela/daltonismo diferidos para `CT11`.)*
- [x] **CA20:** Dado um jogo em equipes em andamento, quando removo um aluno, então o celular dele mostra a remoção, ele sai da média e da contagem da equipe, e os demais não mudam de equipe. *(Validado em `live-room-teams-emulator.test.ts`; tela do aluno em `CT23`.)*
- [x] **CA21:** Dado uma sala em equipes com 200 registros de alunos, quando mais um entra, então a lousa avisa que o limite foi atingido, o celular dele mostra que aguarda equipe e o placar não muda. *(Cenário de 200 alunos validado em `live-room-teams-emulator.test.ts`.)*

## O que a atividade não inclui

- Equipes no Crypto Hack: motivo: decisão do PO. Exige regras novas de ataque e de meta
- Aluno escolher a equipe: motivo: decisão do PO. O sorteio com ajuste mantém o equilíbrio
- Soma de pontos ou soma dos melhores: motivo: decisão do PO. A média é justa com equipes de tamanhos diferentes
- Classificação individual na lousa ou no celular com equipes ligadas: motivo: decisão do PO
- Um celular por equipe: motivo: o modo de equipes na lousa já atende quem tem poucos aparelhos
- Conversa ou voto entre colegas no celular: motivo: exige moderação e muda o ritmo do jogo
- `apps/lousa-realtime`: motivo: a sala atual usa o Firestore

### Considerado para o futuro (P2)

- Nomes de equipe escolhidos pelo professor
- Repetir as mesmas equipes na próxima sala
- Aviso no celular quando a equipe sobe de posição

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Como as equipes são formadas? | PO | Sim | Sorteio, com ajuste do professor antes de começar | 2026-12-24 |
| D02 | Como calcular os pontos da equipe? | PO | Sim | Média por aluno; quem não responde conta como zero | 2026-12-24 |
| D03 | Em quais modos? | PO | Sim | Clássico, nos dois ritmos, e Contrarrelógio | 2026-12-24 |
| D04 | O que acontece com a classificação individual? | PO | Sim | A turma vê só equipes; o individual fica no relatório do professor | 2026-12-24 |
| D05 | O atrasado conta com zero nas perguntas que perdeu, o que baixa a média da equipe? | PO | Não | Sim, pela simplicidade; o professor pode removê-lo, inclusive durante o jogo (RF15) | 2026-12-25 |
| D06 | Quantas equipes vêm marcadas? | PO | Não | 4 | 2026-12-25 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Abrir a sala | e2e | CA01, CA02 | Abrir com 2, 4 e 6 equipes, sem mexer na opção e no Crypto Hack | Opções e padrão corretos |
| CT02 | Entrada simultânea | integração (emulador) | CA03 | Entrar com 30 e com 200 alunos ao mesmo tempo, com a tela do professor aberta em duas abas | Uma equipe por aluno; diferença máxima de 1; contagem da sala igual à dos alunos |
| CT03 | Mover e sortear | unit + integração | CA04, CA05 | Mover, sortear 5 vezes e sortear sem rede | Lousa e celular iguais; falha não deixa equipes pela metade |
| CT04 | Condição para começar | unit | CA06 | Usar 0, 1, 2 e 3 alunos em 4 equipes | Começa só com 2 equipes com alunos |
| CT05 | Atraso e volta | integração | CA07, CA08 | Entrar na pergunta 3, recarregar, perder a rede e voltar; entrar com a tela do professor fechada | Equipe mantida; quem espera recebe a equipe quando a tela volta |
| CT06 | Cálculo | unit | CA10, CA11, CA12 | Tamanhos diferentes, empate, arredondamento, equipe sem respostas, saída (inclusive entre a resposta e a revelação), remoção, soma de acertos e recálculo | Médias e posições certas e repetíveis |
| CT07 | Placar e exposição | e2e + manual | CA09, CA13 | Jogar nos três modos permitidos com lousa e 3 celulares, até o relatório | Placares iguais; nada individual sem o toque |
| CT08 | Dados no celular | integração (emulador) | CA14 | Ler como aluno os documentos da sala em cada fase | Sem classificação individual |
| CT09 | Relatório e histórico | integração | CA15 | Encerrar, reabrir e comparar com uma sala individual com as mesmas respostas | Mesmo Termômetro; pódio de equipes salvo |
| CT10 | Regras de acesso | integração (emulador) | CA16 | Tentar gravar equipe como aluno na entrada e depois, e como outro professor; tentar mudar o modo da sala | Tudo negado |
| CT11 | Continuidade | integração | CA17 | Recarregar, usar duas abas e outro aparelho no meio do jogo | Mesmas equipes e placar |
| CT12 | Regressão | integração + e2e | CA02, CA18 | Jogar individual e Crypto Hack; abrir sala antiga e relatório antigo; aluno com a versão anterior do app em sala nova | Comportamento atual mantido; o aluno consegue responder |
| CT13 | Acessibilidade e idiomas | manual | CA19 | Usar teclado, leitor de tela e simulação de daltonismo, nos dois idiomas | Equipes reconhecíveis e ações concluídas |
| CT14 | Remover durante o jogo | integração + e2e | CA20 | Nos três modos permitidos, remover um aluno com respostas | Aluno fora da média e da contagem; demais sem mudança |
| CT15 | Limite da sala | integração (emulador) | CA21 | Criar 200 registros, com removidos e saídas, e entrar mais um | Aviso na lousa; aluno aguardando; placar igual |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/lib/live-room-firestore.ts`, `apps/lousa-viva/src/lib/live-room-grading.ts`, `firestore.rules`, `docs/deploy-producao.md`
- Protótipo / mockup: N/A: usa os cartões e placares que já existem na lousa e no celular
- Discussões relacionadas: `SDD/DONE/2026-12-14_evolucao-pedagogica-historico-edicao-e-arena.md`, `SDD/DONE/2026-11-25_lousa-viva-lobby-e-arena-equipes.md`, `SDD/DONE/2026-12-17_compartilhamento-jogos-qrcode-pin-e-ranking.md`
- Referências de design: `SDD/DONE/2026-12-15_paleta-cores-foco-engajamento.md` (cores das equipes)
- Requisitos originais: levantamento de features e respostas do PO em 2026-12-24
- Issue / PR relacionado: a preencher após abrir o PR
