import Link from "next/link";

export function StudentModeDisabledNotice() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-slate-50 px-6 py-12 text-center">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
          AulaPlay · Lousa Compartilhada
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
          Modo por celular indisponível
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          As partidas em sala acontecem diretamente na lousa do professor no
          modo Zero-Celular, sem necessidade de ingresso por PIN ou QR Code.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Ir para a página inicial
        </Link>
      </div>
    </main>
  );
}
