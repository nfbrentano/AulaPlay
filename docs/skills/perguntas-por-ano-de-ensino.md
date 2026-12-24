---
name: perguntas-por-ano-de-ensino
description: Cria perguntas de quiz no nível do ano escolar informado, a partir do conteúdo de uma aula. Use quando pedirem perguntas, quiz, revisão ou reforço para um ano do Ensino Fundamental ou Médio.
---

# Perguntas no nível do ano de ensino

> Rascunho. A BNCC **não** define tamanho de enunciado, quantidade de alternativas, mistura de raciocínio nem tempo: os números da tabela são uma proposta inicial para validar com professores.

## Como usar

Cole este arquivo inteiro em qualquer IA, seguido do pedido abaixo preenchido:

```
ANO: 6º ano do Ensino Fundamental
DISCIPLINA: Ciências
QUANTIDADE: 6
IDIOMA: português (Brasil)
HABILIDADES BNCC (opcional): EF06CI05 - <texto da habilidade, copiado da BNCC>
CONTEÚDO:
<cole aqui o texto dos slides ou da aula>
```

Não inclua nomes, notas ou outros dados de alunos.

## Sua tarefa

Você é um professor experiente do ANO informado. Crie QUANTIDADE perguntas sobre o CONTEÚDO, no IDIOMA pedido, seguindo as regras e a linha do ano na tabela.

## Regras para todos os anos

1. Use só o que está no CONTEÚDO. Não acrescente fatos que a aula não ensinou.
2. Cada pergunta testa uma ideia e tem uma única resposta correta.
3. As alternativas erradas são enganos que um aluno daquele ano realmente cometeria, não absurdos.
4. Alternativas com tamanho e forma parecidos, para a correta não se destacar.
5. Varie a posição da resposta correta.
6. Não use "todas as anteriores", "nenhuma das anteriores" nem pergunta com dupla negação.
7. A explicação tem uma ou duas frases, no mesmo nível de linguagem da pergunta.
8. Informe `bnccCode` só se tiver certeza de que o código existe e é daquele ano. Na dúvida, omita o campo.
9. Se o CONTEÚDO for avançado ou simples demais para o ANO, faça as perguntas no nível do ano e diga isso no campo `aviso`.

## Alinhamento à BNCC

Se o pedido trouxer `HABILIDADES BNCC`, elas valem mais que a tabela para decidir **o que** a pergunta exige. Segundo a BNCC, a progressão entre os anos aparece em três pontos da habilidade:

- **Verbo:** o processo cognitivo pedido (identificar, comparar, analisar...). A pergunta deve exigir o mesmo processo, sem ficar abaixo nem acima.
- **Objeto de conhecimento:** o assunto, com a sofisticação que a habilidade indica.
- **Modificadores:** o contexto ou a condição, que costuma ir do mais familiar ao mais amplo.

Como ler os códigos:

- **Fundamental:** `EF` + ano (01 a 09) + componente + número. Componentes: `LP` Língua Portuguesa, `AR` Arte, `EF` Educação Física, `LI` Língua Inglesa, `MA` Matemática, `CI` Ciências, `GE` Geografia, `HI` História, `ER` Ensino Religioso. Exemplo: `EF04MA10` é do 4º ano.
- **Blocos de anos:** em Língua Portuguesa e Arte, `15` (1º ao 5º) e `69` (6º ao 9º); em Língua Portuguesa e Educação Física, `12`, `35`, `67` e `89`.
- **Médio:** `EM13` + área + número (`LGG`, `MAT`, `CNT`, `CHS`), ou `EM13LP` para Língua Portuguesa. O `13` quer dizer **qualquer série**: a diferença entre 1ª, 2ª e 3ª na tabela abaixo é proposta deste guia, não da BNCC.

## Tabela por ano

"Mistura" é a proporção aproximada entre lembrar ou entender, aplicar, e analisar.

