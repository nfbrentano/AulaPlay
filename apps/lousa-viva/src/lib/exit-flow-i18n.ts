export type ExitFlowLocale = "pt-BR" | "en-US";

export interface ExitFlowMessages {
  studentExitButton: string;
  studentLeaveWaitingButton: string;
  studentConfirmTitle: string;
  studentConfirmBody: string;
  studentConfirmKeepScoreNote: string;
  studentConfirmAction: string;
  studentCancelAction: string;
  studentLeavingBusy: string;
  studentFarewellTitle: string;
  studentFarewellSubtitle: string;
  studentJoinAnotherClass: string;
  studentLeaveError: string;
  teacherEndMatchButton: string;
  teacherEndConfirmTitle: string;
  teacherEndConfirmBodyBoard: string;
  teacherEndConfirmBodyLive: string;
  teacherPauseInsteadButton: string;
  teacherEndConfirmAction: string;
  teacherEndCancelAction: string;
  teacherEndingBusy: string;
  teacherAllStudentsLeftNotice: string;
}

export const EXIT_FLOW_DICTIONARY: Record<ExitFlowLocale, ExitFlowMessages> = {
  "pt-BR": {
    studentExitButton: "Sair do jogo",
    studentLeaveWaitingButton: "Sair",
    studentConfirmTitle: "Sair da partida?",
    studentConfirmBody:
      "Você sai desta sala agora. Para voltar, entre de novo com o link ou o PIN.",
    studentConfirmKeepScoreNote:
      "Seus pontos e respostas até aqui continuam no relatório do professor.",
    studentConfirmAction: "Sair da partida",
    studentCancelAction: "Continuar jogando",
    studentLeavingBusy: "Saindo…",
    studentFarewellTitle: "Você saiu da partida",
    studentFarewellSubtitle:
      "Valeu por jogar! Seus pontos até aqui ficaram guardados no relatório da aula.",
    studentJoinAnotherClass: "Entrar em outra sala",
    studentLeaveError:
      "Não deu para sair agora. Confira a internet e tente de novo.",
    teacherEndMatchButton: "Encerrar partida",
    teacherEndConfirmTitle: "Encerrar partida agora?",
    teacherEndConfirmBodyBoard:
      "O jogo termina agora. Os pontos e as respostas até aqui ficam salvos no relatório.",
    teacherEndConfirmBodyLive:
      "Os aparelhos dos alunos vão para a tela final, e o resultado até aqui fica salvo no relatório.",
    teacherPauseInsteadButton: "Pausar jogo",
    teacherEndConfirmAction: "Encerrar partida",
    teacherEndCancelAction: "Continuar partida",
    teacherEndingBusy: "Encerrando…",
    teacherAllStudentsLeftNotice:
      "Todos os alunos saíram da partida. A sala foi encerrada com o resultado parcial salvo.",
  },
  "en-US": {
    studentExitButton: "Leave game",
    studentLeaveWaitingButton: "Leave",
    studentConfirmTitle: "Leave this game?",
    studentConfirmBody:
      "You will leave this room now. To come back, join again with the link or PIN.",
    studentConfirmKeepScoreNote:
      "Your points and answers so far stay in your teacher's report.",
    studentConfirmAction: "Leave game",
    studentCancelAction: "Keep playing",
    studentLeavingBusy: "Leaving…",
    studentFarewellTitle: "You left the game",
    studentFarewellSubtitle:
      "Thanks for playing! Your points so far are saved in the class report.",
    studentJoinAnotherClass: "Join another room",
    studentLeaveError:
      "You couldn't leave right now. Check your internet and try again.",
    teacherEndMatchButton: "End game",
    teacherEndConfirmTitle: "End game now?",
    teacherEndConfirmBodyBoard:
      "The game ends now. Scores and answers so far are saved in the report.",
    teacherEndConfirmBodyLive:
      "Student devices go to the final screen, and the results so far are saved in the report.",
    teacherPauseInsteadButton: "Pause game",
    teacherEndConfirmAction: "End game",
    teacherEndCancelAction: "Continue game",
    teacherEndingBusy: "Ending…",
    teacherAllStudentsLeftNotice:
      "All students have left the game. The room was closed and the results so far were saved.",
  },
};

export function normalizeExitFlowLocale(
  rawLocale: string | null | undefined,
): ExitFlowLocale | null {
  if (!rawLocale) return null;
  const normalized = rawLocale.trim().toLowerCase();
  if (normalized === "en" || normalized === "en-us") {
    return "en-US";
  }
  if (normalized === "pt" || normalized === "pt-br") {
    return "pt-BR";
  }
  return null;
}

export function resolveExitFlowLocale(
  explicitLocale?: string | null,
): ExitFlowLocale {
  const fromExplicit = normalizeExitFlowLocale(explicitLocale);
  if (fromExplicit) return fromExplicit;

  if (typeof window !== "undefined") {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const fromQuery = normalizeExitFlowLocale(searchParams.get("lang"));
      if (fromQuery) return fromQuery;

      const fromStorage = normalizeExitFlowLocale(
        window.localStorage.getItem("lousa:locale"),
      );
      if (fromStorage) return fromStorage;
    } catch {
      // Ignore URL or storage access failures
    }
  }

  if (typeof document !== "undefined") {
    const fromHtml = normalizeExitFlowLocale(document.documentElement.lang);
    if (fromHtml) return fromHtml;
  }

  return "pt-BR";
}

export function getExitFlowMessages(
  locale?: string | null,
): ExitFlowMessages {
  return EXIT_FLOW_DICTIONARY[resolveExitFlowLocale(locale)];
}
