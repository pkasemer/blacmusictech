// Adding releases to one release: what can be added, and the state the result starts in.

import { describe, expect, it } from "vitest";
import { addable, baseVisibility } from "@/lib/combine";
import type { ReleaseRow } from "@/lib/types";

const row = (id: string, more: Partial<ReleaseRow> = {}) => ({ id, takenDown: false, trackCount: 1, ...more }) as ReleaseRow;

describe("adding to a release", () => {
  it("offers the other releases that have songs and were not taken down", () => {
    expect(addable([row("a"), row("b"), row("c", { trackCount: 0 }), row("d", { takenDown: true })], "a").map((r) => r.id)).toEqual(["b"]);
  });

  it("keeps the state of the release being added to", () => {
    expect([baseVisibility({ visibility: "public" }), baseVisibility({ visibility: "draft" }), baseVisibility({ visibility: "scheduled" })]).toEqual(["public", "draft", "draft"]);
  });
});
