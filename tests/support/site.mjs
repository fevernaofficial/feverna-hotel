import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

export async function waitFor(check, label, timeout = 12_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await delay(40);
  }
  throw new Error("Timed out waiting for " + label);
}

async function availablePort() {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));
  return port;
}

export async function startSite() {
  // Next.js normalizes loopback Request URLs to localhost and uses the supplied port.
  const port = await availablePort();
  const deliveries = [];
  let deliveryFails = false;
  const mail = createServer(async (request, response) => {
    if (request.method !== "POST" || request.url !== "/emails") {
      response.writeHead(404).end();
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    deliveries.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    const body = deliveryFails
      ? { name: "validation_error", message: "Mock provider failure" }
      : { id: "local-test-delivery" };
    response.writeHead(deliveryFails ? 400 : 200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  });
  mail.listen(0, "127.0.0.1");
  await once(mail, "listening");

  const next = fileURLToPath(new URL("../../node_modules/next/dist/bin/next", import.meta.url));
  const fetchGuard = new URL("local-fetch.mjs", import.meta.url).href;
  const child = spawn(process.execPath, [
    "--import", fetchGuard, next, "start", "--hostname", "127.0.0.1", "--port", String(port),
  ], {
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_SITE_URL: "",
      VERCEL_URL: "",
      RESEND_API_KEY: "re_local_regression",
      RESEND_BASE_URL: "http://127.0.0.1:" + mail.address().port,
      CONTACT_TO_EMAIL: "contact@example.invalid",
      GUESTBOOK_TO_EMAIL: "guestbook@example.invalid",
    },
    windowsHide: true,
  });
  let log = "";
  child.stdout.on("data", (data) => { log += data; });
  child.stderr.on("data", (data) => { log += data; });
  child.on("error", (error) => { log += error.message; });

  async function close() {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      const closed = once(child, "close");
      child.kill();
      await closed;
    }
    await new Promise((resolve) => {
      mail.close(resolve);
      mail.closeAllConnections();
    });
  }

  try {
    const boundOrigin = await waitFor(() => {
      if (child.exitCode !== null) throw new Error(log);
      return log.match(/Local:\s+(http:\/\/127\.0\.0\.1:\d+)/)?.[1];
    }, "Next.js startup");
    const origin = boundOrigin.replace("127.0.0.1", "localhost");
    await waitFor(() => fetch(origin + "/robots.txt").then((r) => r.ok).catch(() => false), "local site");
    return { origin, deliveries, setDeliveryFailure: (fail) => { deliveryFails = fail; }, close };
  } catch (error) {
    await close();
    throw new Error("Could not start the regression site. Run npm run build first.\n" + log, { cause: error });
  }
}
