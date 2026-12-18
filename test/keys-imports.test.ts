/* eslint-disable @typescript-eslint/no-explicit-any -- test helper returns loosely typed JSON */
// Import keys and import runs: the shared logic, and the real handlers against the mock Backend.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createMock, MOCK_ADMIN_EMAIL, MOCK_ADMIN_PASSWORD, type Mock } from "../mock/mock";
import { isLive, keyEditError, keyState, progressOf, scopeAuditNote, scopeChange } from "@/lib/imports";
import { handleAdminProxy, handleLogin, loginByEmail, loginByIp } from "@/server/handlers";

describe("key state and import progress", () => {
  const now = Date.parse("2026-11-26T12:00:00Z");
  it("tells active, expired and revoked keys apart (revoked wins)", () => {
    expect(keyState({ revokedAt: null, expiresAt: "2026-11-27T00:00:00Z" }, now)).toBe("active");
    expect(keyState({ revokedAt: null, expiresAt: "2026-11-26T11:59:59Z" }, now)).toBe("expired");
    expect(keyState({ revokedAt: "2026-11-20T00:00:00Z", expiresAt: "2027-01-01T00:00:00Z" }, now)).toBe("revoked");
  });
  it("counts finished tracks, whatever their result, and never leaves 0..1", () => {
    expect(progressOf({ totalTracks: 10, created: 4, skippedDuplicate: 1, failed: 1 })).toBeCloseTo(0.6);
    expect(progressOf({ totalTracks: 0, created: 0, skippedDuplicate: 0, failed: 0 })).toBe(0);
    expect(progressOf({ totalTracks: 2, created: 3, skippedDuplicate: 0, failed: 0 })).toBe(1);
  });
  it("keeps refreshing only while a run can still change", () => {
    expect(["pending", "processing"].every((s) => isLive(s as never))).toBe(true);
    expect(["completed", "completed_with_errors", "failed", "cancelled"].some((s) => isLive(s as never))).toBe(false);
  });
});

const ORIGIN = "http://localhost:3100";
let mock: Mock;
interface Jar {
  cookie: string;
}
async function call(
  fn: (req: Request) => Promise<Response>,
  url: string,
  o: { method?: string; body?: unknown; jar?: Jar; csrf?: string } = {},
): Promise<{ res: Response; json: any; text: string }> {
  const headers: Record<string, string> = {};
  if (o.body !== undefined) headers["content-type"] = "application/json";
  if (o.jar?.cookie) headers.cookie = o.jar.cookie;
  if (o.csrf) headers["x-csrf-token"] = o.csrf;
  if ((o.method ?? "GET") !== "GET") headers.origin = ORIGIN;
  const res = await fn(new Request(`${ORIGIN}${url}`, { method: o.method ?? "GET", headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) }));
  if (o.jar) {
    for (const c of res.headers.getSetCookie()) {
      const [pair = ""] = c.split(";");
      o.jar.cookie = /Max-Age=0/i.test(c) ? "" : pair;
    }
  }
  const text = await res.text();
  return { res, json: text ? JSON.parse(text) : undefined, text };
}
const admin = (path: string[]) => (req: Request) => handleAdminProxy(req, path);
async function signIn() {
  const jar: Jar = { cookie: "" };
  const r = await call(handleLogin, "/api/auth/login", { method: "POST", body: { email: MOCK_ADMIN_EMAIL, password: MOCK_ADMIN_PASSWORD }, jar });
  return { jar, csrf: r.json.csrf as string };
}

beforeAll(async () => {
  mock = createMock();
  const port = await mock.listen(0);
  process.env.BACKEND_URL = `http://127.0.0.1:${port}`;
  process.env.SESSION_SECRET = "keys-secret-keys-secret-keys-secret-12";
  process.env.SITE_ORIGIN = ORIGIN;
  process.env.TRUST_PROXY = "false";
});
afterAll(async () => {
  await mock.close();
});
beforeEach(() => {
  loginByIp.reset("ip:?");
  loginByEmail.reset(`email:${MOCK_ADMIN_EMAIL}`);
});

