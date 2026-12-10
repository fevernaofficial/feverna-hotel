import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { startChromium } from "./support/chromium.mjs";
import { startSite, waitFor } from "./support/site.mjs";

let browser;
let site;
before(async () => {
  site = await startSite();
  browser = await startChromium();
  await browser.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => {
      window.regressionGains = [];
      window.regressionViolations = [];
      addEventListener("securitypolicyviolation", (event) => {
        window.regressionViolations.push([event.disposition, event.effectiveDirective, event.blockedURI]);
      });
      const createGain = AudioContext.prototype.createGain;
      AudioContext.prototype.createGain = function () {
        const node = createGain.call(this);
        window.regressionGains.push(node);
        return node;
      };
      try { localStorage.setItem("feverna.soundGuidanceDismissed.v1", "1"); } catch {}
    })()`,
  });
});
after(async () => {
  try { await browser?.close(); }
  finally { await site?.close(); }
});

const query = (selector) => "document.querySelector(" + JSON.stringify(selector) + ")";
const byText = (selector, text) =>
  "[...document.querySelectorAll(" + JSON.stringify(selector) + ")].find(el => el.textContent.trim() === " + JSON.stringify(text) + ")";
const nav = (text) => browser.click(byText("main nav a, main nav button", text));
const heading = (text) => waitFor(() => browser.read(
  "document.querySelector('main h1')?.textContent.trim() === " + JSON.stringify(text),
), text);
const focused = (text) => waitFor(() => browser.read(
  "document.activeElement?.textContent.trim() === " + JSON.stringify(text),
), "focus on " + text);
async function open(path) {
  await browser.send("Page.navigate", { url: site.origin + path });
  await waitFor(() => browser.read(
    "location.pathname + location.search === " + JSON.stringify(path) + " && document.readyState === 'complete'",
  ), path);
}

async function viewport(width, height, mobile = false) {
  await browser.send("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
  await browser.send("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
}

test("critical navigation, scene images, and fixed footer clearance", async () => {
  await viewport(1440, 900);
  await open("/");
  await nav("Go Upstairs");
  await heading("Upper Landing");
  await nav("Continue to Second-Floor Hallway");
  await heading("Second-Floor Hallway");
  await nav("Continue to Quiet Passage");
  await heading("Quiet Passage");
  await nav("Enter The Loft");
  await heading("Across the Room");
  await nav("Move Closer");
  await heading("Near the Musicians");
  await browser.read("history.back()");
  await heading("Across the Room");
  await browser.read("history.forward()");
  await heading("Near the Musicians");

  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true], [844, 390, true]]) {
    await viewport(width, height, mobile);
    for (const route of ["/", "/library", "/blue-hour"]) {
      await open(route);
      await waitFor(() => browser.read("document.querySelector('main section img')?.naturalWidth"), "scene image");
      const layout = await browser.read(`(() => {
        const footer = document.querySelector(".site-footer").getBoundingClientRect();
        const nav = [...document.querySelectorAll("main nav a, main nav button")];
        return {
          clearance: footer.top - Math.max(...nav.map((el) => el.getBoundingClientRect().bottom)),
          overflow: document.documentElement.scrollHeight - innerHeight,
          sameImage: document.querySelector("main > img").currentSrc === document.querySelector("main section img").currentSrc,
        };
      })()`);
      assert.ok(layout.clearance >= -1 && layout.overflow <= 1 && layout.sameImage, JSON.stringify({ route, width, layout }));
      assert.deepEqual(await browser.read("window.regressionViolations"), [], route);
    }
  }
});

test("Returned Book keeps focus and supports both dismissal controls", async () => {
  await viewport(1440, 900);
  await open("/library");
  const trigger = query("main nav button[aria-controls='returned-book-discovery']");
  await browser.click(trigger);
  await focused("Close");
  assert.equal(await browser.read("document.querySelector('dialog:modal')?.getAttribute('aria-labelledby')"), "returned-book-title");
  await browser.key("Tab", 9, 8);
  await focused("Library borrowing record");
  await browser.key("Tab", 9);
  await focused("Close");
  await browser.key("Tab", 9);
  await focused("Daniel Mercer's note");
  await browser.key("Enter", 13);
  assert.match(await browser.read("document.querySelector('dialog details[open] article')?.textContent"), /thank you for taking the time/);
  await browser.read("document.querySelector('.site-footer a').focus()");
  await focused("Daniel Mercer's note");
  await browser.key("Escape", 27);
  await focused("Examine Returned Book");
  assert.equal(await browser.read("Boolean(document.querySelector('dialog:modal'))"), false);
  const hotspot = query("main section button[aria-controls='returned-book-discovery']");
  await browser.click(hotspot);
  await browser.click(query("dialog button"));
  await waitFor(() => browser.read("document.activeElement === " + hotspot), "focus restored to hotspot");
});

test("delayed ambience cannot override mute, an exterior, or music suppression", async () => {
  await open("/");
  const gain = () => browser.read("window.regressionGains[0]?.gain.value");
  const level = (target) => waitFor(async () => Math.abs(await gain() - target) < 0.004, "ambient level " + target);
  const dispatch = (detail) => browser.read(
    "window.dispatchEvent(new CustomEvent('feverna:atmosphere', { detail: " + JSON.stringify(detail) + " }))",
  );
  const schedule = () => dispatch({ action: "fadeInAfterSilence", silenceSeconds: 0.7, seconds: 0.08 });
  const sound = query(".atmosphere-toggle");
  await browser.key("Tab", 9);
  await level(0.18);
  await schedule();
  await level(0);
  await level(0.18);
  for (const [cancel, restore] of [
    [() => browser.click(sound), () => browser.click(sound)],
    [() => dispatch({ action: "suppress", seconds: 0.05 }), () => dispatch({ action: "release", seconds: 0.08 })],
    [() => nav("Step Outside"), () => nav("Return to Lobby")],
  ]) {
    await schedule();
    await cancel();
    await level(0);
    await delay(820);
    assert.ok(await gain() < 0.004);
    await restore();
    await level(0.18);
  }
  assert.deepEqual(browser.errors, []);
});

test("CSP reports a disallowed source without enforcing it", async () => {
  await open("/about");
  await browser.read(`(() => {
    const script = document.createElement("script");
    script.src = "data:text/javascript,window.testReportOnly = true";
    document.head.append(script);
  })()`);
  await waitFor(() => browser.read("window.testReportOnly"), "Report-Only probe executes");
  assert.ok(await waitFor(() => browser.read(
    "window.regressionViolations.some(([mode, directive, uri]) => mode === 'report' && directive === 'script-src-elem' && uri === 'data')",
  ), "CSP violation report"));
});

const blueAudio = query("main audio");
const blueVolume = query("#blue-hour-volume");
const blueControl = (text) => byText("main section button", text);
const setBlueVolume = `(slider, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(slider, value);
  slider.dispatchEvent(new Event("input", { bubbles: true }));
}`;
const blueLevel = (level) => waitFor(async () =>
  Math.abs(await browser.read(`${blueAudio}.volume`) - level) < 0.00001,
  "Blue Hour volume " + level);

test("Blue Hour volume changes take effect throughout the playback fade", async () => {
  await viewport(1440, 900);
  await open("/blue-hour");
  assert.equal(await browser.read(`${blueVolume}.valueAsNumber`), 0.72);
  await browser.read(`(() => {
    const audio = ${blueAudio};
    const slider = ${blueVolume};
    const change = ${setBlueVolume};
    const mute = () => document.querySelector('.atmosphere-toggle').click();
    function sampleFade() {
      if (audio.paused || audio.volume === 0) {
        requestAnimationFrame(sampleFade);
        return;
      }
      const samples = [];
      setTimeout(mute, 330);
      setTimeout(mute, 615);
      for (const [ms, volume] of [[65, 0.31], [410, 0.87], [810, 0.46]]) {
        setTimeout(() => {
          const progress = audio.volume / slider.valueAsNumber;
          change(slider, volume);
          samples.push({ progress, expected: progress * volume, actual: audio.volume, muted: audio.muted });
        }, ms);
      }
      setTimeout(() => { window.fadeSamples = { samples, final: audio.volume, selected: slider.valueAsNumber }; }, 1040);
    }
    audio.addEventListener('playing', sampleFade, { once: true });
  })()`);
  await browser.click(blueControl("Play Selected"));
  const { samples, final, selected } = await waitFor(() => browser.read("window.fadeSamples"), "recorded Blue Hour fade");
  assert.equal(samples.length, 3);
  assert.deepEqual(samples.map((sample) => sample.muted), [false, true, false]);
  for (const sample of samples) {
    assert.ok(Math.abs(sample.actual - sample.expected) < 0.00001, JSON.stringify(sample));
    assert.ok(sample.progress > 0 && sample.progress < 1, JSON.stringify(sample));
  }
  assert.equal(selected, 0.46);
  assert.equal(final, selected);
  assert.deepEqual(browser.errors, []);
});

test("Blue Hour playback changes cancel old fades and keep playlist repetition", async () => {
  await open("/blue-hour");
  const change = (volume) => browser.read(`(${setBlueVolume})(${blueVolume}, ${volume})`);
  const playingTrack = (file) => waitFor(() => browser.read(`(() => {
    const audio = ${blueAudio};
    return !audio.paused && audio.readyState >= 2 && audio.currentSrc.endsWith(${JSON.stringify(file)}) && audio.volume > 0;
  })()`), file);

  await browser.click(blueControl("Play Selected"));
  await playingTrack("still-awake-lounge.mp3");
  await browser.click(blueControl("Pause"));
  assert.equal(await browser.read(`${blueAudio}.paused`), true);
  await browser.click(blueControl("Resume"));
  await waitFor(() => browser.read(`Boolean(${blueControl("Pause")})`), "Blue Hour resumed");
  await change(0.25);
  await browser.click(query("label:has(input[name='blue-hour-track'][value='1'])"));
  await playingTrack("the-spark-lounge.mp3");
  await change(0.56);
  await blueLevel(0.56);

  await browser.click(blueControl("Play Selected"));
  await playingTrack("the-spark-lounge.mp3");
  await browser.click(blueControl("Stop"));
  await change(0.34);
  await waitFor(() => browser.read(`${blueAudio}.paused && ${blueAudio}.currentTime === 0 && ${blueControl("Stop")}.disabled`), "stop fade and reset");
  await delay(300);
  assert.equal(await browser.read(`${blueAudio}.volume`), 0.34);

  await browser.click(blueControl("Play All · Repeat"));
  await playingTrack("still-awake-lounge.mp3");
  for (const track of ["the-spark-lounge.mp3", "beneath-her-tide-lounge.mp3", "still-awake-lounge.mp3"]) {
    await browser.read(`${blueAudio}.currentTime = ${blueAudio}.duration - 0.12`);
    await playingTrack(track);
    assert.equal(await browser.read(`${blueAudio}.volume`), 0.34);
    assert.match(await browser.read("document.querySelector('main section img').alt"), /smoky evening performance/);
  }
  await browser.click(query("label:has(input[name='blue-hour-track'][value='1'])"));
  await playingTrack("the-spark-lounge.mp3");
  await browser.read(`window.exitingBlueAudio = ${blueAudio}; undefined`);
  await nav("Return to Skyline Lounge");
  await heading("Skyline Lounge");
  const exited = "window.exitingBlueAudio.paused && !window.exitingBlueAudio.hasAttribute('src') && !window.exitingBlueAudio.isConnected";
  await waitFor(() => browser.read(exited), "Blue Hour audio released on exit");
  const exitVolume = await browser.read("window.exitingBlueAudio.volume");
  await delay(900);
  assert.equal(await browser.read(exited), true);
  assert.equal(await browser.read("window.exitingBlueAudio.volume"), exitVolume);
  assert.deepEqual(browser.errors, []);
});
