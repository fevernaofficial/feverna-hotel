import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startSite } from "./support/site.mjs";

let site;
before(async () => { site = await startSite(); });
after(async () => { await site?.close(); });

const publicRoutes = ["/", "/library", "/skyline-lounge", "/blue-hour", "/solarium", "/the-loft", "/about", "/contact", "/guest"];
const deferredRoutes = [
  "/gift", "/caretaker", "/desk", "/hallway0", "/hallway1", "/hallway2", "/elevator",
  "/boiler", "/chapel", "/courtyard", "/ballroom", "/the-ache/101", "/lost-and-found", "/lost-and-found/enter",
];
const formRoutes = ["/api/contact", "/api/guest-register"];
const get = (path, options) => fetch(site.origin + path, options);

function post(path, body, headers = {}, ip = "192.0.2.1") {
  return get(path, {
    method: "POST", body, duplex: "half",
    headers: { Origin: site.origin, "X-Forwarded-For": ip, ...headers },
  });
}

function form(fields = {}) {
  const formData = new FormData();
  for (const [key, value] of Object.entries({
    ts: String(Date.now() - 3_000), email: "visitor@example.invalid", message: "Local regression test <note>.", ...fields,
  })) formData.set(key, value);
  return formData;
}

test("public routes, deferred redirects, metadata, and genuine 404", async () => {
  for (const path of publicRoutes) assert.equal((await get(path)).status, 200, path);
  for (const path of deferredRoutes) {
    const response = await get(path, { redirect: "manual" });
    assert.equal(response.status, 307, path);
    assert.equal(new URL(response.headers.get("location"), site.origin).pathname, "/", path);
  }
  const missing = await get("/regression-test-missing-page");
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /Sealed Door/);
  assert.match(await (await get("/guest")).text(), /noindex, follow/);
  const sitemap = await (await get("/sitemap.xml")).text();
  assert.doesNotMatch(sitemap, /<lastmod>|\/guest<\/loc>/);
  assert.equal((await get("/robots.txt")).status, 200);
});

test("production headers cover public pages, errors, and form responses", async () => {
  for (const response of await Promise.all([get("/"), get("/regression-test-missing-page"), post(formRoutes[0], "plain")])) {
    const headers = response.headers;
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(headers.get("x-frame-options"), "DENY");
    assert.equal(headers.get("permissions-policy"), "camera=(), microphone=(), geolocation=()");
    assert.equal(headers.get("content-security-policy"), null);
    assert.match(headers.get("content-security-policy-report-only"), /form-action 'self'/);
  }
});

test("both forms reject oversized streams before delivery and preserve validation", async () => {
  const deliveries = site.deliveries.length;
  for (const path of formRoutes) {
    assert.equal((await post(path, form(), { Origin: "https://example.invalid" })).status, 403);
    assert.equal((await post(path, "plain")).status, 415);
    assert.equal((await post(path, "invalid", { "Content-Type": "multipart/form-data" })).status, 400);
    assert.equal((await post(path, new URLSearchParams({ message: "x".repeat(33_000) }))).status, 413);
    const body = new ReadableStream({
      start(controller) {
        for (let i = 0; i < 4; i++) controller.enqueue(new Uint8Array(9_000));
        controller.close();
      },
    });
    const rejected = await post(path, body, { "Content-Type": "application/x-www-form-urlencoded" });
    assert.equal(rejected.status, 413, path);
    assert.equal((await rejected.json()).ok, false);
    assert.equal((await post(path, form({ email: "invalid" }))).status, 400);
    assert.equal((await post(path, form({ name: "line\nfeed" }))).status, 400);
    assert.equal((await post(path, form({ company: "honeypot" }))).status, 200);
    assert.equal((await post(path, form({ ts: String(Date.now()) }))).status, 200);
  }
  assert.equal(site.deliveries.length, deliveries);
});

test("valid contact and visitor submissions use the loopback delivery fixture", async () => {
  const start = site.deliveries.length;
  assert.equal((await post(formRoutes[0], form({ subject: "Regression test" }))).status, 200);
  assert.equal((await post(formRoutes[1], form({ email: "", room: "Library" }))).status, 200);
  const [contact, guest] = site.deliveries.slice(start);
  assert.deepEqual(contact.to, ["contact@example.invalid"]);
  assert.equal(contact.reply_to, "visitor@example.invalid");
  assert.match(contact.html, /&lt;note&gt;/);
  assert.deepEqual(guest.to, ["guestbook@example.invalid"]);
  assert.equal(guest.reply_to, undefined);
  assert.match(guest.text, /Manual review is required/);
  assert.match(guest.html, /&lt;note&gt;/);
});

test("delivery errors stay generic and the per-instance rate limit still returns 429", async () => {
  site.setDeliveryFailure(true);
  try {
    for (const path of formRoutes) {
      const result = await post(path, form(), {}, "192.0.2.2");
      assert.equal(result.status, 502);
      assert.doesNotMatch((await result.json()).message, /mock provider/i);
    }
  } finally {
    site.setDeliveryFailure(false);
  }
  for (const path of formRoutes) {
    for (let i = 0; i < 5; i++) {
      assert.equal((await post(path, form({ message: "" }), {}, "192.0.2.3")).status, 400);
    }
    const limited = await post(path, form({ message: "" }), {}, "192.0.2.3");
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
  }
});
