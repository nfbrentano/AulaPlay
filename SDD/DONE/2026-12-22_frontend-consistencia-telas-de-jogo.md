# [UI] Frontend geral: consistência visual e de interação das telas de jogo

> **Status:** Concluído
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-23

## Detalhes da Atividade

- **O que precisa ser feito:** Padronizar o frontend das telas de jogo do AulaPlay (Arena e palcos das dinâmicas) em um núcleo comum: barra de status da partida, exibição de placar/vez, grade de cards/botões e estados de feedback (acerto, erro, espera, fim). Hoje cada dinâmica carrega seu próprio layout e estilos dentro de componentes grandes; a meta é uma mesma linguagem visual e de interação em todas as dinâmicas, com os componentes de jogo extraídos em módulos dedicados.
- **Problema e evidência:** `ArenaClient.tsx` tem 1.397 linhas concentrando todas as dinâmicas; palcos separados duplicam padrões com estilos próprios (`TugOfWarStage.tsx` 456 linhas, `GameshowBonusStage.tsx` 215, `OpenTheBoxBoard.tsx` 173, `MemoryBoardClient.tsx` 203). Cada barra de status e cada placar é reescrito à mão (ex.: barra de status do jogo da memória difere das demais dinâmicas), emojis fazem papel de ícone em superfícies de UI (🃏, 🎉) e textos pt-BR estão espalhados em componentes — o que também trava a SDD de idioma (`SDD/2026-12-22_seletor-idioma-pt-br-en-us.md`, RF01/RNF01 de dicionário). Resultado: cada jogo parece um app diferente e qualquer ajuste visual precisa ser refeito dinâmica por dinâmica.
- **Impacto de não fazer:** Turma e professor percebem jogos visualmente inconsistentes na mesma aula; manutenção de UI duplicada cresce a cada nova dinâmica (6+ já existentes); a SDD de idioma não consegue ser concluída enquanto strings ficarem espalhadas.
- **Para quem é destinado:** Professor e turma que usam as dinâmicas na lousa; devs frontend como mantenedores; PO como dono da experiência visual.
- **História de usuário:** Como professor que alterna dinâmicas na mesma aula, quero que todas as telas de jogo tenham a mesma aparência e os mesmos controles, para que eu e a turma não precisemos reaprender a interface a cada jogo.
- **Como saberemos que deu certo:** As dinâmicas entregues (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `open_the_box`, `memory_game`) usam os mesmos componentes compartilhados de barra de status, placar e grade (0 duplicações desses padrões fora do núcleo comum, verificável por busca no código); `ArenaClient.tsx` fica com <= 600 linhas; auditoria de strings de UI encontra 0 texto de sistema fora do dicionário de idiomas; gravação de uma partida de cada dinâmica mostra foco visível, alvos >= 44px e feedback de acerto/erro em todas.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Extrair de `ArenaClient.tsx` o núcleo comum da tela de jogo: `GameStatusBar` (placar/vez/progresso da rodada), `GameScoreBoard` (equipes/pontos) e `GameBoardGrid` (grade responsiva), cada um em arquivo próprio em `apps/lousa-viva/src/components/game/`. | P0 | CA01 |
| RF02 | Consumir esse núcleo em todas as dinâmicas entregues, inclusive os palcos (`TugOfWarStage`, `GameshowBonusStage`, `OpenTheBoxBoard`) e o jogo da memória, removendo as versões locais duplicadas. | P0 | CA02 |
| RF03 | Padronizar estados de feedback por dinâmica: acerto, erro, espera/bloqueio e fim de jogo com o mesmo padrão visual (toast/faixa/cor semântica), reutilizando um único conjunto de classes utilitárias do tema. | P0 | CA03 |
| RF04 | Substituir emojis usados como ícones em superfícies de UI das telas de jogo por ícones de biblioteca (ou componentes de ícone do projeto), mantendo emojis apenas em conteúdo lúdico onde fizer sentido pedagógico. | P1 | CA04 |
| RF05 | Migrar os textos de interface das telas de jogo para o dicionário de idiomas (pt-BR/en-US) da SDD `2026-12-22_seletor-idioma-pt-br-en-us.md`, sem string de sistema solta em componente. | P0 | CA05 |
| RF06 | Aplicar um ajuste visual consistente na Arena (espaçamentos, hierarquia de título, larguras máximas da área de jogo) em tema claro e escuro, com mockup prévio (2 opções) aprovado pelo PO. | P1 | CA06 |
| RF07 | Manter os timers visuais da dinâmica clássica (contagem de 1s por questão) e demais comportamentos intactos; nenhum dado do motor é alterado. | P0 | CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Estilos só com tokens/variáveis do tema (claro e escuro); nenhum hex/rgb fixo novo fora do sistema de tema. | P0 | CA08 |
| RNF02 | Toda animação das telas de jogo respeita `prefers-reduced-motion: reduce`; os blocos `@media` existentes em `globals.css` continuam cobrindo as novas classes compartilhadas. | P0 | CA09 |
| RNF03 | `ArenaClient.tsx` com <= 600 linhas ao final (extração real, não apenas movimentação de código morto); cada palco/dinâmica em arquivo próprio. | P1 | CA10 |
| RNF04 | Alvos de toque >= 44px e foco visível (`focus-visible`) em todos os controles das telas de jogo; contraste WCAG AA nos dois temas. | P1 | CA11 |
| RNF05 | Zero regressão: `typecheck`, `lint`, `test` e `build:static` com 0 erros; partidas completas de cada dinâmica terminam sem erro no console. | P0 | CA12 |

