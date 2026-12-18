// Home control: the hero at the top of the app's Home, pinned items in named slots, and when sections go live.

export type TargetType = "release" | "artist" | "playlist";

export interface Target {
  targetType: TargetType;
  targetId: string;
  title: string;
  imageUrl?: string;
}
export interface Hero {
  id: number;
  target: Target;
  title: string;
  subtitle: string;
  imageUrl?: string;
  imageId?: string;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
}
export interface Pin {
  id: string;
  slot: string;
  target: Target;
  position: number;
  expiresAt: string | null;
}
export interface HomeSection {
  id: string;
  title: string;
  description: string;
  position: number;
  isActive: boolean;
  playlistCount: number;
  liveFrom: string | null;
  liveUntil: string | null;
  editorialNote: string;
  /** switched on, and inside its window once the server's clock has run */
  live: boolean;
}
export interface Banner {
  id: string;
  slot: string;
  title: string;
  body: string;
  type: "" | "album" | "artist" | "playlist" | "track";
  linkId: string;
  imageId: string;
  imageUrl: string;
  audience: { platform?: string; language?: string };
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  createdAt: string;
}
export interface HomeView {
  hero: Hero | null;
  upcomingHero: Hero[];
  sections: HomeSection[];
  pins: Pin[];
  banner: Banner | null;
}

export const TARGETS: { value: TargetType; label: string }[] = [
  { value: "release", label: "Release" },
  { value: "artist", label: "Artist" },
  { value: "playlist", label: "Playlist" },
];

/** A slot is 2 to 40 characters: lower-case letters, digits and underscores, starting with a letter. */
export const SLOT = /^[a-z][a-z0-9_]{1,39}$/;
export const slotProblem = (slot: string): string => (SLOT.test(slot) ? "" : "Use 2–40 lower-case letters, digits or underscores, starting with a letter (for example new_this_week).");

/** Pins grouped by slot, each slot's pins in the order listeners see them. */
export function bySlot(pins: Pin[]): [string, Pin[]][] {
  const map = new Map<string, Pin[]>();
  for (const p of pins) map.set(p.slot, [...(map.get(p.slot) ?? []), p]);
  return [...map.entries()].map(([slot, list]): [string, Pin[]] => [slot, list.sort((a, b) => a.position - b.position)]).sort((a, b) => a[0].localeCompare(b[0]));
}

/** A datetime-local box value (local time) to an RFC 3339 instant, or undefined when empty. */
export const toInstant = (local: string): string | undefined => (local ? new Date(local).toISOString() : undefined);

/** An instant to a datetime-local box value, in the viewer's time. */
export function toLocalBox(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The words for where a banner shows; an older server only has Home. */
export const placeLabel = (slot: string | undefined) => (slot === "search" ? "Search" : "Home");

export function homeError(code: string, fallback: string): string {
  if (code === "not_public") return "Listeners cannot see that yet. Publish it first.";
  if (code === "slot_full") return "That slot already holds 30 items, the most it can. Remove one first.";
  if (code === "slot_taken") return "Another banner is already on show in that place during that time. Change the dates, pick the other place or end the other banner.";
  if (code === "not_available") return "The server has no Home control yet. It needs the latest Backend update.";
  return fallback;
}
