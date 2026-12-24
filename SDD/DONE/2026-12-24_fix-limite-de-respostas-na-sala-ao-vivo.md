# [FIX] Sala por QR Code perde respostas e soma pontos de novo ao recarregar

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-24

## Detalhes da Atividade

- **O que precisa ser feito:** Fazer a tela do professor considerar todas as respostas da sala, na correção, no ranking e no relatório, sem corte silencioso, sem perder respostas simultâneas e sem contar a mesma resposta de novo quando a página é recarregada.
- **Problema e evidência:**
  - `subscribeToLiveRoomAnswers` (`apps/lousa-viva/src/lib/live-room-firestore.ts`) lê a coleção de respostas com `limit(500)`. O limite vale para a sala inteira, não por pergunta, e as regras do Firestore também só permitem listar até 500.
  - Uma turma de 35 alunos com 15 perguntas gera 525 respostas. Com 30 alunos, o limite é passado na 17ª pergunta.
  - Sem ordenação definida, o Firestore ordena pelo ID, que começa com o código do aluno (`{playerId}_{questionId}`). O corte atinge sempre os alunos que ficam no fim dessa ordem.
  - No ritmo do professor, a resposta cortada é tratada como não enviada: 0 ponto e sequência zerada (`handleRevealCurrent`). No ritmo do aluno, ela não é corrigida.
  - O relatório final (`buildLiveRoomSummary`) usa a mesma lista incompleta e alimenta Histórico, Dashboard e quiz de reforço.
  - **Pontos somados de novo:** no ritmo do aluno, a lista do que já foi corrigido fica só na memória da página (`gradedSelfPacedIdsRef`, em `QrLiveArenaClient.tsx`). Ao recarregar, ela volta vazia, e todas as respostas são corrigidas outra vez sobre os pontos já salvos do aluno. No Crypto Hack, o saldo não muda, mas os totais de acertos e de respostas crescem.
  - **Respostas simultâneas perdidas:** no ritmo do aluno, a correção grava um aluno por vez, a partir dos pontos que a tela tinha quando começou. Se chegam respostas antes de ela terminar, outra correção começa com pontos desatualizados e grava por cima. Acontece mesmo abaixo de 500 respostas.
  - **Reproduzidos em 2026-12-24** no emulador, com o código atual, as regras reais e alunos simulados que acertavam tudo:

    | Teste | Respostas aceitas | Contadas nos alunos |
    |---|---|---|
    | Ritmo do professor, 35 alunos × 15 perguntas | 525 | 523 (relatório: 500) |
    | Ritmo do aluno, 35 × 15, cada um no seu tempo | 525 | 524 |
    | Ritmo do aluno, 5 × 4, após uma recarga | 20 | 40 (5.560 → 12.120 pontos por aluno) |
    | Crypto Hack, 5 × 4, após uma recarga | 20 | 40 (saldo inalterado, sem prêmios nem ataques no teste) |
    | Ritmo do aluno, 35 × 8, todos ao mesmo tempo a cada 2,5 s | 280 | 224 |
    | Ritmo do aluno, 35 × 8, cada um no seu tempo | 280 | 280 |
