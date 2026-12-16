// Featured artists: guests credited on one song or on a whole release. The team's features open the
// artist's profile in the app; a name the release's own artist wrote shows as text only.

export interface Feature {
  creditId: string;
  artistId?: string;
  name: string;
  imageUrl?: string;
  verified: boolean;
  /** true only while the profile is linked */
  addedByTeam: boolean;
  artistBanned: boolean;
  /** whether the name links to the profile: waiting for the artist, approved, declined, or no request. Absent on an older server. */
  linkStatus?: "approved" | "pending" | "declined" | "none";
}

export interface FeaturedView {
  releaseId: string;
  /** on every song */
  release: Feature[];
  /** every track in order, with the features on that song only */
  tracks: { trackId: string; title: string; artists: Feature[] }[];
}

/** What an admin should know about a feature, if anything. */
export function featureNote(f: Feature): string {
  if (f.artistBanned) return "Banned: hidden in the app";
  if (f.linkStatus === "pending") return "Waiting for the artist to approve the link";
  if (f.linkStatus === "declined") return "The artist declined the link: name only";
  if (!f.addedByTeam) return "Written by the artist: name only, no profile link";
  return "";
}

/**
 * A name that points at a Blac artist but is not linked: attaching it again at the same place asks for the link.
 * Not while a request is waiting, and never after the artist declined.
 */
export const canLink = (f: Feature): f is Feature & { artistId: string } => !f.addedByTeam && !!f.artistId && !f.artistBanned && f.linkStatus !== "pending" && f.linkStatus !== "declined";

/** What to tell the admin after attaching an artist: linked at once, or waiting for them to approve. */
export function attachNote(view: FeaturedView, artistId: string, name: string, verb: "added" | "linked"): string {
  const all = [...view.release, ...view.tracks.flatMap((t) => t.artists)];
  const waiting = all.some((f) => f.artistId === artistId && f.linkStatus === "pending");
  if (waiting) return `Asked ${name} to approve. The name links to their profile once they do.`;
  return verb === "linked" ? `${name} now links to their profile` : `${name} added`;
}

/** Why an artist cannot be picked for a place, or "" when they can. */
export function pickBlock(artist: { id: string; banned: boolean }, mainArtistId: string, at: Feature[]): string {
  if (artist.id === mainArtistId) return "Main artist";
  if (artist.banned) return "Banned";
  const there = at.find((f) => f.artistId === artist.id);
  if (there?.linkStatus === "pending") return "Waiting for approval";
  if (there?.linkStatus === "declined") return "Declined the link";
  if (there?.addedByTeam) return "Added";
  return "";
}

export function featuredArtistError(code: string, fallback: string): string {
  if (code === "artist_banned") return "This artist is banned.";
  if (code === "declined_by_artist") return "This artist declined to be linked here, so they cannot be asked again.";
  if (code === "too_many_credits") return "This release already has 100 credits, the most it can hold. Remove one first.";
  if (code === "validation_error") return "That artist cannot be added here. They may no longer exist, or they are the release's own artist.";
  if (code === "not_found") return "The credits changed in the meantime. The list has been reloaded.";
  if (code === "not_available") return "The server cannot attach featured artists yet. It needs the latest Backend update.";
  return fallback;
}
