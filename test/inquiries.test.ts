/* eslint-disable @typescript-eslint/no-explicit-any -- test helper returns loosely typed JSON */
// Website enquiries and job applications: safe links, and listing, handling and deleting through the real proxy and the mock.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMock, MOCK_ADMIN_EMAIL, MOCK_ADMIN_PASSWORD, type Mock } from "../mock/mock";
import { handleAdminProxy, handleLogin } from "@/server/handlers";
import { phoneLink, replyLink, userHref, webLink } from "@/lib/inquiries";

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

describe("enquiries", () => {
  it("lists, filters, handles and deletes", async () => {
    const all = (await (await call("inquiries?status=new")).json()) as any;
    expect([all.total, all.counts.new, all.counts.closed]).toEqual([2, 2, 2]);
    const appeal = (await (await call("inquiries?topic=ban_appeal")).json()) as any;
    expect(userHref(appeal.inquiries[0].userId)).toBe("/users/usr_listener");
    expect([userHref(""), userHref(undefined), userHref("../x")]).toEqual([null, null, null]);
    expect(((await (await call("inquiries?topic=career_audio_engineer")).json()) as any).inquiries.map((x: any) => x.id)).toEqual(["inq_job"]);
    const done = (await (await call("inquiries/inq_job", "PATCH", { status: "open", note: "Call on Monday" })).json()) as any;
    expect([done.status, done.note, !!done.handledBy]).toEqual(["open", "Call on Monday", true]);
    expect((await call("inquiries/inq_job", "DELETE", undefined, { "x-csrf-token": "wrong" })).status).toBe(403);
    expect((await call("inquiries/inq_job", "DELETE")).status).toBe(204);
    expect((await call("inquiries/inq_job")).status).toBe(404);
  });

  it("only links to ordinary web addresses, phone numbers and one email address", () => {
    expect(webLink("https://example.com/a")).toBe("https://example.com/a");
    expect(["javascript:alert(1)", "data:text/html,x", "example.com", ""].map(webLink)).toEqual([null, null, null, null]);
    expect(replyLink("a@b.com?bcc=x@y.com", "General").startsWith("mailto:a@b.com%3Fbcc%3Dx@y.com?subject=")).toBe(true);
    expect([phoneLink("+256 700 123456"), phoneLink("call me")]).toEqual(["tel:+256700123456", null]);
  });
});
