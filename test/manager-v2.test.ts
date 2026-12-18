// Moderation reports, Home control and rights: the rules the screens rely on.

import { describe, expect, it } from "vitest";
import { rightsProblem } from "@/components/RightsCard";
import { bySlot, homeError, placeLabel, slotProblem, toInstant, toLocalBox, type Pin } from "@/lib/home";
import { effectLine, noteProblem, reportError, targetHref } from "@/lib/reports";

const pin = (id: string, slot: string, position: number): Pin => ({ id, slot, position, expiresAt: null, target: { targetType: "release", targetId: "alb_1", title: id } });

describe("reports", () => {
  it("needs a note of 3 to 500 characters", () => {
    expect(noteProblem("  ")).not.toBe("");
    expect(noteProblem("ok")).not.toBe("");
    expect(noteProblem("fine")).toBe("");
    expect(noteProblem("x".repeat(501))).not.toBe("");
  });

  it("opens only things that have a page and an id that is safe to put in an address", () => {
    expect(targetHref({ targetType: "release", targetId: "alb_1" })).toBe("/releases/alb_1");
    expect(targetHref({ targetType: "user", targetId: "u-1" })).toBe("/users/u-1");
    expect(targetHref({ targetType: "track", targetId: "trk_1" })).toBeNull();
    expect(targetHref({ targetType: "release", targetId: "../x" })).toBeNull();
  });

  it("says what an action will do and explains the server's refusals", () => {
    expect(effectLine({ action: "takedown", releases: ["a", "b"] })).toContain("2 releases");
    expect(effectLine({ action: "dismiss" })).toContain("closed");
    expect(reportError("not_open", "x")).toContain("already resolved");
    expect(reportError("other", "kept")).toBe("kept");
  });
});

describe("home control", () => {
  it("accepts slots of 2 to 40 lower-case letters, digits and underscores starting with a letter", () => {
    expect(slotProblem("new_this_week")).toBe("");
    for (const bad of ["a", "1abc", "New", "has space", "x".repeat(41)]) expect(slotProblem(bad)).not.toBe("");
  });

  it("groups pins by slot in the order listeners see them", () => {
    const grouped = bySlot([pin("b", "z_slot", 2), pin("a", "z_slot", 1), pin("c", "a_slot", 5)]);
    expect(grouped.map(([s]) => s)).toEqual(["a_slot", "z_slot"]);
    expect(grouped[1]![1].map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("converts between the date box and an instant", () => {
    expect(toInstant("")).toBeUndefined();
    const iso = toInstant("2026-12-20T10:30")!;
    expect(toLocalBox(iso)).toBe("2026-12-20T10:30");
    expect(toLocalBox(null)).toBe("");
  });
});

describe("banner places", () => {
  it("names the place, treating anything but search as Home", () => {
    expect(placeLabel("search")).toBe("Search");
    expect(placeLabel("home")).toBe("Home");
    expect(placeLabel(undefined)).toBe("Home");
  });
  it("explains a taken place in the person's words", () => {
    expect(homeError("slot_taken", "x")).toContain("place");
  });
});

describe("rights form", () => {
  it("confirming needs a basis and who confirmed it", () => {
    expect(rightsProblem({ status: "confirmed", basis: "", by: "Hafiz", evidence: "" })).not.toBe("");
    expect(rightsProblem({ status: "confirmed", basis: "licence", by: "Hafiz", evidence: "" })).toBe("");
    expect(rightsProblem({ status: "pending", basis: "", by: "", evidence: "" })).toBe("");
  });

  it("accepts only http(s) evidence links", () => {
    expect(rightsProblem({ status: "pending", basis: "", by: "", evidence: "javascript:alert(1)" })).not.toBe("");
    expect(rightsProblem({ status: "pending", basis: "", by: "", evidence: "https://example.com/a.pdf" })).toBe("");
  });
});
