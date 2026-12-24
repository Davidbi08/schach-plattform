import assert from "node:assert/strict";
import { Chess } from "chess.js";
import {
  analyzePlayedMoves,
  calculateMoveAccuracy,
  classifyMoveLoss,
  estimatePlayerRatings,
  formatEngineScore,
  getMoveQualityLabel,
  parseStockfishBestMove,
  parseStockfishInfoLine,
  scoreToWhiteCentipawns,
  uciLineToSan,
} from "../lib/chess/stockfish-analysis.ts";

const parsed = parseStockfishInfoLine("info depth 14 multipv 2 score cp -37 nodes 1000 pv e7e5 g1f3");
assert.deepEqual(parsed, {
  depth: 14,
  multipv: 2,
  score: { type: "cp", value: -37 },
  pv: ["e7e5", "g1f3"],
});
assert.equal(parseStockfishInfoLine("info depth 10 score mate 3 pv e2e4")?.score.type, "mate");
assert.equal(parseStockfishInfoLine("info string ready"), null);
assert.equal(parseStockfishBestMove("bestmove e2e4 ponder e7e5"), "e2e4");
assert.equal(parseStockfishBestMove("bestmove 0000"), "0000");
assert.equal(parseStockfishBestMove("bestmove (none)"), "(none)");
assert.equal(scoreToWhiteCentipawns({ type: "cp", value: 125 }, "b"), -125);
assert.equal(scoreToWhiteCentipawns({ type: "mate", value: 3 }, "b"), -99_997);
assert.equal(scoreToWhiteCentipawns({ type: "mate", value: 0 }, "w"), -100_000);
assert.equal(formatEngineScore({ type: "mate", value: -4 }, "w"), "Matt in 4 für Schwarz");
assert.equal(classifyMoveLoss(49), "good");
assert.equal(classifyMoveLoss(50), "inaccuracy");
assert.equal(classifyMoveLoss(100), "mistake");
assert.equal(classifyMoveLoss(200), "blunder");
assert.equal(getMoveQualityLabel({ quality: "good", centipawnLoss: 0, bestMove: "e4", san: "e4" }), "Präziser Zug");
assert.equal(getMoveQualityLabel({ quality: "mistake", centipawnLoss: 140, bestMove: "Nf3", san: "a3" }), "Verpasste Chance");
assert.equal(getMoveQualityLabel({ quality: "mistake", centipawnLoss: 140, bestMove: "a3", san: "a3" }), "Fehler");
assert.equal(getMoveQualityLabel({ quality: "blunder", centipawnLoss: 240, bestMove: "Nf3", san: "a3" }), "Schwerer Fehler");
assert.equal(calculateMoveAccuracy([], "w"), null);
assert.deepEqual(estimatePlayerRatings([], "w"), {
  dwz: 1200,
  fideElo: 1250,
  confidence: "Sehr unsicher",
});
assert.deepEqual(uciLineToSan(new Chess().fen(), ["e2e4", "e7e5", "g1f3"]), ["e4", "e5", "Nf3"]);

const game = new Chess();
const moves = ["e4", "e5"];
const positions = [game.fen()];
for (const san of moves) {
  game.move(san);
  positions.push(game.fen());
}
const positionAnalyses = [
  { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 100 }, pv: ["e2e4"] }], bestMove: "e2e4" },
  { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: -100 }, pv: ["g8f6"] }], bestMove: "g8f6" },
  { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 200 }, pv: ["g1f3"] }], bestMove: "g1f3" },
];
const moveAnalysis = analyzePlayedMoves(moves, positions, positionAnalyses);
assert.equal(moveAnalysis.length, 2);
assert.equal(moveAnalysis[0].color, "w");
assert.equal(moveAnalysis[0].bestMove, "e4");
assert.equal(moveAnalysis[0].quality, "good");
assert.ok(moveAnalysis[0].categories.some((insight) => insight.category === "Strategisch starker Zug"));
assert.match(moveAnalysis[0].explanation, /Strategisch starker Zug/);
assert.equal(moveAnalysis[1].color, "b");
assert.equal(moveAnalysis[1].quality, "mistake");
assert.equal(getMoveQualityLabel(moveAnalysis[1]), "Verpasste Chance");
assert.equal(calculateMoveAccuracy(moveAnalysis, "w"), 100);
assert.equal(calculateMoveAccuracy(moveAnalysis, "b"), 0);
const shortRatingEstimate = estimatePlayerRatings(moveAnalysis, "w");
assert.equal(shortRatingEstimate.confidence, "Sehr unsicher");
assert.notEqual(shortRatingEstimate.dwz, shortRatingEstimate.fideElo);
assert.ok(shortRatingEstimate.dwz >= 1200 && shortRatingEstimate.dwz < 1500);
const longAccurateEstimate = estimatePlayerRatings([
  ...Array.from({ length: 20 }, () => ({ color: "w", centipawnLoss: 0 })),
], "w");
assert.equal(longAccurateEstimate.confidence, "Unsicher");
assert.ok(longAccurateEstimate.dwz > shortRatingEstimate.dwz);
assert.ok(estimatePlayerRatings([
  ...Array.from({ length: 20 }, () => ({ color: "w", centipawnLoss: 200 })),
], "w").dwz < estimatePlayerRatings([
  ...Array.from({ length: 20 }, () => ({ color: "w", centipawnLoss: 0 })),
], "w").dwz);

