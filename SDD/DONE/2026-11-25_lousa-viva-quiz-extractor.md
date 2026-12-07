# [FEAT] Pipeline QuizExtractor em 3 Camadas (Determinístico + Fallback IA + Cache)

> **Status:** Concluído
> **Autor:** Equipe Stacy Add-ons · **Revisor:** Equipe Stacy Add-ons · **Criada em:** 2026-11-25 · **Atualizada em:** 2026-11-25

## Detalhes da Atividade

- **O que precisa ser feito:** Desenvolver o motor `QuizExtractor` capaz de receber qualquer `CanonicalLessonPayload` e produzir automaticamente um `GameDeck` jogável por meio de 3 camadas em cascata — (1) extração estruturada direta, (2) parser heurístico determinístico em português focado nos slides finais (ex.: slides 17–22) e (3) fallback/enriquecimento via Gemini Flash com Structured Output — protegido por cache baseado em hash SHA-256 do conteúdo.
- **Problema e evidência:** O acervo da E-Stacy possui +8.700 aulas com variações de formatação nos slides finais de perguntas (alternativas em texto livre, gabarito no slide seguinte ou consolidado no último slide, questões abertas ou aulas curtas sem quiz). Sem um extrator resiliente, o professor precisaria montar o jogo manualmente, quebrando a proposta de valor "1 clique para jogar".
- **Impacto de não fazer:** Grande parte das aulas do acervo falharia ao virar jogo ou exigiria chamadas caras e lentas de LLM mesmo quando as perguntas já existem estruturadas nos slides.
- **Para quem é destinado:** Professores que desejam transformar qualquer aula da E-Stacy em jogo instantâneo sem configuração manual.
- **História de usuário:** Como professor, quero que o sistema reconheça automaticamente as perguntas e gabaritos dos slides finais da minha aula (ou gere perguntas fiéis ao conteúdo quando não houver quiz pronto), para iniciar o jogo em segundos sem editar nada.
- **Como saberemos que deu certo:** Taxa de conversão automática `>= 90%` sobre um conjunto de 15 aulas variadas (fixtures reais/simuladas); latência `< 50ms` para extração determinística/cache hit e `< 5s` no P95 para fallback IA; `0` chamadas de LLM quando Camadas 1+2 resolverem >= 3 questões válidas.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Calcular `contentHash` (SHA-256 dos slides normalizados + versão do extrator) e consultar/gravar cache no `SessionStore` antes de executar extração (TTL `24h` determinístico, `7 dias` para IA). | P0 | CA01 |
| RF02 | **Camada 1 (Estruturado):** Extrair diretamente slides que contenham `structuredQuiz`, suportando múltipla escolha (2–4 opções) e Verdadeiro/Falso, marcando `confidence: "high"`. | P0 | CA02 |
| RF03 | **Camada 2 (Heurística PT-BR):** Identificar slides de quiz (priorizando `kind === "quiz"` e terço final da aula, ex.: slides 17–22), extrair enunciado e alternativas (`A)`..`D)`, `a.`..`d.`, `Verdadeiro/Falso`), e parear gabaritos no mesmo slide, no slide imediatamente seguinte ou em slide consolidado de gabarito ao final. | P0 | CA03, CA04, CA05 |
| RF04 | Propagar `imageUrl` do slide da pergunta (já convertida para o proxy) e vincular códigos BNCC encontrados no slide ou metadados da aula à respectiva `GameQuestion`. | P1 | CA03 |
| RF05 | **Camada 3 (Fallback/Enriquecimento IA):** Acionar Gemini Flash (`@google/genai`) com Structured Output JSON **apenas** quando Camadas 1+2 produzirem `< 3` questões completas: modo `ai_assisted` (completa gabarito/alternativas de perguntas abertas preservando enunciados) ou `ai_generated` (gera 6 questões fiéis a partir dos slides expositivos). | P0 | CA06, CA07 |
| RF06 | Marcar questões geradas ou completadas pela Camada 3 com `confidence: "needs_review"` para sinalização discreta ao professor no Lobby. | P1 | CA06, CA07 |
| RF07 | **Degradação Graciosa:** Se a Camada 3 falhar por timeout (`> 8s`) ou erro da API de IA, retornar questões parciais válidas da Camada 2 marcadas como `needs_review` (ou HTTP `503 AI_EXTRACTION_UNAVAILABLE` se 0 questões existirem). | P0 | CA08 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Extração via Camadas 1/2 (determinística) e Cache Hit devem executar em `< 50ms` (P95). | P0 | CA01, CA02, CA03 |
| RNF02 | Chamada da Camada 3 deve ter timeout duro de `8000ms` via `AbortController`, `temperature: 0.2` e validação estrita da saída contra `GameQuestionSchema`. | P0 | CA06, CA08 |
| RNF03 | Enunciados gerados pela IA devem ter no máximo `180` caracteres e alternativas no máximo `90` caracteres para garantir legibilidade à distância na lousa; proibido gerar alternativas do tipo "Todas as anteriores" ou "Nenhuma das anteriores". | P1 | CA07 |
| RNF04 | Camada 3 **nunca** deve ser invocada quando Camadas 1+2 já produzirem `>= 3` questões completas com gabarito (controle de custo). | P0 | CA02, CA03 |

