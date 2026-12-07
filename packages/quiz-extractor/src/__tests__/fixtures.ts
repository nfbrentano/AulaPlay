import type { CanonicalLessonPayload } from "@lousa-viva/contracts";

function makeExpositorySlides(
  count: number,
  subject: string,
  topic: string,
): CanonicalLessonPayload["slides"] {
  return Array.from({ length: count }, (_, idx) => {
    const slideNumber = idx + 1;
    if (slideNumber === 1) {
      return {
        index: 1,
        kind: "cover" as const,
        title: `${topic} — ${subject}`,
        bodyText: `Introdução aos conceitos fundamentais de ${topic} para sala de aula.`,
      };
    }
    return {
      index: slideNumber,
      kind: "content" as const,
      title: `${topic} (Parte ${slideNumber})`,
      bodyText: `Explicação detalhada sobre ${topic}, destacando fenômenos, exemplos práticos e relações essenciais no bloco ${slideNumber}.`,
      bulletPoints: [
        `Conceito chave ${slideNumber}.1 sobre ${topic}`,
        `Aplicação prática ${slideNumber}.2 em ${subject}`,
      ],
    };
  });
}

// Fixture 1 (CA02): 5 slides com structuredQuiz completos
export const fixtureStructured5: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "stacy_api",
  lesson: {
    id: "lsn_structured_5",
    title: "Cadeia Alimentar e Ecossistemas",
    subject: "Ciências",
    grade: "6º Ano EF",
    bnccCodes: ["EF06CI05"],
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(3, "Ciências", "Cadeia Alimentar"),
    ...[1, 2, 3, 4, 5].map((num) => ({
      index: num + 3,
      kind: "quiz" as const,
      title: `Desafio ${num}`,
      structuredQuiz: {
        question: `Qual organismo ocupa o nível trófico ${num} na cadeia alimentar?`,
        options: ["Produtor", "Consumidor primário", "Decompositor", "Consumidor secundário"],
        correctIndex: (num - 1) % 4,
        explanation: `Explicação pedagógica da questão ${num}.`,
      },
    })),
  ],
};

// Fixture 2 (CA03): 22 slides, perguntas 17–21 A) B) C) D), imagem slide 18, EF06CI05, gabarito consolidado slide 22
export const fixtureSlides17To22Consolidated: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "demo",
  lesson: {
    id: "lsn_solar_22",
    title: "Sistema Solar e Movimentos da Terra",
    subject: "Ciências",
    grade: "6º Ano EF",
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(16, "Ciências", "Sistema Solar"),
    {
      index: 17,
      kind: "quiz",
      title: "Questão 1",
      bodyText: [
        "Qual planeta é conhecido como Planeta Vermelho? (EF06CI05)",
        "A) Vênus",
        "B) Marte",
        "C) Saturno",
        "D) Netuno",
      ].join("\n"),
    },
    {
      index: 18,
      kind: "quiz",
      title: "Questão 2",
      imageUrl: "/api/media-proxy?url=https%3A%2F%2Fcdn.e-stacy.com.br%2Fsolar.png&sig=abc",
      bodyText: [
        "Observe a imagem das órbitas. Qual é o maior planeta do Sistema Solar?",
        "A) Terra",
        "B) Marte",
        "C) Saturno",
        "D) Júpiter",
      ].join("\n"),
    },
    {
      index: 19,
      kind: "quiz",
      title: "Questão 3",
      bodyText: [
        "Qual movimento da Terra origina os dias e as noites?",
        "A) Rotação",
        "B) Translação",
        "C) Precessão",
        "D) Nutação",
      ].join("\n"),
    },
    {
      index: 20,
      kind: "quiz",
      title: "Questão 4",
      bodyText: [
        "Quantos dias dura aproximadamente o movimento de translação da Terra?",
        "A) 24 dias",
        "B) 30 dias",
        "C) 365 dias",
        "D) 720 dias",
      ].join("\n"),
    },
    {
      index: 21,
      kind: "quiz",
      title: "Questão 5",
      bodyText: [
        "Qual astro é a estrela central do nosso Sistema Solar?",
        "A) Lua",
        "B) Sol",
        "C) Sirius",
        "D) Alfa Centauri",
      ].join("\n"),
    },
    {
      index: 22,
      kind: "answer_key",
      title: "Gabarito Final",
      bodyText: "Gabarito: 1-B, 2-D, 3-A, 4-C, 5-B",
    },
  ],
};

