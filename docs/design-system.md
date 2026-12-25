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

## Página

Toda tela fora do jogo usa `PageShell` (um `<main>`, margens seguras e largura) e `PageHeader` (voltar à esquerda, marca no centro, menu à direita, `h1` abaixo). As ações da tela vêm depois do cabeçalho; atalhos para outras telas ficam no menu.

| `width` | Largura | Uso |
|---|---|---|
| `focus` | 448px | Formulário e tela do aluno |
| `reading` | 768px | Texto longo |
| `panel` (padrão) | 1152px; 1440px a partir de 1536px | Telas do professor |
| `stage` | até 1792px | Palco do jogo, a partir de 1536px |

## Componentes

| Caso | Componente |
|---|---|
| Botão ou link com cara de botão | `GameButton` |
| Ação principal da tela (só uma) | `GameButton variant="primary"` |
| Ação secundária | `GameButton variant="secondary"` |
| Ação discreta | `GameButton variant="ghost"` |
| Excluir ou encerrar | `GameButton variant="danger"` |
| Só ícone (exige `aria-label`) | `GameButton variant="icon"` |
| Campo de texto, senha, seleção, área de texto ou arquivo | `Field` |
| Janela | `Dialog` |
| Confirmar antes de excluir ou encerrar | `ConfirmDialog` |
| Tela, cartão ou lista carregando | `LoadingState` |
| Lista sem itens | `EmptyState` |
| Falha ao carregar ou página não encontrada | `ErrorState` |
| Conexão que caiu ou voltou | `ConnectionNotice` |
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

### Campo

`Field` liga rótulo, ajuda e erro ao controle. Repasse `control` ao elemento:

```tsx
<Field label={t.login.emailLabel} hint="Use o e-mail da escola." error={error}>
  {(control) => <input {...control} type="email" value={email} onChange={onChange} />}
</Field>
```

- Rótulo em cima, ajuda e erro embaixo. O erro diz como corrigir.
- Use `labelHidden` só quando o contexto já mostra o que é o campo, como uma busca.
- Caixa de marcar, botão de opção e cor não usam `Field`: ponha o controle dentro do `<label>` ou dê a ele um `aria-label`.

### Janela

`Dialog` prende o foco, fecha com Esc ou clique fora e devolve o foco a quem abriu. Abaixo de 640px sobe de baixo; acima, abre no centro ou, com `placement="side"`, na lateral.

- Ações no `footer`, com a principal por último.
- Passe `busy` enquanto salva ou apaga: a janela não fecha no meio.
- Toda ação que exclui ou encerra passa por `ConfirmDialog`. O botão diz o que acontece ("Excluir baralho", "Manter baralho"), nunca só "OK". O que dá para desfazer, como desativar, não precisa.

### Estados de tela

```tsx
if (loading) return <LoadingState label={t.history.loadingText} />;
if (failed)
  return (
    <ErrorState
      title={t.history.loadError}
      description={t.errors.checkConnection}
      actions={<GameButton onClick={reload}>{t.common.retry}</GameButton>}
    />
  );
if (items.length === 0) return <EmptyState title={t.history.emptyTitle} />;
```

- `LoadingState` só aparece depois de 300 ms, mas já ocupa o espaço, para nada piscar nem pular.
- `ErrorState` exige `actions`: sempre há como tentar de novo ou sair.
- Sem conexão, o Firestore devolve lista vazia em vez de erro. Ao listar, chame `assertListReachedServer`, senão a tela diz "nada aqui" para quem tem dados.
- O texto do erro passa por `toUserMessage` (`lib/user-message.ts`): o detalhe técnico vai para o console, nunca para a tela.
- Ícone é `UiIcons`, não um caractere como ☰ ou ✓. Um teste barra o caractere.
- Textos: siga o [guia de voz e tom](voz-e-tom.md).

### Onde `<button>` cru é permitido

A lista por arquivo fica em `src/__tests__/form-and-dialog.test.ts`; um botão cru novo faz o teste falhar.

| Caso | Onde |
|---|---|
| Peça de jogo: alternativa, carta, caixa, letra, palavra, roleta, terminal, senha do cofre, equipe no placar | `ArenaStageContent`, `TugOfWarStage`, `StudentControllerClient`, `CryptoHackStudentPanels`, `MemoryBoardClient`, `OpenTheBoxBoard`, `AnagramBoard`, `UnjumbleBoard`, `GameshowBonusStage`, `SpinWheelStage`, `GameScoreBoard` |
| Imagem que abre ampliada | `ArenaStageContent`, `FlashCardsStage`, `SpeakingCardsStage` |
| Aba (`role="tab"`) | `AdminClient` |
| Item de menu | `SavedDecksOrganizer` |
| Cartão ou linha de escolha (dinâmica, idioma da tradução) | `LobbyClient` |

## Exceções

- **Alternativas A a D:** cor e forma vêm de `lib/option-palette.ts`. Use sempre as duas juntas.
- **Equipes:** a cor é dado do jogo (`TEAM_PRESETS` em `lib/game-engine.ts`) e pode ser escolhida pelo professor.
- **Roleta:** `WHEEL_SLICE_COLORS` e `WHEEL_FRAME_COLORS`, em `design-tokens.ts`.
- **Barra do navegador:** `themeColor`, em `app/layout.tsx`, lê o token `primary`.
- **`globals.css`:** ainda tem cores próprias em animações, tabela, impressão e no indicador de carregamento.
