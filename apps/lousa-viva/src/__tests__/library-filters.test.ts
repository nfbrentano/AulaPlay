import { describe, expect, it } from "vitest";
import { matchesFilters, NO_FILTERS } from "@/lib/library-filters";

const card = {
  title: "Máquinas Simples",
  subject: "Ciências",
  grade: "7º ano",
  bnccCodes: ["EF07CI01"],
};
const match = (patch: Partial<typeof NO_FILTERS>) =>
  matchesFilters(card, { ...NO_FILTERS, ...patch });

describe("busca e filtros da biblioteca", () => {
  it("ignora maiúsculas, acentos e espaços", () => {
    expect(match({ title: "  maquinas   simples " })).toBe(true);
    expect(match({ subject: "ciencias" })).toBe(true);
  });
  it("combina todos os filtros preenchidos", () => {
    expect(match({ subject: "Ciências", gradeId: "ef7", bncc: "ef07ci01" })).toBe(true);
    expect(match({ subject: "Ciências", gradeId: "ef8" })).toBe(false);
    expect(match({ bncc: "EF07CI02" })).toBe(false);
  });
});
