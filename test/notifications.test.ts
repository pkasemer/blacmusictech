/* eslint-disable @typescript-eslint/no-explicit-any -- test helper returns loosely typed JSON */
// Push notifications: the form rules, and composing, scheduling, listing and cancelling through the real proxy and the mock.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMock, MOCK_ADMIN_EMAIL, MOCK_ADMIN_PASSWORD, type Mock } from "../mock/mock";
import { handleAdminProxy, handleLogin } from "@/server/handlers";
import { audienceLabel, countsText, formProblem, idFromPaste, imageProblem, opensLabel, pickItems, pickPath, whenProblem } from "@/lib/notifications";

const ORIGIN = "http://localhost:3100";
let mock: Mock;
let cookie = "";
let csrf = "";

beforeAll(async () => {
  mock = createMock();
  const port = await mock.listen(0);
  process.env.BACKEND_URL = `http://127.0.0.1:${port}`;
  process.env.SITE_ORIGIN = ORIGIN;
  process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123";
  const res = await handleLogin(new Request(`${ORIGIN}/api/auth/login`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ email: MOCK_ADMIN_EMAIL, password: MOCK_ADMIN_PASSWORD }) }));
  cookie = res.headers.getSetCookie()[0]!.split(";")[0]!;
  csrf = ((await res.json()) as any).csrf;
});
afterAll(async () => {
  await mock.close();
});

