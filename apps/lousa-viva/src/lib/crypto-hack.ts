import type {
  CryptoHackConfig,
  CryptoHackTerminalRewardType,
  GameQuestion,
} from "@lousa-viva/contracts/schemas";

export const CRYPTO_VAULT_PASSWORD_POOL = [
  "SOLAR-7",
  "NEBULA-3",
  "PIXEL-9",
  "COMETA-4",
  "ORBITA-8",
  "ASTRO-5",
  "PULSAR-2",
  "QUASAR-6",
  "PRISMA-1",
  "TURBO-4",
  "NEXUS-7",
  "ALPHA-2",
  "CIPHER-5",
  "MATRIX-8",
  "BINARY-6",
  "SPARK-3",
] as const;

export const CRYPTO_HACK_CYCLE_SUFFIX_RE = /__r\d+$/;

export const DEFAULT_CRYPTO_HACK_CONFIG: CryptoHackConfig = {
  endCondition: "time",
  durationSeconds: 300,
  targetCrypto: 1000,
  hacksEnabled: true,
};

export interface CryptoTerminalOption {
  index: 0 | 1 | 2;
  rewardType: CryptoHackTerminalRewardType;
}

export interface CryptoMiniChallengePuzzle {
  targetsAscending: number[];
  shuffledButtons: number[];
}

export interface CryptoHackTransferInput {
  attackerScore: number;
  targetScore: number;
  targetShieldActive: boolean;
  guessedPassword: string;
  targetSecretPassword: string | null | undefined;
}

export interface CryptoHackTransferResult {
  outcome: "hack_success" | "hack_blocked" | "hack_wrong_password";
  stolenAmount: number;
  newAttackerScore: number;
  newTargetScore: number;
  targetShieldRemaining: boolean;
}

function shuffleArray<T>(
  items: readonly T[],
  randomFn: () => number = Math.random,
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    const itemI = copy[i];
    const itemJ = copy[j];
    if (itemI !== undefined && itemJ !== undefined) {
      copy[i] = itemJ;
      copy[j] = itemI;
    }
  }
  return copy;
}

/**
 * Generates 4 unique human-friendly vault passwords for a joining student.
 */
export function generateVaultPasswordOptions(
  randomFn: () => number = Math.random,
): string[] {
  return shuffleArray(CRYPTO_VAULT_PASSWORD_POOL, randomFn).slice(0, 4);
}

/**
 * Shuffles a question deck deterministically or randomly for continuous Crypto Hack loops.
 */
export function shuffleQuestionsForCycle(
  questions: GameQuestion[],
  randomFn: () => number = Math.random,
): GameQuestion[] {
  return shuffleArray(questions, randomFn);
}

/**
 * Builds an immutable Firestore answer questionId for a given deck cycle (`cycle >= 0`).
 * Cycle 0 keeps the raw `questionId`; later cycles append `__r{cycle}` (truncated safely to 80 chars).
 */
export function getCycleQuestionId(questionId: string, cycle: number): string {
  const cleanId = stripCycleQuestionSuffix(questionId);
  if (cycle <= 0) return cleanId;
  const suffix = `__r${cycle}`;
  const maxPrefixLen = Math.max(1, 80 - suffix.length);
  return `${cleanId.slice(0, maxPrefixLen)}${suffix}`;
}

/**
 * Removes the `__r{cycle}` suffix added during Crypto Hack loops so pedagogical stats
 * and BNCC thermometers aggregate answers onto the canonical question id.
 */
export function stripCycleQuestionSuffix(questionId: string): string {
  return questionId.replace(CRYPTO_HACK_CYCLE_SUFFIX_RE, "");
}

/**
 * Draws 3 distinct Mysterious Terminals using weighted sampling without replacement.
 * Only includes `"hack"` when hacks are enabled and at least 1 other active student exists.
 */
export function drawThreeTerminals(
  options: { hacksEnabled: boolean; hasTargets: boolean },
  randomFn: () => number = Math.random,
): CryptoTerminalOption[] {
  const weightedPool: Array<{
    rewardType: CryptoHackTerminalRewardType;
    weight: number;
  }> = [
    { rewardType: "flat_25", weight: 28 },
    { rewardType: "plus_50_pct", weight: 22 },
    { rewardType: "double", weight: 12 },
    { rewardType: "shield", weight: 16 },
    { rewardType: "mini_bonus", weight: 18 },
  ];

  if (options.hacksEnabled && options.hasTargets) {
    weightedPool.push({ rewardType: "hack", weight: 26 });
  }

  const remaining = [...weightedPool];
  const chosen: CryptoTerminalOption[] = [];

  for (let idx = 0; idx < 3; idx += 1) {
    const totalWeight = remaining.reduce((acc, item) => acc + item.weight, 0);
    let pick = randomFn() * totalWeight;
    let selectedIndex = remaining.length - 1;
    for (let i = 0; i < remaining.length; i += 1) {
      const candidate = remaining[i];
      if (!candidate) continue;
      pick -= candidate.weight;
      if (pick <= 0) {
        selectedIndex = i;
        break;
      }
    }
    const [picked] = remaining.splice(selectedIndex, 1);
    if (picked) {
      chosen.push({
        index: idx as 0 | 1 | 2,
        rewardType: picked.rewardType,
      });
    }
  }

  return chosen;
}

