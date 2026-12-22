# [UI] Frontend do Jogo da Memória: virada real do card (flip 3D)

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Fazer o card do Jogo da Memória virar de verdade: uma animação de flip 3D (rotacionar no próprio eixo, mostrando o verso e depois a face de pergunta/resposta), em vez da troca instantânea de conteúdo que ocorre hoje. Incluir os estados visuais completos do card (virado para baixo, virando, revelado, par encontrado, bloqueado durante a espera de 1,5s) e o comportamento em telas grandes (lousa) e tablet.
- **Problema e evidência:** `apps/lousa-viva/src/components/MemoryBoardClient.tsx` aplica as classes `memory-card-perspective`, `memory-card-inner`, `memory-card-flipped` e `memory-card-face`, mas nenhuma dessas classes existe em `apps/lousa-viva/src/app/globals.css` (0 ocorrências no arquivo). Sem essas regras, o verso e a frente do card renderizam empilhados dentro do mesmo `span`, sem `perspective`, sem `transform-style: preserve-3d`, sem `backface-visibility: hidden` e sem `rotateY`. O SDD original (`SDD/DONE/2026-12-22_jogo-da-memoria.md`, RF04 e CA02) prometia "animar a virada (flip CSS 3D)", mas a parte CSS nunca foi entregue.
- **Impacto de não fazer:** A dinâmica parece quebrada (conteúdos sobrepostos ou troca seca sem movimento), perde a leitura lúdica de "virar card" e foge do padrão de animação das demais dinâmicas; professor desiste do jogo em sala.
- **Para quem é destinado:** Professor que projeta o jogo na lousa e turma que assiste/joga; também devs do app web como mantenedores do componente.
- **História de usuário:** Como professor usando o Jogo da Memória na lousa, quero ver cada card virar de verdade ao ser tocado, para que a turma acompanhe o ritmo do jogo e perceba claramente qual card acabou de ser revelado.
- **Como saberemos que deu certo:** 100% dos cards do tabuleiro animam a virada com flip 3D em torno do próprio eixo (rotação >= 90 graus visível em gravação); verso e frente nunca aparecem sobrepostos em nenhum estado; com `prefers-reduced-motion: reduce`, a troca acontece em <= 100ms sem rotação; gravação da partida completa (6 pares) em vídeo mostra flip em cada virada com 0 erros no console.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Adicionar em `apps/lousa-viva/src/app/globals.css` as classes usadas por `MemoryBoardClient.tsx`: `memory-card-perspective` (contexto com `perspective`), `memory-card-inner` (container com `transform-style: preserve-3d` e `transition` de `transform`), `memory-card-flipped` (`transform: rotateY(180deg)`) e `memory-card-face` + `memory-card-front` com `backface-visibility: hidden`, frente pré-rotacionada em 180°. | P0 | CA01 |
| RF02 | O flip cobre os dois caminhos: revelar (baixo -> cima) ao clicar virar pela primeira vez/segunda vez, e desvirar (cima -> baixo) quando o par errado volta após os 1,5s de espera, animando nos dois sentidos. | P0 | CA02 |
| RF03 | Estado "par encontrado" mantém o card virado para cima com indicação própria (borda/verde existente) e uma animação curta de confirmação (ex.: pulso de escala), distinta do flip. | P1 | CA03 |
| RF04 | Durante `board.hidePending`, os cards do par errado ficam visíveis até virar de volta, sem aceitar novos cliques (comportamento já bloqueado no componente; apenas garantir visualmente que o estado bloqueado não parece clicável). | P1 | CA04 |
| RF05 | Antes de codificar, apresentar 2-3 opções de mockup do visual do card (verso e frente) usando os tokens/variáveis de tema do projeto; a opção escolhida vira a especificação visual da entrega. | P0 | CA05 |
| RF06 | Ajustar o `title`/`aria-label` do card para descrever o estado pós-flip ("Card virado para baixo" enquanto oculto; pergunta/resposta quando revelado), mantendo acessibilidade por teclado e foco visível. | P1 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Animar apenas com `transform` e `opacity` (sem animar layout), mantendo 60fps na lousa e no tablet; tamanho do card estável antes/depois do flip, sem deslocar a grade. | P0 | CA07 |
| RNF02 | Respeitar `prefers-reduced-motion: reduce` em todas as animações novas (flip e confirmação de par): sem rotação, transição <= 100ms. | P0 | CA08 |
| RNF03 | Cores e bordas vêm dos tokens/tema claro e escuro existentes (`SDD/DONE/2026-12-15_paleta-cores-foco-engajamento.md`, modo escuro global); nenhum hex fixo novo fora do sistema de tema. | P0 | CA09 |
| RNF04 | Zero regressão: `typecheck`, `lint`, `test` e `build:static` passam com 0 erros; demais dinâmicas (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `open_the_box`) inalteradas. | P0 | CA10 |
| RNF05 | Alvos de toque >= 44px e contraste WCAG AA nas duas faces, nos dois temas. | P1 | CA11 |