const activationGame = new Chess();
activationGame.move("Nf3");
const activationAnalysis = analyzePlayedMoves(
  ["Nf3"],
  [new Chess().fen(), activationGame.fen()],
  [
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 0 }, pv: ["g1f3"] }], bestMove: "g1f3" },
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 0 }, pv: ["d7d5"] }], bestMove: "d7d5" },
  ],
);
assert.ok(activationAnalysis[0].categories.some((insight) => insight.category === "Figurenaktivierung"));

const capturePosition = new Chess();
capturePosition.move("e4");
capturePosition.move("d5");
const captureAfter = new Chess(capturePosition.fen());
captureAfter.move("exd5");
const captureAnalysis = analyzePlayedMoves(
  ["exd5"],
  [capturePosition.fen(), captureAfter.fen()],
  [
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 0 }, pv: ["e4d5"] }], bestMove: "e4d5" },
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 0 }, pv: ["d8d5"] }], bestMove: "d8d5" },
  ],
);
assert.ok(captureAnalysis[0].categories.some((insight) => insight.category === "Taktisch starker Zug"));
assert.match(captureAnalysis[0].explanation, /schlägt eine gegnerische Figur/);

const checkedPosition = new Chess("4k3/8/8/8/8/8/4r3/4K3 w - - 0 1");
assert.equal(checkedPosition.isCheck(), true);
const defenseSan = checkedPosition.moves()[0];
const defenseMove = checkedPosition.move(defenseSan);
const defensePosition = new Chess(defenseMove.after);
const defenseAnalysis = analyzePlayedMoves(
  [defenseSan],
  [defenseMove.before, defenseMove.after],
  [
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 0 }, pv: [`${defenseMove.from}${defenseMove.to}`] }], bestMove: `${defenseMove.from}${defenseMove.to}` },
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 0 }, pv: ["e8e7"] }], bestMove: "e8e7" },
  ],
);
assert.ok(defenseAnalysis[0].categories.some((insight) => insight.category === "Verteidigungsressource"));
assert.equal(defensePosition.isCheck(), false);

const blunderGame = new Chess();
blunderGame.move("a3");
const blunderAnalysis = analyzePlayedMoves(
  ["a3"],
  [new Chess().fen(), blunderGame.fen()],
  [
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 0 }, pv: ["e2e4"] }], bestMove: "e2e4" },
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 250 }, pv: ["e7e5"] }], bestMove: "e7e5" },
  ],
);
assert.equal(getMoveQualityLabel(blunderAnalysis[0]), "Schwerer Fehler");

const initiativeGame = new Chess();
initiativeGame.move("e4");
const initiativePosition = new Chess(initiativeGame.fen());
const initiativeAnalysis = analyzePlayedMoves(
  ["e4"],
  [new Chess().fen(), initiativeGame.fen()],
  [
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 0 }, pv: ["e2e4"] }], bestMove: "e2e4" },
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: -60 }, pv: ["e7e5"] }], bestMove: "e7e5" },
  ],
);
assert.ok(initiativeAnalysis[0].categories.some((insight) => insight.category === "Initiative übernommen"));
assert.equal(initiativePosition.turn(), "b");

const shallowAnalysis = analyzePlayedMoves(
  ["e4"],
  [new Chess().fen(), initiativeGame.fen()],
  [
    { lines: [{ depth: 7, multipv: 1, score: { type: "cp", value: 0 }, pv: ["e2e4"] }], bestMove: "e2e4" },
    { lines: [{ depth: 10, multipv: 1, score: { type: "cp", value: 0 }, pv: ["e7e5"] }], bestMove: "e7e5" },
  ],
);
assert.deepEqual(shallowAnalysis[0].categories, []);
assert.match(shallowAnalysis[0].explanation, /Keine eindeutige Zugwirkung/);

assert.throws(() => analyzePlayedMoves(moves, positions.slice(1), positionAnalyses), /passen nicht zusammen/);

console.log("Validated Stockfish parsing, move-quality labels, accuracy, and uncertain rating estimates.");
