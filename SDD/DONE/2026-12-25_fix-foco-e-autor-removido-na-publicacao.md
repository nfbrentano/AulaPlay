# [FIX] Foco na biblioteca e autor removido na janela de publicação

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-25 · **Atualizada em:** 2026-12-25
> **Nota de conclusão:** não foi ouvido com um leitor de tela real.

## Detalhes da Atividade

- **O que precisa ser feito:** Manter o foco do teclado onde o professor está depois de copiar, curtir ou fechar uma janela, e mostrar "Autor removido" na publicação de uma cópia de quem foi excluído.
- **Problema e evidência:** Na validação do PR 29, com emuladores, o foco voltou para o início da página depois de curtir, copiar e fechar a prévia. A janela de publicação mostrou o nome de um autor excluído, embora o jogo seja publicado sem ele.
- **Impacto de não fazer:** Quem usa teclado precisa percorrer a página de novo a cada ação, e a tela mostra algo diferente do que será publicado.
- **Para quem é destinado:** Professor que usa a biblioteca, em especial só com teclado.
- **História de usuário:** Como professor que usa o teclado, quero continuar de onde estava depois de cada ação, para não perder tempo.
- **Como saberemos que deu certo:** Depois de cada uma dessas ações, o foco continua no controle que a iniciou.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | A janela de publicação mostra "Autor removido" para o autor original excluído | P1 | CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Fechar uma janela devolve o foco a quem a abriu, mesmo quando a janela sai da página | P0 | CA01 |
| RNF02 | Copiar e curtir não tiram o foco do botão, e não repetem a ação enquanto ela corre | P0 | CA02 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/use-accessible-dialog.ts`, `LibraryClient.tsx`, `LikeButton.tsx`, `DeckLibrary.tsx` e `ui/GameButton.tsx`

### Recursos necessários

- Emuladores do Firestore e do login, só para validação local

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o foco em "Ver perguntas", quando abro e fecho a janela, então o foco volta ao mesmo botão.
- [x] **CA02:** Dado o foco em "Copiar para mim" ou "Curtir", quando aciono, então o foco continua no botão e a ação acontece uma vez.
- [x] **CA03:** Dado uma cópia cujo autor original foi excluído, quando abro a publicação, então vejo "Autor removido".

## O que a atividade não inclui

- Foco depois de retirar um jogo: motivo: o cartão deixa de existir
- Teste com leitor de tela real: motivo: já pendente no CA21 da biblioteca

### Considerado para o futuro (P2)

- Levar o foco ao próximo cartão depois de uma retirada

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | N/A: nenhuma | dev | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Janela que sai da página | unit + manual | CA01 | Abrir e desmontar a janela | Fechada antes de sair; foco devolvido |
| CT02 | Copiar e curtir pelo teclado | manual (emulador) | CA02 | Acionar com Enter | Foco no botão |
| CT03 | Publicar cópia de autor excluído | manual (emulador) | CA03 | Abrir a publicação | "Autor removido" |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/__tests__/dialog-focus.test.ts`
- Protótipo / mockup: N/A: sem mudança visual
- Discussões relacionadas: `SDD/2026-12-24_feat-biblioteca-da-escola.md` (CA07, CA21)
- Referências de design: N/A
- Requisitos originais: validação do PR 29 em 2026-12-25
- Issue / PR relacionado: a preencher após abrir o PR