### Dependências técnicas

- `apps/lousa-viva/src/components/MemoryBoardClient.tsx` — classes já aplicadas; pode exigir pequenos ajustes de marcação (faces absolutas dentro do `memory-card-inner`).
- `apps/lousa-viva/src/app/globals.css` — destino das novas regras de flip, junto aos `@media (prefers-reduced-motion...)` já existentes.
- `apps/lousa-viva/src/components/ArenaClient.tsx` — ramo `memory_game` que monta `MemoryBoardClient` (linha de integração atual já existe).
- Motor: `apps/lousa-viva/src/lib/game-engine.ts` (`MEMORY_FLIP_CARD`, `MEMORY_HIDE_CARDS`) — sem mudança de regra, apenas timing visual do desvirar casando com os 1,5s existentes.

### Recursos necessários

- Pessoa dev frontend do app `lousa-viva`.
- Mockups (2-3 opções) para decisão do PO antes da implementação.
- Gravação de tela da partida para evidência (habilidade de gravação do navegador).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o tabuleiro renderizado com todos os cards para baixo, quando inspeciono um card no navegador, então ele tem `perspective` no contêiner, `transform-style: preserve-3d` no wrapper, `backface-visibility: hidden` nas faces e a classe `memory-card-flipped` aplicando `rotateY(180deg)`; verso e frente não aparecem sobrepostos em nenhum estado.
- [x] **CA02:** Dado um card virado para baixo, quando o clico, então ele rotaciona no próprio eixo revelando a face de pergunta/resposta; quando o par errado é recolhido após 1,5s, então ambos os cards animam a volta para o verso no sentido inverso.
- [x] **CA03:** Dado um par correto encontrado, quando os dois cards ficam `isMatched`, então permanecem virados para cima e exibem a animação de confirmação curta (distinct do flip), uma única vez.
- [x] **CA04:** Dado `hidePending` ativo (par errado em espera), quando observo os cards do par, então eles ficam visíveis e sem aparência clicável; clicar neles não dispara nova virada.
- [x] **CA05:** Dado o início do trabalho, quando as opções de mockup são apresentadas, então existem ao menos 2 opções visualmente distintas e a escolhida fica registrada nesta SDD (campo URL Complementar) antes do código.
- [x] **CA06:** Dado navegação por teclado, quando um card recebe foco e é acionado, então o foco permanece visível no card e `aria-label`/`title` descrevem o estado correto pós-flip.
- [x] **CA07:** Dado o flip em execução, quando gravo o desempenho no devtools, então apenas `transform`/`opacity` animam e nenhum card muda de tamanho ou desloca a grade antes/depois da virada.
- [x] **CA08:** Dado o sistema com `prefers-reduced-motion: reduce`, quando viro um card, então a revelação acontece em <= 100ms, sem rotação 3D, e o jogo permanece totalmente funcional.
- [x] **CA09:** Dado tema claro e depois escuro, quando observo verso e frente dos cards, então cores e bordas seguem o tema ativo em ambos, com contraste AA, sem cores fixas fora dos tokens.
- [x] **CA10:** Dado a implementação concluída, quando rodo `typecheck`, `lint`, `test` e `build:static`, então todos passam com 0 erros e as demais dinâmicas seguem idênticas (CA06 da SDD original).
- [x] **CA11:** Dado toque em tablet (768px+), quando toco um card, então o alvo tem >= 44px de altura/largura clicável e o flip responde ao toque igual ao clique.

## O que a atividade não inclui

