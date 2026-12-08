"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ROUTES } from "../routes";
import { setAtmosphereEnvironment } from "../lib/atmosphere";
import ArchitecturalScene, {
  type SceneHotspot,
} from "./scenes/ArchitecturalScene";
import styles from "./GrandLobbyExperience.module.css";
import SceneBackdrop from "./scenes/SceneBackdrop";

type LobbyView = "lobby" | "exterior";

const CARETAKER_WELCOME = {
  title: "A Note from the Caretaker",
  paragraphs: [
    "Welcome to Hotel Feverna.",
    "The Library is open, should you care for a quiet place to sit. You're also welcome to leave a few words in the Visitor's Book here at the desk.",
    "Please make yourself comfortable. There is no need to hurry.",
  ],
  signature: "— The Caretaker",
} as const;

const SCENES = {
  lobby: {
    label: "The Grand Lobby",
    src: "/images/lobby-front-v2.webp",
    alt: "The Grand Lobby of Hotel Feverna, with a reception desk beneath a sweeping staircase, a gift shop to the left, and a library to the right.",
    width: 1670,
    height: 941,
  },
  exterior: {
    label: "Outside Hotel Feverna",
    src: "/images/Hotel-Feverna-exterior.webp",
    alt: "The illuminated Gothic and Art Deco entrance of Hotel Feverna on a rainy night.",
    width: 1672,
    height: 941,
  },
} as const;

export default function GrandLobbyExperience() {
  const [view, setView] = useState<LobbyView>("lobby");
  const [receptionOpen, setReceptionOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const exteriorActionRef = useRef<HTMLButtonElement>(null);
  const focusExteriorAction = useRef(false);

  const scene = SCENES[view];

  const closeReception = useCallback(() => {
    setReceptionOpen(false);
    window.requestAnimationFrame(() => previousFocusRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!receptionOpen) return;

    closeButtonRef.current?.focus();

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeReception();
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [closeReception, receptionOpen]);

  useEffect(() => {
    if (focusExteriorAction.current) {
      exteriorActionRef.current?.focus({ preventScroll: true });
      focusExteriorAction.current = false;
    }
  }, [view]);

  function openReception() {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setReceptionOpen(true);
  }

  function showView(nextView: LobbyView) {
    focusExteriorAction.current = true;
    setReceptionOpen(false);
    setAtmosphereEnvironment(
      nextView === "lobby" ? "interior" : "exterior"
    );
    setView(nextView);
  }

  const hotspots: SceneHotspot[] =
    view === "lobby"
      ? [
          {
            id: "reception",
            label: "Reception",
            description: "Approach the front desk.",
            bounds: { left: 34, top: 61.5, width: 32, height: 17 },
            onActivate: openReception,
            controls: "reception-welcome",
            expanded: receptionOpen,
          },
          {
            id: "library",
            label: "Library",
            description: "Enter through the library doorway.",
            narrowLabelAlign: "end",
            bounds: { left: 85.5, top: 38, width: 10, height: 26 },
            href: ROUTES.library,
          },
          {
            id: "upper-landing",
            label: "Go Upstairs",
            bounds: { left: 44, top: 37, width: 12, height: 20 },
            href: ROUTES.loft,
          },
        ]
      : [
          {
            id: "hotel-entrance",
            label: "Return to Lobby",
            description: "Enter through the front doors.",
            bounds: { left: 36, top: 48, width: 28, height: 43 },
            onActivate: () => showView("lobby"),
          },
        ];

  return (
    <main className={`${styles.lobby} ${styles.compactDesktopChrome}`}>
      <SceneBackdrop imageSrc={scene.src} />

      <header className={styles.heading}>
        <p>Hotel Feverna</p>
        <h1>{view === "lobby" ? "Grand Lobby" : "Outside the Hotel"}</h1>
      </header>

      <div className={styles.sceneArea}>
        <ArchitecturalScene
          sceneId={view}
          sceneLabel={scene.label}
          imageSrc={scene.src}
          imageAlt={scene.alt}
          imageWidth={scene.width}
          imageHeight={scene.height}
          hotspots={hotspots}
          priority={view === "lobby"}
        />

        {receptionOpen ? (
          <section
            id="reception-welcome"
            className={styles.receptionPanel}
            role="dialog"
            aria-modal="false"
            aria-labelledby="reception-title"
          >
            <button
              ref={closeButtonRef}
              type="button"
              className={styles.closeButton}
              onClick={closeReception}
              aria-label="Close reception welcome"
            >
              Close
            </button>

            <p className={styles.eyebrow}>Reception</p>
            <h2 id="reception-title">{CARETAKER_WELCOME.title}</h2>
            <div className={styles.receptionMessage}>
              {CARETAKER_WELCOME.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              <p className={styles.signature}>{CARETAKER_WELCOME.signature}</p>
            </div>
            <Link className={styles.primaryLink} href={ROUTES.guest}>
              Open the Visitor&apos;s Book
            </Link>
          </section>
        ) : null}
      </div>

      <nav
        className={`${styles.directory} ${
          view === "lobby" ? styles.lobbyDirectory : ""
        }`}
        aria-label="Grand Lobby navigation"
      >
        {view === "lobby" ? (
          <>
            <button
              type="button"
              onClick={openReception}
              aria-controls="reception-welcome"
              aria-expanded={receptionOpen}
            >
              Approach Reception
            </button>
            <span aria-hidden="true" />
            <Link href={ROUTES.library}>Enter Library</Link>
            <span aria-hidden="true" />
            <Link href={ROUTES.solarium}>Solarium</Link>
            <span aria-hidden="true" />
            <Link href={ROUTES.loft}>Go Upstairs</Link>
            <span aria-hidden="true" />
            <button ref={exteriorActionRef} type="button" onClick={() => showView("exterior")}>
              Step Outside
            </button>
          </>
        ) : (
          <button ref={exteriorActionRef} type="button" onClick={() => showView("lobby")}>
            Return to Lobby
          </button>
        )}
      </nav>
    </main>
  );
}
