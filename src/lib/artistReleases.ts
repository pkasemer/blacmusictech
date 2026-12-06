// Selecting among all of an artist's releases, to publish them or to make them into an album.

import { api, qs } from "./api";
import { whyNotSelectable } from "./bulk";
import { combinable } from "./combine";
import type { ReleaseList, ReleaseRow } from "./types";

/** the Backend's limit for one album */
export const MAX_COMBINE = 50;
const PAGE = 100;
const MOST = 1000;

/** Every release matching the filter, however many pages that is. */
export async function everyRelease(filter: Record<string, string>, signal?: AbortSignal): Promise<ReleaseRow[]> {
  const rows: ReleaseRow[] = [];
  for (let offset = 0; offset < MOST; offset += PAGE) {
    const page = await api<ReleaseList>(`/releases${qs({ ...filter, limit: PAGE, offset })}`, { signal });
    rows.push(...page.releases);
    if (page.releases.length < PAGE || rows.length >= page.total) break;
  }
  return rows;
}

/** Worth ticking when it can be published or put into an album: public releases can still go into an album. */
export const canSelect = (r: ReleaseRow) => combinable(r) || !whyNotSelectable(r);

/** Which of the ticked releases would form an album, and what stands in the way. */
export function albumChoice(chosen: ReleaseRow[]): { ids: string[]; ready: boolean; hint: string } {
  const ids = chosen.filter(combinable).map((r) => r.id);
  if (ids.length > MAX_COMBINE) return { ids, ready: false, hint: `An album takes at most ${MAX_COMBINE} releases: untick ${ids.length - MAX_COMBINE}.` };
  if (ids.length < 2) return { ids, ready: false, hint: "Tick at least two to make an album." };
  return { ids, ready: true, hint: "" };
}