- **Impacto de não fazer:** Alunos que acertaram ficam sem pontos, ou com pontos a mais depois de uma recarga, e o professor decide o que revisar com base em taxas de acerto erradas. Nada na tela avisa.
- **Para quem é destinado:** Professor que aplica jogos por QR Code em turmas grandes ou com muitas perguntas, e os alunos dessas turmas.
- **História de usuário:** Como professor, quero que todas as respostas da turma sejam contadas, para confiar no ranking e no relatório.
- **Como saberemos que deu certo:** Em uma sala com 60 alunos e 30 perguntas, as 1.800 respostas aceitas aparecem na correção e no relatório: 0 respostas perdidas. Recarregar a página do professor não muda nenhum ponto.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Toda resposta aceita pelo servidor é considerada na correção, qualquer que seja o total da sala | P0 | CA01, CA02, CA03 |
| RF02 | A contagem de respostas e a distribuição por alternativa da pergunta atual incluem todos os alunos ativos | P0 | CA01 |
| RF03 | O relatório final, o Histórico e o quiz de reforço usam todas as respostas | P0 | CA04 |
| RF04 | Cada resposta é corrigida uma única vez, mesmo que chegue por mais de uma leitura | P0 | CA05 |
| RF05 | Se a leitura das respostas falhar, o professor é avisado, e a partida não é encerrada com relatório incompleto sem a confirmação dele | P0 | CA06, CA07 |
| RF06 | No ritmo do aluno e no Crypto Hack, recarregar ou reabrir a página do professor não altera pontos, acertos, total de respostas, sequência nem tempo médio do que já foi corrigido. O que chegou enquanto a página estava fechada é corrigido uma vez | P0 | CA12, CA13, CA14 |
| RF07 | No ritmo do aluno e no Crypto Hack, respostas simultâneas de vários alunos são todas contadas | P0 | CA15 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Suportar ao menos 60 alunos e 30 perguntas (1.800 respostas) por sala | P0 | CA01, CA04 |
| RNF02 | Sem interrupção de rede ou recarga da página, cada resposta gera no máximo uma leitura cobrada durante a partida, mais uma na conferência final, se ela for necessária | P0 | CA08 |
| RNF03 | Nenhuma consulta sem limite: as regras continuam exigindo no máximo 500 por página, só para o dono da sala | P0 | CA09 |
| RNF04 | Com 1.800 respostas na sala, uma resposta nova aparece na contagem em até 2 s em rede estável | P1 | CA10 |
| RNF05 | Sem migração de dados e sem mudança no celular do aluno | P0 | CA11 |
| RNF06 | Textos novos em pt-BR e en-US | P0 | CA06, CA07 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/live-room-firestore.ts` (`subscribeToLiveRoomAnswers`, `buildLiveRoomSummary`)
- `apps/lousa-viva/src/components/QrLiveArenaClient.tsx` (contagem, correção nos dois ritmos e encerramento)
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` e `en-us.ts`
- `firestore.rules`: sem mudança. A leitura em páginas de até 500 já era permitida, o que foi confirmado no emulador
- **Solução adotada na leitura** (`live-room-answer-feed.ts`): páginas de até 500, ordenadas por `submittedAt` e ID. A próxima abre quando a atual enche, e a página cheia deixa de ser escutada 5 s depois. Mantê-las abertas deixava a sala cheia muito lenta no emulador. Ao encerrar, a tela lê do servidor as respostas recentes (ou todas, se estava sem conexão) e confere de novo depois de fechar a sala
- **Solução adotada na correção** (`live-room-grading.ts`): os totais de cada aluno são recalculados a partir de todas as respostas dele, em vez de somados sobre o valor salvo. Cada aluno tem no máximo uma gravação em andamento, e só o total mais recente é enviado depois (`latest-writer.ts`). No Crypto Hack, o saldo continua fora desse recálculo, porque também depende dos ataques e prêmios
- **Conflito possível:** o PR #12, ainda aberto, também altera `live-room-firestore.ts`

### Recursos necessários

