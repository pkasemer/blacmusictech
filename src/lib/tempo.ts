// A song's tempo: estimated by the server from the audio, or set by the team where the estimate is wrong.

import { fmtDateTime } from "@/lib/format";

export interface Tempo {
  /** The speed the song counts as having; null when none is known well enough. */
  bpm: number | null;
  status: "waiting" | "clear" | "unclear" | "none" | "set";
  estimate: number | null;
  confidence: number | null;
  setBy: { id: string; email: string } | null;
  setAt: string | null;
}

export const MIN_BPM = 30;
export const MAX_BPM = 300;

/** What the card says about where things stand. */
export function describeTempo(t: Tempo): string {
  switch (t.status) {
    case "waiting":
      return "Not measured yet. The server measures it from the audio, new songs first.";
    case "clear":
      return "Estimated from the audio.";
    case "unclear":
      return `The beat is not clear enough to use. The rough estimate is ${t.estimate} BPM.`;
    case "none":
      return "No beat could be measured in this audio.";
    case "set":
      return `Set by ${t.setBy?.email ?? "the team"}${t.setAt ? ` on ${fmtDateTime(t.setAt)}` : ""}.${t.estimate === null ? "" : ` The estimate from the audio was ${t.estimate} BPM.`}`;
  }
}

/** The number typed, to one decimal, or undefined when it is not a tempo. */
export function parseBpm(text: string): number | undefined {
  const v = Number(text.trim().replace(",", "."));
  if (!text.trim() || !Number.isFinite(v)) return undefined;
  const bpm = Math.round(v * 10) / 10;
  return bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : undefined;
}

/** Half and double of a speed, which is how an estimate is most often wrong; only those that are still a tempo. */
export function otherCounts(bpm: number | null): { label: string; bpm: number }[] {
  if (bpm === null) return [];
  return [
    { label: "Half", bpm: Math.round(bpm * 5) / 10 },
    { label: "Double", bpm: Math.round(bpm * 20) / 10 },
  ].filter((c) => c.bpm >= MIN_BPM && c.bpm <= MAX_BPM);
}
