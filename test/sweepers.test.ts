/* eslint-disable @typescript-eslint/no-explicit-any -- test helper returns loosely typed JSON */
// Sweepers: the page's wording and checks, and an upload and preview through the real handlers and the mock.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMock, MOCK_ADMIN_EMAIL, MOCK_ADMIN_PASSWORD, type Mock } from "../mock/mock";
import { handleAdminProxy, handleLogin, handleSweeperAudio, handleSweeperUpload } from "@/server/handlers";
import { everyProblem, fileProblem, summary, type Sweeper } from "@/lib/sweepers";

const ORIGIN = "http://localhost:3100";
const limits = { maxBytes: 1_945_600, maxDurationSec: 60, maxSweepers: 20, maxEverySongs: 100 };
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

const form = () => {
  const f = new FormData();
  f.append("file", new Blob([new Uint8Array([73, 68, 51, 4, 0, 255, 254, 0, 1])], { type: "audio/mpeg" }), "ident.mp3");
  f.append("name", "Station ident");
  return f;
};
const post = async (headers: Record<string, string>) => {
  const req = new Request(`${ORIGIN}/api/sweepers`, { method: "POST", headers: { origin: ORIGIN, cookie, ...headers }, body: form() });
  return handleSweeperUpload(req);
};

describe("sweepers", () => {
  it("uploads a form with the CSRF token, and refuses without it or without sign-in", async () => {
    expect((await post({})).status).toBe(403);
    expect((await post({ "x-csrf-token": csrf, cookie: "" })).status).toBe(401);
    const ok = await post({ "x-csrf-token": csrf });
    expect(ok.status).toBe(202);
    expect(((await ok.json()) as any).name).toBe("Station ident");
    const list = await handleAdminProxy(new Request(`${ORIGIN}/api/admin/sweepers`, { headers: { cookie } }), ["sweepers"]);
    expect(((await list.json()) as any).sweepers.map((s: Sweeper) => s.name)).toEqual(["Blac Music sweeper", "Station ident"]);
  });

  it("refuses anything that is not a form", async () => {
    const res = await handleSweeperUpload(new Request(`${ORIGIN}/api/sweepers`, { method: "POST", headers: { origin: ORIGIN, cookie, "x-csrf-token": csrf, "content-type": "application/json" }, body: "{}" }));
    expect(res.status).toBe(415);
  });

  it("plays a preview to signed-in admins only", async () => {
    const ok = await handleSweeperAudio(new Request(`${ORIGIN}/api/sweepers/swp_house/audio`, { headers: { cookie } }), "swp_house");
    expect([ok.status, ok.headers.get("content-type")]).toEqual([200, "audio/wav"]);
    expect((await handleSweeperAudio(new Request(`${ORIGIN}/api/sweepers/swp_house/audio`), "swp_house")).status).toBe(401);
    expect((await handleSweeperAudio(new Request(`${ORIGIN}/x`, { headers: { cookie } }), "../admin")).status).toBe(404);
  });

  it("says what listeners get, and checks the file and the number", () => {
    const s = (active: boolean) => ({ active, status: "ready" }) as Sweeper;
    expect(summary({ everySongs: 0, sweepers: [s(true)] }).on).toBe(false);
    expect(summary({ everySongs: 5, sweepers: [s(false)] }).text).toContain("no sweeper is switched on");
    expect(summary({ everySongs: 5, sweepers: [s(true), s(true)] }).text).toBe("A sweeper plays after every 5 songs, taking the 2 switched-on ones in turn.");
    expect(fileProblem({ size: 3_000_000, type: "audio/mpeg", name: "a.mp3" }, limits)).toContain("1.9 MB");
    expect([fileProblem({ size: 10, type: "", name: "a.MP3" }, limits), fileProblem({ size: 10, type: "image/png", name: "a.png" }, limits)]).toEqual(["", "Choose an audio file."]);
    expect([everyProblem("0", 100), everyProblem("101", 100) !== "", everyProblem("2.5", 100) !== ""]).toEqual(["", true, true]);
  });
});
