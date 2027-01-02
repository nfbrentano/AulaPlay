# [FIX] Anúncio da posição no placar em equipes

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2027-01-01 · **Atualizada em:** 2027-01-01

## Detalhes da Atividade

- **O que precisa ser feito:** Fazer o anúncio para leitor de tela do placar, no aparelho do aluno, informar a posição da equipe quando a sala é em equipes.
- **Problema e evidência:** Em 2027-01-01, em produção (`ced87db`), a tela do aluno mostrava `#1` e o texto anunciado era `Placar: posição -. 1.178 pontos`. O anúncio usa `myRankingEntry?.rank` (posição individual), enquanto o número visível usa `myTeamStanding?.rank` em equipes.
- **Impacto de não fazer:** Quem usa leitor de tela não sabe a posição da própria equipe durante o jogo.
- **Para quem é destinado:** Alunos que usam leitor de tela.
- **História de usuário:** Como aluno que usa leitor de tela, quero ouvir a posição da minha equipe, para acompanhar o placar como os colegas.
- **Como saberemos que deu certo:** O anúncio e o número visível coincidem em 100% dos placares, em salas individuais e em equipes.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | O anúncio do placar usa a mesma posição mostrada na tela | P0 | CA01, CA02, CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | O texto segue o idioma da sala (pt-BR e en-US) | P1 | CA01 |

### Dependências técnicas

- `apps/lousa-viva/src/components/StudentControllerClient.tsx`

### Recursos necessários

- Uma sala de teste com 2 alunos.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que a sala é em equipes, quando o placar aparece, então o anúncio informa a mesma posição mostrada na tela.
- [x] **CA02:** Dado que a sala é individual, quando o placar aparece, então o anúncio continua informando a posição do aluno.
- [x] **CA03:** Dado que ainda não há posição calculada, quando o placar aparece, então o anúncio não lê um traço no lugar do número.

## O que a atividade não inclui

- Rever os demais anúncios da partida: motivo: fazem parte do CT08, que ainda pede leitor de tela real.

### Considerado para o futuro (P2)

- N/A: correção pontual.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | N/A: nenhuma dúvida aberta | dev | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Placar em equipes | unit/manual | CA01 | Jogar uma pergunta em equipes e inspecionar a região anunciada | Posição igual à da tela |
| CT02 | Placar individual | unit | CA02 | Renderizar o placar individual | Posição do aluno anunciada |
| CT03 | Sem posição | unit | CA03 | Renderizar o placar sem classificação | Nenhum `-` anunciado como posição |

## URL Complementar

- Documentação técnica: N/A
- Protótipo / mockup: N/A, não há interface nova
- Discussões relacionadas: CT08 do roteiro de validação
- Referências de design: N/A
- Requisitos originais: [validação manual](2026-12-25_chore-validacao-manual-das-features.md)
- Issue / PR relacionado: a preencher
