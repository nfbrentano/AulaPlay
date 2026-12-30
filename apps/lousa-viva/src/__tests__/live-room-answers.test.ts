import { describe, expect, it, vi } from "vitest";
import {
  createPagedAnswerFeed,
  mergeAnswers,
  type AnswerPage,
  type LiveAnswersState,
} from "@/lib/live-room-answer-feed";
import { createLatestWriter } from "@/lib/latest-writer";
import {
  computeLiveQuestionProgress,
  regradePlayers,
} from "@/lib/live-room-grading";
import type {
  LiveRoomAnswerDoc,
  LiveRoomHostQuestion,
  LiveRoomPlayerDoc,
} from "@/lib/live-room-firestore";

function answer(
  playerId: string,
  questionId: string,
  submittedAtMs: number,
  optionId: "A" | "B" = "A",
): LiveRoomAnswerDoc {
  return {
    answerId: `${playerId}_${questionId}`,
    playerId,
    questionId,
    optionId,
    responseMs: 1_000,
    submittedAtMs,
  };
}

/** In-memory stand-in for the ordered, limited Firestore listeners. */
function fakeServer(pageSize: number) {
  const docs: LiveRoomAnswerDoc[] = [];
  const listeners = new Set<{ emit: () => void; fail: () => void }>();
  const compare = (a: LiveRoomAnswerDoc, b: LiveRoomAnswerDoc) =>
    a.submittedAtMs - b.submittedAtMs || a.answerId.localeCompare(b.answerId);
  let fromServer = true;
  return {
    listeners,
    setOnline(online: boolean) {
      fromServer = online;
      for (const l of [...listeners]) l.emit();
    },
    add(...items: LiveRoomAnswerDoc[]) {
      docs.push(...items);
      docs.sort(compare);
      for (const l of [...listeners]) l.emit();
    },
    listenPage(
      cursor: LiveRoomAnswerDoc | null,
      onPage: (page: AnswerPage<LiveRoomAnswerDoc>) => void,
      onError: (err: Error) => void,
    ) {
      const listener = {
        emit: () => {
          const page = docs
            .filter((d) => !cursor || compare(d, cursor) > 0)
            .slice(0, pageSize);
          onPage({
            answers: page,
            lastCursor: page[page.length - 1] ?? null,
            fromServer,
          });
        },
        fail: () => {
          listeners.delete(listener);
          onError(new Error("unavailable"));
        },
      };
      listeners.add(listener);
      listener.emit();
      return () => listeners.delete(listener);
    },
  };
}

function follow(server: ReturnType<typeof fakeServer>, pageSize: number) {
  const states: LiveAnswersState[] = [];
  const stop = createPagedAnswerFeed<LiveRoomAnswerDoc>({
    pageSize,
    listenPage: server.listenPage,
    onState: (s) => states.push(s),
    retryDelayMs: () => 1_000,
  });
  return { stop, states, last: () => states[states.length - 1]! };
}

