import { HomeDashboard } from "@/components/home-dashboard";
import openingDatabaseData from "@/lib/opening-database.json";
import endgameExercises from "@/lib/endgame-exercises.json";
import rulesData from "@/lib/chess-rules.json";
import checkmateData from "@/lib/checkmate-training.json";
import { openingRepertoire, type Opening } from "@/lib/opening-repertoire";

export default function Home() {
  const openings = [...openingRepertoire, ...(openingDatabaseData as Opening[])];
  const progressTotals = {
    opening: openings.reduce((total, opening) => total + opening.variants.length * 2, 0),
    endgame: endgameExercises.categories.reduce((total, category) => total + category.puzzles.length, 0),
    basics: rulesData.length,
    mate: checkmateData.length,
  };

  return <HomeDashboard progressTotals={progressTotals} />;
}
