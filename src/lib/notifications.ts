// Push notifications an administrator writes by hand and sends to the app now or later.
// The Backend queues one message per device when it is due; the counts say how those fared.

export type NotificationStatus = "scheduled" | "sent" | "cancelled";
/** Where a tap goes. "" only opens the app. */
export type Opens = "" | "album" | "artist" | "playlist" | "track";

export interface NotificationAudience {
  platform?: "ios" | "android";
  language?: string;
  discoveryMode?: string;
}

export interface NotificationCounts {
  /** waiting to be sent, or being retried */
  queued: number;
  /** accepted by Expo, which hands it to Apple or Google */
  sent: number;
  failed: number;
  /** devices that no longer have the app: their token was deleted */
  invalidToken: number;
}

export interface NotificationRow {
  id: string;
  title: string;
  body: string;
  type: Opens;
  linkId: string;
  /** the picture, "" for none */
  imageId: string;
  /** where phones fetch it from; "" for none */
  imageUrl: string;
  audience: NotificationAudience;
  status: NotificationStatus;
  sendAt: string;
  createdAt: string;
  createdBy: string;
  queuedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string;
  /** people and devices it was queued for; 0 until it goes out */
  users: number;
  devices: number;
  counts: NotificationCounts;
}

export interface NotificationList {
  notifications: NotificationRow[];
  total: number;
  counts: Record<NotificationStatus, number>;
}

export interface AudienceSize {
  users: number;
  devices: number;
}

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;

/** Why a chosen picture cannot be used, or "". */
export function imageProblem(file: { type: string; size: number }): string {
  if (!IMAGE_TYPES.includes(file.type)) return "Use a JPEG, PNG or WebP picture.";
  if (file.size === 0) return "That picture is empty.";
  if (file.size > IMAGE_MAX_BYTES) return "The picture must be 10 MB or smaller.";
  return "";
}

export const MAX_TITLE = 80;
export const MAX_BODY = 300;
/** The Backend wants a scheduled time a minute ahead; the form asks for a little more so a slow click still works. */
export const MIN_LEAD_MS = 2 * 60_000;

export const STATUS_LABEL: Record<NotificationStatus, string> = { scheduled: "Scheduled", sent: "Sent", cancelled: "Cancelled" };
export const STATUS_TONE = { scheduled: "amber", sent: "green", cancelled: "gray" } as const;

export const OPENS: { value: Opens; label: string; idLabel: string }[] = [
  { value: "", label: "Only opens the app", idLabel: "" },
  { value: "album", label: "An album, EP or single", idLabel: "Release id" },
  { value: "artist", label: "An artist", idLabel: "Artist id" },
  { value: "playlist", label: "A playlist", idLabel: "Playlist id" },
  { value: "track", label: "A song", idLabel: "Song id" },
];

export const DISCOVERY_MODES: { value: string; label: string }[] = [
  { value: "familiar", label: "Wants familiar music" },
  { value: "explore_more", label: "Likes to explore" },
  { value: "everything_uganda", label: "Wants everything from Uganda" },
];

export const PLATFORMS = [
  { value: "ios", label: "iPhone and iPad" },
  { value: "android", label: "Android" },
] as const;

/** "datetime-local" text (the administrator's own time zone) to what the Backend wants. */
export const toIso = (local: string): string => new Date(local).toISOString();

/** Why a chosen time cannot be used, or "". `now` is passed in so tests do not depend on the clock. */
export function whenProblem(local: string, now: number): string {
  const t = new Date(local).getTime();
  if (!local || Number.isNaN(t)) return "Choose a date and time.";
  if (t < now + MIN_LEAD_MS) return "Choose a time at least 2 minutes from now, or send it now.";
  if (t > now + 365 * 86_400_000) return "At most a year ahead.";
  return "";
}

/** Why the form cannot be sent yet, or "". */
export function formProblem(f: { title: string; body: string; opens: Opens; linkId: string }): string {
  const title = f.title.trim();
  const body = f.body.trim();
  if (!title) return "Write a title.";
  if (title.length > MAX_TITLE) return `The title is at most ${MAX_TITLE} characters.`;
  if (!body) return "Write the message.";
  if (body.length > MAX_BODY) return `The message is at most ${MAX_BODY} characters.`;
  if (f.opens && !f.linkId.trim()) return "Paste the id of what it should open, or choose “Only opens the app”.";
  return "";
}

/** The id at the end of an address or a pasted id: "https://…/artists/art_1?x=1" gives "art_1". */
export function idFromPaste(text: string): string {
  const t = text.trim();
  if (!/[/?#]/.test(t)) return t;
  const path = t.replace(/^[a-z]+:\/\/[^/]+/i, "").split(/[?#]/)[0]!;
  return path.split("/").filter(Boolean).pop() ?? "";
}

/** Who gets it, in words. `language` is the language's name when the caller has it. */
export function audienceLabel(a: NotificationAudience, language?: string): string {
  const parts: string[] = [];
  if (a.platform) parts.push(PLATFORMS.find((p) => p.value === a.platform)?.label ?? a.platform);
  if (a.language) parts.push(`${language || a.language} listeners`);
  if (a.discoveryMode) parts.push(DISCOVERY_MODES.find((m) => m.value === a.discoveryMode)?.label.toLowerCase() ?? a.discoveryMode);
  return parts.length ? parts.join(", ") : "Everyone with the app";
}

const OPENS_WORD: Record<string, string> = { album: "release", artist: "artist", playlist: "playlist", track: "song" };
export const opensLabel = (type: Opens, id: string) => (type ? `Opens the ${OPENS_WORD[type]} ${id}` : "Only opens the app");

/** One line about how the messages fared. */
export function countsText(c: NotificationCounts, devices: number): string {
  if (devices === 0) return "No devices";
  const parts = [`${devices} ${devices === 1 ? "device" : "devices"}`, `${c.sent} sent`];
  if (c.queued) parts.push(`${c.queued} queued`);
  if (c.failed) parts.push(`${c.failed} failed`);
  if (c.invalidToken) parts.push(`${c.invalidToken} without a valid token`);
  return parts.join(" · ");
}

export function notificationError(code: string, fallback: string): string {
  if (code === "not_scheduled") return "This notification has already gone out or was cancelled. The list has been reloaded.";
  if (code === "not_found") return "That notification no longer exists. The list has been reloaded.";
  if (code === "not_available") return "This server cannot send notifications yet.";
  return fallback;
}
