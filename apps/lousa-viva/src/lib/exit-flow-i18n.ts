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
  studentFarewellBadge: string;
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
      "Ao confirmar, sua participação nesta sala será encerrada. Para voltar, será necessário entrar novamente pelo link ou PIN.",
    studentConfirmKeepScoreNote:
      "Seus pontos e respostas enviados até aqui serão mantidos no relatório da aula do professor.",
    studentConfirmAction: "Confirmar saída",
    studentCancelAction: "Continuar jogando",
    studentLeavingBusy: "Saindo...",
    studentFarewellBadge: "Você saiu da partida",
    studentFarewellTitle: "Participação encerrada",
    studentFarewellSubtitle:
      "Sua saída foi registrada sem interromper os demais colegas. Seus pontos até este momento ficaram salvos no relatório da aula.",
    studentJoinAnotherClass: "Entrar em outra aula",
    studentLeaveError:
      "Não foi possível registrar sua saída agora. Tente novamente.",
    teacherEndMatchButton: "Encerrar partida",
    teacherEndConfirmTitle: "Encerrar partida agora?",
    teacherEndConfirmBodyBoard:
      "O jogo será finalizado imediatamente e os pontos e respostas registrados até aqui serão salvos no relatório pedagógico.",
    teacherEndConfirmBodyLive:
      "Todos os dispositivos conectados dos alunos serão levados para a tela final em instantes e o resultado parcial será salvo no relatório.",
    teacherPauseInsteadButton: "Pausar jogo",
    teacherEndConfirmAction: "Confirmar encerramento",
    teacherEndCancelAction: "Continuar partida",
    teacherEndingBusy: "Encerrando...",
    teacherAllStudentsLeftNotice:
      "Todos os alunos saíram da partida. A sala foi encerrada com o resultado parcial salvo.",
  },
  "en-US": {
    studentExitButton: "Leave game",
    studentLeaveWaitingButton: "Leave",
    studentConfirmTitle: "Leave this match?",
    studentConfirmBody:
      "Once confirmed, your participation in this room will end. To come back later, you will need to rejoin using the link or PIN.",
    studentConfirmKeepScoreNote:
      "Your score and answers submitted so far will be preserved in the teacher's session report.",
    studentConfirmAction: "Confirm leave",
    studentCancelAction: "Keep playing",
    studentLeavingBusy: "Leaving...",
    studentFarewellBadge: "You left the match",
    studentFarewellTitle: "Participation ended",
    studentFarewellSubtitle:
      "Your exit was recorded without interrupting your classmates. Your points so far were saved in the class report.",
    studentJoinAnotherClass: "Join another class",
    studentLeaveError:
      "Could not record your exit right now. Please try again.",
    teacherEndMatchButton: "End match",
    teacherEndConfirmTitle: "End match now?",
    teacherEndConfirmBodyBoard:
      "The game will finish immediately and the scores and answers recorded so far will be saved to the pedagogical report.",
    teacherEndConfirmBodyLive:
      "All connected student screens will move to the final screen right away and partial results will be saved to the report.",
    teacherPauseInsteadButton: "Pause game",
    teacherEndConfirmAction: "Confirm end match",
    teacherEndCancelAction: "Continue match",
    teacherEndingBusy: "Ending...",
    teacherAllStudentsLeftNotice:
      "All students have left the match. The room was closed with partial results saved.",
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
