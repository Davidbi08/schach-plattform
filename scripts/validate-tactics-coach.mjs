import assert from "node:assert/strict";
import {
  getTacticsCoachExplanation,
  getTacticsCoachHint,
  getTacticsCoachTheme,
} from "../lib/tactics-coach.ts";

assert.equal(getTacticsCoachTheme(["endgame", "fork"]), "fork", "Prefer the tactical motif over the general game phase.");

const forkHints = [1, 2, 3].map((level) => getTacticsCoachHint(["fork"], level));
assert.equal(new Set(forkHints).size, 3, "Each hint level should add a distinct prompt.");
assert.ok(forkHints.every((hint) => !/[a-h][1-8][a-h][1-8]/.test(hint)), "Hints should not disclose a move.");
assert.match(getTacticsCoachExplanation(["fork"]), /mehrere gegnerische Ziele/);
assert.match(getTacticsCoachExplanation(["unknown"]), /Lösungsvariante/);

console.log("Validated local tactic hints and motif explanations.");
