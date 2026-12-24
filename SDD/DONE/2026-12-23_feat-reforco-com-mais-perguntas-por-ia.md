# [FEAT] Reforço de uma pergunta só ganha novas perguntas por IA

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-24
> **Nota:** conferida por testes com a IA simulada, no navegador (caminho sem chave, "Jogar só com a pergunta original" e selo "Nova (IA)") e, em 2026-12-24, uma vez com IA real (`gemini-3.5-flash-lite`): 4 perguntas novas sobre o mesmo conceito, em português, em 2,9s. A qualidade foi conferida só nesse exemplo, sem avaliação de professor. A reserva de modelos foi corrigida em `2026-12-24_fix-modelos-de-reserva-da-ia.md`. Publicada em 2026-12-24 pelo PR 13.

## Detalhes da Atividade

- **O que precisa ser feito:** Quando o reforço tiver uma única pergunta errada, chamar a IA para criar outras sobre o mesmo assunto e montar um jogo com elas.
- **Problema e evidência:** Hoje o quiz de reforço tem uma pergunta por erro (`generateReinforcementQuestionsWithKeyClient`: `desiredCount = Math.min(10, attentionStats.length)`). Com um erro só, o jogo tem uma única pergunta, tanto em "Criar Quiz de Reforço" quanto em "Gerar Variações com IA".
- **Impacto de não fazer:** O reforço acaba em segundos, não testa se a turma entendeu o conceito e não funciona bem em dinâmicas que pedem várias perguntas, como memória ou roleta.
- **Para quem é destinado:** Professor que aplica o reforço logo depois da partida.
- **História de usuário:** Como professor, quero que um único erro vire um jogo com várias perguntas sobre aquele assunto, para a turma praticar o conceito de ângulos diferentes.
- **Como saberemos que deu certo:** Com 1 erro e chave de IA ativa, o reforço abre no lobby com 5 perguntas (a original e 4 novas) em até 30s.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Com exatamente 1 pergunta em Pontos de Atenção, os dois botões de reforço pedem à IA 4 perguntas novas | P0 | CA01, CA02 |
| RF02 | O baralho leva a pergunta original primeiro e depois as novas, sobre o mesmo conceito, variando o ângulo (definição, aplicação, exemplo, por quê) | P0 | CA01, CA03 |
| RF03 | As novas seguem assunto, ano, código BNCC e idioma do baralho original, e usam os fatos da aula quando disponíveis | P0 | CA03 |
| RF04 | Perguntas repetidas ou inválidas são descartadas | P0 | CA04 |
| RF05 | Sem chave, com erro da IA ou após 30s, avisar e permitir jogar só com a original | P0 | CA05, CA06 |
| RF06 | No lobby, as perguntas criadas pela IA aparecem identificadas para revisão, antes de iniciar | P1 | CA07 |
| RF07 | Se o enunciado ou as alternativas originais não estiverem disponíveis, nunca criar alternativas de preenchimento como "Alternativa correta (B)" | P1 | CA08 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Só o enunciado, a explicação, o assunto e os fatos da aula vão para a IA; nenhum apelido ou dado de aluno | P0 | CA09 |
| RNF02 | Um clique gera no máximo uma chamada de geração; o botão fica ocupado enquanto espera | P0 | CA10 |
| RNF03 | Textos novos em pt-BR e en-US | P0 | CA05 |

### Dependências técnicas

- `ResultsClient.tsx` (`handleCreateReinforcementQuiz`), `ReviewMissedModal.tsx`
- `lib/client-ingest.ts` (`generateReinforcementQuestionsWithKeyClient`: hoje pede 1 por conceito e só em português)
- `lib/deck-portability.ts` (`buildReinforcementDeckFromSummary`: hoje, havendo perguntas da IA, a original fica de fora)
- Depende de `[FIX] Pergunta sem resposta não é pergunta errada`, que define o que conta como erro

### Recursos necessários

