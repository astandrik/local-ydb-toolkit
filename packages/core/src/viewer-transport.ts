import type { ResolvedLocalYdbProfile } from "./validation.js";

export const invalidViewerUrl = "Invalid YDB viewer URL. Use a nonzero port. Login requires HTTPS or HTTP on 127.0.0.1 or ::1.";

export function viewerBaseUrl(profile: ResolvedLocalYdbProfile, authenticated: boolean): URL | undefined {
  const base = new URL(profile.monitoringBaseUrl);
  if (!["http:", "https:"].includes(base.protocol) || base.port === "0" ||
      base.username || base.password || /[?#]/.test(base.href)) {
    return undefined;
  }
  if (authenticated && base.protocol === "http:" && !["127.0.0.1", "[::1]"].includes(base.hostname)) {
    return undefined;
  }
  return base;
}

// Node readiness can run after a destructive step, so check the same policy at plan time.
export function requireNodeViewerTransport(profile: ResolvedLocalYdbProfile): void {
  if (!viewerBaseUrl(profile, Boolean(profile.rootPasswordFile))) throw new Error(invalidViewerUrl);
}
