// Ticking among an artist's releases: public ones can go into an album, and an album has limits.

import { describe, expect, it } from "vitest";
import { albumChoice, canSelect } from "@/lib/artistReleases";
import type { ReleaseRow } from "@/lib/types";

const row = (id: string, more: Partial<ReleaseRow> = {}) => ({ id, visibility: "public", takenDown: false, trackCount: 1, ...more }) as ReleaseRow;

describe("selecting an artist's releases", () => {
  it("lets public releases and drafts with songs be ticked", () => {
    expect([canSelect(row("a")), canSelect(row("b", { visibility: "draft" })), canSelect(row("c", { takenDown: true })), canSelect(row("d", { visibility: "draft", trackCount: 0 }))]).toEqual([true, true, false, false]);
  });

  it("makes an album from two to fifty of them", () => {
    expect(albumChoice([row("a")]).ready).toBe(false);
    expect(albumChoice([row("a"), row("b")])).toEqual({ ids: ["a", "b"], ready: true, hint: "" });
    const many = Array.from({ length: 53 }, (_, i) => row(String(i)));
    expect(albumChoice(many)).toMatchObject({ ready: false, hint: "An album takes at most 50 releases: untick 3." });
  });
});
