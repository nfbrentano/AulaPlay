import type { QuestionStyle } from "@lousa-viva/quiz-extractor";

/**
 * School-year calibration for AI questions. The numbers mirror the table in
 * docs/skills/perguntas-por-ano-de-ensino.md (a test compares the two). They
 * are a proposal to validate with teachers: the BNCC does not define them.
 */
export interface GradeLevel {
  id: string;
  /** Value stored in deck metadata.grade. */
  value: string;
  stage: "EF" | "EM";
  year: number;
  age: string;
  maxPromptWords: number;
  optionCount: 3 | 4;
  maxOptionWords: number;
  /** Percentages: remember/understand, apply, analyze. */
  mix: readonly [number, number, number];
  seconds: 30 | 45 | 60;
}

type Row = [
  age: string,
  maxPromptWords: number,
  optionCount: 3 | 4,
  maxOptionWords: number,
  mix: [number, number, number],
  seconds: 30 | 45 | 60,
];

function level(stage: "EF" | "EM", year: number, row: Row): GradeLevel {
  const [age, maxPromptWords, optionCount, maxOptionWords, mix, seconds] = row;
  return {
    id: `${stage.toLowerCase()}${year}`,
    value: stage === "EF" ? `${year}º Ano EF` : `${year}ª Série EM`,
    stage,
    year,
    age,
    maxPromptWords,
    optionCount,
    maxOptionWords,
    mix,
    seconds,
  };
}

export const GRADE_LEVELS: readonly GradeLevel[] = [
  level("EF", 1, ["6-7", 10, 3, 3, [80, 20, 0], 60]),
  level("EF", 2, ["7-8", 12, 3, 4, [70, 30, 0], 45]),
  level("EF", 3, ["8-9", 15, 4, 5, [60, 35, 5], 45]),
  level("EF", 4, ["9-10", 18, 4, 6, [55, 35, 10], 45]),
  level("EF", 5, ["10-11", 20, 4, 8, [50, 35, 15], 30]),
  level("EF", 6, ["11-12", 25, 4, 10, [45, 40, 15], 30]),
  level("EF", 7, ["12-13", 28, 4, 10, [40, 40, 20], 30]),
  level("EF", 8, ["13-14", 32, 4, 12, [35, 40, 25], 30]),
  level("EF", 9, ["14-15", 35, 4, 12, [30, 40, 30], 30]),
  level("EM", 1, ["15-16", 45, 4, 15, [25, 40, 35], 45]),
  level("EM", 2, ["16-17", 50, 4, 18, [20, 40, 40], 45]),
  level("EM", 3, ["17-18", 60, 4, 20, [15, 40, 45], 60]),
];

function languageNote({ stage, year }: GradeLevel): string {
  if (stage === "EM") {
    return `Situações-problema contextualizadas, leitura de trecho ou dados descritos em texto, justificativa e comparação.${year === 3 ? " Pode seguir o estilo de exames como o ENEM." : ""}`;
  }
  if (year <= 2) {
    return "Frases curtas e diretas, palavras do dia a dia, um passo de raciocínio. Sem termos técnicos, siglas ou frases com \"não\".";
  }
  if (year <= 5) {
    return "Situações concretas e familiares (casa, escola, natureza). Termo novo só se a aula o ensinou, e com contexto.";
  }
  if (year <= 7) {
    return "Vocabulário da disciplina que apareceu na aula. Comparar, classificar e aplicar em um exemplo novo.";
  }
  return "Relações de causa e efeito, interpretação de dados simples, problemas de dois passos.";
}

