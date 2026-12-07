# [FEAT] Modo QR Code Ao Vivo (Salas Efêmeras, Controlador Mobile e LGPD)

> **Status:** Concluído
> **Autor:** Equipe Stacy Add-ons · **Revisor:** A definir · **Criada em:** 2026-11-25 · **Atualizada em:** 2026-11-26

## Detalhes da Atividade

- **O que precisa ser feito:** Implementar o **Modo QR Code Ao Vivo** como alternativa opt-in no Lobby — composto por um servidor de salas em tempo real efêmeras por PIN de 6 dígitos (`apps/lousa-realtime` via PartyKit / WebSocket), integração com o Lobby/Arena do professor (exibição de QR Code, lista de participantes e gráfico de respostas ao vivo) e o controlador web mobile ultraleve para alunos (`/j` e `/j/[pin]`) sem login, com apelidos seguros automáticos (LGPD) e reconexão transparente.
- **Problema e evidência:** Em turmas de Ensino Médio, laboratórios de informática ou escolas com tablets/Chromebooks (BYOD), permitir que cada aluno responda pelo próprio dispositivo multiplica o engajamento e gera diagnóstico individualizado da turma. Contudo, soluções tradicionais exigem instalação de app, cadastro ou sofrem com alunos inserindo nomes impróprios na lousa e desconexões no Wi-Fi escolar.
- **Impacto de não fazer:** O Lousa Viva ficaria limitado apenas à interação mediada pelo professor na lousa, perdendo o apelo de gamificação ao vivo para laboratórios, Ensino Médio e escolas particulares B2B.
- **Para quem é destinado:** Professores em salas com dispositivos disponíveis e alunos participando via celular, tablet ou Chromebook.
- **História de usuário:** Como aluno em sala de aula, quero escanear o QR Code da lousa e responder às perguntas no meu navegador sem criar conta nem instalar aplicativo, para participar do jogo ao vivo mesmo se o Wi-Fi oscilar.
- **Como saberemos que deu certo:** `50` dispositivos conectados simultaneamente em uma mesma sala respondendo em rajada com latência P95 `< 300ms` e `0` quedas de sala; bundle da rota `/j/[pin]` menor que `100 KB` gzip; `0` dados pessoais identificáveis (PII) coletados ou armazenados.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Ao selecionar **Modo QR Code Ao Vivo** no Lobby, provisionar uma sala efêmera no servidor realtime retornando um PIN numérico único de `6` dígitos e renderizar QR Code em alta resolução apontando para `{APP_URL}/j/{pin}` + lista de participantes entrando ao vivo. | P0 | CA01 |
| RF02 | Implementar página de entrada `/j` (digitar PIN de 6 dígitos) e controlador mobile `/j/[pin]` sem login, permitindo escolher equipe (quando em modo Equipes via QR) ou entrar individualmente com **Apelido Seguro Automático** (ex.: *"Coruja Criativa"*, *"Tigre Veloz"*). | P0 | CA02, CA03 |
| RF03 | Habilitar por padrão no Lobby o toggle **"Apelidos Seguros Automáticos"** (LGPD e moderação em sala). Quando desativado pelo professor, aplicar filtro de palavras impróprias e permitir ao professor remover qualquer participante em 1 clique no Lobby. | P0 | CA03, CA04 |
| RF04 | Sincronizar em tempo real a máquina de estados entre Arena (host) e todos os dispositivos dos alunos via WebSocket: envio de questão (sem expor `correctOptionId` no payload do aluno!), envio único de resposta por aluno por questão, contador de respostas na lousa e revelação sincronizada com feedback individual no celular. | P0 | CA05, CA06 |
| RF05 | Implementar pontuação com bônus de velocidade e sequência (*streak*) calculada exclusivamente no servidor realtime (nunca confiar em timestamps ou pontos vindos do cliente) e atualização do Top 5 na Arena entre questões. | P0 | CA05, CA07 |
| RF06 | Implementar reconexão automática com *state recovery*: utilizando `playerToken` efêmero em `sessionStorage`, se o aluno perder conexão ou recarregar a aba, reconecta à mesma sala mantendo apelido, pontuação acumulada e estado da questão atual. | P0 | CA08 |
| RF07 | Expirar e destruir automaticamente a sala em memória após `4 horas` de inatividade ou `15 minutos` após o encerramento da partida (`FINISHED`), garantindo não retenção de dados de participantes. | P1 | CA09 |
| RF08 | Permitir opção no Lobby para espelhar ou ocultar o texto das alternativas na tela do aluno (padrão: exibir cor + letra + forma geométrica + texto curto para auxiliar alunos sentados no fundo da sala). | P1 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Suportar no mínimo `50` conexões WebSocket simultâneas por sala com latência de propagação de questão/resposta `< 300ms` (P95) sob rajada simultânea. | P0 | CA10 |
| RNF02 | Rota mobile `/j/[pin]` deve ter First Load JS `< 100 KB` gzipado e botões de resposta com área de toque mínima de `64x64px` em telas de `360px` de largura. | P0 | CA02, CA05 |
| RNF03 | Segurança anti-cola: o servidor realtime **nunca** deve enviar `correctOptionId` para conexões com papel `student` enquanto a questão estiver em `QUESTION_ACTIVE`, e deve bloquear mais de 1 resposta por `playerId` na mesma questão. | P0 | CA06, CA07 |
| RNF04 | Conformidade LGPD escolar: nenhum campo de e-mail, nome completo, CPF ou telefone é coletado; nenhuma lista de apelidos de alunos é enviada para analytics ou webhooks externos. | P0 | CA03, CA09 |

