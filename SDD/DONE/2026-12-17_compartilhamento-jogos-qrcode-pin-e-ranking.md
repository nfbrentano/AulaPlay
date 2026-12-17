# [FEAT] Compartilhamento Multi-Salas de Jogos por QR Code e Código (PIN) no Plano Spark Free com Ranking Final na Tela

> **Status:** Concluída (implementação validada via build estático, regras Firestore e testes unitários; validar deploy de `firestore.rules`/`firestore.indexes.json` e fluxo manual em 2 dispositivos)
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-17 · **Atualizada em:** 2026-12-17

## Detalhes da Atividade

- **O que precisa ser feito:** Reabilitar e evoluir o fluxo de compartilhamento de jogos do AulaPlay para dispositivos dos alunos (celulares, tablets e Chromebooks), funcionando 100% no plano gratuito atual (**Firebase Hosting Spark + Cloud Firestore**, sem depender do PartyKit encerrado em 23/10/2026), com:
  1. **Seleção e compartilhamento no Lobby (`LobbyClient`) / Tela Inicial (`LauncherClient`):** permitir que o professor compartilhe aulas/jogos compatíveis com dispositivos individuais (ex.: **Quiz Clássico / Relâmpago** e **Desafio Coletivo / Individual por Dispositivo**, e opcionalmente **Sequência / Playlist de jogos selecionados**), gerando na tela um **QR Code** escaneável e um **código numérico de 6 dígitos (PIN)** para o professor ditar em voz alta.
  2. **Arquitetura 100% Firebase Spark Free + Suporte Multi-Salas:** utilizar exclusivamente **Cloud Firestore (`onSnapshot`)** (sem servidor WebSocket externo pago), permitindo que o professor crie, gerencie e alterne entre **múltiplas salas simultâneas** (`/liveRooms/{pin}`), cada uma com seu próprio QR Code, PIN único de 6 dígitos, participantes e ranking independente (além de painel **"Minhas Salas Ativas"** para acompanhar todas as salas abertas).
  3. **Ingresso do aluno sem conta (`/j` e `/j/[pin]`):** reativar `StudentPinEntryClient` e `StudentControllerClient` (substituindo `StudentModeDisabledNotice`), permitindo entrar pela câmera (QR Code -> `/j/<pin>`) ou digitando o código de 6 dígitos em `/j`, informando identificação (apelido seguro gerado automaticamente ou nome/iniciais conforme opção do professor, sem cadastro/senha).
  4. **Interação do aluno nos dispositivos (modo Ao Vivo sincronizado e/ou Ritmo Próprio na sala):** cada aluno visualiza e responde às questões do(s) jogo(s) no próprio dispositivo com feedback imediato de acerto/erro e pontuação acumulada (acertos + bônus de velocidade/sequência), enquanto a tela do professor valida e exibe em tempo real quantos alunos entraram e responderam.
  5. **Ranking em lista na tela após o término dos jogos (`QrLiveArenaClient` / `ResultsClient`):** ao encerrar o jogo (ou a bateria de jogos compartilhados), exibir na tela do professor — e no dispositivo de cada aluno a sua posição — o **Pódio (Top 3) + Lista Completa Ranqueada** (posição `#1, #2, #3...`, apelido/identificação, pontuação total, quantidade de acertos e taxa de acerto), preservando também o Termômetro Pedagógico BNCC e a exportação para o professor.
