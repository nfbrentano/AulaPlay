# [FEAT] Voltar para o lobby a partir da seleção de opções de jogo

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Garantir um caminho de volta claro e sempre presente em três pontos do fluxo de jogo: (a) na tela do Lobby, dentro da seleção de dinâmicas/opções do jogo, um botão fixo para voltar ao ponto de origem do professor (home/dashboard ou aula), sem depender de parâmetro de URL; (b) na Arena (partida em andamento), um botão "Voltar ao Lobby" que devolve o professor à tela de configuração da mesma sessão, preservando baralho e ajustes; (c) nos painéis de seleção dentro do jogo (escolha de caixas do "Abrir a Caixa", voltar à roleta, rodada bônus do gameshow), a navegação de retorno usa o mesmo padrão visual e nunca leva para fora do fluxo sem confirmação quando há partida em curso.
- **Problema e evidência:** Em `apps/lousa-viva/src/components/ArenaClient.tsx` não existe nenhuma referência a "lobby" (0 ocorrências); a única saída é o link "Voltar ao início" (`href="/"`), renderizado apenas no estado de erro de sessão. Em `apps/lousa-viva/src/components/LobbyClient.tsx`, o botão "Voltar para a Aula" só aparece quando `safeReturnUrl` existe (propriedade opcional preenchida em `app/lobby/[sessionId]/page.tsx` via `returnUrl`); entrando no lobby pelo histórico ou por link direto, o professor fica preso na seleção de dinâmicas sem volta. O rodapé da Arena mistura rótulos de avanço ("Voltar às Caixas (→)", "Voltar à Roleta (→)") com navegação de etapa, sem uma saída do jogo.
- **Impacto de não fazer:** Professor engessado na tela de opções/dinâmicas, precisa do botão voltar do navegador (que perde contexto) ou recarrega o app; começar a dinâmica errada exige terminar a partida ou recarregar a página, atrasando a aula.
- **Para quem é destinado:** Professor autenticado que configura e conduz partidas no AulaPlay.
- **História de usuário:** Como professor na tela de escolha de dinâmica ou dentro da partida, quero um botão claro para voltar ao lobby da sessão ou à home, para corrigir a escolha ou sair do jogo sem perder a aula montada.
- **Como saberemos que deu certo:** Em 100% das telas do fluxo de jogo (Lobby, Arena, Resultados) existe uma ação de retorno visível sem rolar a página; 0 telas do fluxo exigem o botão voltar do navegador para sair; voltar da Arena para o Lobby restaura a mesma sessão com o mesmo baralho e as mesmas equipes (idêntico ao comportamento já existente em `ResultsClient.tsx`, que usa `router.push(/lobby/${sessionId})`); o tempo entre "quero voltar" e estar de volta é <= 2 cliques.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | No cabeçalho do Lobby (`LobbyClient.tsx`), exibir sempre um botão de retorno: usa `safeReturnUrl` quando existir e, quando não existir, cai para a home do professor (dashboard), em vez de simplesmente não renderizar nada. | P0 | CA01 |
| RF02 | Na Arena (`ArenaClient.tsx`), adicionar ação "Voltar ao Lobby" persistente na barra superior da partida, navegando para `/lobby/${sessionId}` e persistindo o estado atual da sessão (mesmo mecanismo offline já usado por `ResultsClient.tsx`), de modo que o professor possa reabrir a partida ou trocar a dinâmica sem remontar nada. | P0 | CA02 |
| RF03 | Ao voltar da Arena com partida em andamento, exibir confirmação prévia informando que a partida fica salva e pode ser retomada; ao confirmar, a sessão volta ao estado de configuração no Lobby. | P0 | CA03 |
| RF04 | Unificar o padrão visual dos botões de retorno/avanço do rodapé da Arena e dos painéis de seleção (caixas, roleta, rodada bônus), usando os componentes compartilhados de barra de status/ação da SDD `2026-12-22_frontend-consistencia-telas-de-jogo.md`; rótulos de etapa ("Voltar às Caixas", "Voltar à Roleta") continuam sendo avanço, nunca saída. | P1 | CA04 |
| RF05 | No Lobby, após voltar de uma partida iniciada, oferecer ação explícita "Continuar partida" ou "Nova partida" conforme o estado salvo da sessão, evitando reinício acidental. | P1 | CA05 |
| RF06 | Histórico/dashboard mantêm funcionando como hoje; nenhum link novo quebra o retorno com `returnUrl` existente. | P0 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Toda ação de retorno é reversível ou com estado salvo: nenhuma saída descarta baralho, equipes ou perguntas revisadas; nenhum dado da sessão é apagado ao voltar. | P0 | CA02, CA03 |
| RNF02 | Navegação client-side (`router.push`), sem recarregar a página e sem perder o tema ativo; funciona offline-first como o restante do app. | P0 | CA07 |
| RNF03 | Alvos de toque >= 44px, foco visível por teclado e rótulos curtos e claros ("Voltar ao Lobby", "Voltar ao Início") nos dois temas. | P1 | CA08 |
| RNF04 | Textos dos novos controles entram no dicionário de idiomas (pt-BR/en-US) da SDD `2026-12-22_seletor-idioma-pt-br-en-us.md`. | P1 | CA09 |
| RNF05 | Zero regressão: `typecheck`, `lint`, `test` e `build:static` com 0 erros; fluxos existentes de início de jogo, resultado e QR/PIN inalterados. | P0 | CA10 |

