import Image from "next/image";
import styles from "../GrandLobbyExperience.module.css";
import { SCENE_IMAGE_SIZES } from "./ArchitecturalScene";

export default function SceneBackdrop({ imageSrc }: { imageSrc: string }) {
  return (
    <>
      <Image
        className={styles.backdrop}
        src={imageSrc}
        alt=""
        fill
        sizes={SCENE_IMAGE_SIZES}
        loading="eager"
        aria-hidden="true"
      />
      <div className={styles.shade} aria-hidden="true" />
    </>
  );
}
