# [FIX] Espaço no botão focado e rótulos das alternativas na revisão

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-24

> **Nota de conclusão:** CA01, CA03, CA04 e CA05 conferidos no navegador local, sem Firebase; CA02 (Anagrama) conferido só por teste. Falta leitor de tela. Sem PR e sem publicação.

## Detalhes da Atividade

- **O que precisa ser feito:** fazer Espaço e Enter acionarem o botão que o usuário focou pelo teclado e dar nome aos campos de texto das alternativas na revisão de perguntas.
- **Problema e evidência:** auditoria de acessibilidade de 2026-12-24: na Arena, com o foco no botão "Ajustes", a barra de espaço pausa o jogo em vez de abrir o menu; na revisão de perguntas, o axe apontou 20 campos sem rótulo (4 alternativas × 5 perguntas).
- **Impacto de não fazer:** quem usa só teclado não consegue acionar botões da Arena com Espaço; quem usa leitor de tela não sabe qual alternativa está editando.
- **Para quem é destinado:** professor que usa teclado, controle de apresentação ou leitor de tela.
- **História de usuário:** Como professor, quero que o teclado acione o que está em foco e que cada campo diga o que é, para conduzir e revisar o jogo sem mouse.
- **Como saberemos que deu certo:** Espaço no botão focado abre o menu sem pausar; 0 violações `label` do axe na revisão de perguntas.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Espaço e Enter em controle focado pelo teclado acionam o controle, sem disparar atalho do jogo | P0 | CA01, CA02 |
| RF02 | Depois de um clique, os atalhos do jogo continuam como antes | P0 | CA03 |
| RF03 | Cada campo de texto de alternativa tem nome com a letra da alternativa, em pt-BR e en-US | P0 | CA04 |
| RF04 | Nos Flash Cards, Espaço no cartão focado vira o cartão uma única vez | P0 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | `typecheck`, `lint` e `test` com 0 erros | P0 | CA06 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/arena-view-model.ts`, `ArenaClient.tsx`, `AnagramBoard.tsx`, `FlashCardsStage.tsx`, `QuestionReviewDrawer.tsx`, `lib/i18n/`

### Recursos necessários

- N/A: usa o app local com a aula de demonstração.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o foco chegou a um botão da Arena pelo teclado, quando o professor pressiona Espaço, então o botão é acionado e o jogo não pausa nem revela.
- [x] **CA02:** Dado que o foco chegou a um botão pelo teclado no Anagrama completo, quando o professor pressiona Enter, então o botão é acionado e a resposta não é verificada.
- [x] **CA03:** Dado que o professor acabou de clicar em um botão da Arena, quando pressiona Espaço, então o atalho do jogo age como antes e o botão não é acionado de novo.
- [x] **CA04:** Dado que a revisão de perguntas está aberta, quando o leitor de tela chega a um campo de alternativa, então ouve "Texto da alternativa A" (ou B, C, D) no idioma ativo.
- [x] **CA05:** Dado que o cartão dos Flash Cards está focado, quando o professor pressiona Espaço, então o cartão vira uma vez.
- [x] **CA06:** Dado que a correção foi feita, quando os comandos de verificação rodam, então terminam com 0 erros.

## O que a atividade não inclui

- Desligar atalhos de uma tecla, títulos de página, controle aninhado dos Flash Cards, contraste e nomes acessíveis: motivo: demais achados da auditoria, cobertos pela SDD de acessibilidade.
- Outros campos ou telas: motivo: a auditoria só apontou as alternativas.

### Considerado para o futuro (P2)

- Componente `Field` comum para os formulários.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | N/A: comportamento definido pelo padrão de botões do HTML, preservando o fluxo de quem usa o mouse | dev | Não | — | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Espaço em botão focado por teclado | unit + manual | CA01 | Tab até "Ajustes", Espaço | Menu abre; jogo segue |
| CT02 | Enter em botão no Anagrama | unit | CA02 | Alvo botão, sem clique prévio | Tecla é do botão |
| CT03 | Espaço após clique | unit + manual | CA03 | Clicar em "+15s", Espaço | Pausa; não soma de novo |
| CT04 | Campos das alternativas | manual | CA04 | Abrir revisão e rodar axe | 0 violações `label` |
| CT05 | Flash Cards | manual | CA05 | Tab até o cartão, Espaço | Vira uma vez |
| CT06 | Verificação | integração | CA06 | Rodar os comandos | 0 erros |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/lib/arena-view-model.ts`
- Protótipo / mockup: N/A: sem mudança visual.
- Discussões relacionadas: auditoria `docs/auditoria-acessibilidade-2026-12-24.md` (ainda não versionada) e SDD de acessibilidade de 2026-12-24
- Referências de design: WCAG 2.1.1 e 4.1.2
- Requisitos originais: pedido de 2026-12-24 — corrigir os achados graves da auditoria.
- Issue / PR relacionado: preencher após abrir o PR.
