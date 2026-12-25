"use client";

import { pickDeckLanguages } from "@/lib/content-language";
import { useCallback, useEffect, useState } from "react";
import { ArrowRightIcon, ConfirmDialog, GameButton } from "@/components/ui";
import type {
  CryptoHackConfig,
  CryptoHackEndCondition,
  LiveRoomPacingMode,
} from "@lousa-viva/contracts";
import { useLocale } from "@/components/LocaleProvider";
import {
  DEFAULT_LIVE_TEAMS,
  MAX_LIVE_TEAMS,
  MIN_LIVE_TEAMS,
} from "@/lib/live-room-teams";
import { DEFAULT_CRYPTO_HACK_CONFIG } from "@/lib/crypto-hack";
import type { EditableDeckQuestion, MatchState } from "@/lib/game-engine";
import { formatMessage } from "@/lib/i18n";
import {
  createLiveRoom,
  deleteLiveRoom,
  listTeacherActiveLiveRooms,
  type CreatedLiveRoomResult,
  type LiveRoomDoc,
  type LiveRoomDynamic,
  type LiveRoomHostQuestion,
} from "@/lib/live-room-firestore";
import {
  listRecentTeacherDecks,
  type SavedTeacherDeck,
} from "@/lib/teacher-firestore";
import { toUserMessage } from "@/lib/user-message";

interface LobbyShareDevicesPanelProps {
  current: MatchState;
  activeQuestions: EditableDeckQuestion[];
  userUid: string | undefined;
  /** False when the lesson is not ready to be shared. */
  onBeforeCreate: () => boolean;
}

