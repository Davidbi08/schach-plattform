"use client";

import { ChangeEvent, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { ChessPieceIcon } from "@/components/chess-piece";
import { ChessScoreSheetImporter } from "@/components/chess-score-sheet-importer";
import {
  analyzePlayedMoves,
  calculateMoveAccuracy,
  estimatePlayerRatings,
  formatEngineScore,
  getMoveQualityLabel,
  parseStockfishBestMove,
  parseStockfishInfoLine,
  scoreToWhiteCentipawns,
  type AnalyzedMove,
  type EngineLine,
  type PositionAnalysis,
} from "@/lib/chess/stockfish-analysis";

const START_FEN = new Chess().fen();
const ANALYSIS_DEPTH = 12;
const MAX_CACHED_POSITIONS = 400;
type PageView = "start" | "overview" | "detail";
type PlayerNames = { white: string; black: string };

type AnalysisRequest = { key: string; fen: string; depth: number };
type ActiveAnalysis = {
  request: AnalysisRequest;
  lines: Map<number, EngineLine>;
  timeout: ReturnType<typeof setTimeout>;
};
type AnalysisWaiter = {
  resolve: (analysis: PositionAnalysis) => void;
  reject: (error: Error) => void;
};

function getAnalysisKey(fen: string, depth: number) {
  return `${depth}:${fen}`;
}

function qualityStyle(move: AnalyzedMove) {
  if (move.quality === "blunder") return "text-red-300";
  if (move.quality === "mistake") return "text-orange-200";
  if (move.quality === "inaccuracy") return "text-amber-200";
  return "text-[#e7ca66]";
}

function EvaluationBar({ score, sideToMove, compact = false }: { score: EngineLine["score"] | null; sideToMove: "w" | "b"; compact?: boolean }) {
  const whiteCentipawns = score ? scoreToWhiteCentipawns(score, sideToMove) : 0;
  const whiteShare = score?.type === "mate"
    ? whiteCentipawns > 0 ? 98 : 2
    : Math.max(4, Math.min(96, 50 + whiteCentipawns / 20));
  return (
    <div role="img" aria-label={`Bewertung zugunsten Weiß: ${Math.round(whiteShare)} Prozent`}>
      <div className={`flex justify-between text-neutral-500 ${compact ? "mb-0.5 text-[9px] lg:mb-1 lg:text-[10px]" : "mb-1 text-[10px]"}`}>
        <span>Schwarz</span>
        <span>Weiß</span>
      </div>
      <div className={`flex overflow-hidden rounded-sm bg-neutral-800 ${compact ? "h-1.5 lg:h-2" : "h-2"}`}>
        <div className="bg-neutral-700" style={{ width: `${100 - whiteShare}%` }} />
        <div className="bg-neutral-200" style={{ width: `${whiteShare}%` }} />
      </div>
    </div>
  );
}

export default function AnalysePage() {
  const [view, setView] = useState<PageView>("start");
  const [pgnInput, setPgnInput] = useState("");
  const [pgnExpanded, setPgnExpanded] = useState(false);
  const [scoreSheetExpanded, setScoreSheetExpanded] = useState(false);
  const [moves, setMoves] = useState<string[]>([]);
  const [positions, setPositions] = useState<string[]>([START_FEN]);
  const [moveIndex, setMoveIndex] = useState(0);
  const [players, setPlayers] = useState<PlayerNames>({ white: "Weiß", black: "Schwarz" });
  const [summaryMoves, setSummaryMoves] = useState<AnalyzedMove[]>([]);
  const [summaryProgress, setSummaryProgress] = useState<{ current: number; total: number } | null>(null);
  const [summaryError, setSummaryError] = useState("");
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [promotionPending, setPromotionPending] = useState<{ from: Square; to: Square } | null>(null);
  const [notice, setNotice] = useState("");
  const [engineReady, setEngineReady] = useState(false);
  const [analyzingKey, setAnalyzingKey] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState("");
  const [positionCache, setPositionCache] = useState<Map<string, PositionAnalysis>>(() => new Map());
  const [liveAnalysis, setLiveAnalysis] = useState<{ key: string; analysis: PositionAnalysis } | null>(null);
  const detailVisitedRef = useRef(false);
  const selectedDesktopMoveRef = useRef<HTMLButtonElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const engineReadyRef = useRef(false);
  const activeAnalysisRef = useRef<ActiveAnalysis | null>(null);
  const queuedAnalysesRef = useRef<AnalysisRequest[]>([]);
  const analysisWaitersRef = useRef<Map<string, AnalysisWaiter[]>>(new Map());
  const desiredAnalysisKeyRef = useRef<string | null>(null);
  const stoppingRef = useRef(false);
  const timedOutKeyRef = useRef<string | null>(null);
  const positionCacheRef = useRef(positionCache);
  const summaryRunRef = useRef(0);
  const summaryRunningRef = useRef(false);

  useEffect(() => {
    selectedDesktopMoveRef.current?.scrollIntoView({ block: "nearest" });
  }, [moveIndex, view]);

  const currentFen = positions[moveIndex] ?? START_FEN;
  const previousFen = moveIndex > 0 ? positions[moveIndex - 1] : null;
  const game = useMemo(() => new Chess(currentFen), [currentFen]);
  const board = game.board();
  const legalTargets = selectedSquare
    ? game.moves({ square: selectedSquare, verbose: true }).map((move) => move.to)
    : [];
  const currentAnalysisKey = getAnalysisKey(currentFen, ANALYSIS_DEPTH);
  const currentAnalysis = positionCache.get(currentAnalysisKey)
    ?? (liveAnalysis?.key === currentAnalysisKey ? liveAnalysis.analysis : null);

  const analyzedMoves = useMemo(() => {
    const result = new Map<number, AnalyzedMove>();
    moves.forEach((san, index) => {
      const before = positionCache.get(getAnalysisKey(positions[index], ANALYSIS_DEPTH));
      const after = positionCache.get(getAnalysisKey(positions[index + 1], ANALYSIS_DEPTH));
      if (!before || !after) return;
      const [move] = analyzePlayedMoves(
        [san],
        [positions[index], positions[index + 1]],
        [before, after],
      );
      if (move) result.set(index + 1, move);
    });
    return result;
  }, [moves, positionCache, positions]);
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
    const waiters = analysisWaitersRef.current.get(key) ?? [];
    analysisWaitersRef.current.delete(key);
    waiters.forEach((waiter) => waiter.resolve(analysis));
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

  const rejectAnalysisWaiters = useCallback((key: string, error: Error) => {
    const waiters = analysisWaitersRef.current.get(key) ?? [];
    analysisWaitersRef.current.delete(key);
    waiters.forEach((waiter) => waiter.reject(error));
  }, []);

  const requestPositionAnalysis = useCallback((fen: string, depth = ANALYSIS_DEPTH) => {
    const key = getAnalysisKey(fen, depth);
    const cached = positionCacheRef.current.get(key);
    if (cached) return Promise.resolve(cached);

    const position = new Chess(fen);
    if (position.isCheckmate() || position.isDraw()) {
      const terminalAnalysis: PositionAnalysis = {
        lines: [{
          depth,
          multipv: 1,
          score: position.isCheckmate() ? { type: "mate", value: 0 } : { type: "cp", value: 0 },
          pv: [],
        }],
        bestMove: "0000",
      };
      rememberAnalysis(key, terminalAnalysis);
      return Promise.resolve(terminalAnalysis);
    }

    const request = { key, fen, depth };
    return new Promise<PositionAnalysis>((resolve, reject) => {
      const waiters = analysisWaitersRef.current.get(key) ?? [];
      analysisWaitersRef.current.set(key, [...waiters, { resolve, reject }]);
      const isActive = activeAnalysisRef.current?.request.key === key;
      const isQueued = queuedAnalysesRef.current.some((queued) => queued.key === key);
      if (!isActive && !isQueued) queuedAnalysesRef.current.push(request);
      startNextAnalysis();
    });
  }, [rememberAnalysis, startNextAnalysis]);

  const requestSelectedAnalysis = useCallback((fen: string, beforeFen: string | null) => {
    const currentKey = getAnalysisKey(fen, ANALYSIS_DEPTH);
    desiredAnalysisKeyRef.current = currentKey;
    setAnalysisError("");
    setAnalyzingKey(positionCacheRef.current.has(currentKey) ? null : currentKey);
    setLiveAnalysis(null);

    const requests = [fen, ...(beforeFen && beforeFen !== fen ? [beforeFen] : [])];
    if (!summaryRunningRef.current) queuedAnalysesRef.current = [];
    for (const position of requests.reverse()) {
      const key = getAnalysisKey(position, ANALYSIS_DEPTH);
      if (positionCacheRef.current.has(key)) continue;
      const active = activeAnalysisRef.current;
      if (active?.request.key !== key && !queuedAnalysesRef.current.some((queued) => queued.key === key)) {
        queuedAnalysesRef.current.unshift({ key, fen: position, depth: ANALYSIS_DEPTH });
      }
    }

    const active = activeAnalysisRef.current;
    const requestedKeys = new Set(requests.map((position) => getAnalysisKey(position, ANALYSIS_DEPTH)));
    if (active && !requestedKeys.has(active.request.key) && !stoppingRef.current) {
      stoppingRef.current = true;
      workerRef.current?.postMessage("stop");
    }
    startNextAnalysis();
  }, [startNextAnalysis]);

  const scheduleSelectedAnalysis = useEffectEvent((fen: string, beforeFen: string | null) => {
    requestSelectedAnalysis(fen, beforeFen);
  });

  useEffect(() => {
    const timer = window.setTimeout(
      () => scheduleSelectedAnalysis(currentFen, previousFen),
      0,
    );
    return () => window.clearTimeout(timer);
  }, [currentFen, previousFen, engineReady]);

  useEffect(() => {
    const analysisWaiters = analysisWaitersRef.current;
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
        const bestLine = lines.find((line) => line.multipv === 1);
        const hasRequestedDepth = Boolean(bestLine && bestLine.depth >= active.request.depth);
        if (!wasTimedOut && hasRequestedDepth) {
          rememberAnalysis(active.request.key, { lines, bestMove });
        } else if (!wasTimedOut && (analysisWaitersRef.current.get(active.request.key)?.length ?? 0) > 0) {
          queuedAnalysesRef.current.unshift(active.request);
        } else {
          const error = wasTimedOut
            ? new Error("Stockfish hat die Stellung nicht rechtzeitig ausgewertet.")
            : new Error("Stockfish hat keine auswertbare Stellung zurückgegeben.");
          if (wasTimedOut || lines.length === 0) rejectAnalysisWaiters(active.request.key, error);
          if (desiredAnalysisKeyRef.current === active.request.key) {
            setAnalyzingKey(null);
            setLiveAnalysis(null);
            if (wasTimedOut || lines.length === 0) setAnalysisError(error.message);
          }
        }
        startNextAnalysis();
      };
      worker.onerror = (event) => {
        console.error("Stockfish-Web-Worker ist fehlgeschlagen:", event.message);
        const active = activeAnalysisRef.current;
        if (active) clearTimeout(active.timeout);
        activeAnalysisRef.current = null;
        queuedAnalysesRef.current = [];
        for (const key of analysisWaitersRef.current.keys()) {
          rejectAnalysisWaiters(key, new Error("Stockfish konnte nicht geladen werden."));
        }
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
      for (const key of analysisWaiters.keys()) {
        rejectAnalysisWaiters(key, new Error("Analyse wurde beendet."));
      }
      workerRef.current = null;
      engineReadyRef.current = false;
      worker?.terminate();
    };
  }, [rememberAnalysis, rejectAnalysisWaiters, startNextAnalysis]);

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
      setPgnExpanded(false);
      setMoves(sanMoves);
      setPositions(nextPositions);
      setMoveIndex(sanMoves.length);
      setPlayers({ white: headers.White || "Weiß", black: headers.Black || "Schwarz" });
      setSummaryMoves([]);
      setSummaryProgress(null);
      setSummaryError("");
      summaryRunRef.current += 1;
      summaryRunningRef.current = false;
      detailVisitedRef.current = false;
      setView("start");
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
      summaryRunRef.current += 1;
      summaryRunningRef.current = false;
      setSummaryMoves([]);
      setSummaryProgress(null);
      setSummaryError("");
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
    summaryRunRef.current += 1;
    summaryRunningRef.current = false;
    detailVisitedRef.current = false;
    setView("start");
    setPgnInput("");
    setPgnExpanded(false);
    setMoves([]);
    setPositions([START_FEN]);
    setMoveIndex(0);
    setPlayers({ white: "Weiß", black: "Schwarz" });
    setSummaryMoves([]);
    setSummaryProgress(null);
    setSummaryError("");
    setSelectedSquare(null);
    setPromotionPending(null);
    setNotice("");
    setAnalysisError("");
  }

  async function openOverview() {
    setView("overview");
    setSummaryError("");
    if (moves.length === 0) return;
    if (summaryMoves.length === moves.length || summaryRunningRef.current) return;

    const runId = ++summaryRunRef.current;
    summaryRunningRef.current = true;
    const movesToAnalyze = [...moves];
    const positionsToAnalyze = [...positions];
    setSummaryMoves([]);
    setSummaryProgress({ current: 0, total: positionsToAnalyze.length });
    try {
      const results: PositionAnalysis[] = [];
      for (let index = 0; index < positionsToAnalyze.length; index += 1) {
        if (runId !== summaryRunRef.current) return;
        setSummaryProgress({ current: index + 1, total: positionsToAnalyze.length });
        results.push(await requestPositionAnalysis(positionsToAnalyze[index]));
      }
      if (runId !== summaryRunRef.current) return;
      setSummaryMoves(analyzePlayedMoves(movesToAnalyze, positionsToAnalyze, results));
    } catch (error) {
      if (runId === summaryRunRef.current) {
        setSummaryError(error instanceof Error ? error.message : "Die Partie konnte nicht analysiert werden.");
      }
    } finally {
      if (runId === summaryRunRef.current) {
        summaryRunningRef.current = false;
        setSummaryProgress(null);
      }
    }
  }

  function openDetail() {
    if (!detailVisitedRef.current) {
      setMoveIndex(moves.length > 0 ? 1 : 0);
      detailVisitedRef.current = true;
    }
    setView("detail");
  }

  const promotionColor = promotionPending ? game.get(promotionPending.from)?.color ?? "w" : "w";
  const currentLines = currentAnalysis?.lines ?? [];
  const currentTurn = game.turn();
  const isCurrentPositionAnalyzing = analyzingKey === currentAnalysisKey;
  const whiteAccuracy = calculateMoveAccuracy(summaryMoves, "w");
  const blackAccuracy = calculateMoveAccuracy(summaryMoves, "b");
  const whiteRatings = estimatePlayerRatings(summaryMoves, "w");
  const blackRatings = estimatePlayerRatings(summaryMoves, "b");
  const isDetailView = view === "detail";
  const entryBoardSizeStyle = {
    width: "min(calc(100vw - 3rem), 42rem, calc(100dvh - 15rem))",
    height: "min(calc(100vw - 3rem), 42rem, calc(100dvh - 15rem))",
  };
  const currentMovePairStart = Math.floor(Math.max(0, moveIndex - 1) / 2) * 2;
  const lastMove = moveIndex > 0
    ? new Chess(positions[moveIndex - 1]).move(moves[moveIndex - 1])
    : null;
  const bestUci = currentLines[0]?.pv[0] ?? "";
  const arrowMove = view === "detail" && bestUci.match(/^([a-h][1-8])([a-h][1-8])/)
    ? { from: bestUci.slice(0, 2) as Square, to: bestUci.slice(2, 4) as Square }
    : null;
  const lastMoveUci = lastMove ? `${lastMove.from}${lastMove.to}${lastMove.promotion ?? ""}` : "";
  const showArrow = arrowMove && bestUci !== lastMoveUci;
  const scoreText = currentAnalysis?.lines[0]
    ? formatEngineScore(currentAnalysis.lines[0].score, currentTurn)
    : game.isCheckmate()
      ? `Matt für ${currentTurn === "w" ? "Schwarz" : "Weiß"}`
      : isCurrentPositionAnalyzing
        ? "…"
        : "—";

  return (
    <main className={isDetailView
      ? "min-h-[calc(100dvh-5rem)] overflow-x-hidden overflow-y-auto bg-[#090b0e] px-2 pb-20 pt-2 text-white sm:px-4 lg:h-[calc(100dvh-4rem)] lg:min-h-0 lg:overflow-hidden lg:pb-4"
      : "min-h-screen bg-[#090b0e] px-3 pb-28 pt-4 text-white sm:px-5 sm:pt-6 md:pb-8"}>
      <div className={isDetailView ? "mx-auto flex min-h-[calc(100dvh-10.5rem)] w-full max-w-6xl flex-col lg:h-full lg:min-h-0" : "mx-auto max-w-6xl"}>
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

        <header className="mb-2 flex shrink-0 items-center justify-between">
          <h1 className="text-lg font-semibold tracking-tight sm:text-xl">Analyse</h1>
          {isDetailView && <button type="button" onClick={() => void openOverview()} className="text-xs text-neutral-400 hover:text-[#e7ca66]">← Zurück</button>}
        </header>

        {view === "overview" ? (
          <section aria-label="Partieübersicht" className="mx-auto w-full max-w-5xl pt-2 md:pt-10">
            <div className="divide-y divide-white/10 md:grid md:grid-cols-2 md:gap-x-12 md:divide-y-0">
              {([
                { color: "w" as const, name: players.white, accuracy: whiteAccuracy, ratings: whiteRatings },
                { color: "b" as const, name: players.black, accuracy: blackAccuracy, ratings: blackRatings },
              ]).map((player) => (
                <div key={player.color} className="py-4 md:border-b md:border-white/10 md:py-8">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="truncate text-base font-medium md:text-2xl">{player.name}</h2>
                    <div className="flex shrink-0 items-baseline gap-2">
                      <span className="text-lg tabular-nums text-[#e7ca66] md:text-3xl">{player.accuracy === null ? "—" : `${player.accuracy.toFixed(1)} %`}</span>
                      <span className="text-[10px] text-amber-200/70 md:text-xs">{player.ratings.confidence}</span>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-4 md:mt-6 md:gap-8">
                    <div>
                      <p className="text-xs text-neutral-500 md:text-base">DWZ</p>
                      <p className="mt-0.5 text-lg tabular-nums text-neutral-200 md:text-3xl">≈ {player.ratings.dwz}</p>
                    </div>
                    <div>
                      <p className="text-xs text-neutral-500 md:text-base">FIDE-Elo</p>
                      <p className="mt-0.5 text-lg tabular-nums text-neutral-200 md:text-3xl">≈ {player.ratings.fideElo}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {summaryProgress && <p role="status" className="mt-3 text-xs text-neutral-400">Stockfish {summaryProgress.current}/{summaryProgress.total}</p>}
            {summaryError && <p role="alert" className="mt-3 text-sm text-red-300">{summaryError}</p>}
            <div className="mt-5 flex justify-between gap-4 md:mt-10">
              <button type="button" onClick={() => setView("start")} className="rounded border border-white/10 px-5 py-2.5 text-sm text-neutral-300 hover:border-[#d4af37]/50 md:px-8 md:py-4 md:text-base">← Zurück</button>
              <button type="button" onClick={openDetail} className="rounded bg-[#c4a341] px-8 py-2.5 text-sm font-semibold text-[#11100b] hover:bg-[#ddc46a] md:px-12 md:py-4 md:text-base">Weiter →</button>
            </div>
          </section>
        ) : (
          <div className={isDetailView ? "flex flex-col lg:min-h-0 lg:flex-1" : "mx-auto w-full max-w-[680px]"}>
            <section aria-label={isDetailView ? "Zug-für-Zug-Analyse" : "Partieeingabe"} className={isDetailView ? "flex flex-col gap-y-2 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.42fr)] lg:grid-rows-[auto_auto_auto_minmax(0,1fr)] lg:gap-x-6 lg:gap-y-3" : ""}>
              {isDetailView && (
                <div className="relative mx-auto mb-1 flex h-[7.5rem] w-full shrink-0 flex-col justify-center rounded-xl border border-[#d4af37]/45 bg-[#15171a] px-4 py-3 sm:h-32 lg:col-span-2 lg:row-start-1 lg:mb-0 lg:h-36 lg:px-6 lg:py-4">
                  {selectedMove ? (
                    <>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className={`text-base font-semibold sm:text-lg lg:text-xl ${qualityStyle(selectedMove)}`}>{getMoveQualityLabel(selectedMove)}</span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-base leading-6 text-white sm:text-lg sm:leading-7 lg:text-xl lg:leading-8">{selectedMove.explanation}</p>
                    </>
                  ) : (
                    <p className="text-base leading-6 text-neutral-300 sm:text-lg">{moveIndex === 0 ? "Startstellung" : "Engine-Analyse läuft …"}</p>
                  )}
                  <span aria-hidden="true" className="absolute -bottom-1 left-5 h-2 w-2 rotate-45 border-b border-r border-[#d4af37]/30 bg-[#15171a]" />
                </div>
              )}

              <div style={isDetailView ? undefined : { width: entryBoardSizeStyle.width, maxWidth: "100%" }} className={isDetailView ? "mx-auto mb-1 w-3/4 shrink-0 sm:w-4/5 lg:col-start-2 lg:row-start-2 lg:mb-0 lg:w-full" : "mx-auto mb-2 shrink-0"}>
                <div className="mb-1 flex items-baseline justify-between gap-3">
                  <span className="text-lg font-medium tabular-nums text-[#e7ca66] sm:text-xl lg:text-3xl" aria-live="polite">{scoreText}</span>
                  <span className="text-[10px] text-neutral-600">{isCurrentPositionAnalyzing ? `Stockfish · ${currentLines[0]?.depth ?? "…"}` : engineReady ? "Stockfish" : "Stockfish …"}</span>
                </div>
                <EvaluationBar score={currentLines[0]?.score ?? null} sideToMove={currentTurn} compact={isDetailView} />
                {analysisError && <p role="alert" className="mt-1 text-xs text-red-300">{analysisError}</p>}
              </div>

              <div className={isDetailView ? "flex shrink-0 items-center justify-center lg:col-start-1 lg:row-start-2 lg:row-span-3" : "flex justify-center"}>
                <div className={`chessboard-frame relative grid flex-none grid-cols-8 grid-rows-8 overflow-hidden${isDetailView ? " analysis-board-size" : ""}`} style={isDetailView ? undefined : entryBoardSizeStyle}>
                  {board.flatMap((row, rowIndex) => row.map((piece, colIndex) => {
                    const light = (rowIndex + colIndex) % 2 === 1;
                    const square = `${String.fromCharCode(97 + colIndex)}${8 - rowIndex}` as Square;
                    const isSelected = selectedSquare === square;
                    const isTarget = legalTargets.includes(square);
                    const isLastMove = lastMove && (lastMove.from === square || lastMove.to === square);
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
                        className={`relative flex aspect-square select-none items-center justify-center ${light ? "chessboard-light" : "chessboard-dark"}${isLastMove ? " ring-2 ring-inset ring-[#d4af37]/70" : ""}${isSelected ? " ring-4 ring-inset ring-amber-300" : ""}`}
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
                  {showArrow && arrowMove && (
                    <svg viewBox="0 0 1000 1000" className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Pfeil zum besten Engine-Zug">
                      <defs><marker id="best-move-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#d4af37" /></marker></defs>
                      <line
                        x1={(arrowMove.from.charCodeAt(0) - 97) * 125 + 62.5}
                        y1={(7 - Number(arrowMove.from[1]) + 1) * 125 + 62.5}
                        x2={(arrowMove.to.charCodeAt(0) - 97) * 125 + 62.5}
                        y2={(7 - Number(arrowMove.to[1]) + 1) * 125 + 62.5}
                        stroke="#d4af37"
                        strokeWidth="10"
                        strokeOpacity="0.7"
                        markerEnd="url(#best-move-arrow)"
                      />
                    </svg>
                  )}
                </div>
              </div>

              {isDetailView && (
                <>
                  <div className="my-1 flex shrink-0 items-center justify-center gap-8 lg:col-start-2 lg:row-start-3 lg:my-0">
                    <button type="button" onClick={() => navigateToMove(moveIndex - 1)} disabled={moveIndex === 0} className="rounded px-2 py-2 text-sm text-neutral-300 hover:text-[#e7ca66] disabled:opacity-40 sm:px-3 sm:text-base">← Zug zurück</button>
                    <button type="button" onClick={() => navigateToMove(moveIndex + 1)} disabled={moveIndex >= moves.length} className="rounded px-2 py-2 text-sm text-neutral-300 hover:text-[#e7ca66] disabled:opacity-40 sm:px-3 sm:text-base">Zug weiter →</button>
                  </div>
                  <div role="list" aria-label="Aktueller Zug" className="flex shrink-0 items-center justify-center gap-2 border-t border-white/10 pt-1 lg:hidden">
                    {[currentMovePairStart, currentMovePairStart + 1].filter((index) => index < moves.length).map((index) => {
                      const san = moves[index];
                      const selected = moveIndex === index + 1;
                      return (
                        <div key={`${index}-${san}`} role="listitem">
                          <button
                            type="button"
                            aria-label={`Zug ${index + 1}: ${san}`}
                            aria-current={selected ? "step" : undefined}
                            onClick={() => navigateToMove(index + 1)}
                            className={`rounded px-3 py-1 font-mono text-sm md:px-5 md:py-2 md:text-lg ${selected ? "bg-[#d4af37]/15 text-[#f0d978]" : "text-neutral-300 hover:bg-white/5"}`}
                          >
                            {san}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="hidden min-h-0 flex-col self-start rounded-lg border border-white/10 bg-[#0f1114] p-2 lg:col-start-2 lg:row-start-4 lg:flex">
                    <span className="mb-1 shrink-0 px-3 text-xs font-medium uppercase tracking-wide text-neutral-500">Züge</span>
                    <div role="list" aria-label="Partiezüge" className="min-h-0 max-h-[13.75rem] overflow-y-auto overscroll-contain [scrollbar-color:#555a62_#101317] [scrollbar-width:thin]">
                      {moves.map((san, index) => {
                        const selected = moveIndex === index + 1;
                        const moveNumber = Math.floor(index / 2) + 1;
                        const movePrefix = index % 2 === 0 ? `${moveNumber}.` : `${moveNumber}...`;
                        return (
                          <div key={`${index}-${san}`} role="listitem" className="h-11">
                            <button
                              ref={selected ? selectedDesktopMoveRef : null}
                              type="button"
                              aria-label={`Zug ${moveNumber}${index % 2 === 0 ? " Weiß" : " Schwarz"}: ${san}`}
                              aria-current={selected ? "step" : undefined}
                              onClick={() => navigateToMove(index + 1)}
                              className={`flex h-full w-full items-center gap-3 rounded px-3 text-left font-mono text-base ${selected ? "bg-[#d4af37]/15 text-[#f0d978]" : "text-neutral-300 hover:bg-white/5"}`}
                            >
                              <span className="w-12 shrink-0 text-right text-sm text-neutral-500">{movePrefix}</span>
                              <span>{san}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {!isDetailView && (
                <div className="mx-auto mt-3 w-full max-w-[680px]">
                  <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                    <label className="cursor-pointer text-xs text-neutral-400 hover:text-[#e7ca66]">
                      PGN-Datei auswählen
                      <input type="file" accept=".pgn,application/x-chess-pgn,text/plain" onChange={handlePgnFile} className="sr-only" />
                    </label>
                    <button type="button" onClick={() => setPgnExpanded((expanded) => !expanded)} className="text-xs text-neutral-400 hover:text-[#e7ca66]">PGN einfügen</button>
                  </div>
                  {pgnExpanded && (
                    <div className="mt-2">
                      <textarea value={pgnInput} onChange={(event) => setPgnInput(event.target.value)} placeholder="PGN einfügen" rows={3} aria-label="PGN einfügen" className="w-full resize-none rounded border border-white/10 bg-[#111316] px-3 py-2 font-mono text-xs text-white outline-none placeholder:text-neutral-600 focus:border-[#d4af37]" />
                      <div className="mt-2 flex items-center justify-between">
                        {notice && <p role="status" className="text-xs text-neutral-400">{notice}</p>}
                        <button type="button" onClick={() => loadPgn(pgnInput)} disabled={!pgnInput.trim()} className="ml-auto rounded bg-[#c4a341] px-3 py-2 text-xs font-semibold text-[#11100b] disabled:opacity-40">Partie laden</button>
                      </div>
                    </div>
                  )}
                  {!pgnExpanded && notice && <p role="status" className="mt-2 text-xs text-neutral-400">{notice}</p>}
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      aria-expanded={scoreSheetExpanded}
                      onClick={() => setScoreSheetExpanded((expanded) => !expanded)}
                      className="text-xs text-neutral-400 hover:text-[#e7ca66]"
                    >
                      {scoreSheetExpanded ? "Foto-Zugzettel schließen" : "Foto eines handschriftlichen Zugzettels einlesen"}
                    </button>
                    {scoreSheetExpanded && <div className="mt-3"><ChessScoreSheetImporter onLoadPgn={loadPgn} /></div>}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <button type="button" onClick={resetGame} className="text-xs text-neutral-500 hover:text-neutral-300">Neue Partie</button>
                    <button type="button" onClick={() => void openOverview()} disabled={moves.length === 0} className="rounded bg-[#c4a341] px-6 py-2.5 text-sm font-semibold text-[#11100b] hover:bg-[#ddc46a] disabled:cursor-not-allowed disabled:opacity-40">Weiter →</button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
