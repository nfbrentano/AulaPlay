"use client";

import { QuestionImage } from "@/components/QuestionImage";
import { ReadAloudControl } from "@/components/ReadAloudControl";
import { LiveRegion } from "@/components/ui/LiveRegion";
import { liveReadAloudContent } from "@/lib/read-aloud-content";
import { useReadAloud } from "@/lib/use-read-aloud";
import { pickDeckLanguages, withDeckLanguages } from "@/lib/content-language";
import { PreferencesButton } from "@/components/PreferencesButton";
import { isSoundMuted } from "@/lib/display-preferences";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  CryptoHackConfig,
  CryptoHackEvent,
  CryptoHackPlayerFeedback,
  GameSessionPlayerRanking,
  OptionId,
  PublicGameSession,
} from "@lousa-viva/contracts/schemas";
import { useAuth } from "@/components/AuthProvider";
import { useLocale } from "@/components/LocaleProvider";
import {
  ArrowLeftIcon,
  ConfirmDialog,
  ConnectionNotice,
  Dialog,
  ErrorState,
  GameButton,
  LoadingState,
} from "@/components/ui";
import {
  computeCryptoReward,
  DEFAULT_CRYPTO_HACK_CONFIG,
  evaluateCryptoHackRequestEligibility,
  resolveCryptoHackTransfer,
  sha256Hex,
  toPublicPlayerId,
} from "@/lib/crypto-hack";
import { getExitFlowMessages } from "@/lib/exit-flow-i18n";
import { formatMessage } from "@/lib/i18n";
import {
  mergeAnswers,
  type LiveAnswersState,
} from "@/lib/live-room-answer-feed";
import { createLatestWriter } from "@/lib/latest-writer";
import { resolveLiveRoomShortcut } from "@/lib/live-room-shortcuts";
import {
  computeLiveQuestionProgress,
  hasAllActivePlayersAnswered,
  regradePlayers,
  type LivePlayerTotals,
  type RegradedPlayer,
} from "@/lib/live-room-grading";
import {
  buildLiveRoomSummary,
  commitCryptoResolutionBatch,
  createEmptyDistribution,
  deleteCryptoHackRequest,
  fetchLiveRoomAnswers,
  fetchSingleLiveRoomAnswer,
  generateLiveRoomQrSvg,
  kickLiveRoomPlayer,
  LIVE_ROOM_SYNC_THROTTLE_MS,
  loadConsumedCryptoHackKeys,
  loadLiveRoomHostPayload,
  saveConsumedCryptoHackKeys,
  saveLiveRoomHostPayload,
  subscribeToCryptoEvents,
  subscribeToCryptoHackRequests,
  subscribeToCryptoSecrets,
  subscribeToLiveRoom,
  subscribeToLiveRoomAnswers,
  subscribeToLiveRoomPlayers,
  toLiveRoomCurrentQuestion,
  toPublicPlayerRankings,
  updateLiveRoomHostState,
  updateLiveRoomPlayerScore,
  type CryptoHackRequestDoc,
  type LiveRoomAnswerDoc,
  type LiveRoomDoc,
  type LiveRoomHostPayload,
  type LiveRoomPlayerDoc,
} from "@/lib/live-room-firestore";
import {
  matchReportPath,
  recordFinishedMatch,
  roomMatchId,
} from "@/lib/finish-match";
import { loadMatchState } from "@/lib/match-storage";
import { ARENA_THEME_TOKENS, OPTION_PALETTE } from "@/lib/option-palette";
import { buildPlayerRankings } from "@/lib/pedagogical-report";
import { resolveQrLiveDeck } from "@/lib/realtime-client";
import { playFinishSound, playRevealSound } from "@/lib/sound-effects";
import { loadTeacherSession } from "@/lib/teacher-firestore";
import { OptionShapeIcon } from "./OptionShapeIcon";
import { TeamRoster, TeamStandingsBoard } from "./TeamViews";
import {
  buildTeamStandings,
  countsInTeam,
  hasEnoughTeams,
  LIVE_ROOM_PLAYER_LIMIT,
  type LiveTeamStanding,
} from "@/lib/live-room-teams";
import {
  assignLiveRoomTeams,
  moveLiveRoomPlayer,
  releaseLiveRoomTeamPlaces,
  removeLiveRoomTeamPlayer,
  shuffleLiveRoomTeams,
} from "@/lib/live-room-teams-firestore";
import { useConnectionNotice } from "@/lib/connection-status";

/** Short drops are normal; the teacher is only warned when one lasts. */
const ANSWERS_WARNING_DELAY_MS = 5_000;
/** Overlap when checking the latest answers, for ones saved out of order. */
const ANSWERS_CHECK_OVERLAP_MS = 15_000;

interface QrLiveArenaClientProps {
  sessionId: string;
  pin: string;
  initialSession: PublicGameSession | null;
}

