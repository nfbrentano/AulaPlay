# [FEAT] Modo "Crypto Hack" via QR/PIN (Estilo Blooket com Desafios e Hack de Colegas)

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar o modo **"Crypto Hack"** (`crypto_hack`) ao fluxo QR/PIN do AulaPlay (`qr_live`), inspirado no modo homônimo do Blooket. Os alunos jogam pelo celular (`/j/<pin>`), respondem às perguntas do baralho no próprio ritmo para ganhar **dinheirinhos (Crypto)**, enfrentam **pequenos desafios interativos entre as respostas** (escolha entre 3 terminais misteriosos e mini-desafios rápidos de agilidade/código) e, ao sortear a ação **"Hackear Colega"**, escolhem um participante da sala e tentam descobrir a senha secreta dele para roubar parte de seus dinheirinhos. Na lousa (`QrLiveArenaClient.tsx`), a turma acompanha o placar ao vivo de dinheirinhos, o cronômetro/meta da partida e o feed em tempo real dos hacks realizados.
- **Problema e evidência:** O modo QR/PIN atual do AulaPlay (`classic` e a proposta `speed_quiz`) recompensa apenas velocidade e acertos lineares, sem mecânicas de risco-recompensa, mini-desafios intermediários ou interação estratégica entre colegas. Professores que já usam o Blooket (especialmente no modo Crypto Hack) em sala relatam altíssimo engajamento dos alunos justamente pela combinação de quiz no celular + pequenos desafios no meio da partida + disputa lúdica para hackear os dinheirinhos dos colegas.
- **Impacto de não fazer:** Professores continuam saindo do AulaPlay para o Blooket quando querem dinâmicas gamificadas no celular com interação entre alunos, perdendo a integração com os baralhos BNCC e o Termômetro Pedagógico.
- **Para quem é destinado:** Professores usando o AulaPlay na lousa/projetor com turmas conectadas por celulares, tablets ou Chromebooks via QR Code / PIN de 6 dígitos.
- **História de usuário:** Como professor aplicando uma revisão pelo celular dos alunos, quero ativar o modo **Crypto Hack** no QR/PIN para que os alunos respondam às perguntas ganhando dinheirinhos, façam pequenos desafios no meio do jogo e tentem hackear o saldo dos colegas, mantendo toda a turma engajada até o último segundo.
- **Como saberemos que deu certo:** Alunos entram via `/j/<pin>`, escolhem uma senha segura dentre opções pré-definidas, respondem às perguntas em loop contínuo, executam o mini-desafio dos 3 terminais após cada acerto e conseguem hackear colegas com atualização do placar na lousa em `< 2s`; `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Novo `GameDynamic`: `"crypto_hack"` e configuração no Lobby (`LobbyShareDevicesPanel.tsx`):** adicionar `"crypto_hack"` ao `GameDynamicSchema` (`packages/contracts/src/game.ts`) e ao `game-engine.ts`. No `LobbyShareDevicesPanel.tsx`, permitir selecionar **"Crypto Hack (Estilo Blooket)"** com configuração de condição de término: **Por Tempo** (`3`, `5` ou `7` minutos; padrão `5 min`) ou **Por Meta de Dinheirinhos** (ex.: `1.000` ou `2.500` Crypto), além de toggle para ativar/desativar hacks entre colegas. | P0 | CA01, CA07 |
| RF02 | **Cofre e Senha Secreta ao ingressar (`/j/[pin]` — `StudentControllerClient.tsx`):** ao entrar em uma sala `crypto_hack`, após definir apelido, o aluno escolhe **1 senha secreta** dentre `4` opções seguras pré-geradas (palavras/códigos lúdicos sem PII, ex.: `SOLAR-7`, `NEBULA-3`, `PIXEL-9`, `COMETA-4`). O saldo inicial começa em `0` dinheirinhos, com registro de `vaultPassword` e `shieldActive` no estado do jogador em `/liveRooms/{pin}/players/{playerId}`. | P0 | CA02 |
| RF03 | **Loop contínuo de perguntas no celular + Desafios intermediários (`StudentControllerClient.tsx`):** na fase `QUESTION_ACTIVE` do modo `crypto_hack`, cada aluno avança continuamente por uma fila embaralhada das questões do baralho (reciclando o baralho ao chegar ao fim até o encerramento da sala). Ao **errar**, exibe feedback educativo breve (`1,5s`) sem ganho de dinheirinhos e passa à próxima questão. Ao **acertar**, exibe a tela de **Mini-Desafio ("Escolha 1 de 3 Terminais")**: cada terminal oculta uma recompensa aleatória ponderada (`+25 Dinheirinhos`, `+50% Crypto`, `2x Saldo`, `Escudo Anti-Hack`, `Mini-Desafio Bônus`, ou **`Hackear Colega!`**). | P0 | CA03, CA04 |
| RF04 | **Pequenos desafios no meio do jogo e Mecânica de Hackear Colegas:** (a) **Mini-Desafio Bônus:** desafio rápido cronometrado (`5s`) na tela do celular (ex.: tocar na sequência numérica crescente de 3–4 códigos ou identificar o pacote de dados válido) que multiplica os dinheirinhos ganhos na rodada; (b) **Hackear Colega:** o aluno escolhe 1 colega ativo da sala (excluindo a si mesmo) e recebe um desafio de **adivinhar a senha** exibindo `3` ou `4` senhas candidatas (1 correta do alvo + 2–3 iscas) com timer de `10s`. Se acertar a senha e o alvo não tiver `Escudo`, rouba `25%` (mínimo `10`) dos dinheirinhos do alvo via transação/evento seguro; se errar ou o alvo tiver `Escudo` (que é consumido), o hack é bloqueado com feedback claro. | P0 | CA04, CA05 |
| RF05 | **Painel ao vivo na Lousa (`QrLiveArenaClient.tsx`):** quando `dynamic === "crypto_hack"`, exibir na lousa: (a) cronômetro regressivo global da partida (ou barra até a meta de Crypto); (b) **Ranking ao vivo de Dinheirinhos (Top 8 + total de Crypto circulante)**; e (c) **Feed de Eventos ao Vivo** com os últimos hacks e defesas (ex.: `"Coruja Criativa hackeou Raposa Veloz (+80 💰)!"` ou `"Tigre Veloz bloqueou hack com Escudo!"`). Permitir que o professor pause ou encerre a partida manualmente a qualquer momento. | P0 | CA05, CA06 |
| RF06 | **Encerramento, Pódio Final e Termômetro BNCC (`ResultsClient.tsx` + `pedagogical-report.ts`):** ao esgotar o tempo, atingir a meta de dinheirinhos ou o professor clicar em "Encerrar Partida", transitar a sala para `FINISHED`, consolidar o ranking final por **Dinheirinhos (Crypto)** com desempate por acertos, gravar `GameSessionSummary` válido pelo `GameSessionSummarySchema` e preservar o Termômetro Pedagógico BNCC com base em todas as respostas submetidas pelos alunos. | P1 | CA06, CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **100% Firebase Spark Free e Cota Firestore:** toda sincronização ocorre via Cloud Firestore (`onSnapshot`) sem servidor WebSocket externo; utilizar documentos agregados/throttling de eventos de hack (subcoleção `/liveRooms/{pin}/events` com limpeza/leitura paginada `limit <= 20`) para suportar até `40` alunos simultâneos dentro da cota gratuita Spark. | P0 | CA01–CA06 |
| RNF02 | **Segurança Anti-Cola e Integridade das Senhas (`firestore.rules`):** toda alteração em `firestore.rules` deve ser delegada obrigatoriamente ao subagente `firestore-rules-author`. `correctOptionId` não pode vazar antes da resposta; um aluno não pode ler diretamente a `vaultPassword` em texto claro de outros jogadores fora do desafio controlado, nem arbitrar saldo negativo (`score >= 0`) ou escrever na pontuação de outro jogador sem validação de regra/fluxo de evento. | P0 | CA02, CA04, CA07 |
| RNF03 | **Acessibilidade Mobile-First:** botões das alternativas, dos 3 terminais e das senhas de hack com área de toque `>= 44px`, contraste WCAG AA nos modos claro e escuro e funcionamento fluido em telas de `360px+` sem scroll horizontal. | P0 | CA02–CA04 |
| RNF04 | **Zero Regressão e Build Estático:** `typecheck`, `lint` (`0` erros), `test`, `build:static` e `scan-static-secrets.mjs` passam integralmente; dinâmicas Zero-Celular e modo QR `classic` não sofrem regressão. | P0 | CA07 |

### Dependências técnicas

- Subagente obrigatório **`firestore-rules-author`** para regras de eventos/saldo de `crypto_hack` em `firestore.rules`
- `packages/contracts/src/game.ts` — adicionar `"crypto_hack"` ao `GameDynamicSchema`
- `packages/contracts/src/realtime.ts` — novos schemas de estado/eventos do Crypto Hack (`CryptoHackEventSchema`, configurações da sala)
- `apps/lousa-viva/src/lib/game-engine.ts` — suporte a `"crypto_hack"`
- `apps/lousa-viva/src/lib/live-room-firestore.ts` — persistência de dinheirinhos, eventos de hack/escudo e processamento de respostas
- `apps/lousa-viva/src/components/LobbyShareDevicesPanel.tsx` — seletor de modo `crypto_hack` e parâmetros (tempo/meta)
- `apps/lousa-viva/src/components/StudentControllerClient.tsx` — escolha de senha, loop de questões, 3 terminais, mini-desafio rápido e tela de hackear colega
- `apps/lousa-viva/src/components/QrLiveArenaClient.tsx` — placar de dinheirinhos, cronômetro global e feed de hacks na lousa
- `apps/lousa-viva/src/components/ResultsClient.tsx` — exibição final de dinheirinhos + acertos + BNCC

### Recursos necessários

- Projeto Firebase `aulaplay-web` (Spark Free) com Cloud Firestore ativo para publicar atualização de `firestore.rules`.
- Pelo menos 2 dispositivos (lousa/notebook + 2 celulares ou abas anônimas) para testar fluxo completo de hack entre colegas.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está no painel "Compartilhar para Dispositivos" do Lobby, quando seleciona o modo **"Crypto Hack (Estilo Blooket)"** e define duração de `5 minutos`, então a sala é criada com `dynamic: "crypto_hack"` e exibe o QR Code e o PIN de 6 dígitos na lousa.
- [x] **CA02:** Dado que um aluno acessa `/j/<pin>` de uma sala `crypto_hack`, quando confirma seu apelido, então é solicitado a escolher `1` dentre `4` senhas secretas seguras antes de aguardar o início da partida na sala de espera.
- [x] **CA03:** Dado que a partida `crypto_hack` iniciou, quando o aluno responde corretamente a uma questão no celular, então aparece o desafio de **3 Terminais Misteriosos**; e quando responde incorretamente, então vê o gabarito breve por `1,5s` sem ganhar dinheirinhos e avança para a próxima questão.
- [x] **CA04:** Dado que o aluno escolheu o terminal **"Hackear Colega"** (ou venceu o mini-desafio bônus), quando seleciona um colega da lista e acerta a senha secreta dentre as opções exibidas, então `25%` dos dinheirinhos do alvo são transferidos para o saldo do atacante e um evento aparece no feed da lousa em `< 2s`.
- [x] **CA05 (caso-limite — alvo com Escudo / senha errada / saldo zero):** Dado que o alvo possui `Escudo Anti-Hack` ativo, tem `0` dinheirinhos ou o atacante escolhe a senha incorreta, quando o hack é executado, então nenhum dinheirinho é subtraído, o atacante recebe feedback do bloqueio/erro e nenhum jogador fica com saldo negativo.
- [x] **CA06 (fim de jogo e Termômetro BNCC):** Dado que o cronômetro da sala atingiu `00:00` (ou o professor clicou em "Encerrar Partida"), quando a sala transita para `FINISHED`, então o aluno vê sua colocação e saldo final de dinheirinhos no celular e a lousa/resultados exibe o Pódio, o ranking completo e o Termômetro Pedagógico BNCC com todas as questões respondidas.
- [x] **CA07 (caso negativo / segurança e não regressão):** Dado um aluno inspecionando documentos do Firestore no navegador durante `QUESTION_ACTIVE`, quando tenta ler `correctOptionId` ou modificar diretamente o saldo de outro jogador fora das regras permitidas, então a operação é bloqueada; e os modos Zero-Celular (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `memory_game`) e QR `classic` seguem intactos.

## O que a atividade não inclui

- Outros modos temáticos do Blooket (Gold Quest, Fishing Frenzy, Tower Defense, Café) nesta entrega: motivo: escopo focado em validar primeiro o núcleo de quiz + mini-desafios + Crypto Hack solicitado.
- Chat livre ou mensagens personalizadas entre alunos durante o hack: motivo: evitar distrações e manter conformidade com segurança/LGPD em sala de aula; os eventos do feed usam mensagens padronizadas do sistema.
- Economia persistente de moedas entre diferentes aulas/sessões: motivo: os alunos jogam de forma anônima sem conta permanente.

### Considerado para o futuro (P2)

- Novos modos no mesmo motor de "Desafios no Celular": **Caça ao Tesouro (Gold Quest)** e **Fábrica / Pesca (Fishing)**.
- Mais variedades de mini-desafios entre questões (ex.: digitação rápida de palavra-chave, toque em sequência colorida).
- Customização de % de roubo (`15%`, `25%`, `50%`) e duração dos escudos pelo professor no Lobby.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O processamento de transferência de dinheirinhos no hack deve ser validado pelo cliente do professor (`QrLiveArenaClient` processando fila de `hackRequests` via `onSnapshot`, garantindo atomicidade e ocultação da senha real) ou via `firestore.rules` com hash da senha? A abordagem via cliente do professor evita expor senhas reais no documento público dos jogadores. | Dev | Sim | Validação pelo cliente do professor (`QrLiveArenaClient`) + senha secreta em subcoleção privada `/liveRooms/{pin}/secrets/{playerId}` legível apenas pelo dono da sala (`isLiveRoomOwner`), mantendo apenas as 4 opções candidatas (`passwordOptionsJson`) visíveis ao desafio. | 2026-12-22 |
| D02 | Caso a turma seja muito grande (`> 30` alunos), os mini-desafios bônus devem ocorrer a cada acerto (como nos 3 terminais) ou apenas a cada `3` acertos seguidos para reduzir escritas no Firestore Spark Free? | PO / Dev | Não | Sorteado dentro dos 3 Terminais (após cada acerto, executado localmente antes de gravar o resultado) + feed paginado/limitado (`limit <= 20`) para compatibilidade com Spark Free. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Criação de sala `crypto_hack` e seleção de senha do cofre | unit / integração | CA01, CA02 | Criar sala com `dynamic: "crypto_hack"` e simular entrada de 2 alunos selecionando senhas seguras. | Sala criada com configuração válida; jogadores registrados com `score: 0` e senha selecionada. |
| CT02 | Fluxo de acerto → 3 terminais → mini-desafio bônus | unit | CA03 | Simular resposta correta de um aluno e seleção de terminal `+50%` / mini-desafio bônus. | Saldo do aluno é atualizado corretamente; resposta errada não abre terminais. |
| CT03 | Hack bem-sucedido, hack bloqueado por Escudo e senha errada | unit | CA04, CA05 | Simular Aluno A (saldo 200) hackeando Aluno B (saldo 400): (a) senha certa sem escudo; (b) com escudo; (c) senha errada. | Em (a), B perde `100` (`25%`) e A ganha `100`; em (b), escudo é consumido e saldos não mudam; em (c), saldos não mudam e nenhum saldo fica `< 0`. |
| CT04 | Contrato Zod para `crypto_hack` e Termômetro BNCC | unit | CA06 | Validar `GameSessionSummarySchema.parse` com `dynamic: "crypto_hack"` e `playerRankings` preenchidos após partida. | Schema valida sem erros; `overallAccuracy` e `questionStats` refletem as respostas submetidas. |
| CT05 | Regras Firestore para `crypto_hack` | integração (Firestore Emulator) | CA07 | Testar aluno tentando alterar saldo de outro jogador diretamente ou ler senha/gabarito oculto. | Leituras/escritas indevidas retornam `PERMISSION_DENIED`. |
| CT06 | Não regressão e build estático | unit / build | CA07 | Executar `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`. | `0` erros em todos os comandos. |
| CT07 | Partida ponta a ponta na lousa + 2 celulares | manual | CA01–CA06 | Criar sala Crypto Hack na lousa, entrar com 2 celulares, responder questões, completar desafios, hackear colega e conferir feed e ranking final. | Ambos jogam no próprio ritmo, feed exibe hacks ao vivo na lousa e pódio final exibe dinheirinhos e acertos. |

## URL Complementar

- Documentação técnica:
  - `packages/contracts/src/game.ts`
  - `packages/contracts/src/realtime.ts`
  - `apps/lousa-viva/src/lib/live-room-firestore.ts`
  - `apps/lousa-viva/src/components/LobbyShareDevicesPanel.tsx`
  - `apps/lousa-viva/src/components/StudentControllerClient.tsx`
  - `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`
  - `firestore.rules`
- Protótipo / mockup: N/A
- Discussões relacionadas: Solicitação direta do usuário em 2026-12-22 sobre jogos estilo Blooket no celular com desafios intermediários e modo Crypto Hack.
- Referências de design: `SDD/DONE/2026-12-17_compartilhamento-jogos-qrcode-pin-e-ranking.md`, `SDD/2026-12-22_modo-contrarrelogio-individual.md`
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
