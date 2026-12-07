"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { ROUTES } from "../routes";
import styles from "./GrandLobbyExperience.module.css";
import ArchitecturalScene, { type SceneHotspot } from "./scenes/ArchitecturalScene";

const SCENES = {
  landing: {
    label: "Upper Landing",
    src: "/images/Grand-Lobby-Reverse.webp",
    alt: "From the upper landing, the staircase descends toward the reception desk and the Grand Lobby doors.",
  },
  passage: {
    label: "Quiet Passage",
    src: "/images/loft/the-loft-awaits.webp",
    alt: "A lamplit passage beneath exposed rafters. Through The Loft's partly open door are a microphone and a window overlooking the city.",
  },
  interior: {
    label: "The Loft",
    src: "/images/loft/the-loft-resident-musicians.webp",
    alt: "Four musicians play guitar, sing, drum, and play bass beside wide windows under timber rafters, with the city beyond.",
  },
} as const;

type View = keyof typeof SCENES;

const ENTER_LOFT = {
  href: `${ROUTES.loft}?view=interior`,
  label: "Enter The Loft",
} as const;
const PASSAGE_HREF = `${ROUTES.loft}?view=passage` as const;

const NAVIGATION = {
  landing: {
    primary: { href: PASSAGE_HREF, label: "Continue to Quiet Passage" },
    secondary: { href: ROUTES.lobby, label: "Return to Lobby" },
  },
  passage: {
    primary: ENTER_LOFT,
    secondary: { href: ROUTES.loft, label: "Return to Upper Landing" },
  },
  interior: {
    primary: { href: PASSAGE_HREF, label: "Return to Quiet Passage" },
  },
} as const;

const DOORWAY_HOTSPOTS: SceneHotspot[] = [
  {
    ...ENTER_LOFT,
    id: "loft-doorway",
    narrowLabelAlign: "end",
    bounds: { left: 67, top: 33, width: 14, height: 39 },
  },
];

export default function LoftExperience({ view }: { view: View }) {
  const scene = SCENES[view];
  const navigation = NAVIGATION[view];
  const previousView = useRef(view);
  const primaryAction = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    primaryAction.current?.focus({ preventScroll: true });
  }, [view]);

  return (
    <main
      data-hotel-atmosphere="interior"
      className={styles.lobby}
      style={{ "--lobby-backdrop": `url('${scene.src}')` } as CSSProperties}
    >
      <div className={styles.backdrop} aria-hidden="true" />
      <div className={styles.shade} aria-hidden="true" />

      <header className={styles.heading}>
        <p>Hotel Feverna</p>
        <h1>{scene.label}</h1>
      </header>

      <div className={`${styles.sceneArea} ${styles.loftSceneArea}`}>
        <ArchitecturalScene
          sceneId={`loft-${view}`}
          sceneLabel={scene.label}
          imageSrc={scene.src}
          imageAlt={scene.alt}
          imageWidth={1672}
          imageHeight={941}
          hotspots={view === "passage" ? DOORWAY_HOTSPOTS : []}
          priority={view === "landing"}
        />
      </div>

      <nav className={styles.directory} aria-label="The Loft navigation">
        <Link ref={primaryAction} href={navigation.primary.href} scroll={false}>
          {navigation.primary.label}
        </Link>
        {"secondary" in navigation ? (
          <>
            <span aria-hidden="true" />
            <Link href={navigation.secondary.href}>
              {navigation.secondary.label}
            </Link>
          </>
        ) : null}
      </nav>
    </main>
  );
}
