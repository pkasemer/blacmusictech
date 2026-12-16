// Import keys and bulk import runs, as the Backend reports them (see backend-api-bulk-import.md).

export interface ApiKey {
  id: string;
  name: string;
  /** the first characters of the key, enough to recognise it; the rest is never shown again */
  prefix: string;
  /** the administrator who made it (email) */
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  /** what the key may do; absent on an older server, where every key can only import */
  scopes?: string[];
}
export interface ApiKeyList {
  keys: ApiKey[];
}
/** The one answer that carries the whole key. */
export interface CreatedApiKey {
  id: string;
  name: string;
  prefix: string;
  scope?: string;
  scopes?: string[];
  expiresAt: string;
  key: string;
}

export interface KeyScope {
  value: string;
  label: string;
  what: string;
  /** a scope that changes or removes things, so it gets a stronger warning */
  risky?: boolean;
}
/** What a key can be allowed to do. A key acts as the administrator who made it. */
export const KEY_SCOPES: KeyScope[] = [
  { value: "import", label: "Import songs", what: "Create artists and releases from a script and check for duplicates." },
  { value: "catalogue:read", label: "Read the catalogue", what: "List artists, releases and songs, export the catalogue, see server status and listening totals." },
  { value: "editorial:write", label: "Edit playlists and sections", what: "Create and change playlists and sections, add songs, reorder, set covers.", risky: true },
  { value: "metadata:write", label: "Edit releases, songs and artists", what: "Change titles, genres, release dates, explicit flags, rights and artist profiles.", risky: true },
  { value: "publish", label: "Publish and unpublish", what: "Put releases and playlists in front of listeners or take them down.", risky: true },
  { value: "destructive", label: "Delete and merge", what: "Always used together with another scope: delete releases, playlists and sections, and merge artists. Cannot be undone.", risky: true },
];
export const DEFAULT_SCOPES = ["import"];

/** Why a choice of scopes cannot be used, or "" when it can. */
export function scopeProblem(scopes: string[]): string {
  if (scopes.length === 0) return "Choose at least one thing the key may do.";
  if (scopes.length === 1 && scopes[0] === "destructive") return "Delete and merge works only together with another scope, such as Edit releases, songs and artists.";
  return "";
}

export const scopeLabel = (value: string) => KEY_SCOPES.find((s) => s.value === value)?.label ?? value;

export type KeyState = "active" | "expired" | "revoked";

export function keyState(k: Pick<ApiKey, "revokedAt" | "expiresAt">, now = Date.now()): KeyState {
  if (k.revokedAt) return "revoked";
  return new Date(k.expiresAt).getTime() <= now ? "expired" : "active";
}

export type JobStatus = "pending" | "processing" | "completed" | "completed_with_errors" | "failed" | "cancelled";
export type ImportTrackStatus = "waiting" | "processing" | "created" | "skippedDuplicate" | "failed";

export interface ImportJob {
  jobId: string;
  status: JobStatus;
  artist: string;
  artistId?: string;
  type: "single" | "album";
  visibility: "draft" | "public";
  totalTracks: number;
  created: number;
  skippedDuplicate: number;
  failed: number;
  remaining: number;
  bytesStored: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  /** only on a single job */
  results?: {
    title: string;
    status: ImportTrackStatus;
    releaseId?: string;
    trackId?: string;
    durationSeconds?: number;
    duration?: string;
    note?: string;
  }[];
  /** null in the list */
  errors?: { title?: string; file?: string; code: string; message: string }[] | null;
  warnings?: string[] | null;
}
export interface ImportList {
  imports: ImportJob[];
}

/** A job that can still change by itself, so the page should keep refreshing. */
export function isLive(status: JobStatus): boolean {
  return status === "pending" || status === "processing";
}

/** How far a run is, from 0 to 1: every track that is finished (added, skipped or failed). */
export function progressOf(j: Pick<ImportJob, "totalTracks" | "created" | "skippedDuplicate" | "failed">): number {
  if (j.totalTracks <= 0) return 0;
  return Math.max(0, Math.min(1, (j.created + j.skippedDuplicate + j.failed) / j.totalTracks));
}

export const JOB_LABEL: Record<JobStatus, string> = {
  pending: "Not started",
  processing: "Started",
  completed: "Completed",
  completed_with_errors: "Completed with errors",
  failed: "Failed",
  cancelled: "Cancelled",
};
