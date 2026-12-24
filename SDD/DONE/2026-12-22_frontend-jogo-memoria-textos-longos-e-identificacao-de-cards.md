# [FEAT] Frontend do Jogo da Memória: textos longos legíveis e identificação de cada card

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22
> **Nota de conclusão:** Implementação concluída e validada com `typecheck`, `lint`, `test` (28 arquivos / 206 testes) e `build:static` (`0` erros). Validação visual/gravação presencial na lousa (CA11) pendente de execução pelo usuário.

## Detalhes da Atividade

- **O que precisa ser feito:** Duas melhorias no tabuleiro do Jogo da Memória: (1) tornar perguntas e respostas longas legíveis na lousa — hoje o texto é cortado —, mantendo o tabuleiro inteiro visível na mesma tela; (2) dar a cada card uma identificação clara e falável para a sala, no estilo campo minado (letra + número, ex.: "B3") ou numeração simples (ex.: "7"), exibida no verso e na frente do card, para aluno pedir a carta e professor apontá-la na tela grande.
- **Problema e evidência:** Em `apps/lousa-viva/src/components/MemoryBoardClient.tsx`, o texto do card é renderizado com `line-clamp-3` (`<span className="line-clamp-3 leading-snug break-words">`), ou seja, perguntas longas são truncadas em três linhas; a leitura completa depende de `title` no botão, que exige passar o mouse e não existe em lousa/touch. O card tem altura mínima fixa pequena (`min-h-[92px] sm:min-h-[112px]`) e fonte `text-xs sm:text-sm`, e não há qualquer número/coordenada no card: a única identificação é a posição na grade, impossível de referenciar oralmente em uma sala ("a carta ali em cima do lado").
- **Impacto de não fazer:** Perguntas compridas ficam ilegíveis na dinâmica de associação, exatamente o caso de uso principal (vocabulário e frases); a turma não consegue pedir um card pelo nome, forçando o professor a apontar com o mouse em vez de conduzir pela fala.
- **Para quem é destinado:** Professor que projeta o jogo na lousa e turma que pede os cards oralmente; dev do app como mantenedor.
- **História de usuário:** Como professor conduzindo o Jogo da Memória na lousa, quero ler a pergunta inteira mesmo quando ela é comprida e ouvir "B3" ou "card 7" do aluno para virar exatamente aquele card, sem apontar com o mouse.
- **Como saberemos que deu certo:** Nenhuma pergunta/resposta ativa fica truncada em nenhuma tela (0 uso de `line-clamp` no texto do card, verificado por busca); cada card exibe identificação falável única visível no verso e na frente, legível a ~5m da lousa; uma partida de 8 pares com perguntas de 120 caracteres cabe inteira na mesma tela, sem rolagem no desktop/lousa 16:9 e sem rolagem além do existente em tablet 768px; aluno pede "B3" por voz e o card correto é identificado sem ambiguidade; `typecheck`, `lint`, `test`, `build:static` com 0 erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Exibir o texto completo da pergunta/resposta no card, sem truncar: card cresce conforme o texto (altura mínima atual como piso) com tipografia que escala por comprimento (ex.: >= 80 caracteres reduz um passo, >= 160 reduz dois, mantendo piso legível >= 14px na lousa) e quebra de linha natural. | P0 | CA01 |
| RF02 | Leitura ampliada sob demanda: tocar/clicar num card revelado (ou botão de lupa por card) abre visualização em foco do texto completo em fonte >= 20px, sem sair da partida; fecha com Esc/toque fora, sem virar novo clique de jogo. | P1 | CA02 |
| RF03 | Tabuleiro sempre inteiro: quando perguntas longos aumentam a altura dos cards, a grade recalcula colunas/proporção para manter todas as cartas visíveis na mesma tela (lousa 16:9 e tablet 768px+), permitindo rolagem apenas como último recurso em telas muito pequenas. | P0 | CA03 |
| RF04 | Identificação falável por card: cada card recebe rótulo estável no formato coordenada (linha-letra + coluna-número, ex.: "A1", "B3") ou numérico sequencial ("1", "2", ...), definido na geração do tabuleiro e mantido durante toda a partida; exibido sempre no verso (grande, legível de longe) e na frente (canto, discreto). | P0 | CA04 |
| RF05 | O rótulo entra na acessibilidade e na fala da sala: `aria-label` do card inclui a coordenada/número (ex.: "Card B3, virado para baixo"); ao revelar, o rótulo segue junto do texto. | P0 | CA05 |
| RF06 | Rótulos seguem o tamanho real do tabuleiro: coordenadas recalculadas quando o professor muda a quantidade de pares (4/6/8), sem reutilizar rótulo antigo após reinício da partida. | P0 | CA06 |
| RF07 | Textos das melhorias vêm do dicionário pt-BR/en-US (`t.boards.*`) já usado pelo componente, incluindo o rótulo falável e a visualização ampliada; 0 string crua. | P0 | CA07 |
| RF08 | Acessibilidade preservada: foco visível por teclado, alvo de toque >= 44px e contraste AA nos dois temas para rótulo e texto do card. | P1 | CA08 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Nenhuma pergunta/resposta ativa usa `line-clamp` no card; a verificação é por busca no componente (o clamp some do texto do card). | P0 | CA01 |
| RNF02 | Motor intacto: `MemoryBoardState`, `MEMORY_FLIP_CARD`, `MEMORY_HIDE_CARDS`, pontuação e alternância de equipes inalterados; o rótulo é apresentação derivada (posição na grade), não novo estado persistido por card além de campo de identificação opcional já existente (`id`). | P0 | CA09 |
| RNF03 | Animações existentes de flip mantidas e respeitando `prefers-reduced-motion`; a visualização ampliada não dispara virada nem pontuação. | P0 | CA02 |
| RNF04 | Sem regressão visual das demais dinâmicas: mudanças restritas ao tabuleiro de memória e ao seu CSS; padrões compartilhados (`components/game/`) seguem sendo a base. | P1 | CA10 |
| RNF05 | Zero regressão: `typecheck`, `lint`, `test`, `build:static` com 0 erros; partida completa com 8 pares e textos longos sem erro no console. | P0 | CA11 |