- Cards com imagem: motivo: já listado como fora de escopo na SDD original (P2 lá e aqui).
- Mudança de regras do jogo (pontuação, alternância de equipes, tempos): motivo: motor já entregue e testado; aqui é camada visual.
- Modo QR/PIN com flip no celular do aluno: motivo: versão multi-dispositivo é P2 na SDD original.
- Sonoplastia/efeito sonoro na virada: motivo: prematuro; requer decisão de assets e política de autoplay.

### Considerado para o futuro (P2)

- Flip com leve inclinação na lousa (efeito de profundidade maior) conforme feedback de sala.
- Som opcional na virada/acerto, respeitando preferência do professor.
- Cards com imagem quando a face par for visual.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual das opções de mockup do card é a escolhida (verso/frente e estilo do flip)? | PO | Sim | **Opção A — Clássico Limpo de Lousa** (`docs/mockups/jogo-memoria-card-flip.md`), com verso neutro e frente indigo/âmbar/esmeralda e flip axial 3D de 420ms. | 2026-12-22 |
| D02 | A animação de confirmação do par (pulso) entra agora ou fica como P2? | PO | Não | **Sim**, incluir agora animação curta e única de pulso de escala ao confirmar par, respeitando `prefers-reduced-motion`. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Classes de flip presentes no CSS final | unit/build | CA01 | Build estático e inspecionar o CSS servido por `memory-card-*`. | Regras de perspective/preserve-3d/backface/rotateY presentes e aplicáveis ao componente. |
| CT02 | Flip ao clicar e desvirar após erro | manual/gravação | CA02 | Jogar partida de 4 pares; virar par errado e esperar 1,5s. | Gravação mostra rotação ao revelar e ao voltar ao verso; faces nunca sobrepostas. |
| CT03 | Confirmação do par encontrado | manual/gravação | CA03 | Virar um par correto. | Cards ficam para cima com animação curta única. |
| CT04 | Estado bloqueado na espera | manual | CA04 | Durante a espera, clicar nos cards do par errado. | Nada acontece; cards não parecem clicáveis. |
| CT05 | Fluxo de mockups antes do código | manual | CA05 | Apresentar as opções e registrar a escolhida na SDD. | Ao menos 2 opções distintas; escolha registrada antes da implementação. |
| CT06 | Acessibilidade por teclado | manual | CA06 | Navegar por Tab até um card e acioná-lo. | Foco visível; `aria-label`/`title` coerentes com o estado pós-flip. |
| CT07 | Desempenho da animação | manual/devtools | CA07 | Gravar performance de uma partida com 8 pares virando. | Só `transform`/`opacity` animam; sem layout shift; animação fluida. |
| CT08 | Movimento reduzido | manual | CA08 | Ativar `prefers-reduced-motion` e jogar. | Troca em <= 100ms, sem rotação; jogo funcional. |
| CT09 | Temas claro e escuro | manual | CA09 | Percorrer verso/frente nos dois temas. | Cores seguem o tema, contraste AA, sem hex fixo novo. |
| CT10 | Não regressão global | build | CA10 | Rodar `typecheck`, `lint`, `test`, `build:static`. | 0 erros; dinâmicas existentes intactas. |
| CT11 | Alvo de toque em tablet | manual | CA11 | Jogar em viewport de tablet tocando nos cards. | Alvos >= 44px; flip responde ao toque. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/components/MemoryBoardClient.tsx`
  - `apps/lousa-viva/src/app/globals.css`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
  - `apps/lousa-viva/src/lib/game-engine.ts`
- Protótipo / mockup: Opção A escolhida (D01) — especificação visual em `docs/mockups/jogo-memoria-card-flip.md`.
- Discussões relacionadas: `SDD/DONE/2026-12-22_jogo-da-memoria.md` (SDD original da dinâmica), `SDD/2026-12-22_frontend-consistencia-telas-de-jogo.md` (consistência geral das telas de jogo)
- Referências de design: `SDD/DONE/2026-12-15_paleta-cores-foco-engajamento.md`, `SDD/DONE/2026-12-15_modo-escuro-global.md`
- Requisitos originais: RF04 e CA02 de `SDD/DONE/2026-12-22_jogo-da-memoria.md` prometiam flip CSS 3D.
- Issue / PR relacionado: preencher após abrir o PR.
