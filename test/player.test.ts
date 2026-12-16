import { describe, expect, it } from "vitest";
import { autoplayDue, excluded, fresh, hasNext, MAX_EXCLUDED, previousIndex, withMix, type PlayTrack } from "@/lib/player";

const t = (id: string): PlayTrack => ({ id, title: id });

describe("the player's queue", () => {
  it("autoplay looks 30% into the last song, or when it ends", () => {
    expect(autoplayDue(29, 100, false)).toBe(false);
    expect(autoplayDue(30, 100, false)).toBe(true);
    expect(autoplayDue(0, 0, false)).toBe(false);
    expect(autoplayDue(0, 0, true)).toBe(true);
  });

  it("keeps only playable songs that are new to the queue", () => {
    const got = fresh([{ id: "a", title: "A", artistName: "X" }, { title: "no id" }, { id: "b", title: "B" }, { id: "a", title: "again" }, { id: "c", title: "C" }], [t("b")]);
    expect(got).toEqual([{ id: "a", title: "A", artist: "X" }, { id: "c", title: "C", artist: undefined }]);
  });

  it("leaves out at most the newest 200 songs", () => {
    const list = Array.from({ length: MAX_EXCLUDED + 30 }, (_, i) => t(`t${i}`));
    const out = excluded(list);
    expect(out).toHaveLength(MAX_EXCLUDED);
    expect(out[out.length - 1]).toBe(`t${MAX_EXCLUDED + 29}`);
  });

  it("a mix replaces what was coming and keeps what was played", () => {
    const q = { list: [t("a"), t("b"), t("c"), t("d")], index: 1 };
    const m = withMix(q, [t("x"), t("y")]);
    expect(m.list.map((s) => s.id)).toEqual(["a", "b", "x", "y"]);
    expect(m.index).toBe(1);
    expect(hasNext(m)).toBe(true);
    expect(hasNext({ list: [t("a")], index: 0 })).toBe(false);
  });

  it("previous restarts a song that is under way, else goes back", () => {
    const q = { list: [t("a"), t("b")], index: 1 };
    expect(previousIndex(q, 2)).toBe(0);
    expect(previousIndex(q, 4)).toBe(1);
    expect(previousIndex({ ...q, index: 0 }, 1)).toBe(0);
  });
});