- **Problema e evidência:** Conforme registrado em `docs/deploy-producao.md:5` e `SDD/DONE/2026-12-14_estabilizacao-producao-realtime-extensao-e-ia.md`, o PartyKit hospedado foi encerrado em 23/10/2026, levando à desativação das rotas `/j` e `/j/[pin]` (`apps/lousa-viva/src/app/j/page.tsx`, `StudentModeDisabledNotice.tsx`) em 14/12/2026. Além disso, o antigo `QrLiveArenaClient.tsx` exibia apenas `Top 5` na fase intermediária e não persistia nem exibia a **lista completa ranqueada dos alunos** na tela final (`ResultsClient.tsx`), nem permitia escolher múltiplos jogos ou usar sincronização nativa via Cloud Firestore no plano Spark Free.
- **Impacto de não fazer:** Professores que desejam usar celulares/tablets em sala (ou aplicar uma sequência de jogos individuais com ranking final na lousa) continuam bloqueados pela tela *"Modo por celular indisponível"* e sem lista de classificação individual ao fim da partida.
- **Para quem é destinado:** Professores usando o AulaPlay na lousa/projetor (`https://aulaplay-web.web.app`) e alunos interagindo pelos próprios celulares, tablets ou Chromebooks sem precisar criar conta.
- **História de usuário:** Como professor conduzindo jogos no AulaPlay, quero gerar um QR Code e um código de 6 dígitos para compartilhar os jogos selecionados com a turma, para que os alunos respondam de seus próprios dispositivos e, ao final, apareça na tela a lista ranqueada com a classificação de todos os participantes.
- **Como saberemos que deu certo:**
  - `100%` dos alunos conseguem abrir `/j` ou escanear o QR Code (`/j/<pin>`), digitar o código falado pelo professor e entrar na sala em `< 5s` sem login.
  - A sincronização da sala, envio de respostas e cálculo de ranking funcionam integralmente no plano gratuito **Firebase Spark + Firestore**, com `0` servidores WebSocket externos pagos.
  - Ao finalizar o jogo (ou sequência de jogos compartilhados), a tela do professor exibe a lista completa ranqueada de participantes ordenada por pontuação/acertos, sem regressão no modo Zero-Celular (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Modo de Compartilhamento por Dispositivo no Lobby (`LobbyClient`):** adicionar a opção **"Compartilhar para Dispositivos (QR Code + Código)"** no Lobby (e atalho de **"Entrar com Código"** na Home `LauncherClient`), permitindo escolher: (a) tipo de condução (**Ao Vivo na Lousa** — professor avança cada questão, ou **Ritmo Próprio** — aluno avança dentro do prazo da sala); (b) quais baralhos/jogos entram na sessão (1 jogo atual ou seleção de múltiplos baralhos salvos do professor para pontuação acumulada); e (c) política de identificação do aluno (**Apelido Seguro Automático** vs **Nome/Iniciais digitados**, com sanitização). | P0 | CA01, CA02 |
| RF02 | **Geração de QR Code + Código de 6 dígitos (PIN) e Multi-Salas no Cloud Firestore:** ao ativar o compartilhamento, gerar PIN único de 6 dígitos (verificando colisão em `/liveRooms/{pin}`), gerar QR Code SVG local (`qrcode`) apontando para `${origin}/j/${pin}` e publicar a sala no Cloud Firestore com TTL de expiração (`4h`), permitindo que o professor mantenha **múltiplas salas ativas simultaneamente** (ex.: diferentes jogos ou turmas) acessíveis em painel **"Minhas Salas Ativas"** sem sobrescrever salas existentes e mantendo `correctOptionId` fora dos documentos públicos enquanto a questão estiver ativa (anti-cola). | P0 | CA01, CA03, CA09 |
| RF03 | **Rotas de Ingresso do Aluno (`/j` e `/j/[pin]`):** reativar `/j` (`StudentPinEntryClient`) para digitação manual do código de 6 dígitos falado pelo professor e `/j/[pin]` (`StudentControllerClient`) para entrada direta via QR Code, exibindo feedback claro se o código não existir, estiver expirado ou se a sala estiver cheia/encerrada. | P0 | CA02, CA03 |
| RF04 | **Interação nos Dispositivos e Sincronização via Firestore (`onSnapshot`):** adaptar `StudentControllerClient` e o painel do professor (`QrLiveArenaClient` / `LiveRoomArenaClient`) para sincronizar fase da sala (`LOBBY`, `QUESTION_ACTIVE`, `REVEAL_ANSWER`, `SCOREBOARD`, `FINISHED`) via `onSnapshot` em `/liveRooms/{pin}`, envio de resposta única por questão em `/liveRooms/{pin}/answers/${playerId}_${questionId}` (bloqueando reenvio pelas `firestore.rules`), apuração pelo cliente do professor com atualização de `/liveRooms/{pin}/players/{playerId}` e feedback imediato de acerto/pontos no dispositivo do aluno. | P0 | CA04, CA05, CA09 |
| RF05 | **Ranking Final em Lista na Tela Após o Término dos Jogos (`ResultsClient` + contrato):** estender `GameSessionSummarySchema` (`packages/contracts/src/game.ts`) com campo opcional `playerRankings: Array<{ rank, playerId, nickname, score, correctCount, totalAnswered, avgResponseMs? }>` (sem PII sensível quando em modo apelido seguro); ao encerrar todos os jogos da sessão compartilhada, exibir na tela do professor o **Pódio Top 3 + Lista Ranqueada Completa** com busca/paginação ou rolagem acessível, mantendo o Termômetro Pedagógico BNCC, CSV/PDF e histórico (`/history`). No dispositivo do aluno, exibir sua colocação final (`#rank de N participantes`) e pontuação. | P0 | CA06, CA07 |
| RF06 | **Gestão Multi-Salas e Moderação do Professor:** permitir ao professor: (a) listar suas salas abertas (`/liveRooms` filtradas por `ownerUid` com paginação `<= 50`), alternar entre salas ou encerrar salas antigas; (b) copiar link de compartilhamento e projetar QR Code ampliado com PIN em destaque; (c) remover participante inadequado; e (d) reiniciar partida ("Jogar Novamente" gerando novo PIN limpo). | P1 | CA01, CA06, CA09 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **100% Compatível com Firebase Hosting Spark Free + Firestore Free:** zero dependência de servidor WebSocket externo pago, zero rotas `/api/*` obrigatórias em produção (`build:static` e `scan-static-secrets.mjs` com `0` erros) e atenção à cota gratuita do Firestore (evitar listeners redundantes e usar documentos agregados/paginados quando aplicável, suportando turmas típicas de até `50` alunos simultâneos por sala). | P0 | CA01–CA08 |
| RNF02 | **Segurança Anti-Cola e Regras Firestore (`firestore.rules`):** `correctOptionId` e `explanation` nunca podem ficar legíveis no documento público da questão enquanto `phase === "QUESTION_ACTIVE"`; todas as alterações em `firestore.rules` devem ser obrigatoriamente delegadas ao subagente `firestore-rules-author`, garantindo que alunos anônimos só criem/atualizem seu próprio registro de jogador/resposta dentro dos limites de tamanho e fase da sala, sem acesso a `/teachers`, `/admins` ou `/aiKeys`. | P0 | CA03, CA04, CA08 |
| RNF03 | **Privacidade e Acessibilidade Mobile-First:** suportar operação anônima sem login/senha de aluno (`SAFE_NICKNAMES` por padrão para conformidade LGPD), botões de alternativa com alvos táteis `>= 44px`, contraste WCAG AA nos temas claro e escuro, e layout responsivo de smartphone (`360px+`) até lousa widescreen (`16:9`). | P0 | CA02, CA04, CA06 |
| RNF04 | **Zero Regressão e Qualidade:** `typecheck`, `lint` (`0` erros), `test` (unitários de contratos, motor de ranking, regras Firestore no emulador quando disponível e relatórios) passam integralmente, mantendo intactas todas as dinâmicas Zero-Celular (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`). | P0 | CA08 |

### Dependências técnicas

- Subagente obrigatório **`firestore-rules-author`** para criar/atualizar as regras de `/liveRooms/{pin}` (e subcoleções) em `firestore.rules`.
- `packages/contracts/src/{game.ts,realtime.ts,nicknames.ts}`
- `apps/lousa-viva/src/app/j/page.tsx` e `apps/lousa-viva/src/app/j/[pin]/page.tsx`
- `apps/lousa-viva/src/components/{LauncherClient.tsx,LobbyClient.tsx,StudentPinEntryClient.tsx,StudentControllerClient.tsx,QrLiveArenaClient.tsx,ResultsClient.tsx}`
- `apps/lousa-viva/src/lib/{realtime-client.ts,teacher-firestore.ts,pedagogical-report.ts,game-engine.ts}`
- Biblioteca `qrcode` (já instalada em `apps/lousa-viva/package.json`) para geração local do QR Code SVG offline-first.
- `firestore.indexes.json` (caso sejam usadas queries ordenadas em subcoleções).

### Recursos necessários

- Projeto Firebase `aulaplay-web` (Spark Free) com Cloud Firestore ativo para publicar atualização de `firestore.rules`.
- Dispositivo secundário (celular ou aba anônima) para validação manual ponta a ponta do fluxo QR Code + PIN.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está autenticado no Lobby de uma aula (ou seleciona 1 ou mais jogos salvos), quando ativa o modo **"Compartilhar para Dispositivos (QR Code + Código)"**, então a tela exibe um QR Code escaneável (`/j/<pin>`) e o código numérico de 6 dígitos em destaque, mantendo o gabarito (`correctOptionId`) oculto dos documentos públicos enquanto as questões não forem reveladas.
- [x] **CA02:** Dado que o professor ditou o código de 6 dígitos em voz alta, quando um aluno acessa `/j`, digita o PIN válido e escolhe/recebe seu apelido, então ele entra na sala de espera sem precisar de login ou senha e seu nome/apelido passa a aparecer na lista de participantes na tela do professor.
- [x] **CA03:** Dado que um aluno escaneia o QR Code pelo celular abrindo `/j/<pin>`, quando o PIN corresponde a uma sala ativa, então entra diretamente no fluxo da sala; e caso digite/escaneie um PIN inexistente ou expirado, então o sistema exibe mensagem amigável de sala não encontrada/expirada com opção de digitar outro código.
- [x] **CA04:** Dado uma questão ativa na sala compartilhada, quando múltiplos alunos selecionam alternativas em seus dispositivos, então cada aluno envia no máximo `1` resposta por questão (sem conseguir alterar após confirmação nem ler a resposta correta antes da revelação), e o contador de respostas na tela do professor é atualizado em tempo real.
- [x] **CA05:** Dado que o professor compartilhou `1` ou mais jogos em sequência na mesma sessão, quando todos os jogos/questões são concluídos, então a pontuação acumulada de cada aluno soma corretamente os pontos e acertos de toda a sequência compartilhada.
- [x] **CA06:** Dado que a sessão compartilhada chegou ao estado `FINISHED`, quando a tela de resultados abre para o professor (`ResultsClient`) e para o aluno (`StudentControllerClient`), então a tela do professor exibe o **Pódio (Top 3)** e a **Lista Ranqueada Completa** ordenada por pontuação (desempate por acertos e tempo médio de resposta), além do Termômetro Pedagógico BNCC, e o aluno vê sua posição final e pontuação no próprio aparelho.
- [x] **CA07 (caso-limite de empate, 0 respostas e desconexão):** Dado um aluno que entrou na sala mas não respondeu nenhuma questão ou dois alunos com pontuação e acertos idênticos, quando o ranking final é calculado, então empates preservam o mesmo `rank` (ou desempate consistente documentado) e o participante com `0` pontos permanece listado no fim do ranking sem quebrar a renderização nem a validação Zod.
- [x] **CA08 (caso negativo / segurança e não regressão):** Dado um aluno anônimo inspecionando o tráfego de rede ou tentando ler `/teachers/{uid}` / `/aiKeys` / `correctOptionId` antes da revelação, quando consulta o Firestore, então todas as leituras não autorizadas são bloqueadas (`PERMISSION_DENIED`); e as dinâmicas Zero-Celular existentes (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`) seguem funcionando sem alterações.
- [x] **CA09 (multi-salas simultâneas no Spark Free):** Dado que o professor cria `2` ou mais salas compartilhadas simultaneamente (ex.: jogos ou turmas distintas com PINs diferentes), quando alunos entram e jogam em paralelo em cada PIN, então nenhuma sala interfere na outra, todas operam exclusivamente via Cloud Firestore sem servidor externo e o professor consegue visualizar e abrir cada sala em **"Minhas Salas Ativas"**.

## O que a atividade não inclui

- Migração ou manutenção de servidor Node/WebSocket pago (Cloud Run, VPS ou recontratação de plataforma paga equivalente ao PartyKit): motivo: manter operação 100% gratuita no plano **Firebase Spark Free** (`docs/deploy-producao.md`).
- Autenticação obrigatória de alunos com conta Google/e-mail ou armazenamento permanente de dados pessoais nominais de menores: motivo: fricção zero em sala de aula (entrada em segundos via QR/PIN) e conformidade com a política de zero PII de alunos já adotada no projeto.
- Adaptação da dinâmica **Cabo de Guerra** (`tug_of_war`) em tempo real multi-dispositivo (cada celular puxando a corda individualmente): motivo: escopo separado; nesta entrega o foco são jogos de quiz compatíveis com resposta individual em dispositivo e ranking final por lista.

### Considerado para o futuro (P2)

- Reativação opcional de transporte WebSocket em Cloudflare Workers / `partyserver` (`apps/lousa-realtime`) para turmas muito grandes (`> 100` dispositivos simultâneos) caso o volume de leituras/escritas ultrapasse a cota diária do Firestore Spark (`50k` leituras / `20k` escritas por dia).
- Modo "Torneio / Link de Tarefa Assíncrona" válido por vários dias (além da aula presencial de `4h`) com fechamento agendado.
- Exportação do ranking final (quando em modo nominal autorizado pelo professor) em planilha CSV separada.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | O transporte em tempo real será implementado diretamente via **Cloud Firestore (`onSnapshot`)** (100% Spark Free, sem infra externa) ou via **Cloudflare Workers (`partyserver`)** reaproveitando `apps/lousa-realtime`? | PO / Dev | Não | **Resolvido em 2026-12-17:** confirmado pelo usuário utilizar **Cloud Firestore (`onSnapshot`)** no plano gratuito **Firebase Spark** com suporte a **multi-salas simultâneas**. |
| D02 | Os alunos devem poder jogar **vários jogos diferentes em sequência** na mesma sessão (acumulando um único ranking final) ou compartilhar **um link/QR por jogo** com ranking ao final de cada jogo? | PO | Não | Sugerido no SDD: suportar o jogo atual por padrão e permitir opcionalmente selecionar múltiplos baralhos salvos do professor ("Playlist de Jogos") somando no mesmo ranking final. |
| D03 | Na identificação do aluno ao entrar pelo QR Code/PIN, devemos manter apenas **apelidos seguros gerados automaticamente** (ex.: `Coruja Criativa`) ou permitir que o professor habilite **campo de nome/primeiro nome** para identificar quem está no ranking na lousa? | PO / Design | Não | Sugerido no SDD: toggle no Lobby com padrão **Apelido Seguro** (ou **Nome curto** opcional ativado pelo professor, sem persistir PII no histórico salvo em `/teachers/{uid}/sessions`). |
| D04 | O professor precisa conduzir o avanço questão a questão na lousa (**Ao Vivo Sincronizado**) ou liberar o jogo para cada aluno avançar no próprio ritmo (**Ritmo Próprio** até o professor encerrar e mostrar o ranking)? | PO | Não | Sugerido no SDD: suportar **Ao Vivo na Lousa** como padrão (idêntico à experiência Kahoot/lousa) e opção **Ritmo Próprio** para permitir que alunos respondam em dispositivos no seu tempo e ranqueiem ao final. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Criação de sala compartilhada com PIN único, QR Code e ocultação de gabarito | unit / integração | CA01, CA08 | Selecionar compartilhamento no Lobby com mock de `lookupPublicRoom` retornando colisão na 1ª tentativa; inspecionar documento público criado para a questão ativa. | 2º PIN livre é escolhido, QR Code SVG contém `/j/<pin>` e documento público da questão ativa não contém `correctOptionId`. |
| CT02 | Entrada de aluno via `/j` (código digitado) e `/j/<pin>` (QR Code), incluindo PIN inválido | unit / integração | CA02, CA03 | Submeter PIN válido em `StudentPinEntryClient`, testar PIN inexistente/expirado e entrada com apelido seguro em `StudentControllerClient`. | PIN válido navega para `/j/<pin>` e conecta o aluno na sala; PIN inválido/expirado exibe aviso amigável sem crash. |
| CT03 | Submissão de respostas simultâneas, trava de resposta duplicada e cálculo de pontuação | unit | CA04, CA05 | Simular 3 alunos respondendo à mesma questão (2 certas em tempos diferentes, 1 errada) e tentativa de reenvio na mesma questão; repetir para 2 jogos em sequência. | Reenvio é rejeitado, pontuação considera acerto + velocidade e acumula corretamente entre os jogos da sessão. |
| CT04 | Geração de `playerRankings`, desempate e exibição completa na tela de resultados | unit | CA06, CA07 | Executar `buildPlayerRankings` / `GameSessionSummarySchema.parse` com empates exatos, aluno com 0 pontos e lista com > 5 participantes. | Ranking ordenado corretamente (`#1`..`#N`), empates preservam posição, schema Zod valida e `ResultsClient` exibe Top 3 + lista completa além do Termômetro BNCC. |
| CT05 | Segurança das `firestore.rules` para `/liveRooms/{pin}` | integração (Firestore Emulator) | CA08 | Testar via emulador: aluno anônimo tentando ler gabarito oculto, alterar pontuação de outro jogador ou ler `/teachers/{uid}` e `/aiKeys`. | Todas as operações indevidas retornam `PERMISSION_DENIED`; leitura da sala pública e escrita da própria resposta em janela válida são permitidas. |
| CT06 | Não regressão dos modos Zero-Celular e build estático | unit / build | CA08 | Executar `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`. | Todos os comandos passam com exit `0` e `0` vazamentos de segredos. |
| CT07 | Fluxo completo presencial (Lousa + 2 celulares) | manual | CA01–CA06 | Criar sala compartilhada na lousa, entrar com 1 celular escaneando QR Code e outro digitando o PIN em `/j`, concluir as questões e conferir o ranking final na tela. | Ambos os celulares interagem sem erro, a tela do professor atualiza contadores ao vivo e exibe a lista ranqueada completa ao final. |
| CT08 | Isolamento multi-salas simultâneas | integração / manual | CA09 | Criar 2 salas compartilhadas simultâneas pelo mesmo professor (PIN A e PIN B), conectar alunos em ambas e concluir apenas a sala A. | Sala A e sala B mantêm jogadores, respostas e rankings totalmente isolados; painel **"Minhas Salas Ativas"** lista ambas corretamente. |

## URL Complementar

- Documentação técnica:
  - [docs/deploy-producao.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/docs/deploy-producao.md)
  - [SDD/DONE/2026-11-25_lousa-viva-modo-qrcode-realtime.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/DONE/2026-11-25_lousa-viva-modo-qrcode-realtime.md)
  - [SDD/DONE/2026-12-14_estabilizacao-producao-realtime-extensao-e-ia.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/DONE/2026-12-14_estabilizacao-producao-realtime-extensao-e-ia.md)
  - [firestore.rules](file:///Users/natanaelfernandogattibrentano/stacy-addons/firestore.rules)
- Componentes preservados no repositório:
  - [StudentPinEntryClient.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/StudentPinEntryClient.tsx)
  - [StudentControllerClient.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/StudentControllerClient.tsx)
  - [QrLiveArenaClient.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/QrLiveArenaClient.tsx)
  - [realtime-client.ts](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/lib/realtime-client.ts)
- Protótipo / mockup: N/A
- Discussões relacionadas: Solicitação direta do usuário em 2026-12-17 sobre compartilhamento de jogos para dispositivos dos alunos via QR Code e código falado pelo professor com lista ranqueada ao final.
- Referências de design: `SDD/DONE/2026-11-25_lousa-viva-podio-e-termometro-pedagogico.md`
- Issue / PR relacionado: N/A