/**
 * Computes the Crypto delta awarded by a non-hack terminal reward.
 * - `flat_25`: +25
 * - `plus_50_pct`: ceil(50% of score), minimum +15
 * - `double`: +score (doubles total), or +25 if score is 0
 * - `shield`: +0 (activates anti-hack shield)
 * - `mini_bonus`: +60 on mini-challenge win, +10 consolation on miss
 */
export function computeCryptoReward(params: {
  rewardType: Exclude<CryptoHackTerminalRewardType, "hack">;
  currentScore: number;
  miniChallengeSuccess?: boolean;
}): { deltaPoints: number; activatesShield: boolean } {
  const safeScore = Math.max(0, Math.round(params.currentScore));

  switch (params.rewardType) {
    case "flat_25":
      return { deltaPoints: 25, activatesShield: false };
    case "plus_50_pct":
      return {
        deltaPoints: Math.max(15, Math.ceil(safeScore * 0.5)),
        activatesShield: false,
      };
    case "double":
      return {
        deltaPoints: safeScore === 0 ? 25 : safeScore,
        activatesShield: false,
      };
    case "shield":
      return { deltaPoints: 0, activatesShield: true };
    case "mini_bonus":
      return {
        deltaPoints: params.miniChallengeSuccess ? 60 : 10,
        activatesShield: false,
      };
  }
}

/**
 * Creates a fast 5-second ascending sequence mini-challenge for the `mini_bonus` terminal.
 */
export function createMiniChallengePuzzle(
  randomFn: () => number = Math.random,
): CryptoMiniChallengePuzzle {
  const set = new Set<number>();
  while (set.size < 4) {
    set.add(10 + Math.floor(randomFn() * 89));
  }
  const targetsAscending = [...set].sort((a, b) => a - b);
  const shuffledButtons = shuffleArray(targetsAscending, randomFn);
  return { targetsAscending, shuffledButtons };
}

/**
 * Resolves a hack attempt on the teacher host client, verifying the guessed password against
 * the private secret, consuming an active shield if present, or stealing 25% (min 10, capped
 * by target balance so target score never goes negative).
 */
