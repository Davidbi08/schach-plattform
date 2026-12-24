import { Chess, type Square } from "chess.js";

export type EngineScore = {
  type: "cp" | "mate";
  value: number;
};

export type EngineLine = {
  depth: number;
  multipv: number;
  score: EngineScore;
  pv: string[];
};

export type PositionAnalysis = {
  lines: EngineLine[];
  bestMove: string;
};

export type MoveQuality = "good" | "inaccuracy" | "mistake" | "blunder";

export type AnalyzedMove = {
  ply: number;
  color: "w" | "b";
  san: string;
  bestMove: string;
  variation: string[];
  evaluationBefore: EngineScore;
  evaluationAfter: EngineScore;
  depthBefore: number;
  depthAfter: number;
  centipawnLoss: number;
  quality: MoveQuality;
  categories: MoveInsight[];
  explanation: string;
};

export type RatingEstimate = {
  dwz: number;
  fideElo: number;
  confidence: "Sehr unsicher" | "Unsicher";
};

export type MoveInsightCategory =
  | "Taktisch starker Zug"
  | "Strategisch starker Zug"
  | "Figurenaktivierung"
  | "Verteidigungsressource"
  | "Initiative übernommen";

export type MoveInsight = {
  category: MoveInsightCategory;
  explanation: string;
};

const MATE_SCORE = 100_000;
const MIN_INSIGHT_DEPTH = 8;
const PIECE_NAMES: Record<string, string> = {
  b: "Der Läufer",
  n: "Der Springer",
  q: "Die Dame",
  r: "Der Turm",
};

export function parseStockfishInfoLine(line: string): EngineLine | null {
  if (!line.startsWith("info ")) return null;

  const depth = Number(line.match(/\bdepth (\d+)/)?.[1]);
  const multipv = Number(line.match(/\bmultipv (\d+)/)?.[1] ?? "1");
  const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)/);
  if (!Number.isInteger(depth) || depth < 1 || !Number.isInteger(multipv) || multipv < 1 || !scoreMatch) {
    return null;
  }

  const pv = line.match(/\bpv (.+)$/)?.[1]?.trim().split(/\s+/) ?? [];
  return {
    depth,
    multipv,
    score: { type: scoreMatch[1] as EngineScore["type"], value: Number(scoreMatch[2]) },
    pv,
  };
}

export function parseStockfishBestMove(line: string): string | null {
  const match = line.match(/^bestmove ([a-h][1-8][a-h][1-8][qrbn]?|0000|none|\(none\))(?:\s|$)/i);
  return match?.[1]?.toLowerCase() ?? null;
}

export function scoreToWhiteCentipawns(score: EngineScore, sideToMove: "w" | "b") {
  const sideToMoveScore = score.type === "cp"
    ? score.value
    : score.value === 0
      ? -MATE_SCORE
      : Math.sign(score.value) * (MATE_SCORE - Math.abs(score.value));
  return sideToMove === "w" ? sideToMoveScore : -sideToMoveScore;
}

export function formatEngineScore(score: EngineScore, sideToMove: "w" | "b") {
  if (score.type === "mate") {
    const whiteScore = scoreToWhiteCentipawns(score, sideToMove);
    const side = whiteScore > 0 ? "Weiß" : "Schwarz";
    return `Matt in ${Math.abs(score.value)} für ${side}`;
  }
  const whiteScore = scoreToWhiteCentipawns(score, sideToMove) / 100;
  return `${whiteScore > 0 ? "+" : ""}${whiteScore.toFixed(2)}`;
}

export function classifyMoveLoss(centipawnLoss: number): MoveQuality {
  if (centipawnLoss < 50) return "good";
  if (centipawnLoss < 100) return "inaccuracy";
  if (centipawnLoss < 200) return "mistake";
  return "blunder";
}

