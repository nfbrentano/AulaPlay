import { describe, expect, it } from "vitest";
import { classifyUnifiedUploadFiles } from "@/lib/client-image-ingest";

describe("classifyUnifiedUploadFiles", () => {
  it("agrupa apenas imagens válidas (incluindo imagem grande para erro posterior)", () => {
    const res = classifyUnifiedUploadFiles([
      { name: "s1.png", type: "image/png", size: 1024 },
      { name: "s2.jpg", type: "image/jpeg", size: 25 * 1024 * 1024 },
      { name: "s3.webp", type: "image/webp", size: 512 },
    ]);
    expect(res.kind).toBe("images");
    expect(res.document).toBeNull();
    expect(res.images.map((f) => f.name)).toEqual([
      "s1.png",
      "s2.jpg",
      "s3.webp",
    ]);
    expect(res.rejectedNames).toEqual([]);
    expect(res.mixedWarning).toBe(false);
  });

  it("seleciona o primeiro documento e avisa sobre mistura ou extras", () => {
    const res = classifyUnifiedUploadFiles([
      { name: "slide.png", type: "image/png" },
      { name: "aula.pdf", type: "application/pdf" },
      { name: "extra.pptx", type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" },
    ]);
    expect(res.kind).toBe("document");
    expect(res.document?.name).toBe("aula.pdf");
    expect(res.images).toEqual([]);
    expect(res.mixedWarning).toBe(true);
    expect(res.extraDocumentsCount).toBe(1);
  });

  it("aceita .txt, .json e .aulaplay.json e rejeita .svg/.exe", () => {
    expect(
      classifyUnifiedUploadFiles([{ name: "notas.txt", type: "text/plain" }])
        .kind,
    ).toBe("document");
    expect(
      classifyUnifiedUploadFiles([
        { name: "jogo.aulaplay.json", type: "application/json" },
      ]).kind,
    ).toBe("document");

    const invalid = classifyUnifiedUploadFiles([
      { name: "vetor.svg", type: "image/svg+xml" },
      { name: "virus.exe", type: "application/octet-stream" },
    ]);
    expect(invalid.kind).toBe("empty");
    expect(invalid.rejectedNames).toEqual(["vetor.svg", "virus.exe"]);
  });
});
