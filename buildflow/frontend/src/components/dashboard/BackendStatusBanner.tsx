"use client";

import * as React from "react";
import { Activity, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiError, apiClient } from "@/lib/api-client";
import { buildApiUrl } from "@/lib/env";

interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  environment: string;
  timestamp: string;
}

export function BackendStatusBanner() {
  const [data, setData] = React.useState<HealthResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);

  const checkHealth = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiClient.get<HealthResponse>("/health");
      setData(response);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(`${err.code}: ${err.message}`);
      } else {
        setError("Unexpected error connecting to backend.");
      }
      setData(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  if (isLoading) {
    return (
      <LoadingState
        label={`Checking backend connectivity (${buildApiUrl("/health")})...`}
        className="py-6"
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Backend API Not Reachable"
        message={`${error} Target endpoint: ${buildApiUrl("/health")}`}
        onRetry={() => void checkHealth()}
      />
    );
  }

  return (
    <Card className="border-emerald-200 bg-emerald-50/40">
      <CardContent className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3 sm:items-center">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-slate-900">
                {data?.service ?? "BuildFlow API"} Connected
              </p>
              <StatusBadge tone="success">
                {data?.status.toUpperCase()} · v{data?.version}
              </StatusBadge>
              <StatusBadge tone="neutral">{data?.environment}</StatusBadge>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Live response from{" "}
              <code className="font-mono text-slate-800">
                {buildApiUrl("/health")}
              </code>
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void checkHealth()}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Re-check
        </Button>
      </CardContent>
    </Card>
  );
}

