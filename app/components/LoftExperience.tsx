"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef } from "react";
import { ROUTES } from "../routes";
import styles from "./GrandLobbyExperience.module.css";
import LoftListening from "./LoftListening";
import listeningStyles from "./LoftListening.module.css";
import ArchitecturalScene, { type SceneHotspot } from "./scenes/ArchitecturalScene";
import SceneBackdrop from "./scenes/SceneBackdrop";

const SCENES = {
  landing: {
    label: "Upper Landing",
    src: "/images/lobby-reverse-v2.webp",
    alt: "From the Upper Landing, a blue-carpeted staircase descends toward the back of the reception desk and the Grand Lobby doors.",
    width: 1671,
    height: 941,
  },
  hallway: {
    label: "Second-Floor Hallway",
    src: "/images/second-floor-hallway-v7.webp",
    alt: "A wide wood-paneled hallway with red flowers on a pedestal table, an arched door on the left, and the lit Skyline Lounge entrance to the right.",
    width: 1670,
    height: 942,
  },
  passage: {
    label: "Quiet Passage",
    src: "/images/loft/the-loft-awaits.webp",
    alt: "A lamplit passage beneath exposed rafters. Through The Loft's partly open door are a microphone and a window overlooking the city.",
    width: 1672,
    height: 941,
  },
  interior: {
    label: "Across the Room",
    src: "/images/loft/the-loft-across-the-room.webp",
    alt: "From the doorway, four musicians play together across an attic room, with chairs, rugs, and warm lamps beneath the rafters and a dusk skyline beyond the windows.",
    width: 1672,
    height: 941,
  },
  near: {
    label: "Near the Musicians",
    src: "/images/loft/the-loft-resident-musicians.webp",
    alt: "Four musicians play guitar, sing, drum, and play bass beside wide windows under timber rafters, with the city beyond.",
    width: 1672,
    height: 941,
  },
} as const;

type View = keyof typeof SCENES;

const ENTER_LOFT = {
  href: `${ROUTES.loft}?view=interior`,
  label: "Enter The Loft",
} as const;
const PASSAGE_HREF = `${ROUTES.loft}?view=passage` as const;
const MOVE_CLOSER = {
  href: `${ROUTES.loft}?view=near`,
  label: "Move Closer",
} as const;
const RETURN_TO_PASSAGE = {
  href: PASSAGE_HREF,
  label: "Return to Quiet Passage",
} as const;
const RETURN_TO_LOBBY = { href: ROUTES.lobby, label: "Return to Lobby" } as const;
const RETURN_TO_LANDING = { href: ROUTES.loft, label: "Return to Upper Landing" } as const;
const ENTER_SKYLINE = { href: ROUTES.skylineLounge, label: "Enter Skyline Lounge" } as const;
const ENTER_PASSAGE = { href: PASSAGE_HREF, label: "Continue to Quiet Passage" } as const;

const NAVIGATION = {
  landing: [
    { href: ROUTES.secondFloorHallway, label: "Continue to Second-Floor Hallway" },
    RETURN_TO_LOBBY,
  ],
  hallway: [ENTER_SKYLINE, ENTER_PASSAGE, RETURN_TO_LANDING],
  passage: [
    ENTER_LOFT,
    { href: ROUTES.secondFloorHallway, label: "Return to Second-Floor Hallway" },
  ],
  interior: [MOVE_CLOSER, RETURN_TO_PASSAGE],
  near: [{ href: ENTER_LOFT.href, label: "Step Back" }, RETURN_TO_PASSAGE],
} as const;

const HOTSPOTS: Record<View, SceneHotspot[]> = {
  landing: [
    {
      ...RETURN_TO_LOBBY,
      id: "lobby-staircase",
      bounds: { left: 36, top: 76, width: 28, height: 23 },
    },
  ],
  hallway: [
    {
      ...ENTER_SKYLINE,
      id: "skyline-lounge-doorway",
      narrowLabelAlign: "end",
      bounds: { left: 79.5, top: 34, width: 15, height: 47 },
    },
    {
      ...ENTER_PASSAGE,
      id: "quiet-passage-doorway",
      bounds: { left: 34.5, top: 35.5, width: 9, height: 26 },
    },
    {
      ...RETURN_TO_LANDING,
      id: "back-toward-landing",
      bounds: { left: 35, top: 77, width: 10, height: 21 },
    },
  ],
  passage: [
    {
      ...ENTER_LOFT,
      id: "loft-doorway",
      narrowLabelAlign: "end",
      bounds: { left: 67, top: 33, width: 14, height: 39 },
    },
  ],
  interior: [
    {
      ...MOVE_CLOSER,
      id: "loft-musicians",
      bounds: { left: 36, top: 40, width: 29, height: 25 },
    },
  ],
  near: [],
};

export default function LoftExperience({ view }: { view: View }) {
  const scene = SCENES[view];
  const navigation = NAVIGATION[view];
  const isInLoft = view === "interior" || view === "near";
  const previousView = useRef(view);
  const primaryAction = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    primaryAction.current?.focus({ preventScroll: true });
  }, [view]);

  return (
    <main data-hotel-atmosphere="interior" className={styles.lobby}>
      <SceneBackdrop imageSrc={scene.src} />

      <header className={styles.heading}>
        <p>{isInLoft ? "The Loft" : "Upper Floor"}</p>
        <h1>{scene.label}</h1>
      </header>

      <div className={`${styles.sceneArea} ${styles.loftSceneArea} ${listeningStyles.sceneWithPlayer}`}>
        <ArchitecturalScene
          sceneId={`loft-${view}`}
          sceneLabel={scene.label}
          imageSrc={scene.src}
          imageAlt={scene.alt}
          imageWidth={scene.width}
          imageHeight={scene.height}
          hotspots={HOTSPOTS[view]}
          priority={view === "landing"}
        />
        {isInLoft ? <LoftListening /> : null}
      </div>

      <nav
        className={styles.directory}
        aria-label={isInLoft ? "The Loft navigation" : `${scene.label} navigation`}
      >
        {navigation.map(({ href, label }, index) => (
          <Fragment key={href}>
            {index > 0 ? <span aria-hidden="true" /> : null}
            <Link ref={index === 0 ? primaryAction : undefined} href={href} scroll={index > 0}>
              {label}
            </Link>
          </Fragment>
        ))}
      </nav>
    </main>
  );
}
