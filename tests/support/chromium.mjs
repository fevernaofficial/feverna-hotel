import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { waitFor } from "./site.mjs";

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  const errors = [];
  socket.addEventListener("message", ({ data }) => {
    const event = JSON.parse(data);
    if (event.method === "Runtime.exceptionThrown") errors.push(event.params.exceptionDetails.text);
    const request = pending.get(event.id);
    if (!request) return;
    pending.delete(event.id);
    if (event.error) request.reject(new Error(event.error.message));
    else request.resolve(event.result);
  });
  socket.addEventListener("close", () => {
    for (const request of pending.values()) request.reject(new Error("Chromium disconnected."));
    pending.clear();
  });
  return {
    errors,
    close: () => socket.close(),
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        pending.set(++id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

export async function startChromium() {
  const chrome = process.env.CHROME_PATH || [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
  ].find(existsSync);
  if (!chrome) throw new Error("Set CHROME_PATH to an installed Chrome or Chromium executable.");

  const profile = await mkdtemp(join(tmpdir(), "feverna-regression-"));
  const child = spawn(chrome, [
    "--headless=new", "--no-first-run", "--disable-background-networking",
    "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
  ], { stdio: "ignore", windowsHide: true });
  let spawnError;
  child.on("error", (error) => { spawnError = error; });
  let browser;
  let page;

  async function close() {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      const closed = once(child, "close");
      if (browser) await browser.send("Browser.close").catch(() => {});
      else child.kill();
      await closed;
    }
    page?.close();
    browser?.close();
    const path = await realpath(profile);
    if (dirname(path) === await realpath(tmpdir()) && basename(path).startsWith("feverna-regression-")) {
      await rm(path, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
    }
  }

  try {
    const address = await waitFor(() => {
      if (spawnError) throw spawnError;
      return readFile(join(profile, "DevToolsActivePort"), "utf8").catch(() => "");
    }, "Chromium startup");
    const [port, endpoint] = address.trim().split(/\r?\n/);
    browser = await connect("ws://127.0.0.1:" + port + endpoint);
    const tabs = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
    page = await connect(tabs.find((tab) => tab.type === "page").webSocketDebuggerUrl);
    await page.send("Page.enable");
    await page.send("Runtime.enable");
    await page.send("Network.enable");
    await page.send("Network.setBlockedURLs", { urls: ["https://*"] });

    async function read(expression) {
      const { result, exceptionDetails } = await page.send("Runtime.evaluate", {
        expression, awaitPromise: true, returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    }

    async function click(expression) {
      const point = await read("(" + expression + ")?.getBoundingClientRect().toJSON()");
      if (!point?.width || !point.height) throw new Error("Cannot click " + expression);
      const x = point.x + point.width / 2;
      const y = point.y + point.height / 2;
      for (const type of ["mousePressed", "mouseReleased"]) {
        await page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      }
    }

    async function key(key, windowsVirtualKeyCode, modifiers = 0) {
      for (const type of ["keyDown", "keyUp"]) {
        const text = type === "keyDown" && key === "Enter" ? "\r" : undefined;
        await page.send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode, modifiers, text });
      }
    }

    return { send: page.send, errors: page.errors, read, click, key, close };
  } catch (error) {
    await close();
    throw error;
  }
}
