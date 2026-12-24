"use client";

import { ChangeEvent, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { ChessPieceIcon } from "@/components/chess-piece";
import {
  analyzePlayedMoves,
  formatEngineScore,
  getMoveQualityLabel,
  parseStockfishBestMove,
  parseStockfishInfoLine,
  uciLineToSan,
  type AnalyzedMove,
  type EngineLine,
  type PositionAnalysis,
} from "@/lib/chess/stockfish-analysis";

const START_FEN = new Chess().fen();
const ANALYSIS_DEPTHS = [8, 12, 16, 20] as const;
const MAX_CACHED_POSITIONS = 400;

type AnalysisRequest = { key: string; fen: string; depth: number };
type ActiveAnalysis = {
  request: AnalysisRequest;
  lines: Map<number, EngineLine>;
  timeout: ReturnType<typeof setTimeout>;
};

function getAnalysisKey(fen: string, depth: number) {
  return `${depth}:${fen}`;
}

function getMoveNumber(ply: number, color: "w" | "b") {
  return `${Math.ceil(ply / 2)}${color === "w" ? "." : "…"}`;
}

function qualityStyle(move: AnalyzedMove) {
  if (move.quality === "blunder") return "text-red-300";
  if (move.quality === "mistake") return "text-orange-200";
  if (move.quality === "inaccuracy") return "text-amber-200";
  return "text-[#e7ca66]";
}

function effectStyle(category: string) {
  if (category === "Initiative übernommen") return "text-emerald-200";
  if (category === "Verteidigungsressource") return "text-sky-200";
  return "text-[#e7ca66]";
}

export default function AnalysePage() {
  const [pgnInput, setPgnInput] = useState("");
  const [moves, setMoves] = useState<string[]>([]);
  const [positions, setPositions] = useState<string[]>([START_FEN]);
  const [moveIndex, setMoveIndex] = useState(0);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [promotionPending, setPromotionPending] = useState<{ from: Square; to: Square } | null>(null);
  const [notice, setNotice] = useState("");
  const [engineReady, setEngineReady] = useState(false);
  const [analyzingKey, setAnalyzingKey] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState("");
  const [analysisDepth, setAnalysisDepth] = useState<number>(12);
  const [positionCache, setPositionCache] = useState<Map<string, PositionAnalysis>>(() => new Map());
  const [liveAnalysis, setLiveAnalysis] = useState<{ key: string; analysis: PositionAnalysis } | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const engineReadyRef = useRef(false);
  const activeAnalysisRef = useRef<ActiveAnalysis | null>(null);
  const queuedAnalysesRef = useRef<AnalysisRequest[]>([]);
  const desiredAnalysisKeyRef = useRef<string | null>(null);
  const stoppingRef = useRef(false);
  const timedOutKeyRef = useRef<string | null>(null);
  const positionCacheRef = useRef(positionCache);

  const currentFen = positions[moveIndex] ?? START_FEN;
  const previousFen = moveIndex > 0 ? positions[moveIndex - 1] : null;
  const game = useMemo(() => new Chess(currentFen), [currentFen]);
  const board = game.board();
  const legalTargets = selectedSquare
    ? game.moves({ square: selectedSquare, verbose: true }).map((move) => move.to)
    : [];
  const currentAnalysisKey = getAnalysisKey(currentFen, analysisDepth);
  const currentAnalysis = positionCache.get(currentAnalysisKey)
    ?? (liveAnalysis?.key === currentAnalysisKey ? liveAnalysis.analysis : null);

  const analyzedMoves = useMemo(() => {
    const result = new Map<number, AnalyzedMove>();
    moves.forEach((san, index) => {
      const before = positionCache.get(getAnalysisKey(positions[index], analysisDepth));
      const after = positionCache.get(getAnalysisKey(positions[index + 1], analysisDepth));
      if (!before || !after) return;
      const [move] = analyzePlayedMoves(
        [san],
        [positions[index], positions[index + 1]],
        [before, after],
      );
      if (move) result.set(index + 1, move);
    });
    return result;
  }, [analysisDepth, moves, positionCache, positions]);
  const selectedMove = analyzedMoves.get(moveIndex) ?? null;

  const rememberAnalysis = useCallback((key: string, analysis: PositionAnalysis) => {
    const next = new Map(positionCacheRef.current);
    next.delete(key);
    next.set(key, analysis);
    if (next.size > MAX_CACHED_POSITIONS) {
      const oldest = next.keys().next().value;
      if (oldest) next.delete(oldest);
    }
    positionCacheRef.current = next;
    setPositionCache(next);
    if (desiredAnalysisKeyRef.current === key) {
      setAnalyzingKey(null);
      setLiveAnalysis(null);
    }
  }, []);

  const startNextAnalysis = useCallback(() => {
    const worker = workerRef.current;
    if (!worker || !engineReadyRef.current || activeAnalysisRef.current || stoppingRef.current) return;

    while (queuedAnalysesRef.current.length > 0) {
      const request = queuedAnalysesRef.current.shift();
      if (!request || positionCacheRef.current.has(request.key)) continue;

      const position = new Chess(request.fen);
      if (position.isCheckmate() || position.isDraw()) {
        const analysis: PositionAnalysis = {
          lines: [{
            depth: request.depth,
            multipv: 1,
            score: position.isCheckmate()
              ? { type: "mate", value: 0 }
              : { type: "cp", value: 0 },
            pv: [],
          }],
          bestMove: "0000",
        };
        rememberAnalysis(request.key, analysis);
        continue;
      }

      const timeout = setTimeout(() => {
        if (activeAnalysisRef.current?.request.key !== request.key) return;
        timedOutKeyRef.current = request.key;
        stoppingRef.current = true;
        if (desiredAnalysisKeyRef.current === request.key) {
          setAnalysisError("Stockfish hat die Stellung nicht rechtzeitig ausgewertet.");
          setAnalyzingKey(null);
        }
        worker.postMessage("stop");
      }, 30_000);
      activeAnalysisRef.current = { request, lines: new Map(), timeout };
      setLiveAnalysis(null);
      worker.postMessage(`position fen ${request.fen}`);
      worker.postMessage(`go depth ${request.depth}`);
      return;
    }
  }, [rememberAnalysis]);

  function requestSelectedAnalysis(fen: string, beforeFen: string | null, depth: number) {
    const currentRequest = { key: getAnalysisKey(fen, depth), fen, depth };
    desiredAnalysisKeyRef.current = currentRequest.key;
    setAnalysisError("");

    const requests = [currentRequest];
    if (beforeFen && beforeFen !== fen) {
      requests.push({ key: getAnalysisKey(beforeFen, depth), fen: beforeFen, depth });
    }
    for (const request of requests) {
      const position = new Chess(request.fen);
      if (!position.isCheckmate() && !position.isDraw()) continue;
      rememberAnalysis(request.key, {
        lines: [{
          depth,
          multipv: 1,
          score: position.isCheckmate()
            ? { type: "mate", value: 0 }
            : { type: "cp", value: 0 },
          pv: [],
        }],
        bestMove: "0000",
      });
    }

    const currentCached = positionCacheRef.current.has(currentRequest.key);
    setAnalyzingKey(currentCached ? null : currentRequest.key);
    setLiveAnalysis(null);

    const active = activeAnalysisRef.current;
    queuedAnalysesRef.current = requests.filter((request) =>
      !positionCacheRef.current.has(request.key) && request.key !== active?.request.key
    );
    if (active && !requests.some((request) => request.key === active.request.key) && !stoppingRef.current) {
      stoppingRef.current = true;
      workerRef.current?.postMessage("stop");
    }
    startNextAnalysis();
  }

  const scheduleSelectedAnalysis = useEffectEvent((fen: string, beforeFen: string | null, depth: number) => {
    requestSelectedAnalysis(fen, beforeFen, depth);
  });

  useEffect(() => {
    const timer = window.setTimeout(
      () => scheduleSelectedAnalysis(currentFen, previousFen, analysisDepth),
      0,
    );
    return () => window.clearTimeout(timer);
  }, [analysisDepth, currentFen, previousFen, engineReady]);

  useEffect(() => {
    let worker: Worker | undefined;
    try {
      worker = new Worker("/stockfish/stockfish-19-lite-single.js");
      workerRef.current = worker;
      worker.onmessage = (event: MessageEvent<string>) => {
        const text = String(event.data);
        if (text.includes("uciok")) {
          worker?.postMessage("setoption name Threads value 1");
          worker?.postMessage("setoption name Hash value 16");
          worker?.postMessage("setoption name MultiPV value 3");
          worker?.postMessage("isready");
        }
        if (text.includes("readyok")) {
          engineReadyRef.current = true;
          setEngineReady(true);
          startNextAnalysis();
        }

        const active = activeAnalysisRef.current;
        const info = parseStockfishInfoLine(text);
        if (info && active) {
          const previous = active.lines.get(info.multipv);
          if (!previous || info.depth >= previous.depth) active.lines.set(info.multipv, info);
          if (desiredAnalysisKeyRef.current === active.request.key) {
            const lines = [...active.lines.values()].sort((a, b) => a.multipv - b.multipv);
            setLiveAnalysis({
              key: active.request.key,
              analysis: { lines, bestMove: lines.find((line) => line.multipv === 1)?.pv[0] ?? "0000" },
            });
          }
        }

        const bestMove = parseStockfishBestMove(text);
        if (!bestMove || !active) return;
        clearTimeout(active.timeout);
        activeAnalysisRef.current = null;
        const wasTimedOut = timedOutKeyRef.current === active.request.key;
        timedOutKeyRef.current = null;
        stoppingRef.current = false;
        const lines = [...active.lines.values()].sort((a, b) => a.multipv - b.multipv);
        if (!wasTimedOut && lines.length > 0) {
          rememberAnalysis(active.request.key, { lines, bestMove });
        } else if (desiredAnalysisKeyRef.current === active.request.key) {
          setAnalyzingKey(null);
          setLiveAnalysis(null);
          if (!wasTimedOut) setAnalysisError("Stockfish hat keine auswertbare Stellung zurückgegeben.");
        }
        startNextAnalysis();
      };
      worker.onerror = (event) => {
        console.error("Stockfish-Web-Worker ist fehlgeschlagen:", event.message);
        const active = activeAnalysisRef.current;
        if (active) clearTimeout(active.timeout);
        activeAnalysisRef.current = null;
        queuedAnalysesRef.current = [];
        stoppingRef.current = false;
        engineReadyRef.current = false;
        setEngineReady(false);
        setAnalyzingKey(null);
        setAnalysisError("Stockfish konnte nicht geladen werden. Bitte lade die Seite neu.");
      };
      worker.postMessage("uci");
    } catch (error) {
      console.error("Stockfish-Web-Worker konnte nicht gestartet werden:", error);
      queueMicrotask(() => {
        if (!workerRef.current) setAnalysisError("Dieser Browser konnte Stockfish nicht starten.");
      });
    }

    return () => {
      const currentAnalysis = activeAnalysisRef.current;
      if (currentAnalysis) clearTimeout(currentAnalysis.timeout);
      activeAnalysisRef.current = null;
      queuedAnalysesRef.current = [];
      workerRef.current = null;
      engineReadyRef.current = false;
      worker?.terminate();
    };
  }, [rememberAnalysis, startNextAnalysis]);

  const loadPgn = useCallback((source: string) => {
    try {
      const parsed = new Chess();
      parsed.loadPgn(source);
      const headers = parsed.header();
      const replay = new Chess(headers.FEN || START_FEN);
      const sanMoves = parsed.history();
      const nextPositions = [replay.fen()];
      sanMoves.forEach((san) => {
        replay.move(san);
        nextPositions.push(replay.fen());
      });
      setPgnInput(source);
      setMoves(sanMoves);
      setPositions(nextPositions);
      setMoveIndex(sanMoves.length);
      setSelectedSquare(null);
      setPromotionPending(null);
      setNotice("");
      setAnalysisError("");
    } catch {
      setNotice("Die PGN konnte nicht gelesen werden. Bitte prüfe die Zugnotation.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const sharedPgn = new URLSearchParams(window.location.search).get("pgn");
      if (sharedPgn) loadPgn(sharedPgn);
    });
    return () => { active = false; };
  }, [loadPgn]);

  function commitMove(from: Square, to: Square, promotion?: "q" | "r" | "b" | "n") {
    const next = new Chess(currentFen);
    try {
      const played = next.move({ from, to, promotion });
      const nextPositions = positions.slice(0, moveIndex + 1);
      nextPositions.push(next.fen());
      const nextMoves = moves.slice(0, moveIndex);
      nextMoves.push(played.san);
      setPositions(nextPositions);
      setMoves(nextMoves);
      setMoveIndex(nextMoves.length);
      setPgnInput(nextMoves.map((san, index) =>
        (index % 2 === 0 ? `${Math.floor(index / 2) + 1}. ` : "") + san
      ).join(" "));
      setSelectedSquare(null);
      setPromotionPending(null);
      setNotice("");
      return true;
    } catch {
      return false;
    }
  }

  function playMove(from: Square, to: Square) {
    if (game.isGameOver()) return false;
    const movingPiece = game.get(from);
    const isLegalMove = game.moves({ square: from, verbose: true }).some((move) => move.to === to);
    if (!isLegalMove) return false;
    const reachesLastRank = movingPiece?.type === "p"
      && ((movingPiece.color === "w" && to[1] === "8") || (movingPiece.color === "b" && to[1] === "1"));
    if (reachesLastRank) {
      setPromotionPending({ from, to });
      return true;
    }
    return commitMove(from, to);
  }

  function handleSquareClick(square: Square) {
    const piece = game.get(square);
    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }
      if (piece?.color === game.turn()) {
        setSelectedSquare(square);
        return;
      }
      if (playMove(selectedSquare, square)) return;
    }
    if (piece?.color === game.turn()) setSelectedSquare(square);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>, target: Square) {
    event.preventDefault();
    const from = event.dataTransfer.getData("text/plain") as Square;
    if (from) playMove(from, target);
  }

  function handlePgnFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    void file.text().then((text) => loadPgn(text)).catch(() => {
      setNotice("Die PGN-Datei konnte nicht gelesen werden.");
    });
    event.target.value = "";
  }

  function navigateToMove(index: number) {
    setMoveIndex(Math.max(0, Math.min(moves.length, index)));
    setSelectedSquare(null);
  }

  function resetGame() {
    setPgnInput("");
    setMoves([]);
    setPositions([START_FEN]);
    setMoveIndex(0);
    setSelectedSquare(null);
    setPromotionPending(null);
    setNotice("");
    setAnalysisError("");
  }

  const promotionColor = promotionPending ? game.get(promotionPending.from)?.color ?? "w" : "w";
  const currentLines = currentAnalysis?.lines ?? [];
  const currentTurn = game.turn();
  const isCurrentPositionAnalyzing = analyzingKey === currentAnalysisKey;
  const engineStatus = engineReady ? "Bereit" : "Startet";
  const moveRows = Array.from({ length: Math.ceil(moves.length / 2) }, (_, index) => index);

  return (
    <main className="min-h-screen bg-[#090b0e] px-3 pb-28 pt-4 text-white sm:px-5 sm:pt-6 md:pb-8">
      <div className="mx-auto max-w-6xl">
        {promotionPending && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-labelledby="analysis-promotion-title">
            <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#111316] p-5">
              <h2 id="analysis-promotion-title" className="text-lg font-semibold">Bauernumwandlung</h2>
              <p className="mt-1 text-sm text-neutral-400">Figur auswählen</p>
              <div className="mt-4 grid grid-cols-4 gap-2">
                {(["q", "r", "b", "n"] as const).map((piece) => (
                  <button key={piece} type="button" onClick={() => commitMove(promotionPending.from, promotionPending.to, piece)} className="flex flex-col items-center rounded-lg border border-white/10 bg-[#090b0e] p-3 hover:border-[#d4af37]">
                    <span className="h-10 w-10"><ChessPieceIcon color={promotionColor} type={piece} /></span>
                    <span className="mt-1 text-xs">{{ q: "Dame", r: "Turm", b: "Läufer", n: "Springer" }[piece]}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setPromotionPending(null)} className="mt-4 w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-neutral-300 hover:bg-[#1b1d21]">Abbrechen</button>
            </div>
          </div>
        )}

        <header className="mb-4">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Analyse</h1>
        </header>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(330px,0.92fr)] lg:gap-7">
          <section aria-label="Schachbrett und Zugliste" className="min-w-0">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="text-neutral-300">{game.isGameOver() ? "Partie beendet" : `${game.turn() === "w" ? "Weiß" : "Schwarz"} am Zug`}</span>
              <span className="text-neutral-500">{moves.length ? `Stellung ${moveIndex} von ${moves.length}` : "Ausgangsstellung"}</span>
            </div>
            <div className="chessboard-frame mx-auto grid aspect-square w-full max-w-[600px] grid-cols-8 grid-rows-8 overflow-hidden">
              {board.flatMap((row, rowIndex) => row.map((piece, colIndex) => {
                const light = (rowIndex + colIndex) % 2 === 1;
                const square = `${String.fromCharCode(97 + colIndex)}${8 - rowIndex}` as Square;
                const isSelected = selectedSquare === square;
                const isTarget = legalTargets.includes(square);
                return (
                  <div
                    key={square}
                    role="button"
                    tabIndex={0}
                    aria-label={`${square}${piece ? `, ${piece.color === "w" ? "weiße" : "schwarze"} ${piece.type}` : ""}`}
                    onClick={() => handleSquareClick(square)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleSquareClick(square);
                      }
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => handleDrop(event, square)}
                    className={`relative flex aspect-square select-none items-center justify-center ${light ? "chessboard-light" : "chessboard-dark"}${isSelected ? " ring-4 ring-inset ring-amber-300" : ""}`}
                  >
                    {piece && (
                      <span
                        draggable={piece.color === game.turn() && !game.isGameOver()}
                        onDragStart={(event) => {
                          event.dataTransfer.setData("text/plain", square);
                          setSelectedSquare(square);
                        }}
                        onDragEnd={() => setSelectedSquare(null)}
                        className="absolute inset-0 flex cursor-grab items-center justify-center active:cursor-grabbing"
                      >
                        <ChessPieceIcon color={piece.color} type={piece.type} />
                      </span>
                    )}
                    {isTarget && <span aria-hidden="true" className={`pointer-events-none absolute h-3 w-3 rounded-full ${piece ? "chessboard-capture-target" : "chessboard-move-target"}`} />}
                    {colIndex === 0 && <span aria-hidden="true" className={`pointer-events-none absolute left-1 top-0.5 text-[9px] font-bold ${light ? "text-[#8a7028]" : "text-white"}`}>{8 - rowIndex}</span>}
                    {rowIndex === 7 && <span aria-hidden="true" className={`pointer-events-none absolute bottom-0 right-1 text-[9px] font-bold ${light ? "text-[#8a7028]" : "text-white"}`}>{String.fromCharCode(65 + colIndex)}</span>}
                  </div>
                );
              }))}
            </div>

            <div className="mx-auto mt-3 flex max-w-[600px] items-center justify-between gap-2">
              <div className="flex gap-1">
                <button type="button" onClick={() => navigateToMove(0)} disabled={moveIndex === 0} aria-label="Zum Partiebeginn" className="rounded border border-white/10 px-3 py-2 text-sm text-neutral-300 hover:bg-[#1b1d21] disabled:opacity-40">|←</button>
                <button type="button" onClick={() => navigateToMove(moveIndex - 1)} disabled={moveIndex === 0} aria-label="Ein Zug zurück" className="rounded border border-white/10 px-3 py-2 text-sm text-neutral-300 hover:bg-[#1b1d21] disabled:opacity-40">←</button>
              </div>
              <span className="text-sm tabular-nums text-neutral-400">{moveIndex} / {moves.length}</span>
              <div className="flex gap-1">
                <button type="button" onClick={() => navigateToMove(moveIndex + 1)} disabled={moveIndex >= moves.length} aria-label="Ein Zug vor" className="rounded border border-white/10 px-3 py-2 text-sm text-neutral-300 hover:bg-[#1b1d21] disabled:opacity-40">→</button>
                <button type="button" onClick={() => navigateToMove(moves.length)} disabled={moveIndex >= moves.length} aria-label="Zum letzten Zug" className="rounded border border-white/10 px-3 py-2 text-sm text-neutral-300 hover:bg-[#1b1d21] disabled:opacity-40">→|</button>
              </div>
              <button type="button" onClick={resetGame} className="rounded border border-white/10 px-3 py-2 text-xs text-neutral-300 hover:bg-[#1b1d21]">Neue Partie</button>
            </div>

            <div className="mt-4 border-t border-white/10 pt-3">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-medium text-neutral-300">Züge</h2>
                <span className="text-xs text-neutral-500">{moves.length} Halbzüge</span>
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                {moveRows.length === 0 && <p className="py-2 text-sm text-neutral-500">Noch keine Züge.</p>}
                {moveRows.map((row) => {
                  const indices = [row * 2, row * 2 + 1].filter((index) => index < moves.length);
                  return (
                    <div key={row} className="grid grid-cols-[2.4rem_minmax(0,1fr)_minmax(0,1fr)] items-stretch gap-1">
                      <span className="py-2 text-right text-xs tabular-nums text-neutral-500">{row + 1}.</span>
                      {indices.map((index) => {
                        const move = analyzedMoves.get(index + 1);
                        const selected = moveIndex === index + 1;
                        return (
                          <button
                            key={index}
                            type="button"
                            aria-current={selected ? "step" : undefined}
                            onClick={() => navigateToMove(index + 1)}
                            className={`flex min-w-0 items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm ${selected ? "bg-[#d4af37]/15 text-[#f0d978]" : "text-neutral-300 hover:bg-white/5"}`}
                          >
                            <span className="truncate font-mono">{moves[index]}</span>
                            {move && <span className={`shrink-0 text-[10px] ${qualityStyle(move)}`} title={getMoveQualityLabel(move)}>{formatEngineScore(move.evaluationAfter, new Chess(positions[index + 1]).turn())}</span>}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <aside className="min-w-0">
            <section aria-label="Automatische Stockfish-Analyse" className="border-y border-white/10 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-medium text-neutral-300">Stockfish</h2>
                  <p className="mt-0.5 text-xs text-neutral-500">Lokal im Browser · {engineStatus}</p>
                </div>
                <label className="flex items-center gap-2 text-xs text-neutral-400">
                  Tiefe
                  <select value={analysisDepth} onChange={(event) => setAnalysisDepth(Number(event.target.value))} className="rounded border border-white/10 bg-[#111316] px-2 py-1.5 text-sm text-white focus:border-[#d4af37] focus:outline-none">
                    {ANALYSIS_DEPTHS.map((depth) => <option key={depth} value={depth}>{depth}</option>)}
                  </select>
                </label>
              </div>

              <div className="mt-4 flex items-baseline gap-3" aria-live="polite">
                <p className="text-3xl font-semibold tabular-nums tracking-tight text-[#e7ca66]">
                  {currentAnalysis
                    ? game.isCheckmate()
                      ? `Matt für ${currentTurn === "w" ? "Schwarz" : "Weiß"}`
                      : currentAnalysis.lines[0]
                        ? formatEngineScore(currentAnalysis.lines[0].score, currentTurn)
                        : "—"
                    : "—"}
                </p>
                <span className="text-xs text-neutral-500">
                  {isCurrentPositionAnalyzing
                    ? <span role="status">Analysiert · Tiefe {currentLines[0]?.depth ?? "…"}</span>
                    : currentAnalysis?.lines[0] ? `Tiefe ${currentAnalysis.lines[0].depth}` : "Wartet auf Engine"}
                </span>
              </div>

              {analysisError && <p role="alert" className="mt-2 text-sm text-red-300">{analysisError}</p>}

              <div className="mt-3 divide-y divide-white/5">
                {currentAnalysis?.lines.map((line, index) => {
                  const san = uciLineToSan(currentFen, line.pv);
                  return (
                    <div key={line.multipv} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 py-2 text-sm">
                      <span className={index === 0 ? "text-[#e7ca66]" : "text-neutral-500"}>{index === 0 ? "Bester Zug" : `Alternative ${index}`}</span>
                      <span className="min-w-0 break-words font-mono text-neutral-200">{san.join(" ") || (game.isGameOver() ? "Partie beendet" : "—")}</span>
                    </div>
                  );
                })}
                {!currentAnalysis && !analysisError && <p className="py-2 text-sm text-neutral-500">{engineReady ? "Stellung wird ausgewertet …" : "Engine wird geladen …"}</p>}
              </div>
              <p className="mt-2 text-[11px] text-neutral-600">
                Stockfish 19 Lite · <a href="/stockfish/README.txt" target="_blank" rel="noreferrer" className="underline decoration-neutral-700 hover:text-neutral-400">GPLv3 und Quellcode</a>
              </p>
            </section>

            <section aria-label="Bewertung des ausgewählten Zuges" className="border-b border-white/10 py-4">
              {selectedMove ? (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-mono text-base font-semibold text-white">{getMoveNumber(selectedMove.ply, selectedMove.color)} {selectedMove.san}</h2>
                    <span className={`text-xs font-semibold uppercase tracking-wide ${qualityStyle(selectedMove)}`}>{getMoveQualityLabel(selectedMove)}</span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    Verlust {selectedMove.centipawnLoss} cp · nach dem Zug {formatEngineScore(selectedMove.evaluationAfter, new Chess(positions[moveIndex]).turn())}
                  </p>
                  <div className="mt-4 border-l border-[#d4af37]/50 pl-3">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">Zugwirkung</p>
                    {selectedMove.categories.length > 0 ? (
                      <div className="mt-1.5 space-y-1.5">
                        {selectedMove.categories.map((effect) => (
                          <div key={effect.category}>
                            <p className={`text-sm font-medium ${effectStyle(effect.category)}`}>{effect.category}</p>
                            <p className="mt-0.5 text-sm leading-5 text-neutral-300">{effect.explanation}</p>
                          </div>
                        ))}
                      </div>
                    ) : <p className="mt-1.5 text-sm leading-5 text-neutral-500">Keine eindeutige Wirkung aus Stellung und Engine-Daten ableitbar.</p>}
                  </div>
                  {selectedMove.bestMove && selectedMove.bestMove !== selectedMove.san && (
                    <p className="mt-4 text-sm text-neutral-400">
                      Bessere Fortsetzung vor dem Zug: <span className="font-mono text-[#e7ca66]">{selectedMove.bestMove}</span>
                      {selectedMove.variation.length > 1 && <span className="ml-1 text-xs text-neutral-500">({selectedMove.variation.join(" ")})</span>}
                    </p>
                  )}
                </>
              ) : moveIndex > 0 ? (
                <>
                  <h2 className="text-sm font-medium text-neutral-300">{getMoveNumber(moveIndex, new Chess(positions[moveIndex - 1]).turn())} {moves[moveIndex - 1]}</h2>
                  <p className="mt-2 text-sm text-neutral-500">Vergleiche der Vor- und Folgestellung wird berechnet …</p>
                </>
              ) : (
                <>
                  <h2 className="text-sm font-medium text-neutral-300">Zugbewertung</h2>
                  <p className="mt-2 text-sm text-neutral-500">Wähle einen Zug aus der Liste oder spiele einen Zug auf dem Brett.</p>
                </>
              )}
            </section>

            <section aria-label="PGN importieren" className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-medium text-neutral-300">Partie laden</h2>
                <label className="cursor-pointer rounded border border-[#d4af37]/40 px-3 py-1.5 text-xs font-medium text-[#e7ca66] hover:bg-[#d4af37]/10">
                  PGN-Datei auswählen
                  <input type="file" accept=".pgn,application/x-chess-pgn,text/plain" onChange={handlePgnFile} className="sr-only" />
                </label>
              </div>
              <textarea
                value={pgnInput}
                onChange={(event) => setPgnInput(event.target.value)}
                placeholder="PGN hier einfügen"
                rows={3}
                aria-label="PGN-Partie einfügen"
                className="mt-3 w-full resize-y rounded border border-white/10 bg-[#111316] px-3 py-2 font-mono text-xs text-white outline-none placeholder:text-neutral-600 focus:border-[#d4af37]"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                {notice ? <p role="status" className="text-xs text-neutral-400">{notice}</p> : <span />}
                <button type="button" onClick={() => loadPgn(pgnInput)} disabled={!pgnInput.trim()} className="shrink-0 rounded bg-[#c4a341] px-3 py-2 text-xs font-semibold text-[#11100b] hover:bg-[#ddc46a] disabled:cursor-not-allowed disabled:opacity-40">Partie laden</button>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
