// Reports: listeners flag a release, song, artist or account. The team reviews each one and resolves it.

export type ReportStatus = "open" | "resolved";
export type ReportAction = "dismiss" | "takedown" | "warn_user" | "suspend_user";
export type ReportTarget = "track" | "release" | "artist" | "user";

export interface Report {
  id: number;
  targetType: ReportTarget;
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
  /** how many people reported it */
  reporters: number;
  status: ReportStatus;
  action: string;
  note: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ReportList {
  reports: Report[];
  /** every report still open, whatever the filter */
  open: number;
  nextCursor: string | null;
}

export interface Effects {
  action: ReportAction;
  releases?: string[];
  userId?: string;
}
export interface ResolveAnswer {
  dryRun?: boolean;
  effects: Effects;
  report?: Report;
}

export const REASON_LABEL: Record<string, string> = { copyright: "Copyright", impersonation: "Impersonation", inappropriate: "Inappropriate", spam: "Spam", other: "Other" };
export const TARGET_LABEL: Record<ReportTarget, string> = { track: "Song", release: "Release", artist: "Artist", user: "Account" };

export const ACTIONS: { value: ReportAction; label: string; what: string }[] = [
  { value: "dismiss", label: "Dismiss", what: "Nothing was wrong. The report is closed and nothing changes." },
  { value: "takedown", label: "Take the release down", what: "Removes it from search, playlists and Home. Copies already downloaded on phones are not recalled." },
  { value: "warn_user", label: "Warn the account", what: "Sends the account's owner a message in their inbox." },
  { value: "suspend_user", label: "Suspend the account", what: "Blocks the account's owner from signing in. Reverse it on their user page." },
];

/** Where the reported thing can be opened, or null when there is no page for it. */
export function targetHref(r: Pick<Report, "targetType" | "targetId">): string | null {
  if (!/^[\w-]+$/.test(r.targetId)) return null;
  if (r.targetType === "release") return `/releases/${r.targetId}`;
  if (r.targetType === "artist") return `/artists/${r.targetId}`;
  if (r.targetType === "user") return `/users/${r.targetId}`;
  return null;
}

/** What happens when an action is applied, in plain words, from the server's answer. */
export function effectLine(e: Effects): string {
  if (e.action === "dismiss") return "Nothing changes; the report is closed.";
  if (e.action === "takedown") return e.releases?.length ? `Takes down ${e.releases.length} release${e.releases.length === 1 ? "" : "s"}.` : "Takes the release down.";
  if (e.action === "warn_user") return "Sends the account's owner a warning in their inbox.";
  return "Suspends the account's owner.";
}

export function reportError(code: string, fallback: string): string {
  if (code === "not_open") return "Someone already resolved this report. The list has been reloaded.";
  if (code === "no_owner") return "That thing has no owner to warn or suspend. Take it down or dismiss the report instead.";
  if (code === "not_applicable") return "That action does not apply to what was reported. Pick another.";
  if (code === "not_available") return "The server has no reports yet. It needs the latest Backend update.";
  if (code === "insufficient_scope" || code === "forbidden") return "You are not allowed to resolve reports.";
  return fallback;
}

export const NOTE_MIN = 3;
export const NOTE_MAX = 500;
export const noteProblem = (note: string): string => {
  const n = note.trim().length;
  if (n < NOTE_MIN) return `Write at least ${NOTE_MIN} characters about why.`;
  if (n > NOTE_MAX) return `At most ${NOTE_MAX} characters.`;
  return "";
};
