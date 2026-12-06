// A song's tempo: how it is worded and how what is typed is read.

import { describe, expect, it } from "vitest";
import { coverage, gaps, reasonLabel, type Readiness } from "@/lib/recommendations";
import { describeTempo, otherCounts, parseBpm, type Tempo } from "@/lib/tempo";

const tempo = (over: Partial<Tempo> = {}): Tempo => ({ bpm: 104.2, status: "clear", estimate: 104.2, confidence: 0.9, setBy: null, setAt: null, ...over });
const songs: Readiness["songs"] = { playable: 10, withGenre: 10, withVerifiedLanguage: 10, withVerifiedRegion: 10, withVerifiedCulture: 10, withVerifiedSound: 10 };

describe("tempo", () => {
  it("says where a song's tempo comes from", () => {
    expect(describeTempo(tempo())).toBe("Estimated from the audio.");
    expect(describeTempo(tempo({ status: "unclear", bpm: null, estimate: 91 }))).toContain("rough estimate is 91 BPM");
    expect(describeTempo(tempo({ status: "set", bpm: 86, setBy: { id: "u", email: "team@blac.test" } }))).toBe("Set by team@blac.test. The estimate from the audio was 104.2 BPM.");
    expect(describeTempo(tempo({ status: "set", bpm: 86, estimate: null }))).toBe("Set by the team.");
  });

  it("reads only what is a tempo", () => {
    expect([parseBpm("104"), parseBpm(" 85,75 "), parseBpm("30"), parseBpm("300")]).toEqual([104, 85.8, 30, 300]);
    expect([parseBpm(""), parseBpm("fast"), parseBpm("29"), parseBpm("301")]).toEqual([undefined, undefined, undefined, undefined]);
  });

  it("offers half and double where they are still a tempo", () => {
    expect(otherCounts(170.4)).toEqual([{ label: "Half", bpm: 85.2 }]);
    expect(otherCounts(85.2)).toEqual([{ label: "Half", bpm: 42.6 }, { label: "Double", bpm: 170.4 }]);
    expect(otherCounts(null)).toEqual([]);
  });

  it("shows how many songs have one, only for a server that measures it", () => {
    expect(coverage(songs).map((c) => c.id)).not.toContain("tempo");
    expect(coverage({ ...songs, withTempo: 4 }).at(-1)).toMatchObject({ id: "tempo", count: 4, total: 10 });
    expect(gaps({ ...songs, withTempo: 4, waitingForTempo: 1 })).toEqual(["1 song is still waiting for the server to measure its tempo."]);
    expect([reasonLabel("similar_tempo"), reasonLabel("tempo_you_play")]).toEqual(["Tempo like the start", "Tempo they play"]);
  });
});