// Fixture 3 (CA04): Slides intercalados (a. b. c. d. + Resposta correta: C — ...)
export const fixtureInterleavedAnswerKeys: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "stacy_postmessage",
  lesson: {
    id: "lsn_interleaved",
    title: "Fotossíntese e Respiração Celular",
    subject: "Ciências",
    grade: "7º Ano EF",
    bnccCodes: ["EF07CI02"],
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(16, "Ciências", "Fotossíntese"),
    {
      index: 17,
      kind: "quiz",
      title: "Pergunta 1",
      bodyText: [
        "Em qual organela celular ocorre a fotossíntese?",
        "a. Mitocôndria",
        "b. Ribossomo",
        "c. Cloroplasto",
        "d. Lisossomo",
      ].join("\n"),
    },
    {
      index: 18,
      kind: "answer_key",
      bodyText: "Resposta correta: C — A fotossíntese ocorre nos cloroplastos",
    },
    {
      index: 19,
      kind: "quiz",
      title: "Pergunta 2",
      bodyText: [
        "Qual gás é absorvido pelas plantas durante a fotossíntese?",
        "a. Gás carbônico",
        "b. Gás hélio",
        "c. Nitrogênio",
        "d. Metano",
      ].join("\n"),
    },
    {
      index: 20,
      kind: "answer_key",
      bodyText: "Resposta correta: A — O CO2 é fixado na fase química",
    },
    {
      index: 21,
      kind: "quiz",
      title: "Pergunta 3",
      bodyText: [
        "Qual pigmento dá cor verde às folhas e capta luz solar?",
        "a. Hemoglobina",
        "b. Clorofila",
        "c. Melanina",
        "d. Queratina",
      ].join("\n"),
    },
    {
      index: 22,
      kind: "answer_key",
      bodyText: "Resposta correta: B — A clorofila absorve energia luminosa",
    },
  ],
};

// Fixture 4 (CA05): Verdadeiro ou Falso
export const fixtureTrueFalseMix: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "manual_import",
  lesson: {
    id: "lsn_tf_mix",
    title: "Estados Físicos da Água",
    subject: "Ciências",
    grade: "5º Ano EF",
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(4, "Ciências", "Estados da Água"),
    {
      index: 5,
      kind: "quiz",
      bodyText: "Verdadeiro ou Falso?\nA ebulição transforma água líquida em gelo.",
    },
    {
      index: 6,
      kind: "answer_key",
      bodyText: "Gabarito: Falso",
    },
    {
      index: 7,
      kind: "quiz",
      bodyText: "Verdadeiro ou Falso?\nA chuva se forma após a condensação do vapor de água.",
    },
    {
      index: 8,
      kind: "answer_key",
      bodyText: "Gabarito: Verdadeiro",
    },
    {
      index: 9,
      kind: "quiz",
      bodyText: "Verdadeiro ou Falso?\nO gelo é o estado gasoso da água.",
    },
    {
      index: 10,
      kind: "answer_key",
      bodyText: "Gabarito: Falso",
    },
  ],
};

// Fixture 5: Gabarito inline no próprio slide
export const fixtureInlineAnswers: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "bookmarklet",
  lesson: {
    id: "lsn_inline",
    title: "Frações e Números Racionais",
    subject: "Matemática",
    grade: "6º Ano EF",
    bnccCodes: ["EF06MA07"],
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(4, "Matemática", "Frações"),
    {
      index: 5,
      bodyText: "Quanto é 1/2 + 1/4?\nA) 2/6\nB) 3/4\nC) 1/4\nD) 2/4\nGabarito: B — Igualando denominadores: 2/4 + 1/4 = 3/4.",
    },
    {
      index: 6,
      bodyText: "Qual fração representa metade de um inteiro?\nA) 1/3\nB) 2/5\nC) 1/2\nD) 3/4\nResposta correta: C",
    },
    {
      index: 7,
      bodyText: "Em 3/8, qual número é o denominador?\nA) 3\nB) 5\nC) 8\nD) 11\nGabarito: C",
    },
  ],
};

// Fixture 6: Opções em formato (A) (B) (C) (D) sem kind="quiz" explícito
export const fixtureParenthesizedOptions: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "manual_import",
  lesson: {
    id: "lsn_paren",
    title: "Regiões do Brasil",
    subject: "Geografia",
    grade: "7º Ano EF",
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(6, "Geografia", "Regiões Brasileiras"),
    {
      index: 7,
      bodyText: "Questão 1: Qual é a maior região brasileira em área territorial?\n(A) Norte\n(B) Sul\n(C) Sudeste\n(D) Nordeste",
    },
    {
      index: 8,
      bodyText: "Questão 2: Qual região concentra o maior número de habitantes?\n(A) Norte\n(B) Centro-Oeste\n(C) Sudeste\n(D) Sul",
    },
    {
      index: 9,
      bodyText: "Questão 3: Em qual região fica localizado o Pantanal?\n(A) Sul\n(B) Centro-Oeste\n(C) Nordeste\n(D) Sudeste",
    },
    {
      index: 10,
      bodyText: "Gabarito Oficial\n1. A\n2. C\n3. B",
    },
  ],
};