describe("banners in two places", () => {
  it("allows one live banner per place, defaults to home, and lets a banner move", async () => {
    const s = await signIn();
    const post = (body: object) => call(admin(["banners"]), "/x", { method: "POST", body, ...s });
    const home = await post({ title: "Home news" });
    expect(home.res.status).toBe(201);
    expect(home.json.slot).toBe("home");
    expect((await post({ title: "Second home" })).json.error.code).toBe("slot_taken");
    const search = await post({ title: "Search promo", slot: "search" });
    expect(search.res.status).toBe(201);
    expect(search.json.slot).toBe("search");
    expect((await post({ title: "Second search", slot: "search" })).res.status).toBe(409);
    expect((await post({ title: "Bad", slot: "elsewhere" })).res.status).toBe(422);
    const hero = await call(admin(["home", "hero"]), "/x", { method: "PUT", body: { targetType: "release", targetId: "alb_000_0", imageId: "img_missing" }, ...s });
    expect(hero.res.status).toBe(422); // a picture that was never uploaded is refused

    const moved = await call(admin(["banners", search.json.id]), "/x", { method: "PATCH", body: { slot: "home", title: "Search promo" }, ...s });
    expect(moved.res.status).toBe(409); // home is taken
    const list = await call(admin(["banners"]), "/x", { jar: s.jar });
    expect(list.json.banners.map((b: any) => b.slot).sort()).toEqual(["home", "search"]);
    const view = await call(admin(["home"]), "/x", { jar: s.jar });
    expect(view.json.banner.title).toBe("Home news"); // Home shows only the Home banner
  });
});

describe("editing a key's scopes", () => {
  it("works out what an edit adds and removes, sorted", () => {
    expect(scopeChange(["import", "publish"], ["publish", "notify:send", "catalogue:read"])).toEqual({ added: ["catalogue:read", "notify:send"], removed: ["import"] });
    expect(scopeChange(["import"], ["import"])).toEqual({ added: [], removed: [] });
  });
  it("words the audit line and the server's refusals", () => {
    expect(scopeAuditNote({ added: ["notify:send"], removed: ["import"] })).toBe("Added: Send notifications and banners. Removed: Import songs");
    expect(scopeAuditNote({ added: [], removed: [] })).toBe("");
    expect(scopeAuditNote(undefined)).toBe("");
    expect(keyEditError("key_revoked", "x")).toContain("revoked");
    expect(keyEditError("validation_error", "unknown scope")).toBe("unknown scope");
  });

  it("changes the scopes of a live key, keeps its secret, audits it, and refuses bad edits", async () => {
    const s = await signIn();
    const made = await call(admin(["api-keys"]), "/x", { method: "POST", body: { name: "Manager", expiresInDays: 30, scopes: ["catalogue:read", "publish"] }, ...s });
    const path = admin(["api-keys", made.json.id]);
    const set = await call(path, "/x", { method: "PATCH", body: { scopes: ["catalogue:read", "notify:send", "users:moderate"] }, ...s });
    expect(set.res.status).toBe(200);
    expect(set.json.added).toEqual(["notify:send", "users:moderate"]);
    expect(set.json.removed).toEqual(["publish"]);
    expect(set.text).not.toContain(made.json.key);
    expect(set.json.key).toMatchObject({ id: made.json.id, name: "Manager", prefix: made.json.prefix });

    const delta = await call(path, "/x", { method: "PATCH", body: { add: ["metadata:write"], remove: ["users:moderate"] }, ...s });
    expect(delta.json.key.scopes.sort()).toEqual(["catalogue:read", "metadata:write", "notify:send"]);

    // nothing changes: 200, empty lists, and no audit entry
    const before = (await call(admin(["audit-log"]), "/x?action=apikey.scopes", { jar: s.jar })).json.entries.length;
    const same = await call(path, "/x", { method: "PATCH", body: { scopes: ["catalogue:read", "metadata:write", "notify:send"] }, ...s });
    expect(same.json).toMatchObject({ added: [], removed: [] });
    const log = await call(admin(["audit-log"]), "/x?action=apikey.scopes", { jar: s.jar });
    expect(log.json.entries).toHaveLength(before);
    expect(log.json.entries[0]).toMatchObject({ action: "apikey.scopes", targetLabel: "Manager" });
    expect(log.json.entries[0].details.added).toEqual(["metadata:write"]);

    for (const body of [{ scopes: [] }, { scopes: ["nope"] }, { scopes: ["destructive"] }, {}, { scopes: ["publish"], add: ["import"] }]) {
      expect((await call(path, "/x", { method: "PATCH", body, ...s })).res.status).toBe(422);
    }
    expect((await call(path, "/x", { method: "PATCH", body: { scopes: ["publish"] }, jar: s.jar })).res.status).toBe(403); // no CSRF token
    expect((await call(admin(["api-keys", "key_missing"]), "/x", { method: "PATCH", body: { scopes: ["publish"] }, ...s })).res.status).toBe(404);

    await call(path, "/x", { method: "DELETE", ...s });
    const revoked = await call(path, "/x", { method: "PATCH", body: { scopes: ["publish"] }, ...s });
    expect(revoked.res.status).toBe(409);
    expect(revoked.json.error.code).toBe("key_revoked");
  });
});