export function QrLiveArenaClient({
  sessionId,
  pin,
  initialSession,
}: QrLiveArenaClientProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { locale, t, formatNumber } = useLocale();
  const tRef = useRef(t);
  tRef.current = t;

  const [hostPayload, setHostPayload] = useState<LiveRoomHostPayload | null>(
    null,
  );
  const [room, setRoom] = useState<LiveRoomDoc | null>(null);
  const [roomLoaded, setRoomLoaded] = useState(false);
  const [players, setPlayers] = useState<LiveRoomPlayerDoc[]>([]);
  const [answerFeed, setAnswerFeed] = useState<LiveAnswersState>({
    answers: [],
    ready: false,
    synced: false,
  });
  const answers = answerFeed.answers;
  const answersLive = answerFeed.ready && answerFeed.synced;
  const [answersDelayed, setAnswersDelayed] = useState(false);
  const [incompleteOpen, setIncompleteOpen] = useState(false);
  const [finishWaiting, setFinishWaiting] = useState(false);
  const [qrSvg, setQrSvg] = useState<string>("");
  const [joinUrl, setJoinUrl] = useState<string>("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cryptoSecondsLeft, setCryptoSecondsLeft] = useState<number | null>(
    null,
  );
  const [cryptoRequests, setCryptoRequests] = useState<CryptoHackRequestDoc[]>(
    [],
  );
  const [cryptoSecrets, setCryptoSecrets] = useState<Map<string, string>>(
    () => new Map(),
  );
  const [cryptoEvents, setCryptoEvents] = useState<CryptoHackEvent[]>([]);
  const [busyAction, setBusyAction] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const exitText = useMemo(() => getExitFlowMessages(locale), [locale]);

  const incompleteOpenRef = useRef(false);
  const showIncompleteDialog = useCallback((open: boolean) => {
    incompleteOpenRef.current = open;
    setIncompleteOpen(open);
  }, []);

  const processedCryptoReqIdsRef = useRef<Set<string>>(new Set());
  const consumedCryptoKeysRef = useRef<{
    scope: string;
    keys: Set<string>;
  }>({ scope: "", keys: new Set() });
  const hackQueueRunningRef = useRef(false);
  const autoRevealedQuestionRef = useRef<string | null>(null);
  const finishingRef = useRef(false);

  const getConsumedCryptoKeys = useCallback(
    (effectiveSessionKey: string): Set<string> => {
      const scope = `${pin}:${effectiveSessionKey}`;
      if (consumedCryptoKeysRef.current.scope !== scope) {
        consumedCryptoKeysRef.current = {
          scope,
          keys: loadConsumedCryptoHackKeys(pin, effectiveSessionKey),
        };
      }
      return consumedCryptoKeysRef.current.keys;
    },
    [pin],
  );

  // Build QR code locally for display in Lobby / modal
  useEffect(() => {
    if (typeof window === "undefined") return;
    const effectiveLang = room?.locale ?? locale;
    const url = `${window.location.origin}/j/${pin}?lang=${encodeURIComponent(effectiveLang)}`;
    setJoinUrl(url);
    void generateLiveRoomQrSvg(url)
      .then((svg) => setQrSvg(svg))
      .catch(() => {});
  }, [locale, pin, room?.locale]);

  // Hydrate host payload (contains correctOptionId & explanations on teacher side only)
  useEffect(() => {
    const localHost = loadLiveRoomHostPayload(pin);
    if (localHost && localHost.questions.length > 0) {
      setHostPayload(localHost);
      return;
    }

    let cancelled = false;
    void (async () => {
      const match = loadMatchState(sessionId);
      let deck = resolveQrLiveDeck({ initialSession, matchState: match });
      if (!deck && user?.uid) {
        const saved = await loadTeacherSession(user.uid, sessionId).catch(
          () => null,
        );
        if (!cancelled && saved?.session) {
          deck = saved.session.gameDeck;
        }
      }

      if (cancelled) return;
      if (deck && deck.questions.length > 0) {
        const rebuilt: LiveRoomHostPayload = {
          pin,
          sessionId,
          deckId: deck.deckId,
          lessonId: deck.lessonId,
          title: deck.title,
          ...(deck.metadata.subject ? { subject: deck.metadata.subject } : {}),
          ...(deck.metadata.grade ? { grade: deck.metadata.grade } : {}),
          bnccCodes: deck.metadata.bnccCodes,
          dynamic: room?.dynamic ?? "classic",
          pacingMode: room?.pacingMode ?? "live_sync",
          allowCustomName: room?.allowCustomName ?? false,
          totalGames: room?.totalGames ?? 1,
          questions: withDeckLanguages(deck.questions, deck.metadata),
          startedAtMs: Date.now(),
        };
        saveLiveRoomHostPayload(rebuilt);
        setHostPayload(rebuilt);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialSession, pin, room?.allowCustomName, room?.dynamic, room?.pacingMode, room?.totalGames, sessionId, user?.uid]);

  // Subscribe to Firestore live room, players, and answers
  useEffect(() => {
    const unsubRoom = subscribeToLiveRoom(
      pin,
      (nextRoom) => {
        setRoom(nextRoom);
        setRoomLoaded(true);
      },
      () => {
        setLoadError(tRef.current.liveRoom.arenaSyncError);
        setRoomLoaded(true);
      },
    );

    const unsubPlayers = subscribeToLiveRoomPlayers(pin, (nextPlayers) => {
      setPlayers(nextPlayers);
    });

    const unsubAnswers = subscribeToLiveRoomAnswers(pin, setAnswerFeed);

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubAnswers();
    };
  }, [pin]);

  useEffect(() => {
    if (answersLive) {
      setAnswersDelayed(false);
      return;
    }
    const timer = setTimeout(
      () => setAnswersDelayed(true),
      ANSWERS_WARNING_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [answersLive]);

  const answersNotice = useConnectionNotice(answersDelayed);

  const isRoomCryptoHack =
    (room?.dynamic ?? hostPayload?.dynamic) === "crypto_hack";

  // Subscribe to Crypto Hack requests, private secrets, and live feed
  useEffect(() => {
    if (!isRoomCryptoHack) return;
    const unsubReqs = subscribeToCryptoHackRequests(pin, setCryptoRequests);
    const unsubSecrets = subscribeToCryptoSecrets(pin, setCryptoSecrets);
    const unsubEvents = subscribeToCryptoEvents(pin, setCryptoEvents);
    return () => {
      unsubReqs();
      unsubSecrets();
      unsubEvents();
    };
  }, [isRoomCryptoHack, pin]);

  const activePlayers = useMemo(
    () => players.filter((p) => !p.kicked && !p.left),
    [players],
  );

  const reportPlayers = useMemo(
    () => players.filter((p) => !p.kicked),
    [players],
  );

  const liveRankings: GameSessionPlayerRanking[] = useMemo(
    () =>
      buildPlayerRankings(
        activePlayers.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          score: p.score,
          correctCount: p.correctCount,
          answeredCount: p.answeredCount,
          totalResponseMs: p.totalResponseMs,
        })),
      ),
    [activePlayers],
  );

  const toRoomPublicRankings = useCallback(
    (
      rankings: readonly GameSessionPlayerRanking[],
      sourcePlayers: readonly LiveRoomPlayerDoc[],
    ) =>
      toPublicPlayerRankings(
        rankings,
        isRoomCryptoHack
          ? {
              passwordOptionsByPlayerId: new Map(
                sourcePlayers
                  .filter((p) => !p.kicked && !p.left)
                  .map((p) => [p.playerId, p.passwordOptions]),
              ),
            }
          : undefined,
      ),
    [isRoomCryptoHack],
  );

  const publicLiveRankings: GameSessionPlayerRanking[] = useMemo(
    () => toRoomPublicRankings(liveRankings, activePlayers),
    [activePlayers, liveRankings, toRoomPublicRankings],
  );

  const teamCount = room?.teamCount ?? null;
  // In team rooms students who left keep counting, so they are graded too.
  const gradedPlayers = teamCount ? reportPlayers : activePlayers;
  const answeredIds = useMemo(
    () => new Set(answers.map((a) => a.playerId)),
    [answers],
  );
  const teamStandings = useMemo(
    () =>
      teamCount ? buildTeamStandings(players, teamCount, answeredIds) : [],
    [answeredIds, players, teamCount],
  );
  const canStartTeams = !teamCount || hasEnoughTeams(players);

  /** What phones receive: the team standings, or the individual public rankings. */
  const standingsPatch = useCallback(
    (
      rankings: GameSessionPlayerRanking[],
      standingPlayers: readonly LiveRoomPlayerDoc[],
      ids: ReadonlySet<string>,
    ) =>
      teamCount
        ? {
            teamStandings: buildTeamStandings(standingPlayers, teamCount, ids),
          }
        : { rankings: toRoomPublicRankings(rankings, standingPlayers) },
    [teamCount, toRoomPublicRankings],
  );

  const [teamBusy, setTeamBusy] = useState(false);
  const [teamError, setTeamError] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [assignRetry, setAssignRetry] = useState(0);
  const assigningRef = useRef(false);

  const runTeamAction = useCallback(async (action: () => Promise<void>) => {
    setTeamBusy(true);
    setTeamError(false);
    try {
      await action();
    } catch {
      setTeamError(true);
    } finally {
      setTeamBusy(false);
    }
  }, []);

  // Draw a team for whoever has none. The next snapshot picks up late joiners.
  useEffect(() => {
    if (!teamCount || room?.phase === "FINISHED" || assigningRef.current) return;
    const pending = activePlayers.filter((p) => !p.teamId);
    if (pending.length === 0) return;
    assigningRef.current = true;
    let failed = false;
    void assignLiveRoomTeams(pin, pending.map((p) => p.playerId))
      .catch(() => {
        failed = true;
      })
      .finally(() => {
        setTimeout(
          () => {
            assigningRef.current = false;
            setAssignRetry((n) => n + 1);
          },
          failed ? 2_000 : 300,
        );
      });
  }, [activePlayers, assignRetry, pin, room?.phase, teamCount]);

  // Students who left without answering stop counting in their team's size.
  useEffect(() => {
    if (!teamCount || !answersLive || room?.phase === "FINISHED") return;
    const ids = players
      .filter(
        (p) =>
          p.left &&
          !p.kicked &&
          p.teamId &&
          !p.teamReleased &&
          p.answeredCount === 0 &&
          !answeredIds.has(p.playerId),
      )
      .map((p) => p.playerId);
    if (ids.length === 0) return;
    void releaseLiveRoomTeamPlaces(pin, ids).catch(() => {});
  }, [answeredIds, answersLive, pin, players, room?.phase, teamCount]);

  const savePlayerCount = useMemo(
    () =>
      createLatestWriter<number>(
        async (_key, playerCount) => {
          if (finishingRef.current) throw new Error("live-room-finishing");
          await updateLiveRoomHostState(pin, { playerCount });
        },
        { minIntervalMs: LIVE_ROOM_SYNC_THROTTLE_MS },
      ),
    [pin],
  );

  // Sync playerCount in room document when players join/leave in LOBBY or self_paced (throttled)
  useEffect(() => {
    if (!room || room.phase === "FINISHED") return;
    if (room.phase !== "LOBBY" && room.pacingMode !== "self_paced") return;
    if (room.playerCount === activePlayers.length) return;
    void savePlayerCount("playerCount", activePlayers.length);
  }, [activePlayers.length, room, savePlayerCount]);

  // In-memory question progress for live_sync QUESTION_ACTIVE (0 intermediate room writes)
  const liveQuestionProgress = useMemo(
    () =>
      computeLiveQuestionProgress({
        players: activePlayers,
        answers,
        questionId:
          room?.phase === "QUESTION_ACTIVE" && room.pacingMode === "live_sync"
            ? room.currentQuestion?.id
            : null,
      }),
    [
      activePlayers,
      answers,
      room?.currentQuestion?.id,
      room?.pacingMode,
      room?.phase,
    ],
  );

  const savePlayerTotals = useMemo(
    () =>
      createLatestWriter<LivePlayerTotals>((playerId, totals) =>
        updateLiveRoomPlayerScore({
          pin,
          playerId,
          ...totals,
          skipScoreUpdate: isRoomCryptoHack,
        }),
      ),
    [isRoomCryptoHack, pin],
  );
  const saveRegraded = useCallback(
    (results: readonly RegradedPlayer[]) =>
      Promise.all(
        results.map(({ player, totals }) =>
          totals ? savePlayerTotals(player.playerId, totals) : undefined,
        ),
      ),
    [savePlayerTotals],
  );
  const saveRankings = useMemo(
    () =>
      createLatestWriter<GameSessionPlayerRanking[]>(
        async (_key, rankings) => {
          // The final ranking is saved together with the end of the match.
          if (finishingRef.current) throw new Error("live-room-finishing");
          await updateLiveRoomHostState(pin, { rankings });
        },
        { minIntervalMs: LIVE_ROOM_SYNC_THROTTLE_MS },
      ),
    [pin],
  );

  const saveTeamStandings = useMemo(
    () =>
      createLatestWriter<LiveTeamStanding[]>(
        async (_key, standings) => {
          if (finishingRef.current) throw new Error("live-room-finishing");
          await updateLiveRoomHostState(pin, { teamStandings: standings });
        },
        { minIntervalMs: LIVE_ROOM_SYNC_THROTTLE_MS },
      ),
    [pin],
  );

  // Rebuild totals whenever answers arrive. Waits for the full list, so a page
  // reload never saves partial totals. In teacher-paced rooms the open question
  // is graded by the reveal; here only answers that arrived late are picked up.
  useEffect(() => {
    if (
      !room ||
      !hostPayload ||
      !answerFeed.ready ||
      room.phase === "LOBBY" ||
      room.phase === "FINISHED" ||
      (room.pacingMode === "live_sync" && room.phase === "QUESTION_ACTIVE")
    ) {
      return;
    }
    void saveRegraded(
      regradePlayers({
        players: room.pacingMode === "self_paced" ? reportPlayers : gradedPlayers,
        answers: answerFeed.answers,
        questions: hostPayload.questions,
        pacingMode: room.pacingMode,
        revealedCount: room.currentQuestionIndex + 1,
        dynamic: room.dynamic ?? hostPayload.dynamic,
        answersComplete: true,
      }),
    );
  }, [answerFeed, gradedPlayers, hostPayload, reportPlayers, room, saveRegraded]);

  // Process pending Crypto Hack terminal rewards & hack attempts sequentially on host
  useEffect(() => {
    if (
      !room ||
      !hostPayload ||
      !answerFeed.ready ||
      !isRoomCryptoHack ||
      room.phase !== "QUESTION_ACTIVE" ||
      cryptoRequests.length === 0 ||
      hackQueueRunningRef.current
    ) {
      return;
    }

    const pending = cryptoRequests.filter(
      (req) => !processedCryptoReqIdsRef.current.has(req.requestId),
    );
    if (pending.length === 0) return;

    hackQueueRunningRef.current = true;
    const runningPlayers = new Map(
      players.map((p) => [p.playerId, { ...p }]),
    );
    const effectiveSessionKey =
      room.sessionId || hostPayload.sessionId || sessionId;
    const consumedKeys = getConsumedCryptoKeys(effectiveSessionKey);
    let knownAnswers = answerFeed.answers;

    void (async () => {
      try {
        for (const req of pending) {
          processedCryptoReqIdsRef.current.add(req.requestId);

          if (
            !knownAnswers.some(
              (a) =>
                a.playerId === req.attackerId &&
                a.questionId === req.questionId,
            )
          ) {
            const fetchedAnswer = await fetchSingleLiveRoomAnswer(
              pin,
              req.requestId,
            ).catch(() => null);
            if (fetchedAnswer) {
              knownAnswers = [...knownAnswers, fetchedAnswer];
            }
          }

          const eligibility = evaluateCryptoHackRequestEligibility({
            request: req,
            players: [...runningPlayers.values()],
            answers: knownAnswers,
            questions: hostPayload.questions,
            consumedKeys,
            consumeOnApprove: false,
          });

          if (!eligibility.eligible) {
            await deleteCryptoHackRequest(pin, req.requestId).catch(() => {});
            continue;
          }

          const attacker = runningPlayers.get(req.attackerId);
          if (!attacker || attacker.kicked || attacker.left) {
            await deleteCryptoHackRequest(pin, req.requestId).catch(() => {});
            continue;
          }

          const publicAttackerId = toPublicPlayerId(attacker.playerId);
          const publicEventId = `evt_${sha256Hex(req.requestId).slice(0, 32)}`;

          if (req.kind === "terminal_reward") {
            const rewardType =
              req.rewardType && req.rewardType !== "hack"
                ? req.rewardType
                : "flat_25";
            const { deltaPoints, activatesShield } = computeCryptoReward({
              rewardType,
              currentScore: attacker.score,
              miniChallengeSuccess:
                rewardType === "mini_bonus" ? req.deltaPoints === 60 : undefined,
            });
            const nextScore = attacker.score + deltaPoints;
            const nextShield = activatesShield ? true : Boolean(attacker.shieldActive);

            const attackerFeedback: CryptoHackPlayerFeedback = {
              requestId: req.requestId,
              kind: "terminal_reward",
              outcome: activatesShield ? "shield_activated" : "credited",
              deltaCrypto: deltaPoints,
              peerNickname: null,
              updatedAtMs: Date.now(),
            };

            const shouldPublishEvent =
              activatesShield ||
              rewardType === "double" ||
              (rewardType === "mini_bonus" && deltaPoints >= 60);

            try {
              await commitCryptoResolutionBatch({
                pin,
                requestId: req.requestId,
                attackerUpdate: {
                  playerId: attacker.playerId,
                  score: nextScore,
                  shieldActive: nextShield,
                  hackFeedback: attackerFeedback,
                },
                ...(shouldPublishEvent
                  ? {
                      event: {
                        eventId: publicEventId,
                        type: activatesShield ? "shield_gained" : "terminal_win",
                        actorId: publicAttackerId,
                        actorNickname: attacker.nickname,
                        amount: deltaPoints,
                        blocked: false,
                        message: activatesShield
                          ? formatMessage(tRef.current.liveRoom.eventShieldActivated, {
                              actor: attacker.nickname,
                            })
                          : rewardType === "double"
                            ? formatMessage(tRef.current.liveRoom.eventDoubleWin, {
                                actor: attacker.nickname,
                                amount: deltaPoints,
                              })
                            : formatMessage(tRef.current.liveRoom.eventMiniWin, {
                                actor: attacker.nickname,
                                amount: deltaPoints,
                              }),
                      },
                    }
                  : {}),
              });
              attacker.score = nextScore;
              attacker.shieldActive = nextShield;
              consumedKeys.add(eligibility.consumptionKey);
              saveConsumedCryptoHackKeys(pin, consumedKeys, effectiveSessionKey);
            } catch {
              processedCryptoReqIdsRef.current.delete(req.requestId);
            }
            continue;
          }

          if (req.kind === "hack_attempt" && eligibility.resolvedTargetId) {
            const target = runningPlayers.get(eligibility.resolvedTargetId);
            if (!target || target.kicked || target.left) {
              await deleteCryptoHackRequest(pin, req.requestId).catch(() => {});
              continue;
            }

            const targetSecret = cryptoSecrets.get(target.playerId);
            const res = resolveCryptoHackTransfer({
              attackerScore: attacker.score,
              targetScore: target.score,
              targetShieldActive: Boolean(target.shieldActive),
              guessedPassword: req.guessedPassword ?? "",
              targetSecretPassword: targetSecret,
            });

            const nowStamp = Date.now();
            const attackerFeedback: CryptoHackPlayerFeedback = {
              requestId: req.requestId,
              kind: "hack_attempt",
              outcome: res.outcome,
              deltaCrypto: res.stolenAmount,
              peerNickname: target.nickname,
              updatedAtMs: nowStamp,
            };

            const targetFeedback: CryptoHackPlayerFeedback | undefined =
              res.outcome === "hack_success"
                ? {
                    requestId: `${req.requestId}_v`,
                    kind: "hack_victim",
                    outcome: "stolen",
                    deltaCrypto: -res.stolenAmount,
                    peerNickname: attacker.nickname,
                    updatedAtMs: nowStamp,
                  }
                : res.outcome === "hack_blocked"
                  ? {
                      requestId: `${req.requestId}_v`,
                      kind: "hack_victim",
                      outcome: "shield_defended",
                      deltaCrypto: 0,
                      peerNickname: attacker.nickname,
                      updatedAtMs: nowStamp,
                    }
                  : undefined;

            const eventType =
              res.outcome === "hack_success"
                ? "hack_success"
                : res.outcome === "hack_blocked"
                  ? "hack_blocked"
                  : "hack_failed";

            const eventMessage =
              res.outcome === "hack_success"
                ? formatMessage(tRef.current.liveRoom.eventHackSuccess, {
                    actor: attacker.nickname,
                    target: target.nickname,
                    amount: res.stolenAmount,
                  })
                : res.outcome === "hack_blocked"
                  ? formatMessage(tRef.current.liveRoom.eventHackBlocked, {
                      target: target.nickname,
                      actor: attacker.nickname,
                    })
                  : formatMessage(tRef.current.liveRoom.eventHackWrongPassword, {
                      actor: attacker.nickname,
                      target: target.nickname,
                    });

            try {
              await commitCryptoResolutionBatch({
                pin,
                requestId: req.requestId,
                attackerUpdate: {
                  playerId: attacker.playerId,
                  score: res.newAttackerScore,
                  hackFeedback: attackerFeedback,
                },
                targetUpdate: {
                  playerId: target.playerId,
                  score: res.newTargetScore,
                  shieldActive: res.targetShieldRemaining,
                  ...(targetFeedback ? { hackFeedback: targetFeedback } : {}),
                },
                event: {
                  eventId: publicEventId,
                  type: eventType,
                  actorId: publicAttackerId,
                  actorNickname: attacker.nickname,
                  targetId: toPublicPlayerId(target.playerId),
                  targetNickname: target.nickname,
                  amount: res.stolenAmount,
                  blocked: res.outcome === "hack_blocked",
                  message: eventMessage,
                },
              });
              attacker.score = res.newAttackerScore;
              target.score = res.newTargetScore;
              target.shieldActive = res.targetShieldRemaining;
              consumedKeys.add(eligibility.consumptionKey);
              saveConsumedCryptoHackKeys(pin, consumedKeys, effectiveSessionKey);
            } catch {
              processedCryptoReqIdsRef.current.delete(req.requestId);
            }
          }
        }
      } finally {
        hackQueueRunningRef.current = false;
      }
    })();
  }, [
    answerFeed.answers,
    answerFeed.ready,
    cryptoRequests,
    cryptoSecrets,
    getConsumedCryptoKeys,
    hostPayload,
    isRoomCryptoHack,
    pin,
    players,
    room,
    sessionId,
  ]);

  // Team rooms: the board follows removals, departures and late answers.
  useEffect(() => {
    if (
      !room ||
      !teamCount ||
      !answerFeed.ready ||
      room.phase === "LOBBY" ||
      room.phase === "FINISHED" ||
      (room.pacingMode === "live_sync" && room.phase === "QUESTION_ACTIVE")
    ) {
      return;
    }
    if (JSON.stringify(room.teamStandings) === JSON.stringify(teamStandings)) {
      return;
    }
    void saveTeamStandings("teams", teamStandings);
  }, [answerFeed.ready, room, saveTeamStandings, teamCount, teamStandings]);

  // Keep live rankings synced in self_paced mode (individual rooms only, throttled)
  useEffect(() => {
    if (
      !room ||
      room.pacingMode !== "self_paced" ||
      room.phase === "FINISHED" ||
      teamCount
    ) {
      return;
    }
    const currentStr = JSON.stringify(room.rankings);
    const nextStr = JSON.stringify(publicLiveRankings);
    if (currentStr !== nextStr) {
      void saveRankings("rankings", publicLiveRankings);
    }
  }, [publicLiveRankings, room, saveRankings, teamCount]);

  const handleRevealCurrent = useCallback(async () => {
    if (!room || !hostPayload || busyAction) return;
    const hostQ = hostPayload.questions[room.currentQuestionIndex];
    if (!hostQ) return;

    autoRevealedQuestionRef.current = hostQ.id;
    setSecondsLeft(0);
    setBusyAction(true);
    try {
      const startedAtMs = room.currentQuestion?.startedAtMs ?? Date.now();
      let currentAnswers = answers;
      let answersComplete = answersLive;
      if (!answersLive) {
        try {
          currentAnswers = mergeAnswers(
            answers,
            await fetchLiveRoomAnswers(pin, { timeoutMs: 5_000 }),
          );
          answersComplete = true;
        } catch {
          // Late answers are graded as soon as the connection is back.
        }
      }

      const revealProgress = computeLiveQuestionProgress({
        players: activePlayers,
        answers: currentAnswers,
        questionId: hostQ.id,
      });
      const dist = revealProgress.distribution;
      const hadCorrect = (dist[hostQ.correctOptionId] ?? 0) > 0;

      const regraded = regradePlayers({
        players: gradedPlayers,
        answers: currentAnswers,
        questions: hostPayload.questions,
        pacingMode: "live_sync",
        revealedCount: room.currentQuestionIndex + 1,
        dynamic: room.dynamic ?? hostPayload.dynamic,
        answersComplete,
      });
      await saveRegraded(regraded);
      const updatedPlayersForRanking = regraded.map((r) => r.player);

      const rankings = buildPlayerRankings(
        updatedPlayersForRanking.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          score: p.score,
          correctCount: p.correctCount,
          answeredCount: p.answeredCount,
          totalResponseMs: p.totalResponseMs,
        })),
      );

      const revealedQuestion = toLiveRoomCurrentQuestion(
        hostQ,
        room.currentQuestionIndex + 1,
        hostPayload.questions.length,
        startedAtMs,
        true,
      );

      await updateLiveRoomHostState(pin, {
        phase: "REVEAL_ANSWER",
        currentQuestion: revealedQuestion,
        distribution: dist,
        answeredCount: revealProgress.answeredCount,
        playerCount: activePlayers.length,
        ...standingsPatch(rankings, updatedPlayersForRanking, answeredIds),
      });

      playRevealSound(isSoundMuted(), hadCorrect);
    } finally {
      setBusyAction(false);
    }
  }, [activePlayers, answeredIds, answers, answersLive, busyAction, gradedPlayers, hostPayload, pin, room, saveRegraded, standingsPatch]);

  // Live countdown timer in QUESTION_ACTIVE (live_sync)
  useEffect(() => {
    if (
      !room ||
      room.phase !== "QUESTION_ACTIVE" ||
      room.pacingMode !== "live_sync" ||
      !room.currentQuestion
    ) {
      return;
    }

    if (typeof room.currentQuestion.pausedRemainingMs === "number") {
      setSecondsLeft(
        Math.max(0, Math.ceil(room.currentQuestion.pausedRemainingMs / 1000)),
      );
      return;
    }

    if (!room.currentQuestion.deadlineMs) {
      return;
    }

    const deadlineMs = room.currentQuestion.deadlineMs;
    const questionId = room.currentQuestion.id;

    const updateTimer = () => {
      const remaining = Math.max(
        0,
        Math.ceil((deadlineMs - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
      if (
        remaining <= 0 &&
        autoRevealedQuestionRef.current !== questionId &&
        !busyAction
      ) {
        autoRevealedQuestionRef.current = questionId;
        void handleRevealCurrent();
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 500);
    return () => clearInterval(timer);
  }, [busyAction, handleRevealCurrent, room]);

  // Fullscreen availability and state tracking
  useEffect(() => {
    if (typeof document === "undefined") return;
    setFullscreenSupported(Boolean(document.fullscreenEnabled));
    const onFsChange = () =>
      setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (typeof document === "undefined" || !document.fullscreenEnabled) return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    } else {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  const liveQuestionIsPaused =
    typeof room?.currentQuestion?.pausedRemainingMs === "number";

  // Announce phase changes to screen readers
  const lastAnnouncedKeyRef = useRef<string>("");
  useEffect(() => {
    if (!room) return;
    const key = `${room.phase}:${room.currentQuestionIndex}:${liveQuestionIsPaused ? "p" : "r"}`;
    if (lastAnnouncedKeyRef.current === key) return;
    lastAnnouncedKeyRef.current = key;
    if (room.phase === "QUESTION_ACTIVE" && room.pacingMode === "live_sync") {
      setLiveAnnouncement(
        liveQuestionIsPaused
          ? t.liveRoom.announcePaused
          : formatMessage(t.liveRoom.announceQuestionActive, {
              current: room.currentQuestionIndex + 1,
              total: hostPayload?.questions.length ?? room.totalQuestions,
            }),
      );
    } else if (room.phase === "REVEAL_ANSWER") {
      setLiveAnnouncement(t.liveRoom.announceRevealed);
    } else if (room.phase === "SCOREBOARD") {
      setLiveAnnouncement(t.liveRoom.announceScoreboard);
    }
  }, [
    hostPayload?.questions.length,
    liveQuestionIsPaused,
    room,
    t.liveRoom.announcePaused,
    t.liveRoom.announceQuestionActive,
    t.liveRoom.announceRevealed,
    t.liveRoom.announceScoreboard,
  ]);

  const handleToggleLiveSyncPause = useCallback(async () => {
    if (
      !room ||
      !hostPayload ||
      room.phase !== "QUESTION_ACTIVE" ||
      room.pacingMode !== "live_sync" ||
      !room.currentQuestion ||
      busyAction
    ) {
      return;
    }
    const q = hostPayload.questions[room.currentQuestionIndex];
    if (!q) return;
    const currentQ = room.currentQuestion;
    const isPaused = typeof currentQ.pausedRemainingMs === "number";
    setBusyAction(true);
    try {
      const nowMs = Date.now();
      const nextCurrentQuestion = isPaused
        ? toLiveRoomCurrentQuestion(
            q,
            room.currentQuestionIndex + 1,
            hostPayload.questions.length,
            currentQ.startedAtMs ?? nowMs,
            false,
            { deadlineMs: nowMs + (currentQ.pausedRemainingMs ?? 0) },
          )
        : toLiveRoomCurrentQuestion(
            q,
            room.currentQuestionIndex + 1,
            hostPayload.questions.length,
            currentQ.startedAtMs ?? nowMs,
            false,
            {
              deadlineMs: currentQ.deadlineMs,
              pausedRemainingMs: Math.max(
                1000,
                (currentQ.deadlineMs ?? nowMs) - nowMs,
              ),
            },
          );
      await updateLiveRoomHostState(pin, {
        currentQuestion: nextCurrentQuestion,
      });
      setLiveAnnouncement(
        isPaused ? t.liveRoom.announceResumed : t.liveRoom.announcePaused,
      );
    } finally {
      setBusyAction(false);
    }
  }, [
    busyAction,
    hostPayload,
    pin,
    room,
    t.liveRoom.announcePaused,
    t.liveRoom.announceResumed,
  ]);

  const handleAddLiveSyncTime = useCallback(
    async (extraSeconds: number = 15) => {
      if (
        !room ||
        !hostPayload ||
        room.phase !== "QUESTION_ACTIVE" ||
        room.pacingMode !== "live_sync" ||
        !room.currentQuestion ||
        busyAction
      ) {
        return;
      }
      const q = hostPayload.questions[room.currentQuestionIndex];
      if (!q) return;
      const currentQ = room.currentQuestion;
      const extraMs = extraSeconds * 1000;
      const isPaused = typeof currentQ.pausedRemainingMs === "number";
      setBusyAction(true);
      try {
        const nowMs = Date.now();
        const nextCurrentQuestion = isPaused
          ? toLiveRoomCurrentQuestion(
              q,
              room.currentQuestionIndex + 1,
              hostPayload.questions.length,
              currentQ.startedAtMs ?? nowMs,
              false,
              {
                deadlineMs: currentQ.deadlineMs,
                pausedRemainingMs: (currentQ.pausedRemainingMs ?? 0) + extraMs,
              },
            )
          : toLiveRoomCurrentQuestion(
              q,
              room.currentQuestionIndex + 1,
              hostPayload.questions.length,
              currentQ.startedAtMs ?? nowMs,
              false,
              {
                deadlineMs: Math.max(nowMs, currentQ.deadlineMs ?? nowMs) + extraMs,
              },
            );
        await updateLiveRoomHostState(pin, {
          currentQuestion: nextCurrentQuestion,
        });
        setLiveAnnouncement(
          formatMessage(t.liveRoom.announceAddedTime, {
            seconds: extraSeconds,
          }),
        );
      } finally {
        setBusyAction(false);
      }
    },
    [busyAction, hostPayload, pin, room, t.liveRoom.announceAddedTime],
  );

  // End the countdown and reveal immediately once every active student has answered.
  useEffect(() => {
    if (
      !room ||
      !answersLive ||
      room.phase !== "QUESTION_ACTIVE" ||
      room.pacingMode !== "live_sync" ||
      !room.currentQuestion ||
      isRoomCryptoHack ||
      busyAction
    ) {
      return;
    }

    const questionId = room.currentQuestion.id;
    if (autoRevealedQuestionRef.current === questionId) return;
    if (
      !hasAllActivePlayersAnswered({
        activePlayers,
        answers,
        questionId,
      })
    ) {
      return;
    }

    autoRevealedQuestionRef.current = questionId;
    setSecondsLeft(0);
    void handleRevealCurrent();
  }, [
    activePlayers,
    answers,
    answersLive,
    busyAction,
    handleRevealCurrent,
    isRoomCryptoHack,
    room,
  ]);

  async function handleStartGame() {
    if (
      !hostPayload ||
      hostPayload.questions.length === 0 ||
      busyAction ||
      !canStartTeams
    ) {
      return;
    }
    setBusyAction(true);
    try {
      const firstQ = hostPayload.questions[0]!;
      const nowMs = Date.now();
      autoRevealedQuestionRef.current = null;
      const roomIsCrypto =
        (room?.dynamic ?? hostPayload.dynamic) === "crypto_hack";
      const baseCryptoConfig: CryptoHackConfig | undefined = roomIsCrypto
        ? (room?.cryptoConfig ??
            hostPayload.cryptoConfig ?? { ...DEFAULT_CRYPTO_HACK_CONFIG })
        : undefined;
      const startedCryptoConfig: CryptoHackConfig | undefined =
        baseCryptoConfig
          ? {
              ...baseCryptoConfig,
              ...(baseCryptoConfig.endCondition === "time"
                ? {
                    endsAtMs:
                      nowMs + baseCryptoConfig.durationSeconds * 1000,
                    pausedRemainingMs: undefined,
                  }
                : {}),
            }
          : undefined;
      await updateLiveRoomHostState(pin, {
        phase: "QUESTION_ACTIVE",
        currentQuestionIndex: 0,
        activeGameTitle: firstQ.gameTitle ?? hostPayload.title,
        currentQuestion: toLiveRoomCurrentQuestion(
          firstQ,
          1,
          hostPayload.questions.length,
          nowMs,
          false,
        ),
        ...(startedCryptoConfig ? { cryptoConfig: startedCryptoConfig } : {}),
        distribution: createEmptyDistribution(),
        answeredCount: 0,
        playerCount: activePlayers.length,
        ...standingsPatch(liveRankings, players, answeredIds),
      });
    } finally {
      setBusyAction(false);
    }
  }

  const handleFinishRoom = useCallback(async (
    mode: "start" | "retry" | "force" = "start",
  ) => {
    if (!hostPayload || !room || finishingRef.current) return;
    // Automatic endings wait while the teacher decides about missing answers.
    if (incompleteOpenRef.current && mode === "start") return;
    finishingRef.current = true;
    setBusyAction(true);
    try {
      const checkLatest = (known: readonly LiveRoomAnswerDoc[], full: boolean) =>
        fetchLiveRoomAnswers(pin, {
          sinceMs:
            full || known.length === 0
              ? null
              : known.reduce((max, a) => Math.max(max, a.submittedAtMs), 0) -
                ANSWERS_CHECK_OVERLAP_MS,
        });

      let finalAnswers = answers;
      let answersComplete = false;
      try {
        finalAnswers = mergeAnswers(
          answers,
          await checkLatest(answers, !answersLive),
        );
        answersComplete = true;
      } catch {
        if (mode !== "force") {
          finishingRef.current = false;
          showIncompleteDialog(true);
          return;
        }
        setFinishWaiting(true);
      }

      const isOpenQuestion = room.phase === "QUESTION_ACTIVE";
      const gradeAll = () =>
        regradePlayers({
          players: reportPlayers,
          answers: finalAnswers,
          questions: hostPayload.questions,
          pacingMode: room.pacingMode,
          revealedCount: room.currentQuestionIndex + (isOpenQuestion ? 0 : 1),
          dynamic: room.dynamic ?? hostPayload.dynamic,
          answersComplete,
        });
      const rank = (results: readonly RegradedPlayer[]) =>
        buildPlayerRankings(
          results.map(({ player: p }) => ({
            playerId: p.playerId,
            nickname: p.nickname,
            score: p.score,
            correctCount: p.correctCount,
            answeredCount: p.answeredCount,
            totalResponseMs: p.totalResponseMs,
          })),
        );

      // Without a connection these wait for it: leaving the page before they are
      // saved would keep the room open for the students.
      const finalStandings = (results: readonly RegradedPlayer[]) =>
        standingsPatch(
          rank(results),
          results.map((r) => r.player),
          new Set(finalAnswers.map((a) => a.playerId)),
        );
      let regraded = gradeAll();
      await saveRegraded(regraded);
      await updateLiveRoomHostState(pin, {
        phase: "FINISHED",
        playerCount: activePlayers.length,
        ...finalStandings(regraded),
      });

      // The room is closed now: pick up what was missing or accepted meanwhile.
      try {
        const merged = mergeAnswers(
          finalAnswers,
          await checkLatest(finalAnswers, !answersComplete),
        );
        answersComplete = true;
        if (merged.length > finalAnswers.length) {
          finalAnswers = merged;
          regraded = gradeAll();
          await saveRegraded(regraded);
          await updateLiveRoomHostState(pin, finalStandings(regraded));
        }
      } catch {
        // Keep the result already saved.
      }

      const summary = buildLiveRoomSummary({
        host: hostPayload,
        players: regraded.map((r) => r.player),
        answers: finalAnswers,
        startedAtMs: hostPayload.startedAtMs ?? Date.now(),
        teamCount: room.teamCount,
        ...(room.locale ? { locale: room.locale } : {}),
      });
      const nowIso = new Date().toISOString();
      const source = { pin, createdAtMs: room.createdAtMs };
      const matchId = roomMatchId(source);
      const classGroup = loadMatchState(sessionId)?.classGroup;
      await recordFinishedMatch(user?.uid ?? null, {
        matchId,
        session: {
          sessionId: hostPayload.sessionId,
          source: "manual_import",
          createdAt: nowIso,
          expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
          gameDeck: {
            deckId: hostPayload.deckId,
            lessonId: hostPayload.lessonId,
            contentHash: hostPayload.deckId,
            title: hostPayload.title,
            metadata: {
              ...(hostPayload.subject ? { subject: hostPayload.subject } : {}),
              ...(hostPayload.grade ? { grade: hostPayload.grade } : {}),
              ...pickDeckLanguages(hostPayload.questions[0] ?? {}),
              bnccCodes: hostPayload.bnccCodes,
              extractionMode: "deterministic",
            },
            questions: hostPayload.questions,
            createdAt: nowIso,
          },
        },
        summary,
        room: source,
        ...(classGroup ? { classGroup } : {}),
      });

      showIncompleteDialog(false);
      playFinishSound(isSoundMuted());
      router.replace(matchReportPath(hostPayload.sessionId, matchId));
    } finally {
      setBusyAction(false);
      setFinishWaiting(false);
      setEndConfirmOpen(false);
    }
  }, [activePlayers.length, answers, answersLive, hostPayload, pin, reportPlayers, room, router, saveRegraded, sessionId, standingsPatch, showIncompleteDialog, user?.uid]);

  // Crypto Hack time & target_crypto auto-finish watcher
  useEffect(() => {
    if (
      !room ||
      !isRoomCryptoHack ||
      room.phase !== "QUESTION_ACTIVE" ||
      !room.cryptoConfig ||
      finishingRef.current
    ) {
      return;
    }

    const cfg = room.cryptoConfig;
    if (cfg.endCondition === "target_crypto") {
      setCryptoSecondsLeft(null);
      const leaderReachedGoal = activePlayers.some(
        (p) => p.score >= cfg.targetCrypto,
      );
      if (leaderReachedGoal) {
        void handleFinishRoom();
      }
      return;
    }

    if (typeof cfg.pausedRemainingMs === "number") {
      setCryptoSecondsLeft(
        Math.max(0, Math.ceil(cfg.pausedRemainingMs / 1000)),
      );
      return;
    }

    if (typeof cfg.endsAtMs !== "number") return;
    const endsAtMs = cfg.endsAtMs;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endsAtMs - Date.now()) / 1000));
      setCryptoSecondsLeft(remaining);
      if (remaining <= 0 && !finishingRef.current) {
        void handleFinishRoom();
      }
    };

    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [activePlayers, handleFinishRoom, isRoomCryptoHack, room]);

  async function handleToggleCryptoPause() {
    if (!room || !room.cryptoConfig || busyAction) return;
    const cfg = room.cryptoConfig;
    if (cfg.endCondition !== "time") return;
    setBusyAction(true);
    try {
      const isPaused = typeof cfg.pausedRemainingMs === "number";
      const nextCfg: CryptoHackConfig = isPaused
        ? {
            ...cfg,
            endsAtMs: Date.now() + (cfg.pausedRemainingMs ?? 0),
            pausedRemainingMs: undefined,
          }
        : {
            ...cfg,
            pausedRemainingMs: Math.max(
              1000,
              (cfg.endsAtMs ?? Date.now()) - Date.now(),
            ),
            endsAtMs: undefined,
          };
      await updateLiveRoomHostState(pin, { cryptoConfig: nextCfg });
    } finally {
      setBusyAction(false);
    }
  }

  // Auto-close active live room when all joined students leave voluntarily (CA04)
  useEffect(() => {
    if (
      !room ||
      !hostPayload ||
      room.phase === "LOBBY" ||
      room.phase === "FINISHED" ||
      finishingRef.current
    ) {
      return;
    }
    const hadAnyLeft = players.some((p) => !p.kicked && Boolean(p.left));
    if (hadAnyLeft && activePlayers.length === 0) {
      void handleFinishRoom();
    }
  }, [activePlayers.length, handleFinishRoom, hostPayload, players, room]);

  async function advanceToQuestion(nextIndex: number) {
    if (!hostPayload) return;
    const nextQ = hostPayload.questions[nextIndex];
    if (!nextQ) {
      setBusyAction(false);
      await handleFinishRoom();
      return;
    }
    autoRevealedQuestionRef.current = null;
    await updateLiveRoomHostState(pin, {
      phase: "QUESTION_ACTIVE",
      currentQuestionIndex: nextIndex,
      activeGameTitle: nextQ.gameTitle ?? hostPayload.title,
      currentQuestion: toLiveRoomCurrentQuestion(
        nextQ,
        nextIndex + 1,
        hostPayload.questions.length,
        Date.now(),
        false,
      ),
      distribution: createEmptyDistribution(),
      answeredCount: 0,
      playerCount: activePlayers.length,
    });
  }

  async function handleNextStep() {
    if (!room || !hostPayload || busyAction) return;
    setBusyAction(true);
    try {
      const roomIsSpeedQuiz =
        (room.dynamic ?? hostPayload.dynamic) === "speed_quiz";
      if (room.phase === "REVEAL_ANSWER") {
        const isLast =
          room.currentQuestionIndex >= hostPayload.questions.length - 1;
        if (isLast) {
          setBusyAction(false);
          await handleFinishRoom();
          return;
        }
        if (roomIsSpeedQuiz) {
          await advanceToQuestion(room.currentQuestionIndex + 1);
          return;
        }
        await updateLiveRoomHostState(pin, {
          phase: "SCOREBOARD",
          playerCount: activePlayers.length,
          ...standingsPatch(liveRankings, players, answeredIds),
        });
        return;
      }

      if (room.phase === "SCOREBOARD") {
        await advanceToQuestion(room.currentQuestionIndex + 1);
      }
    } finally {
      setBusyAction(false);
    }
  }

  function handleCopyLink() {
    if (!joinUrl || typeof navigator === "undefined") return;
    void navigator.clipboard?.writeText(joinUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  }

  const readingQuestion =
    room && room.pacingMode !== "self_paced" && room.phase !== "SCOREBOARD"
      ? hostPayload?.questions[room.currentQuestionIndex]
      : undefined;
  const readingContent = liveReadAloudContent({
    question: readingQuestion,
    open: room?.phase === "QUESTION_ACTIVE",
    reveal:
      room?.phase === "REVEAL_ANSWER" && readingQuestion
        ? {
            correctOptionId: readingQuestion.correctOptionId,
            explanation: readingQuestion.explanation,
          }
        : null,
  });
  const reading = useReadAloud({
    segments: readingContent.segments,
    contentKey: readingContent.contentKey,
    autoKey: readingContent.autoKey,
    onlineVoice: "teacher",
  });

  const handleNextStepRef = useRef<() => void>(() => {});
  const readingToggleRef = useRef<() => void>(() => {});

  useEffect(() => {
    handleNextStepRef.current = () => {
      void handleNextStep();
    };
  });

  useEffect(() => {
    readingToggleRef.current = () => {
      if (reading.availability === "unavailable") return;
      reading.toggle();
    };
  });

  // Keyboard shortcuts and USB presenter support in live_sync mode
  useEffect(() => {
    if (
      !room ||
      room.pacingMode !== "live_sync" ||
      room.phase === "LOBBY" ||
      room.phase === "FINISHED"
    ) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = resolveLiveRoomShortcut(event, room.phase);
      if (!shortcut) return;
      event.preventDefault();
      switch (shortcut) {
        case "toggle_fullscreen":
          handleToggleFullscreen();
          break;
        case "toggle_reading":
          readingToggleRef.current();
          break;
        case "toggle_pause":
          void handleToggleLiveSyncPause();
          break;
        case "reveal":
          void handleRevealCurrent();
          break;
        case "next_step":
          handleNextStepRef.current();
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleRevealCurrent,
    handleToggleFullscreen,
    handleToggleLiveSyncPause,
    room,
  ]);

  if (loadError || (roomLoaded && !room)) {
    return (
      <ErrorState
        layout="page"
        title={formatMessage(t.liveRoom.arenaNotFoundTitle, { pin })}
        description={loadError ?? t.liveRoom.arenaNotFoundHint}
        actions={
          <GameButton
            variant="primary"
            href={`/lobby/${sessionId}`}
            leftIcon={<ArrowLeftIcon />}
          >
            {t.common.backToLobby}
          </GameButton>
        }
      />
    );
  }

  if (!roomLoaded || !room || !hostPayload) {
    return (
      <LoadingState
        layout="page"
        label={formatMessage(t.liveRoom.arenaLoadingText, { pin })}
      />
    );
  }

  const hostQuestion = hostPayload.questions[room.currentQuestionIndex];
  const isRevealed = room.phase === "REVEAL_ANSWER";
  const isScoreboard = room.phase === "SCOREBOARD";
  const isLobby = room.phase === "LOBBY";
  const isSelfPaced = room.pacingMode === "self_paced";
  const isSpeedQuiz = (room.dynamic ?? hostPayload.dynamic) === "speed_quiz";
  const isCryptoHack =
    (room.dynamic ?? hostPayload.dynamic) === "crypto_hack";
  const displayedAnsweredCount =
    room.phase === "QUESTION_ACTIVE" && !isSelfPaced
      ? liveQuestionProgress.answeredCount
      : room.answeredCount;
  const displayedDistribution =
    room.phase === "QUESTION_ACTIVE" && !isSelfPaced
      ? liveQuestionProgress.distribution
      : room.distribution;
  const top5Rankings = (
    liveRankings.length > 0 ? liveRankings : room.rankings
  ).slice(0, 5);
  const cryptoTop8Rankings = liveRankings.slice(0, 8);
  const cryptoPlayerLookup = new Map(
    activePlayers.map((p) => [p.playerId, p]),
  );
  const totalCirculatingCrypto = activePlayers.reduce(
    (sum, p) => sum + p.score,
    0,
  );
  // Teacher-paced: who answered this question. Self-paced: who answered any.
  const answeredByTeam = new Map<string, number>();
  if (teamCount) {
    const ids = isSelfPaced
      ? answeredIds
      : new Set(
          answers
            .filter((a) => a.questionId === room.currentQuestion?.id)
            .map((a) => a.playerId),
        );
    for (const player of players) {
      if (countsInTeam(player, answeredIds) && ids.has(player.playerId)) {
        const teamId = player.teamId!;
        answeredByTeam.set(teamId, (answeredByTeam.get(teamId) ?? 0) + 1);
      }
    }
  }
  const removePlayer = (playerId: string) => {
    if (!teamCount) {
      void kickLiveRoomPlayer(pin, playerId);
      return;
    }
    void runTeamAction(() => removeLiveRoomTeamPlayer(pin, playerId));
  };
  const teamNotices = (
    <>
      {teamCount && players.length >= LIVE_ROOM_PLAYER_LIMIT && (
        <p role="status" className="mt-2 text-sm font-bold text-amber-800 dark:text-amber-200">
          {formatMessage(t.teams.limitReached, { limit: LIVE_ROOM_PLAYER_LIMIT })}
        </p>
      )}
      {teamError && (
        <p role="alert" className="mt-2 text-sm font-bold text-red-700 dark:text-red-400">
          {t.teams.actionError}
        </p>
      )}
    </>
  );
  const teamBoard = (
    <TeamStandingsBoard standings={teamStandings} answered={answeredByTeam} />
  );
  const cryptoIsPaused =
    typeof room.cryptoConfig?.pausedRemainingMs === "number";

  return (
    <div className="flex min-h-dvh w-full flex-col bg-arena-page text-content lg:h-dvh lg:overflow-hidden">
      <LiveRegion message={liveAnnouncement} />
      {/* Top Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-arena-surface px-4 py-3 sm:px-6">
        {/* The minimum width sends the controls to a second row instead of under the title. */}
        <div className="flex min-w-[min(100%,18rem)] flex-1 items-center gap-2.5 sm:gap-3">
          <span className="shrink-0 rounded-lg bg-primary px-3 py-1 text-xs sm:text-sm font-bold text-on-primary">
            {isLobby
              ? formatMessage(t.liveRoom.topBarLobby, {
                  count: hostPayload.questions.length,
                })
              : isSelfPaced
                ? t.liveRoom.topBarSelfPaced
                : formatMessage(t.liveRoom.topBarQuestion, {
                    current: room.currentQuestionIndex + 1,
                    total: hostPayload.questions.length,
                  })}
          </span>
          {isSpeedQuiz && (
            <span className="shrink-0 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-950 dark:bg-amber-950 dark:text-amber-200">
              {t.liveRoom.topBarSpeedQuiz}
            </span>
          )}
          {isCryptoHack && (
            <span className="shrink-0 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200">
              {t.liveRoom.topBarCryptoHack}
            </span>
          )}
          <h1 className="truncate text-base sm:text-lg font-bold">
            {room.activeGameTitle || room.title}
          </h1>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2">
          <PreferencesButton />
          <GameButton
            variant="secondary"
            accent="indigo"
            size="sm"
            onClick={() => setQrModalOpen((v) => !v)}
            className="font-mono"
          >
            {formatMessage(t.liveRoom.pinQrButton, { pin })}
          </GameButton>
          <span className="rounded-lg bg-emerald-100 px-3 py-1 text-xs sm:text-sm font-bold text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200">
            {isLobby || isSelfPaced
              ? formatMessage(t.liveRoom.studentsCount, {
                  count: activePlayers.length,
                })
              : formatMessage(t.liveRoom.answersCount, {
                  answered: displayedAnsweredCount,
                  total: activePlayers.length,
                })}
          </span>
          {room.phase === "QUESTION_ACTIVE" && !isSelfPaced && (
            <>
              <span
                className={`rounded-lg px-2.5 py-1 font-mono text-lg font-extrabold ${
                  liveQuestionIsPaused
                    ? "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200"
                    : secondsLeft <= 5
                      ? "bg-danger text-on-danger"
                      : secondsLeft <= 10
                        ? "bg-amber-500 text-slate-950"
                        : "bg-slate-900 text-white dark:bg-slate-800"
                }`}
              >
                {liveQuestionIsPaused
                  ? `${t.common.paused} · ${secondsLeft}s`
                  : `${secondsLeft}s`}
              </span>
              <GameButton
                variant="secondary"
                size="sm"
                disabled={busyAction}
                onClick={() => void handleToggleLiveSyncPause()}
                title={t.liveRoom.pauseTimerHint}
              >
                {liveQuestionIsPaused ? t.common.resume : t.common.pause}
              </GameButton>
              <GameButton
                variant="secondary"
                size="sm"
                disabled={busyAction}
                onClick={() => void handleAddLiveSyncTime(15)}
                title={t.liveRoom.addTimeHint}
              >
                +15s
              </GameButton>
            </>
          )}
          {fullscreenSupported && (
            <GameButton
              variant="secondary"
              size="sm"
              onClick={handleToggleFullscreen}
              title={t.arena.fullscreenTitle}
              aria-pressed={isFullscreen}
            >
              {isFullscreen ? t.liveRoom.exitFullscreenBtn : t.arena.fullscreenBtn}
            </GameButton>
          )}
          {teamCount && !isLobby && room.phase !== "FINISHED" && (
            <GameButton
              variant="secondary"
              size="sm"
              onClick={() => setRosterOpen(true)}
            >
              {t.teams.participantsButton}
            </GameButton>
          )}
          {!isLobby && room.phase !== "FINISHED" && (
            <GameButton
              variant="danger"
              size="sm"
              disabled={busyAction}
              onClick={() => setEndConfirmOpen(true)}
            >
              {exitText.teacherEndMatchButton}
            </GameButton>
          )}
        </div>
      </header>

      <div aria-live="polite" className="shrink-0">
        {answersNotice && room.phase !== "FINISHED" && (
          <div className="px-4 pt-2">
            <ConnectionNotice state={answersNotice} live={false}>
              {answersNotice === "lost"
                ? t.liveRoom.answersDelayedWarning
                : t.liveRoom.answersRestored}
            </ConnectionNotice>
          </div>
        )}
      </div>

      {/* Main Content */}
      {isLobby ? (
        <main id="main" className="mx-auto grid w-full max-w-6xl flex-1 gap-6 p-4 sm:p-6 lg:grid-cols-5 overflow-auto">
          {/* QR Code + Code Projection Card */}
          <section className={`flex flex-col items-center justify-center rounded-2xl border border-line bg-arena-surface p-6 text-center shadow-sm lg:col-span-2 ${
            // A long team list must not push the QR code and the start button away.
            teamCount ? "lg:sticky lg:top-0 lg:self-start" : ""
          }`}>
            <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
              {t.liveRoom.scanQrPill}
            </span>
            <p className="mt-3 font-mono text-5xl font-black tracking-widest text-indigo-700 dark:text-indigo-300">
              {pin}
            </p>
            {qrSvg ? (
              <div
                aria-label={formatMessage(t.liveRoom.qrAlt, { pin })}
                className="mt-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : (
              <div className="mt-4 flex h-56 w-56 items-center justify-center rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500">
                {t.liveRoom.generatingQr}
              </div>
            )}
            <p className="mt-3 break-all text-xs font-medium text-slate-600 dark:text-slate-300">
              {joinUrl}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <GameButton
                variant="secondary"
                size="sm"
                onClick={handleCopyLink}
              >
                {copiedLink ? t.liveRoom.linkCopied : t.liveRoom.copyJoinLink}
              </GameButton>
              <GameButton
                variant="primary"
                loading={busyAction}
                disabled={busyAction || !canStartTeams}
                onClick={() => void handleStartGame()}
              >
                {busyAction
                    ? t.liveRoom.starting
                    : isSelfPaced
                    ? t.liveRoom.releaseToStudents
                    : t.liveRoom.startOnBoard}
              </GameButton>
            </div>
            {!canStartTeams && (
              <p role="status" className="mt-3 text-sm font-semibold text-content-muted">
                {t.teams.needTwoTeams}
              </p>
            )}
          </section>

          {/* Joined Students List */}
          <section className="flex flex-col rounded-2xl border border-line bg-arena-surface p-5 shadow-sm lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">
                  {formatMessage(t.liveRoom.participantsTitle, {
                    count: activePlayers.length,
                  })}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {isSelfPaced
                    ? t.liveRoom.participantsSelfPacedHint
                    : t.liveRoom.participantsLiveHint}
                </p>
              </div>
              {teamCount && (
                <GameButton
                  variant="secondary"
                  size="sm"
                  className="min-h-11"
                  disabled={teamBusy || activePlayers.length === 0}
                  onClick={() =>
                    void runTeamAction(() =>
                      shuffleLiveRoomTeams(
                        pin,
                        activePlayers.map((p) => p.playerId),
                      ),
                    )
                  }
                >
                  {t.teams.shuffle}
                </GameButton>
              )}
              <Link
                href={`/lobby/${sessionId}`}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {t.common.backToLobby}
              </Link>
            </div>

            {teamNotices}

            {teamCount && activePlayers.length > 0 ? (
              <div className="mt-4">
                <TeamRoster
                  players={players}
                  teamCount={teamCount}
                  disabled={teamBusy}
                  onMove={(playerId, teamId) =>
                    void runTeamAction(() =>
                      moveLiveRoomPlayer(pin, playerId, teamId),
                    )
                  }
                  onRemove={removePlayer}
                />
              </div>
            ) : activePlayers.length === 0 ? (
              <div className="my-auto py-12 text-center">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  {formatMessage(t.liveRoom.waitingForStudents, { pin })}
                </p>
              </div>
            ) : (
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                {activePlayers.map((player) => (
                  <li
                    key={player.playerId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <span className="truncate text-sm font-bold">
                      {player.nickname}
                    </span>
                    <GameButton
                      variant="danger"
                      size="sm"
                      onClick={() => removePlayer(player.playerId)}
                      title={formatMessage(t.liveRoom.removePlayerTitle, {
                        name: player.nickname,
                      })}
                      className="shrink-0"
                    >
                      {t.common.remove}
                    </GameButton>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      ) : isCryptoHack ? (
        /* Crypto Hack live host leaderboard + activity feed */
        <main id="main" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 p-4 sm:p-6 overflow-auto">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-arena-surface p-5 shadow-sm dark:border-emerald-800/70">
            <div>
              <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                {t.liveRoom.cryptoLiveBadge}
              </span>
              <h2 className="mt-1 text-xl font-extrabold">{room.title}</h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {formatMessage(t.liveRoom.cryptoCirculating, {
                  total: formatNumber(totalCirculatingCrypto),
                  players: activePlayers.length,
                })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {room.cryptoConfig?.endCondition === "time" ? (
                <>
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-center dark:border-emerald-700 dark:bg-emerald-950/60">
                    <p className="text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300">
                      {cryptoIsPaused
                        ? t.common.paused
                        : t.liveRoom.timeRemainingLabel}
                    </p>
                    <p className="font-mono text-2xl font-black text-emerald-900 dark:text-emerald-100">
                      {Math.floor((cryptoSecondsLeft ?? 0) / 60)}:
                      {String((cryptoSecondsLeft ?? 0) % 60).padStart(2, "0")}
                    </p>
                  </div>
                  <GameButton
                    variant="secondary"
                    size="sm"
                    disabled={busyAction}
                    onClick={() => void handleToggleCryptoPause()}
                  >
                    {cryptoIsPaused ? t.common.resume : t.common.pause}
                  </GameButton>
                </>
              ) : (
                <div className="min-w-[200px] rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 dark:border-emerald-700 dark:bg-emerald-950/60">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    <span>{t.liveRoom.goalLabel}</span>
                    <span className="font-mono">
                      {formatNumber(cryptoTop8Rankings[0]?.score ?? 0)} /{" "}
                      {formatNumber(room.cryptoConfig?.targetCrypto ?? 1000)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-emerald-200 dark:bg-emerald-900">
                    <div
                      className="h-full bg-emerald-600 transition-[width]"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            ((cryptoTop8Rankings[0]?.score ?? 0) /
                              Math.max(
                                1,
                                room.cryptoConfig?.targetCrypto ?? 1000,
                              )) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <GameButton
                variant="primary"
                accent="emerald"
                loading={busyAction}
                disabled={busyAction}
                onClick={() => void handleFinishRoom()}
              >
                {busyAction
                    ? t.liveRoom.finishing
                    : t.liveRoom.finishAndShowPodium}
              </GameButton>
            </div>
          </div>

          <div className="grid flex-1 gap-5 lg:grid-cols-3">
            <section className="rounded-2xl border border-line bg-arena-surface p-5 shadow-sm lg:col-span-2">
              <h3 className="text-base font-extrabold">
                {formatMessage(t.liveRoom.cryptoTop8Title, {
                  count: liveRankings.length,
                })}
              </h3>
              {cryptoTop8Rankings.length === 0 ? (
                <p className="mt-8 text-center text-sm text-slate-600 dark:text-slate-400">
                  {t.liveRoom.cryptoWaitingMiners}
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {cryptoTop8Rankings.map((entry) => {
                    const pDoc = cryptoPlayerLookup.get(entry.playerId);
                    return (
                      <li
                        key={entry.playerId}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                          entry.rank === 1
                            ? "border-amber-300 bg-amber-50/70 dark:border-amber-700 dark:bg-amber-950/30"
                            : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-black ${
                              entry.rank === 1
                                ? "bg-warning text-on-warning"
                                : "bg-success text-on-success"
                            }`}
                          >
                            #{entry.rank}
                          </span>
                          <span className="truncate text-base font-bold">
                            {entry.nickname}
                          </span>
                          {pDoc?.shieldActive && (
                            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-900 dark:bg-sky-950 dark:text-sky-200">
                              {t.common.shield}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold">
                          <span className="text-slate-600 dark:text-slate-300">
                            {formatMessage(t.liveRoom.cryptoHitsRatio, {
                              correct: entry.correctCount,
                              answered: entry.answeredCount,
                            })}
                          </span>
                          <span className="font-mono text-lg font-black text-emerald-700 dark:text-emerald-300">
                            {formatNumber(entry.score)} {t.common.crypto}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-line bg-arena-surface p-5 shadow-sm">
              <h3 className="text-base font-extrabold">
                {t.liveRoom.eventsFeedTitle}
              </h3>
              {cryptoEvents.length === 0 ? (
                <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
                  {t.liveRoom.eventsFeedEmpty}
                </p>
              ) : (
                <ul className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
                  {cryptoEvents.map((evt) => (
                    <li
                      key={evt.eventId}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                        evt.type === "hack_success"
                          ? "border-rose-200 bg-rose-50/70 text-rose-950 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                          : evt.type === "hack_blocked" ||
                              evt.type === "shield_gained"
                            ? "border-sky-200 bg-sky-50/70 text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200"
                            : evt.type === "terminal_win"
                              ? "border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                              : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      }`}
                    >
                      {evt.message}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </main>
      ) : isSelfPaced ? (
        /* Self-paced live leaderboard monitor for teacher */
        <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6 overflow-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-arena-surface p-5 shadow-sm">
            <div>
              <h2 className="text-xl font-extrabold">
                {teamCount
                  ? t.teams.standingsTitle
                  : formatMessage(t.liveRoom.selfPacedLiveRankingTitle, {
                      title: room.title,
                    })}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {formatMessage(t.liveRoom.selfPacedLiveRankingHint, {
                  count: hostPayload.questions.length,
                })}
              </p>
            </div>
            <GameButton
              variant="primary"
              loading={busyAction}
              disabled={busyAction}
              onClick={() => void handleFinishRoom()}
            >
              {busyAction
                  ? t.liveRoom.finishing
                  : t.liveRoom.finishGamesShowRanking}
            </GameButton>
          </div>

          {teamCount ? (
            <section className="flex-1">
              {teamNotices}
              {teamBoard}
            </section>
          ) : (
          <section className="flex-1 rounded-2xl border border-line bg-arena-surface p-5 shadow-sm">
            <h3 className="text-base font-bold">
              {formatMessage(t.liveRoom.realtimeStandingTitle, {
                count: liveRankings.length,
              })}
            </h3>
            {liveRankings.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
                {formatMessage(t.liveRoom.noStudentsYet, { pin })}
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {liveRankings.map((entry) => (
                  <li
                    key={entry.playerId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary font-mono text-sm font-black text-on-primary">
                        #{entry.rank}
                      </span>
                      <span className="truncate text-base font-bold">
                        {entry.nickname}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold">
                      <span className="text-slate-600 dark:text-slate-300">
                        {formatMessage(t.liveRoom.answeredShort, {
                          answered: entry.answeredCount,
                          total: hostPayload.questions.length,
                          correct: entry.correctCount,
                        })}
                      </span>
                      <span className="font-mono text-lg font-black text-indigo-700 dark:text-indigo-300">
                        {formatNumber(entry.score)} {t.common.pts}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          )}
        </main>
      ) : isScoreboard ? (
        /* Live sync intermediate Top 5 scoreboard */
        <main id="main" className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-6">
          <h2 className="text-3xl font-extrabold">
            {teamCount ? t.teams.standingsTitle : t.liveRoom.top5ClassTitle}
          </h2>
          <div className="w-full max-w-2xl space-y-2.5">
            {teamCount ? teamBoard : liveRankings.slice(0, 5).map((entry) => (
              <div
                key={entry.playerId}
                className="flex items-center justify-between rounded-2xl border border-line bg-arena-surface px-6 py-3.5 shadow-sm"
              >
                <span className="text-xl font-bold">
                  #{entry.rank} · {entry.nickname}
                </span>
                <span className="font-mono text-xl font-black text-indigo-700 dark:text-indigo-300">
                  {formatNumber(entry.score)} {t.common.pts}
                </span>
              </div>
            ))}
          </div>
          <GameButton
            variant="primary"
            size="lg"
            loading={busyAction}
            disabled={busyAction}
            onClick={() => void handleNextStep()}
          >
            {t.common.nextQuestion}
          </GameButton>
        </main>
      ) : hostQuestion ? (
        /* Live sync active / reveal stage */
        <main id="main" className="flex flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-5 min-h-0">
          <section className="flex flex-1 flex-col justify-center rounded-2xl border border-line bg-arena-surface p-5 sm:p-6 shadow-sm">
            {hostQuestion.imageUrl && (
              <div className="mb-4 flex justify-center">
                <QuestionImage
                  imageUrl={hostQuestion.imageUrl}
                  imageAlt={hostQuestion.imageAlt}
                  questionNumber={room.currentQuestionIndex + 1}
                  variant="board"
                />
              </div>
            )}
            <p className="text-xl sm:text-2xl font-extrabold leading-snug lg:text-[32px]">
              {hostQuestion.prompt}
            </p>
            <ReadAloudControl reading={reading} className="mt-3 self-start" />
            {isRevealed && (
              <div className="mt-4 rounded-xl border border-emerald-400 bg-emerald-50 px-4 py-3 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-100">
                <p className="text-sm font-extrabold">
                  {formatMessage(t.liveRoom.officialAnswerLabel, {
                    option: hostQuestion.correctOptionId,
                  })}
                </p>
                <p className="mt-0.5 text-sm">
                  {hostQuestion.explanation ?? t.liveRoom.defaultRevealNotice}
                </p>
              </div>
            )}
            {isRevealed && isSpeedQuiz && teamCount && (
              <div className="mt-4">{teamBoard}</div>
            )}
            {isRevealed && isSpeedQuiz && !teamCount && top5Rankings.length > 0 && (
              <div
                aria-label={t.liveRoom.top5LiveAria}
                className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-800 dark:bg-indigo-950/40"
              >
                <p className="text-xs font-extrabold uppercase tracking-wide text-indigo-800 dark:text-indigo-200">
                  {t.liveRoom.top5LiveTitle}
                </p>
                <ul className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {top5Rankings.map((entry) => (
                    <li
                      key={entry.playerId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-bold shadow-xs dark:border-indigo-900 dark:bg-slate-900"
                    >
                      <span className="truncate text-slate-900 dark:text-slate-100">
                        #{entry.rank} {entry.nickname}
                      </span>
                      <span className="shrink-0 font-mono font-black text-indigo-700 dark:text-indigo-300">
                        {entry.score}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section
            className={`grid shrink-0 gap-3 ${
              hostQuestion.options.length <= 2
                ? "grid-cols-2"
                : "grid-cols-2 sm:grid-cols-4"
            }`}
          >
            {hostQuestion.options.map((opt) => {
              const optId = opt.id as OptionId;
              const spec = OPTION_PALETTE[optId];
              const usesDarkOptionText = spec.text === ARENA_THEME_TOKENS.light.text;
              const count = displayedDistribution[optId] ?? 0;
              const isCorrect = optId === hostQuestion.correctOptionId;
              return (
                <div
                  key={optId}
                  style={{
                    backgroundColor: spec.bg,
                    borderColor:
                      isRevealed && isCorrect && usesDarkOptionText
                        ? ARENA_THEME_TOKENS.light.text
                        : spec.border,
                    color: spec.text,
                  }}
                  className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-4 py-4 ${
                    isRevealed && isCorrect
                      ? usesDarkOptionText
                        ? "ring-4 ring-slate-950 dark:ring-white shadow-lg"
                        : "ring-4 ring-yellow-300 shadow-lg"
                      : ""
                  } ${isRevealed && !isCorrect ? "opacity-50" : ""}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <OptionShapeIcon
                      shape={spec.shape}
                      className="h-6 w-6 shrink-0"
                    />
                    <span className="text-xl font-black shrink-0">{optId}</span>
                    <span className="truncate text-sm font-bold opacity-95">
                      {opt.text}
                    </span>
                  </div>
                  <span
                    className={`rounded-lg px-2.5 py-1 font-mono text-lg font-bold shrink-0 ${
                      usesDarkOptionText ? "bg-slate-950/15" : "bg-black/25"
                    }`}
                  >
                    {count}
                  </span>
                </div>
              );
            })}
          </section>

          <footer className="flex shrink-0 items-center justify-end gap-3">
            {room.phase === "QUESTION_ACTIVE" ? (
              <GameButton
                variant="primary"
                accent="slate"
                loading={busyAction}
                disabled={busyAction}
                onClick={() => void handleRevealCurrent()}
              >
                {t.liveRoom.revealAnswerBtn}
              </GameButton>
            ) : (
              <GameButton
                variant="primary"
                loading={busyAction}
                disabled={busyAction}
                onClick={() => void handleNextStep()}
              >
                {room.currentQuestionIndex >= hostPayload.questions.length - 1
                    ? t.liveRoom.viewFinalRankingBtn
                    : isSpeedQuiz
                    ? t.common.nextQuestion
                    : teamCount
                    ? t.teams.viewStandingsButton
                    : t.liveRoom.viewTop5Btn}
              </GameButton>
            )}
          </footer>
        </main>
      ) : null}

      {teamCount && (
        <Dialog
          open={rosterOpen}
          onClose={() => setRosterOpen(false)}
          title={t.teams.participantsTitle}
        >
          {teamNotices}
          <TeamRoster
            players={players}
            teamCount={teamCount}
            disabled={teamBusy}
            onRemove={removePlayer}
          />
        </Dialog>
      )}

      {/* Quick QR / PIN Overlay */}
      <Dialog
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title={t.liveRoom.joinRoomModalTitle}
        size="sm"
        footer={
          <GameButton variant="primary" onClick={handleCopyLink}>
            {copiedLink ? t.common.copied : t.liveRoom.copyLinkBtn}
          </GameButton>
        }
      >
        <div className="text-center">
          <p className="font-mono text-4xl font-black tracking-widest">{pin}</p>
          {qrSvg && (
            <div
              role="img"
              aria-label={t.liveRoom.qrModalAria}
              className="mx-auto mt-4 inline-block rounded-control bg-white p-2"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          )}
          <p className="mt-3 break-all text-xs text-content-muted">{joinUrl}</p>
        </div>
      </Dialog>
      <ConfirmDialog
        open={endConfirmOpen}
        title={exitText.teacherEndConfirmTitle}
        confirmLabel={
          busyAction
            ? exitText.teacherEndingBusy
            : exitText.teacherEndConfirmAction
        }
        cancelLabel={exitText.teacherEndCancelAction}
        busy={busyAction}
        onCancel={() => setEndConfirmOpen(false)}
        onConfirm={() => void handleFinishRoom()}
      >
        {exitText.teacherEndConfirmBodyLive}
      </ConfirmDialog>
      <Dialog
        open={incompleteOpen}
        onClose={() => showIncompleteDialog(false)}
        title={t.liveRoom.incompleteAnswersTitle}
        footer={
          <>
            <GameButton
              variant="danger"
              disabled={busyAction}
              onClick={() => void handleFinishRoom("force")}
            >
              {t.liveRoom.incompleteAnswersFinish}
            </GameButton>
            <GameButton
              variant="primary"
              loading={busyAction}
              onClick={() => void handleFinishRoom("retry")}
            >
              {busyAction
                  ? exitText.teacherEndingBusy
                  : t.liveRoom.incompleteAnswersRetry}
            </GameButton>
          </>
        }
      >
        <p role="status">
          {finishWaiting
              ? t.liveRoom.incompleteAnswersWaiting
              : t.liveRoom.incompleteAnswersBody}
        </p>
      </Dialog>
    </div>
  );
}