- Emulador do Firestore, para simular salas grandes sem consumir a cota de produção
- Script que gere alunos e respostas de teste no emulador

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado uma sala no ritmo do professor com 60 alunos, quando todos respondem à 30ª pergunta, então a tela mostra 60 respostas e a distribuição soma 60.
- [x] **CA02:** Dado a mesma sala, quando o gabarito da 30ª pergunta é revelado, então todos os que acertaram recebem pontos e ninguém que respondeu perde a sequência por falta de leitura.
- [x] **CA03:** Dado uma sala no ritmo do aluno, ou de Crypto Hack com perguntas repetidas em novas rodadas, quando o total passa de 500 respostas, então as seguintes continuam sendo corrigidas.
- [x] **CA04:** Dado uma partida com 1.800 respostas, quando ela é encerrada, então a soma das respostas do relatório é 1.800 e a taxa de cada pergunta confere com as respostas gravadas.
- [x] **CA05:** Dado que uma resposta aparece em duas leituras, quando a correção roda, então os pontos são somados uma única vez.
- [x] **CA06:** Dado que a leitura das respostas falha durante a partida, quando isso acontece, então o professor vê um aviso, e a leitura é retomada sem recarregar a página quando a conexão volta.
- [x] **CA07:** Dado que ainda faltam respostas, quando o professor encerra a partida, então ele é informado e escolhe entre tentar de novo e encerrar assim mesmo.
- [x] **CA08:** Dado uma partida sem interrupções com 1.800 respostas, quando ela termina, então a tela do professor fez no máximo 3.600 leituras de documentos de resposta.
- [x] **CA09:** Dado as regras do Firestore, quando alguém que não é o dono tenta listar respostas, ou o dono pede mais de 500 de uma vez, então o acesso é negado.
- [x] **CA10:** Dado uma sala com 1.800 respostas em rede estável, quando chega uma nova, então a contagem é atualizada em até 2 s.
- [ ] **CA11** (falta testar uma sala aberta antes da atualização)**:** Dado uma sala com menos de 500 respostas, ou aberta antes da atualização, quando a partida segue, então pontos, ranking e relatório funcionam como antes.
- [x] **CA12:** Dado uma sala no ritmo do aluno com respostas já corrigidas, quando o professor recarrega a página três vezes, então pontos, acertos, total de respostas, sequência, tempo médio e ranking continuam iguais.
- [x] **CA13:** Dado que a página do professor estava fechada, quando alunos respondem e ela é reaberta, então só as respostas novas são acrescentadas, uma única vez.
- [x] **CA14:** Dado uma sala de Crypto Hack, quando o professor recarrega a página, então acertos e total de respostas não aumentam, e o saldo de cada aluno não muda.
- [x] **CA15:** Dado uma sala no ritmo do aluno com 35 alunos, quando todos respondem ao mesmo tempo a cada 2,5 s, em 8 perguntas, então as 280 respostas são contadas e todos ficam com os pontos corretos.

## O que a atividade não inclui

- Corrigir relatórios de partidas já encerradas: motivo: o histórico guarda só o resumo, e recalcular exigiria uma iniciativa própria
- Mudar o cálculo dos pontos: motivo: a regra está certa, o problema é a leitura
- Limitar quantos alunos entram na sala: motivo: é decisão de produto separada. A leitura de participantes tem limite próprio, de 200
- Apagar as respostas ao fechar a sala: motivo: não causa este defeito

### Considerado para o futuro (P2)

- Correção no servidor, sem depender da tela do professor aberta (necessária para a tarefa de casa)
- Limpeza dos dados de salas encerradas

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | A meta de 60 alunos e 30 perguntas por sala atende às turmas reais? A proposta é sim; 60 é o padrão que já existe no contrato da sala | PO | Não | | |
| D02 | Ao recarregar a página no ritmo do aluno, a tela perde a lista do que já corrigiu e pode somar os pontos de novo. Corrigir aqui ou em um SDD próprio? A proposta é incluir aqui, se a reprodução confirmar, porque mexe na mesma correção | PO | Sim | Sim, incluir aqui (RF06) | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Reproduzir o defeito antes de corrigir | integração | CA01, CA02 | No emulador, com o código atual, 35 alunos respondem 15 perguntas | A sala perde respostas a partir da 501ª, o que confirma o defeito |
| CT02 | Sala no ritmo do professor | integração | CA01, CA02 | 60 alunos respondem 30 perguntas | 60 respostas contadas em cada pergunta e pontos corretos |
| CT03 | Ritmo do aluno e Crypto Hack | integração | CA03 | Passar de 500 respostas em cada modo, com repetição de rodadas no Crypto Hack | Todas corrigidas |
| CT04 | Relatório completo | unit + integração | CA04 | Gerar 1.800 respostas com acertos conhecidos e encerrar | Total e taxas iguais aos esperados |
| CT05 | Limites da página | unit | CA03, CA05 | Testar 499, 500, 501, 1.000 e 1.001 respostas, inclusive com o mesmo horário | Nenhuma perdida nem repetida |
| CT06 | Queda durante a partida | manual | CA06 | Desligar a rede do professor, enviar respostas e religar | Aviso exibido e respostas recuperadas |
| CT07 | Encerrar com respostas faltando | unit + manual | CA07 | Simular diferença entre o total da sala e o recebido | Professor escolhe entre tentar de novo e encerrar |
| CT08 | Quantidade de leituras | integração | CA08 | Contar os documentos recebidos em uma partida de 1.800 respostas | No máximo 3.600 |
| CT09 | Regras do Firestore | integração | CA09 | Listar como dono, outro professor e aluno, com limites de 500 e 501 | Só o dono, com até 500, é aceito |
| CT10 | Tempo de atualização | manual | CA10 | Enviar uma resposta em sala com 1.800 e medir | Contagem atualizada em até 2 s |
| CT11 | Sala pequena e sala já aberta | integração | CA11 | Jogar com 5 alunos, e abrir com o código novo uma sala criada pelo antigo | Mesmo comportamento de antes |
| CT12 | Reproduzir a soma repetida antes de corrigir | integração | CA12 | No emulador, com o código atual, responder no ritmo do aluno, anotar os pontos e recarregar a página do professor | Os pontos aumentam, o que confirma o defeito. Se não aumentarem, rever RF06 com o PO |
| CT13 | Recarregar a página | unit + integração | CA12 | Repetir a correção das mesmas respostas três vezes, com acertos, erros e sequência | Todos os totais iguais aos da primeira vez |
| CT14 | Respostas com a página fechada | integração | CA13 | Fechar a página, enviar 10 respostas e reabrir | Só as 10 são acrescentadas |
| CT15 | Recarregar no Crypto Hack | integração | CA14 | Recarregar após respostas, prêmios e ataques | Saldo, acertos e total de respostas inalterados |
| CT16 | Respostas simultâneas | integração | CA15 | 35 alunos respondem juntos a 8 perguntas, a cada 2,5 s | 280 respostas contadas e pontos iguais para todos |

