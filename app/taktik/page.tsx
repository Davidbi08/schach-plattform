"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Chess, type Color, type Square } from "chess.js";
import { MiniChessboard } from "@/components/mini-chessboard";
import { chooseTacticsPuzzle, getTacticsPuzzleForRating, tacticsPuzzles } from "@/lib/tactics";
import {
  getTacticsDifficultyOption,
  getTacticsPlacementRatingChange,
  getTacticsRatingChange,
  scaleTacticsRatingChange,
  TACTICS_DIFFICULTY_OPTIONS,
} from "@/lib/tactics-elo";
import { getTacticsProgress, INITIAL_TACTICS_PROGRESS, subscribeToTacticsProgress, updateTacticsProgress } from "@/lib/tactics-progress";
import {
  clampTacticsRating,
  TACTICS_PLACEMENT_TASKS,
} from "@/lib/tactics-rating";
import { createClient } from "@/lib/supabase/client";

type Outcome = "solved" | "missed" | null;
type AnimatedMove = { from: string; to: string; id: number };
type MoveHistory = { puzzleId: string; positions: string[]; cursor: number };
type TacticsDifficultyValue = (typeof TACTICS_DIFFICULTY_OPTIONS)[number]["offset"];

const MAX_RATED_PUZZLE_DISTANCE = 300;

function playUci(position: Chess, uci: string) {
  const match = uci.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
  if (!match) throw new Error(`Ungültiger Aufgabenzug: ${uci}`);

  return position.move({
    from: match[1] as Square,
    to: match[2] as Square,
    ...(match[3] ? { promotion: match[3] } : {}),
  });
}

function moveToUci(move: { from: Square; to: Square; promotion?: string }): string {
  return move.from + move.to + (move.promotion ?? "");
}