describe("paged answer feed", () => {
  it.each([0, 499, 500, 501, 1000, 1001, 1800])(
    "receives all %i answers, even with equal timestamps",
    (total) => {
      const server = fakeServer(500);
      server.add(
        ...Array.from({ length: total }, (_, i) =>
          answer(`p${String(i).padStart(4, "0")}`, "q1", 1_000),
        ),
      );
      const feed = follow(server, 500);
      expect(feed.last()).toMatchObject({ ready: true, synced: true });
      expect(new Set(feed.last().answers.map((a) => a.answerId)).size).toBe(total);
      expect(feed.last().answers).toHaveLength(total);
      feed.stop();
      expect(server.listeners.size).toBe(0);
    },
  );

  it("keeps answers pushed out of a page by one saved out of order", () => {
    const server = fakeServer(3);
    const feed = follow(server, 3);
    for (let i = 1; i <= 7; i += 1) server.add(answer(`p${i}`, "q1", i * 10));
    server.add(answer("late", "q1", 15));
    expect(feed.last().answers).toHaveLength(8);
  });

  it("reports the drop, retries and recovers without losing answers", () => {
    vi.useFakeTimers();
    try {
      const server = fakeServer(3);
      const feed = follow(server, 3);
      server.add(answer("p1", "q1", 1), answer("p2", "q1", 2));
      [...server.listeners][0]!.fail();
      expect(feed.last()).toMatchObject({ ready: true, synced: false });
      server.add(answer("p3", "q1", 3), answer("p4", "q1", 4));
      expect(feed.last().answers).toHaveLength(2);
      vi.advanceTimersByTime(1_000);
      expect(feed.last()).toMatchObject({ ready: true, synced: true });
      expect(feed.last().answers).toHaveLength(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it("is not ready, and opens no page, while only the local cache answered", () => {
    const server = fakeServer(2);
    server.setOnline(false);
    server.add(answer("p1", "q1", 1), answer("p2", "q1", 2));
    const feed = follow(server, 2);
    expect(feed.last()).toMatchObject({ ready: false, synced: false });
    expect(server.listeners.size).toBe(1);
    server.setOnline(true);
    expect(feed.last()).toMatchObject({ ready: true, synced: true });
  });

  it("closes full pages after a while and keeps following the last one", () => {
    vi.useFakeTimers();
    try {
      const server = fakeServer(2);
      const feed = follow(server, 2);
      for (let i = 1; i <= 5; i += 1) server.add(answer(`p${i}`, "q1", i));
      expect(server.listeners.size).toBe(3);
      server.setOnline(false);
      vi.advanceTimersByTime(5_000);
      expect(server.listeners.size).toBe(3);
      server.setOnline(true);
      expect(server.listeners.size).toBe(1);
      server.add(answer("p6", "q1", 6), answer("p7", "q1", 7));
      expect(feed.last()).toMatchObject({ ready: true, synced: true });
      expect(feed.last().answers).toHaveLength(7);
      feed.stop();
      expect(server.listeners.size).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("merges readings without repeating answers", () => {
    const a = answer("p1", "q1", 1);
    expect(mergeAnswers([a], [a, answer("p1", "q2", 2)])).toHaveLength(2);
  });
});

const QUESTIONS = ["q1", "q2", "q3"].map((id) => ({
  id,
  prompt: id,
  correctOptionId: "A",
  points: 1000,
  timeLimitSeconds: 30,
})) as unknown as LiveRoomHostQuestion[];

function player(patch: Partial<LiveRoomPlayerDoc> = {}): LiveRoomPlayerDoc {
  return {
    playerId: "p1",
    nickname: "Coruja",
    score: 0,
    correctCount: 0,
    answeredCount: 0,
    streak: 0,
    totalResponseMs: 0,
    kicked: false,
    lastFeedback: null,
    joinedAtMs: 0,
    ...patch,
  };
}

function regrade(
  p: LiveRoomPlayerDoc,
  answers: LiveRoomAnswerDoc[],
  patch: Partial<Parameters<typeof regradePlayers>[0]> = {},
) {
  return regradePlayers({
    players: [p],
    answers,
    questions: QUESTIONS,
    pacingMode: "self_paced",
    revealedCount: 0,
    dynamic: "classic",
    answersComplete: true,
    ...patch,
  })[0]!;
}

describe("regradePlayers", () => {
  // speed bonus for 1s of 30s = 290; second correct in a row adds 100
  it("grades in submission order, whatever the order received", () => {
    const result = regrade(player(), [
      answer("p1", "q3", 30),
      answer("p1", "q1", 10),
      answer("p1", "q2", 20, "B"),
    ]);
    expect(result.player).toMatchObject({
      score: 2580,
      correctCount: 2,
      answeredCount: 3,
      streak: 1,
      totalResponseMs: 3_000,
    });
    expect(result.player.lastFeedback?.questionId).toBe("q3");
  });

  it("changes nothing when the same answers are graded again", () => {
    const answers = [answer("p1", "q1", 10), answer("p1", "q2", 20)];
    let current = regrade(player(), answers).player;
    expect(current.score).toBe(2680);
    for (let i = 0; i < 3; i += 1) {
      const again = regrade(current, answers);
      expect(again.totals).toBeNull();
      current = again.player;
    }
    expect(current.score).toBe(2680);
  });

  it("repairs totals that were doubled by an earlier reload", () => {
    const result = regrade(player({ score: 2580, correctCount: 2, answeredCount: 2 }), [
      answer("p1", "q1", 10),
    ]);
    expect(result.player).toMatchObject({ score: 1290, answeredCount: 1 });
  });

  it("keeps the Crypto Hack balance and grades repeated cycles", () => {
    const result = regrade(
      player({ score: 75 }),
      [answer("p1", "q1", 10), answer("p1", "q1__r1", 20)],
      { dynamic: "crypto_hack" },
    );
    expect(result.player).toMatchObject({ score: 75, correctCount: 2, answeredCount: 2 });
  });

  it("teacher-paced: skips the open question and breaks the streak on a missing answer", () => {
    const answers = [answer("p1", "q1", 10), answer("p1", "q3", 30)];
    const live = { pacingMode: "live_sync" as const };
    expect(regrade(player(), answers, { ...live, revealedCount: 2 }).player).toMatchObject({
      score: 1290,
      answeredCount: 1,
      streak: 0,
    });
    expect(regrade(player(), answers, { ...live, revealedCount: 3 }).player).toMatchObject({
      score: 2580,
      answeredCount: 2,
      streak: 1,
    });
  });

  it("never lowers saved totals while answers may be missing", () => {
    const saved = player({ score: 2680, correctCount: 2, answeredCount: 2, streak: 2 });
    const result = regrade(saved, [answer("p1", "q1", 10)], { answersComplete: false });
    expect(result).toEqual({ player: saved, totals: null });
  });

  it.each(["self_paced", "live_sync"] as const)(
    "%s: keeps saved totals when the answer key lacks a question",
    (pacingMode) => {
      const saved = player({ score: 5000, answeredCount: 4 });
      const result = regrade(saved, [answer("p1", "deck2_q1", 10)], {
        pacingMode,
        revealedCount: 1,
      });
      expect(result).toEqual({ player: saved, totals: null });
    },
  );
});

describe("createLatestWriter", () => {
  it("keeps one write in flight per key and then saves only the latest value", async () => {
    const saved: string[] = [];
    const release: (() => void)[] = [];
    const write = createLatestWriter<number>((key, value) => {
      saved.push(`${key}${value}`);
      return new Promise((resolve) => release.push(resolve));
    });
    const done = write("a", 1);
    void write("a", 2);
    void write("a", 3);
    void write("b", 1);
    expect(saved).toEqual(["a1", "b1"]);
    release[0]!();
    await vi.waitFor(() => expect(saved).toEqual(["a1", "b1", "a3"]));
    release[2]!();
    await done;
    await write("a", 3);
    expect(saved).toHaveLength(3);
  });

  it("allows a failed value to be sent again", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue(undefined);
    const write = createLatestWriter<number>(save);
    await write("a", 1);
    await write("a", 1);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("CT03 (CA08): throttles consecutive writes per key using minIntervalMs while sending the first write immediately", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-30T12:00:00.000Z"));
      const saved: Array<{ key: string; value: number; atMs: number }> = [];
      const startMs = Date.now();
      const write = createLatestWriter<number>(
        async (key, value) => {
          saved.push({ key, value, atMs: Date.now() - startMs });
        },
        { minIntervalMs: 1_500 },
      );

      // Burst of 5 updates within < 200ms
      void write("playerCount", 1);
      expect(saved).toEqual([{ key: "playerCount", value: 1, atMs: 0 }]);

      vi.advanceTimersByTime(40);
      void write("playerCount", 2);
      vi.advanceTimersByTime(40);
      void write("playerCount", 3);
      vi.advanceTimersByTime(40);
      void write("playerCount", 4);
      vi.advanceTimersByTime(40);
      const lastDone = write("playerCount", 5);

      // At t = 160ms and even t = 1499ms, intermediate writes have NOT fired
      expect(saved).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1_339);
      expect(saved).toHaveLength(1);

      // At t = 1500ms since first write, only the coalesced latest value (5) is saved
      await vi.advanceTimersByTimeAsync(1);
      await lastDone;
      expect(saved).toEqual([
        { key: "playerCount", value: 1, atMs: 0 },
        { key: "playerCount", value: 5, atMs: 1_500 },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("computeLiveQuestionProgress (CT04 / CA07)", () => {
  it("counts active students' unique answers in memory and ignores duplicates, kicked, left, and other questions", () => {
    const progress = computeLiveQuestionProgress({
      players: [
        player({ playerId: "p1", kicked: false, left: false }),
        player({ playerId: "p2", kicked: false, left: false }),
        player({ playerId: "p3", kicked: false, left: false }),
        player({ playerId: "p_left", kicked: false, left: true }),
        player({ playerId: "p_kicked", kicked: true, left: false }),
      ],
      answers: [
        answer("p1", "q1", 100, "A"),
        answer("p1", "q1", 150, "B"), // duplicate for same player+question ignored
        answer("p2", "q1", 200, "B"),
        answer("p3", "q2", 210, "A"), // different question ignored
        answer("p_left", "q1", 120, "A"), // voluntarily left ignored
        answer("p_kicked", "q1", 130, "B"), // kicked ignored
      ],
      questionId: "q1",
    });

    expect(progress.answeredCount).toBe(2);
    expect(progress.distribution).toEqual({
      A: 1,
      B: 1,
      C: 0,
      D: 0,
    });

    expect(
      computeLiveQuestionProgress({
        players: [player({ playerId: "p1" })],
        answers: [answer("p1", "q1", 100, "A")],
        questionId: null,
      }),
    ).toEqual({
      answeredCount: 0,
      distribution: { A: 0, B: 0, C: 0, D: 0 },
    });
  });
});
