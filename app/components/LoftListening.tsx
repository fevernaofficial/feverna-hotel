"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  releaseHotelAtmosphere,
  suppressHotelAtmosphere,
} from "../lib/atmosphere";
import {
  getLoftAudio,
  LOFT_DEFAULT_VOLUME,
  LOFT_EXIT_FADE_SECONDS,
} from "../lib/loftAudio";
import styles from "./LoftListening.module.css";

type Track = { title: string; file: string };

const COLLECTIONS = [
  {
    label: "Psalms",
    tracks: [
      {
        title: "Even There (139)",
        file: "Even There (Psalm 139 Downtempo TripHop).mp3",
      },
      {
        title: "In the Shadow of Your Wings (63)",
        file: "In the Shadow of Your Wings (Psalm 63).mp3",
      },
      {
        title: "More Than Watchmen (130)",
        file: "More Than Watchmen (Psalm 130).mp3",
      },
      {
        title: "Deep Calls to Deep (42)",
        file: "Deep Calls to Deep (Psalm 42).mp3",
      },
    ],
  },
  {
    label: "Christmas",
    tracks: [
      {
        title: "Angels We Have Heard on High",
        file: "Angels We Have Heard on High (The Loft).mp3",
      },
      {
        title: "God Rest Ye Merry Gentlemen",
        file: "God Rest Ye Merry Gentlemen (The Loft).mp3",
      },
      {
        title: "O Come All Ye Faithful",
        file: "O Come All Ye Faithful (The Loft).mp3",
      },
      {
        title: "O Holy Night",
        file: "O Holy Night (Downtempo TripHop).mp3",
      },
      {
        title: "O Little Town of Bethlehem",
        file: "O Little Town of Bethlehem (Downtempo TripHop).mp3",
      },
    ],
  },
] satisfies { label: string; tracks: Track[] }[];

const TRACKS = COLLECTIONS.flatMap(({ tracks }) => tracks);

type Playback = { index: number; repeat: boolean; started: boolean };
type Status = "idle" | "loading" | "playing" | "paused" | "ended" | "error";

const STATUS_TEXT = {
  idle: "Selected",
  loading: "Loading",
  playing: "Playing",
  paused: "Paused",
  ended: "Finished",
  error: "Could not play. Try again.",
} as const satisfies Record<Status, string>;

