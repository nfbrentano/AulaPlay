# Mockups — Palco Moderno do Cabo de Guerra (`TugOfWarStage` e `TugOfWarDualPanels`)

Documento de referência visual para **RF01 / CA01 / D01** da SDD `2026-12-22_frontend-jogo-cabo-de-guerra-interface-moderna.md`.

Todas as opções respeitam os mesmos invariantes obrigatórios:
- **Tokens e Temas:** 100% baseados nos tokens `--arena-bg`, `--arena-surface`, `--arena-text`, `--arena-muted` e `--arena-border` de `apps/lousa-viva/src/app/globals.css`, nas cores configuradas das equipes (`leftTeam.color`, `rightTeam.color`) com `color-mix()` / opacidades suaves, e na paleta `OPTION_PALETTE` (com 0 hex fixo como `#10B981`, `#FACC15`, `#0F172A`, `#FFFFFF` em estilos diretos de `TugOfWarStage.tsx`).
- **Proporção de Projeção:** Campo da disputa com altura mínima de `20dvh` em lousa (`lg:min-h-[22dvh]`, compacto em tablet sem adicionar rolagem à `ArenaClient`), placar numérico `>= 20px` (`text-xl`/`text-2xl`/`text-3xl`), rótulos e chips `>= 14px` (`text-sm`+) e contraste WCAG AA nos dois temas.
- **Corda, Nó e Puxadores:** Corda SVG/CSS com textura própria, nó central gráfico em SVG (zero caractere `●`), deslocamento proporcional a `tugOfWar.position / targetPulls` em `500ms ease-out`, e puxadores estilizados nas cores de cada time reutilizando `tug-pull-left`, `tug-pull-right` e `tug-stumble`.
- **Acessibilidade e Movimento:** `aria-label` preservados, foco visível (`focus-visible`), `prefers-reduced-motion: reduce` via `.arena-motion` e animações exclusivamente em `transform` e `opacity` (`<= 600ms`).

---

## Opção A — Arena Olímpica (Placar Lateral Duplo + Campo Gradiente + Régua Segmentada) *(Escolhida — D01)*

Foco em **leitura imediata a 5 metros na lousa** com hierarquia clara de transmissão esportiva limpa.

- **Placar Superior (3 colunas):**
  - **Esquerda / Direita:** Medalha/avatar circular com inicial ou ícone de equipe (`h-10 w-10`) na cor da equipe + nome em `text-lg sm:text-xl font-extrabold` + contador de puxões em bloco `text-2xl sm:text-3xl font-black tabular-nums` + chip de estado (`Bloqueada` / `Puxou!`) em `text-sm` (`>= 14px`).
  - **Centro:** Pílula de meta e vantagem (`text-sm sm:text-base font-extrabold`) destacando quanto falta para o nocaute (`Meta: 5 · Faltam 2`).
- **Palco da Disputa (`min-h-[20dvh]` / `lg:min-h-[22dvh]`):**
  - Territórios com gradiente suave da borda externa para o centro usando `color-mix(in srgb, <team.color> 18%, transparent)` e faixas de limite de nocaute nas duas extremidades.
  - Linha central vertical destacada com marcação de zona neutra e solo sutil na base do campo.
- **Corda e Puxadores:**
  - **Corda:** Cabo SVG trançado de alta espessura (`12px`) com listras helicoidais e nó central em formato de **bandeira/emblema diamante** com setas laterais.
  - **Puxadores:** Silhueta atlética estilizada (cabeça, faixa esportiva, tronco inclinado em tração, duas mãos firmes na corda, pernas em base firme e sombra no chão), preenchida na cor do time com contorno de contraste automático.
- **Barra de Momentum:**
  - Régua horizontal segmentada na base do palco com degraus de `-target` até `+target`, indicador móvel sincronizado em `500ms` e etiquetas explícitas de distância restante para o nocaute em ambos os lados (`Faltam N` / `NOCAUTE`).
- **Feedback e Painéis Duplos:**
  - Faixa de resultado com entrada curta (`translateY` + `opacity` em `240ms`), destacando o nome da equipe vencedora na cor semântica do tema; no nocaute, destaque luminoso único + tremor opcional do campo (conforme D02).
  - `TugOfWarDualPanels` espelhados com cabeçalho em barra colorida da equipe, dica `1–4` / `7–0` em `pointer-fine-only` e botões da `OPTION_PALETTE` com contorno/anel de destaque derivados de tokens CSS.

```text
+-----------------------------------------------------------------------------------+
| [A] Equipe Azul   [ 2 ]  (Puxou!)   |  Meta: 5 · +1 Azul  |  [ 1 ]  Equipe Verde |
+-----------------------------------------------------------------------------------+
| ///////// Gradiente Azul /////////  |  |  \\\\\\\\ Gradiente Verde \\\\\\\\       |
|  ( NOCAUTE )                        |  |                        ( NOCAUTE )       |
|      [Puxador Azul] ====////====<◆>====////==== [Puxador Verde]                   |
|                                     |  |                                          |
+-----------------------------------------------------------------------------------+
| Momentum:  Faltam 4  [ ][ ][●][ ][ ][ ][ ][ ][ ]  Faltam 6          (trans. 500ms)|
+-----------------------------------------------------------------------------------+
|  [✓ Equipe Azul acertou primeiro e puxou a corda! (faixa animada)]                |
+-----------------------------------------------------------------------------------+
```

---

## Opção B — Placar Estádio Broadcast (Cartões de Duelo no Topo + Pista com Duplas + Barra Contínua)