export function resolveCryptoHackTransfer(
  input: CryptoHackTransferInput,
): CryptoHackTransferResult {
  const attackerScore = Math.max(0, Math.round(input.attackerScore));
  const targetScore = Math.max(0, Math.round(input.targetScore));
  const normalizedGuess = input.guessedPassword.trim();
  const normalizedSecret = (input.targetSecretPassword ?? "").trim();

  if (!normalizedSecret || normalizedGuess !== normalizedSecret) {
    return {
      outcome: "hack_wrong_password",
      stolenAmount: 0,
      newAttackerScore: attackerScore,
      newTargetScore: targetScore,
      targetShieldRemaining: input.targetShieldActive,
    };
  }

  if (input.targetShieldActive) {
    return {
      outcome: "hack_blocked",
      stolenAmount: 0,
      newAttackerScore: attackerScore,
      newTargetScore: targetScore,
      targetShieldRemaining: false,
    };
  }

  const rawSteal = Math.max(10, Math.round(targetScore * 0.25));
  const stolenAmount = targetScore <= 0 ? 0 : Math.min(targetScore, rawSteal);

  return {
    outcome: "hack_success",
    stolenAmount,
    newAttackerScore: attackerScore + stolenAmount,
    newTargetScore: Math.max(0, targetScore - stolenAmount),
    targetShieldRemaining: false,
  };
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr32(x: number, n: number): number {
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

/**
 * Pure synchronous FIPS 180-4 SHA-256 digest (hex) so public player identifiers can be
 * derived identically in SSR, insecure LAN HTTP contexts, browser clients, and unit tests.
 */
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const w15 = w[i - 15]!;
      const w2 = w[i - 2]!;
      const s0 = rotr32(w15, 7) ^ rotr32(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr32(w2, 17) ^ rotr32(w2, 19) ^ (w2 >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, "0"))
    .join("");
}

/**
 * Derives a one-way public player identifier (`pub_<32hex>`) from a private `playerId`
 * so public room documents (`rankingsJson` and `events`) never expose the private path token.
 */
export function toPublicPlayerId(playerId: string): string {
  return `pub_${sha256Hex(playerId.trim()).slice(0, 32)}`;
}

export interface CryptoHackEligibilityPlayer {
  playerId: string;
  kicked?: boolean;
  left?: boolean;
}

export interface CryptoHackEligibilityAnswer {
  answerId?: string;
  playerId: string;
  questionId: string;
  optionId: string;
}

export interface CryptoHackEligibilityQuestion {
  id: string;
  correctOptionId: string;
}

export interface CryptoHackEligibilityRequest {
  requestId: string;
  attackerId: string;
  questionId?: string;
  kind: "terminal_reward" | "hack_attempt";
  targetId?: string | null;
}

export type CryptoHackIneligibleReason =
  | "invalid_request_id"
  | "invalid_attacker"
  | "already_consumed"
  | "missing_answer"
  | "wrong_answer"
  | "invalid_target";

export type CryptoHackEligibilityResult =
  | {
      eligible: true;
      consumptionKey: string;
      questionId: string;
      resolvedTargetId: string | null;
    }
  | {
      eligible: false;
      reason: CryptoHackIneligibleReason;
      consumptionKey: string | null;
      questionId: string | null;
      resolvedTargetId: null;
    };

/**
 * Validates on the teacher host that a `hackRequest` corresponds to an active attacker,
 * an existing and genuinely correct answer for `(attackerId, questionId)`, has not yet been
 * consumed in the session, and (for `hack_attempt`) resolves a public `pub_...` targetId
 * to an active target player's private `playerId`.
 */
export function evaluateCryptoHackRequestEligibility(params: {
  request: CryptoHackEligibilityRequest;
  players: readonly CryptoHackEligibilityPlayer[];
  answers: readonly CryptoHackEligibilityAnswer[];
  questions: readonly CryptoHackEligibilityQuestion[];
  consumedKeys: ReadonlySet<string> | Set<string>;
  consumeOnApprove?: boolean;
}): CryptoHackEligibilityResult {
  const attackerId = params.request.attackerId.trim();
  const prefix = `${attackerId}_`;
  const inferredQuestionId = params.request.requestId.startsWith(prefix)
    ? params.request.requestId.slice(prefix.length)
    : "";
  const questionId = (params.request.questionId?.trim() || inferredQuestionId).trim();
  const consumptionKey = `${attackerId}_${questionId}`;

  if (!attackerId || !questionId || params.request.requestId !== consumptionKey) {
    return {
      eligible: false,
      reason: "invalid_request_id",
      consumptionKey: null,
      questionId: null,
      resolvedTargetId: null,
    };
  }

  const attacker = params.players.find(
    (p) => p.playerId === attackerId && !p.kicked && !p.left,
  );
  if (!attacker) {
    return {
      eligible: false,
      reason: "invalid_attacker",
      consumptionKey,
      questionId,
      resolvedTargetId: null,
    };
  }

  if (params.consumedKeys.has(consumptionKey)) {
    return {
      eligible: false,
      reason: "already_consumed",
      consumptionKey,
      questionId,
      resolvedTargetId: null,
    };
  }

  const answer = params.answers.find(
    (a) => a.playerId === attackerId && a.questionId === questionId,
  );
  if (!answer) {
    return {
      eligible: false,
      reason: "missing_answer",
      consumptionKey,
      questionId,
      resolvedTargetId: null,
    };
  }

  const canonicalQuestionId = stripCycleQuestionSuffix(questionId);
  const question = params.questions.find((q) => q.id === canonicalQuestionId);
  if (!question || answer.optionId !== question.correctOptionId) {
    return {
      eligible: false,
      reason: "wrong_answer",
      consumptionKey,
      questionId,
      resolvedTargetId: null,
    };
  }

  let resolvedTargetId: string | null = null;
  if (params.request.kind === "hack_attempt") {
    const publicTargetId = params.request.targetId?.trim() ?? "";
    if (!publicTargetId) {
      return {
        eligible: false,
        reason: "invalid_target",
        consumptionKey,
        questionId,
        resolvedTargetId: null,
      };
    }
    const target = params.players.find(
      (p) =>
        !p.kicked &&
        !p.left &&
        p.playerId !== attackerId &&
        toPublicPlayerId(p.playerId) === publicTargetId,
    );
    if (!target) {
      return {
        eligible: false,
        reason: "invalid_target",
        consumptionKey,
        questionId,
        resolvedTargetId: null,
      };
    }
    resolvedTargetId = target.playerId;
  }

  if (
    params.consumeOnApprove !== false &&
    typeof (params.consumedKeys as Set<string>).add === "function"
  ) {
    (params.consumedKeys as Set<string>).add(consumptionKey);
  }

  return {
    eligible: true,
    consumptionKey,
    questionId,
    resolvedTargetId,
  };
}
