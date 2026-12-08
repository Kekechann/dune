import { previewPathPrefix } from "@/lib/preview-path-prefix";

/** Prefix API fetches when the preview host serves the app under /{port_id}/. */
export function apiPath(path: string): string {
  if (typeof window === "undefined") return path;
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname);
  return prefix ? `${prefix}${path}` : path;
}