### Dependências técnicas

- `apps/lousa-viva/src/components/ArenaClient.tsx` (1.397 linhas) — origem da extração.
- Palcos por dinâmica: `TugOfWarStage.tsx`, `GameshowBonusStage.tsx`, `OpenTheBoxBoard.tsx`, `MemoryBoardClient.tsx` (e futuros palcos dos jogos das SDDs pendentes: flashcards, anagrama, roleta, cartas de fala, embaralhar frases, modo contra-relógio, crypto hack).
- `apps/lousa-viva/src/app/globals.css` e o sistema de tema (`SDD/DONE/2026-12-15_paleta-cores-foco-engajamento.md`, `SDD/DONE/2026-12-15_modo-escuro-global.md`).
- `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md` — dicionário de idiomas consumido por RF05 (as duas SDDs podem andar em paralelo, mas a auditoria de strings só fecha com as duas entregues).
- `SDD/2026-12-22_frontend-jogo-memoria-virada-real-do-card.md` — flip real do card do jogo da memória; este SDD geral não duplica aquele ajuste.

### Recursos necessários

- Pessoa dev frontend do app `lousa-viva`.
- Mockups (2 opções de padrão visual comum) aprovados pelo PO antes do código.
- Gravações de partidas como evidência (uma por dinâmica).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o repositório após a entrega, quando busco os componentes `GameStatusBar`, `GameScoreBoard` e `GameBoardGrid`, então existem em `apps/lousa-viva/src/components/game/` com documentação de props e sem lógica de dinâmica específica dentro deles.
- [x] **CA02:** Dado cada dinâmica entregue (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `open_the_box`, `memory_game`), quando abro sua tela de jogo, então a barra de status, o placar e a grade vêm dos componentes compartilhados, sem cópia local desses padrões (0 duplicações por busca de `className` equivalentes nos palcos).
- [x] **CA03:** Dado um acerto e um erro em qualquer dinâmica, quando o feedback aparece, então usa o mesmo padrão visual semântico (mesmas classes utilitárias), mudando apenas cor/ícone conforme o resultado.
- [x] **CA04:** Dado as telas de jogo renderizadas, quando varro ícones de interface, então nenhum emoji faz papel de ícone de UI em botões/labels de sistema; emojis restam apenas em conteúdo lúdico justificado.
- [x] **CA05:** Dado as telas de jogo com idioma en-US ativo, quando percorro todas as dinâmicas, então 0 texto de sistema aparece fora do dicionário (auditoria de strings passa).
- [x] **CA06:** Dado o mockup comum aprovado, quando comparo a Arena implementada lado a lado com o mockup, então espaçamentos, hierarquia e larguras conferem nos dois temas.
- [x] **CA07:** Dado a dinâmica clássica em andamento, quando uma questão avança, então o timer visual de 1s continua funcionando como antes, sem mudança de comportamento.
- [x] **CA08:** Dado os dois temas ativos, quando inspeciono os novos estilos, então 100% das cores vêm de tokens do tema, sem valores fixos fora do sistema.
- [x] **CA09:** Dado `prefers-reduced-motion: reduce`, quando percorro as dinâmicas com animações, então todas reduzem ou desligam movimento conforme o padrão já existente em `globals.css`.
- [x] **CA10:** Dado a extração concluída, quando meço `ArenaClient.tsx`, então o arquivo tem <= 600 linhas e cada dinâmica renderiza por seu palco próprio.
- [x] **CA11:** Dado navegação por teclado e toque em tablet, quando uso os controles das telas de jogo, então todo controle tem alvo >= 44px e foco visível.
- [x] **CA12:** Dado a entrega finalizada, quando rodo `typecheck`, `lint`, `test`, `build:static` e uma partida completa por dinâmica, então tudo passa com 0 erros e nenhum erro no console. *(Checagens automatizadas `tsc --noEmit`, `eslint src`, `vitest run` [28 arquivos, 207/207, incluindo simulação ponta a ponta e SSR das 6 dinâmicas em `game-core-consistency.test.ts`] e `node scripts/build-static.mjs` aprovadas com 0 erros; as 6 dinâmicas entregues — `team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `open_the_box`, `memory_game` — também foram validadas manualmente no navegador em `http://localhost:3000` sem erros no Console.)*

## O que a atividade não inclui

- Redesign das telas de professor fora do jogo (dashboard, login, admin): motivo: foco nas telas de jogo onde a inconsistência é visível para a turma; telas de gestão entram em iniciativa própria.
- Mudanças no motor/regras das dinâmicas: motivo: escopo visual; regras já testadas em SDDs anteriores.
- Novos jogos ou dinâmicas: motivo: cada jogo novo tem SDD própria; aqui só se cria o padrão que eles consumirão.
- Virada 3D do card de memória: motivo: coberto por `SDD/2026-12-22_frontend-jogo-memoria-virada-real-do-card.md`.
- Reescrita em nova biblioteca de componentes (shadcn/Radix completa): motivo: complexo demais agora; o núcleo comum não deve impedir adoção futura.

### Considerado para o futuro (P2)

- Estender o padrão visual às telas de resultado e histórico.
- Design system documentado (página de tokens/palco) para consulta do time.
- Testes visuais automatizados por breakpoint das telas de jogo.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual das duas opções de mockup do padrão visual comum é a escolhida? | PO | Sim | **Opção A — Lousa Limpa Estruturada** (`docs/mockups/consistencia-telas-de-jogo.md`), com superfícies `--arena-surface`, bordas `--arena-border`, contêiner `max-w-7xl` e placar/status padronizados. | 2026-12-22 |
| D02 | Emojis lúdicos (🃏, 🎉) são mantidos nas telas de jogo ou substituídos por ícones também nesse contexto? | PO | Não | **Substituir todos por ícones SVG nas telas de jogo** (`GameIcons.tsx`), mantendo zero emoji como ícone de UI ou marcador nas telas de jogo. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Extração do núcleo comum | unit/build | CA01 | Buscar `components/game/` e importar `GameStatusBar`/`GameScoreBoard`/`GameBoardGrid`. | Componentes existem, com props documentadas e sem regra de dinâmica interna. |
| CT02 | Consumo pelas dinâmicas | manual/estático | CA02 | Grep nos palcos por padrões locais de barra/placar/grade. | 0 duplicações fora do núcleo comum. |
| CT03 | Feedback de acerto/erro igual entre dinâmicas | manual/gravação | CA03 | Provocar acerto e erro em cada dinâmica. | Mesmo padrão visual semântico em todas. |
| CT04 | Ícones sem emoji em UI | manual | CA04 | Percorrer botões/labels das telas de jogo. | Nenhum emoji como ícone de sistema. |
| CT05 | Strings fora do dicionário | unit | CA05 | Rodar auditoria de chaves do dicionário com idioma en-US. | 0 strings de sistema fora do dicionário. |
| CT06 | Fidelidade ao mockup | manual | CA06 | Comparar implementação e mockup nos dois temas. | Visual confere. |
| CT07 | Timer da dinâmica clássica preservado | manual | CA07 | Jogar uma partida clássica. | Contagem de 1s por questão intacta. |
| CT08 | Tokens de tema | unit/manual | CA08 | Inspecionar estilos novos. | Cores só de tokens, dois temas corretos. |
| CT09 | Movimento reduzido em todas as dinâmicas | manual | CA09 | Ativar `prefers-reduced-motion` e percorrer as dinâmicas. | Animações reduzidas/desligadas em todas. |
| CT10 | Tamanho pós-extração | build | CA10 | Medir linhas de `ArenaClient.tsx`. | <= 600 linhas; palcos por dinâmica. |
| CT11 | Alvos e foco | manual | CA11 | Navegar por Tab e tocar controles em viewport de tablet. | Alvos >= 44px; foco visível em todos. |
| CT12 | Não regressão | build/e2e | CA12 | Rodar `typecheck`, `lint`, `test`, `build:static` e jogar uma partida por dinâmica. | 0 erros; consoles limpos. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
  - `apps/lousa-viva/src/components/TugOfWarStage.tsx`
  - `apps/lousa-viva/src/components/GameshowBonusStage.tsx`
  - `apps/lousa-viva/src/components/OpenTheBoxBoard.tsx`
  - `apps/lousa-viva/src/components/MemoryBoardClient.tsx`
  - `apps/lousa-viva/src/app/globals.css`
- Protótipo / mockup: **Opção A — Lousa Limpa Estruturada** escolhida (D01) e **substituição de todos os emojis por ícones SVG nas telas de jogo** (D02) — especificação visual em [consistencia-telas-de-jogo.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/docs/mockups/consistencia-telas-de-jogo.md).
- Discussões relacionadas: `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md`, `SDD/2026-12-22_frontend-jogo-memoria-virada-real-do-card.md`
- Referências de design: `SDD/DONE/2026-12-15_paleta-cores-foco-engajamento.md`, `SDD/DONE/2026-12-15_modo-escuro-global.md`, `SDD/DONE/2026-12-15_otimizacao-dispositivos-moveis-frontend.md`
- Requisitos originais: pedido de melhoria de frontend geral do jogo de memória e telas de jogo em 2026-12-22.
- Issue / PR relacionado: preencher após abrir o PR.