export function LobbyShareDevicesPanel({
  current,
  activeQuestions,
  userUid,
  onBeforeCreate,
}: LobbyShareDevicesPanelProps) {
  const { t, locale, formatNumber } = useLocale();
  const [roomDynamic, setRoomDynamic] = useState<LiveRoomDynamic>("classic");
  const [cryptoEndCondition, setCryptoEndCondition] =
    useState<CryptoHackEndCondition>(DEFAULT_CRYPTO_HACK_CONFIG.endCondition);
  const [cryptoDurationSeconds, setCryptoDurationSeconds] = useState<number>(
    DEFAULT_CRYPTO_HACK_CONFIG.durationSeconds,
  );
  const [cryptoTargetCrypto, setCryptoTargetCrypto] = useState<number>(
    DEFAULT_CRYPTO_HACK_CONFIG.targetCrypto,
  );
  const [cryptoHacksEnabled, setCryptoHacksEnabled] = useState<boolean>(
    DEFAULT_CRYPTO_HACK_CONFIG.hacksEnabled,
  );
  const [playInTeams, setPlayInTeams] = useState(false);
  const [teamCount, setTeamCount] = useState(DEFAULT_LIVE_TEAMS);
  const [pacingMode, setPacingMode] =
    useState<LiveRoomPacingMode>("live_sync");
  const [allowCustomName, setAllowCustomName] = useState(false);
  const [studentReadAloud, setStudentReadAloud] = useState(true);
  const [studentOnlineVoice, setStudentOnlineVoice] = useState(false);
  const [savedDecks, setSavedDecks] = useState<SavedTeacherDeck[]>([]);
  const [extraDeckIds, setExtraDeckIds] = useState<string[]>([]);
  const [activeRooms, setActiveRooms] = useState<LiveRoomDoc[]>([]);
  const [createdRoom, setCreatedRoom] = useState<CreatedLiveRoomResult | null>(
    null,
  );
  const [roomToClose, setRoomToClose] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedPin, setCopiedPin] = useState<string | null>(null);

  const refreshRoomsAndDecks = useCallback(async () => {
    if (!userUid) {
      setSavedDecks([]);
      setActiveRooms([]);
      return;
    }
    const [decks, rooms] = await Promise.all([
      listRecentTeacherDecks(userUid, 10).catch(() => []),
      listTeacherActiveLiveRooms(userUid, 20).catch(() => []),
    ]);
    setSavedDecks(decks.filter((d) => d.deckId !== current.deckId));
    setActiveRooms(rooms);
  }, [current.deckId, userUid]);

  useEffect(() => {
    void refreshRoomsAndDecks();
  }, [refreshRoomsAndDecks]);

  function toggleExtraDeck(deckId: string) {
    setExtraDeckIds((prev) =>
      prev.includes(deckId)
        ? prev.filter((id) => id !== deckId)
        : [...prev, deckId],
    );
  }

  async function handleCreateLiveRoom() {
    if (!userUid) {
      setErrorMsg(
        t.liveRoom.loginRequired,
      );
      return;
    }
    if (activeQuestions.length === 0) {
      setErrorMsg(t.liveRoom.noQuestionsError);
      return;
    }
    if (!onBeforeCreate()) return;

    setErrorMsg(null);
    setCreating(true);
    try {
      const mergedQuestions: LiveRoomHostQuestion[] = activeQuestions.map(
        (q) => {
          const copy = { ...q };
          delete (copy as { enabled?: unknown }).enabled;
          return {
            ...copy,
            ...pickDeckLanguages(current),
            gameTitle: current.lessonTitle,
          };
        },
      );

      let totalGames = 1;
      for (const extraId of extraDeckIds) {
        const deck = savedDecks.find((d) => d.deckId === extraId);
        if (!deck) continue;
        totalGames += 1;
        for (const q of deck.gameDeck.questions) {
          mergedQuestions.push({
            ...q,
            ...pickDeckLanguages(deck.gameDeck.metadata),
            id: `${deck.deckId}_${q.id}`,
            gameTitle: deck.title,
          });
        }
      }

      const combinedTitle =
        totalGames > 1
          ? `${current.lessonTitle} (+${totalGames - 1} ${totalGames - 1 === 1 ? t.liveRoom.gameSingular : t.liveRoom.gamePlural})`
          : current.lessonTitle;

      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : "https://aulaplay-web.web.app";

      const cryptoConfig: CryptoHackConfig | undefined =
        roomDynamic === "crypto_hack"
          ? {
              endCondition: cryptoEndCondition,
              durationSeconds: cryptoDurationSeconds,
              targetCrypto: cryptoTargetCrypto,
              hacksEnabled: cryptoHacksEnabled,
            }
          : undefined;

      const result = await createLiveRoom({
        ownerUid: userUid,
        sessionId: current.sessionId,
        deckId: current.deckId,
        lessonId: current.lessonId,
        title: combinedTitle,
        ...(current.subject ? { subject: current.subject } : {}),
        ...(current.grade ? { grade: current.grade } : {}),
        bnccCodes: current.bnccCodes,
        dynamic: roomDynamic,
        ...(cryptoConfig ? { cryptoConfig } : {}),
        locale,
        pacingMode:
          roomDynamic === "speed_quiz"
            ? "live_sync"
            : roomDynamic === "crypto_hack"
              ? "self_paced"
              : pacingMode,
        allowCustomName,
        studentReadAloud,
        studentOnlineVoice: studentReadAloud && studentOnlineVoice,
        questions: mergedQuestions,
        totalGames,
        origin,
        ...(playInTeams && roomDynamic !== "crypto_hack" ? { teamCount } : {}),
      });

      setCreatedRoom(result);
      await refreshRoomsAndDecks();
    } catch (err) {
      setErrorMsg(
        toUserMessage(err, t.liveRoom.createRoomError, locale),
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleCloseRoom(pin: string) {
    setErrorMsg(null);
    try {
      await deleteLiveRoom(pin);
      if (createdRoom?.pin === pin) {
        setCreatedRoom(null);
      }
    } catch {
      setErrorMsg(t.liveRoom.closeRoomError);
    }
    await refreshRoomsAndDecks();
  }

  function handleCopyJoinLink(pin: string, roomLocale?: string | null) {
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      return;
    }
    const effectiveLang = roomLocale ?? locale;
    const url = `${window.location.origin}/j/${pin}?lang=${encodeURIComponent(effectiveLang)}`;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopiedPin(pin);
      setTimeout(() => setCopiedPin(null), 2000);
    });
  }

  return (
    <section className="mt-6 rounded-2xl border border-indigo-200 bg-white p-4 sm:p-6 shadow-sm dark:border-indigo-900/70 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-indigo-100 px-3 py-0.5 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
              {t.liveRoom.dynamicSectionTitle.replace(":", "")} · Multi
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
              QR Code + PIN
            </span>
          </div>
          <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100">
            {t.liveRoom.dynamicSectionTitle.replace(":", "")}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {t.liveRoom.scanQrPill}
          </p>
        </div>

        <GameButton
          variant="primary"
          disabled={creating || !userUid}
          loading={creating}
          rightIcon={<ArrowRightIcon />}
          onClick={() => void handleCreateLiveRoom()}
        >
          {creating ? t.liveRoom.starting : t.liveRoom.releaseToStudents}
        </GameButton>
      </div>

      {!userUid && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          {t.liveRoom.loginRequired}
        </p>
      )}

      {errorMsg && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
        >
          {errorMsg}
        </p>
      )}

      {/* Room options */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
          {t.liveRoom.dynamicSectionTitle}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(
            [
              {
                id: "classic",
                label: t.liveRoom.dynamicClassic,
              },
              {
                id: "speed_quiz",
                label: t.liveRoom.dynamicSpeedQuiz,
              },
              {
                id: "crypto_hack",
                label: t.liveRoom.dynamicCryptoHack,
              },
            ] as Array<{ id: LiveRoomDynamic; label: string }>
          ).map((dynOpt) => (
            <GameButton
              key={dynOpt.id}
              variant="secondary"
              size="sm"
              pressed={roomDynamic === dynOpt.id}
              onClick={() => {
                setRoomDynamic(dynOpt.id);
                if (dynOpt.id === "speed_quiz") {
                  setPacingMode("live_sync");
                } else if (dynOpt.id === "crypto_hack") {
                  setPacingMode("self_paced");
                }
              }}
            >
              {dynOpt.label}
            </GameButton>
          ))}
        </div>
        {roomDynamic === "speed_quiz" && (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            {t.liveRoom.speedQuizNote}
          </p>
        )}
        {roomDynamic === "crypto_hack" && (
          <div className="mt-3 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/30">
            <p className="text-xs font-medium text-emerald-900 dark:text-emerald-200">
              {t.liveRoom.cryptoDesc}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  {t.liveRoom.cryptoEndConditionLabel}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <GameButton
                    variant="secondary"
                    accent="emerald"
                    size="sm"
                    pressed={cryptoEndCondition === "time"}
                    onClick={() => setCryptoEndCondition("time")}
                  >
                    {t.liveRoom.cryptoByTime}
                  </GameButton>
                  <GameButton
                    variant="secondary"
                    accent="emerald"
                    size="sm"
                    pressed={cryptoEndCondition === "target_crypto"}
                    onClick={() => setCryptoEndCondition("target_crypto")}
                  >
                    {t.liveRoom.cryptoByGoal}
                  </GameButton>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  {cryptoEndCondition === "time"
                    ? t.liveRoom.cryptoDurationLabel
                    : t.liveRoom.cryptoGoalLabel}
                </p>
                {cryptoEndCondition === "time" ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[180, 300, 420].map((secs) => (
                      <GameButton
                        key={secs}
                        variant="secondary"
                        accent="emerald"
                        size="sm"
                        pressed={cryptoDurationSeconds === secs}
                        onClick={() => setCryptoDurationSeconds(secs)}
                      >
                        {formatMessage(t.liveRoom.cryptoMinutesUnit, {
                          min: Math.round(secs / 60),
                        })}
                      </GameButton>
                    ))}
                  </div>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[1000, 2500].map((goal) => (
                      <GameButton
                        key={goal}
                        variant="secondary"
                        accent="emerald"
                        size="sm"
                        pressed={cryptoTargetCrypto === goal}
                        onClick={() => setCryptoTargetCrypto(goal)}
                      >
                        {formatNumber(goal)} {t.common.crypto}
                      </GameButton>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              <input
                type="checkbox"
                checked={cryptoHacksEnabled}
                onChange={(e) => setCryptoHacksEnabled(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              {t.liveRoom.cryptoAllowHacksLabel}
            </label>
          </div>
        )}
      </div>

      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
          {t.teams.modeTitle}
        </p>
        <div role="group" aria-label={t.teams.modeTitle} className="mt-2 flex flex-wrap gap-2">
          {[false, true].map((inTeams) => (
            <GameButton
              key={String(inTeams)}
              variant="secondary"
              size="sm"
              className="min-h-11"
              disabled={inTeams && roomDynamic === "crypto_hack"}
              pressed={(playInTeams && roomDynamic !== "crypto_hack") === inTeams}
              onClick={() => setPlayInTeams(inTeams)}
            >
              {inTeams ? t.teams.teams : t.teams.individual}
            </GameButton>
          ))}
        </div>
        {roomDynamic === "crypto_hack" && (
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
            {t.teams.cryptoUnavailable}
          </p>
        )}
        {playInTeams && roomDynamic !== "crypto_hack" && (
          <div role="group" aria-label={t.teams.countTitle} className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.teams.countTitle}
            </span>
            {Array.from(
              { length: MAX_LIVE_TEAMS - MIN_LIVE_TEAMS + 1 },
              (_, i) => i + MIN_LIVE_TEAMS,
            ).map((count) => (
              <GameButton
                key={count}
                variant="secondary"
                size="sm"
                className="min-h-11 min-w-11"
                pressed={teamCount === count}
                onClick={() => setTeamCount(count)}
              >
                {count}
              </GameButton>
            ))}
          </div>
        )}
      </div>

      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {t.liveRoom.pacingSectionTitle}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              [
                {
                  id: "live_sync",
                  label: t.liveRoom.pacingLiveSync,
                },
                {
                  id: "self_paced",
                  label: t.liveRoom.pacingSelfPaced,
                },
              ] as Array<{ id: LiveRoomPacingMode; label: string }>
            ).map((opt) => {
              const disabledOpt =
                (roomDynamic === "speed_quiz" && opt.id === "self_paced") ||
                (roomDynamic === "crypto_hack" && opt.id === "live_sync");
              return (
                <GameButton
                  key={opt.id}
                  variant="secondary"
                  size="sm"
                  disabled={disabledOpt}
                  pressed={pacingMode === opt.id}
                  onClick={() => setPacingMode(opt.id)}
                >
                  {opt.label}
                </GameButton>
              );
            })}
          </div>
          {roomDynamic === "speed_quiz" && (
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
              {t.liveRoom.speedQuizPacingNote}
            </p>
          )}
          {roomDynamic === "crypto_hack" && (
            <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-300">
              {t.liveRoom.cryptoPacingNote}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {t.liveRoom.nameSectionTitle}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <GameButton
              variant="secondary"
              size="sm"
              pressed={!allowCustomName}
              onClick={() => setAllowCustomName(false)}
            >
              {t.liveRoom.nameSafe}
            </GameButton>
            <GameButton
              variant="secondary"
              size="sm"
              pressed={allowCustomName}
              onClick={() => setAllowCustomName(true)}
            >
              {t.liveRoom.nameCustom}
            </GameButton>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
        <label className="flex min-h-[44px] items-center gap-3 text-xs font-bold text-slate-800 dark:text-slate-200">
          <input
            type="checkbox"
            checked={studentReadAloud}
            onChange={(event) => setStudentReadAloud(event.target.checked)}
            className="h-5 w-5 shrink-0"
          />
          <span>
            {t.readAloud.roomStudentsLabel}
            <span className="block font-normal text-content-muted">
              {t.readAloud.roomStudentsHint}
            </span>
          </span>
        </label>
        {studentReadAloud && (
          <label className="flex min-h-[44px] items-center gap-3 text-xs font-bold text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={studentOnlineVoice}
              onChange={(event) => setStudentOnlineVoice(event.target.checked)}
              className="h-5 w-5 shrink-0"
            />
            <span>
              {t.readAloud.roomOnlineLabel}
              <span className="block font-normal text-content-muted">
                {t.readAloud.roomOnlineHint}
              </span>
            </span>
          </label>
        )}
      </div>

      {/* Multi-game playlist */}
      {savedDecks.length > 0 && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {t.liveRoom.extraDecksTitle}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {savedDecks.slice(0, 6).map((deck) => {
              const checked = extraDeckIds.includes(deck.deckId);
              return (
                <label
                  key={deck.deckId}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    checked
                      ? "border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/70 dark:text-indigo-200"
                      : "border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleExtraDeck(deck.deckId)}
                    className="mr-1.5 accent-indigo-600"
                  />
                  {deck.title} ({deck.questionCount}q)
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Newly created room QR Code + PIN projection card */}
      {createdRoom && (
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-5 rounded-2xl border-2 border-indigo-400 bg-indigo-50/60 p-4 sm:p-5 dark:border-indigo-600 dark:bg-indigo-950/40">
          <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
            <div
              role="img"
              aria-label={formatMessage(t.liveRoom.qrAria, { pin: createdRoom.pin })}
              className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-xs [&>svg]:h-32 [&>svg]:w-32"
              dangerouslySetInnerHTML={{ __html: createdRoom.qrSvg }}
            />
            <div>
              <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-on-primary">
                {t.liveRoom.roomCreatedBadge}
              </span>
              <p className="mt-1 font-mono text-3xl sm:text-4xl font-black tracking-widest text-indigo-900 dark:text-indigo-200">
                {createdRoom.pin}
              </p>
              <p className="mt-1 break-all text-xs text-slate-700 dark:text-slate-300">
                {createdRoom.joinUrl}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <GameButton
              variant="secondary"
              size="sm"
              onClick={() => handleCopyJoinLink(createdRoom.pin, locale)}
            >
              {copiedPin === createdRoom.pin
                  ? t.liveRoom.linkCopied
                  : t.liveRoom.copyLinkBtn}
            </GameButton>
            <GameButton
              variant="primary"
              href={`/play/${createdRoom.sessionId}?livePin=${createdRoom.pin}`}
              rightIcon={<ArrowRightIcon />}
            >
              {t.liveRoom.openPanelBtn}
            </GameButton>
          </div>
        </div>
      )}

      {/* Multi-room active list */}
      {activeRooms.length > 0 && (
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {formatMessage(t.liveRoom.activeRoomsTitle, {
              count: activeRooms.length,
            })}
          </h3>
          <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
            {activeRooms.map((room) => (
              <li
                key={room.pin}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono text-xs font-black text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                      PIN {room.pin}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {formatMessage(t.liveRoom.roomMeta, {
                        count: room.playerCount,
                        pacing:
                          room.pacingMode === "self_paced"
                            ? t.liveRoom.pacingShortSelf
                            : t.liveRoom.pacingShortLive,
                      })}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                    {room.title}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <GameButton
                    variant="secondary"
                    size="sm"
                    onClick={() => handleCopyJoinLink(room.pin, room.locale)}
                  >
                    {copiedPin === room.pin ? t.common.copied : t.liveRoom.linkBtn}
                  </GameButton>
                  <GameButton
                    variant="primary"
                    size="sm"
                    href={`/play/${room.sessionId || current.sessionId}?livePin=${room.pin}`}
                  >
                    {t.liveRoom.viewTop5Btn.replace(" Top 5", "")}
                  </GameButton>
                  <GameButton
                    variant="danger"
                    size="sm"
                    onClick={() => setRoomToClose(room.pin)}
                  >
                    {t.launcher.closeRoomBtn}
                  </GameButton>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ConfirmDialog
        open={roomToClose !== null}
        title={formatMessage(t.confirm.closeRoomTitle, {
          pin: roomToClose ?? "",
        })}
        confirmLabel={t.confirm.closeRoomAction}
        cancelLabel={t.confirm.keepRoom}
        onCancel={() => setRoomToClose(null)}
        onConfirm={() => {
          if (roomToClose) void handleCloseRoom(roomToClose);
          setRoomToClose(null);
        }}
      >
        {t.confirm.closeRoomBody}
      </ConfirmDialog>
    </section>
  );
}