export function getMoveQualityLabel(move: Pick<AnalyzedMove, "quality" | "centipawnLoss" | "bestMove" | "san">) {
  if (move.quality === "good") return move.centipawnLoss < 20 ? "Präziser Zug" : "Solider Zug";
  if (move.quality === "inaccuracy") return "Ungenaue Entscheidung";
  if (move.quality === "mistake") {
    return move.bestMove && move.bestMove !== move.san ? "Verpasste Chance" : "Fehler";
  }
  return "Schwerer Fehler";
}

export function calculateMoveAccuracy(moves: AnalyzedMove[], color: "w" | "b") {
  const playerMoves = moves.filter((move) => move.color === color);
  if (playerMoves.length === 0) return null;
  const preciseMoves = playerMoves.filter((move) => move.centipawnLoss < 50).length;
  return Math.round((preciseMoves / playerMoves.length) * 1000) / 10;
}

export function estimatePlayerRatings(
  moves: Pick<AnalyzedMove, "color" | "centipawnLoss">[],
  color: "w" | "b",
): RatingEstimate {
  const playerMoves = moves.filter((move) => move.color === color);
  const averageLoss = playerMoves.length === 0
    ? 0
    : playerMoves.reduce((total, move) => total + Math.max(0, Math.min(move.centipawnLoss, 1000)), 0) / playerMoves.length;
  const sampleWeight = playerMoves.length / (playerMoves.length + 24);
  const shrinkEstimate = (prior: number, baseline: number, slope: number) => {
    const engineEstimate = Math.max(400, Math.min(2800, baseline - slope * Math.log1p(averageLoss / 25)));
    return Math.round(prior + (engineEstimate - prior) * sampleWeight);
  };

  return {
    dwz: shrinkEstimate(1200, 2400, 300),
    fideElo: shrinkEstimate(1250, 2450, 310),
    confidence: playerMoves.length < 20 ? "Sehr unsicher" : "Unsicher",
  };
}

export function uciLineToSan(fen: string, uciMoves: string[]) {
  const position = new Chess(fen);
  const sanMoves: string[] = [];

  for (const uciMove of uciMoves) {
    const match = uciMove.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/i);
    if (!match) break;
    try {
      const move = position.move({
        from: match[1] as Square,
        to: match[2] as Square,
        ...(match[3] ? { promotion: match[3].toLowerCase() } : {}),
      });
      sanMoves.push(move.san);
    } catch {
      break;
    }
  }

  return sanMoves;
}

function squareCenterDistance(square: Square) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return Math.abs(file - 3.5) + Math.abs(rank - 3.5);
}

