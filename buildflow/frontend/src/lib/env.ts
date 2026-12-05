/**
 * Environment-based frontend configuration.
 * Only NEXT_PUBLIC_* variables are exposed to browser components.
 */

function normalizeBaseUrl(rawUrl: string | undefined, fallback: string): string {
  const value = (rawUrl ?? fallback).trim();
  return value.replace(/\/+$/, "");
}

function normalizePrefix(rawPrefix: string | undefined, fallback: string): string {
  const trimmed = (rawPrefix ?? fallback).trim();
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeadingSlash.replace(/\/+$/, "") || "/api/v1";
}

export const env = {
  appName: (process.env.NEXT_PUBLIC_APP_NAME ?? "BuildFlow").trim() || "BuildFlow",
  apiBaseUrl: normalizeBaseUrl(
    process.env.NEXT_PUBLIC_API_BASE_URL,
    "http://localhost:8000"
  ),
  apiPrefix: normalizePrefix(process.env.NEXT_PUBLIC_API_PREFIX, "/api/v1"),
} as const;

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${env.apiBaseUrl}${env.apiPrefix}${normalizedPath}`;
}