### Dependências técnicas

- `apps/lousa-viva/src/components/LobbyClient.tsx` — cabeçalho e `safeReturnUrl` opcionais.
- `apps/lousa-viva/src/components/ArenaClient.tsx` — barra superior da partida e rodapé de avanço; navegação via `router`.
- `apps/lousa-viva/src/components/ResultsClient.tsx` — referência do padrão de volta ao lobby (`router.push(/lobby/${sessionId})`).
- `apps/lousa-viva/src/lib/match-storage.ts` (`saveMatchState`/`loadMatchState`) — persistência offline do estado da sessão.
- `apps/lousa-viva/src/app/lobby/[sessionId]/page.tsx` — validação de `returnUrl` e nova URL padrão de retorno.
- Motor `apps/lousa-viva/src/lib/game-engine.ts` — apenas estado de sessão; nenhuma regra de pontuação muda.

### Recursos necessários

- Pessoa dev frontend do app `lousa-viva`.
- Decisão do PO sobre o destino padrão do retorno quando não há `returnUrl` (home/dashboard) e sobre o rótulo exato do botão na Arena (D01/D02).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que abro o Lobby de uma sessão vindo do histórico (sem `returnUrl`), quando a tela carrega, então existe um botão de retorno visível no cabeçalho que me leva à home/dashboard, em vez de nenhuma opção de volta.
- [x] **CA02:** Dado uma partida em andamento na Arena, quando clico em "Voltar ao Lobby", então volto à tela de configuração da mesma sessão com o mesmo baralho, equipes e perguntas revisadas intactos, sem recarregar a página.
- [x] **CA03:** Dado uma partida em andamento, quando clico em "Voltar ao Lobby", então vejo antes uma confirmação informando que a partida fica salva e pode ser retomada; ao confirmar, a volta acontece.
- [x] **CA04:** Dado os painéis de seleção dentro do jogo (caixas, roleta, rodada bônus) e o rodapé da Arena, quando observo os controles, então existe um único padrão visual de retorno/avanço e nenhuma ação rotulada como "voltar" me tira da partida sem confirmação.
- [x] **CA05:** Dado que voltei ao Lobby com uma partida iniciada salva, quando a tela carrega, então vejo ação clara para retomar a partida ou iniciar uma nova, e nenhuma delas reinicia a aula por engano.
- [x] **CA06:** Dado um retorno ao Lobby vindo do dashboard/histórico com `returnUrl`, quando clico no botão de retorno, então sou levado à origem original, como já ocorre hoje.
- [x] **CA07:** Dado a volta do Lobby ou da Arena em tema escuro com estado offline, quando a tela de destino carrega, então ela chega sem recarregamento completo e mantém o tema ativo.
- [x] **CA08:** Dado navegação por teclado e toque em tablet, quando uso os novos botões de retorno, então todos têm alvo >= 44px e foco visível nos dois temas.
- [x] **CA09:** Dado idioma en-US ativo, quando percorro Lobby e Arena, então os rótulos dos novos controles aparecem em inglês via dicionário.
- [x] **CA10:** Dado a entrega finalizada, quando rodo `typecheck`, `lint`, `test`, `build:static` e um fluxo completo (home -> lobby -> partida -> voltar -> retomar -> resultado), então tudo passa com 0 erros e nenhum dado da sessão é perdido.

## O que a atividade não inclui

