import assert from "node:assert/strict";
import {
  getTacticsDifficultyOption,
  getTacticsPlacementRatingChange,
  getTacticsRatingChange,
  scaleTacticsRatingChange,
} from "../lib/tactics-elo.ts";

const easyOffset = getTacticsDifficultyOption(-200).offset;
const normalOffset = getTacticsDifficultyOption(0).offset;
const hardOffset = getTacticsDifficultyOption(200).offset;

assert.equal(getTacticsDifficultyOption(-100).label, "Einfach");
assert.equal(getTacticsDifficultyOption(0).label, "Normal");
assert.equal(getTacticsDifficultyOption(100).label, "Schwer");
assert.equal(getTacticsRatingChange(1500, 1700, true), 0, "Keep the default rating range unchanged.");
assert.equal(getTacticsRatingChange(1500, 1700, true, 300), 18, "Allow the harder task's Elo range.");

const easyGain = scaleTacticsRatingChange(getTacticsRatingChange(1500, 1300, true, 300), easyOffset);
const normalGain = scaleTacticsRatingChange(getTacticsRatingChange(1500, 1500, true, 300), normalOffset);
const hardGain = scaleTacticsRatingChange(getTacticsRatingChange(1500, 1700, true, 300), hardOffset);
assert.deepEqual([easyGain, normalGain, hardGain], [5, 12, 27]);
assert.ok(easyGain < normalGain && normalGain < hardGain, "Higher difficulty should award more Elo.");
assert.deepEqual([
  getTacticsPlacementRatingChange(true, easyOffset),
  getTacticsPlacementRatingChange(true, normalOffset),
  getTacticsPlacementRatingChange(true, hardOffset),
], [225, 300, 450]);
assert.equal(getTacticsPlacementRatingChange(false, hardOffset), -450);

console.log("Validated difficulty labels and Elo rewards.");