### Dependências técnicas

- `SDD/2026-11-25_lousa-viva-setup-e-contratos.md` (`CanonicalLessonPayload`, `GameDeck`, `GameQuestion`, `SessionStore`).
- SDK oficial `@google/genai` configurado com chave de API no servidor (`GEMINI_API_KEY`).

### Recursos necessários

- Chave de API `GEMINI_API_KEY` configurada no ambiente do servidor (com quota para modelo Flash).
- Banco de fixtures de teste com pelo menos 10 cenários reais/simulados de slides da E-Stacy (estruturado, slides 17–22, gabarito intercalado, V/F, discursivas e somente conteúdo).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um payload idêntico submetido duas vezes ao `QuizExtractor`, quando a segunda chamada ocorre dentro do TTL do cache, então o `GameDeck` é retornado do cache em `< 50ms` sem executar o parser novamente nem acionar a API de IA.
- [x] **CA02:** Dado uma aula com 5 slides contendo `structuredQuiz` completos, quando executada pelo `QuizExtractor`, então retorna `extractionMode: "deterministic"`, 5 questões com `confidence: "high"`, e `0` chamadas à Camada 3 (IA).
- [x] **CA03:** Dado uma aula de 22 slides onde os slides 17–21 contêm perguntas em texto livre com alternativas `A) B) C) D)` (e imagem no slide 18) e o slide 22 contém `"Gabarito: 1-B, 2-D, 3-A, 4-C, 5-B"`, quando processada, então o parser extrai as 5 questões com os gabaritos corretos, preserva a imagem na questão 2, propaga código BNCC quando presente e não chama a IA.
- [x] **CA04:** Dado slides intercalados onde o slide 17 traz a pergunta com alternativas `a. b. c. d.` e o slide 18 traz `"Resposta correta: C — A fotossíntese ocorre nos cloroplastos"`, quando processados, então o extrator pareia corretamente `correctOptionId: "C"` e popula `explanation` com o texto justificativo.
- [x] **CA05:** Dado um slide com formato Verdadeiro ou Falso (`"Verdadeiro ou Falso?"` + `"Gabarito: Falso"`), quando processado pela Camada 2, então gera questão com `type: "true_false"`, exatamente 2 opções (`A: Verdadeiro`, `B: Falso`) e `correctOptionId: "B"`.
- [x] **CA06:** Dado uma aula cujos slides 18–20 contêm 3 perguntas abertas/discursivas (sem alternativas), quando processada, então aciona a Camada 3 em modo `ai_assisted`, retorna 3 questões de múltipla escolha preservando os temas originais, validadas pelo schema Zod e marcadas com `confidence: "needs_review"`.
- [x] **CA07:** Dado uma aula com 12 slides exclusivamente expositivos (sem nenhuma pergunta), quando processada, então aciona a Camada 3 em modo `ai_generated`, gera 6 questões em PT-BR adequadas à série da aula, com enunciados `<= 180` caracteres, alternativas `<= 90` caracteres, sem "Todas/Nenhuma das anteriores", marcadas como `confidence: "needs_review"`.
- [x] **CA08:** Dado que a API do Gemini retorna erro `500` ou excede timeout de `8s`, quando a Camada 2 já havia encontrado 2 questões com alternativas (sem gabarito), então o extrator degrada graciosamente retornando essas 2 questões com `confidence: "needs_review"` sem lançar exceção não tratada; se não havia nenhuma questão extraível, retorna erro estruturado `AI_EXTRACTION_UNAVAILABLE`.
- [x] **CA09:** Dado um payload contendo apenas 1 slide de capa sem conteúdo textual relevante (ex.: `"Aula 1"`), quando submetido ao extrator, então **não** deve gerar perguntas inventadas sem base e deve retornar erro `NO_EXTRACTABLE_CONTENT` (HTTP `422`).

