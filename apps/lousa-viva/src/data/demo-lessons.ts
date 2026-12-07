import type { CanonicalLessonPayload } from "@lousa-viva/contracts";

export interface DemoLessonEntry {
  id: string;
  badge: string;
  title: string;
  subject: string;
  grade: string;
  questionCount: number;
  description: string;
  payload: CanonicalLessonPayload;
}

export const DEMO_LESSONS: readonly DemoLessonEntry[] = [
  {
    id: "demo-sistema-solar",
    badge: "Fundamental II · 6º Ano",
    title: "Sistema Solar e Movimentos da Terra",
    subject: "Ciências",
    grade: "6º Ano EF",
    questionCount: 5,
    description:
      "Aula completa no padrão slides 17–22 com gabarito consolidado, imagem local e código BNCC EF06CI05.",
    payload: {
      schemaVersion: "1.0",
      source: "demo",
      lesson: {
        id: "demo_sistema_solar",
        title: "Sistema Solar e Movimentos da Terra",
        subject: "Ciências",
        grade: "6º Ano EF",
        bnccCodes: ["EF06CI05"],
        language: "pt-BR",
        authorName: "Acervo Demo Lousa Viva",
      },
      slides: [
        {
          index: 1,
          kind: "cover",
          title: "Sistema Solar e Movimentos da Terra",
          bodyText: "Ciências · 6º Ano EF · Habilidade BNCC EF06CI05",
          imageUrl: "/demos/sistema-solar.png",
        },
        {
          index: 2,
          kind: "content",
          title: "O Sol e os Planetas",
          bodyText:
            "O Sistema Solar é composto pelo Sol, oito planetas principais e corpos menores em órbita.",
        },
        {
          index: 17,
          kind: "quiz",
          title: "Questão 1",
          bodyText:
            "Qual planeta é conhecido como Planeta Vermelho devido ao óxido de ferro em sua superfície?\nA) Vênus\nB) Marte\nC) Saturno\nD) Netuno",
        },
        {
          index: 18,
          kind: "quiz",
          title: "Questão 2",
          imageUrl: "/demos/sistema-solar.png",
          imageAlt: "Ilustração do Sistema Solar",
          bodyText:
            "Qual é o maior planeta do Sistema Solar em volume e massa?\nA) Terra\nB) Marte\nC) Saturno\nD) Júpiter",
        },
        {
          index: 19,
          kind: "quiz",
          title: "Questão 3",
          bodyText:
            "Qual movimento da Terra ao redor de seu próprio eixo origina os dias e as noites?\nA) Rotação\nB) Translação\nC) Precessão\nD) Órbita lunar",
        },
        {
          index: 20,
          kind: "quiz",
          title: "Questão 4",
          bodyText:
            "Aproximadamente quantos dias dura uma volta completa da Terra em torno do Sol (translação)?\nA) 24 dias\nB) 30 dias\nC) 365 dias\nD) 720 dias",
        },
        {
          index: 21,
          kind: "quiz",
          title: "Questão 5",
          bodyText:
            "Qual astro é a fonte primária de luz e energia do Sistema Solar?\nA) Lua\nB) Sol\nC) Vênus\nD) Halley",
        },
        {
          index: 22,
          kind: "answer_key",
          title: "Gabarito",
          bodyText: "Gabarito: 1-B, 2-D, 3-A, 4-C, 5-B",
        },
      ],
    },
  },
  {
    id: "demo-ciclo-agua",
    badge: "Fundamental I · 5º Ano",
    title: "O Ciclo da Água na Natureza",
    subject: "Ciências",
    grade: "5º Ano EF",
    questionCount: 4,
    description:
      "Perguntas estruturadas de múltipla escolha e Verdadeiro/Falso para turmas do Fundamental I.",
    payload: {
      schemaVersion: "1.0",
      source: "demo",
      lesson: {
        id: "demo_ciclo_agua",
        title: "O Ciclo da Água na Natureza",
        subject: "Ciências",
        grade: "5º Ano EF",
        bnccCodes: ["EF05CI02"],
        language: "pt-BR",
      },
      slides: [
        {
          index: 1,
          kind: "cover",
          title: "O Ciclo da Água na Natureza",
          bodyText: "Evaporação, condensação e precipitação.",
          imageUrl: "/demos/ciclo-agua.png",
        },
        {
          index: 2,
          kind: "quiz",
          imageUrl: "/demos/ciclo-agua.png",
          structuredQuiz: {
            question: "Como se chama a passagem da água líquida para vapor com o calor do Sol?",
            options: ["Condensação", "Evaporação", "Solidificação", "Infiltração"],
            correctIndex: 1,
            explanation: "O aquecimento solar faz a água líquida evaporar para a atmosfera.",
          },
        },
        {
          index: 3,
          kind: "quiz",
          structuredQuiz: {
            question: "As nuvens se formam quando o vapor de água esfria e se condensa.",
            options: ["Verdadeiro", "Falso"],
            correctIndex: 0,
            explanation: "Na condensação, o vapor volta a formar gotículas líquidas suspensas.",
          },
        },
        {
          index: 4,
          kind: "quiz",
          structuredQuiz: {
            question: "Qual etapa devolve a água das nuvens para o solo em forma de chuva?",
            options: ["Precipitação", "Transpiração", "Fusão", "Sublimação"],
            correctIndex: 0,
            explanation: "A precipitação ocorre quando as gotas ficam pesadas e caem como chuva.",
          },
        },
        {
          index: 5,
          kind: "quiz",
          structuredQuiz: {
            question: "A água infiltrada no solo ajuda a abastecer os lençóis freáticos.",
            options: ["Verdadeiro", "Falso"],
            correctIndex: 0,
            explanation: "Parte da água da chuva penetra no solo formando reservas subterrâneas.",
          },
        },
      ],
    },
  },
  {
    id: "demo-revolucao-industrial",
    badge: "Fundamental II · 8º Ano",
    title: "Primeira Revolução Industrial",
    subject: "História",
    grade: "8º Ano EF",
    questionCount: 4,
    description:
      "Revisão de História com alternativas e justificativas pedagógicas no slide seguinte.",
    payload: {
      schemaVersion: "1.0",
      source: "demo",
      lesson: {
        id: "demo_revolucao_industrial",
        title: "Primeira Revolução Industrial",
        subject: "História",
        grade: "8º Ano EF",
        bnccCodes: ["EF08HI03"],
        language: "pt-BR",
      },
      slides: [
        {
          index: 1,
          kind: "cover",
          title: "Primeira Revolução Industrial",
          bodyText: "Da manufatura às máquinas a vapor no século XVIII.",
          imageUrl: "/demos/revolucao-industrial.png",
        },
        {
          index: 2,
          kind: "quiz",
          imageUrl: "/demos/revolucao-industrial.png",
          bodyText:
            "Em qual país europeu teve início a Primeira Revolução Industrial?\nA) França\nB) Inglaterra\nC) Alemanha\nD) Itália\nGabarito: B — A Inglaterra reunia carvão, capitais e mão de obra disponível.",
        },
        {
          index: 3,
          kind: "quiz",
          bodyText:
            "Qual recurso mineral foi o principal combustível das primeiras máquinas a vapor?\nA) Carvão mineral\nB) Urânio\nC) Etanol\nD) Gás hélio\nGabarito: A — O carvão mineral alimentava caldeiras, locomotivas e fábricas.",
        },
        {
          index: 4,
          kind: "quiz",
          bodyText:
            "Qual setor produtivo liderou a mecanização fabril inicial?\nA) Automobilístico\nB) Informática\nC) Têxtil\nD) Aeroespacial\nGabarito: C — Os teares mecânicos revolucionaram a produção de tecidos.",
        },
        {
          index: 5,
          kind: "quiz",
          bodyText:
            "Qual consequência social marcou a rápida urbanização industrial?\nA) Jornadas longas e crescimento urbano acelerado\nB) Redução imediata das cidades\nC) Fim do transporte ferroviário\nD) Extinção do trabalho assalariado\nGabarito: A — Trabalhadores migraram do campo para centros fabris com longas jornadas.",
        },
      ],
    },
  },
  {
    id: "demo-funcao-quadratica",
    badge: "Ensino Médio · 1ª Série",
    title: "Função Quadrática e Parábolas",
    subject: "Matemática",
    grade: "1ª Série EM",
    questionCount: 4,
    description:
      "Desafios de Matemática do Ensino Médio com foco em vértice, raízes e concavidade.",
    payload: {
      schemaVersion: "1.0",
      source: "demo",
      lesson: {
        id: "demo_funcao_quadratica",
        title: "Função Quadrática e Parábolas",
        subject: "Matemática",
        grade: "1ª Série EM",
        bnccCodes: ["EM13MAT302"],
        language: "pt-BR",
      },
      slides: [
        {
          index: 1,
          kind: "cover",
          title: "Função Quadrática e Parábolas",
          bodyText: "Estudo de f(x) = ax² + bx + c.",
          imageUrl: "/demos/funcao-quadratica.png",
        },
        {
          index: 2,
          kind: "quiz",
          imageUrl: "/demos/funcao-quadratica.png",
          structuredQuiz: {
            question: "Em f(x) = ax² + bx + c, quando a > 0, a concavidade da parábola é:",
            options: ["Voltada para cima", "Voltada para baixo", "Uma reta horizontal", "Indefinida"],
            correctIndex: 0,
            explanation: "Coeficiente dominante positivo (a > 0) gera parábola voltada para cima.",
          },
        },
        {
          index: 3,
          kind: "quiz",
          structuredQuiz: {
            question: "Se o discriminante delta é menor que zero (delta < 0), quantas raízes reais existem?",
            options: ["Duas raízes distintas", "Uma raiz dupla", "Nenhuma raiz real", "Três raízes reais"],
            correctIndex: 2,
            explanation: "Com delta negativo, a parábola não intercepta o eixo das abscissas (x).",
          },
        },
        {
          index: 4,
          kind: "quiz",
          structuredQuiz: {
            question: "Em qual ponto o gráfico de f(x) = ax² + bx + c cruza o eixo vertical y?",
            options: ["(c, 0)", "(0, c)", "(a, b)", "(-b, 0)"],
            correctIndex: 1,
            explanation: "Quando x = 0, temos f(0) = c, determinando o ponto (0, c).",
          },
        },
        {
          index: 5,
          kind: "quiz",
          structuredQuiz: {
            question: "Qual fórmula calcula a abscissa x do vértice da parábola?",
            options: ["x = -b / (2a)", "x = b / a", "x = -c / (2a)", "x = delta / (4a)"],
            correctIndex: 0,
            explanation: "A abscissa do vértice situa-se no eixo de simetria x_v = -b / (2a).",
          },
        },
      ],
    },
  },
];
