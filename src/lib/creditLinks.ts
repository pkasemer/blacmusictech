// Credit links: a featured artist's name links to their profile only once the artist who owns that profile approves.
// A profile nobody owns is approved by the team. A decline by the artist is final.

export type LinkStatus = "pending" | "approved" | "declined";

export interface CreditLink {
  id: string;
  status: LinkStatus;
  createdAt: string;
  decidedAt?: string | null;
  /** who can approve it: the artist who owns the profile, or the team when nobody owns it */
  approver: "artist" | "team";
  artist: { id: string; name: string; verified?: boolean };
  release: { id: string; title: string; type?: string; coverUrl?: string; artist: { id: string; name: string; verified?: boolean } };
  track?: { id: string; title: string } | null;
}

export interface CreditLinkList {
  links: CreditLink[];
  total: number;
  counts: Record<LinkStatus, number>;
}

/** Changed here: the menu count and any open list read again. */
export const CREDIT_LINKS_CHANGED = "blac:credit-links-changed";

export const STATUS_LABEL: Record<LinkStatus, string> = { pending: "Waiting", approved: "Approved", declined: "Declined" };

/** What the team can do with one link right now. */
export function linkActions(l: Pick<CreditLink, "status" | "approver">): { approve: boolean; decline: boolean } {
  return { approve: l.status === "pending" && l.approver === "team", decline: l.status !== "declined" };
}

/** Why the team cannot approve a link, or "" when it can (or it is already decided). */
export function whoApproves(l: Pick<CreditLink, "status" | "approver" | "artist">): string {
  if (l.status === "declined") return "Declined. It cannot be asked again.";
  if (l.status === "approved") return "";
  return l.approver === "artist" ? `Waiting for ${l.artist.name} to approve` : "Waiting for the team";
}

export function creditLinkError(code: string, fallback: string): string {
  if (code === "owner_must_approve") return "The artist who owns this profile has to approve it. The team can only decline.";
  if (code === "declined_by_artist") return "The artist declined this link, so it cannot be approved.";
  if (code === "not_found") return "This request no longer exists. The list has been reloaded.";
  if (code === "not_available") return "The server has no credit links yet. It needs the latest Backend update.";
  return fallback;
}