const call = (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) =>
  handleAdminProxy(new Request(`${ORIGIN}/api/admin/${path}`, { method, headers: { origin: ORIGIN, cookie, "x-csrf-token": csrf, ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }), path.split("?")[0]!.split("/"));

describe("notifications", () => {
  const minutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();

  it("sends now, schedules, lists scheduled ones first, and cancels", async () => {
    const sent = (await (await call("notifications", "POST", { title: "  Hello  ", body: "New songs", audience: { platform: "android" } })).json()) as any;
    expect([sent.status, sent.title, sent.devices, sent.users, sent.counts.sent]).toEqual(["sent", "Hello", 3, 3, 3]);

    const later = await call("notifications", "POST", { title: "Later", body: "See you", type: "artist", id: "art_1", sendAt: minutes(120), audience: { language: "lug" } });
    expect(later.status).toBe(201);
    const scheduled = (await later.json()) as any;
    expect([scheduled.status, scheduled.devices, scheduled.type, scheduled.linkId]).toEqual(["scheduled", 0, "artist", "art_1"]);

    const list = (await (await call("notifications")).json()) as any;
    expect([list.total, list.counts, list.notifications.map((n: any) => n.title)]).toEqual([2, { scheduled: 1, sent: 1, cancelled: 0 }, ["Later", "Hello"]]);
    expect(((await (await call("notifications?status=sent")).json()) as any).notifications).toHaveLength(1);

    const size = (await (await call("notifications/audience?language=lug")).json()) as any;
    expect(size).toEqual({ users: 2, devices: 3 });

    const cancelled = (await (await call(`notifications/${scheduled.id}/cancel`, "POST")).json()) as any;
    expect([cancelled.status, !!cancelled.cancelledBy]).toEqual(["cancelled", true]);
    const again = await call(`notifications/${scheduled.id}/cancel`, "POST");
    expect([again.status, ((await again.json()) as any).error.code]).toEqual([409, "not_scheduled"]);
    expect((await call(`notifications/${sent.id}/cancel`, "POST")).status).toBe(409);
    expect((await call("notifications/nope/cancel", "POST")).status).toBe(404);
    expect((await call(`notifications/${scheduled.id}/cancel`, "POST", undefined, { "x-csrf-token": "wrong" })).status).toBe(403);

    const log = (await (await call("audit-log?action=notification")).json()) as any;
    expect(log.entries.map((e: any) => e.action).sort()).toEqual(["notification.cancel", "notification.schedule", "notification.send"]);
  });

  it("refuses what the server would refuse", async () => {
    for (const bad of [{ title: "", body: "x" }, { title: "x", body: "" }, { title: "x", body: "y", type: "track" }, { title: "x", body: "y", sendAt: minutes(0) }, { title: "x", body: "y", audience: { platform: "nokia" } }, { title: "x", body: "y", imageId: "img_0123456789abcdef0123456789abcdef" }]) {
      expect((await call("notifications", "POST", bad)).status).toBe(422);
    }
    expect((await call("notifications?status=draft")).status).toBe(422);
  });

  it("offers the artwork of what a tap opens, and sends without it when there is none", async () => {
    expect(await (await call("notifications/artwork?type=album&id=nope")).json()).toEqual({ imageUrl: "" });
    const made = (await (await call("notifications", "POST", { title: "Art", body: "Work", type: "artist", id: "art_1", useArtwork: true })).json()) as any;
    expect(typeof made.imageUrl).toBe("string");
  });

  it("checks the form before it is sent", () => {
    const ok = { title: "Hi", body: "There", opens: "" as const, linkId: "" };
    expect(formProblem(ok)).toBe("");
    expect(formProblem({ ...ok, title: "  " })).toMatch(/title/);
    expect(formProblem({ ...ok, title: "x".repeat(81) })).toMatch(/at most 80/);
    expect(formProblem({ ...ok, body: "" })).toMatch(/message/);
    expect(formProblem({ ...ok, body: "x".repeat(301) })).toMatch(/at most 300/);
    expect(formProblem({ ...ok, opens: "artist" })).toMatch(/Choose what/);
    expect(formProblem({ ...ok, opens: "artist", linkId: "art_1" })).toBe("");
  });

  it("accepts only ordinary pictures up to 10 MB", () => {
    expect(imageProblem({ type: "image/png", size: 5000 })).toBe("");
    expect([imageProblem({ type: "image/gif", size: 5 }), imageProblem({ type: "image/jpeg", size: 0 }), imageProblem({ type: "image/jpeg", size: 11 * 1024 * 1024 })].map((p) => p !== "")).toEqual([true, true, true]);
  });

  it("asks only for what the app can open, and lists only that", () => {
    expect(pickPath("album", "ab c")).toBe("/releases?q=ab%20c&visibility=public&takenDown=false&limit=10");
    expect(pickPath("artist", "")).toBe("/artists?q=&status=active&limit=10");
    expect([pickPath("track", ""), pickPath("track", "a"), pickPath("track", "ab")]).toEqual([null, null, "/api/search?q=ab&limit=10"]);
    const release = (id: string, visibility: string, takenDown = false) => ({ id, title: `T ${id}`, artistName: "A", visibility, takenDown, kind: "ep" });
    expect(pickItems("album", { releases: [release("r1", "public"), release("r2", "draft"), release("r3", "public", true)] })).toEqual([{ id: "r1", label: "T r1", sub: "A · ep" }]);
    expect(pickItems("artist", { artists: [{ id: "a1", name: "One", banned: false, releaseCount: 1 }, { id: "a2", name: "Two", banned: true, releaseCount: 3 }] })).toEqual([{ id: "a1", label: "One", sub: "1 release" }]);
    expect(pickItems("playlist", { playlists: [{ id: "p1", name: "Pub", isPublic: true, trackCount: 2 }, { id: "p2", name: "Priv", isPublic: false, trackCount: 9 }] }).map((i) => i.id)).toEqual(["p1"]);
    expect(pickItems("track", { tracks: [{ id: "t1", title: "Song", artistName: "Artist", albumTitle: "Album" }, { title: "No id" }] })).toEqual([{ id: "t1", label: "Song", sub: "Artist · Album" }]);
    expect(pickItems("track", undefined)).toEqual([]);
  });

  it("checks the time against the clock it is given", () => {
    const now = Date.parse("2026-12-20T10:00:00Z");
    // what a datetime-local box holds: the clock on the wall, in the browser's own time zone
    const local = (ms: number) => {
      const d = new Date(ms);
      const p = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
    };
    expect(whenProblem("", now)).toMatch(/Choose/);
    expect(whenProblem("nonsense", now)).toMatch(/Choose/);
    expect(whenProblem(local(now + 60_000), now)).toMatch(/2 minutes/);
    expect(whenProblem(local(now + 3_600_000), now)).toBe("");
    expect(whenProblem(local(now + 400 * 86_400_000), now)).toMatch(/year/);
  });

  it("reads an id from what was pasted, and describes audiences and counts", () => {
    expect([idFromPaste(" art_1 "), idFromPaste("https://admin.example.com/artists/art_9?tab=x"), idFromPaste("/releases/alb_2/"), idFromPaste("http://x.test")]).toEqual(["art_1", "art_9", "alb_2", ""]);
    expect([audienceLabel({}), audienceLabel({ platform: "ios", language: "lug", discoveryMode: "explore_more" }, "Luganda")]).toEqual(["Everyone with the app", "iPhone and iPad, Luganda listeners, likes to explore"]);
    expect([opensLabel("", ""), opensLabel("album", "alb_1"), opensLabel("track", "trk_1")]).toEqual(["Only opens the app", "Opens the release alb_1", "Opens the song trk_1"]);
    expect(countsText({ queued: 2, sent: 5, failed: 1, invalidToken: 3 }, 11)).toBe("11 devices · 5 sent · 2 queued · 1 failed · 3 without a valid token");
    expect(countsText({ queued: 0, sent: 1, failed: 0, invalidToken: 0 }, 1)).toBe("1 device · 1 sent");
    expect(countsText({ queued: 0, sent: 0, failed: 0, invalidToken: 0 }, 0)).toBe("No devices");
  });
});
