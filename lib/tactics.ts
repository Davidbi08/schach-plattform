import puzzleData from "./tactics-data.json";
export { getTacticsRatingChange } from "./tactics-elo";

export type TacticsPuzzle = {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
  setupMove?: string;
};

export const tacticsPuzzles: TacticsPuzzle[] = puzzleData;
export const tacticsPreviewFen = tacticsPuzzles[0].fen;

export function getTacticsPuzzleForRating(rating: number, recent: string[]): TacticsPuzzle {
  const unseen = tacticsPuzzles.filter((puzzle) => !recent.includes(puzzle.id));
  const available = unseen.length > 0 ? unseen : tacticsPuzzles;
  return available.reduce((closest, puzzle) => (
    Math.abs(puzzle.rating - rating) < Math.abs(closest.rating - rating) ? puzzle : closest
  ));
}

export function chooseTacticsPuzzle(
  rating: number,
  recent: string[],
  preferredThemes: string[] = [],
): TacticsPuzzle {
  const unseen = tacticsPuzzles.filter((puzzle) => !recent.includes(puzzle.id));
  const available = unseen.length > 0 ? unseen : tacticsPuzzles;
  const preferred = new Set(preferredThemes);
  const nearby = available.filter((puzzle) => Math.abs(puzzle.rating - rating) <= 100);
  const matching = preferred.size > 0
    ? nearby.filter((puzzle) => puzzle.themes.some((theme) => preferred.has(theme)))
    : [];
  if (matching.length > 0) return matching[Math.floor(Math.random() * matching.length)];
  if (nearby.length > 0) return nearby[Math.floor(Math.random() * nearby.length)];
  const closestDistance = Math.min(...available.map((puzzle) => Math.abs(puzzle.rating - rating)));
  const candidates = available.filter((puzzle) => Math.abs(puzzle.rating - rating) === closestDistance);

  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function getTacticsTheme(themes: string[]): string {
  const labels: Record<string, string> = {
    advancedPawn: "Bauernumwandlung",
    anastasiaMate: "Anastasia-Matt",
    attraction: "Ablenkung",
    backRankMate: "Grundreihenmatt",
    cornerMate: "Eckenmatt",
    crushing: "Entscheidender Vorteil",
    deflection: "Ablenkung",
    discoveredAttack: "Doppelangriff",
    discoveredCheck: "Abzugsschach",
    endgame: "Endspiel",
    exposedKing: "Königsangriff",
    fork: "Gabel",
    hangingPiece: "Ungedeckte Figur",
    middlegame: "Mittelspiel",
    opening: "Eröffnung",
    pin: "Fesselung",
    pillsburysMate: "Pillsbury-Matt",
    promotion: "Umwandlung",
    sacrifice: "Opfer",
    skewer: "Spieß",
    trappedPiece: "Eingesperrte Figur",
  };
  const mate = themes.find((theme) => /^mateIn\d+$/.test(theme));
  if (mate) return `Matt in ${mate.slice("mateIn".length)}`;

  const theme = themes.find((candidate) => labels[candidate]) ?? themes[0];
  return labels[theme] ?? "Taktische Kombination";
}

export function getTacticsDifficulty(rating: number): string {
  if (rating < 600) return "Grundlagen";
  if (rating < 1200) return "Leicht";
  if (rating < 1800) return "Mittel";
  if (rating < 2400) return "Anspruchsvoll";
  return "Schwer";
}
