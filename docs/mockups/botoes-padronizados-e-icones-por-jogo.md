# Mockups — Botões Padronizados (`GameButton`) e Ícones por Dinâmica

Documento de referência visual para **RF07 / CA07 / D01 / D02** da SDD `2026-12-22_frontend-botoes-padronizados-e-icones-por-jogo.md`.

Todas as opções compartilham os requisitos base:
- Componente único `GameButton` (`primary`, `secondary`, `ghost`, `danger`, `icon`) nos tamanhos `sm`, `md`, `lg`, com estados `hover`, `disabled`, `loading` e ícones SVG integrados (sem `→` ou `⬇` inline nos rótulos).
- Alvo de clique/toque garantido `>= 44px` em qualquer dispositivo (toque ou ponteiro fino) e espaçamento `>= 8px`, sem overflow horizontal em `360px`.
- 100% baseado em tokens/tema (claro e escuro) com contraste WCAG AA, alinhado à **Opção A — Lousa Limpa Estruturada** (`docs/mockups/consistencia-telas-de-jogo.md`).
- Conjunto de **12 ícones vetoriais exclusivos** em SVG puro (`currentColor`, `aria-hidden="true"` quando decorativo):
  1. `team_battle` — Escudo dividido / duelo de equipes
  2. `classic` — Raio (velocidade e streak)
  3. `collective_challenge` — Círculo / alvo cooperativo unido
  4. `tug_of_war` — Corda tensa com nó central e puxões opostos
  5. `memory_game` — Par de cartas sobrepostas
  6. `gameshow_quiz` — Holofote / microfone de auditório
  7. `open_the_box` — Caixa surpresa com laço
  8. `anagram` — Blocos de letras embaralhadas (`A`/`B`)
  9. `speaking_cards` — Balão de fala com ondas sonoras
  10. `unjumble` — Blocos de frase com seta de ordenação
  11. `flash_cards` — Cartão frente/verso com seta de virada 3D
  12. `spin_the_wheel` — Roleta segmentada com ponteiro superior

---

## Opção A — Cápsula Limpa Lousa (Badge de Ícone + Botões Estruturados `rounded-xl`) *(Recomendada)*

Foco em **legibilidade imediata na lousa e no celular**, mantendo coerência direta com `GameStatusBar` e `GameScoreBoard` da Opção A de consistência.

- **Card de Dinâmica (Lobby):**
  - Ícone (`24px`–`28px`) dentro de cápsula quadrada arredondada (`h-11 w-11 rounded-xl`) à esquerda do título e subtítulo.
  - Estado padrão: cápsula com fundo suave neutro/índigo (`bg-indigo-50 text-indigo-700` / dark `bg-indigo-950/60 text-indigo-300`), borda do card `border-2 border-slate-200` (ou `--arena-border`).
  - Estado selecionado: cápsula preenchida em índigo (`bg-indigo-600 text-white`), borda do card `border-indigo-600 bg-indigo-50/70`.
  - Menções fora do card (badge do Lobby, cabeçalho de Resultados, lista do Histórico): ícone `16px` (`h-4 w-4`) alinhado à esquerda do rótulo dentro da pílula/badge existente.
- **Botões (`GameButton`):**
  - `primary`: `rounded-xl`, preenchimento índigo (`bg-indigo-600 text-white shadow-sm hover:bg-indigo-500`).
  - `secondary`: `rounded-xl`, superfície limpa com borda `1px` (`border-slate-300 bg-white text-slate-800` / `--arena-surface` e `--arena-border` na Arena).
  - `ghost`: `rounded-xl`, fundo transparente com hover sutil e alvo `>= 44px` garantido.
  - `danger`: `rounded-xl`, vermelho semântico sólido em confirmações destrutivas ou borda/fundo suave de alerta em ações de saída da Arena.
  - `icon`: quadrado `h-11 w-11` (`44×44px`) com cantos `rounded-xl`.

```text
[ Cards de Dinâmica — Lobby ]
+--------------------------------------+  +--------------------------------------+
| [ ⚡ ] Clássico / Relâmpago          |  | [██] Cabo de Guerra      [Selecion.] |
|        Bônus de velocidade e streak  |  | [🪢] Duelo lado a lado na lousa      |
+--------------------------------------+  +--------------------------------------+

[ Variantes de Botão (>= 44px) ]
[ ▶ Iniciar Jogo ]   [ ↓ Exportar PPTX ]   [ ✎ Revisar (10) ]   [ Encerrar ]   [ ✕ ]
   (primary)            (secondary)            (secondary)        (danger)    (icon)
```

