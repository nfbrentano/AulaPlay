import type { LiveRoomAnswerDoc } from "./live-room-firestore";

/** Largest page the Firestore rules allow when listing a room's answers. */
export const LIVE_ANSWERS_PAGE_SIZE = 500;

export interface LiveAnswersState {
  answers: LiveRoomAnswerDoc[];
  /** True once every answer that already existed has been received. Never goes back to false. */
  ready: boolean;
  /** False while any page is disconnected from the server. */
  synced: boolean;
}

export interface AnswerPage<Cursor> {
  answers: LiveRoomAnswerDoc[];
  lastCursor: Cursor | null;
  fromServer: boolean;
}

export interface PagedAnswerFeedOptions<Cursor> {
  pageSize?: number;
  /** Listens to one page, ordered by submission time, starting after `cursor`. */
  listenPage: (
    cursor: Cursor | null,
    onPage: (page: AnswerPage<Cursor>) => void,
    onError: (err: Error) => void,
  ) => () => void;
  onState: (state: LiveAnswersState) => void;
  retryDelayMs?: (attempt: number) => number;
  /** How long a full page is still followed, for answers saved out of order. */
  closeFullPageAfterMs?: number;
}

/**
 * Follows every answer of a room by chaining limited pages. Received answers are
 * immutable and kept forever, so one pushed out of a page's window is never lost.
 * A full page no longer changes, so its listener is closed: only the last page
 * stays open, however many answers the room has.
 */
export function createPagedAnswerFeed<Cursor>({
  pageSize = LIVE_ANSWERS_PAGE_SIZE,
  listenPage,
  onState,
  retryDelayMs = (attempt) => Math.min(30_000, 1_000 * 2 ** attempt),
  closeFullPageAfterMs = 5_000,
}: PagedAnswerFeedOptions<Cursor>): () => void {
  interface Page {
    cursor: Cursor | null;
    fromServer: boolean;
    full: boolean;
    attempt: number;
    settled: boolean;
    closed: boolean;
    stop: () => void;
    timer?: ReturnType<typeof setTimeout>;
    closeTimer?: ReturnType<typeof setTimeout>;
  }

  const byId = new Map<string, LiveRoomAnswerDoc>();
  const pages: Page[] = [];
  let stopped = false;
  let ready = false;
  let lastEmitted = "";

  function emit(): void {
    const synced = pages.every((page) => page.closed || page.fromServer);
    const last = pages[pages.length - 1];
    if (synced && last && !last.full) ready = true;
    const signature = `${byId.size}|${ready}|${synced}`;
    if (signature === lastEmitted) return;
    lastEmitted = signature;
    onState({ answers: [...byId.values()], ready, synced });
  }

  function closeIfSettled(page: Page): void {
    if (!page.settled || !page.fromServer || page.closed) return;
    page.closed = true;
    page.stop();
  }

  function listen(page: Page): void {
    page.stop = listenPage(
      page.cursor,
      (result) => {
        if (stopped || page.closed) return;
        for (const answer of result.answers) byId.set(answer.answerId, answer);
        page.fromServer = result.fromServer;
        if (result.fromServer) page.attempt = 0;
        // A cached page may have gaps, so only the server says where the next starts.
        if (
          !page.full &&
          result.fromServer &&
          result.answers.length >= pageSize &&
          result.lastCursor !== null
        ) {
          page.full = true;
          page.closeTimer = setTimeout(() => {
            page.settled = true;
            closeIfSettled(page);
          }, closeFullPageAfterMs);
          open(result.lastCursor);
        }
        closeIfSettled(page);
        emit();
      },
      () => {
        if (stopped || page.closed) return;
        page.fromServer = false;
        page.timer = setTimeout(() => {
          if (!stopped) listen(page);
        }, retryDelayMs(page.attempt));
        page.attempt += 1;
        emit();
      },
    );
  }

  function open(cursor: Cursor | null): void {
    const page: Page = {
      cursor,
      fromServer: false,
      full: false,
      attempt: 0,
      settled: false,
      closed: false,
      stop: () => {},
    };
    pages.push(page);
    listen(page);
  }

  open(null);

  return () => {
    stopped = true;
    for (const page of pages) {
      clearTimeout(page.timer);
      clearTimeout(page.closeTimer);
      page.stop();
    }
  };
}

export function mergeAnswers(
  current: readonly LiveRoomAnswerDoc[],
  extra: readonly LiveRoomAnswerDoc[],
): LiveRoomAnswerDoc[] {
  const byId = new Map(current.map((ans) => [ans.answerId, ans]));
  for (const ans of extra) byId.set(ans.answerId, ans);
  return [...byId.values()];
}
