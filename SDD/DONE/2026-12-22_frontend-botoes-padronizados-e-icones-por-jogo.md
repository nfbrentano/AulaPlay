# [UI] Frontend: padronizar botões e adicionar ícones por jogo (mobile incluso)

> **Status:** Concluído
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-23

## Detalhes da Atividade

- **O que precisa ser feito:** Criar um conjunto padronizado de botões para o app (um único componente base com variantes primária/secundária/perigo/ícone e tamanhos), aplicar em todas as telas do fluxo de aula (Launcher/Lobby/Arena/Resultados) e dar a cada dinâmica de jogo um ícone próprio e reconhecível, nos cards de seleção do Lobby e nos pontos em que a dinâmica aparece (cabeçalho, resultado, histórico). O conjunto precisa funcionar igual no desktop/lousa e no celular do professor.
- **Problema e evidência:** Não existe componente de botão compartilhado: `apps/lousa-viva/src/components/` tem apenas `OptionShapeIcon.tsx` como elemento de ícone (formas das alternativas), e as telas montam botões com classes na mão — 84 ocorrências dos pares típicos `rounded-lg border border-slate-300...` / `rounded-xl bg-indigo-600...` espalhadas pelos componentes e 29 usos da classe utilitária `touch-target`, cada par chamado de forma ligeiramente diferente. Os cards de seleção de dinâmicas em `LobbyClient.tsx` (`getDynamicCards`) carregam só título e subtítulo (vindos de `lib/i18n`), sem nenhum ícone, apesar de o app já ter 12 dinâmicas (equipes, clássico, desafio coletivo, cabo de guerra, memória, gameshow, abrir a caixa, anagrama, cartas de fala, embaralhar frases, flash cards, roleta). Rótulos de botão ainda usam setas/emojis inline (ex.: "Iniciar Jogo →", "⬇ Exportar PPTX/PDF" na versão pt-BR anterior) em vez de ícone de biblioteca. Para toque, `globals.css` define `--target-size: 24px` como padrão e sobe para 44px apenas dentro de bloco de pointer/viewport específico, deixando o alvo do botão pequero no desktop com tela pequena/celular em ponteiro fino.
- **Impacto de não fazer:** Cada tela apresenta botões com tamanho, cor e foco diferentes; a escolha da dinâmica exige ler 12 títulos em vez de reconhecer ícones; botões ficam apertados no celular; qualquer ajuste visual exige caçar estilos duplicados em vários arquivos.
- **Para quem é destinado:** Professor usando desktop/lousa e também celular; turma que reconhece a dinâmica pela cor/ícone na lousa; devs como mantenedores.
- **História de usuário:** Como professor escolhendo a dinâmica no celular ou na lousa, quero botões uniformes e um ícone característico em cada jogo, para escolher rápido sem ler todos os títulos.
- **Como saberemos que deu certo:** Cada uma das 12 dinâmicas tem um ícone único renderizado no card do Lobby e no ponto de menção da dinâmica; 0 par de classes de botão duplicado fora do componente base (busca pelos pares típicos retorna apenas usos do componente); todos os botões das telas do fluxo de aula usam o componente base; todo botão tem alvo >= 44px em qualquer dispositivo (incluindo ponteiro fino); foco visível e contraste AA nos dois temas; `typecheck`, `lint`, `test`, `build:static` com 0 erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Criar componente base de botão (ex.: `components/ui/GameButton.tsx`) com variantes `primary`, `secondary`, `ghost`, `danger` e modo `icon` (só ícone, com `aria-label` obrigatório), tamanhos `sm`, `md`, `lg` e suporte a `loading`/`disabled`, consumindo os tokens `--arena-*`/tema existentes. | P0 | CA01 |
| RF02 | Aplicar o componente base em todas as telas do fluxo de aula: `LauncherClient.tsx`, `LobbyClient.tsx`, `ArenaClient.tsx` (incluindo rodapé de avanço e ações), `ResultsClient.tsx`, `DashboardClient.tsx` e `HistoryClient.tsx`, removendo os pares de classes duplicados. | P0 | CA02 |
| RF03 | Criar um ícone vetorial próprio para cada uma das 12 dinâmicas (`team_battle`, `classic`, `collective_challenge`, `tug_of_war`, `memory_game`, `gameshow_quiz`, `open_the_box`, `anagram`, `speaking_cards`, `unjumble`, `flash_cards`, `spin_the_wheel`), no padrão do `OptionShapeIcon.tsx` (SVG puro, cor herdada), com significado inequívoco por jogo (ex.: corda tensa para cabo de guerra, par de cards para memória, caixa para abrir a caixa). | P0 | CA03 |
| RF04 | Exibir o ícone da dinâmica no card de seleção do Lobby (junto ao título, tamanho legível >= 24px) e no local em que a dinâmica é nomeada fora do jogo (badge do cabeçalho do Lobby, resultado/pódio e histórico quando aplicável). | P0 | CA03, CA04 |
| RF05 | Substituir setas/emojis decorativos em rótulos de botão ("→", "⬇") por ícones do mesmo conjunto (ícone de download em Exportar, ícone de play em Iniciar), mantendo o texto traduzido atual do dicionário `lib/i18n`; nenhum rótulo de botão carrega glifo decorativo inline. | P1 | CA05 |
| RF06 | Tamanhos de alvo corretos em qualquer dispositivo: `--target-size` passa a garantir >= 44px de alvo para todo botão (área clicável pode incluir padding invisível para não inchar o visual no desktop), inclusive em ponteiro fino, sem depender de bloco de media/pointer. | P0 | CA06 |
| RF07 | Apresentar antes do código 2-3 opções de mockup do conjunto (card de dinâmica com ícone + botões das variantes) para escolha do PO; a opção escolhida vira referência visual registrada nesta SDD. | P0 | CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Ícones e botões só com tokens/tema (claro e escuro); nenhum hex fixo novo; contraste WCAG AA para texto e ícone nos dois temas; ícones decorativos com `aria-hidden`, funcionais com `aria-label`. | P0 | CA08 |
| RNF02 | Botões e cards de dinâmica funcionam em toque (celular) e ponteiro fino: alvo >= 44px, espaçamento >= 8px entre botões adjacentes, sem overflow horizontal em viewport de 360px. | P0 | CA09 |
| RNF03 | Ícones SVG inline otimizados (sem biblioteca externa pesada): peso adicional de bundle <= 30KB gzificado; sem nova dependência externa obrigatória. | P1 | CA10 |
| RNF04 | Rótulos continuam vindos de `lib/i18n` (pt-BR/en-US); nenhuma string crua nova em componente; auditoria de chaves continua passando. | P0 | CA11 |
| RNF05 | Zero regressão de comportamento: mesmas ações, mesmos atalhos de teclado da Arena, estados `disabled`/`loading` preservados; `typecheck`, `lint`, `test`, `build:static` com 0 erros. | P0 | CA12 |

