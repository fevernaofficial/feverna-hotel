"use client";

import type { Route } from "next";
import Link from "next/link";
import type { ChangeEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  HOTEL_SOUND_STATE_EVENT,
  type HotelSoundStateEvent,
  releaseHotelAtmosphere,
  suppressHotelAtmosphere,
} from "../lib/atmosphere";
import { ROUTES, routeWithQuery } from "../routes";
import lobbyStyles from "./GrandLobbyExperience.module.css";
import styles from "./BlueHourExperience.module.css";
import ArchitecturalScene from "./scenes/ArchitecturalScene";
import SceneBackdrop from "./scenes/SceneBackdrop";

const TRACKS = [
  {
    title: "Still Awake",
    src: "/audio/blue-hour/still-awake-lounge.mp3",
  },
  {
    title: "The Spark",
    src: "/audio/blue-hour/the-spark-lounge.mp3",
  },
  {
    title: "Beneath Her Tide",
    src: "/audio/blue-hour/beneath-her-tide-lounge.mp3",
  },
] as const;

type PlaybackStatus =
  | "idle"
  | "loading"
  | "playing"
  | "paused"
  | "stopping"
  | "ended"
  | "error";
type PlayMode = "selected" | "all" | null;

const QUIET_IMAGE = "/images/blue-hour/blue-hour-quiet-interlude.webp";
const PERFORMANCE_IMAGE = "/images/blue-hour/blue-hour-performance.webp";

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

