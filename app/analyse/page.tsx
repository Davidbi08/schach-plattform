"use client";

import { ChangeEvent, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { ChessPieceIcon } from "@/components/chess-piece";
import {
  analyzePlayedMoves,
  calculateMoveAccuracy,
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

function EvaluationBar({ score, sideToMove }: { score: EngineLine["score"] | null; sideToMove: "w" | "b" }) {
  const whiteCentipawns = score ? scoreToWhiteCentipawns(score, sideToMove) : 0;
  const whiteShare = score?.type === "mate"
    ? whiteCentipawns > 0 ? 98 : 2
    : Math.max(4, Math.min(96, 50 + whiteCentipawns / 20));
  return (
    <div className="flex h-full min-h-40 w-3 flex-col overflow-hidden rounded-sm bg-neutral-800" role="img" aria-label={`Bewertung zugunsten Weiß: ${Math.round(whiteShare)} Prozent`}>
      <div className="bg-neutral-800" style={{ height: `${100 - whiteShare}%` }} />
      <div className="bg-neutral-200" style={{ height: `${whiteShare}%` }} />
    </div>
  );
}

export default function AnalysePage() {
  const [view, setView] = useState<PageView>("start");
  const [pgnInput, setPgnInput] = useState("");
  const [pgnExpanded, setPgnExpanded] = useState(false);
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
    if (moves.length === 0) {
      setSummaryError("Lade zuerst eine Partie mit Zügen.");
      return;
    }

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
    setView("detail");
    setMoveIndex(moves.length > 0 ? 1 : 0);
  }

  const promotionColor = promotionPending ? game.get(promotionPending.from)?.color ?? "w" : "w";
  const currentLines = currentAnalysis?.lines ?? [];
  const currentTurn = game.turn();
  const isCurrentPositionAnalyzing = analyzingKey === currentAnalysisKey;
  const engineStatus = engineReady ? "Bereit" : "Startet";
  const moveRows = Array.from({ length: Math.ceil(moves.length / 2) }, (_, index) => index);
  const whiteAccuracy = calculateMoveAccuracy(summaryMoves, "w");
  const blackAccuracy = calculateMoveAccuracy(summaryMoves, "b");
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

        <header className="mb-4 flex items-center justify-between">
          {view === "overview" && <button type="button" onClick={() => setView("start")} className="text-sm text-neutral-400 hover:text-white">← Zurück</button>}
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Analyse</h1>
          <span className="w-12" aria-hidden="true" />
        </header>

        {view === "overview" ? (
          <section aria-label="Partieübersicht" className="mx-auto max-w-xl">
            <div className="divide-y divide-white/10">
              {([{ color: "w" as const, name: players.white, accuracy: whiteAccuracy }, { color: "b" as const, name: players.black, accuracy: blackAccuracy }]).map((player) => (
                <div key={player.color} className="py-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="truncate text-base font-medium">{player.name}</h2>
                    <span className="shrink-0 text-lg tabular-nums text-[#e7ca66]">{player.accuracy === null ? "—" : `${player.accuracy.toFixed(1)} %`}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-neutral-600">Genauigkeit: Anteil der Züge mit unter 0,50 Bauern Engine-Verlust.</p>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div><p className="text-xs text-neutral-500">DWZ-Schätzung</p><p className="mt-1 text-neutral-300">Nicht belastbar verfügbar</p></div>
                    <div><p className="text-xs text-neutral-500">FIDE-Elo-Schätzung</p><p className="mt-1 text-neutral-300">Nicht belastbar verfügbar</p></div>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs leading-5 text-neutral-500">DWZ und FIDE-Elo sind unterschiedliche Wertungssysteme. Eine einzelne Partie ohne kalibrierte Vergleichsdaten erlaubt keine seriöse Schätzung.</p>
            {summaryProgress && <p role="status" className="mt-4 text-sm text-neutral-400">Stockfish analysiert Stellung {summaryProgress.current} von {summaryProgress.total} …</p>}
            {summaryError && <p role={moves.length ? "alert" : "status"} className="mt-4 text-sm text-amber-200">{summaryError}</p>}
            <button type="button" onClick={openDetail} disabled={Boolean(summaryProgress) || (moves.length > 0 && summaryMoves.length !== moves.length)} className="mt-6 w-full rounded bg-[#c4a341] px-4 py-3 text-sm font-semibold text-[#11100b] hover:bg-[#ddc46a] disabled:cursor-wait disabled:opacity-40">Weiter</button>
          </section>
        ) : <div className={view === "start" ? "mx-auto max-w-[680px]" : "mx-auto max-w-3xl"}>
          <section aria-label="Schachbrett und Zugliste" className="min-w-0">
            {view === "detail" && (
              <div className="mb-3 min-h-14 border-l border-[#d4af37]/50 pl-3">
                {selectedMove ? (
                  <>
                    <p className="text-sm font-medium text-neutral-200">{selectedMove.explanation}</p>
                    {selectedMove.bestMove && selectedMove.bestMove !== selectedMove.san && <p className="mt-1 text-xs text-neutral-500">Beste Alternative: <span className="font-mono text-[#e7ca66]">{selectedMove.bestMove}</span></p>}
                  </>
                ) : <p className="text-sm text-neutral-500">{moveIndex === 0 ? "Spiele einen Zug oder wähle ihn aus der Liste." : "Zugwirkung wird nach der Engine-Auswertung angezeigt …"}</p>}
              </div>
            )}
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <span className="text-2xl font-medium tabular-nums text-[#e7ca66]" aria-live="polite">{scoreText}</span>
              <span className="text-xs text-neutral-500">{isCurrentPositionAnalyzing ? `Stockfish · Tiefe ${currentLines[0]?.depth ?? "…"}` : engineStatus}</span>
            </div>
            {analysisError && <p role="alert" className="mb-2 text-sm text-red-300">{analysisError}</p>}
            <div className="flex items-stretch gap-2">
            <EvaluationBar score={currentLines[0]?.score ?? null} sideToMove={currentTurn} />
            <div className="relative min-w-0 flex-1">
            <div className="chessboard-frame mx-auto grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden">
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
                    className={`relative flex aspect-square select-none items-center justify-center ${light ? "chessboard-light" : "chessboard-dark"}${isLastMove ? " ring-2 ring-inset ring-[#d4af37]/80" : ""}${isSelected ? " ring-4 ring-inset ring-amber-300" : ""}`}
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
            {showArrow && arrowMove && (
              <svg viewBox="0 0 1000 1000" className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Pfeil zum besten Engine-Zug">
                <defs><marker id="best-move-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#d4af37" /></marker></defs>
                <line
                  x1={(arrowMove.from.charCodeAt(0) - 97) * 125 + 62.5}
                  y1={(7 - Number(arrowMove.from[1]) + 1) * 125 + 62.5}
                  x2={(arrowMove.to.charCodeAt(0) - 97) * 125 + 62.5}
                  y2={(7 - Number(arrowMove.to[1]) + 1) * 125 + 62.5}
                  stroke="#d4af37"
                  strokeWidth="18"
                  strokeOpacity="0.8"
                  markerEnd="url(#best-move-arrow)"
                />
              </svg>
            )}
            </div>
            </div>

            {view === "detail" && <div className="mt-4 border-t border-white/10 pt-3">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-medium text-neutral-300">Züge</h2>
                <span className="text-xs text-neutral-500">{moves.length} Halbzüge · CP-Verlust</span>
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
                            className={`flex min-w-0 flex-col items-start justify-center gap-0.5 rounded px-2 py-1.5 text-left ${selected ? "bg-[#d4af37]/15 text-[#f0d978]" : "text-neutral-300 hover:bg-white/5"}`}
                          >
                            <span className="truncate font-mono text-sm">{moves[index]}</span>
                            {move && <span className={`max-w-full truncate text-[10px] ${qualityStyle(move)}`} title={`${getMoveQualityLabel(move)} · ${move.centipawnLoss} cp Verlust`}>{getMoveQualityLabel(move)} · {move.centipawnLoss} cp</span>}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <button type="button" onClick={() => navigateToMove(moveIndex - 1)} disabled={moveIndex === 0} className="text-sm text-neutral-300 hover:text-[#e7ca66] disabled:opacity-40">← Zurück</button>
                <span className="text-xs tabular-nums text-neutral-500">{moveIndex} / {moves.length}</span>
                <button type="button" onClick={() => navigateToMove(moveIndex + 1)} disabled={moveIndex >= moves.length} className="text-sm text-neutral-300 hover:text-[#e7ca66] disabled:opacity-40">Weiter →</button>
              </div>
            </div>}
            {view === "start" && <div className="mt-4 flex items-center justify-between gap-3">
              <button type="button" onClick={resetGame} className="text-xs text-neutral-500 hover:text-neutral-300">Neue Partie</button>
              <button type="button" onClick={() => void openOverview()} className="rounded bg-[#c4a341] px-6 py-2.5 text-sm font-semibold text-[#11100b] hover:bg-[#ddc46a]">Analyse</button>
            </div>}
          </section>

          {view === "start" && <aside className="mt-5 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between gap-3">
              <label className="cursor-pointer text-xs text-neutral-400 hover:text-[#e7ca66]">
                PGN-Datei auswählen
                <input type="file" accept=".pgn,application/x-chess-pgn,text/plain" onChange={handlePgnFile} className="sr-only" />
              </label>
              <button type="button" onClick={() => setPgnExpanded((expanded) => !expanded)} className="text-xs text-neutral-500 hover:text-neutral-300">PGN einfügen</button>
            </div>
            {pgnExpanded && <div className="mt-2">
              <textarea value={pgnInput} onChange={(event) => setPgnInput(event.target.value)} placeholder="PGN einfügen" rows={3} aria-label="PGN einfügen" className="w-full resize-y rounded border border-white/10 bg-[#111316] px-3 py-2 font-mono text-xs text-white outline-none placeholder:text-neutral-600 focus:border-[#d4af37]" />
              <div className="mt-2 flex items-center justify-between">
                {notice && <p role="status" className="text-xs text-neutral-400">{notice}</p>}
                <button type="button" onClick={() => loadPgn(pgnInput)} disabled={!pgnInput.trim()} className="ml-auto rounded bg-[#c4a341] px-3 py-2 text-xs font-semibold text-[#11100b] disabled:opacity-40">Partie laden</button>
              </div>
            </div>}
          </aside>}
        </div>}
      </div>
    </main>
  );
}
