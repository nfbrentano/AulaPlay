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
