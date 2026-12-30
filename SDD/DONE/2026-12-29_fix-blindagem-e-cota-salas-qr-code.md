# [FIX] Blindagem contra sabotagem e redução de cota nas salas por QR Code

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-29 · **Atualizada em:** 2026-12-30
> **Nota de conclusão:** Implementada e validada com `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test` (62 arquivos / 519 testes aprovados em `@lousa-viva/web`, incluindo CT01–CT05) e `test-firestore-rules.mjs` no emulador local do Firestore (`Todas as regras ok`).

## Detalhes da Atividade

- **O que precisa ser feito:** Blindar as salas ao vivo por QR Code (`/liveRooms/{pin}`) contra sabotagem entre alunos não autenticados e abuso de pontuação no modo Crypto Hack, além de eliminar escritas intermediárias redundantes e aplicar *throttle* nas sincronizações da sala para reduzir drasticamente o consumo diário de leituras e escritas no plano Firebase Spark Free.
- **Problema e evidência:**
  1. **Exposição do `playerId` privado:** Os alunos entram sem conta (LGPD), usando o `playerId` salvo no `localStorage` como credencial de caminho em `/players/{playerId}` e `/answers/{playerId}_{questionId}`. Porém, `QrLiveArenaClient.tsx` grava o `playerId` real de todos os participantes dentro de `rankingsJson` (documento público `/liveRooms/{pin}`) e `actorId`/`targetId` em `/events`. Qualquer participante com DevTools lê o `playerId` dos colegas e consegue: (a) marcar `left: true` em `/players/{colegaId}`, expulsando colegas da sala; e (b) gravar respostas erradas antecipadas em `/answers/{colegaId}_{questionId}`, travando o clique real do colega.
  2. **Abuso no Crypto Hack:** Nem `firestore.rules` nem `QrLiveArenaClient.tsx` validam se uma solicitação em `/hackRequests/{requestId}` corresponde a uma resposta realmente enviada e correta (`isCorrect === true`) ainda não consumida, permitindo disparar recompensas repetidas (`double` / `mini_bonus`) ou ataques forjados pelo console. Além disso, alunos que já saíram (`left == true`) ainda conseguiam criar documentos em `/answers`.
  3. **Estouro de cota Spark Free (50.000 leituras/dia) e contenção de 1 escrita/s:** Em `live_sync`, cada resposta recebida durante `QUESTION_ACTIVE` dispara `updateLiveRoomHostState({ distribution, answeredCount })` sem *throttle*, reenviando `/liveRooms/{pin}` por `onSnapshot` a todos os celulares conectados — mesmo sem o celular exibir esses contadores parciais. Em uma turma de 40 alunos e 10 questões, isso gera ~400 escritas no mesmo documento e ~16.000 leituras só na fase ativa (estourando a cota gratuita diária em poucas partidas). Em `LOBBY` (`playerCount`) e `self_paced` (`rankings`/`teamStandings`), atualizações em rajada também ocorrem sem intervalo mínimo.
- **Impacto de não fazer:** Um único aluno com acesso ao console do navegador consegue derrubar colegas, travar respostas erradas da turma ou fabricar pontos infinitos no Crypto Hack; e uma escola com 3 ou mais turmas jogando por QR Code no mesmo dia atinge o limite gratuito de leituras do Firestore Spark Free.
- **Para quem é destinado:** Professores e alunos em partidas presenciais por QR Code/PIN nos modos Clássico, Contrarrelógio e Crypto Hack operando no plano Firebase Spark Free.
- **História de usuário:** Como professor aplicando um jogo por QR Code no plano gratuito, quero que nenhum aluno consiga interferir nas respostas, presença ou pontuação dos colegas e que várias turmas possam jogar no mesmo dia sem esgotar a cota diária do Firestore.
- **Como saberemos que deu certo:**
  - `0` ocorrências do `playerId` privado de alunos em documentos públicos da sala (`rankingsJson` e `events` passam a expor apenas um identificador público derivado unidirecional `pub_<hash>`);
  - `100%` das tentativas de `hackRequests` sem documento prévio em `/answers/{attackerId}_{questionId}` bloqueadas pelas regras do Firestore (`permission-denied`), e `100%` das requisições de respostas incorretas ou já consumidas descartadas com `0` pontos pelo host;
  - Redução de `>= 85%` nas escritas intermediárias em `/liveRooms/{pin}` durante perguntas `live_sync` (`0` escritas de `distribution`/`answeredCount` enquanto a questão está aberta; *throttle* de `>= 1.500ms` para `playerCount` no Lobby e placares contínuos em `self_paced`).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Gerar `playerId` privado com alta entropia (128 bits hex/UUID) para novos ingressos e derivar um identificador público unidirecional (`toPublicPlayerId(playerId)`, formato `pub_<sha256_prefix>`) para uso exclusivo em `rankingsJson` e `events` publicados na sala | P0 | CA01, CA02 |