## O que a atividade não inclui

- Edição manual de perguntas pela interface (drawer de revisão do professor): motivo: outra iniciativa (coberta na SDD de Lobby e Arena).
- Geração de novas imagens por IA para ilustrar questões: motivo: fora do escopo do MVP (reaproveitamos as +59 mil imagens já presentes nos slides da E-Stacy).
- Suporte a questões de associação de colunas, ordenação ou nuvem de palavras: motivo: considerado para V2 (P2).

### Considerado para o futuro (P2)

- Ajuste de dificuldade das questões geradas pela IA (Fácil / Médio / Desafio) selecionável no Lobby.
- Pré-aquecimento em lote (*batch pre-warming*) do cache para as 500 aulas mais acessadas do acervo da E-Stacy.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | Qual é o número mínimo desejado de questões geradas no modo `ai_generated` (5, 6 ou 8)? | PO | Não (padrão definido em `6`, configurável por constante) | Padrão `6` questões |
| D02 | Existem exemplos reais (anonimizados) de 5 a 10 aulas da `beta.e-stacy.com.br` para calibrar os regexes da Camada 2? | PO | Não (iniciamos com fixtures sintéticos baseados no padrão slides 17–22 e calibramos depois) | A coletar na Semana 1 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Cache hit determinístico por `contentHash` | unit | CA01 | Invocar `extractor.extract(fixture)` 2 vezes com spy no parser e no client LLM. | 1ª chamada executa pipeline; 2ª retorna do cache em `< 50ms` com 0 chamadas extras aos spies. |
| CT02 | Extração Camada 1 (`structuredQuiz`) sem chamar IA | unit | CA02 | Passar fixture com 5 slides estruturados e spy no `AiFallbackLayer`. | `extractionMode === "deterministic"`, 5 questões `high`, spy de IA chamado 0 vezes. |
| CT03 | Parser heurístico padrão slides 17–22 + gabarito consolidado | unit | CA03 | Passar fixture de 22 slides com gabarito no slide 22, imagem no slide 18 e código `EF06CI05`. | 5 questões corretas, imagem e BNCC vinculados, 0 chamadas à IA. |
| CT04 | Pareamento de pergunta e gabarito em slides intercalados | unit | CA04 | Passar slides 17 (pergunta `a. b. c. d.`) e 18 (`Resposta correta: C — ...`). | Questão pareada com `correctOptionId: "C"` e `explanation` populada. |
| CT05 | Extração de questão Verdadeiro ou Falso | unit | CA05 | Passar slide V/F com gabarito `"Falso"`. | `type: "true_false"`, 2 opções e `correctOptionId: "B"`. |
| CT06 | Enriquecimento `ai_assisted` com mock/contrato LLM | integração | CA06 | Passar fixture com 3 perguntas abertas e mock estruturado do Gemini Flash. | Retorna 3 questões `multiple_choice` válidas no Zod com `extractionMode: "ai_assisted"` e `confidence: "needs_review"`. |
| CT07 | Geração `ai_generated` a partir de aula expositiva | integração | CA07 | Passar aula de 12 slides sem quiz e validar saída (com mock e teste manual real com Gemini Flash). | 6 questões em PT-BR respeitando limites de caracteres e proibição de "Todas as anteriores". |
| CT08 | Falha e timeout da IA com degradação graciosa | unit | CA08 | Simular timeout de `9s` no client Gemini (a) com 2 questões parciais na Camada 2 e (b) com 0 questões. | Em (a) retorna 2 questões `needs_review`; em (b) retorna erro `AI_EXTRACTION_UNAVAILABLE`. |
| CT09 | Rejeição de slide vazio / sem conteúdo pedagógico | unit | CA09 | Submeter aula com 1 slide `"Aula 1"`. | Lança/retorna `NO_EXTRACTABLE_CONTENT` sem acionar a IA. |

## URL Complementar

- Documentação técnica: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md) (Seção 6 — Motor de Extração Inteligente)
- Protótipo / mockup: N/A (módulo puramente de backend/pipeline).
- Discussões relacionadas: [2026-11-25_lousa-viva-setup-e-contratos.md](./2026-11-25_lousa-viva-setup-e-contratos.md)
- Referências de design: N/A
- Requisitos originais: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md)
- Issue / PR relacionado: A criar na sprint 1.
