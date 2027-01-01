# [FIX] Controles aparecem na impressão do relatório

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2027-01-01 · **Atualizada em:** 2027-01-01

## Detalhes da Atividade

- **O que precisa ser feito:** Tirar da impressão do relatório o seletor "Escola em uso" e os botões de reforço.
- **Problema e evidência:** Em 2027-01-01, em produção (`ced87db`), aplicando as regras `@media print` na tela de resultados de uma partida em equipes, o cartão "Pontos de atenção" ainda mostrava o seletor de escola, "Criar reforço" e "Gerar variações de reforço com IA". O bloco em `ResultsClient.tsx` não usa `no-print`.
- **Impacto de não fazer:** O relatório impresso ou salvo em PDF sai com controles que não funcionam no papel.
- **Para quem é destinado:** Professores que imprimem ou salvam o relatório.
- **História de usuário:** Como professor, quero imprimir o relatório só com os resultados, para entregar ou arquivar uma página limpa.
- **Como saberemos que deu certo:** 0 controles interativos na impressão do relatório.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | A impressão mostra os pontos de atenção sem seletor nem botões de reforço | P0 | CA01, CA02 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | A tela continua igual fora da impressão | P0 | CA02 |

### Dependências técnicas

- `apps/lousa-viva/src/components/ResultsClient.tsx`

### Recursos necessários

- Uma partida com ao menos uma pergunta abaixo de 70% de acerto.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um relatório com pontos de atenção, quando o professor imprime, então não saem o seletor de escola nem os botões de reforço, e as perguntas continuam na página.
- [x] **CA02:** Dado o mesmo relatório na tela, quando o professor o abre, então o seletor e os botões continuam disponíveis.

## O que a atividade não inclui

- Redesenhar o relatório impresso: motivo: baixo impacto.

### Considerado para o futuro (P2)

- N/A: correção pontual.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | N/A: nenhuma dúvida aberta | dev | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Impressão com pontos de atenção | manual | CA01 | Imprimir ou salvar em PDF, em equipes e individual | Nenhum controle na página |
| CT02 | Tela | manual | CA02 | Abrir o mesmo relatório | Controles presentes |

## URL Complementar

- Documentação técnica: N/A
- Protótipo / mockup: N/A, não há interface nova
- Discussões relacionadas: CT05 do roteiro de validação
- Referências de design: N/A
- Requisitos originais: [validação manual](2026-12-25_chore-validacao-manual-das-features.md)
- Issue / PR relacionado: a preencher