---

## Opção B — Tecla Tátil Duotone (Acento Cromático por Dinâmica + Borda Espessa `border-2`)

Foco em **alto reconhecimento por cor na lousa** e aparência tátil de botões de console educacional.

- **Card de Dinâmica (Lobby):**
  - Ícone (`28px`) em cápsula `h-12 w-12 rounded-2xl` com **cor semântica por categoria de dinâmica** (ex.: índigo para quiz clássico/equipes, esmeralda para coletivo/fala, âmbar para gameshow/abrir a caixa, violeta para memória/flash cards, ciano/rosa para anagrama/roleta).
  - Menções fora do card: badge também herda o ícone e o tom suave da categoria da dinâmica.
- **Botões (`GameButton`):**
  - Todos com `border-2` marcada para sensação de "botão físico" em telas touch; `icon` em formato circular (`rounded-full h-11 w-11`).
  - Destaque ativo com anel de foco `ring-2` e contraste elevado no modo escuro.

```text
[ Cards de Dinâmica — Lobby (cápsulas coloridas por categoria) ]
+--------------------------------------+  +--------------------------------------+
| ( 🎁 ) Abrir a Caixa   [âmbar]       |  | ( 🎡 ) Roleta da Sorte   [violeta]   |
|        Escolha um número na lousa    |  |        Gire para sortear a questão   |
+--------------------------------------+  +--------------------------------------+

[ Variantes de Botão (border-2 tátil, icon circular) ]
[ ▶ Iniciar Jogo ]   [ ↓ Exportar PPTX ]   [   Fechar   ]   [ ✕ Encerrar ]   ( ⚙ )
   (primary)            (secondary 2px)       (ghost)         (danger)      (icon)
```

---

## Opção C — Minimalista Direto (Ícone Sem Cápsula + Botões Flat Compactos)

Foco em **densidade de informação** e menor ruído visual, aproximando a densidade de cabeçalhos com muitos botões no desktop e celular.

- **Card de Dinâmica (Lobby):**
  - Ícone `24px` (`h-6 w-6`) renderizado diretamente ao lado do título **sem caixa/cápsula ao redor**; card selecionado recebe barra lateral `border-l-4 border-indigo-600` em vez de destaque forte de fundo.
- **Botões (`GameButton`):**
  - Estilo flat (`shadow-none`, `rounded-lg`), sem sombras, bordas sutis `1px`.
  - No desktop/ponteiro fino, botões `sm` mantêm altura visual compacta (`36px`) com **área clicável expandida invisível (`44×44px`)** para cumprir RNF02/CA06/CA09 sem inflar barras de cabeçalho.

```text
[ Cards de Dinâmica — Lobby (ícone direto sem cápsula) ]
| ⚡ Clássico / Relâmpago              |  || 🪢 Cabo de Guerra
| Bônus de velocidade e streak         |  || Duelo lado a lado na lousa

[ Variantes de Botão (flat + hit-area expandida >= 44px) ]
[ ▶ Iniciar Jogo ]  [ ↓ Exportar PPTX ]  [ Revisar (10) ]  [ Encerrar ]  [✕]
   (primary flat)     (secondary flat)       (ghost)        (danger)    (icon)
```

---

## Comparativo Rápido para Decisão (D01 e D02)

| Critério | Opção A (Cápsula Limpa) | Opção B (Tátil Duotone) | Opção C (Minimalista Flat) |
|---|---|---|---|
| **Ícone no Card** | Cápsula `44px` uniforme (índigo quando ativo) | Cápsula `48px` com cor por categoria de dinâmica | Ícone `24px` direto sem cápsula |
| **Botões** | `rounded-xl`, `border` `1px`, sombra sutil no `primary` | `rounded-xl`, `border-2` tátil, `icon` circular | `rounded-lg` flat, sem sombra, compacto visualmente |
| **Aderência ao sistema atual** | Alta — segue direto `consistencia-telas-de-jogo.md` (Opção A) | Média — introduz paleta categórica por jogo | Alta — mais conservadora/densa |
| **D02 (Estilo dos 12 SVGs)** | `outline` (`strokeWidth=2`, padrão `GameIcons.tsx`) ou `filled` (`OptionShapeIcon.tsx`) ou híbrido | Mesma escolha possível | Mesma escolha possível |