Foco em **energia de transmissão de torneio / game show**, com duplas puxando a corda e barra de força contínua.

- **Placar Superior (Estilo Placar de TV):**
  - Dois cartões horizontais assimétricos com barra lateral espessa na cor do time (`border-l-4` / `border-r-4`), número gigante (`text-2xl sm:text-3xl font-black`) e badge `VS` central com o alvo (`Meta: N`).
  - Chips de estado (`Bloqueada` / `Puxou!`) posicionados ao lado do placar em `text-sm font-bold`.
- **Palco da Disputa (`min-h-[20dvh]` / `lg:min-h-[22dvh]`):**
  - Pista horizontal com perspectiva de piso na parte inferior (`linear-gradient` suave usando `--arena-border` e `--arena-bg`), marcas de distância numeradas (`-3 · -2 · -1 · 0 · +1 · +2 · +3`) e portais de chegada nas pontas.
- **Corda e Puxadores:**
  - **Corda:** Cabo grosso com textura de nós de pegada e flâmula central pendente em formato de escudo/troféu SVG.
  - **Puxadores:** **Dupla de personagens** por lado (2 silhuetas escalonadas em sincronia, líder à frente + apoio atrás), dando sensação de equipe coletiva puxando junta.
- **Barra de Momentum:**
  - Barra contínua bidirecional acoplada logo abaixo do placar: preenche do centro (`50%`) para a esquerda ou para a direita na cor da equipe em vantagem, com divisores verticais correspondentes a `targetPulls` e contagem restante (`-X para nocaute`).
- **Feedback e Painéis Duplos:**
  - Faixa de rodada em estilo ticker esportivo na base do palco; `TugOfWarDualPanels` com borda superior grossa da equipe e badge de status `>= 14px`.

```text
+----------------------------------+  [ VS · Meta 5 ]  +----------------------------+
|█ Equipe Azul    [2]  (Puxou!)    |                   |   [1]  Equipe Verde       █|
+----------------------------------+-------------------+----------------------------+
|  Faltam 4  <===============[=======|================]==============>  Faltam 6     |
+-----------------------------------------------------------------------------------+
|                                    |                                              |
|   [Dupla Azul]  ----(==)-----[▼]-----(==)----  [Dupla Verde]                      |
|  -5   -4   -3   -2   -1   0   +1   +2   +3   +4   +5                              |
+-----------------------------------------------------------------------------------+
```

---

## Opção C — Duelo Arcade Tático (HUD Embutido no Campo + Medidor de Tensão em Cápsulas)

Foco em **imersão arcade compacta**, maximizando a área vertical do campo e embutindo o placar nos cantos superiores do palco.

- **Placar Integrado ao Palco:**
  - Cartões compactos flutuantes dentro dos cantos superiores do campo sobre `--arena-surface` (`shadow-sm`), com nome da equipe, contador `>= 20px` e chip de estado `>= 14px`.
  - Centro superior ocupado diretamente pelo **Medidor de Tensão em Cápsulas** (cápsulas iluminadas do centro até a posição atual + contador de distância restante).
- **Palco da Disputa (`min-h-[22dvh]`):**
  - Fundo com degradê radial suave nos dois cantos na cor de cada equipe, linha central estilizada em padrão zebrado discreto (`repeating-linear-gradient` com `--arena-border`) e zonas de meta destacadas nas bordas.
- **Corda e Puxadores:**
  - **Corda:** Cabo robusto com faixas de tensão rítmicas e **anel duplo central SVG** com ponteiro direcional para o lado em vantagem.
  - **Puxadores:** Personagens em silhueta robusta cartunesca (cabeça maior, tronco firme, postura bem inclinada e base de apoio marcada), com alta silhueta de leitura rápida na lousa.
- **Barra de Momentum:**
  - Cápsulas discretas alinhadas no topo/base do campo (`target * 2 + 1` passos) que acendem na cor da equipe líder e exibem os passos restantes até o nocaute.
- **Feedback e Painéis Duplos:**
  - Faixa de rodada em sobreposição limpa na base do palco; `TugOfWarDualPanels` com visual de deck arcade em alto contraste usando `OPTION_PALETTE`.

```text
+-----------------------------------------------------------------------------------+
| [Azul · 2 (Puxou!)]     (●)(●)(○)[|](○)(○)(○) Faltam 4     [1 · Verde]            |
|                                    ░                                              |
|    (Silhueta Robusta)  =====[◎]=====  (Silhueta Robusta)                          |
|                                    ░                                              |
|  [✓ Equipe Azul acertou primeiro e puxou a corda!]                                |
+-----------------------------------------------------------------------------------+
```

---

## Comparativo Rápido

| Critério | Opção A — Arena Olímpica *(Rec.)* | Opção B — Estádio Broadcast | Opção C — Duelo Arcade |
|---|---|---|---|
| Leitura do placar a 5m | Máxima (cabeçalho dedicado em 3 colunas) | Muito alta (cartões TV + barra larga) | Boa (HUD embutido no palco) |
| Aproveitamento vertical (`20dvh` sem scroll) | Equilibrado (campo limpo + régua compacta) | Médio (barra + pista separadas) | Alto (HUD dentro do campo) |
| Puxadores | Atleta único bem detalhado | Dupla em sincronia | Silhueta robusta cartunesca |
| Barra de momentum | Régua segmentada com marcador deslizante | Barra contínua bidirecional | Cápsulas acesas passo a passo |
