# [UI] Frontend do Cabo de Guerra: interface moderna

> **Status:** Concluído (knockout manual dispensado pelo solicitante)
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-23

## Detalhes da Atividade

- **O que precisa ser feito:** Modernizar a interface da dinâmica **Cabo de Guerra** (`TugOfWarStage.tsx` e `TugOfWarDualPanels`): palco maior e com profundidade visual, corda e puxadores redesenhados, placar/tirantes de estado mais legíveis na lousa, feedback de rodada mais expressivo e cores vindas dos tokens de tema. Regras, motor e atalhos de teclado permanecem exatamente como estão.
- **Problema e evidência:** O palco atual é enxuto demais para projeção: o campo da disputa tem apenas `h-16 sm:h-20` (64-80px de altura) e a corda é uma barra fina (`h-2.5`) com um caractere de texto (`●`) fazendo o papel do nó central; os puxadores são figuras de palito com traços SVG básicos (torso/pernas/head em `stroke`). O placar usa chips de `text-[11px]` e o badge de vantagem em `font-mono text-xs` — ilegíveis a distância na lousa. O componente ainda mistura hex fixos (`#10B981`, `#FACC15`, `#0F172A`, `#FFFFFF`) com os tokens `--arena-*` já definidos em `globals.css`, o que quebra a consistência de tema exigida pela SDD geral de frontend. As animações de tração existentes (`tug-pull-left`, `tug-pull-right`, `tug-stumble`) são boas e servem de base, mas não há leitura clara de momentum (quanto falta para o knockout) além de risquinhos de 2px de altura.
- **Impacto de não fazer:** A dinâmica mais competitiva do AulaPlay parece rústica diante de referências de sala (Blooket/Kahoot), perde impacto na projeção e o placar não é lido pela turma de longe.
- **Para quem é destinado:** Professor que projeta o Cabo de Guerra na lousa e turma que acompanha a disputa; devs do app como mantenedores do componente.
- **História de usuário:** Como professor projetando o Cabo de Guerra, quero um palco grande, colorido e com placar legível de longe, para que a turma sinta a disputa e acompanhe o momentum em tempo real.
- **Como saberemos que deu certo:** O palco ocupa >= 20% da altura da viewport na lousa (medido em `dvh`); nenhum rótulo do palco usa fonte menor que 14px (placar >= 20px); 0 hex fixos fora dos tokens em `TugOfWarStage.tsx`; barra de momentum exibe distância exata até o knockout; gravação em vídeo mostra tração, tropeço e knockout com feedback visual claro; mockup aprovado antes do código; `typecheck`, `lint`, `test`, `build:static` com 0 erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Antes de codificar, apresentar 2-3 opções de mockup do palco moderno (disposição, estilo de corda/puxadores, placar) usando os tokens `--arena-*` e o tema claro/escuro; a opção escolhida vira a referência visual registrada nesta SDD. | P0 | CA01 |
| RF02 | Palco ampliado com profundidade: campo da disputa com altura mínima de `20dvh` na lousa (e proporção menor em tablet), territórios das equipes com gradiente suave nas cores de cada time, linha central e marcações reforçadas. | P0 | CA02 |
| RF03 | Corda e puxadores redesenhados: corda com espessura e textura próprias (SVG/CSS, sem caractere `●` como nó), nó/bandeira central destacado e deslocando-se junto ao valor real de `tugOfWar.position`; puxadores com formas mais expressivas que os palitos atuais, coloridos pela cor da equipe. | P0 | CA03 |
| RF04 | Barra de momentum substituindo os risquinhos: régua horizontal segmentada mostrando posição atual, alvo (`targetPulls`) e distância restante até o knockout em ambas as direções, atualizando na mesma transição de 500ms já usada. | P0 | CA04 |
| RF05 | Placar e chips de estado redesenhados para leitura a distância: nomes de equipe com avatar/colorido, contagem de puxões com fonte >= 20px, chips de estado (travado/puxou/vantagem) com fonte >= 14px e área >= 44px de alvo quando clicáveis. | P0 | CA05 |
| RF06 | Feedback de rodada mais expressivo: faixa de resultado (puxão/tempo esgotado/ambas erradas) com animação de entrada curta e destaque da equipe vencedora da rodada; clímax visual no knockout (por exemplo, tremor curto do campo + destaque da equipe campeã). | P1 | CA06 |
| RF07 | Painéis duplos de resposta (`TugOfWarDualPanels`) alinhados ao mesmo padrão visual: botões de alternativa com a paleta `OPTION_PALETTE`, estados (eliminada/correta/escolha errada) com o mesmo tratamento de destaque, dicas de teclado (1-4 / 7-0) preservadas. | P1 | CA07 |
| RF08 | Substituir os hex fixos do componente (`#10B981`, `#FACC15`, `#0F172A`, `#FFFFFF`) por tokens/variáveis de tema ou valores derivados da paleta, mantendo aparência equivalente nos dois temas. | P0 | CA08 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Toda animação nova (momentum, entrada da faixa, clímax) usa apenas `transform`/`opacity`, dura <= 600ms e respeita `prefers-reduced-motion: reduce` (sem movimento, troca instantânea), seguindo o padrão `arena-motion` já existente em `globals.css`. | P0 | CA09 |
| RNF02 | Zero mudança de regras: `TugOfWarState`, ações do motor, alternância de equipes, knockout por `targetPulls` e pontuação permanecem idênticos; somente a camada visual muda. | P0 | CA10 |
| RNF03 | Acessibilidade preservada: rótulos `aria-label` atuais mantidos (corda central, palco, painéis), foco visível por teclado, contraste WCAG AA nos dois temas para textos e chips. | P0 | CA11 |
| RNF04 | Localização preservada: todos os textos continuam vindos de `t.boards.*` (`useLocale`/`formatMessage`); rótulos novos entram no dicionário pt-BR e en-US da SDD de idioma, sem string crua. | P0 | CA12 |
| RNF05 | Compatível com o núcleo visual comum da SDD `2026-12-22_frontend-consistencia-telas-de-jogo.md`: o palco usa os componentes compartilhados de barra/placar quando entregues, sem duplicar padrões. | P1 | CA13 |
| RNF06 | Zero regressão: `typecheck`, `lint`, `test`, `build:static` com 0 erros; partida completa de Cabo de Guerra até o knockout sem erro no console. | P0 | CA14 |

