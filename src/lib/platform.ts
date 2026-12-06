// Android or iPhone. "Joined with" is only what the app said when the account was made; the devices an account has
// been seen on since are a different fact and are never shown as how it joined.

export type Platform = "ios" | "android";

export interface Device {
  platform: Platform;
  /** "app": the app said so while signed in; "notifications": a phone registered for notifications */
  source: "app" | "notifications";
  deviceName: string;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
}

export const platformLabel = (p: Platform | null | undefined) => (p === "ios" ? "iPhone" : p === "android" ? "Android" : "Unknown");

export const seenOn = (list: Platform[] | undefined) => (list ?? []).map(platformLabel).join(", ");

export const sourceLabel = (s: Device["source"]) => (s === "notifications" ? "Registered for notifications" : "Used the app");
