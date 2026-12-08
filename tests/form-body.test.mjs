import assert from "node:assert/strict";
import test from "node:test";
import { readBoundedForm } from "../app/lib/readBoundedForm.ts";

function makeRequest(chunks, contentLength) {
  let reads = 0;
  let cancelled = false;
  const body = new ReadableStream({
    pull(controller) {
      if (reads === chunks.length) controller.close();
      else controller.enqueue(new TextEncoder().encode(chunks[reads++]));
    },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });
  const headers = new Headers({ "Content-Type": "application/x-www-form-urlencoded" });
  if (contentLength !== undefined) headers.set("Content-Length", contentLength);

  return {
    request: new Request("http://127.0.0.1/test", { method: "POST", body, duplex: "half", headers }),
    state: () => ({ reads, cancelled }),
  };
}

test("a declared oversized body is rejected without reading its stream", async () => {
  const input = makeRequest(["a=123"], "13");
  assert.deepEqual(await readBoundedForm(input.request, 12), { error: "too-large" });
  assert.deepEqual(input.state(), { reads: 0, cancelled: true });
});

test("the actual byte limit applies even when the declaration is absent or unreliable", async () => {
  for (const length of [undefined, "4", "invalid"]) {
    const input = makeRequest(["text=", "雪雪", "end", "unread"], length);
    assert.deepEqual(await readBoundedForm(input.request, 12), { error: "too-large" });
    assert.deepEqual(input.state(), { reads: 3, cancelled: true });
  }
});

test("a body exactly at the byte limit is parsed normally", async () => {
  const input = makeRequest(["name=", "Feverna"]);
  const result = await readBoundedForm(input.request, 12);
  assert.equal(result.form?.get("name"), "Feverna");
});
