/** Kind of question the teacher asks the AI to generate. */
export type QuestionStyle = "multiple_choice" | "true_false" | "mixed";

export function parseQuestionStyle(value: unknown): QuestionStyle {
  return value === "true_false" || value === "mixed" ? value : "multiple_choice";
}

/** "Mixed" is half and half, with the odd question as multiple choice. */
export function splitByStyle(
  style: QuestionStyle,
  total: number,
): { multipleChoice: number; trueFalse: number } {
  const trueFalse =
    style === "true_false" ? total : style === "mixed" ? Math.floor(total / 2) : 0;
  return { multipleChoice: total - trueFalse, trueFalse };
}

/** Keeps the requested number of each kind, in the order received. */
export function selectByStyle<T>(
  items: readonly T[],
  style: QuestionStyle,
  total: number,
  isTrueFalse: (item: T) => boolean,
): T[] {
  const quota = splitByStyle(style, total);
  return items.filter((item) => {
    const kind = isTrueFalse(item) ? "trueFalse" : "multipleChoice";
    if (quota[kind] <= 0) return false;
    quota[kind] -= 1;
    return true;
  });
}

const TRUE_FALSE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["verdadeiro", "falso"],
  ["true", "false"],
  ["verdadero", "falso"],
  ["vrai", "faux"],
  ["v", "f"],
];

/** Two options that mean True and False, in either order. */
export function isTrueFalseOptions(options: readonly string[]): boolean {
  if (options.length !== 2) return false;
  const [first, second] = options.map((o) => o.trim().toLowerCase());
  return TRUE_FALSE_PAIRS.some(
    ([yes, no]) =>
      (first === yes && second === no) || (first === no && second === yes),
  );
}
