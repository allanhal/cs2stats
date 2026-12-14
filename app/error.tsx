"use client";

import { useEffect } from "react";
import { captureError } from "@/lib/logger";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureError(error, "app.error_boundary", { digest: error.digest });
  }, [error]);

  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-semibold text-fog-100">Algo deu errado</h1>
      <p className="mt-2 text-sm text-fog-500">
        Ocorreu um erro inesperado ao carregar esta página.
        {error.digest ? <> Código de erro: <span className="font-mono">{error.digest}</span></> : null}
      </p>
      <button
        onClick={reset}
        className="mt-6 rounded-md bg-fog-500/15 px-4 py-2 text-sm font-medium text-fog-100 transition-colors hover:bg-fog-500/25"
      >
        Tentar novamente
      </button>
    </div>
  );
}
