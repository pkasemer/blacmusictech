// The admin player's queue: what plays after a song. Like the app, it follows a song with songs chosen from it
// ("autoplay"), and can start a mix from the song that is playing. The choosing is the Backend's (POST /v1/mixes).

export interface PlayTrack {
  id: string;
  title: string;
  artist?: string;
}

/** What the Backend sends for a suggested song: only these are used. */
export interface MixSong {
  id?: string;
  title: string;
  artistName?: string;
}

export interface Queue {
  list: PlayTrack[];
  /** the song that is playing */
  index: number;
}

/** How far into the last song the player looks for more: a song passed over early costs no request. Like the app. */
export const AUTOPLAY_AFTER = 0.3;
/** The Backend takes at most 200 songs to leave out. */
export const MAX_EXCLUDED = 200;
export const MIX_SIZE = 20;

export const autoplayDue = (now: number, total: number, ended: boolean) => ended || (total > 0 && now >= total * AUTOPLAY_AFTER);

/** The songs of an answer that can be played and are not in the queue already. */
export function fresh(songs: MixSong[], queue: PlayTrack[]): PlayTrack[] {
  const seen = new Set(queue.map((t) => t.id));
  const out: PlayTrack[] = [];
  for (const s of songs) {
    if (!s.id || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push({ id: s.id, title: s.title, artist: s.artistName });
  }
  return out;
}

/** Songs not to be chosen again: the newest ones, if there are more than the Backend takes. */
export const excluded = (queue: PlayTrack[]): string[] => queue.slice(-MAX_EXCLUDED).map((t) => t.id);

/** A mix started from the song that is playing: what was played stays, what was coming is replaced. */
export function withMix(q: Queue, songs: PlayTrack[]): Queue {
  return { list: [...q.list.slice(0, q.index + 1), ...songs], index: q.index };
}

export const hasNext = (q: Queue) => q.index + 1 < q.list.length;

/** Previous: the start of the song, unless it has only just begun and there is one before it. */
export const previousIndex = (q: Queue, now: number) => (now > 3 || q.index === 0 ? q.index : q.index - 1);
