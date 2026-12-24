import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  ingestPlainTextClient,
  regenerateSingleQuestionWithKeyClient,
} from "@/lib/client-ingest";
import {
  buildGradeInstructions,
  fitOptionsToGrade,
  GRADE_LEVELS,
  parseGradeLevel,
} from "@/lib/grade-levels";

const guide = readFileSync(
  resolve(process.cwd(), "../../docs/skills/perguntas-por-ano-de-ensino.md"),
  "utf8",
);

const lesson =
  "A fotossíntese é o processo em que as plantas produzem o próprio alimento usando luz do sol, água e gás carbônico, liberando oxigênio para o ambiente.";

/** Answers every Gemini call with four-option questions and records prompts. */
function stubAi() {
  const prompts: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      const body = String(init?.body ?? "");
      prompts.push(body);
      const questions = Array.from({ length: 8 }, (_, i) => ({
        prompt: `Pergunta ${i + 1} sobre plantas?`,
        options: ["Sol", "Pedra", "Vidro", "Plástico"],
        correctIndex: 3,
        explanation: "Porque sim.",
      }));
      const text = JSON.stringify({ title: "Plantas", questions });
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }),
  );
  return prompts;
}

const aiKey = { apiKey: "test-key", model: "gemini-test" };

describe("Ano de ensino", () => {
  it("CA09: a tabela do código é a mesma do guia", () => {
    const rows = guide
      .split("\n")
      .filter((line) => /^\| \dº EF|^\| \dª EM/.test(line))
      .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
    expect(rows).toEqual(
      GRADE_LEVELS.map((g) => [
        `${g.year}${g.stage === "EF" ? "º EF" : "ª EM"}`,
        g.age,
        String(g.maxPromptWords),
        `${g.optionCount}; ${g.maxOptionWords}`,
        g.mix.join("/"),
        String(g.seconds),
      ]),
    );
  });

  it("lê o ano de textos livres e ignora o que não reconhece", () => {
    expect(parseGradeLevel("6º Ano EF")?.id).toBe("ef6");
    expect(parseGradeLevel("9 ano")?.id).toBe("ef9");
    expect(parseGradeLevel("1ª Série EM")?.id).toBe("em1");
    expect(parseGradeLevel("3º ano do Ensino Médio")?.id).toBe("em3");
    expect(parseGradeLevel("Turma B")).toBeNull();
    expect(parseGradeLevel("")).toBeNull();
    expect(buildGradeInstructions(null)).toBe("");
  });

  it("CA06: corta alternativas erradas sem perder a correta", () => {
    expect(
      fitOptionsToGrade(["a", "b", "c", "d"], 3, parseGradeLevel("1º ano")),
    ).toEqual({ options: ["a", "b", "d"], correctIndex: 2 });
  });

  it("CA03/CA04/CA06: a escolha prevalece e só as regras do ano vão à IA", async () => {
    const prompts = stubAi();
    const result = await ingestPlainTextClient(lesson, {
      targetCount: 4,
      grade: "1º Ano EF",
      aiKey,
    });
    vi.unstubAllGlobals();

    const sent = prompts.join("\n");
    expect(sent).toContain("1º ano do Ensino Fundamental");
    expect(sent).toContain("no máximo 10 palavras");
    expect(sent).not.toContain("2º ano do Ensino");
    expect(sent).not.toContain("Ensino Médio");
    expect(result.gameDeck.metadata.grade).toBe("1º Ano EF");
    for (const question of result.gameDeck.questions) {
      expect(question.timeLimitSeconds).toBe(60);
      expect(question.options).toHaveLength(3);
      expect(question.options.map((o) => o.text)).toContain("Plástico");
    }
    expect(result.aiWarning).toBeUndefined();
  });

  it("CA05: a variação usa o ano do baralho", async () => {
    const prompts = stubAi();
    const base = await ingestPlainTextClient(lesson, { aiKey, targetCount: 4 });
    prompts.length = 0;
    await regenerateSingleQuestionWithKeyClient(
      base.gameDeck.questions[0]!,
      "Plantas",
      aiKey,
      { grade: "8º Ano EF" },
    );
    vi.unstubAllGlobals();
    expect(prompts.join("")).toContain("8º ano do Ensino Fundamental");
  });

  it("CA08: sem ano, o pedido não leva regras de nível", async () => {
    const prompts = stubAi();
    const result = await ingestPlainTextClient(lesson, {
      aiKey,
      targetCount: 4,
    });
    vi.unstubAllGlobals();
    expect(prompts.join("")).not.toContain("NÍVEL DE ENSINO");
    expect(result.gameDeck.questions[0]!.timeLimitSeconds).toBe(30);
    expect(result.gameDeck.questions[0]!.options).toHaveLength(4);
  });

  it("CA07: sem IA, avisa que não houve adaptação ao ano", async () => {
    const result = await ingestPlainTextClient(lesson, {
      grade: "7º Ano EF",
    });
    expect(result.aiWarning).toContain("não foram adaptadas ao nível 7º Ano EF");
    expect(result.gameDeck.metadata.grade).toBe("7º Ano EF");
  });
});
