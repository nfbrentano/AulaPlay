# Mockups — Núcleo Comum e Consistência das Telas de Jogo

Documento de referência visual para **RF06 / CA06 / D01 / D02** da SDD `2026-12-22_frontend-consistencia-telas-de-jogo.md`.

Ambas as opções compartilham a mesma arquitetura de extração em `apps/lousa-viva/src/components/game/`:
- `GameStatusBar`: barra de progresso/status superior da dinâmica (contador de progresso, badge de vez/modo e chip de estado como espera/bônus), 100% com tokens `--arena-*`.
- `GameScoreBoard`: placar/seletor de equipes unificado (suporta modo compacto em faixa de chips para Memória/Abrir a Caixa, modo interativo de seleção na Arena e modo pódio/placar intermediário em grade).
- `GameBoardGrid`: grade responsiva única (`auto-rows-fr`, alvos `>= 44px`, espaçamento consistente) para Memória, Abrir a Caixa, Cartas da Sorte e alternativas 2×2.
- `GameFeedbackBanner` / utilitários semânticos: um único padrão visual para estados `success` (acerto/fim), `warning` (espera/tempo), `error` (erro/bloqueio) e `info` (bônus).
- Substituição de emojis usados como ícones de UI (`🎁`, `🃏`, `🎉` em rótulos de sistema) por ícones SVG limpos (`GameIcons.tsx`), mantendo ou trocando o contexto lúdico conforme **D02**.

---

## Opção A — Lousa Limpa Estruturada (Faixas Superfície `--arena-surface` + Bordas Sutis) *(Escolhida — D01)*

Foco em **harmonia visual com a lousa e o Cabo de Guerra moderno**: superfícies limpas `--arena-surface` com borda `--arena-border`, contêiner centralizado (`max-w-7xl mx-auto w-full`) e hierarquia tipográfica clara.

- **Barra de Status (`GameStatusBar`):**
  - Cartão único horizontal (`rounded-xl border` com `--arena-surface` e `--arena-border`, `px-4 py-2.5`): ícone SVG da métrica + título/progresso à esquerda (`text-sm sm:text-base font-bold`), badge da equipe da vez com indicador colorido no centro/direita (`>= 14px`) e chip semântico de estado (`warning`/`info`) quando ativo.
- **Placar de Equipes (`GameScoreBoard`):**
  - Cartões compactos sobre `--arena-surface` com **indicador lateral/ponto colorido da equipe**, nome em `--arena-text` e contagem/pontos em pílula neutra (`--arena-bg`), com `ring-2` na cor da equipe quando ativa (garante contraste AA automático mesmo com cores customizadas, sem texto branco fixo em fundo saturado).
  - Na tela de `SCOREBOARD` intermediário, usa o mesmo componente em variante `ranking` (grade 2 colunas, borda esquerda `border-l-8`).
- **Grade de Jogo (`GameBoardGrid`) e Enquadramento da Arena:**
  - Área de jogo em `max-w-7xl mx-auto w-full` com gap vertical uniforme (`gap-3`), evitando que cartões fiquem esticados demais em monitores ultrawide, mantendo `lg:h-dvh lg:overflow-hidden`.
- **Feedback Unificado (`GameFeedbackBanner`):**
  - Faixa arredondada (`rounded-xl border px-4 py-2.5`) com ícone SVG semântico à esquerda + mensagem centralizada.

```text
+---------------------------------------------------------------------------------+
| [1/10]  Título da Aula  [EF06CI01]        [30s] [+15s] [Pausar]  [Escuro] [Sair]|
+---------------------------------------------------------------------------------+
|  GameStatusBar (--arena-surface · border --arena-border · max-w-7xl)            |
|  [Icon] Pares encontrados: 3/6       [● Vez de: Equipe Azul]   [Aguardando...]  |
+---------------------------------------------------------------------------------+
|  GameScoreBoard (variante chips: superfície --arena-surface + dot da equipe)    |
|  [● Equipe Azul | 2 pares · 400 pts]   [● Equipe Verde | 1 par · 200 pts]       |
+---------------------------------------------------------------------------------+
|  GameBoardGrid (max-w-7xl · gap-3 · auto-rows-fr · alvos >= 44px)               |
|  +---------------+  +---------------+  +---------------+  +---------------+     |
|  |     Card 1    |  |     Card 2    |  |     Card 3    |  |     Card 4    |     |
|  +---------------+  +---------------+  +---------------+  +---------------+     |
+---------------------------------------------------------------------------------+
|  GameFeedbackBanner: [✓] Todos os pares encontrados! (esmeralda semântico)      |
+---------------------------------------------------------------------------------+
```

---

## Opção B — Painel Vibrante Compacto (Barras Preenchidas por Cor de Equipe + Largura Total)

Foco em **máximo contraste cromático por equipe** e aproveitamento de 100% da largura da tela (`w-full` sem `max-w`), mantendo o estilo colorido atual de tags cheias.

- **Barra de Status (`GameStatusBar`):**
  - Fundo `--arena-bg` com separação por borda inferior dupla e pílula sólida colorida na cor da equipe da vez (`backgroundColor: team.color`).
- **Placar de Equipes (`GameScoreBoard`):**
  - Cartões preenchidos integralmente com `backgroundColor: team.color` e texto contrastante calculado, destacando a equipe ativa com `ring-2 ring-indigo-500 ring-offset-2` e reduzindo opacidade (`opacity-80`) das demais.
- **Grade de Jogo (`GameBoardGrid`) e Enquadramento da Arena:**
  - Área de jogo em largura total (`w-full`), espaçamento compacto (`gap-2.5 sm:gap-3`) para priorizar tamanho máximo dos cards/botões na lousa.
- **Feedback Unificado (`GameFeedbackBanner`):**
  - Faixa em destaque sólido suave sem ícone lateral obrigatório, mantendo texto centralizado em `text-sm sm:text-base font-extrabold`.

```text
+---------------------------------------------------------------------------------+
| [1/10]  Título da Aula                    [30s] [+15s] [Pausar]  [Escuro] [Sair]|
+---------------------------------------------------------------------------------+
|  GameStatusBar (--arena-bg · borda inferior)                                    |
|  [Icon] Pares encontrados: 3/6                   [████ Vez de: Equipe Azul ████]|
+---------------------------------------------------------------------------------+
|  GameScoreBoard (variante cheia na cor de cada equipe, largura total)            |
|  [████ Equipe Azul · 2 pares · 400 pts ████] [██ Equipe Verde · 1 par · 200 ██] |
+---------------------------------------------------------------------------------+
|  GameBoardGrid (w-full · gap-2.5 · auto-rows-fr · alvos >= 44px)                |
|  +------------------+  +------------------+  +------------------+  +----------+ |
|  |      Card 1      |  |      Card 2      |  |      Card 3      |  |  Card 4  | |
|  +------------------+  +------------------+  +------------------+  +----------+ |
+---------------------------------------------------------------------------------+
|  GameFeedbackBanner:          Todos os pares encontrados!                       |
+---------------------------------------------------------------------------------+
```