### Dependências técnicas

- `apps/lousa-viva/src/components/TugOfWarStage.tsx` — palco, placar e painéis duplos (redesenho principal).
- `apps/lousa-viva/src/app/globals.css` — tokens `--arena-*` (claro/escuro), classes `arena-motion`, keyframes `tug-pull-*`/`tug-stumble` (base a reaproveitar; novos keyframes entram junto).
- `apps/lousa-viva/src/lib/option-palette.ts` e `apps/lousa-viva/src/components/OptionShapeIcon.tsx` — paleta/formas das alternativas.
- `apps/lousa-viva/src/lib/game-engine.ts` — somente leitura de `TugOfWarState` (`position`, `targetPulls`, `lockedTeamIds`, `lastWinnerTeamId`, `lastOutcome`); nenhuma alteração.
- `apps/lousa-viva/src/components/ArenaClient.tsx` — ponto de montagem do palco na dinâmica `tug_of_war`.
- SDDs relacionadas: `SDD/DONE/2026-12-17_jogo-cabo-de-guerra.md` (regras originais), `SDD/2026-12-22_frontend-consistencia-telas-de-jogo.md` (núcleo comum), `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md` (dicionário).

### Recursos necessários

- Pessoa dev frontend do app `lousa-viva`.
- Mockups (2-3 opções) para decisão do PO antes da implementação.
- Gravação em vídeo da partida como evidência de movimento; capturas nos dois temas.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o início do trabalho, quando as opções de mockup são apresentadas, então existem ao menos 2 opções visualmente distintas com os tokens do tema e a escolhida fica registrada nesta SDD antes de qualquer código.
- [x] **CA02:** Dado o Cabo de Guerra aberto na lousa (viewport widescreen), quando meço a altura do campo da disputa, então ela ocupa >= 20% da altura da viewport (`>= 20dvh`), sem rolagem adicionada à tela da Arena.
- [x] **CA03:** Dado a corda renderizada, quando a disputa avança, então a corda tem espessura/textura próprias (nenhum caractere `●` compondo o nó), o nó central se desloca conforme `tugOfWar.position` e os puxadores mostram formas expressivas nas cores das equipes.
- [x] **CA04:** Dado a régua de momentum, quando `tugOfWar.position` muda, então a régua mostra posição atual, alvo (`targetPulls`) e distância restante até o knockout em ambos os sentidos, atualizando na mesma transição de 500ms.
- [x] **CA05:** Dado o placar projetado a ~5m da lousa, quando leio nomes e puxões, então os números têm fonte >= 20px e os chips de estado >= 14px, com contraste AA.
- [x] **CA06:** Dado o fim de uma rodada (puxão, tempo esgotado ou ambas erradas), quando a faixa de resultado aparece, então ela entra com animação curta nomeando a equipe vencedora quando houver; no knockout, o campo exibe o clímax visual uma única vez.
- [x] **CA07:** Dado os painéis duplos de resposta, quando percorro as alternativas, então o padrão visual segue o mesmo do palco (paleta, destaque de correta/escolha errada/eliminada) e as dicas 1-4/7-0 continuam visíveis em ponteiro fino.
- [x] **CA08:** Dado o arquivo `TugOfWarStage.tsx` após a entrega, quando varro cores literais, então não há hex/rgb fixo fora da paleta de opções e dos tokens de tema (0 ocorrências dos hex `#10B981`, `#FACC15`, `#0F172A`, `#FFFFFF` como estilo direto).
- [x] **CA09:** Dado `prefers-reduced-motion: reduce`, quando a partida avança, então as mudanças ocorrem sem movimento (troca instantânea) e o jogo permanece totalmente funcional.
- [x] **CA10:** Dado uma partida completa até o knockout, quando comparo regras antes/depois, então `TugOfWarState`, ações, alternância e pontuação estão inalterados (mesmos testes do motor passando).
- [x] **CA11:** Dado navegação por teclado na Arena, quando o foco percorre os controles do palco e painéis, então os `aria-label` atuais permanecem e o foco está visível nos dois temas.
- [x] **CA12:** Dado idioma en-US ativo, quando percorro palco e painéis, então todos os textos (inclusive novos) vêm do dicionário, sem string crua.
- [x] **CA13:** Dado o núcleo comum da SDD de consistência entregue, quando o palco renderiza, então barra de status/placar vêm dos componentes compartilhados, sem duplicação local.
- [ ] **CA14:** Dado a entrega finalizada, quando rodo `typecheck`, `lint`, `test`, `build:static` e uma partida completa com gravação, então tudo passa com 0 erros e o vídeo evidencia tração, tropeço, momentum e knockout. *(Checagens automatizadas `tsc --noEmit`, `eslint src`, `vitest run` [29 arquivos, 211/211, incluindo `tug-of-war-stage.test.ts` e simulação até o knockout em `game-core-consistency.test.ts`] e `node scripts/build-static.mjs` aprovadas com 0 erros; partida no navegador até `/results` evidenciando tração, erros e momentum validada em `http://localhost:3000`; gravação manual do knockout dispensada pelo usuário em 2026-12-23.)*

