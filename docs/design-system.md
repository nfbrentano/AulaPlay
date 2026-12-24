# Guia de interface do AulaPlay

Os valores ficam em um só arquivo: [`apps/lousa-viva/src/lib/design-tokens.ts`](../apps/lousa-viva/src/lib/design-tokens.ts). O Tailwind gera as variáveis CSS e as classes a partir dele, e os testes conferem o contraste. Para mudar uma cor, mude ali.

## Como usar

- Use a classe do token (`bg-surface`, `text-content`). Ela já troca com o tema: não acrescente `dark:`.
- Em `style` ou SVG, use a variável: `var(--color-primary)`.
- Não use opacidade em token (`bg-primary/50`): o Tailwind ignora. Um teste acusa.
- Não escreva cor hexadecimal em `.tsx`. Um teste acusa.

## Cores

| Preciso de | Classe |
|---|---|
| Fundo da página | `bg-page` |
| Cartão, painel, janela | `bg-surface` |
| Texto principal | `text-content` |
| Texto de apoio | `text-content-muted` |
| Divisória ou contorno de cartão | `border-line` |
| Contorno de campo | `border-line-control` |
| Ação principal | `bg-primary text-on-primary hover:bg-primary-hover` |
| Destaque violeta | `bg-accent text-on-primary hover:bg-accent-hover` |
| Sucesso, resposta correta | `bg-success text-on-success hover:bg-success-hover` |
| Atenção | `bg-warning text-on-warning hover:bg-warning-hover` |
| Erro, excluir, encerrar | `bg-danger text-on-danger hover:bg-danger-hover` |
| Barra ou linha de gráfico positiva (sem texto em cima) | `bg-success-graphic` |
| Anel de foco | `outline-focus` |

O palco projetado e as telas do aluno usam a família da Arena: `bg-arena-page`, `bg-arena-surface`, `text-arena-content`, `text-arena-muted`, `border-arena-line`.

## Texto

Use a escala do Tailwind, de `text-xs` (12px) para cima. Texto menor que 12px não é permitido.

| Uso | Classe |
|---|---|
| Etiqueta, dica, legenda | `text-xs` |
| Texto comum, botão | `text-sm` |
| Campo no celular (evita zoom automático) | `text-base` |
| Título de cartão | `text-lg` ou `text-xl` |
| Título de página | `text-2xl` ou maior |

## Espaço e forma

- **Espaçamento:** a escala do Tailwind, em passos de 4px. Entre itens, `gap-2` ou `gap-3`; dentro de cartão, `p-5` ou `p-6`.
- **Raio:** `rounded-control` (botão e campo), `rounded-card` (cartão e janela), `rounded-pill` (etiqueta).
- **Sombra:** `shadow-card` (cartão e botão), `shadow-raised` (menu), `shadow-overlay` (janela).
- **Camada:** `z-raised`, `z-sticky`, `z-header`, `z-popover`, `z-overlay`, da mais baixa para a mais alta.

Telas antigas ainda usam raios, sombras e cinzas do Tailwind direto. Troque pelos tokens quando mexer nelas.

## Componentes

| Caso | Componente |
|---|---|
| Botão ou link com cara de botão | `GameButton` |
| Ação principal da tela (só uma) | `GameButton variant="primary"` |
| Ação secundária | `GameButton variant="secondary"` |
| Ação discreta | `GameButton variant="ghost"` |
| Excluir ou encerrar | `GameButton variant="danger"` |
| Só ícone (exige `aria-label`) | `GameButton variant="icon"` |
| Ícone de interface | `UiIcons` |
| Ícone de dinâmica | `DynamicIcon` |

Exemplo, um cartão com botão:

```tsx
<section className="rounded-card border border-line bg-surface p-5 shadow-card">
  <h2 className="text-lg font-bold text-content">Título</h2>
  <p className="mt-2 text-sm text-content-muted">Explicação curta.</p>
  <GameButton variant="primary" className="mt-4">Continuar</GameButton>
</section>
```

## Exceções

- **Alternativas A a D:** cor e forma vêm de `lib/option-palette.ts`. Use sempre as duas juntas.
- **Equipes:** a cor é dado do jogo (`TEAM_PRESETS` em `lib/game-engine.ts`) e pode ser escolhida pelo professor.
- **Roleta:** `WHEEL_SLICE_COLORS` e `WHEEL_FRAME_COLORS`, em `design-tokens.ts`.
- **Barra do navegador:** `themeColor`, em `app/layout.tsx`, lê o token `primary`.
- **`globals.css`:** ainda tem cores próprias em animações, tabela, impressão e no indicador de carregamento.