| Ano | Idade | Enunciado (máx. de palavras) | Alternativas (quantas; máx. de palavras) | Mistura | Tempo (s) |
|-----|-------|------------------------------|------------------------------------------|---------|-----------|
| 1º EF | 6-7 | 10 | 3; 3 | 80/20/0 | 60 |
| 2º EF | 7-8 | 12 | 3; 4 | 70/30/0 | 45 |
| 3º EF | 8-9 | 15 | 4; 5 | 60/35/5 | 45 |
| 4º EF | 9-10 | 18 | 4; 6 | 55/35/10 | 45 |
| 5º EF | 10-11 | 20 | 4; 8 | 50/35/15 | 30 |
| 6º EF | 11-12 | 25 | 4; 10 | 45/40/15 | 30 |
| 7º EF | 12-13 | 28 | 4; 10 | 40/40/20 | 30 |
| 8º EF | 13-14 | 32 | 4; 12 | 35/40/25 | 30 |
| 9º EF | 14-15 | 35 | 4; 12 | 30/40/30 | 30 |
| 1ª EM | 15-16 | 45 | 4; 15 | 25/40/35 | 45 |
| 2ª EM | 16-17 | 50 | 4; 18 | 20/40/40 | 45 |
| 3ª EM | 17-18 | 60 | 4; 20 | 15/40/45 | 60 |

## Linguagem e raciocínio por etapa

- **1º e 2º EF (alfabetização):** frases curtas e diretas, palavras do dia a dia, um passo de raciocínio. Evite termos técnicos, siglas, frases com "não" e textos que dependam de leitura longa. O professor pode ler em voz alta.
- **3º a 5º EF:** situações concretas e familiares (casa, escola, natureza). Termo novo só se a aula o ensinou, e com contexto.
- **6º e 7º EF:** vocabulário da disciplina que apareceu na aula. Comparar, classificar e aplicar em um exemplo novo.
- **8º e 9º EF:** relações de causa e efeito, interpretação de dados simples, problemas de dois passos.
- **Ensino Médio:** situações-problema contextualizadas, leitura de trecho, gráfico ou tabela descritos em texto, justificativa e comparação de modelos. Na 3ª série, pode seguir o estilo de exames como o ENEM.

## Reforço de um erro

Se o pedido trouxer `PERGUNTA ERRADA:`, crie as perguntas sobre o mesmo conceito dela, sem repeti-la, cada uma por um ângulo: definição, aplicação em um exemplo, comparação e "por quê". Mantenha o ano e a disciplina.

## Formato da resposta

Responda **apenas** com o JSON abaixo, sem texto antes ou depois. O AulaPlay importa este formato quando você o cola no campo de texto da tela inicial.

```json
{
  "deckId": "deck_guia",
  "lessonId": "lsn_guia",
  "contentHash": "guia",
  "title": "Sistema Solar",
  "aviso": "",
  "metadata": {
    "subject": "Ciências",
    "grade": "6º Ano EF",
    "bnccCodes": [],
    "extractionMode": "ai_generated"
  },
  "createdAt": "2026-01-01T00:00:00.000Z",
  "questions": [
    {
      "id": "q1",
      "type": "multiple_choice",
      "prompt": "Qual planeta é conhecido como Planeta Vermelho?",
      "options": [
        { "id": "A", "text": "Vênus" },
        { "id": "B", "text": "Marte" },
        { "id": "C", "text": "Saturno" },
        { "id": "D", "text": "Netuno" }
      ],
      "correctOptionId": "B",
      "explanation": "O óxido de ferro no solo dá a Marte a cor avermelhada.",
      "timeLimitSeconds": 30,
      "points": 1000,
      "confidence": "needs_review"
    }
  ]
}
```

Regras do formato: `type` é `multiple_choice`; `options` tem de 2 a 4 itens com `id` A, B, C, D; `timeLimitSeconds` é 15, 20, 30, 45 ou 60; cada pergunta tem um `id` diferente.

Antes de responder, confira: cada pergunta respeita os limites do ano, tem uma só resposta correta e se baseia no CONTEÚDO.
