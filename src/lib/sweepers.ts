// Sweepers: short Blac Music audio the app plays between songs, taking the switched-on ones in turn.

export interface Sweeper {
  id: string;
  name: string;
  status: "processing" | "ready" | "failed";
  error?: string;
  active: boolean;
  url: string | null;
  durationMs: number;
  loudnessLufs: number | null;
  sizeBytes: number;
  createdAt: string;
}

export interface SweeperLimits {
  maxBytes: number;
  maxDurationSec: number;
  maxSweepers: number;
  maxEverySongs: number;
}

export interface SweeperList {
  everySongs: number;
  limits: SweeperLimits;
  /** oldest first, which is also the play order */
  sweepers: Sweeper[];
}

export const MAX_NAME = 80;

export const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** What listeners get with these settings. */
export function summary(d: Pick<SweeperList, "everySongs" | "sweepers">): { on: boolean; text: string } {
  const playing = d.sweepers.filter((s) => s.active && s.status === "ready").length;
  if (d.everySongs === 0) return { on: false, text: "Off: the app plays no sweepers while this is 0." };
  if (playing === 0) return { on: false, text: "Off: no sweeper is switched on." };
  const songs = d.everySongs === 1 ? "every song" : `every ${d.everySongs} songs`;
  return { on: true, text: playing === 1 ? `A sweeper plays after ${songs}.` : `A sweeper plays after ${songs}, taking the ${playing} switched-on ones in turn.` };
}

/** Why a chosen file cannot be uploaded, or "". */
export function fileProblem(file: { size: number; type: string; name: string }, limits: SweeperLimits): string {
  if (file.size === 0) return "That file is empty.";
  if (file.size > limits.maxBytes) return `That file is ${mb(file.size)}. The most is ${mb(limits.maxBytes)}: save it as a smaller MP3.`;
  if (!file.type.startsWith("audio/") && !/\.(mp3|m4a|aac|wav|flac|ogg|opus|aiff?|webm)$/i.test(file.name)) return "Choose an audio file.";
  return "";
}

/** "" when `typed` is a whole number the server accepts. */
export function everyProblem(typed: string, max: number): string {
  return /^\d{1,3}$/.test(typed) && Number(typed) <= max ? "" : `Enter a whole number from 0 to ${max}.`;
}

export function sweeperError(code: string, fallback: string): string {
  if (code === "file_too_large" || code === "too_large") return "That file is too large. Save it as a smaller MP3.";
  if (code === "too_many") return "There are already as many sweepers as allowed. Delete one first.";
  if (code === "not_ready") return "This sweeper is not ready yet, so it cannot be switched on.";
  if (code === "not_found") return "That sweeper no longer exists. The list has been reloaded.";
  if (code === "not_available") return "The server cannot manage sweepers yet. It needs the latest Backend update.";
  return fallback;
}