### Dependências técnicas

- `SDD/2026-11-25_lousa-viva-setup-e-contratos.md` (`GameDeck`, contratos do protocolo WebSocket em `packages/contracts`).
- `SDD/2026-11-25_lousa-viva-lobby-e-arena-equipes.md` (Lobby e Arena 16:9 que consomem o estado da sala).
- Runtime realtime escolhido (`PartyKit` / Cloudflare Durable Objects ou equivalente configurado em `apps/lousa-realtime`).

### Recursos necessários

- Dicionário curado em PT-BR para geração de Apelidos Seguros (pelo menos 40 substantivos de animais/ciência × 40 adjetivos positivos = 1.600 combinações) + lista básica de bloqueio de termos impróprios.
- Biblioteca leve de geração de QR Code em SVG (`qrcode`).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor ativa o **Modo QR Code Ao Vivo** no Lobby, quando a sala é criada, então um PIN único de 6 dígitos e o QR Code correspondente são exibidos na tela e o contador de participantes atualiza em tempo real conforme dispositivos entram.
- [x] **CA02:** Dado que um aluno escaneia o QR Code (ou digita o PIN em `/j`), quando acessa `/j/{pin}` em um celular de `360px` de largura sem estar logado, então entra na sala em até 2 toques com bundle inicial `< 100 KB` gzip e visualiza tela de espera aguardando o professor iniciar.
- [x] **CA03:** Dado que o toggle "Apelidos Seguros Automáticos" está ativo (padrão), quando um aluno acessa `/j/{pin}`, então recebe um apelido aleatório seguro (ex.: *"Águia Curiosa"*) sem campo de texto livre; ao tentar entrar com PIN inexistente ou expirado, recebe mensagem clara *"Sala não encontrada ou encerrada"*.
- [x] **CA04:** Dado que o professor desativa "Apelidos Seguros Automáticos", quando um aluno tenta usar termo bloqueado pela lista de moderação o apelido é rejeitado; e quando o professor clica em remover um participante no Lobby, a conexão daquele aluno é desconectada imediatamente exibindo aviso de remoção.
- [x] **CA05:** Dado que o professor inicia a Questão 1 na Arena, quando a questão fica ativa, então todos os celulares conectados exibem instantaneamente os 4 botões de resposta (`>= 64x64px` com cor, letra e forma geométrica), o contador de respostas na lousa sobe a cada envio e ao revelar o gabarito cada aluno recebe feedback individual (correto/incorreto e pontos ganhos).
- [x] **CA06:** Dado que um aluno inspeciona o tráfego WebSocket durante o estado `QUESTION_ACTIVE`, quando verifica todas as mensagens recebidas pelo cliente, então o campo `correctOptionId` **não** está presente em nenhuma mensagem antes do evento `REVEAL_ANSWER`.
- [x] **CA07:** Dado que um aluno tenta enviar 2 respostas para a mesma questão (via duplo clique ou script WebSocket) ou tenta enviar resposta após o tempo expirar no servidor, quando a segunda mensagem chega ao servidor realtime, então é descartada sem alterar a resposta registrada nem duplicar pontos.
- [x] **CA08:** Dado que um aluno conectado perde sinal de rede ou recarrega a página `/j/{pin}` no meio da Questão 3, quando a conexão retorna, então o cliente reconecta automaticamente usando seu `playerToken`, preserva sua pontuação acumulada e sincroniza diretamente com o estado atual da sala.
- [x] **CA09:** Dado que uma sala entra em estado `FINISHED` (ou fica inativa por `4 horas`), quando o prazo de expiração se completa, então o estado em memória da sala é limpo e novas tentativas de conexão com o PIN retornam sala encerrada, sem retenção de apelidos em banco permanente.
- [x] **CA10:** Dado um teste de carga simulando `50` alunos simultâneos entrando pelo mesmo PIN e enviando respostas em uma janela de `1 segundo` durante `5` questões, quando executado, então `100%` das respostas válidas são contabilizadas corretamente com latência P95 `< 300ms` e `0` desconexões inesperadas.

## O que a atividade não inclui