- Chave de IA ativa do professor (já cadastrada no Admin) para o teste manual

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que só uma pergunta foi errada e há chave de IA, quando clico em "Criar Quiz de Reforço", então o lobby abre com 5 perguntas, a original em primeiro. _(com a IA simulada)_
- [x] **CA02:** Dado o mesmo cenário, quando clico em "Gerar Variações de Reforço com IA", então o resultado também tem 5 perguntas. _(com a IA simulada)_
- [x] **CA03:** Dado uma pergunta de Ciências, 6º ano, em português, quando as novas são geradas, então tratam do mesmo conceito, com o mesmo código BNCC e idioma. _(conferido o que é enviado à IA, não a qualidade do que ela devolve)_
- [x] **CA04:** Dado que a IA devolve uma pergunta igual à original ou sem 4 alternativas, quando o baralho é montado, então ela fica de fora. _(no 1º e 2º anos são aceitas 3 alternativas, como pede a regra do ano)_
- [x] **CA05:** Dado que não há chave de IA, quando peço o reforço, então vejo o motivo e posso jogar só com a original.
- [x] **CA06:** Dado que a IA falha, demora mais de 30s ou não devolve nada válido, quando o reforço termina, então não há tela travada e posso tentar de novo ou jogar só com a original. _(demora e falha conferidas por teste, não na tela)_
- [x] **CA07:** Dado um reforço com perguntas da IA, quando abro "Revisar Perguntas", então sei quais foram criadas pela IA e posso editar ou excluir antes de iniciar. _(selo conferido com um baralho importado; editar e excluir já existiam)_
- [x] **CA08:** Dado que o baralho original não está disponível, quando peço o reforço, então nenhum jogo é criado com alternativas de preenchimento. _(vale também para o reforço com 2 ou mais erros)_
- [x] **CA09:** Dado uma partida com apelidos de alunos, quando a IA é chamada, então o texto enviado não contém nenhum apelido.
- [x] **CA10:** Dado que clico duas vezes seguidas, quando a geração está em andamento, então há uma única chamada.
- [x] **CA11:** Dado que duas ou mais perguntas foram erradas, quando peço o reforço, então o comportamento continua o de hoje. _(continua igual, exceto quando o baralho original não está disponível (ver CA08))_

## O que a atividade não inclui

- Mudar o reforço com 2 ou mais erros: motivo: o pedido é sobre o caso de uma pergunta
- Gerar imagens para as novas perguntas: motivo: custo e tempo sem necessidade para o reforço
- Corrigir as respostas da IA automaticamente: motivo: a revisão é do professor

### Considerado para o futuro (P2)

- Deixar o professor escolher quantas perguntas gerar
- Completar até um mínimo também quando houver 2 ou 3 erros
- Perguntas abertas, sem alternativas, para debate

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O total de 5 perguntas (1 original + 4 novas) está bom? | PO | Não | Sim, 5 perguntas (proposta adotada) | 2026-12-24 |
| D02 | "Questionamentos" inclui perguntas abertas para debate? A proposta usa múltipla escolha, que funciona em todas as dinâmicas (em Cartas de Fala as alternativas ficam ocultas) | PO | Não | Só múltipla escolha (proposta adotada) | 2026-12-24 |
| D03 | "Criar Quiz de Reforço" pode consumir a chave de IA sem um segundo aviso quando houver 1 erro? A proposta é sim, com o texto do botão informando | PO | Não | Sim, sem segundo aviso; o botão informa que usa IA (proposta adotada) | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Um erro, com chave | integração | CA01, CA02 | Simular resposta da IA com 4 perguntas | Baralho com 5, original primeiro |
| CT02 | Assunto e idioma | unit | CA03 | Inspecionar o texto enviado à IA em pt-BR e en-US | Conceito, ano, BNCC e idioma presentes |
| CT03 | Resposta ruim | unit | CA04 | IA devolve repetida e incompleta | Descartadas |
| CT04 | Sem chave e falha | integração | CA05, CA06 | Sem chave; erro; demora | Aviso e opção de jogar com 1 |
| CT05 | Revisão | manual | CA07 | Abrir "Revisar Perguntas" | Perguntas da IA identificadas |
| CT06 | Sem original | unit | CA08 | Montar sem baralho original | Sem alternativas de preenchimento |
| CT07 | Privacidade | unit | CA09 | Partida com apelidos | Nenhum apelido no texto |
| CT08 | Clique duplo | unit | CA10 | Disparar duas vezes | Uma chamada |
| CT09 | Dois erros | unit | CA11 | Reforço com 2 erros | Igual ao atual |

## URL Complementar

- **Documentação técnica:** `apps/lousa-viva/src/lib/client-ingest.ts`, `apps/lousa-viva/src/lib/deck-portability.ts`
- **Protótipo / mockup:** N/A
- **Discussões relacionadas:** Revisão de UI/UX no navegador local em 2026-12-23
- **Referências de design:** N/A
- **Requisitos originais:** Pedido de sugestões de melhoria de UI/UX
- **Issue / PR relacionado:** https://github.com/nfbrentano/AulaPlay/pull/13