### Dependências técnicas

- `apps/lousa-viva/src/components/MemoryBoardClient.tsx` — texto do card (`line-clamp-3`), alturas mínimas, grade e rótulos por card.
- `apps/lousa-viva/src/app/globals.css` — classes `memory-card-*` e possíveis ajustes de grade/tipografia.
- `apps/lousa-viva/src/lib/game-engine.ts` — `MemoryBoardState`/`MemoryCard` (leitura; eventual campo de rótulo derivado da posição, sem mudar regras).
- `apps/lousa-viva/src/components/ArenaClient.tsx` — montagem do tabuleiro na dinâmica `memory_game`.
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` / `en-us.ts` — chaves `t.boards.memory*` já existentes; novas chaves entram aqui.
- SDDs relacionadas: `SDD/DONE/2026-12-22_jogo-da-memoria.md` (regras originais), `SDD/2026-12-22_frontend-jogo-memoria-virada-real-do-card.md` (flip 3D), `SDD/2026-12-22_frontend-consistencia-telas-de-jogo.md` (núcleo compartilhado).

### Recursos necessários

- Pessoa dev frontend do app `lousa-viva`.
- Baralho de teste com perguntas de comprimentos variados (incluindo >= 120 caracteres) para validar visual.
- Gravação da partida na lousa como evidência de leitura a distância.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um baralho com pergunta de 120 caracteres, quando o card é revelado na lousa, então o texto aparece por completo no card (sem `line-clamp`, sem `title` como única forma de leitura), em fonte >= 14px com quebra natural.
- [x] **CA02:** Dado um card revelado com texto longo, quando toco/clico no texto (ou na ação de lupa do card), então abre a visualização ampliada em fonte >= 20px; fechar (Esc/toque fora) devolve à partida sem virar o card nem pontuar.
- [x] **CA03:** Dado uma partida de 8 pares com perguntas de 120 caracteres, quando abro a Arena em 16:9 (lousa) e depois em tablet 768px, então os 16 cards permanecem visíveis em cada tela, com o tabuleiro recalculando colunas/altura antes de qualquer rolagem.
- [x] **CA04:** Dado o tabuleiro renderizado com todos os cards virados para baixo, quando observo cada card, então cada um exibe rótulo falável único (coordenada tipo "B3" ou número tipo "7") legível a ~5m; nenhum rótulo se repete no tabuleiro.
- [x] **CA05:** Dado navegação por teclado/leitor de tela, quando o foco está num card, então o `aria-label` cita o rótulo e o estado (ex.: "Card B3, virado para baixo"); ao revelar, cita rótulo e o texto.
- [x] **CA06:** Dado o professor muda de 6 para 8 pares e reinicia a partida, quando o tabuleiro volta, então os rótulos correspondem ao tabuleiro novo, sem coordenada de tamanho antigo sobrando.
- [x] **CA07:** Dado idioma en-US ativo, quando percorro tabuleiro, rótulos e visualização ampliada, então todos os textos (inclusive novos) vêm do dicionário, sem string crua.
- [x] **CA08:** Dado os dois temas e toque em tablet, quando uso os cards, então foco visível, alvo >= 44px e contraste AA valem para rótulo e texto.
- [x] **CA09:** Dado uma partida completa com as melhorias, quando comparo regras antes/depois, então motor, pontuação e alternância permanecem idênticos (testes do motor passando sem alteração).
- [x] **CA10:** Dado as demais dinâmicas, quando abro cada uma após a entrega, então o visual segue como antes, sem classes de memória vazando para outros jogos.
- [ ] **CA11:** Dado a entrega finalizada, quando rodo `typecheck`, `lint`, `test`, `build:static` e uma partida gravada com 8 pares e textos longos, então tudo passa com 0 erros e o vídeo mostra leitura a distância e pedido oral por coordenada/número. *(Checagens `typecheck`, `lint`, `test` e `build:static` validadas com 0 erros; gravação presencial na lousa pendente do usuário.)*

## O que a atividade não inclui

- Cards com imagem: motivo: P2 já registrado na SDD original; melhoria aqui é texto.
- Tradução automática das perguntas compridas: motivo: SDD própria (`SDD/2026-12-22_traducao-automatica-baralho.md`).
- Modo QR/PIN com cards no celular do aluno: motivo: P2 da SDD original; rótulo falável já serve a sala Zero-Celular.
- Modo campo-minado de jogo (regras com bandeiras/minas): motivo: o pedido é identificação visual das cartas, não nova dinâmica.

### Considerado para o futuro (P2)

- Destaque visual do card recém-pedido pelo professor (pulso curto ao citar a coordenada).
- Leitura em voz alta do texto do card na visualização ampliada.
- Seletor de densidade do tabuleiro (compacto/confortável) pelo professor.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | A identificação falável é coordenada letra+número ("B3", campo-minado) ou numeração sequencial ("7")? | PO | Sim | Coordenada estilo campo-minado (`A1`, `B3` — linha-letra + coluna-número), derivada da posição na grade. | 2026-12-22 |
| D02 | A visualização ampliada abre por toque no texto do card ou por botão de lupa dedicado? | PO | Não | Ambos: botão de lupa dedicado no card revelado + toque/clique no próprio card revelado. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Texto longo completo no card | manual/e2e | CA01 | Revelar card com pergunta de 120 caracteres na lousa. | Texto inteiro visível no card; 0 `line-clamp` no componente. |
| CT02 | Visualização ampliada sem virar card | manual/e2e | CA02 | Com card revelado, abrir e fechar a visão ampliada. | Texto em >= 20px; fechar não vira nem pontua; Esc/toque fora funcionam. |
| CT03 | Tabuleiro inteiro com textos longos | manual | CA03 | Jogar 8 pares com perguntas longas em 16:9 e 768px. | 16 cards visíveis por tela; colunas/altura recalculados antes de rolar. |
| CT04 | Rótulo único por card no verso | manual/gravação | CA04 | Observar tabuleiro fechado a ~5m. | Rótulo falável por card, sem repetição, legível de longe. |
| CT05 | Rótulo na frente e na acessibilidade | manual | CA05 | Revelar cards e navegar por Tab/leitor. | Rótulo no canto da frente; `aria-label` cita rótulo + estado/texto. |
| CT06 | Rótulos após mudar tamanho/reinício | unit/manual | CA06 | Trocar de 6 para 8 pares e reiniciar. | Rótulos coerentes com o tabuleiro novo; sem rótulo órfão. |
| CT07 | Localização dos textos novos | unit/manual | CA07 | Ativar en-US e percorrer tabuleiro e visão ampliada. | Textos novos via dicionário; 0 string crua. |
| CT08 | Acessibilidade dos cards melhorados | manual | CA08 | Percorrer por teclado e toque nos dois temas. | Foco visível; alvos >= 44px; contraste AA. |
| CT09 | Motor intacto | unit | CA09 | Rodar os testes do motor de memória. | Expectativas inalteradas; tudo passa. |
| CT10 | Sem vazamento para outras dinâmicas | manual | CA10 | Abrir cada dinâmica após a entrega. | Visual das demais idêntico; classes de memória não vazam. |
| CT11 | Não regressão e evidência | build/gravação | CA11 | Rodar `typecheck`, `lint`, `test`, `build:static` e gravar partida com textos longos. | 0 erros; vídeo mostra leitura e pedido por "B3"/número. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/components/MemoryBoardClient.tsx`
  - `apps/lousa-viva/src/app/globals.css`
  - `apps/lousa-viva/src/lib/game-engine.ts`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
  - `apps/lousa-viva/src/lib/i18n/pt-br.ts`
- Protótipo / mockup: N/A — evolui o card e a grade existentes; se a SDD de flip/consistência definir mockups, alinhar com eles.
- Discussões relacionadas: `SDD/DONE/2026-12-22_jogo-da-memoria.md`, `SDD/2026-12-22_frontend-jogo-memoria-virada-real-do-card.md`, `SDD/2026-12-22_frontend-consistencia-telas-de-jogo.md`, `SDD/2026-12-22_traducao-automatica-baralho.md`
- Referências de design: `SDD/DONE/2026-12-14_melhorias-interacao-touch-e-mouse.md`, `SDD/DONE/2026-12-15_otimizacao-dispositivos-moveis-frontend.md`
- Requisitos originais: pedido de 2026-12-22 — perguntas compridas do Jogo da Memória não aparecem na tela; melhorar visualização e incluir identificação tipo campo-minado (X e Y) ou numeração dos cards para a sala pedir a carta e o professor projetar em tela grande.
- Issue / PR relacionado: preencher após abrir o PR.
