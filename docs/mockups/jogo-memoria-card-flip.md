# Mockups — Virada Real 3D do Card (Jogo da Memória)

Documento de referência visual para **D01 / CA05** da SDD `2026-12-22_frontend-jogo-memoria-virada-real-do-card.md`. Todas as opções usam exclusivamente os tokens existentes em `apps/lousa-viva/src/app/globals.css` (`--arena-surface`, `--arena-border`, `--arena-text`, `--arena-muted`) e a paleta Tailwind semântica já padronizada do projeto (`slate`, `indigo`, `amber`, `emerald` com suporte `dark:`).

---

## Opção A — Clássico Limpo de Lousa *(Recomendado)*

- **Verso (virado para baixo):**
  - Fundo `--arena-surface` (`#FFFFFF` claro / `#162036` escuro) com borda `border-2 border-slate-300 dark:border-slate-700`.
  - Centro com ícone `🃏` e micro-rótulo `VIRAR` em `text-slate-500 dark:text-slate-400`.
  - Hover fino em `indigo-400` / `indigo-50`.
- **Frente (revelado):**
  - `Pergunta`: `border-indigo-600 bg-indigo-50 text-indigo-950` (`dark:border-indigo-400 dark:bg-indigo-950/80 dark:text-indigo-100`).
  - `Resposta`: `border-amber-600 bg-amber-50 text-amber-950` (`dark:border-amber-400 dark:bg-amber-950/80 dark:text-amber-100`).
  - `Par encontrado`: `border-emerald-600 bg-emerald-50 text-emerald-900` (`dark:border-emerald-500 dark:bg-emerald-950/70 dark:text-emerald-100`) com selo `✓ PAR ENCONTRADO`.
- **Movimento do Flip:** `perspective: 1200px`, `transform: rotateY(180deg)` em `420ms cubic-bezier(0.22, 1, 0.36, 1)` (mesma curva dos Flash Cards).

```text
+-----------------------+       Flip 3D (Eixo Y)       +-----------------------+
|   --arena-surface     |     [rotateY 0 -> 180deg]    |  Pergunta (Indigo)    |
|                       |                              |  [ PERGUNTA ]         |
|          🃏           |   ========================>  |                       |
|        VIRAR          |   <========================  | Qual gás é absorvido  |
|  (borda slate-300/700)|       Volta após 1,5s        |   na fotossíntese?    |
+-----------------------+                              +-----------------------+
```

---

## Opção B — Verso Baralho Lúdico (Moldura Interna + Flip Elástico)

- **Verso (virado para baixo):**
  - Fundo indigo sutil (`bg-indigo-50/90 border-indigo-400` no claro · `dark:bg-indigo-950/80 dark:border-indigo-500/70` no escuro) com moldura interna pontilhada (`border border-dashed`) estilo carta de baralho e selo central `🃏 VIRAR`.
- **Frente (revelado):**
  - Superfície neutra `--arena-surface` com tarja superior colorida (`bg-indigo-600 text-white` para Pergunta, `bg-amber-600 text-white` para Resposta, `bg-emerald-600 text-white` para Par encontrado) para contraste máximo à distância.
- **Movimento do Flip:** `perspective: 1200px`, curva elástica `480ms cubic-bezier(0.34, 1.56, 0.64, 1)`.

```text
+-----------------------+       Flip Elástico (Y)      +-----------------------+
| .-------------------. |                              | [==== PERGUNTA ====]  |
| |  bg-indigo-50/90  | |                              |   --arena-surface     |
| |        🃏         | |   ========================>  |                       |
| |       VIRAR       | |                              | Qual gás é absorvido  |
| '-------------------' |                              |   na fotossíntese?    |
+-----------------------+                              +-----------------------+
```

---

## Opção C — Minimalista Compacto (Borda Lateral Colorida + Flip Rápido)

- **Verso (virado para baixo):**
  - Superfície `--arena-surface`, símbolo tipográfico `?` grande centralizado e borda `--arena-border` sem adornos (focado em grades com 16 cartas).
- **Frente (revelado):**
  - Fundo `--arena-surface` com indicador em borda esquerda espessa (`border-l-4 border-l-indigo-600` / `amber-600` / `emerald-600`) e selo discreto no canto superior esquerdo.
- **Movimento do Flip:** `perspective: 1000px`, transição ágil `320ms ease-in-out`.

```text
+-----------------------+        Flip Ágil (Y)         +-----------------------+
|   --arena-surface     |                              || Pergunta             |
|                       |                              ||                      |
|           ?           |   ========================>  || Qual gás é absorvido|
|                       |                              ||   na fotossíntese?   |
|    --arena-border     |                              || (barra lateral azul) |
+-----------------------+                              +-----------------------+
```