// Fixture 7: Opções armazenadas em bulletPoints
export const fixtureBulletPointOptions: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "stacy_api",
  lesson: {
    id: "lsn_bullets",
    title: "Biomas Brasileiros",
    subject: "Geografia",
    grade: "7º Ano EF",
    bnccCodes: ["EF07GE11"],
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(3, "Geografia", "Biomas"),
    {
      index: 4,
      kind: "quiz",
      title: "Questão 1 — Qual bioma exclusivo do Brasil possui clima semiárido?",
      bulletPoints: ["A) Cerrado", "B) Caatinga", "C) Pampa", "D) Pantanal"],
    },
    {
      index: 5,
      kind: "quiz",
      title: "Questão 2 — Qual bioma é conhecido como a savana brasileira?",
      bulletPoints: ["A) Amazônia", "B) Mata Atlântica", "C) Cerrado", "D) Caatinga"],
    },
    {
      index: 6,
      kind: "quiz",
      title: "Questão 3 — Qual bioma predomina no Rio Grande do Sul?",
      bulletPoints: ["A) Pampa", "B) Pantanal", "C) Amazônia", "D) Caatinga"],
    },
    {
      index: 7,
      kind: "answer_key",
      bodyText: "Gabarito: 1-B, 2-C, 3-A",
    },
  ],
};

// Fixture 8: Híbrido Camada 1 + Camada 2 (1 estruturado + 2 heurísticos)
export const fixtureHybridLayer1And2: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "stacy_api",
  lesson: {
    id: "lsn_hybrid",
    title: "Revolução Industrial",
    subject: "História",
    grade: "8º Ano EF",
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(3, "História", "Revolução Industrial"),
    {
      index: 4,
      kind: "quiz",
      structuredQuiz: {
        question: "Em qual país iniciou-se a Primeira Revolução Industrial?",
        options: ["França", "Inglaterra", "Alemanha", "Estados Unidos"],
        correctIndex: 1,
      },
    },
    {
      index: 5,
      kind: "quiz",
      bodyText: "Qual fonte de energia impulsionou as primeiras máquinas a vapor?\nA) Energia solar\nB) Carvão mineral\nC) Energia eólica\nD) Etanol\nGabarito: B",
    },
    {
      index: 6,
      kind: "quiz",
      bodyText: "Qual setor liderou a mecanização inicial?\nA) Têxtil\nB) Aeroespacial\nC) Informática\nD) Biotecnologia\nGabarito: A",
    },
  ],
};

// Fixture 9: Aula curta (4 slides) com quiz determinístico
export const fixtureShortDeterministic: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "demo",
  lesson: {
    id: "lsn_short",
    title: "Classes Gramaticais Básicas",
    subject: "Língua Portuguesa",
    grade: "6º Ano EF",
    language: "pt-BR",
  },
  slides: [
    {
      index: 1,
      kind: "cover",
      title: "Classes Gramaticais",
      bodyText: "Substantivo, adjetivo e verbo.",
    },
    {
      index: 2,
      kind: "quiz",
      bodyText: "Qual palavra é um substantivo?\nA) Correr\nB) Azul\nC) Escola\nD) Rápido\nGabarito: C",
    },
    {
      index: 3,
      kind: "quiz",
      bodyText: "Qual palavra indica uma ação (verbo)?\nA) Livro\nB) Estudar\nC) Feliz\nD) Mesa\nGabarito: B",
    },
    {
      index: 4,
      kind: "quiz",
      bodyText: "Qual palavra caracteriza um substantivo (adjetivo)?\nA) Inteligente\nB) Andar\nC) Caderno\nD) Ontem\nGabarito: A",
    },
  ],
};

// Fixture 10: Ensino Médio Matemática com símbolos < e > preservados
export const fixtureHighSchoolMath: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "manual_import",
  lesson: {
    id: "lsn_math_em",
    title: "Função Quadrática",
    subject: "Matemática",
    grade: "1ª Série EM",
    bnccCodes: ["EM13MAT302"],
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(5, "Matemática", "Função Quadrática"),
    {
      index: 6,
      kind: "quiz",
      bodyText: "Quando f(x) = ax² + bx + c tem a > 0, a parábola tem concavidade:\nA) Para cima\nB) Para baixo\nC) Horizontal\nD) Nula\nGabarito: A",
    },
    {
      index: 7,
      kind: "quiz",
      bodyText: "Se delta < 0 em uma equação do 2º grau real, quantas raízes reais existem?\nA) Duas distintas\nB) Uma dupla\nC) Nenhuma\nD) Infinitas\nGabarito: C",
    },
    {
      index: 8,
      kind: "quiz",
      bodyText: "Qual ponto representa o cruzamento com o eixo y?\nA) (0, c)\nB) (c, 0)\nC) (-b, 0)\nD) (1, a)\nGabarito: A",
    },
  ],
};