/** Reads the free-text grade a deck carries ("6º ano", "1ª Série EM"). */
export function parseGradeLevel(value: string | null | undefined): GradeLevel | null {
  const text = value?.trim().toLowerCase();
  if (!text) return null;
  const isHighSchool = /m[ée]dio|\bem\b/.test(text);
  const match = isHighSchool
    ? /([1-3])\s*[ºª°.]?/.exec(text)
    : /\b([1-9])\s*[ºª°o.]?\s*ano\b/.exec(text);
  if (!match) return null;
  const id = `${isHighSchool ? "em" : "ef"}${match[1]}`;
  return GRADE_LEVELS.find((item) => item.id === id) ?? null;
}

/** Prompt section with the rules of one year only. Empty when unknown. */
export function buildGradeInstructions(
  grade: GradeLevel | null,
  style: QuestionStyle = "multiple_choice",
): string {
  if (!grade) return "";
  const stageName = grade.stage === "EF" ? "ano do Ensino Fundamental" : "série do Ensino Médio";
  const ordinal = grade.stage === "EF" ? "º" : "ª";
  const [remember, apply, analyze] = grade.mix;
  return [
    `NÍVEL DE ENSINO: ${grade.year}${ordinal} ${stageName} (${grade.age} anos). Estas regras são obrigatórias:`,
    `- Enunciado com no máximo ${grade.maxPromptWords} palavras.`,
    // True/False always has its two fixed options.
    style === "true_false"
      ? ""
      : `- ${style === "mixed" ? "Nas de múltipla escolha, exatamente" : "Exatamente"} ${grade.optionCount} alternativas em "options", cada uma com no máximo ${grade.maxOptionWords} palavras.`,
    `- Mistura aproximada das perguntas: ${remember}% lembrar ou entender, ${apply}% aplicar, ${analyze}% analisar.`,
    `- Linguagem: ${languageNote(grade)}`,
    style === "true_false"
      ? `- As afirmações falsas trazem enganos que um aluno desse nível realmente cometeria, e a explicação usa a mesma linguagem.`
      : `- As alternativas erradas são enganos que um aluno desse nível realmente cometeria, e a explicação usa a mesma linguagem.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function gradeOptionLabel(grade: GradeLevel, locale: string): string {
  if (locale === "en-US") {
    return `Year ${grade.year} · ${grade.stage === "EF" ? "Elementary/Middle" : "High school"}`;
  }
  return grade.stage === "EF"
    ? `${grade.year}º ano · Fundamental`
    : `${grade.year}ª série · Médio`;
}

/** Drops wrong options beyond the year's count, never the correct one. */
export function fitOptionsToGrade(
  options: readonly string[],
  correctIndex: number,
  grade: GradeLevel | null,
): { options: string[]; correctIndex: number } {
  const limit = grade?.optionCount ?? 4;
  const kept = options.map((text, index) => ({ text, index }));
  for (let i = kept.length - 1; i >= 0 && kept.length > limit; i -= 1) {
    if (kept[i]!.index !== correctIndex) kept.splice(i, 1);
  }
  return {
    options: kept.map((item) => item.text),
    correctIndex: Math.max(0, kept.findIndex((item) => item.index === correctIndex)),
  };
}

export function gradeNotAdaptedWarning(grade: GradeLevel): string {
  return `As perguntas vieram do próprio material, sem geração por IA, e não foram adaptadas ao nível ${grade.value}.`;
}

/** What the server extractor needs to calibrate its prompts. */
export function gradeCalibration(grade: GradeLevel, style?: QuestionStyle) {
  return {
    instructions: buildGradeInstructions(grade, style),
    optionCount: grade.optionCount,
  };
}

const LAST_GRADE_KEY = "aulaplay:last-grade";

export function loadLastGrade(): string {
  try {
    const value = window.localStorage.getItem(LAST_GRADE_KEY) ?? "";
    return GRADE_LEVELS.some((item) => item.value === value) ? value : "";
  } catch {
    return "";
  }
}

export function saveLastGrade(value: string): void {
  try {
    window.localStorage.setItem(LAST_GRADE_KEY, value);
  } catch {
    // Storage blocked: the teacher just picks the year again next time.
  }
}