export default function TacticsPage() {
  const progress = useSyncExternalStore(subscribeToTacticsProgress, getTacticsProgress, () => INITIAL_TACTICS_PROGRESS);
  const [puzzleId, setPuzzleId] = useState<string | null>(null);
  const [dailyExercise, setDailyExercise] = useState(false);
  const [dailyExerciseDate, setDailyExerciseDate] = useState<string | null>(null);
  const [clubTaskId, setClubTaskId] = useState<string | null>(null);
  const [clubTaskMessage, setClubTaskMessage] = useState("");
  const [clubTaskError, setClubTaskError] = useState("");
  const [positionState, setPositionState] = useState<{ puzzleId: string; fen: string } | null>(null);
  const [moveHistory, setMoveHistory] = useState<MoveHistory | null>(null);
  const [solutionIndex, setSolutionIndex] = useState(0);
  const [selected, setSelected] = useState<Square | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [ratingChangeResult, setRatingChangeResult] = useState<number | null>(null);
  const [difficultyMenuOpen, setDifficultyMenuOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [animationMove, setAnimationMove] = useState<AnimatedMove | null>(null);
  const [opponentReplyPending, setOpponentReplyPending] = useState(false);
  const animationId = useRef(0);
  const opponentReplyTimer = useRef<number | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTaskId = params.get("clubTask");
    const requestedPuzzleId = params.get("puzzle");
    if (!requestedTaskId && !requestedPuzzleId) return;

    const assignedPuzzle = requestedPuzzleId
      ? tacticsPuzzles.find((candidate) => candidate.id === requestedPuzzleId)
      : null;
    if (requestedTaskId && !assignedPuzzle) {
      queueMicrotask(() => setClubTaskError("Die Vereinsaufgabe konnte nicht geladen werden. Öffne sie bitte erneut über deine Trainingsgruppe."));
      return;
    }
    if (requestedPuzzleId && !assignedPuzzle) {
      queueMicrotask(() => setClubTaskError("Die ausgewählte Taktikaufgabe konnte nicht geladen werden."));
      return;
    }

    const isDailyExercise = params.get("daily") === "1";
    const requestedDay = params.get("day");
    if (isDailyExercise && assignedPuzzle && (
      requestedDay !== progress.dailyAssignmentDate
      || progress.dailyAssignmentId !== `tactics:${assignedPuzzle.id}`
    )) {
      queueMicrotask(() => setClubTaskError("Diese Tagesaufgabe ist nicht mehr aktuell. Öffne bitte die heutige Übung im Lernpfad."));
      return;
    }

    queueMicrotask(() => {
      if (requestedTaskId) setClubTaskId(requestedTaskId);
      if (assignedPuzzle) setPuzzleId(assignedPuzzle.id);
      if (assignedPuzzle && isDailyExercise) {
        setDailyExercise(true);
        setDailyExerciseDate(requestedDay && /^\d{4}-\d{2}-\d{2}$/.test(requestedDay) ? requestedDay : null);
      }
    });
  }, [progress.dailyAssignmentDate, progress.dailyAssignmentId]);

  useEffect(() => () => {
    if (opponentReplyTimer.current !== null) window.clearTimeout(opponentReplyTimer.current);
  }, []);

  const difficultyOption = getTacticsDifficultyOption(progress.difficultyOffset);
  const isPlacement = progress.placementAttempts < TACTICS_PLACEMENT_TASKS;
  const targetRating = clampTacticsRating(progress.rating + progress.difficultyOffset);
  const puzzle = puzzleId
    ? tacticsPuzzles.find((candidate) => candidate.id === puzzleId) ?? getTacticsPuzzleForRating(targetRating, progress.recent)
    : getTacticsPuzzleForRating(targetRating, progress.recent);
  const puzzleStart = new Chess(puzzle.fen);
  if (puzzle.setupMove) playUci(puzzleStart, puzzle.setupMove);
  const puzzleStartFen = puzzleStart.fen();
  const initialHistory: MoveHistory = puzzle.setupMove
    ? { puzzleId: puzzle.id, positions: [puzzle.fen, puzzleStartFen], cursor: 1 }
    : { puzzleId: puzzle.id, positions: [puzzleStartFen], cursor: 0 };
  const currentHistory = moveHistory?.puzzleId === puzzle.id ? moveHistory : initialHistory;
  const isReviewingHistory = currentHistory !== null && currentHistory.cursor < currentHistory.positions.length - 1;
  const positionFen = currentHistory?.positions[currentHistory.cursor]
    ?? (positionState?.puzzleId === puzzle.id ? positionState.fen : puzzleStartFen);
  const chess = new Chess(positionFen);
  const playerColor = puzzleStartFen.split(" ")[1] as Color;
  const canPlay = !outcome && !isReviewingHistory && chess.turn() === playerColor && !opponentReplyPending;
  const targets = !selected || !canPlay
    ? []
    : chess.moves({ square: selected, verbose: true }).map((move) => move.to);
  const alreadyCompletedDaily = dailyExercise
    && dailyExerciseDate !== null
    && progress.dailyLastCompletedDate === dailyExerciseDate;
  const isPlacementTask = !clubTaskId && !alreadyCompletedDaily && isPlacement;
  const isRated = !clubTaskId
    && !alreadyCompletedDaily
    && !isPlacement
    && Math.abs(puzzle.rating - progress.rating) <= MAX_RATED_PUZZLE_DISTANCE;
  const placementRatingChange = getTacticsPlacementRatingChange(true, progress.difficultyOffset);
  const potentialRatingChange = isRated
    ? scaleTacticsRatingChange(
      getTacticsRatingChange(progress.rating, puzzle.rating, true, MAX_RATED_PUZZLE_DISTANCE),
      progress.difficultyOffset,
    )
    : 0;
  const potentialElo = ratingChangeResult ?? (isPlacementTask
    ? clampTacticsRating(progress.rating + placementRatingChange) - progress.rating
    : isRated ? clampTacticsRating(progress.rating + potentialRatingChange) - progress.rating : 0);
  const canChangeDifficulty = !clubTaskId
    && !dailyExercise
    && (outcome !== null || (positionState?.puzzleId !== puzzle.id && solutionIndex === 0));
  const canNavigateBackward = currentHistory !== null
    && currentHistory.cursor > 0
    && !opponentReplyPending;
  const canNavigateForward = currentHistory !== null
    && currentHistory.cursor < currentHistory.positions.length - 1
    && !opponentReplyPending;

  function recordPosition(fen: string) {
    setMoveHistory((current) => {
      const base = current?.puzzleId === puzzle.id
        ? current
        : initialHistory;
      const positions = base.positions.slice(0, base.cursor + 1);
      positions.push(fen);
      return { puzzleId: puzzle.id, positions, cursor: positions.length - 1 };
    });
  }

  function navigateMoveHistory(direction: -1 | 1) {
    if (opponentReplyPending || opponentReplyTimer.current !== null) return;
    setSelected(null);
    setAnimationMove(null);
    setMoveHistory((current) => {
      const history = current?.puzzleId === puzzle.id ? current : initialHistory;
      const cursor = Math.max(0, Math.min(history.positions.length - 1, history.cursor + direction));
      return cursor === history.cursor ? history : { ...history, cursor };
    });
  }

  function selectDifficulty(offset: TacticsDifficultyValue) {
    if (!canChangeDifficulty) return;
    setSelected(null);
    setDifficultyMenuOpen(false);
    updateTacticsProgress((current) => ({ ...current, difficultyOffset: offset }));
  }

  function finish(correct: boolean, answer?: string) {
    if (outcome) return;

    const solvedPlacementRatingChange = getTacticsPlacementRatingChange(correct, progress.difficultyOffset);
    const ratingChange = isRated
      ? scaleTacticsRatingChange(
        getTacticsRatingChange(progress.rating, puzzle.rating, correct, MAX_RATED_PUZZLE_DISTANCE),
        progress.difficultyOffset,
      )
      : 0;
    const ratingDelta = isPlacementTask ? solvedPlacementRatingChange : isRated ? ratingChange : 0;
    const actualRatingDelta = (isPlacementTask || isRated)
      ? clampTacticsRating(progress.rating + ratingDelta) - progress.rating
      : 0;
    setRatingChangeResult(correct ? potentialElo : actualRatingDelta);

    updateTacticsProgress((current) => ({
      ...current,
      rating: isPlacementTask
        ? clampTacticsRating(current.rating + solvedPlacementRatingChange)
        : isRated ? clampTacticsRating(current.rating + ratingChange) : current.rating,
      solved: current.solved + (correct ? 1 : 0),
      attempted: current.attempted + 1,
      placementAttempts: isPlacementTask
        ? Math.min(TACTICS_PLACEMENT_TASKS, current.placementAttempts + 1)
        : current.placementAttempts,
      recent: Array.from(new Set([...current.recent, puzzle.id])),
      dailyExercisesCompleted: dailyExerciseDate
        && current.dailyAssignmentDate === dailyExerciseDate
        && current.dailyAssignmentId === `tactics:${puzzle.id}`
        && current.dailyLastCompletedDate !== dailyExerciseDate
        ? current.dailyExercisesCompleted + 1
        : current.dailyExercisesCompleted,
      dailyLastCompletedDate: dailyExerciseDate
        && current.dailyAssignmentDate === dailyExerciseDate
        && current.dailyAssignmentId === `tactics:${puzzle.id}`
        && current.dailyLastCompletedDate !== dailyExerciseDate
        ? dailyExerciseDate
        : current.dailyLastCompletedDate,
    }));

    setPuzzleId(puzzle.id);
    setOutcome(correct ? "solved" : "missed");
    setSelected(null);
    setMessage(correct ? "Richtig gelöst." : `Noch nicht. Gesucht war ${answer ?? "ein anderer Zug"}.`);

    if (clubTaskId) {
      void (async () => {
        try {
          const { error: attemptError } = await createClient().rpc("record_chess_club_training_attempt", {
            p_task_id: clubTaskId,
            p_solved: correct,
          });
          if (attemptError) throw attemptError;
          setClubTaskMessage("Dein Ergebnis wurde gespeichert.");
        } catch (attemptError) {
          console.error("Vereinsaufgabe konnte nicht gespeichert werden:", attemptError);
          const errorCode = typeof attemptError === "object" && attemptError !== null && "code" in attemptError && typeof attemptError.code === "string"
            ? attemptError.code
            : "";
          setClubTaskMessage(/PGRST202|PGRST204|PGRST205|42P01|42883/.test(errorCode)
            ? "Die Vereinsdatenbank ist noch nicht eingerichtet."
            : "Dein Vereinsfortschritt konnte nicht gespeichert werden.");
        }
      })();
    }
  }

  function selectSquare(squareName: string) {
    if (!canPlay) return;

    const square = squareName as Square;
    const piece = chess.get(square);
    if (!selected) {
      if (piece?.color === playerColor) setSelected(square);
      return;
    }
    if (square === selected) {
      setSelected(null);
      return;
    }
    if (piece?.color === playerColor) {
      setSelected(square);
      return;
    }
    if (!targets.includes(square)) {
      setSelected(null);
      return;
    }

    const position = new Chess(positionFen);
    const played = position.move({ from: selected, to: square, promotion: "q" });
    const expectedPosition = new Chess(positionFen);
    const expected = playUci(expectedPosition, puzzle.moves[solutionIndex]);
    if (moveToUci(played) !== puzzle.moves[solutionIndex]) {
      finish(false, expected.san);
      return;
    }

    setPositionState({ puzzleId: puzzle.id, fen: position.fen() });
    recordPosition(position.fen());
    setAnimationMove({ from: selected, to: square, id: ++animationId.current });
    setSelected(null);

    const opponentMove = puzzle.moves[solutionIndex + 1];
    if (!opponentMove) {
      setSolutionIndex(solutionIndex + 1);
      finish(true);
      return;
    }

    const replyPosition = new Chess(position.fen());
    const reply = playUci(replyPosition, opponentMove);
    const nextIndex = solutionIndex + 2;
    setSolutionIndex(nextIndex);
    setMessage("Der Gegner antwortet …");
    setOpponentReplyPending(true);
    opponentReplyTimer.current = window.setTimeout(() => {
      opponentReplyTimer.current = null;
      setOpponentReplyPending(false);
      setPositionState({ puzzleId: puzzle.id, fen: replyPosition.fen() });
      recordPosition(replyPosition.fen());
      setAnimationMove({ from: reply.from, to: reply.to, id: ++animationId.current });
      setMessage("");
      if (nextIndex >= puzzle.moves.length) finish(true);
    }, 340);
  }

  function nextPuzzle() {
    if (opponentReplyTimer.current !== null) {
      window.clearTimeout(opponentReplyTimer.current);
      opponentReplyTimer.current = null;
      setOpponentReplyPending(false);
    }
    const next = chooseTacticsPuzzle(targetRating, progress.recent);
    setPuzzleId(next.id);
    setPositionState(null);
    setMoveHistory(null);
    setSolutionIndex(0);
    setSelected(null);
    setOutcome(null);
    setRatingChangeResult(null);
    setMessage("");
    setAnimationMove(null);
  }

  return (
    <main className="min-h-screen bg-transparent px-3 pb-28 pt-5 text-white sm:px-7 md:px-8 md:pb-10 md:pt-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-5 text-center">
          <h1 aria-live="polite" className="text-lg font-semibold tracking-tight text-white sm:text-xl">
            {message || "Finde den besten Zug."}
          </h1>
          {clubTaskError && <p role="alert" className="mt-2 text-sm text-amber-200">{clubTaskError}</p>}
        </header>

        <div className="mx-auto w-full max-w-3xl">
          <MiniChessboard
            fen={positionFen}
            label={`Taktikaufgabe, ${chess.turn() === "w" ? "Weiß" : "Schwarz"} am Zug`}
            onSquareClick={canPlay ? selectSquare : undefined}
            selected={selected}
            targets={targets}
            orientation={playerColor === "w" ? "white" : "black"}
            variant="tactics"
            animationMove={animationMove}
          />

          {outcome && (
            <div className="mt-4 flex flex-col items-center gap-3">
              {clubTaskMessage && <p role="status" className="text-center text-sm text-neutral-300">{clubTaskMessage}</p>}
              {clubTaskId
                ? <Link href="/verein" className="rounded-lg border border-[#d4af37]/35 px-5 py-2.5 text-sm font-semibold text-[#f0d978] transition hover:bg-[#d4af37]/10">Zur Vereinsgruppe</Link>
                : dailyExercise
                  ? <Link href="/lernen" className="rounded-lg border border-[#d4af37]/35 px-5 py-2.5 text-sm font-semibold text-[#f0d978] transition hover:bg-[#d4af37]/10">Zurück zum Lernpfad</Link>
                  : <button
                    type="button"
                    onClick={nextPuzzle}
                    className="inline-flex min-h-14 w-full max-w-xs items-center justify-center gap-3 rounded-xl border border-[#d9c15f]/70 bg-gradient-to-b from-[#d0b34e] to-[#b58b2d] px-6 py-3 text-base font-extrabold tracking-wide text-[#11100b] shadow-[0_8px_24px_rgba(155,121,31,0.2)] transition duration-200 hover:-translate-y-0.5 hover:from-[#ddc46a] hover:to-[#c19a38] active:translate-y-0 sm:min-h-16 sm:max-w-sm sm:px-8 sm:py-4 sm:text-lg"
                  >
                    Nächste Aufgabe
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-5">
                      <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>}
            </div>
          )}

          <div className="mt-5 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => navigateMoveHistory(-1)}
              disabled={!canNavigateBackward}
              aria-label="Einen Zug zurück"
              className="grid size-10 place-items-center rounded-full border border-slate-700 text-neutral-200 transition hover:border-[#d4af37]/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-5">
                <path d="m15 18-6-6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <p className="text-center text-sm text-neutral-300">
              Taktik-Elo <span className="ml-1 font-bold tabular-nums text-white">{progress.rating}</span>
            </p>
            <button
              type="button"
              onClick={() => navigateMoveHistory(1)}
              disabled={!canNavigateForward}
              aria-label="Einen Zug vor"
              className="grid size-10 place-items-center rounded-full border border-slate-700 text-neutral-200 transition hover:border-[#d4af37]/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-5">
                <path d="m9 18 6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          <div className="mt-3 flex flex-col items-center gap-2">
            <div className="relative">
              <button
                type="button"
                aria-expanded={difficultyMenuOpen}
                onClick={() => setDifficultyMenuOpen((open) => !open)}
                disabled={!canChangeDifficulty}
                className="inline-flex items-center gap-2 rounded-lg border border-[#d4af37]/35 px-4 py-2 text-sm font-semibold text-[#f0d978] transition hover:bg-[#d4af37]/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Schwierigkeit: {difficultyOption.label}
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={`size-4 transition-transform ${difficultyMenuOpen ? "rotate-180" : ""}`}>
                  <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {difficultyMenuOpen && canChangeDifficulty && (
                <div role="group" aria-label="Schwierigkeit auswählen" className="absolute left-1/2 top-full z-30 mt-2 flex -translate-x-1/2 gap-1 rounded-xl border border-slate-700 bg-slate-950 p-1 shadow-xl">
                  {TACTICS_DIFFICULTY_OPTIONS.map((option) => (
                    <button
                      key={option.label}
                      type="button"
                      aria-pressed={difficultyOption.label === option.label}
                      onClick={() => selectDifficulty(option.offset)}
                      className={`rounded-lg px-3 py-2 text-sm transition ${difficultyOption.label === option.label ? "bg-[#d4af37]/20 text-[#f0d978]" : "text-neutral-300 hover:bg-slate-800 hover:text-white"}`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p aria-live="polite" className="text-center text-sm text-neutral-300">
              {ratingChangeResult === null ? "Bei Lösung:" : "Elo-Änderung:"}{" "}
              <span className="font-bold tabular-nums text-white">{potentialElo > 0 ? "+" : ""}{potentialElo} Elo</span>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