// Fixture 11: Alternativas em linha única
export const fixtureSingleLineOptions: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "bookmarklet",
  lesson: {
    id: "lsn_single_line",
    title: "Independência do Brasil",
    subject: "História",
    grade: "8º Ano EF",
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(4, "História", "Independência do Brasil"),
    {
      index: 5,
      kind: "quiz",
      bodyText: "Em que ano ocorreu a Independência do Brasil?\nA) 1500 B) 1808 C) 1822 D) 1889\nGabarito: C",
    },
    {
      index: 6,
      kind: "quiz",
      bodyText: "Quem proclamou a Independência às margens do Ipiranga?\nA) Dom Pedro I B) Tiradentes C) Getúlio Vargas D) Marechal Deodoro\nGabarito: A",
    },
    {
      index: 7,
      kind: "quiz",
      bodyText: "Qual evento ocorreu em 1808 acelerando a autonomia?\nA) Proclamação da República B) Vinda da Família Real C) Lei Áurea D) Guerra do Paraguai\nGabarito: B",
    },
  ],
};

// Fixture 12 (CA06): 3 perguntas abertas/discursivas (sem alternativas) -> ai_assisted
export const fixtureOpenQuestions3: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "stacy_api",
  lesson: {
    id: "lsn_open_3",
    title: "Ciclo do Carbono e Mudanças Climáticas",
    subject: "Ciências",
    grade: "8º Ano EF",
    bnccCodes: ["EF08CI16"],
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(17, "Ciências", "Ciclo do Carbono"),
    {
      index: 18,
      kind: "quiz",
      title: "Questão 1",
      bodyText: "Explique por que o aumento de gases de efeito estufa intensifica o aquecimento global.",
    },
    {
      index: 19,
      kind: "quiz",
      title: "Questão 2",
      bodyText: "Como as florestas atuam como sumidouros naturais de carbono na atmosfera?",
    },
    {
      index: 20,
      kind: "quiz",
      title: "Questão 3",
      bodyText: "Cite uma ação humana que libera grande quantidade de dióxido de carbono fóssil.",
    },
  ],
};

// Fixture 13 (CA07): 12 slides exclusivamente expositivos (sem perguntas) -> ai_generated
export const fixtureExpository12: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "demo",
  lesson: {
    id: "lsn_expository_12",
    title: "Sistema Circulatório Humano",
    subject: "Ciências",
    grade: "6º Ano EF",
    bnccCodes: ["EF06CI06"],
    language: "pt-BR",
  },
  slides: makeExpositorySlides(12, "Ciências", "Sistema Circulatório"),
};

// Fixture 14 (CA08a): 2 questões parciais com alternativas mas sem gabarito
export const fixturePartial2NoKeys: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "manual_import",
  lesson: {
    id: "lsn_partial_2",
    title: "Descobrimento e Colonização",
    subject: "História",
    grade: "7º Ano EF",
    language: "pt-BR",
  },
  slides: [
    ...makeExpositorySlides(3, "História", "Colonização"),
    {
      index: 4,
      kind: "quiz",
      bodyText: "Qual produto impulsionou a economia colonial no século XVI?\nA) Café\nB) Cana-de-açúcar\nC) Soja\nD) Borracha",
    },
    {
      index: 5,
      kind: "quiz",
      bodyText: "O que foram as capitanias hereditárias?\nA) Faixas de terra doadas a donatários\nB) Portos livres\nC) Companhias de teatro\nD) Tribunais municipais",
    },
  ],
};

// Fixture 15 (CA09): 1 slide de capa sem conteúdo relevante
export const fixtureEmptyCover: CanonicalLessonPayload = {
  schemaVersion: "1.0",
  source: "manual_import",
  lesson: {
    id: "lsn_empty",
    title: "Aula 1",
    language: "pt-BR",
  },
  slides: [
    {
      index: 1,
      kind: "cover",
      title: "Aula 1",
      bodyText: "Slide 1",
    },
  ],
};

export const extractableFixtures: CanonicalLessonPayload[] = [
  fixtureStructured5,
  fixtureSlides17To22Consolidated,
  fixtureInterleavedAnswerKeys,
  fixtureTrueFalseMix,
  fixtureInlineAnswers,
  fixtureParenthesizedOptions,
  fixtureBulletPointOptions,
  fixtureHybridLayer1And2,
  fixtureShortDeterministic,
  fixtureHighSchoolMath,
  fixtureSingleLineOptions,
  fixtureOpenQuestions3,
  fixtureExpository12,
  fixturePartial2NoKeys,
];