export default function BlueHourExperience() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const fadeRef = useRef<{
    frame: number;
    target: 0 | 1;
    resolve: (completed: boolean) => void;
  } | null>(null);
  const fadeLevelRef = useRef(1);
  const operationRef = useRef(0);
  const playModeRef = useRef<PlayMode>(null);
  const currentTrackRef = useRef(0);
  const localVolumeRef = useRef(0.72);
  const masterEnabledRef = useRef(true);
  const shortLandscapeRef = useRef(false);
  const playerExpandedRef = useRef(true);
  const compactPlaybackRef = useRef<HTMLButtonElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const minimizeButtonRef = useRef<HTMLButtonElement>(null);
  const focusAfterPanelChangeRef = useRef<
    "compact-playback" | "expand" | "minimize" | null
  >(null);

  const [selectedTrack, setSelectedTrack] = useState(0);
  const [currentTrack, setCurrentTrack] = useState(0);
  const [status, setStatus] = useState<PlaybackStatus>("idle");
  const [statusMessage, setStatusMessage] = useState(
    "Quiet interlude. Choose a recording when you are ready."
  );
  const [performanceVisible, setPerformanceVisible] = useState(false);
  const [localVolume, setLocalVolume] = useState(0.72);
  const [masterEnabled, setMasterEnabled] = useState(true);
  const [playerExpanded, setPlayerExpanded] = useState(true);

  const cancelFade = useCallback(() => {
    const fade = fadeRef.current;
    if (!fade) return;
    fadeRef.current = null;
    cancelAnimationFrame(fade.frame);
    fade.resolve(false);
  }, []);

  const applyFadeLevel = useCallback((level: number) => {
    fadeLevelRef.current = level;
    if (audioRef.current) audioRef.current.volume = localVolumeRef.current * level;
  }, []);

  const fadeMusic = useCallback(
    (target: 0 | 1, durationMs: number, operation: number) => {
      if (!audioRef.current) return Promise.resolve(false);

      cancelFade();
      const startLevel = fadeLevelRef.current;
      const startedAt = performance.now();

      return new Promise<boolean>((resolve) => {
        const tick = (now: number) => {
          if (fadeRef.current !== fade) return;
          if (operationRef.current !== operation) {
            cancelFade();
            return;
          }

          const progress = clamp01((now - startedAt) / durationMs);
          const eased = 1 - Math.pow(1 - progress, 3);
          applyFadeLevel(startLevel + (target - startLevel) * eased);

          if (progress < 1) {
            fade.frame = requestAnimationFrame(tick);
          } else {
            fadeRef.current = null;
            resolve(true);
          }
        };

        const fade = { frame: requestAnimationFrame(tick), target, resolve };
        fadeRef.current = fade;
      });
    },
    [applyFadeLevel, cancelFade]
  );

  const startTrack = useCallback(
    async (
      trackIndex: number,
      mode: Exclude<PlayMode, null>,
      { operation, continuous = false }: { operation?: number; continuous?: boolean } = {}
    ) => {
      const audio = audioRef.current;
      if (!audio) return;

      const activeOperation = operation ?? ++operationRef.current;
      cancelFade();
      playModeRef.current = mode;
      currentTrackRef.current = trackIndex;
      setCurrentTrack(trackIndex);
      setStatus("loading");
      setStatusMessage(`Preparing ${TRACKS[trackIndex].title}.`);

      audio.pause();
      applyFadeLevel(continuous ? 1 : 0);
      audio.muted = !masterEnabledRef.current;
      audio.src = TRACKS[trackIndex].src;
      audio.load();
      if (!continuous) suppressHotelAtmosphere(0.9);

      try {
        await audio.play();
        if (operationRef.current !== activeOperation) return;

        setPerformanceVisible(true);
        setStatus("playing");
        setStatusMessage(`Now playing ${TRACKS[trackIndex].title}.`);
        if (!continuous && shortLandscapeRef.current && playerExpandedRef.current) {
          playerExpandedRef.current = false;
          focusAfterPanelChangeRef.current = "compact-playback";
          setPlayerExpanded(false);
        }
        if (!continuous) {
          await fadeMusic(1, 900, activeOperation);
        }
      } catch {
        if (operationRef.current !== activeOperation) return;
        playModeRef.current = null;
        setStatus("error");
        setStatusMessage(
          "The recording could not begin. Please try the play control again."
        );
        setPerformanceVisible(false);
        releaseHotelAtmosphere(1.2);
      }
    },
    [applyFadeLevel, cancelFade, fadeMusic]
  );

  const switchTrack = useCallback(
    async (trackIndex: number) => {
      const audio = audioRef.current;
      if (!audio) return;

      const operation = ++operationRef.current;
      const mode = playModeRef.current ?? "selected";
      const faded = await fadeMusic(0, 260, operation);
      if (!faded || operationRef.current !== operation) return;
      await startTrack(trackIndex, mode, { operation });
    },
    [fadeMusic, startTrack]
  );

  function playSelected() {
    void startTrack(selectedTrack, "selected");
  }

  function playAll() {
    setSelectedTrack(0);
    void startTrack(0, "all");
  }

  function pauseOrResume() {
    const audio = audioRef.current;
    if (!audio) return;

    if (status === "playing") {
      ++operationRef.current;
      cancelFade();
      audio.pause();
      setStatus("paused");
      setStatusMessage(`Paused ${TRACKS[currentTrackRef.current].title}.`);
      return;
    }

    if (status !== "paused") return;

    const operation = ++operationRef.current;
    audio.muted = !masterEnabledRef.current;
    suppressHotelAtmosphere(0.5);
    void audio
      .play()
      .then(() => {
        if (operationRef.current !== operation) return;
        setStatus("playing");
        setStatusMessage(`Now playing ${TRACKS[currentTrackRef.current].title}.`);
        return fadeMusic(1, 350, operation);
      })
      .catch(() => {
        if (operationRef.current !== operation) return;
        setStatus("error");
        setStatusMessage(
          "The recording could not resume. Please try the play control again."
        );
      });
  }

  function compactPlaybackAction() {
    if (status === "loading" || status === "stopping") return;

    if (status === "playing" || status === "paused") {
      pauseOrResume();
      return;
    }

    playAll();
  }

  function expandPlayer() {
    playerExpandedRef.current = true;
    focusAfterPanelChangeRef.current = "minimize";
    setPlayerExpanded(true);
  }

  function minimizePlayer() {
    playerExpandedRef.current = false;
    focusAfterPanelChangeRef.current = "expand";
    setPlayerExpanded(false);
  }

  function stopPlayback() {
    const audio = audioRef.current;
    if (!audio) return;

    const operation = ++operationRef.current;
    playModeRef.current = null;
    setStatus("stopping");
    setStatusMessage("Returning to the quiet interlude.");

    void fadeMusic(0, 650, operation).then((completed) => {
      if (!completed || operationRef.current !== operation) return;
      audio.pause();
      audio.currentTime = 0;
      applyFadeLevel(1);
      setStatus("idle");
      setPerformanceVisible(false);
      setStatusMessage(
        "Quiet interlude. Choose a recording when you are ready."
      );
      releaseHotelAtmosphere(1.8);
      window.requestAnimationFrame(() => {
        minimizeButtonRef.current?.focus();
      });
    });
  }

  function selectTrack(event: ChangeEvent<HTMLInputElement>) {
    const trackIndex = Number(event.target.value);
    setSelectedTrack(trackIndex);
    if (status === "stopping") return;

    if (status === "playing" || status === "loading") {
      void switchTrack(trackIndex);
      return;
    }

    const audio = audioRef.current;
    if (audio && performanceVisible) {
      ++operationRef.current;
      cancelFade();
      audio.pause();
      audio.src = TRACKS[trackIndex].src;
      audio.load();
      applyFadeLevel(1);
      currentTrackRef.current = trackIndex;
      setCurrentTrack(trackIndex);
      setStatus("paused");
      setStatusMessage(`${TRACKS[trackIndex].title} selected and ready.`);
    } else {
      setStatusMessage(`${TRACKS[trackIndex].title} selected.`);
    }
  }

  function changeVolume(event: ChangeEvent<HTMLInputElement>) {
    const nextVolume = Number(event.target.value);
    localVolumeRef.current = nextVolume;
    setLocalVolume(nextVolume);
    applyFadeLevel(fadeLevelRef.current);
  }

  const handleEnded = useCallback(() => {
    const finishedTrack = currentTrackRef.current;
    const completedMode = playModeRef.current;
    // A fade-out already owns the next action, even if the track ends first.
    if (!completedMode || !audioRef.current?.ended || fadeRef.current?.target === 0) return;

    if (completedMode === "all") {
      const nextTrack = (finishedTrack + 1) % TRACKS.length;
      setSelectedTrack(nextTrack);
      void startTrack(nextTrack, "all", { continuous: true });
      return;
    }

    cancelFade();
    applyFadeLevel(1);
    playModeRef.current = null;
    setStatus("ended");
    setStatusMessage(`${TRACKS[finishedTrack].title} has ended.`);
  }, [applyFadeLevel, cancelFade, startTrack]);

  const handleAudioError = useCallback(() => {
    if (!audioRef.current?.getAttribute("src")) return;
    ++operationRef.current;
    cancelFade();
    playModeRef.current = null;
    setStatus("error");
    setStatusMessage(
      "The recording became unavailable. Please choose a recording and try again."
    );
    setPerformanceVisible(false);
    releaseHotelAtmosphere(1.2);
  }, [cancelFade]);

  useEffect(() => {
    const media = window.matchMedia(
      "(orientation: landscape) and (max-height: 500px) and (pointer: coarse)"
    );
    shortLandscapeRef.current = media.matches;

    const initialFrame = window.requestAnimationFrame(() => {
      if (!media.matches || !playerExpandedRef.current) return;
      playerExpandedRef.current = false;
      setPlayerExpanded(false);
    });

    const handleChange = (event: MediaQueryListEvent) => {
      shortLandscapeRef.current = event.matches;
      if (event.matches && playerExpandedRef.current) {
        playerExpandedRef.current = false;
        setPlayerExpanded(false);
      }
    };

    media.addEventListener("change", handleChange);
    return () => {
      window.cancelAnimationFrame(initialFrame);
      media.removeEventListener("change", handleChange);
    };
  }, []);

  useEffect(() => {
    const focusTarget = focusAfterPanelChangeRef.current;
    if (!focusTarget) return;

    const frame = window.requestAnimationFrame(() => {
      if (focusTarget === "compact-playback") {
        compactPlaybackRef.current?.focus();
      } else if (focusTarget === "expand") {
        expandButtonRef.current?.focus();
      } else {
        minimizeButtonRef.current?.focus();
      }
      focusAfterPanelChangeRef.current = null;
    });

    return () => window.cancelAnimationFrame(frame);
  }, [playerExpanded]);

  useEffect(() => {
    const initialEnabled =
      document.documentElement.dataset.fevernaSound !== "off";
    masterEnabledRef.current = initialEnabled;
    if (audioRef.current) audioRef.current.muted = !initialEnabled;
    const frame = window.requestAnimationFrame(() => {
      setMasterEnabled(initialEnabled);
    });

    const handleSoundState = (event: Event) => {
      const { enabled } = (event as CustomEvent<HotelSoundStateEvent>).detail;
      masterEnabledRef.current = enabled;
      setMasterEnabled(enabled);
      if (audioRef.current) audioRef.current.muted = !enabled;
    };

    window.addEventListener(
      HOTEL_SOUND_STATE_EVENT,
      handleSoundState as EventListener
    );
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener(
        HOTEL_SOUND_STATE_EVENT,
        handleSoundState as EventListener
      );
    };
  }, []);

  useEffect(() => {
    const operation = operationRef;
    const audio = audioRef.current;

    return () => {
      ++operation.current;
      cancelFade();
      if (audio) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
    };
  }, [cancelFade]);

  const imageAlt = performanceVisible
    ? "The Blue Hour during a smoky evening performance, with a singer at center stage, accompanying musicians, an attentive audience, and the bar in service."
    : "The Blue Hour during a quiet interlude, its empty tables facing an upright piano, bass, and compact drum kit beneath low amber lights.";

  const compactTrackIndex = status === "idle" ? 0 : currentTrack;
  const compactBusy = status === "loading" || status === "stopping";
  const compactActionLabel =
    status === "playing"
      ? `Pause ${TRACKS[compactTrackIndex].title}`
      : status === "paused"
        ? `Resume ${TRACKS[compactTrackIndex].title}`
        : compactBusy
          ? statusMessage
          : "Play the Blue Hour playlist on repeat";
  const compactActionText =
    status === "loading"
      ? "Preparing"
      : status === "playing"
        ? "Pause"
        : status === "paused"
          ? "Resume"
          : "Play";

  return (
    <main
      data-hotel-atmosphere="interior"
      className={`${lobbyStyles.lobby} ${lobbyStyles.compactDesktopChrome}`}
    >
      <SceneBackdrop imageSrc={QUIET_IMAGE} />

      <header className={lobbyStyles.heading}>
        <p>Skyline Lounge</p>
        <h1>The Blue Hour</h1>
      </header>

      <div className={`${lobbyStyles.sceneArea} ${styles.sceneArea}`}>
        <ArchitecturalScene
          sceneId="blue-hour"
          sceneLabel="The Blue Hour"
          imageSrc={QUIET_IMAGE}
          imageAlt={imageAlt}
          imageWidth={1672}
          imageHeight={941}
          alternateImageSrc={PERFORMANCE_IMAGE}
          alternateImageVisible={performanceVisible}
          hotspots={[]}
          priority
        />

        <section
          className={`${styles.player} ${
            playerExpanded ? "" : styles.playerCollapsed
          }`}
          aria-label="The Blue Hour music player"
        >
          {playerExpanded ? (
            <>
              <div className={styles.playerHeading}>
                <div>
                  <p className={styles.eyebrow}>Evening recordings</p>
                  <h2>At The Blue Hour</h2>
                </div>
                <div className={styles.headingActions}>
                  <span className={styles.soundState}>
                    Master sound {masterEnabled ? "on" : "off"}
                  </span>
                  <button
                    ref={minimizeButtonRef}
                    type="button"
                    className={styles.panelToggle}
                    onClick={minimizePlayer}
                    aria-label="Minimize The Blue Hour music player"
                    aria-expanded="true"
                  >
                    Minimize
                  </button>
                </div>
              </div>

              <fieldset className={styles.trackList}>
                <legend>Select a recording</legend>
                {TRACKS.map((track, index) => (
                  <label key={track.src}>
                    <input
                      type="radio"
                      name="blue-hour-track"
                      value={index}
                      checked={selectedTrack === index}
                      onChange={selectTrack}
                    />
                    <span>{track.title}</span>
                  </label>
                ))}
              </fieldset>

              <div className={styles.actions} aria-label="Playback controls">
                <button type="button" onClick={playSelected}>
                  Play Selected
                </button>
                <button type="button" onClick={playAll}>
                  Play All · Repeat
                </button>
                <button
                  type="button"
                  onClick={pauseOrResume}
                  disabled={status !== "playing" && status !== "paused"}
                >
                  {status === "paused" ? "Resume" : "Pause"}
                </button>
                <button
                  type="button"
                  onClick={stopPlayback}
                  disabled={status === "idle" && !performanceVisible}
                >
                  Stop
                </button>
              </div>

              <div className={styles.volumeRow}>
                <label htmlFor="blue-hour-volume">Music volume</label>
                <input
                  id="blue-hour-volume"
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={localVolume}
                  onChange={changeVolume}
                />
              </div>

              <p
                className={status === "error" ? styles.error : styles.status}
                role={status === "error" ? "alert" : undefined}
                aria-live={status === "error" ? "assertive" : "polite"}
              >
                {statusMessage}
              </p>
            </>
          ) : (
            <div className={styles.compactPlayer}>
              <div className={styles.compactTrack}>
                <p className={styles.eyebrow}>
                  {status === "idle"
                    ? "An evening program awaits"
                    : "The Blue Hour"}
                </p>
                <h2>{TRACKS[compactTrackIndex].title}</h2>
              </div>
              <div className={styles.compactControls}>
                <button
                  ref={compactPlaybackRef}
                  type="button"
                  onClick={compactPlaybackAction}
                  aria-disabled={compactBusy}
                  aria-label={compactActionLabel}
                >
                  {compactActionText}
                </button>
                <button
                  ref={expandButtonRef}
                  type="button"
                  className={styles.panelToggle}
                  onClick={expandPlayer}
                  aria-label="Expand The Blue Hour music player"
                  aria-expanded="false"
                >
                  Expand player
                </button>
              </div>
              <p
                className={styles.visuallyHidden}
                role={status === "error" ? "alert" : undefined}
                aria-live={status === "error" ? "assertive" : "polite"}
              >
                {statusMessage}
              </p>
            </div>
          )}

          <audio
            ref={audioRef}
            preload="metadata"
            onEnded={handleEnded}
            onError={handleAudioError}
            aria-hidden="true"
          />
        </section>
      </div>

      <nav className={lobbyStyles.directory} aria-label="The Blue Hour navigation">
        <Link
          href={routeWithQuery(ROUTES.skylineLounge, {
            view: "arrival",
          }) as Route}
        >
          Return to Skyline Lounge
        </Link>
      </nav>
    </main>
  );
}
