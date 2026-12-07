export const SAFE_NOUNS: readonly string[] = [
  "Coruja",
  "Águia",
  "Tigre",
  "Lobo",
  "Golfinho",
  "Falcão",
  "Raposa",
  "Panda",
  "Lince",
  "Tucano",
  "Arara",
  "Pinguim",
  "Jaguar",
  "Sabiá",
  "Camaleão",
  "Polvo",
  "Cometa",
  "Átomo",
  "Elétron",
  "Fóton",
  "Quasar",
  "Nebulosa",
  "Estrela",
  "Planeta",
  "Órbita",
  "Prisma",
  "Cristal",
  "Vulcão",
  "Oceano",
  "Farol",
  "Bússola",
  "Meteoro",
  "Aurora",
  "Galáxia",
  "Vértice",
  "Vetor",
  "Fênix",
  "Pégaso",
  "Condor",
  "Gavião",
];

export const SAFE_ADJECTIVES: readonly string[] = [
  "Brilhante",
  "Veloz",
  "Audaz",
  "Gentil",
  "Forte",
  "Ágil",
  "Genial",
  "Valente",
  "Alegre",
  "Fiel",
  "Nobre",
  "Solar",
  "Lunar",
  "Perspicaz",
  "Radiante",
  "Vibrante",
  "Estelar",
  "Leal",
  "Celeste",
  "Sagaz",
  "Tenaz",
  "Vivaz",
  "Capaz",
  "Eficaz",
  "Cortês",
  "Exemplar",
  "Singular",
  "Boreal",
  "Austral",
  "Original",
  "Sutil",
  "Jovial",
  "Incrível",
  "Notável",
  "Estável",
  "Amigável",
  "Admirável",
  "Supersonar",
  "Focal",
  "Serial",
];

const BLOCKED_TERMS: readonly string[] = [
  "idiota",
  "burro",
  "otario",
  "imbecil",
  "fdp",
  "pqp",
  "caralho",
  "porra",
  "merda",
  "bosta",
  "puta",
  "vagabundo",
  "cuzao",
  "arrombado",
  "desgraca",
  "nazista",
  "hitler",
  "racista",
  "babaca",
  "palhaco",
];

const PII_PATTERN =
  /[@]|(?:\d[\s.\-()]*){7,}/;

function normalizeForModeration(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/[^a-z0-9]/g, "");
}

export function generateSafeNickname(
  usedNicknames?: ReadonlySet<string>,
  rand: () => number = Math.random,
): string {
  const maxAttempts = 32;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const noun = SAFE_NOUNS[Math.floor(rand() * SAFE_NOUNS.length)]!;
    const adj = SAFE_ADJECTIVES[Math.floor(rand() * SAFE_ADJECTIVES.length)]!;
    const candidate = `${noun} ${adj}`;
    if (!usedNicknames || !usedNicknames.has(candidate)) {
      return candidate;
    }
  }

  const noun = SAFE_NOUNS[Math.floor(rand() * SAFE_NOUNS.length)]!;
  const adj = SAFE_ADJECTIVES[Math.floor(rand() * SAFE_ADJECTIVES.length)]!;
  const suffix = Math.floor(rand() * 90) + 10;
  return `${noun} ${adj} ${suffix}`;
}

export type NicknameValidationResult =
  | { ok: true; nickname: string }
  | { ok: false; reason: string };

export function validateCustomNickname(raw: string): NicknameValidationResult {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (trimmed.length < 2 || trimmed.length > 24) {
    return {
      ok: false,
      reason: "O apelido deve ter entre 2 e 24 caracteres.",
    };
  }

  if (PII_PATTERN.test(trimmed)) {
    return {
      ok: false,
      reason: "Não informe e-mail, telefone ou documentos no apelido.",
    };
  }

  const normalized = normalizeForModeration(trimmed);
  for (const term of BLOCKED_TERMS) {
    if (normalized.includes(term)) {
      return {
        ok: false,
        reason: "Escolha um apelido respeitoso para exibir na lousa.",
      };
    }
  }

  return { ok: true, nickname: trimmed };
}