- Modo "Dever de Casa Assíncrono" (link válido por dias para o aluno responder em casa): motivo: considerado para V2 (P2).
- Login de alunos com Google/E-Stacy ou histórico nominal individual de desempenho por aluno: motivo: fora do escopo do MVP e evita fricção + complexidade LGPD em sala.
- Chat livre ou envio de emojis arbitrários entre alunos na lousa: motivo: risco de distração/indisciplina em sala de aula.

### Considerado para o futuro (P2)

- Modo Equipes via QR Code com votação majoritária por equipe (alunos escaneiam o QR, escolhem sua equipe e a resposta mais votada representa a equipe).
- Limite configurável de participantes para eventos escolares/auditórios (`> 200` conexões).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | O servidor realtime será hospedado no PartyKit (Cloudflare) ou Supabase Realtime? | dev | Não | **Resolvido:** PartyKit (`apps/lousa-realtime` com Cloudflare Durable Objects) |
| D02 | Na tela do aluno, deve haver limite máximo de participantes por sala no MVP (ex.: `60` alunos) para prevenir abuso de salas públicas? | dev / PO | Não | Sugerido teto de `60` conexões por sala no MVP |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Criação de sala efêmera e exibição de QR Code/PIN | e2e | CA01 | No Lobby, alternar para "QR Code Ao Vivo" e abrir uma segunda aba simulando aluno entrando no PIN exibido. | PIN de 6 dígitos e QR Code gerados; lista de participantes no Lobby exibe o aluno em `< 500ms`. |
| CT02 | Fluxo mobile sem login e verificação de bundle | e2e / integração | CA02 | Abrir `/j/{pin}` em viewport `360x740` e auditar tamanho do bundle de `/j/[pin]` no build Next.js. | Entra em até 2 toques; First Load JS `< 100 KB` gzip; botões com altura/largura `>= 64px`. |
| CT03 | Apelidos seguros automáticos e PIN inválido | e2e | CA03 | Acessar `/j/{pin}` com toggle padrão ligado e testar `/j/000000` inexistente. | Gera apelido seguro sem input livre; PIN inválido exibe mensagem de sala não encontrada. |
| CT04 | Filtro de moderação e expulsão pelo professor | e2e | CA04 | Desativar apelidos seguros, tentar entrar com palavra da blocklist e depois expulsar um aluno válido pelo Lobby. | Apelido impróprio bloqueado; aluno expulso é desconectado instantaneamente com aviso. |
| CT05 | Rodada sincronizada Host ↔ Aluno + feedback individual | e2e | CA05 | Com 2 alunos conectados (um acertando e outro errando), rodar 1 questão completa até o reveal. | Contador sobe para `2/2`; no reveal, aluno 1 vê acerto + pontos e aluno 2 vê erro + resposta correta. |
| CT06 | Inspeção anti-cola do tráfego WebSocket | integração | CA06 | Conectar cliente WS como `student`, avançar host para `QUESTION_ACTIVE` e inspecionar JSON de todos os frames recebidos. | Nenhuma chave `correctOptionId` ou gabarito aparece antes de `REVEAL_ANSWER`. |
| CT07 | Proteção contra dupla resposta e resposta fora do tempo | unit / integração | CA07 | Enviar 2 mensagens `SUBMIT_ANSWER` para a mesma questão e 1 mensagem após o timer expirar no servidor. | Apenas a 1ª resposta dentro do prazo é aceita; demais são ignoradas sem somar pontos extras. |
| CT08 | Reconexão automática com state recovery | e2e | CA08 | Durante Questão 2, derrubar rede do cliente aluno (`setOffline(true)`), aguardar 3s, restaurar rede e recarregar aba. | Aluno reconecta mantendo mesmo apelido, pontuação anterior e estado sincronizado da Questão 2/3. |
| CT09 | Expiração automática de sala encerrada | integração | CA09 | Finalizar partida com TTL reduzido de teste (ex.: 2s) e tentar reconectar após expiração. | Sala removida da memória e nova conexão rejeitada como encerrada. |
| CT10 | Teste de carga com 50 clientes simultâneos | integração | CA10 | Executar script Node/WebSocket conectando 50 clientes simultâneos enviando respostas em rajada por 5 questões. | `100%` de entregas contabilizadas, latência P95 `< 300ms` e `0` erros no servidor. |

## URL Complementar

- Documentação técnica: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md) (Seções 7.2, 8, 9 e 10)
- Protótipo / mockup: N/A (a anexar junto ao design do controlador mobile).
- Discussões relacionadas: [2026-11-25_lousa-viva-lobby-e-arena-equipes.md](./2026-11-25_lousa-viva-lobby-e-arena-equipes.md)
- Referências de design: Mobile-first `360px`, alvos de toque grandes (`>= 64px`), zero login.
- Requisitos originais: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md)
- Issue / PR relacionado: A criar na sprint 2.
