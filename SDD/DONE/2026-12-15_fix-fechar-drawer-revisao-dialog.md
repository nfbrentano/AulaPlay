# [FIX] Corrigir fechamento do Drawer de Revisão (`QuestionReviewDrawer`) ao clicar em Concluir

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-15 · **Atualizada em:** 2026-12-15

## Detalhes da Atividade

- **O que precisa ser feito:** Garantir que o `<dialog className="review-drawer">` de `QuestionReviewDrawer.tsx` fique oculto quando fechado (`!open`) e feche imediatamente ao clicar em **Concluir**, pressionar `Esc` ou clicar fora.
- **Problema e evidência:**
  - Relato do usuário em 2026-12-15: *"ao clicar em concluir não fecha o modal do lado direito"* (visível também no print de `/lobby/sess_48b9f6850cee`, onde o drawer aparecia fixo à direita mesmo sem backdrop modal ativo).
  - Causa raiz: `QuestionReviewDrawer.tsx:135` aplicava as classes Tailwind `flex` e `flex-col` diretamente na tag `<dialog>`. Como a classe utilitária `.flex { display: flex; }` possui prioridade maior que o estilo nativo do navegador `dialog:not([open]) { display: none; }`, o `<dialog>` permanecia visível na tela mesmo antes de abrir e após `dialogRef.current?.close()`, apesar de `globals.css:36` já restringir `display: flex; flex-direction: column;` a `dialog.review-drawer[open]`.
- **Impacto de não fazer:** O Editor do Baralho fica permanentemente preso sobre o lado direito do Lobby (`/lobby/[sessionId]`), impossibilitando fechar o modal pelo botão **Concluir** e cobrindo os controles de equipes.
- **Para quem é destinado:** Professores revisando ou editando questões no Lobby (`/lobby/[sessionId]`).
- **História de usuário:** Como professor editando perguntas no Lobby, quero fechar o Editor do Baralho ao clicar em "Concluir" para voltar à tela de configuração das equipes e iniciar o jogo.
- **Como saberemos que deu certo:**
  - `<dialog>` em `QuestionReviewDrawer.tsx` não possui `flex` nem `flex-col` fora do estado `[open]` (`dialog.review-drawer[open]` em `globals.css`).
  - Clicar em **Concluir** fecha o `<dialog>` nativo (`close()`) e garante `onClose()`, ocultando o drawer completamente (`display: none` nativo).
  - Teste automatizado impede regressão em qualquer `<dialog>` do app.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Restaurar ocultação nativa de `<dialog>` fechado em `QuestionReviewDrawer.tsx`:** remover `flex` e `flex-col` do `className` do elemento `<dialog>`, deixando `display: flex; flex-direction: column;` exclusivamente na regra `dialog.review-drawer[open]` de `globals.css`. | P0 | CA01, CA02 |
| RF02 | **Fechamento resiliente no botão Concluir:** ao clicar em **Concluir**, fechar `dialogRef.current` (se aberto) e acionar `onClose()` para manter o estado React (`drawerOpen`) sempre sincronizado. | P0 | CA01 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Prevenção de regressão em todos os `<dialog>`:** adicionar verificação automatizada garantindo que nenhum `<dialog>` em `QuestionReviewDrawer`, `ReviewMissedModal` ou `ArenaClient` use classes utilitárias de `display` (`flex`, `block`, `grid`, `inline-flex`) diretamente na tag `<dialog>`. | P0 | CA03 |

### Dependências técnicas

- `apps/lousa-viva/src/components/QuestionReviewDrawer.tsx`
- `apps/lousa-viva/src/app/globals.css`
- `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts`

### Recursos necessários

- Node 20+ / `corepack pnpm` e Firebase CLI.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o `QuestionReviewDrawer` aberto no Lobby, quando o professor clica em **Concluir** (ou pressiona `Esc` / clica no backdrop), então `dialog.open` passa para `false`, `onClose()` é executado e o drawer desaparece da tela (`display: none` nativo sem classe `.flex` sobrescrevendo).
- [x] **CA02 (estado inicial fechado):** Dado `/lobby/<sessionId>` recém-carregado com `open={false}`, então o drawer `<dialog>` permanece oculto até o professor clicar em **Revisar Perguntas**.
- [x] **CA03:** Todos os `<dialog>` do app passam na verificação automatizada contra classes de `display` incondicionais, e `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs` concluem com exit code `0`.

## O que a atividade não inclui

- Alteração do layout interno do `QuestionReviewDrawer` quando aberto: motivo: `dialog.review-drawer[open]` em `globals.css` já aplica `display: flex; flex-direction: column;`.

### Considerado para o futuro (P2)

- N/A (correção pontual de bug CSS/DOM).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | N/A | Dev | Não | Causa raiz verificada diretamente no CSS compilado e no DOM do `QuestionReviewDrawer`. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Ausência de `display` incondicional em `<dialog>` | unit | CA01, CA02, CA03 | Inspecionar `className` de todos os `<dialog>` em `QuestionReviewDrawer`, `ReviewMissedModal` e `ArenaClient`. | Nenhuma classe `flex`, `block`, `grid` ou `inline-flex` no `<dialog>`; apenas `[open]` define `display: flex`. |
| CT02 | Pipeline completo e export estático | CI / CLI | CA03 | Executar `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`. | Todos passam com exit code `0`. |

## URL Complementar

- Componente corrigido: [QuestionReviewDrawer.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/QuestionReviewDrawer.tsx)
- Regra `[open]` do dialog: [globals.css](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/app/globals.css)
