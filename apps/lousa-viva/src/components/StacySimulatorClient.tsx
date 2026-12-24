"use client";

import { useState } from "react";
import { launchLousaViva } from "@lousa-viva/stacy-connector";
import type { DemoLessonEntry } from "@/data/demo-lessons";

interface StacySimulatorClientProps {
  demo: DemoLessonEntry;
}

export function StacySimulatorClient({ demo }: StacySimulatorClientProps) {
  const [status, setStatus] = useState<string>("");

  function handleLaunchLevel1() {
    try {
      const origin = window.location.origin;
      launchLousaViva(
        {
          ...demo.payload,
          source: "stacy_postmessage",
          returnUrl: window.location.href,
        },
        origin,
      );
      setStatus("Nível 1 iniciado via postMessage! Verifique a nova aba.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Erro ao abrir janela.",
      );
    }
  }

  function handleLaunchLevel2() {
    const returnUrl = encodeURIComponent(window.location.href);
    const url = `/launch?lessonId=lsn_8742&token=mock_jwt_token_dev&returnUrl=${returnUrl}`;
    window.open(url, "_blank");
    setStatus("Nível 2 iniciado via Deep Link + Mock API!");
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
          Simulador de Player E-Stacy (Somente Dev)
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          {demo.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Simula o player de slides de <code>beta.e-stacy.com.br</code> com o
          botão &ldquo;Apps → Lousa Viva&rdquo;.
        </p>

        <div className="mt-6 flex flex-wrap gap-4">
          <button
            type="button"
            onClick={handleLaunchLevel1}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
          >
            Apps → Lousa Viva (Nível 1: postMessage)
          </button>

          <button
            type="button"
            onClick={handleLaunchLevel2}
            className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Apps → Lousa Viva (Nível 2: Deep Link + API)
          </button>
        </div>

        {status && (
          <p className="mt-4 rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-800">
            {status}
          </p>
        )}
      </div>
    </main>
  );
}
