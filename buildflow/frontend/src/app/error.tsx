"use client";

import * as React from "react";

import { ErrorState } from "@/components/ui/States";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Something went wrong in the workspace"
      message={error.message || "An unexpected client error occurred."}
      onRetry={reset}
    />
  );
}

