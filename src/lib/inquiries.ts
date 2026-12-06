// Enquiries and job applications sent through the website. Everything in them was typed by strangers: show it as
// plain text, and only turn the email, phone and an http(s) work link into links.

export type InquiryStatus = "new" | "open" | "closed";

export interface InquiryRow {
  id: string;
  topic: string;
  topicLabel: string;
  name: string;
  email: string;
  excerpt: string;
  status: InquiryStatus;
  createdAt: string;
  /** the account it came from, "" for a website message. Absent on a server without it. */
  userId?: string;
}

export interface InquiryList {
  inquiries: InquiryRow[];
  total: number;
  counts: Record<InquiryStatus, number>;
  topics: { id: string; label: string }[];
}

export interface Inquiry extends InquiryRow {
  phone: string;
  link: string;
  message: string;
  note: string;
  handledBy: string;
  updatedAt: string;
}

export const MAX_NOTE = 2000;
export const STATUS_LABEL: Record<InquiryStatus, string> = { new: "New", open: "Open", closed: "Closed" };
export const STATUS_TONE = { new: "amber", open: "blue", closed: "gray" } as const;

/** Tells the sidebar to count again, right after a change. */
export const INQUIRIES_CHANGED = "blac:inquiries-changed";

export const isApplication = (topic: string) => topic.startsWith("career_");
export const isAppeal = (topic: string) => topic === "ban_appeal";

/** The user page a message can be linked to, if it came from an account. */
export const userHref = (userId: string | undefined) => (userId && /^[\w-]+$/.test(userId) ? `/users/${userId}` : null);

/** The work link, only if it is an ordinary web address. */
export function webLink(link: string): string | null {
  try {
    const u = new URL(link.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** A "reply by email" link. The address is encoded so it cannot add recipients or other headers. */
export function replyLink(email: string, topicLabel: string): string {
  return `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}?subject=${encodeURIComponent(`Re: your message to Blac Music (${topicLabel})`)}`;
}

export function phoneLink(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  return /^\+?\d{5,20}$/.test(digits) ? `tel:${digits}` : null;
}

export function inquiryError(code: string, fallback: string): string {
  if (code === "not_found") return "This message no longer exists. Someone may have deleted it.";
  if (code === "not_available") return "The server cannot show enquiries yet. It needs the latest Backend update.";
  return fallback;
}
