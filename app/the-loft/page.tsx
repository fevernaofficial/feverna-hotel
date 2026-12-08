import type { Metadata } from "next";
import LoftExperience from "../components/LoftExperience";

export const metadata: Metadata = {
  title: "The Loft | Hotel Feverna",
  description:
    "Follow a quiet passage to The Loft, where four resident musicians make music together at Hotel Feverna.",
};

export default async function LoftPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const { view } = await searchParams;
  const scene =
    view === "hallway" || view === "passage" || view === "interior" || view === "near"
      ? view
      : "landing";
  return (
    <LoftExperience view={scene} />
  );
}
