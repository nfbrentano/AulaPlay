# [FEAT] Quantidade personalizada de perguntas na geração com IA

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-26 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26 na `main` (PR #48, `2312e12`): `packages/quiz-extractor`, `ingest-document`, `ingest-vision`, `i18n`, `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Conferência visual no navegador (`CA01` / `CT03`) ficou diferida para `SDD/2026-12-25_chore-validacao-manual-das-features.md` (checagem local bloqueada por `EPERM` no Chrome DevTools).
> **Validação:** `packages/quiz-extractor` (`tsc`, `eslint`, 60/60 testes) e `apps/lousa-viva` (`tsc`, `eslint`, `ingest-document`, `ingest-vision`, `i18n` e `page-structure` — 26/26) passaram localmente; falta CT03 (conferência visual no preview).

## Detalhes da Atividade

- **O que precisa ser feito:** Adicionar uma quarta opção digitável ("Outra") ao seletor "Quantidade de perguntas (geração com IA)" na tela inicial (`LauncherClient.tsx`), permitindo ao professor escolher qualquer quantidade inteira entre `1` e `50` perguntas (alinhada ao limite máximo de perguntas por jogo).
- **Problema e evidência:** Hoje o seletor oferece apenas 3 opções fixas (`4`, `6` e `10`) e `MAX_AI_TARGET_COUNT` em `packages/quiz-extractor/src/types.ts` limita qualquer pedido em `10`, impedindo gerar jogos com quantidades intermediárias ou maiores (ex.: `8`, `12`, `15`, `20`).
- **Impacto de não fazer:** O professor que precisa de 15 ou 20 perguntas precisa gerar 10 e criar o restante manualmente, ou gerar 10 e apagar várias.
- **Para quem é destinado:** Professores que geram jogos a partir de arquivos, imagens ou texto com IA.
- **História de usuário:** Como professor, quero digitar a quantidade exata de perguntas no seletor de geração com IA, para montar jogos com o tamanho ideal para a minha aula.
- **Como saberemos que deu certo:** As 3 opções rápidas (`4`, `6 (padrão)`, `10`) continuam funcionando igual; a 4ª opção ("Outra") permite digitar um inteiro de `1` a `50`, valida entradas inválidas com mensagem clara em pt-BR/en-US, e o valor chega sem corte a `10` nos fluxos de ingestão (`client-ingest`, APIs e `QuizExtractor`).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Manter as opções rápidas `4`, `6 (padrão)` e `10` e adicionar uma quarta opção de rádio ("Outra" / "Custom") com campo numérico para digitar a quantidade desejada (`1` a `50`) | P0 | CA01, CA02 |
| RF02 | Exibir o campo numérico padronizado via componente `Field` logo abaixo do grupo quando a quarta opção está selecionada | P1 | CA01 |
| RF03 | Validar que a quantidade digitada é um número inteiro entre `1` e `50`; se vazia ou inválida ao enviar, exibir erro claro em pt-BR e en-US sem disparar a geração | P0 | CA03 |
| RF04 | Elevar `MAX_AI_TARGET_COUNT` de `10` para `50` (alinhado a `MAX_QUESTIONS_PER_GAME = 50` e `MAX_PUBLISHED_QUESTIONS = 50`), preservando o padrão `6` e o mínimo `1` | P0 | CA04 |
| RF05 | Garantir compatibilidade de `i18n` em pt-BR e en-US e usabilidade por teclado | P0 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Campo numérico via componente `Field` (`min-h-[44px]` e `text-base` para evitar zoom automático no iOS) | P1 | CA05 |
| RNF02 | Não altera `firestore.rules`, `firestore.indexes.json` nem o comportamento padrão da extensão do Chrome | P0 | CA04 |
| RNF03 | Não altera o comportamento quando o professor escolhe `4`, `6` ou `10` | P0 | CA01 |

### Dependências técnicas

- `packages/quiz-extractor/src/types.ts` (`MAX_AI_TARGET_COUNT` e `parseCustomAiTargetCount` opcional ou local)
- `apps/lousa-viva/src/components/LauncherClient.tsx`
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` e `apps/lousa-viva/src/lib/i18n/en-us.ts`
- `packages/quiz-extractor/src/__tests__/quiz-extractor.test.ts`
- `apps/lousa-viva/src/__tests__/ingest-document.test.ts`
- `apps/lousa-viva/src/__tests__/ingest-vision.test.ts`

### Recursos necessários

- N/A — alteração local coberta por testes unitários.

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado que estou na tela inicial, quando seleciono a opção "Outra" (ou clico/digito diretamente no campo numérico) e informo `15`, então a geração envia `targetCount: 15` e o aviso de imagens prontas exibe `15`. *(Implementado em `LauncherClient.tsx`; falta conferência visual no preview — CT03.)*
- [x] **CA02:** Dado que seleciono `4`, `6` ou `10`, quando gero o jogo, então o comportamento é idêntico ao atual.
- [x] **CA03:** Dado que seleciono "Outra" e deixo o campo vazio ou digito `0`, `51` ou `3.5`, quando tento importar/gerar, então vejo a mensagem de erro informando o intervalo de `1` a `50` e nenhuma requisição de IA é enviada.
- [x] **CA04:** Dado que uma chamada passa `targetCount: 15` ou `targetCount: 99` para `QuizExtractor`, `/api/ingest/document` ou `/api/ingest/vision`, quando o limite é aplicado, então `15` é preservado e `99` é limitado a `50`.
- [x] **CA05:** Dado o app em `pt-BR` ou `en-US` usando só teclado, quando alterno entre `4`, `6`, `10` e "Outra", então os rótulos, dica e erro estão traduzidos e o campo numérico é acessível por foco e `Tab`.

## O que a atividade não inclui

- Alterar o popup da extensão do Chrome (`packages/stacy-extension`): motivo: solicitação focada no seletor "Question count (AI generation)" do app web.
- Aumentar `MAX_QUESTIONS_PER_GAME` acima de `50`: motivo: o limite atual de jogo e da biblioteca da escola é `50`.
- Paginar/dividir a chamada de IA em lotes para pedidos muito grandes (ex.: 40–50 perguntas): motivo: manter mudança enxuta agora; provedores com limite menor de `max_tokens` continuam podendo retornar menos perguntas sem erro.

### Considerado para o futuro (P2)

- Levar a opção personalizada também para o popup da extensão do Chrome.
- Geração em lotes automáticos quando o professor pedir acima de 20 perguntas para provedores com janela de saída menor.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual deve ser o limite máximo para a quantidade digitada? | dev | Não | `50`, alinhado a `MAX_QUESTIONS_PER_GAME` e `MAX_PUBLISHED_QUESTIONS` | 2026-12-26 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Limite `1..50` no extrator e APIs | unit | CA04 | Atualizar e rodar `quiz-extractor.test.ts`, `ingest-document.test.ts` e `ingest-vision.test.ts` com `15` e `> 50` | `15` preservado; `99`/`60` limitado a `50` |
| CT02 | Validação do campo personalizado | unit | CA01, CA03 | Testar entradas válidas (`1`, `15`, `50`) e inválidas (`""`, `"0"`, `"51"`, `"3.5"`, `"abc"`) | Apenas inteiros `1..50` passam |
| CT03 | UI e i18n | unit + manual | CA01, CA02, CA05 | Rodar `i18n.test.ts` e conferir seletor nos dois idiomas no preview | Opções `4`, `6`, `10` e "Outra" acessíveis e traduzidas |

## URL Complementar

- Documentação técnica: `packages/quiz-extractor/src/types.ts`, `apps/lousa-viva/src/components/LauncherClient.tsx`
- Protótipo / mockup: N/A — segue o mesmo visual do `<fieldset>` existente
- Discussões relacionadas: solicitação do PO em 2026-12-26
- Referências de design: pills de rádio em `apps/lousa-viva/src/components/LauncherClient.tsx`
- Requisitos originais: "Question count (AI generation) — incluir uma quarta opçao de digitação para criar a quantidade deejada"
- Issue / PR relacionado: a preencher após abrir o PR