| RF02 | Preservar a consulta da própria colocação no celular (`StudentControllerClient`) e a escolha de oponentes no Crypto Hack (`CryptoHackTerminalStage`) usando o `publicPlayerId` e opções públicas de senha (`passwordOptions`) embutidas no ranking público do Crypto Hack, sem expor o `playerId` privado do alvo | P0 | CA02, CA03 |
| RF03 | Em `firestore.rules`, bloquear envio de respostas (`/answers/{answerId}`) por jogadores que já saíram (`left == true`) e exigir que toda criação em `/hackRequests/{requestId}` tenha `questionId` válido, `requestId == attackerId + '_' + questionId` (até 150 chars) e documento correspondente já existente em `/answers/{requestId}` | P0 | CA04, CA05 |
| RF04 | No host (`QrLiveArenaClient`), validar cada `hackRequest` garantindo que a resposta `(attackerId, questionId)` existe, está correta segundo o gabarito privado do host e ainda não foi consumida na sessão (com persistência em `sessionStorage` para resistir a reload da aba do professor), resolvendo o `targetId` público (`pub_...`) para o jogador real | P0 | CA05, CA06 |
| RF05 | Calcular `distribution` e `answeredCount` localmente em memória na tela do professor durante `QUESTION_ACTIVE` (`live_sync`), eliminando escritas intermediárias em `/liveRooms/{pin}` a cada resposta e gravando o consolidado apenas nas transições de fase (`QUESTION_ACTIVE`, `REVEAL_ANSWER`, `SCOREBOARD`, `FINISHED`) | P0 | CA07 |
| RF06 | Aplicar *throttle* (`minIntervalMs` em `createLatestWriter`) nas sincronizações contínuas de fundo de `/liveRooms/{pin}` (`playerCount` no Lobby e `rankings`/`teamStandings` em `self_paced`), mantendo transições explícitas de fase imediatas | P1 | CA08 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Compatibilidade integral com o plano **Firebase Spark Free** e LGPD escolar: zero criação de conta/PII para alunos, zero dependência de Cloud Functions e zero exigência de habilitar provedores extras no Firebase Console | P0 | CA01, CA04 |
| RNF02 | Em uma pergunta `live_sync` com 40 alunos respondendo antes do término do tempo, o host deve realizar `0` escritas intermediárias de `distribution`/`answeredCount` em `/liveRooms/{pin}` entre a abertura e a revelação | P0 | CA07 |
| RNF03 | Todas as suítes automatizadas (`pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test` e `test-firestore-rules.mjs` quando emulador disponível) devem passar com `0` erros | P0 | CA01–CA08 |

### Dependências técnicas

- `firestore.rules` (subcoleções `players`, `answers`, `hackRequests` de `/liveRooms/{pin}`)
- `packages/contracts/src/game.ts` (`GameSessionPlayerRankingSchema`)
- `apps/lousa-viva/src/lib/live-room-firestore.ts`, `latest-writer.ts`, `crypto-hack.ts`
- `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`, `StudentControllerClient.tsx`, `CryptoHackStudentPanels.tsx`

### Recursos necessários

- Apenas ambiente local do repositório (sem chaves ou serviços externos pagos).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que um aluno entra em uma sala ao vivo por QR Code, quando o navegador gera sua sessão local e o professor publica `rankingsJson` ou `events` em `/liveRooms/{pin}`, então o `playerId` privado de 128 bits nunca aparece em `rankingsJson` nem em `events` (que contêm apenas o `publicPlayerId` unidirecional `pub_...`).
- [x] **CA02:** Dado que o ranking público da sala contém apenas `publicPlayerId`, quando o aluno visualiza o placar ou finaliza a partida no celular, então o controlador mobile identifica corretamente sua própria posição e pontuação comparando `toPublicPlayerId(playerId)`.
- [x] **CA03:** Dado uma partida `crypto_hack` com 2 ou mais alunos ativos, quando um aluno desbloqueia o terminal de invasão e seleciona um colega no ranking público, então ele visualiza as 4 opções de senha do cofre do colega a partir dos metadados públicos do ranking e envia `targetId` público (`pub_...`) sem jamais acessar o `playerId` privado do colega.
- [x] **CA04:** Dado que um aluno saiu voluntariamente da sala (`left == true`) ou foi removido (`kicked == true`), quando tentar gravar uma nova resposta em `/liveRooms/{pin}/answers/{answerId}`, então o Firestore recusa a escrita com `permission-denied`.
- [x] **CA05:** Dado uma sala `crypto_hack` em `QUESTION_ACTIVE`, quando um cliente tenta criar um documento em `/liveRooms/{pin}/hackRequests/{requestId}` sem existir previamente `/liveRooms/{pin}/answers/{attackerId}_{questionId}` (ou com `requestId` divergente de `attackerId + '_' + questionId`), então o Firestore recusa a criação com `permission-denied`.
- [x] **CA06:** Dado que um aluno respondeu **incorretamente** a uma questão no `crypto_hack` ou já consumiu a recompensa daquela `(attackerId, questionId)`, quando enviar manualmente um `hackRequest` para essa questão, então o host descarta e remove a solicitação sem somar pontos, ativar escudo ou transferir saldo.
- [x] **CA07:** Dado uma sala `live_sync` com pergunta aberta (`QUESTION_ACTIVE`), quando os alunos enviam respostas, então o contador `respondidas / total` e a distribuição na tela do professor atualizam instantaneamente em memória com `0` escritas intermediárias no documento `/liveRooms/{pin}`, persistindo `distribution` e `answeredCount` apenas ao revelar a resposta (`REVEAL_ANSWER`).
- [x] **CA08:** Dado múltiplos ingressos seguidos no Lobby ou atualizações seguidas de pontuação em `self_paced`, quando `createLatestWriter` sincroniza `playerCount`, `rankings` ou `teamStandings` em `/liveRooms/{pin}`, então escritas consecutivas na mesma chave respeitam o intervalo mínimo configurado (`minIntervalMs`) coalescendo apenas o estado mais recente.