### Resultado da validação (2026-12-24)

Emulador do Firestore com as regras reais e o app compilado como em produção. Os pontos de cada aluno foram conferidos com um cálculo separado, feito a partir das respostas gravadas.

| Teste | Respostas aceitas | Contadas nos alunos | Relatório |
|---|---|---|---|
| Ritmo do professor, 60 alunos × 30 perguntas | 1.800 | 1.800 | 1.800 |
| Ritmo do aluno, 60 alunos, sala passando de 1.320 para 1.680 respostas | 1.680 | 1.680 | não encerrada |
| Encerrar com 35 alunos ainda respondendo | 293 | 293 | 293 |
| Respostas simultâneas, 35 × 8 a cada 2,5 s | 280 | 280 | não encerrada |
| Ritmo do aluno, três recargas e 10 respostas com a página fechada | 35 | 35 | não encerrada |
| Crypto Hack, 5 alunos × 112 respostas, com prêmios, ataque e recarga | 560 | 560, com saldo inalterado | não encerrada |
| Encerrar sem conexão e religar a rede | 20 | 20 | 20 |

- **CA08:** com a mesma consulta usada na tela, 1.440 respostas geraram 1.440 leituras. A conferência final relê só os últimos 15 s
- **CA09:** dono com 500, aceito; dono com 501 ou sem limite, outro professor e aluno, negados
- **CA10:** uma resposta nova em sala com 1.740 apareceu em até 1,5 s no emulador
- **Não testado:** Firebase de produção, queda de rede real (foi simulada no navegador) e uma sala criada pela versão anterior e aberta pela nova. O formato dos dados não mudou
- **Limitação conhecida:** se a sala tem mais de um jogo e o professor a reabre em outro computador, o gabarito dos jogos extras não é recuperado. Isso já acontecia. Agora, os pontos salvos de quem respondeu a esses jogos ficam como estão, em vez de serem recalculados pela metade

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/lib/live-room-firestore.ts`, `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`, `firestore.rules`
- Protótipo / mockup: N/A: não há tela nova, só avisos
- Discussões relacionadas: `SDD/DONE/2026-12-17_compartilhamento-jogos-qrcode-pin-e-ranking.md`, `SDD/DONE/2026-12-22_modo-blooket-crypto-hack.md`
- Referências de design: N/A: usa os avisos que já existem na sala
- Requisitos originais: levantamento de features e priorização do PO em 2026-12-24
- Issue / PR relacionado: a preencher após abrir o PR. Relacionado: PR #12
