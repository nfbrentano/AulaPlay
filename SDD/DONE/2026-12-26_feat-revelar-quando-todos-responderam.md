# [FEAT] Encerrar tempo e revelar resposta quando todos os alunos responderem

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-26 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26 na `main` (PR #47, `ec92533`): `live-room.test.ts`, `room-engine.test.ts`, `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Conferência em sala real por QR Code com celulares (`CA01` / `CT03`) ficou diferida para `SDD/2026-12-25_chore-validacao-manual-das-features.md`.
> **Validação:** `tsc --noEmit`, `eslint`, `live-room.test.ts` (9/9) e `room-engine.test.ts` (10/10) passaram localmente; falta CT03 (teste manual em sala por QR Code com celulares reais).

## Detalhes da Atividade

- **O que precisa ser feito:** Em salas ao vivo conduzidas pelo professor (`live_sync` / servidor realtime), encerrar imediatamente o cronômetro e revelar a resposta assim que todos os alunos ativos tiverem respondido à pergunta atual.
- **Problema e evidência:** Hoje, mesmo quando 100% dos alunos conectados já enviaram suas respostas, o cronômetro continua rodando até zerar (ex.: 30s ou 60s) ou até o professor clicar manualmente em revelar resposta. Em `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`, a revelação automática só ocorre quando `remaining <= 0`; em `apps/lousa-realtime/src/room-engine.ts`, `STUDENT_SUBMIT_ANSWER` nunca aciona `revealCurrentQuestion()`.
- **Impacto de não fazer:** A aula fica ociosa esperando o tempo acabar depois que toda a turma já respondeu, reduzindo o ritmo e o engajamento.
- **Para quem é destinado:** Professores e alunos em salas por QR Code no modo sincronizado (`live_sync`).
- **História de usuário:** Como professor, quero que o tempo termine e a resposta seja revelada assim que todos os alunos responderem, para manter a dinâmica fluida sem esperar segundos à toa.
- **Como saberemos que deu certo:** Com todos os alunos ativos respondendo antes do prazo acabar, o cronômetro vai a `0` e a sala passa para `REVEAL_ANSWER` automaticamente uma única vez; nenhum caso de borda (0 alunos, resposta incompleta, modo `self_paced`, Crypto Hack) revela antes da hora; `typecheck`, `lint` e `test` passam.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Na sala por QR Code (Firestore, `live_sync`), quando todos os alunos ativos (`!kicked && !left`, mínimo 1) tiverem resposta para a pergunta atual (`QUESTION_ACTIVE`) e a lista de respostas estiver sincronizada (`answersLive`), zerar o cronômetro e revelar a resposta automaticamente | P0 | CA01, CA02 |
| RF02 | No servidor realtime (`apps/lousa-realtime/src/room-engine.ts`), ao receber resposta (`STUDENT_SUBMIT_ANSWER`), saída (`STUDENT_LEAVE`) ou remoção (`HOST_KICK_PLAYER`), revelar automaticamente se restar ao menos 1 aluno ativo e todos os alunos ativos já tiverem respondido | P0 | CA03, CA04 |
| RF03 | Se o último aluno pendente sair ou for removido na sala por QR Code (`live_sync`) e restar ao menos 1 aluno ativo que já respondeu, encerrar o tempo e revelar automaticamente | P0 | CA04 |
| RF04 | Garantir disparo único por pergunta (usando `autoRevealedQuestionRef` / `busyAction` no cliente Firestore e verificação de `phase === "QUESTION_ACTIVE"` no servidor realtime) | P0 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Não disparar automaticamente com 0 alunos ativos, com `answersLive === false`, no modo `self_paced` nem em `crypto_hack` | P0 | CA02, CA06 |
| RNF02 | Não altera `firestore.rules`, `firestore.indexes.json` nem dinâmicas de lousa sem celular (`game-engine.ts`) | P0 | CA06 |
| RNF03 | Não adiciona chamadas extras ao Firestore quando a pergunta já está em revelação | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/live-room-grading.ts` (função pura `hasAllActivePlayersAnswered`)
- `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`
- `apps/lousa-realtime/src/room-engine.ts`
- `apps/lousa-viva/src/__tests__/live-room.test.ts` (ou novo teste dedicado) e `apps/lousa-realtime/src/__tests__/room-engine.test.ts`

### Recursos necessários

- N/A — alteração coberta por testes unitários locais.

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado uma sala por QR Code em `live_sync` com alunos ativos na fase `QUESTION_ACTIVE`, quando o último aluno ativo responde e `answersLive` é `true`, então `secondsLeft` vai a `0` e `handleRevealCurrent()` revela a resposta automaticamente. *(Implementado em `QrLiveArenaClient.tsx` e helper coberto por teste unitário; falta CT03 em sala real.)*
- [x] **CA02:** Dado uma sala sem alunos ativos, ou ainda aguardando ao menos uma resposta, ou com `answersLive === false`, quando avalio o encerramento automático, então a pergunta permanece ativa.
- [x] **CA03:** Dado uma sala no servidor realtime (`lousa-realtime`) em `QUESTION_ACTIVE`, quando o último aluno ativo envia resposta, então o servidor muda para `REVEAL_ANSWER` e envia `ANSWER_REVEALED` imediatamente.
- [x] **CA04:** Dado uma sala com 2 alunos onde 1 já respondeu, quando o outro sai (`left`/`STUDENT_LEAVE`) ou é removido (`kicked`/`HOST_KICK_PLAYER`), então a pergunta é revelada automaticamente.
- [x] **CA05:** Dado que todos responderam e o disparo automático já ocorreu (ou o professor clicou manualmente em revelar), quando chegam novos renders ou mensagens repetidas, então a revelação acontece uma única vez por pergunta.
- [x] **CA06:** Dado uma sala em modo `self_paced`, Crypto Hack ou dinâmica de lousa sem celular, quando alunos respondem, então nenhum encerramento automático desta regra é disparado.

## O que a atividade não inclui

- Dinâmicas de lousa sem celular (`game-engine.ts`): motivo: equipes respondem na mesma tela e o professor controla o momento de revelar.
- Sala em ritmo próprio (`self_paced`) e `crypto_hack`: motivo: cada aluno avança no próprio ritmo.
- Alterar regras de segurança ou índices do Firestore: motivo: toda a detecção reutiliza os dados já sincronizados na sala.

### Considerado para o futuro (P2)

- Pequeno atraso visual opcional (ex.: 1s) ou aviso sonoro distinto para "todos responderam" caso os professores prefiram uma pausa antes da revelação.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Deve revelar imediatamente ou esperar alguns segundos após o último aluno responder? | PO | Não | Revelar imediatamente conforme solicitado ("podem terminar o tempo e revelar a resposta") | 2026-12-26 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Helper `hasAllActivePlayersAnswered` | unit | CA01, CA02, CA04 | Testar 0 ativos, parcial, todos responderam, respostas de outra pergunta, aluno `kicked`/`left` | Retorna `true` somente quando há >=1 ativo e todos responderam à pergunta atual |
| CT02 | Auto-revelação no `room-engine` | unit | CA03, CA04, CA05 | Submeter resposta do último aluno; testar saída e remoção do último pendente; testar 1 aluno de 2 | Muda para `REVEAL_ANSWER` imediatamente só quando todos ativos responderam |
| CT03 | Sala real por QR Code | manual | CA01, CA05, CA06 | Com 2 celulares em `live_sync`, ambos respondem antes do cronômetro zerar; repetir em `self_paced` | Em `live_sync`, tempo encerra e revela na hora; em `self_paced`, segue independente |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`, `apps/lousa-viva/src/lib/live-room-grading.ts`, `apps/lousa-realtime/src/room-engine.ts`
- Protótipo / mockup: N/A — sem alteração visual nova
- Discussões relacionadas: solicitação do PO em 2026-12-26
- Referências de design: comportamento de revelação ao zerar o cronômetro em `QrLiveArenaClient.tsx`
- Requisitos originais: "se todos alunos já responderam podem terminar o tempo e revelar a resposta"
- Issue / PR relacionado: a preencher após abrir o PR