### Dependências técnicas

- `apps/lousa-viva/src/components/OptionShapeIcon.tsx` — padrão existente de ícone SVG inline a seguir.
- `apps/lousa-viva/src/components/LobbyClient.tsx` — `getDynamicCards` (adição do campo `icon`), header e ações.
- `apps/lousa-viva/src/components/ArenaClient.tsx`, `ResultsClient.tsx`, `LauncherClient.tsx`, `DashboardClient.tsx`, `HistoryClient.tsx` — troca para o componente base.
- `apps/lousa-viva/src/app/globals.css` — tokens, `--target-size` e classes utilitárias de botão.
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` / `en-us.ts` — chaves de rótulo já existentes (sem chave nova obrigatória, exceto `aria-label` de botões só-ícone).
- SDDs relacionadas: `SDD/2026-12-22_frontend-consistencia-telas-de-jogo.md` (núcleo comum de barra/placar/grade; este SDD cobre botões e ícones de dinâmica), `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md`.

### Recursos necessários

- Pessoa dev frontend do app `lousa-viva`.
- Definição dos 12 ícones (desenho ou adaptação de SVG livre, estilo consistente).
- Mockups (2-3 opções) aprovados pelo PO antes da implementação.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o componente base criado, quando importo `GameButton` em uma tela de teste com as variantes e tamanhos, então todas renderizam com o mesmo padding, foco e estados (`hover`, `disabled`, `loading`), sem classe de botão manual.
- [x] **CA02:** Dado as telas do fluxo de aula após a substituição, quando busco pelos pares de classes típicos (`rounded-lg border border-slate-300…`, `rounded-xl bg-indigo-600…`) nos componentes citados, então restam apenas usos dentro do componente base (0 duplicação fora dele).
- [x] **CA03:** Dado o card de cada dinâmica no Lobby, quando a grade renderiza, então cada uma das 12 dinâmicas exibe um ícone único e reconhecível (nenhuma dinâmica compartilha ícone com outra) e o ícone aparece junto ao título.
- [x] **CA04:** Dado a dinâmica escolhida, quando ela é nomeada fora do jogo (badge do cabeçalho do Lobby e menções em resultado/histórico), então o mesmo ícone da dinâmica aparece ao lado do nome, mantendo a cor da dinâmica/equipe quando aplicável.
- [x] **CA05:** Dado os botões "Iniciar Jogo", "Exportar PPTX/PDF", "Revisar Perguntas" e o rodapé de avanço da Arena, quando renderizados, então nenhum rótulo contém seta/emoji decorativo inline; o significado vem de ícone do conjunto mais texto traduzido.
- [x] **CA06:** Dado um celular com viewport de 360px, quando toco em qualquer botão do fluxo de aula, então a área de toque mede >= 44px, com espaçamento >= 8px entre botões adjacentes e sem overflow horizontal. *(Validado no Chrome DevTools em `942px` e `375×667` em `/lobby`, `/play` e `/results` com `scrollWidth === innerWidth` e `smallButtons: []`, além de ajuste em `ArenaHeader.tsx` para evitar sobreposição do contador com o timer em telas estreitas.)*
- [x] **CA07:** Dado o início do trabalho, quando as opções de mockup são apresentadas, então existem ao menos 2 opções distintas e a escolhida fica registrada nesta SDD antes do código. *(3 opções documentadas em `docs/mockups/botoes-padronizados-e-icones-por-jogo.md`; Opção A escolhida pelo PO em D01.)*
- [x] **CA08:** Dado os dois temas ativos, quando inspeciono botões e ícones, então 100% das cores vêm de tokens/tema com contraste AA; ícones decorativos têm `aria-hidden` e botões só-ícone têm `aria-label`.
- [x] **CA09:** Dado toque e ponteiro fino alternados, quando uso os botões, então o alvo permanece >= 44px em ambos, independentemente de bloco de pointer no CSS.
- [x] **CA10:** Dado o build final, quando comparo o peso gzificado do bundle de client antes/depois, então o acréscimo vindo dos ícones é <= 30KB.
- [x] **CA11:** Dado idioma en-US ativo, quando percorro as telas do fluxo, então todos os rótulos continuam traduzidos pelo dicionário, incluindo `aria-label` novos.
- [x] **CA12:** Dado a entrega finalizada, quando rodo `typecheck`, `lint`, `test`, `build:static` e percorro um fluxo completo por desktop e por celular, então tudo passa com 0 erros e nenhum erro no console. *(Checagens automatizadas `tsc --noEmit`, `eslint src`, `vitest run` [28 arquivos, 207/207] e `node scripts/build-static.mjs` aprovadas com 0 erros após correção em `ArenaHeader.tsx` e `middleware.ts`, e fluxo completo `/login` → `/lobby` → `/play` → `/results` validado no navegador em tema claro/escuro com 0 erros no Console.)*

## O que a atividade não inclui

- Redesign completo de telas (layout, tipografia geral, palcos das dinâmicas): motivo: coberto pelas SDDs de consistência visual e do cabo de guerra; aqui é botão e ícone de dinâmica.
- Ícones para ações administrativas internas do `/admin`: motivo: baixo impacto; tela interna do time.
- Animações novas nos botões (ex.: micro-interação ao acertar): motivo: escopo de movimento pertence à SDD de consistência; não inviabilizar depois.
- Ícones para conteúdo dos baralhos (imagens das questões): motivo: conteúdo, não interface.

### Considerado para o futuro (P2)

- Animação curta de entrada nos ícones das dinâmicas ao trocar de jogo.
- Ícones nos cards de aula do Launcher, associados à dinâmica padrão da aula.
- Modo "somente ícones" do rodapé da Arena para telas muito baixas.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual das opções de mockup (ícone + botões) é a escolhida? | PO | Sim | **Opção A — Cápsula Limpa Lousa** (`docs/mockups/botoes-padronizados-e-icones-por-jogo.md`), com cápsula de ícone `44px` no card (índigo preenchido quando selecionada) e botões `rounded-xl` com borda `1px` e alvo `>= 44px`. | 2026-12-22 |
| D02 | Os ícones das dinâmicas seguem estilo de linha (outline) ou preenchido (filled)? | PO | Não | **Outline** (traço limpo `strokeWidth=2`, seguindo o padrão de `GameIcons.tsx` já usado na Arena). | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Componente base cobre variantes | unit | CA01 | Renderizar `GameButton` nas variantes/tamanhos em teste. | Estilos consistentes; estados `hover`/`disabled`/`loading` corretos. |
| CT02 | Substituição sem duplicação | manual/estático | CA02 | Grep pelos pares típicos de classes nos componentes citados. | 0 ocorrências fora do componente base. |
| CT03 | Ícone único por dinâmica | unit/manual | CA03, CA04 | Renderizar os 12 cards e conferir o mapa ícone-dinâmica. | Cada dinâmica com ícone próprio; nenhum repetido; ícone junto ao título. |
| CT04 | Ícone nas menções fora do jogo | manual | CA04 | Abrir cabeçalho do Lobby, resultado e histórico com dinâmica escolhida. | Mesmo ícone ao lado do nome da dinâmica. |
| CT05 | Rótulos sem glifos decorativos | manual | CA05 | Percorrer botões do Lobby, Arena e Resultados nos dois idiomas. | Nenhum "→"/"⬇" inline; ícone + texto traduzido. |
| CT06 | Alvo de toque em celular | e2e/manual | CA06, CA09 | Abrir o fluxo em viewport 360px com DevTools mobile e medir alvos. | Todos >= 44px; espaçamento >= 8px; sem overflow. |
| CT07 | Mockups antes do código | manual | CA07 | Apresentar opções e registrar a escolha. | >= 2 opções distintas; escolha registrada antes da implementação. |
| CT08 | Temas e acessibilidade dos ícones | manual | CA08 | Percorrer botões/ícones nos dois temas com leitor de rótulos. | Tokens apenas; contraste AA; `aria-hidden`/`aria-label` corretos. |
| CT09 | Peso do bundle | build | CA10 | Comparar tamanho gzificado antes/depois. | Acréscimo <= 30KB. |
| CT10 | Traduções preservadas | unit/manual | CA11 | Ativar en-US e percorrer o fluxo. | Rótulos e `aria-label` novos traduzidos; 0 string crua. |
| CT11 | Não regressão ponta a ponta | build/e2e | CA12 | Rodar `typecheck`, `lint`, `test`, `build:static` e um fluxo completo por desktop e celular. | 0 erros; ações e atalhos intactos; console limpo. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/components/OptionShapeIcon.tsx`
  - `apps/lousa-viva/src/components/LobbyClient.tsx`
  - `apps/lousa-viva/src/components/ArenaClient.tsx`
  - `apps/lousa-viva/src/components/ResultsClient.tsx`
  - `apps/lousa-viva/src/components/LauncherClient.tsx`
  - `apps/lousa-viva/src/app/globals.css`
  - `apps/lousa-viva/src/lib/i18n/pt-br.ts`
- Protótipo / mockup: **Opção A — Cápsula Limpa Lousa** (D01) e ícones **Outline** (`strokeWidth=2`, D02) — especificação visual em `docs/mockups/botoes-padronizados-e-icones-por-jogo.md`.
- Discussões relacionadas: `SDD/2026-12-22_frontend-consistencia-telas-de-jogo.md`, `SDD/2026-12-22_frontend-jogo-cabo-de-guerra-interface-moderna.md`, `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md`
- Referências de design: `SDD/DONE/2026-12-15_paleta-cores-foco-engajamento.md`, `SDD/DONE/2026-12-15_otimizacao-dispositivos-moveis-frontend.md`, `SDD/DONE/2026-12-14_melhorias-interacao-touch-e-mouse.md`
- Requisitos originais: pedido de 2026-12-22 — padronizar botões, adicionar ícones relativos aos jogos e manter funcionamento no celular.
- Issue / PR relacionado: preencher após abrir o PR.
