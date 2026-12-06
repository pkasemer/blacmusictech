// Android or iPhone: the join phone is shown only when the server has it, never worked out from phones seen.
import { describe, expect, it } from "vitest";
import { platformLabel, seenOn, sourceLabel } from "@/lib/platform";

describe("phone type", () => {
  it("names the platforms and says Unknown when nothing was recorded", () => {
    expect([platformLabel("ios"), platformLabel("android"), platformLabel(null), platformLabel(undefined)]).toEqual(["iPhone", "Android", "Unknown", "Unknown"]);
    expect([seenOn(["android", "ios"]), seenOn([]), seenOn(undefined)]).toEqual(["Android, iPhone", "", ""]);
    expect(sourceLabel("notifications")).toBe("Registered for notifications");
  });
});