describe("import keys through the site", () => {
  it("shows a new key once, never in the list, and answers without caching", async () => {
    const s = await signIn();
    const made = await call(admin(["api-keys"]), "/api/admin/api-keys", { method: "POST", body: { name: "Loader", expiresInDays: 7 }, ...s });
    expect(made.res.status).toBe(201);
    expect(made.json.key).toMatch(/^blac_key_.{20,}/);
    expect(made.json.scopes).toEqual(["import"]);
    expect(made.res.headers.get("cache-control")).toBe("no-store");
    const list = await call(admin(["api-keys"]), "/api/admin/api-keys", { jar: s.jar });
    expect(list.text).not.toContain(made.json.key);
    const row = list.json.keys.find((k: any) => k.id === made.json.id);
    expect(row).toMatchObject({ name: "Loader", revokedAt: null, lastUsedAt: null, createdBy: MOCK_ADMIN_EMAIL });
    expect(row.key).toBeUndefined();
    expect(made.json.key.startsWith(row.prefix)).toBe(true);
    const log = await call(admin(["audit-log"]), "/api/admin/audit-log?action=apikey", { jar: s.jar });
    expect(log.text).not.toContain(made.json.key);
    expect(log.json.entries[0]).toMatchObject({ action: "apikey.create", targetLabel: "Loader" });
  });

  it("validates, needs the CSRF token, and revokes once", async () => {
    const s = await signIn();
    for (const body of [{ name: "" }, { name: "x".repeat(61) }, { name: "ok", expiresInDays: 0 }, { name: "ok", expiresInDays: 366 }]) {
      expect((await call(admin(["api-keys"]), "/x", { method: "POST", body, ...s })).res.status).toBe(422);
    }
    expect((await call(admin(["api-keys"]), "/x", { method: "POST", body: { name: "No token" }, jar: s.jar })).res.status).toBe(403);
    expect((await call(admin(["api-keys"]), "/x", { method: "POST", body: { name: "x" } })).res.status).toBe(401);
    const made = await call(admin(["api-keys"]), "/x", { method: "POST", body: { name: "Short lived" }, ...s });
    expect((await call(admin(["api-keys", made.json.id]), "/x", { method: "DELETE", jar: s.jar })).res.status).toBe(403); // no CSRF token
    expect((await call(admin(["api-keys", made.json.id]), "/x", { method: "DELETE", ...s })).res.status).toBe(204);
    expect((await call(admin(["api-keys", made.json.id]), "/x", { method: "DELETE", ...s })).res.status).toBe(404);
    const list = await call(admin(["api-keys"]), "/x", { jar: s.jar });
    expect(list.json.keys.find((k: any) => k.id === made.json.id).revokedAt).toBeTruthy();
  });
});

describe("import runs through the site", () => {
  it("lists runs without per-track results, shows one in full, and never includes upload links", async () => {
    const s = await signIn();
    const list = await call(admin(["imports"]), "/x", { jar: s.jar });
    expect(list.res.status).toBe(200);
    expect(list.json.imports.length).toBeGreaterThanOrEqual(4);
    expect(list.json.imports[0].results).toBeUndefined();
    const one = await call(admin(["imports", "imp_errors"]), "/x", { jar: s.jar });
    expect(one.json.status).toBe("completed_with_errors");
    expect(one.json.results.map((r: any) => r.status)).toEqual(["created", "failed", "skippedDuplicate"]);
    expect(one.json.errors[0]).toMatchObject({ title: "Other Song", code: "corrupt_audio" });
    expect(one.text + list.text).not.toMatch(/X-Amz|mock-storage|"upload"/);
  });

  it("cancels only a run that has not started, and records it", async () => {
    const s = await signIn();
    const busy = await call(admin(["imports", "imp_running"]), "/x", { method: "DELETE", ...s });
    expect(busy.res.status).toBe(409);
    expect(busy.json.error.code).toBe("not_pending");
    expect((await call(admin(["imports", "imp_waiting"]), "/x", { method: "DELETE", jar: s.jar })).res.status).toBe(403);
    expect((await call(admin(["imports", "imp_waiting"]), "/x", { method: "DELETE", ...s })).res.status).toBe(204);
    const after = await call(admin(["imports", "imp_waiting"]), "/x", { jar: s.jar });
    expect(after.json.status).toBe("cancelled");
    expect((await call(admin(["imports", "imp_nope"]), "/x", { jar: s.jar })).res.status).toBe(404);
    const log = await call(admin(["audit-log"]), "/api/admin/audit-log?targetType=import", { jar: s.jar });
    expect(log.json.entries.map((e: any) => e.action)).toContain("import.cancel");
  });
});