## O que a atividade não inclui

- Mudanças nas regras do Cabo de Guerra (pontuação, knockout, alternância, wildcard): motivo: regras entregues e testadas na SDD original; aqui é camada visual.
- Novos modos (3+ equipes, torneio): motivo: fora do escopo; exige motor.
- Sonoplastia/efeitos sonoros no knockout: motivo: prematuro; exige decisão de assets e política de autoplay.
- Redesign das telas de resultado/pódio: motivo: foco no palco da disputa; resultado já tem SDD própria de consistência visual.

### Considerado para o futuro (P2)

- Contagem regressiva de tensão no empate com micro-animação da corda.
- Temas de palco selecionáveis (arena/praia/sala de aula) reusando o mesmo SVG.
- Efeito sonoro opcional de tração/knockout controlado pelo professor.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual das opções de mockup do palco moderno é a escolhida? | PO | Sim | **Opção A — Arena Olímpica** (`docs/mockups/jogo-cabo-de-guerra-palco-moderno.md`), com placar em 3 colunas, campo gradiente `>= 20dvh`, corda trançada + nó diamante SVG, puxadores em silhueta atlética e régua segmentada de momentum. | 2026-12-22 |
| D02 | O clímax do knockout inclui tremor curto do campo ou apenas destaque da equipe campeã? | PO | Não | **Tremor curto do campo + destaque da equipe campeã**, respeitando `prefers-reduced-motion: reduce` (sem tremor quando reduzido). | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Mockups antes do código | manual | CA01 | Apresentar as opções ao PO e registrar a escolha. | >= 2 opções distintas; escolha registrada na SDD antes da implementação. |
| CT02 | Palco ampliado na lousa | manual/devtools | CA02 | Abrir a Arena em viewport widescreen e medir a altura do campo. | >= 20dvh; sem rolagem nova na tela. |
| CT03 | Corda/nó/puxadores redesenhados | manual/gravação | CA03 | Jogar rodadas com puxões de ambos os lados. | Corda com textura própria; nó acompanha `position`; puxadores expressivos nas cores dos times. |
| CT04 | Momentum visível até o knockout | manual/gravação | CA04 | Avançar a disputa até próximo do alvo. | Régua mostra posição/alvo/distância restante com transição de 500ms. |
| CT05 | Legibilidade do placar a distância | manual | CA05 | Projetar a lousa e ler placar/chips a ~5m. | Números >= 20px; chips >= 14px; contraste AA. |
| CT06 | Feedback de rodada e clímax | gravação | CA06 | Provocar puxão, tempo esgotado, ambas erradas e knockout. | Faixa animada por rodada; clímax único no knockout. |
| CT07 | Painéis duplos no novo padrão | manual | CA07 | Responder pelas duas equipes nos painéis. | Mesmo padrão do palco; dicas 1-4/7-0 preservadas. |
| CT08 | Cores somente via tokens/paleta | unit/manual | CA08 | Buscar literais de cor em `TugOfWarStage.tsx`. | 0 hex de estilo fora da paleta/tokens; temas claro e escuro corretos. |
| CT09 | Movimento reduzido | manual | CA09 | Ativar `prefers-reduced-motion` e jogar rodadas. | Sem animação; estados trocam instantâneo; jogo funcional. |
| CT10 | Regras intactas | unit | CA10 | Rodar os testes do motor do Cabo de Guerra. | Todos passam sem alteração de expectativas. |
| CT11 | Acessibilidade preservada | manual | CA11 | Navegar por Tab e conferir rótulos. | `aria-label` mantidos; foco visível nos dois temas. |
| CT12 | Localização dos novos textos | unit/manual | CA12 | Ativar en-US e percorrer palco/painéis. | Textos novos em inglês via dicionário; 0 strings cruas. |
| CT13 | Consumo do núcleo comum | manual/estático | CA13 | Conferir imports de barra/placar compartilhados. | Sem duplicação local quando o núcleo existir. |
| CT14 | Não regressão e evidência | build/gravação | CA14 | Rodar `typecheck`, `lint`, `test`, `build:static` e gravar partida completa. | 0 erros; vídeo mostra os fluxos visuais. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/components/TugOfWarStage.tsx`
  - `apps/lousa-viva/src/app/globals.css`
  - `apps/lousa-viva/src/lib/option-palette.ts`
  - `apps/lousa-viva/src/lib/game-engine.ts`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
- Protótipo / mockup: **Opção A — Arena Olímpica** escolhida (D01) e **tremor curto do campo + destaque da equipe campeã** no knockout (D02) — especificação visual em [jogo-cabo-de-guerra-palco-moderno.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/docs/mockups/jogo-cabo-de-guerra-palco-moderno.md).
- Discussões relacionadas: `SDD/DONE/2026-12-17_jogo-cabo-de-guerra.md`, `SDD/2026-12-22_frontend-consistencia-telas-de-jogo.md`, `SDD/2026-12-22_frontend-jogo-memoria-virada-real-do-card.md`, `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md`
- Referências de design: `SDD/DONE/2026-12-15_paleta-cores-foco-engajamento.md`, `SDD/DONE/2026-12-15_modo-escuro-global.md`, `SDD/DONE/2026-12-14_melhorias-interacao-touch-e-mouse.md`
- Requisitos originais: pedido de 2026-12-22 — deixar o jogo Cabo de Guerra com interface mais moderna.
- Issue / PR relacionado: preencher após abrir o PR.
