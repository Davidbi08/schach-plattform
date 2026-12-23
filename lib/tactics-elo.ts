export const TACTICS_DIFFICULTY_OPTIONS = [
  { label: "Einfach", offset: -200, multiplier: 0.75 },
  { label: "Normal", offset: 0, multiplier: 1 },
  { label: "Schwer", offset: 200, multiplier: 1.5 },
] as const;

export function getTacticsDifficultyOption(offset: number) {
  if (offset < 0) return TACTICS_DIFFICULTY_OPTIONS[0];
  if (offset > 0) return TACTICS_DIFFICULTY_OPTIONS[2];
  return TACTICS_DIFFICULTY_OPTIONS[1];
}

export function scaleTacticsRatingChange(change: number, offset: number): number {
  return Math.round(change * getTacticsDifficultyOption(offset).multiplier);
}

export function getTacticsPlacementRatingChange(solved: boolean, offset: number): number {
  return scaleTacticsRatingChange(solved ? 300 : -300, offset);
}

export function getTacticsRatingChange(
  userRating: number,
  puzzleRating: number,
  solved: boolean,
  maxRatingDifference = 100,
): number {
  if (Math.abs(puzzleRating - userRating) > maxRatingDifference) return 0;
  const expectedScore = 1 / (1 + 10 ** ((puzzleRating - userRating) / 400));
  return Math.round(24 * ((solved ? 1 : 0) - expectedScore));
}