function getMoveInsights({
  positionBefore,
  positionAfter,
  playedMove,
  beforeScore,
  afterScore,
  centipawnLoss,
  depthBefore,
  depthAfter,
}: {
  positionBefore: Chess;
  positionAfter: Chess;
  playedMove: ReturnType<Chess["move"]>;
  beforeScore: EngineScore;
  afterScore: EngineScore;
  centipawnLoss: number;
  depthBefore: number;
  depthAfter: number;
}): MoveInsight[] {
  if (depthBefore < MIN_INSIGHT_DEPTH || depthAfter < MIN_INSIGHT_DEPTH) return [];

  const insights: MoveInsight[] = [];
  const reliableMove = centipawnLoss < 50;

  if (reliableMove && positionBefore.isCheck()) {
    insights.push({
      category: "Verteidigungsressource",
      explanation: "Der Zug beantwortet ein Schachgebot mit einem legalen Zug.",
    });
  }

  if (reliableMove && (playedMove.isCapture() || playedMove.isPromotion() || playedMove.san.includes("+") || playedMove.san.includes("#"))) {
    const tacticalExplanation = playedMove.san.includes("#")
      ? "Der Zug setzt den gegnerischen König matt."
      : playedMove.san.includes("+")
        ? "Der Zug setzt den gegnerischen König unter Schach."
        : playedMove.isCapture()
          ? "Der Zug schlägt eine gegnerische Figur."
          : "Der Zug wandelt einen Bauern um.";
    insights.push({ category: "Taktisch starker Zug", explanation: tacticalExplanation });
  }

  if (reliableMove && (playedMove.isKingsideCastle() || playedMove.isQueensideCastle())) {
    insights.push({
      category: "Strategisch starker Zug",
      explanation: "Die Rochade bringt den König in Sicherheit und entwickelt den Turm.",
    });
  } else if (reliableMove && playedMove.piece === "p" && ["d", "e"].includes(playedMove.to[0])) {
    insights.push({
      category: "Strategisch starker Zug",
      explanation: `Der Bauer besetzt das zentrale Feld ${playedMove.to}.`,
    });
  }

  if (
    reliableMove
    && playedMove.piece in PIECE_NAMES
    && squareCenterDistance(playedMove.to) < squareCenterDistance(playedMove.from)
  ) {
    insights.push({
      category: "Figurenaktivierung",
      explanation: `${PIECE_NAMES[playedMove.piece]} rückt näher an die Brettmitte.`,
    });
  }

  if (beforeScore.type === "cp" && afterScore.type === "cp") {
    const beforeFromMover = scoreToWhiteCentipawns(beforeScore, positionBefore.turn())
      * (positionBefore.turn() === "w" ? 1 : -1);
    const afterFromMover = scoreToWhiteCentipawns(afterScore, positionAfter.turn())
      * (positionBefore.turn() === "w" ? 1 : -1);
    const improvement = Math.round(afterFromMover - beforeFromMover);
    if (improvement >= 50) {
      insights.push({
        category: "Initiative übernommen",
        explanation: `Stockfish bewertet die Stellung aus Sicht von ${positionBefore.turn() === "w" ? "Weiß" : "Schwarz"} nach dem Zug um ${(improvement / 100).toFixed(2)} besser.`,
      });
    }
  }

  return insights;
}

export function analyzePlayedMoves(
  moves: string[],
  positions: string[],
  positionAnalyses: PositionAnalysis[],
): AnalyzedMove[] {
  if (positions.length !== moves.length + 1 || positionAnalyses.length !== positions.length) {
    throw new Error("Die Zugfolge und Stellungen passen nicht zusammen.");
  }

  return moves.map((san, index) => {
    const before = positionAnalyses[index].lines.find((line) => line.multipv === 1);
    const after = positionAnalyses[index + 1].lines.find((line) => line.multipv === 1);
    if (!before || !after) throw new Error(`Stockfish-Bewertung für Zug ${index + 1} fehlt.`);

    const positionBefore = new Chess(positions[index]);
    const mover = positionBefore.turn();
    const moverSign = mover === "w" ? 1 : -1;
    const beforeScore = scoreToWhiteCentipawns(before.score, mover) * moverSign;
    const afterSideToMove = new Chess(positions[index + 1]).turn();
    const afterScore = scoreToWhiteCentipawns(after.score, afterSideToMove) * moverSign;
    const centipawnLoss = Math.max(0, Math.round(beforeScore - afterScore));
    const bestMove = uciLineToSan(positions[index], before.pv.slice(0, 1))[0] ?? "";
    const playedMove = new Chess(positions[index]).move(san);
    const positionAfter = new Chess(positions[index + 1]);
    const categories = getMoveInsights({
      positionBefore,
      positionAfter,
      playedMove,
      beforeScore: before.score,
      afterScore: after.score,
      centipawnLoss,
      depthBefore: before.depth,
      depthAfter: after.depth,
    });

    return {
      ply: index + 1,
      color: mover,
      san,
      bestMove,
      variation: uciLineToSan(positions[index], before.pv),
      evaluationBefore: before.score,
      evaluationAfter: after.score,
      depthBefore: before.depth,
      depthAfter: after.depth,
      centipawnLoss,
      quality: classifyMoveLoss(centipawnLoss),
      categories,
      explanation: categories.length
        ? categories.map((insight) => `${insight.category}: ${insight.explanation}`).join(" ")
        : "Keine eindeutige Zugwirkung sicher ableitbar.",
    };
  });
}
