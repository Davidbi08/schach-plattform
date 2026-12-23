"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Chess, type Color, type Square } from "chess.js";
import { MiniChessboard } from "@/components/mini-chessboard";
import { chooseTacticsPuzzle, getTacticsPuzzleForRating, getTacticsRatingChange, tacticsPuzzles } from "@/lib/tactics";
import { getTacticsProgress, INITIAL_TACTICS_PROGRESS, subscribeToTacticsProgress, updateTacticsProgress } from "@/lib/tactics-progress";
import { clampTacticsRating, TACTICS_PLACEMENT_TASKS } from "@/lib/tactics-rating";
import { createClient } from "@/lib/supabase/client";

type Outcome = "solved" | "missed" | null;
type AnimatedMove = { from: string; to: string; id: number };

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
  const [solutionIndex, setSolutionIndex] = useState(0);
  const [selected, setSelected] = useState<Square | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [message, setMessage] = useState("");
  const [animationMove, setAnimationMove] = useState<AnimatedMove | null>(null);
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

  const isPlacement = progress.placementAttempts < TACTICS_PLACEMENT_TASKS;
  const targetRating = isPlacement
    ? progress.rating
    : clampTacticsRating(progress.rating + progress.difficultyOffset);
  const puzzle = puzzleId
    ? tacticsPuzzles.find((candidate) => candidate.id === puzzleId) ?? getTacticsPuzzleForRating(targetRating, progress.recent)
    : getTacticsPuzzleForRating(targetRating, progress.recent);
  const puzzleStart = new Chess(puzzle.fen);
  if (puzzle.setupMove) playUci(puzzleStart, puzzle.setupMove);
  const puzzleStartFen = puzzleStart.fen();
  const positionFen = positionState?.puzzleId === puzzle.id ? positionState.fen : puzzleStartFen;
  const chess = new Chess(positionFen);
  const playerColor = puzzleStartFen.split(" ")[1] as Color;
  const targets = !selected || outcome || chess.turn() !== playerColor
    ? []
    : chess.moves({ square: selected, verbose: true }).map((move) => move.to);

  function finish(correct: boolean, answer?: string) {
    if (outcome) return;

    const alreadyCompletedDaily = dailyExercise
      && dailyExerciseDate !== null
      && progress.dailyLastCompletedDate === dailyExerciseDate;
    const isPlacementTask = !clubTaskId && !alreadyCompletedDaily && isPlacement;
    const isRated = !clubTaskId && !alreadyCompletedDaily && !isPlacement && Math.abs(puzzle.rating - progress.rating) <= 100;
    const ratingChange = isRated ? getTacticsRatingChange(progress.rating, puzzle.rating, correct) : 0;

    updateTacticsProgress((current) => ({
      ...current,
      rating: isPlacementTask
        ? clampTacticsRating(current.rating + (correct ? 300 : -300))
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
    if (outcome || chess.turn() !== playerColor || opponentReplyTimer.current !== null) return;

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
    opponentReplyTimer.current = window.setTimeout(() => {
      opponentReplyTimer.current = null;
      setPositionState({ puzzleId: puzzle.id, fen: replyPosition.fen() });
      setAnimationMove({ from: reply.from, to: reply.to, id: ++animationId.current });
      setMessage("");
      if (nextIndex >= puzzle.moves.length) finish(true);
    }, 340);
  }

  function nextPuzzle() {
    if (opponentReplyTimer.current !== null) {
      window.clearTimeout(opponentReplyTimer.current);
      opponentReplyTimer.current = null;
    }
    const next = chooseTacticsPuzzle(targetRating, progress.recent);
    setPuzzleId(next.id);
    setPositionState(null);
    setSolutionIndex(0);
    setSelected(null);
    setOutcome(null);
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
            onSquareClick={selectSquare}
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

          <p className="mt-5 text-center text-sm text-neutral-300">
            Taktik-Elo <span className="ml-1 font-bold tabular-nums text-white">{progress.rating}</span>
          </p>
        </div>
      </div>
    </main>
  );
}