export default function LoftListening() {
  const playbackRef = useRef<Playback | null>(null);
  const ambienceSuppressed = useRef(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [currentTrack, setCurrentTrack] = useState<Track>(TRACKS[0]);
  const [status, setStatus] = useState<Status>("idle");
  const [volume, setVolume] = useState(
    () => getLoftAudio()?.volume ?? LOFT_DEFAULT_VOLUME
  );

  const setAmbienceSuppressed = useCallback((suppressed: boolean, releaseSeconds = 1.2) => {
    if (ambienceSuppressed.current === suppressed) return;
    ambienceSuppressed.current = suppressed;
    if (suppressed) suppressHotelAtmosphere(0.75);
    else releaseHotelAtmosphere(releaseSeconds);
  }, []);

  const finish = useCallback(
    (nextStatus: Status) => {
      playbackRef.current = null;
      getLoftAudio()?.stop();
      setAmbienceSuppressed(false);
      setStatus(nextStatus);
    },
    [setAmbienceSuppressed]
  );

  const playTrack = useCallback(
    (index: number, repeat: boolean, resume = false) => {
      const player = getLoftAudio();
      if (!player) return;
      const { audio } = player;

      player.cancelExitFade();
      const track = TRACKS[index];
      const playback = { index, repeat, started: false };
      playbackRef.current = playback;
      if (!resume) {
        audio.src = `/audio/the-loft/${encodeURIComponent(track.file)}`;
      }
      setCurrentTrack(track);
      setStatus("loading");
      setAmbienceSuppressed(true);

      // Ignore a superseded request while allowing the media events to report playback.
      void player.play().catch(() => {
        if (playbackRef.current === playback) finish("error");
      });
    },
    [finish, setAmbienceSuppressed]
  );

  useEffect(() => {
    const player = getLoftAudio();
    if (!player) return;
    const { audio } = player;
    player.cancelExitFade();

    const handlers = {
      playing() {
        const playback = playbackRef.current;
        if (!playback || audio.paused) return;
        playback.started = true;
        setAmbienceSuppressed(true);
        setStatus("playing");
      },
      waiting() {
        if (playbackRef.current && !audio.paused) setStatus("loading");
      },
      pause() {
        if (playbackRef.current && audio.paused && !audio.ended && !audio.error) {
          setStatus("paused");
          setAmbienceSuppressed(false);
        }
      },
      ended() {
        const playback = playbackRef.current;
        if (!playback || !audio.ended) return;
        if (playback.repeat) playTrack((playback.index + 1) % TRACKS.length, true);
        else finish("ended");
      },
      error() {
        if (playbackRef.current && audio.error) finish("error");
      },
    };
    const listeners = Object.entries(handlers);
    const handlePageHide = () => finish("idle");
    for (const [event, listener] of listeners) audio.addEventListener(event, listener);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      for (const [event, listener] of listeners) audio.removeEventListener(event, listener);
      window.removeEventListener("pagehide", handlePageHide);
      const playback = playbackRef.current;
      playbackRef.current = null;
      // Only the global audio player stays alive after the room view is gone.
      if (playback?.started) player.fadeOutOnExit();
      else player.stop();
      setAmbienceSuppressed(false, LOFT_EXIT_FADE_SECONDS);
    };
  }, [finish, playTrack, setAmbienceSuppressed]);

  function pauseOrResume() {
    const audio = getLoftAudio()?.audio;
    const playback = playbackRef.current;
    if (!audio || !playback) return;

    if (status === "paused") {
      playTrack(playback.index, playback.repeat, true);
    } else {
      audio.pause();
    }
  }

  function changeVolume(nextVolume: number) {
    setVolume(nextVolume);
    getLoftAudio()?.setVolume(nextVolume);
  }

  const active = status === "loading" || status === "playing" || status === "paused";
  const shownTrack = status === "idle" ? TRACKS[selectedIndex] : currentTrack;

  return (
    <details className={styles.player}>
      <summary className={styles.toggle}>
        Listen In
        {status !== "idle" ? (
          <span className={styles.indicator}>{STATUS_TEXT[status]}</span>
        ) : null}
      </summary>
      <div className={styles.panel}>
        <label className={styles.label} htmlFor="loft-track">
          Track
        </label>
        <select
          id="loft-track"
          className={styles.selection}
          value={selectedIndex}
          onChange={(event) => setSelectedIndex(Number(event.target.value))}
        >
          {COLLECTIONS.map(({ label, tracks }) => (
            <optgroup key={label} label={label}>
              {tracks.map((track) => (
                <option key={track.file} value={TRACKS.indexOf(track)}>
                  {track.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <div className={styles.actions}>
          <button type="button" onClick={() => playTrack(selectedIndex, false)}>
            Play Track
          </button>
          <button type="button" onClick={() => playTrack(0, true)}>
            Play All · Repeat
          </button>
          <button
            type="button"
            disabled={status !== "playing" && status !== "paused"}
            onClick={pauseOrResume}
          >
            {status === "paused" ? "Resume" : "Pause"}
          </button>
          <button type="button" disabled={!active} onClick={() => finish("idle")}>
            Stop
          </button>
        </div>
        <div className={styles.volumeRow}>
          <label htmlFor="loft-volume">Music volume</label>
          <input
            id="loft-volume"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            aria-valuetext={`${Math.round(volume * 100)}%`}
            onChange={(event) => changeVolume(event.currentTarget.valueAsNumber)}
          />
        </div>
        <p className={styles.status} role="status">
          {STATUS_TEXT[status]} <span>{shownTrack.title}</span>
        </p>
      </div>
    </details>
  );
}
