# [UI] Cabo de guerra cabe na tela e dicas de teclado só onde há teclado

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-24
> **Nota:** conferida no navegador local em 1024x768, 1280x720 e 1366x768 (8 botões, o menor com 64px, sem sobreposição) e com emulação de toque. A corda encolhe primeiro: a altura mínima de 21% da tela agora só vale em telas a partir de uns 860px. **Não testada em lousa, projetor ou tablet real.** Publicada em 2026-12-24 pelo PR 13.

## Detalhes da Atividade

- **O que precisa ser feito:** Ajustar o cabo de guerra para as alturas comuns de lousa e projetor e esconder dicas de teclado em telas de toque.
- **Problema e evidência:** Em 1024x768 as alternativas das equipes se sobrepõem (a linha C/D cobre a A/B) e vazam do quadro; em 1366x768 passam da borda do quadro. Em celular, botões mostram "(Espaço)" e o rodapé lista atalhos.
- **Impacto de não fazer:** Na aula, uma equipe pode não conseguir ler ou tocar na alternativa.
- **Para quem é destinado:** Professor e alunos usando lousa digital, projetor, tablet ou celular.
- **História de usuário:** Como aluno na lousa, quero ver as quatro alternativas inteiras, para tocar na certa.
- **Como saberemos que deu certo:** Nenhuma sobreposição e botões com pelo menos 44px de altura em 1024x768, 1280x720 e 1366x768.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Painéis das equipes, corda e pergunta cabem sem sobreposição; a corda encolhe primeiro | P0 | CA01, CA02 |
| RF02 | Se mesmo assim não couber, a área rola em vez de cortar | P0 | CA03 |
| RF03 | Dicas de teclado somem em aparelho só de toque | P1 | CA04, CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Alternativas com alvo de toque de pelo menos 44px | P0 | CA01 |
| RNF02 | Atalhos de teclado continuam funcionando | P0 | CA05 |

### Dependências técnicas

- `TugOfWarStage.tsx`, `arena/ArenaFooter.tsx`, `arena/ArenaStageContent.tsx`

### Recursos necessários

- Lousa digital ou tablet para o teste manual

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado uma tela de 1024x768, quando jogo cabo de guerra, então as oito alternativas aparecem inteiras e sem sobreposição.
- [x] **CA02:** Dado uma tela de 1366x768, quando jogo cabo de guerra, então nenhum botão passa da borda do painel.
- [x] **CA03:** Dado uma pergunta e alternativas longas, quando o conteúdo não couber, então é possível rolar até todas. _(em 1024x768 com textos muito longos a área rolou e tudo ficou alcançável)_
- [x] **CA04:** Dado um aparelho só de toque, quando abro a arena, então não aparecem "(Espaço)" nem a lista de atalhos.
- [x] **CA05:** Dado um computador com teclado, quando pressiono as teclas atuais, então o jogo responde como hoje. _(testes de atalhos passam; os rótulos da roleta, da retomada e dos flash cards não foram abertos um a um)_

## O que a atividade não inclui

- Redesenhar o cabo de guerra: motivo: o problema é de espaço, não de visual
- Revisar as outras dinâmicas: motivo: a da memória foi conferida em 1366x768 e cabe; as demais pedem revisão própria

### Considerado para o futuro (P2)

- Revisão de todas as dinâmicas em 1024x768 com textos longos

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual a resolução real das lousas e projetores das escolas? | PO | Não |  |  |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Medir painéis em 1024x768 | manual | CA01 | Abrir o jogo e medir os botões | Sem sobreposição, 44px ou mais |
| CT02 | Medir painéis em 1366x768 | manual | CA02 | Idem | Botões dentro do painel |
| CT03 | Texto longo | manual | CA03 | Alternativas com 80 caracteres | Todas alcançáveis |
| CT04 | Toque | manual | CA04 | Emular aparelho de toque | Sem dicas de teclado |
| CT05 | Teclado | unit | CA05 | Rodar testes de atalhos | Passam |

## URL Complementar

- **Documentação técnica:** `apps/lousa-viva/src/components/TugOfWarStage.tsx`
- **Protótipo / mockup:** N/A
- **Discussões relacionadas:** Revisão de UI/UX no navegador local em 2026-12-23
- **Referências de design:** N/A
- **Requisitos originais:** Pedido de sugestões de melhoria de UI/UX
- **Issue / PR relacionado:** N/A até abrir o PR
