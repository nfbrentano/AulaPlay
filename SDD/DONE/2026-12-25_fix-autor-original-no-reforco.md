# [FIX] Autor original no reforço de um jogo da biblioteca

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-25 · **Atualizada em:** 2026-12-25

## Detalhes da Atividade

- **O que precisa ser feito:** O quiz de reforço criado a partir de um jogo da biblioteca deve manter o nome do autor original.
- **Problema e evidência:** Na validação do PR 29, com emuladores, "Jogar" em um jogo de um colega e "Criar quiz de reforço" salvou um baralho sem autor original. O CA13 de `SDD/2026-12-24_feat-biblioteca-da-escola.md` exige o autor. A tela de resultados remontava o jogo a partir da partida do aparelho sem copiar esse campo, no reforço e no registro do histórico.
- **Impacto de não fazer:** O crédito se perde, e o reforço publicado sai como se fosse de quem o gerou.
- **Para quem é destinado:** Professor que usa jogos da biblioteca.
- **História de usuário:** Como professor, quero que o reforço de um jogo de um colega continue com o nome de quem o fez, para o crédito não se perder.
- **Como saberemos que deu certo:** Todo reforço de um jogo com autor original é salvo com o mesmo autor.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | O reforço e o registro do histórico feitos na tela de resultados mantêm o autor original da partida | P0 | CA01, CA02 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | N/A: não muda desempenho, segurança nem a interface | P0 | |

### Dependências técnicas

- `apps/lousa-viva/src/components/ResultsClient.tsx` e `apps/lousa-viva/src/lib/deck-portability.ts`

### Recursos necessários

- Emuladores do Firestore e do login, só para validação local

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um jogo de um colega jogado pela biblioteca, quando crio o quiz de reforço, então o baralho salvo traz o autor original.
- [x] **CA02:** Dado um jogo meu, sem autor original, quando crio o reforço, então nenhum autor é acrescentado.

## O que a atividade não inclui

- Histórico salvo pela sala ao vivo por QR Code: motivo: o caminho é outro e a perda só foi vista no código, sem teste
- Foco que volta ao início da página na biblioteca e nome de autor excluído na janela de publicação: motivo: achados da mesma validação, sem relação com o reforço

### Considerado para o futuro (P2)

- Guardar o autor original também no histórico da sala ao vivo

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | N/A: nenhuma | dev | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Reforço de partida com autor original | unit + manual (emulador) | CA01 | Montar o reforço a partir da partida do aparelho | Autor mantido |
| CT02 | Reforço de partida própria | unit | CA02 | Montar o reforço sem autor na partida | Sem autor |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/__tests__/reinforcement.test.ts`
- Protótipo / mockup: N/A: sem mudança visual
- Discussões relacionadas: `SDD/2026-12-24_feat-biblioteca-da-escola.md` (RF09, CA13), PR 29
- Referências de design: N/A
- Requisitos originais: validação do PR 29 em 2026-12-25
- Issue / PR relacionado: a preencher após abrir o PR
