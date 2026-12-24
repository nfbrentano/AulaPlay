# [FEAT] Celular do aluno: tela acesa e aviso de conexão

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-24

## Detalhes da Atividade

- **O que precisa ser feito:** Evitar que o celular apague durante a partida e avisar quando a conexão cair.
- **Problema e evidência:** O código não usa a Wake Lock API nem escuta os eventos de conexão do navegador (busca no repositório). Pela leitura do código, se a internet cair, o aluno não recebe aviso. Não foi testado com sala real.
- **Impacto de não fazer:** Aluno perde o tempo da pergunta desbloqueando o celular, ou toca em uma resposta que não chega sem saber.
- **Para quem é destinado:** Aluno que entra por PIN ou QR Code.
- **História de usuário:** Como aluno, quero saber que estou conectado e que minha resposta chegou, para não perder pontos sem perceber.
- **Como saberemos que deu certo:** Tela não apaga em 5 minutos de partida; aviso de queda em até 14s (imediato quando o aparelho perde a rede).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Manter a tela acesa enquanto a partida do aluno estiver ativa, inclusive ao voltar para a aba | P0 | CA01, CA02 |
| RF02 | Faixa "Sem conexão, reconectando" quando offline, que some ao voltar | P0 | CA03 |
| RF03 | Resposta enviada só aparece como registrada após confirmação; se falhar, permitir reenviar | P0 | CA04 |
| RF04 | Campo do PIN aceita só dígitos e recebe foco ao abrir | P1 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Sem suporte à Wake Lock, o jogo funciona como hoje, sem erro | P0 | CA06 |
| RNF02 | Aviso anunciado por leitor de tela e legível nos dois temas | P0 | CA03 |

### Dependências técnicas

- `StudentControllerClient.tsx`, `StudentPinEntryClient.tsx`, `lib/live-room-firestore.ts`, `lib/screen-wake-lock.ts`, `lib/connection-status.ts`
- Uma sala de teste (emulador do Firestore) para validar

### Recursos necessários

- Dois celulares (Android e iPhone) para o teste manual

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um aluno em partida, quando fica sem tocar na tela, então ela continua acesa.
- [x] **CA02:** Dado que o aluno troca de app e volta, quando a partida segue, então a tela volta a ficar acesa.
- [x] **CA03:** Dado que a internet cai, quando passam até 14s, então aparece o aviso, que some quando a conexão volta.
- [x] **CA04:** Dado que o envio da resposta falha, quando o aluno olha a tela, então vê que não foi registrada e pode tentar de novo.
- [x] **CA05:** Dado a tela do PIN, quando digito letras, então elas são ignoradas.
- [x] **CA06:** Dado um navegador sem Wake Lock, quando o aluno joga, então não há erro na tela nem no console.

### Situação em 2026-12-23

- **CA01 e CA02:** cobertos por teste automatizado e confirmados em celular real pela prévia do PR 12 (a tela ficou acesa).
- **CA03:** quando o aparelho perde a rede, o aviso é imediato. Com Wi-Fi ligado e sem internet, depende de um pedido ao site a cada 10 s, com limite de 4 s: pode levar até 14 s. O prazo original era 5 s; os 14 s foram aceitos em 2026-12-24 (D02). Validado por teste automatizado e em sala local; o modo avião em celular real não foi registrado.
- **CA04:** validado em sala local (emulador), com servidor congelado e com resposta que chegou depois do gabarito. Antes, essa resposta aparecia como enviada.
- **Testes:** `src/__tests__/student-connection.test.ts`.

## O que a atividade não inclui

- Instalar como app: motivo: o aluno entra uma vez por aula
- Jogar offline: motivo: a sala é em tempo real
- Vibração ao responder: motivo: o Safari do iPhone não suporta

### Considerado para o futuro (P2)

- Contador de "quantos já responderam" na tela do aluno

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Os alunos usam mais Android ou iPhone? | PO | Não |  |  |
| D02 | Com Wi-Fi sem internet, aceitar até 14 s (cerca de 9 mil pedidos pequenos por aula de 30 alunos e 50 min) ou consultar mais vezes para chegar a 5 s? | PO | Não | Aceitar até 14 s | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Tela acesa | manual | CA01, CA02 | Jogar 5 minutos e alternar apps | Tela não apaga |
| CT02 | Queda de rede | manual | CA03 | Ligar modo avião | Aviso aparece e some |
| CT03 | Falha no envio | integração | CA04 | Simular erro no envio | Opção de reenviar |
| CT04 | PIN | unit | CA05 | Digitar "12ab" | "12" |
| CT05 | Sem suporte | unit | CA06 | Sem `navigator.wakeLock` | Sem erro |

## URL Complementar

- **Documentação técnica:** `apps/lousa-viva/src/components/StudentControllerClient.tsx`
- **Protótipo / mockup:** N/A
- **Discussões relacionadas:** Revisão de UI/UX no navegador local em 2026-12-23
- **Referências de design:** N/A
- **Requisitos originais:** Pedido de sugestões de melhoria de UI/UX
- **Issue / PR relacionado:** N/A até abrir o PR