## O que a atividade não inclui

- Migração das chaves `/aiKeys` para proxy server-side: motivo: depende de infraestrutura backend (Cloud Functions / Cloud Run / Worker) fora do plano Spark Free atual e será especificada em SDD própria de Fase 2.
- Limpeza automática via Cloud Scheduler / TTL de subcoleções de salas abandonadas: motivo: exige políticas server-side do plano Blaze; a limpeza pelo professor ao excluir partida já existe.
- Validação de gabarito server-side sem aba do professor aberta: motivo: escopo futuro do modo *Tarefa de Casa Assíncrona*.

### Considerado para o futuro (P2)

- Assinatura/validação server-side de respostas e sessões assíncronas quando o backend Fase 2 estiver habilitado.
- Rate-limit por IP/App Check na entrada de salas públicas (`/liveRooms/{pin}/players`) ao ativar Firebase App Check (reCAPTCHA Enterprise / Turnstile).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Manter operação 100% compatível com o plano Firebase Spark Free nesta entrega? | PO | Não | Sim — confirmado pelo PO; deixar SDD da Fase 2 (backend/cotas IA) previamente escrita para a sequência. | 2026-12-29 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Isolamento entre `playerId` privado e `publicPlayerId` no ranking público | unit | CA01, CA02, CA03 | Gerar `playerId`, converter ranking público com `toPublicPlayerRankings` e verificar busca de posição e `passwordOptions` no Crypto Hack | `rankings` público não contém `playerId` original, possui `pub_...` determinístico e preserva `passwordOptions` apenas quando informado |
| CT02 | Elegibilidade e anti-replay de `hackRequests` no host Crypto Hack | unit | CA05, CA06 | Testar `evaluateCryptoHackRequestEligibility` com: sem resposta, resposta errada, resposta certa inédita, replay da mesma `(attackerId, questionId)` e `targetId` público `pub_...` | Apenas a 1ª requisição de uma resposta correta é aprovada e resolve o alvo real; replays e erros retornam `eligible: false` |
| CT03 | Throttle em `createLatestWriter` com `minIntervalMs` | unit | CA08 | Disparar rajada de 5 atualizações em `< 200ms` com `minIntervalMs: 1500` usando fake timers | 1ª escrita sai imediata, intermediárias são coalescidas e apenas o último valor é gravado após `1500ms` |
| CT04 | Progresso local em memória durante `QUESTION_ACTIVE` sem escritas intermediárias | unit | CA07 | Validar `computeLiveQuestionProgress` com múltiplos alunos ativos, respostas duplicadas e alunos removidos/saídos | Contabiliza `distribution` e `answeredCount` exatos em memória sem acionar `updateLiveRoomHostState` |
| CT05 | Regras do Firestore para `answers` após `left == true` e `hackRequests` vinculados a `answers` | integração / unit | CA04, CA05 | Validar `firestore.rules` (inspeção estrutural + `test-firestore-rules.mjs` no emulador se disponível) para bloqueio de aluno que saiu e `hackRequest` sem `answer` prévia | Escritas inválidas recusadas com `permission-denied`; fluxo válido permitido |

## URL Complementar

- Documentação técnica: `docs/specs/02-lousa-viva-spec.md`
- Protótipo / mockup: N/A (correção de segurança e otimização de cota sem alteração de layout visual)
- Discussões relacionadas: Auditoria técnica de brechas e escalabilidade (2026-12-29)
- Referências de design: N/A
- Requisitos originais: `SDD/DONE/2026-12-17_compartilhamento-jogos-qrcode-pin-e-ranking.md` e `SDD/DONE/2026-12-22_modo-blooket-crypto-hack.md`
- Issue / PR relacionado: A preencher ao abrir PR
