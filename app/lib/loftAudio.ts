export const LOFT_EXIT_FADE_SECONDS = 1.5;
export const LOFT_DEFAULT_VOLUME = 1;

let currentPlayer: ReturnType<typeof createPlayer> | null = null;

export function getLoftAudio() {
  return currentPlayer;
}

export function bindLoftAudio(
  audio: HTMLAudioElement,
  getContext: () => AudioContext,
  unlockContext: (context: AudioContext) => Promise<void>
) {
  const player = createPlayer(audio, getContext, unlockContext);
  currentPlayer = player;
  return () => {
    player.dispose();
    if (currentPlayer === player) currentPlayer = null;
  };
}

function createPlayer(
  audio: HTMLAudioElement,
  getContext: () => AudioContext,
  unlockContext: (context: AudioContext) => Promise<void>
) {
  let output: GainNode | null = null;
  let source: MediaElementAudioSourceNode | null = null;
  let exitTimer: number | null = null;
  let volume = LOFT_DEFAULT_VOLUME;

  function setGain(volume: number) {
    if (!output) return;
    const now = output.context.currentTime;
    output.gain.cancelScheduledValues(now);
    output.gain.setValueAtTime(volume, now);
  }

  function stop() {
    if (exitTimer !== null) window.clearTimeout(exitTimer);
    exitTimer = null;
    setGain(0);
    audio.pause();
    if (audio.hasAttribute("src")) {
      audio.removeAttribute("src");
      audio.load();
    }
  }

  function cancelExitFade() {
    if (exitTimer !== null) stop();
  }

  function syncMute() {
    audio.muted = document.documentElement.dataset.fevernaSound === "off";
    if (audio.muted) cancelExitFade();
    if (exitTimer !== null) return;
    if (output) setGain(audio.muted ? 0 : volume);
    else audio.volume = volume;
  }

  function setVolume(nextVolume: number) {
    volume = nextVolume;
    syncMute();
  }

  async function play() {
    let context: AudioContext;
    try {
      context = getContext();
      if (!output) {
        const gain = context.createGain();
        source = context.createMediaElementSource(audio);
        source.connect(gain);
        gain.connect(context.destination);
        output = gain;
        // Use only the gain node once the media element is routed through Web Audio.
        audio.volume = 1;
      }
    } catch (error) {
      // Keep native playback available if the browser cannot route it through Web Audio.
      if (source) throw error;
      syncMute();
      await audio.play();
      return;
    }

    syncMute();
    const ready = context.state === "running" ? Promise.resolve() : unlockContext(context);
    // Both calls must run in the original play gesture, before awaiting either.
    await Promise.all([ready, audio.play()]);
  }

  function fadeOutOnExit() {
    if (exitTimer !== null) return;
    if (
      !output ||
      output.context.state !== "running" ||
      document.hidden ||
      audio.muted ||
      audio.paused ||
      audio.ended ||
      audio.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
    ) {
      stop();
      return;
    }

    const now = output.context.currentTime;
    const volume = output.gain.value;
    output.gain.cancelScheduledValues(now);
    output.gain.setValueAtTime(volume, now);
    output.gain.linearRampToValueAtTime(0, now + LOFT_EXIT_FADE_SECONDS);
    exitTimer = window.setTimeout(stop, LOFT_EXIT_FADE_SECONDS * 1000);
  }

  function handleVisibilityChange() {
    if (document.hidden) cancelExitFade();
  }

  audio.addEventListener("ended", cancelExitFade);
  audio.addEventListener("error", cancelExitFade);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("pagehide", stop);

  return {
    audio,
    get volume() {
      return volume;
    },
    setVolume,
    play,
    stop,
    syncMute,
    fadeOutOnExit,
    cancelExitFade,
    dispose() {
      stop();
      audio.removeEventListener("ended", cancelExitFade);
      audio.removeEventListener("error", cancelExitFade);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", stop);
      source?.disconnect();
      output?.disconnect();
    },
  };
}
