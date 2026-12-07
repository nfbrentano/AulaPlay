import { describe, expect, it } from "vitest";
import {
  CanonicalLessonPayloadSchema,
  sanitizeCanonicalLessonPayload,
  sanitizeText,
} from "../index.js";

describe("Sanitization helpers", () => {
  it("CT04: strips XSS tags and inline handlers while preserving PT-BR accents", () => {
    const withScript = sanitizeText(
      'Fotossíntese e Respiração <script>alert(1)</script> em plantas!',
    );
    expect(withScript).toBe("Fotossíntese e Respiração em plantas!");

    const withOnError = sanitizeText(
      'Questão de História: <img src=x onerror=alert(1)> Revolução Francesa (ação/reação)',
    );
    expect(withOnError).toBe(
      "Questão de História: Revolução Francesa (ação/reação)",
    );

    const withNested = sanitizeText(
      'Texto seguro <<script>script>alert("xss")</script> com 3 < 5 e açúcar.',
    );
    expect(withNested).not.toContain("<script");
    expect(withNested).toContain("3 < 5");
    expect(withNested).toContain("açúcar");
  });

  it("sanitizes all text fields in CanonicalLessonPayload", () => {
    const parsed = CanonicalLessonPayloadSchema.parse({
      schemaVersion: "1.0",
      source: "manual_import",
      lesson: {
        id: "lsn_xss",
        title: 'Ciências <script>alert("title")</script> 6º Ano',
        subject: "<b>Biologia</b>",
      },
      slides: [
        {
          index: 1,
          kind: "quiz",
          title: 'Pergunta <img src=x onerror="alert(1)"> 1',
          bodyText: "Qual célula possui núcleo definido?",
          bulletPoints: ["Eucarionte <svg onload=alert(1)>", "Procarionte"],
          structuredQuiz: {
            question: "Qual célula <iframe src='x'></iframe> tem núcleo?",
            options: ["Eucarionte <i>verdadeira</i>", "Procarionte"],
            correctIndex: 0,
            explanation: "A célula eucarionte possui carioteca.<script>bad()</script>",
          },
        },
      ],
    });

    const cleaned = sanitizeCanonicalLessonPayload(parsed);
    expect(cleaned.lesson.title).toBe("Ciências 6º Ano");
    expect(cleaned.lesson.subject).toBe("Biologia");
    expect(cleaned.slides[0]?.title).toBe("Pergunta 1");
    expect(cleaned.slides[0]?.bulletPoints).toEqual([
      "Eucarionte",
      "Procarionte",
    ]);
    expect(cleaned.slides[0]?.structuredQuiz?.question).toBe(
      "Qual célula tem núcleo?",
    );
    expect(cleaned.slides[0]?.structuredQuiz?.options[0]).toBe(
      "Eucarionte verdadeira",
    );
    expect(cleaned.slides[0]?.structuredQuiz?.explanation).toBe(
      "A célula eucarionte possui carioteca.",
    );
  });

  it("preserves HTML block breaks (<p>, <br>, <li>, <tr><td>) from Froala slides without gluing answers", () => {
    const froalaHtml =
      '<h2>Questão 1</h2><p>Qual evento marcou 1789?<br>A)&nbsp;Congresso de Viena<br>B) Queda da Bastilha</p><p>C) Era Napoleônica</p><p>D) Tratado de Versalhes</p><p>Gabarito: B</p><script>evil()</script>';
    const sanitized = sanitizeText(froalaHtml);
    expect(sanitized).toBe(
      [
        "Questão 1",
        "Qual evento marcou 1789?",
        "A) Congresso de Viena",
        "B) Queda da Bastilha",
        "C) Era Napoleônica",
        "D) Tratado de Versalhes",
        "Gabarito: B",
      ].join("\n"),
    );

    const tableHtml =
      "<table><tr><td>1</td><td>B</td></tr><tr><td>2</td><td>D</td></tr></table>";
    expect(sanitizeText(tableHtml)).toBe("1 - B\n2 - D");
  });
});