- Encerrar/abortar partida com descarte de dados: motivo: coberto por `SDD/2026-12-22_sair-do-jogo-no-meio.md`; aqui voltar sempre preserva.
- Sair do jogo pelo aluno (link/PIN): motivo: aquela SDD já trata o lado do aluno.
- Migração de rotas ou mudança de URLs atuais (`/lobby/[sessionId]`, `/play/[sessionId]`, `/results/[sessionId]`): motivo: desnecessário e quebra atalhos existentes.
- Navegação por gesto/botão físico dedicado em lousa: motivo: fora do alcance do app web.

### Considerado para o futuro (P2)

- Breadcrumb resumido (Home -> Aula -> Lobby -> Partida) na barra superior.
- Atalho de teclado fixo (ex.: Esc) para o retorno confirmado da Arena.
- Retomar partida a partir do histórico de sessões.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Quando não há `returnUrl`, o botão do Lobby volta para a home/dashboard ou para a lista de aulas? | PO | Sim | Volta para a Home / Lista de aulas e baralhos (`/`), preservando `safeReturnUrl` quando presente. | 2026-12-22 |
| D02 | O rótulo na Arena é "Voltar ao Lobby" ou "Encerrar e Voltar"? | PO | Não | **"Voltar ao Lobby"** (`"Back to Lobby"` em EN-US). | 2026-12-22 |
| D03 | Tratamento ao voltar para o Lobby com partida em andamento e padronização dos botões (RF04/RF05) | PO | Não | Exibir "Continuar partida" e "Nova partida"; se trocar a dinâmica no Lobby, reiniciar como "Nova partida" ao jogar. Unificar estilo dos botões de retorno/avanço com `min-h-[44px]` e foco visível sem depender da SDD de consistência visual em rascunho. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Lobby sem returnUrl | e2e | CA01 | Abrir lobby de sessão via histórico/URL direta. | Botão de retorno visível; leva à home/dashboard. |
| CT02 | Volta da Arena preserva sessão | e2e | CA02 | Iniciar partida; clicar "Voltar ao Lobby". | Lobby da mesma sessão com baralho/equipes intactos; sem reload completo. |
| CT03 | Confirmação antes de voltar | e2e | CA03 | Clicar "Voltar ao Lobby" com partida em curso. | Confirmação exibida; volta só após confirmar. |
| CT04 | Padrão único de retorno/avanço | manual | CA04 | Percorrer painéis de caixas, roleta e rodada bônus. | Mesmo padrão visual; nenhuma ação de etapa sai da partida sem confirmação. |
| CT05 | Retomar ou nova partida | e2e | CA05 | Voltar ao Lobby com partida salva; retomar. | Partida retomada do ponto salvo; opção de nova partida distinta. |
| CT06 | Retorno com returnUrl preservado | e2e | CA06 | Entrar no lobby vindo do dashboard com `returnUrl`; voltar. | Destino original, como hoje. |
| CT07 | Tema e navegação client-side | manual | CA07 | Repetir CT02/CT01 com tema escuro e rede offline. | Sem recarregamento; tema mantido. |
| CT08 | Acessibilidade dos botões | manual | CA08 | Navegar por Tab e tocar em tablet. | Alvos >= 44px; foco visível nos dois temas. |
| CT09 | Rótulos em en-US | e2e | CA09 | Idioma en-US ativo; percorrer Lobby e Arena. | Rótulos novos em inglês via dicionário. |
| CT10 | Não regressão e fluxo ponta a ponta | build/e2e | CA10 | Rodar `typecheck`, `lint`, `test`, `build:static` e o fluxo completo. | 0 erros; sessão íntegra ao final. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
  - `apps/lousa-viva/src/components/ResultsClient.tsx`
  - `apps/lousa-viva/src/app/lobby/[sessionId]/page.tsx`
  - `apps/lousa-viva/src/lib/match-storage.ts`
- Protótipo / mockup: N/A — reutiliza o padrão visual de botões existentes; se a SDD de consistência visual estiver entregue, usa seus componentes compartilhados.
- Discussões relacionadas: `SDD/2026-12-22_sair-do-jogo-no-meio.md`, `SDD/2026-12-22_frontend-consistencia-telas-de-jogo.md`, `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md`
- Referências de design: `SDD/DONE/2026-12-14_melhorias-interacao-touch-e-mouse.md`, `SDD/DONE/2026-12-15_otimizacao-dispositivos-moveis-frontend.md`
- Requisitos originais: pedido de 2026-12-22 — poder voltar para o lobby/home a partir da seleção de opções de jogo.
- Issue / PR relacionado: preencher após abrir o PR.
