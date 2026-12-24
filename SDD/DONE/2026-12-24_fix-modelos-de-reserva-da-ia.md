# [FIX] Modelos de reserva da IA que respondem com chaves novas

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-24
> **Nota de conclusão:** validada por testes e com a API real: com um modelo principal aposentado, a sequência foi 404, 503 e sucesso no `gemini-3.1-flash-lite`, em 3,1s. Nenhum modelo da reserva respondeu 404; a sobrecarga (503) apareceu em alguns deles. **Não publicada.**

## Detalhes da Atividade

- **O que precisa ser feito:** Trocar os modelos de reserva do Gemini por modelos que respondem hoje e mostrar o erro certo quando todos falham.
- **Problema e evidência:** Em 2026-12-24, com uma chave nova, `gemini-2.5-flash` e `gemini-2.5-flash-lite` responderam 404 ("no longer available to new users") e `gemini-3.8-flash` passou de 40s em duas tentativas. Quando o modelo principal falhou, a importação levou cerca de 31s e caiu em verdadeiro ou falso, o reforço falhou e a mensagem culpou o `gemini-2.5-flash`, que não era o modelo do professor.
- **Impacto de não fazer:** Uma falha passageira do modelo principal vira falha da importação ou do reforço, com uma mensagem que manda o professor trocar o que não está errado.
- **Para quem é destinado:** Professor com chave do Gemini.
- **História de usuário:** Como professor, quero que outro modelo assuma quando o principal falhar, para gerar as perguntas sem precisar mexer no painel.
- **Como saberemos que deu certo:** Cada modelo de reserva responde 200 a um pedido de teste com a chave nova (quando não está sobrecarregado) e nenhum responde 404.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | A reserva do navegador é, nesta ordem: `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-flash-lite-latest`, `gemini-3.5-flash`, com o modelo do professor na frente | P0 | CA01 |
| RF02 | A reserva do servidor segue a mesma ordem e também passa adiante quando o modelo responde 404 | P1 | CA02 |
| RF03 | Se todos falharem, a mensagem é a do primeiro modelo tentado (o do professor) | P0 | CA03 |
| RF04 | Um 404 passa ao próximo modelo sem espera | P2 | CA04 |
| RF05 | O painel não oferece os modelos 2.5 e oferece o `gemini-3.1-flash-lite` | P1 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Continuam no máximo 4 tentativas no navegador e 3 no servidor | P0 | CA01 |
| RNF02 | Chave inválida (401/403) continua falhando na primeira tentativa | P0 | CA06 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/client-ingest.ts`, `apps/lousa-viva/src/lib/ai-providers.ts`
- `packages/quiz-extractor/src/layer3-ai.ts`

### Recursos necessários

- Chave do Gemini para conferir quais modelos respondem

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o modelo padrão, quando ele falha por sobrecarga, então o próximo pedido vai ao `gemini-3.1-flash-lite`.
- [x] **CA02:** Dado o servidor, quando o modelo responde 404, então o próximo da lista é tentado.
- [x] **CA03:** Dado que todos os modelos falham, quando o erro aparece, então ele é o do primeiro modelo tentado.
- [x] **CA04:** Dado um modelo que responde 404, quando há outro na lista, então ele é tentado sem espera.
- [x] **CA05:** Dado o painel de chaves, quando abro a lista de modelos do Gemini, então não vejo nenhum 2.5.
- [x] **CA06:** Dado uma chave inválida, quando gero perguntas, então há uma única chamada e o erro aparece.

## O que a atividade não inclui

- Mudar o tempo limite de 8s da rota local do servidor: motivo: não afeta o site publicado
- Trocar o modelo já salvo nas chaves cadastradas: motivo: a reserva cobre o modelo que saiu do ar
- Repetir o mesmo modelo antes de passar à reserva: motivo: a reserva já resolve a falha passageira

### Considerado para o futuro (P2)

- Buscar a lista de modelos disponíveis na API em vez de fixá-la no código

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Manter o `gemini-3.8-flash` como opção no painel, mesmo lento nos testes? A proposta é manter só como opção, fora da reserva | PO | Não | Fica só como opção (proposta adotada) | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Ordem da reserva | unit | CA01 | Simular 503 no principal | Segundo pedido ao 3.1-flash-lite |
| CT02 | 404 no servidor | unit | CA02 | Simular erro 404 no primeiro | Tenta o segundo |
| CT03 | Todos falham | unit | CA03 | 503 no principal, 404 nos demais | Mensagem do principal |
| CT04 | 404 sem espera | unit | CA04 | Simular 404 e medir a espera | Sem atraso |
| CT05 | Painel | unit | CA05 | Ler as opções de modelo | Sem 2.5 |
| CT06 | Chave inválida | unit | CA06 | Simular 401 | Uma chamada |
| CT07 | Modelos reais | manual | CA01 | Pedir a cada modelo da reserva | Nenhum 404 |

## URL Complementar

- **Documentação técnica:** `apps/lousa-viva/src/lib/client-ingest.ts`; desativações em https://ai.google.dev/gemini-api/docs/deprecations
- **Protótipo / mockup:** N/A
- **Discussões relacionadas:** Teste com IA real em 2026-12-24
- **Referências de design:** N/A
- **Requisitos originais:** Pedido de correção dos modelos de reserva
- **Issue / PR relacionado:** N/A até abrir o PR
