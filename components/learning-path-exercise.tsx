"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { MiniChessboard } from "@/components/mini-chessboard";
import {
  getLearningThemeLabel,
  LEARNING_SKILL_LEVEL_LABELS,
  resolveLearningTask,
  type LearningPathLesson,
  type LearningSkillLevel,
} from "@/lib/learning-paths";

type Props = {
  lesson: LearningPathLesson;
  skillLevel: LearningSkillLevel;
  completed: boolean;
  attempts: number;
  nextLesson: LearningPathLesson | null;
  onRecordAttempt: (solved: boolean, attemptId: string) => Promise<string | null>;
  onSelectLesson: (lessonId: string) => void;
};

function playUci(game: Chess, uci: string) {
  const match = uci.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
  if (!match) throw new Error(`Ungültiger Lernpfad-Zug: ${uci}`);
  return game.move({
    from: match[1] as Square,
    to: match[2] as Square,
    ...(match[3] ? { promotion: match[3] as "q" | "r" | "b" | "n" } : {}),
  });
}

function moveToUci(move: { from: Square; to: Square; promotion?: string }) {
  return move.from + move.to + (move.promotion ?? "");
}

function solutionInSan(fen: string, moves: string[]) {
  const game = new Chess(fen);
  return moves.map((uci, index) => {
    const san = playUci(game, uci).san;
    return `${index % 2 === 0 ? `${Math.floor(index / 2) + 1}. ` : ""}${san}`;
  }).join(" ");
}

export function LearningPathExercise({
  lesson,
  skillLevel,
  completed,
  attempts,
  nextLesson,
  onRecordAttempt,
  onSelectLesson,
}: Props) {
  const task = useMemo(() => resolveLearningTask(lesson), [lesson]);
  const solution = useMemo(() => solutionInSan(task.fen, task.moves), [task]);
  const playerColor = useMemo(() => new Chess(task.fen).turn(), [task]);
  const [fen, setFen] = useState(task.fen);
  const [solutionIndex, setSolutionIndex] = useState(0);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [result, setResult] = useState<"playing" | "incorrect" | "saving" | "solved" | "save-error">("playing");
  const [message, setMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [savingAttempt, setSavingAttempt] = useState(false);
  const [pendingAttemptSolved, setPendingAttemptSolved] = useState<boolean | null>(null);
  const pendingAttempt = useRef<{ id: string; solved: boolean } | null>(null);
  const animationCounter = useRef(0);
  const replyTimer = useRef<number | null>(null);
  const [animationMove, setAnimationMove] = useState<{ from: string; to: string; id: number } | null>(null);
  const game = useMemo(() => new Chess(fen), [fen]);
  const targets = selected && result === "playing"
    ? game.moves({ square: selected, verbose: true }).map((move) => move.to)
    : [];
  const status = game.isCheckmate()
    ? "Schachmatt"
    : game.isStalemate()
      ? "Patt"
      : `${game.turn() === "w" ? "Weiß" : "Schwarz"} ist am Zug${game.isCheck() ? " und steht im Schach" : ""}`;

  useEffect(() => () => {
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
  }, []);

  async function saveAttempt(solved: boolean) {
    const currentAttempt = pendingAttempt.current;
    if (currentAttempt && currentAttempt.solved !== solved) {
      setSaveError("Der vorherige Versuch muss erst gespeichert werden.");
      return false;
    }
    const attemptId = currentAttempt?.id ?? window.crypto.randomUUID();
    pendingAttempt.current = { id: attemptId, solved };
    setPendingAttemptSolved(solved);
    setSavingAttempt(true);
    setSaveError("");
    try {
      const error = await onRecordAttempt(solved, attemptId);
      if (error) {
        setSaveError(error);
        return false;
      }
      pendingAttempt.current = null;
      setPendingAttemptSolved(null);
      return true;
    } catch (error) {
      console.error("Lernpfad-Ergebnis konnte nicht gespeichert werden:", error);
      setSaveError("Dein Ergebnis konnte nicht gespeichert werden. Bitte versuche es erneut.");
      return false;
    } finally {
      setSavingAttempt(false);
    }
  }

  async function finishAttempt(solved: boolean) {
    if (!solved) {
      setResult("incorrect");
      const expectedGame = new Chess(fen);
      const expectedMove = playUci(expectedGame, task.moves[solutionIndex]);
      setMessage(`Nicht ganz. Gesucht war ${expectedMove.san}. ${lesson.explanation}`);
      const saved = await saveAttempt(false);
      if (!saved) setResult("save-error");
      return;
    }

    setResult("saving");
    const saved = await saveAttempt(true);
    if (saved) {
      setResult("solved");
      setMessage(lesson.explanation);
    } else {
      setResult("save-error");
    }
  }

  function applyMove(from: Square, to: Square, promoteTo?: "q" | "r" | "b" | "n") {
    if (result !== "playing") return;
    const next = new Chess(fen);
    const movingPiece = next.get(from);
    const promotes = movingPiece?.type === "p" &&
      ((movingPiece.color === "w" && to[1] === "8") || (movingPiece.color === "b" && to[1] === "1"));
    if (promotes && !promoteTo) {
      setPromotion({ from, to });
      return;
    }

    try {
      const played = next.move({ from, to, ...(promoteTo ? { promotion: promoteTo } : {}) });
      const expectedUci = task.moves[solutionIndex];
      if (moveToUci(played) !== expectedUci) {
        setPromotion(null);
        setSelected(null);
        void finishAttempt(false);
        return;
      }

      const nextIndex = solutionIndex + 1;
      setFen(next.fen());
      setSolutionIndex(nextIndex);
      setSelected(null);
      setPromotion(null);
      setAnimationMove({ from, to, id: ++animationCounter.current });
      setMessage(played.san);
      if (nextIndex < task.moves.length) {
        const replyUci = task.moves[nextIndex];
        replyTimer.current = window.setTimeout(() => {
          const withReply = new Chess(next.fen());
          const reply = playUci(withReply, replyUci);
          setFen(withReply.fen());
          setSolutionIndex(nextIndex + 1);
          setAnimationMove({ from: reply.from, to: reply.to, id: ++animationCounter.current });
          setMessage(`${played.san} · Antwort ${reply.san}`);
          if (nextIndex + 1 >= task.moves.length) void finishAttempt(true);
        }, 330);
      } else {
        void finishAttempt(true);
      }
    } catch (error) {
      console.error("Der Zug auf dem Lernpfadbrett konnte nicht ausgeführt werden:", error);
      setMessage("Dieser Zug ist nicht legal. Wähle ein markiertes Zielfeld.");
    }
  }

  function selectSquare(squareName: string) {
    if (result !== "playing" || promotion || game.turn() !== playerColor) return;
    const square = squareName as Square;
    const piece = game.get(square);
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
    applyMove(selected, square);
  }

  async function retrySaving() {
    const pending = pendingAttempt.current;
    if (!pending) return;
    const saved = await saveAttempt(pending.solved);
    if (saved) {
      setResult(pending.solved ? "solved" : "incorrect");
      if (pending.solved) setMessage(lesson.explanation);
    }
  }

  function retryPuzzle() {
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
    replyTimer.current = null;
    setFen(task.fen);
    setSolutionIndex(0);
    setSelected(null);
    setPromotion(null);
    setResult("playing");
    setAnimationMove(null);
    setMessage("");
    setSaveError("");
  }

  const kindLabel = lesson.kind === "lesson" ? "Lektion" : lesson.kind === "exercise" ? "Übung" : "Prüfung";
  const solved = result === "solved" || (completed && result === "playing");
  const canContinue = Boolean(nextLesson) && (solved || completed);

  return (
    <article key={`${skillLevel}-${lesson.id}`} className="island-arrival rounded-3xl border border-[#d4af37]/25 bg-[#111315]/95 p-4 shadow-[0_24px_70px_rgba(0,0,0,0.35)] sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e7c95c]">{kindLabel} · {LEARNING_SKILL_LEVEL_LABELS[skillLevel]}</p>
          <h2 className="mt-1 text-2xl font-bold text-white">{lesson.title}</h2>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${completed ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-100" : "border-white/10 bg-white/[0.03] text-neutral-400"}`}>
          {completed ? "Abgeschlossen · wiederholbar" : "Level offen"}
        </span>
      </header>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.08] bg-black/20 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-400">Einführung</h3>
          <p className="mt-2 text-sm leading-6 text-neutral-200">{lesson.introduction}</p>
        </section>
        <section className="rounded-2xl border border-[#d4af37]/15 bg-[#d4af37]/[0.035] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#e7c95c]">Beispiel</h3>
          <p className="mt-2 text-sm leading-6 text-neutral-200">{lesson.example}</p>
        </section>
      </div>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,34rem)_minmax(15rem,1fr)]">
        <div>
          <MiniChessboard
            variant="tactics"
            animationMove={animationMove}
            fen={fen}
            label={`${lesson.title}: ${status}`}
            onSquareClick={selectSquare}
            selected={selected}
            targets={targets}
            orientation={playerColor === "w" ? "white" : "black"}
          />
          <p aria-live="polite" role="status" className={`mt-2 rounded-xl border px-3 py-2 text-center text-sm font-medium ${game.isCheck() ? "border-rose-300/25 bg-rose-300/10 text-rose-100" : "border-white/[0.08] bg-black/20 text-neutral-300"}`}>
            {status}
          </p>
          <p className="mt-2 text-center text-xs text-neutral-500">
            {selected ? "Markierte Felder sind legale Züge." : "Wähle eine Figur; ihre legalen Zielfelder werden markiert."}
          </p>
          {promotion && (
            <div className="mt-3 rounded-xl border border-[#d4af37]/20 bg-black/30 p-3">
              <p className="mb-2 text-sm text-neutral-200">Wähle die Umwandlungsfigur:</p>
              <div className="grid grid-cols-4 gap-2">
                {(["q", "r", "b", "n"] as const).map((piece) => (
                  <button key={piece} type="button" onClick={() => applyMove(promotion.from, promotion.to, piece)} className="min-h-10 rounded-lg border border-white/10 text-sm font-medium text-white transition hover:border-[#d4af37]/50">
                    {{ q: "Dame", r: "Turm", b: "Läufer", n: "Springer" }[piece]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-white">Deine Aufgabe</h3>
            {task.rating !== undefined && (
              <span className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-neutral-400">
                {getLearningThemeLabel(task.themes)} · {task.rating}
              </span>
            )}
          </div>
          <p className="mt-2 text-sm leading-6 text-neutral-300">{lesson.taskPrompt}</p>
          <p className="mt-3 rounded-xl border border-white/[0.08] bg-black/20 p-3 text-xs leading-5 text-neutral-400">
            Versuche gespeichert: <strong className="text-neutral-200">{attempts}</strong>
          </p>

          {(result === "saving" || savingAttempt) && <p role="status" className="mt-3 text-sm text-neutral-400">Ergebnis wird gespeichert …</p>}
          {result === "incorrect" && (
            <div role="status" className="island-miss-nudge mt-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-sm leading-6 text-amber-100">
              {message}
              <button type="button" onClick={retryPuzzle} disabled={savingAttempt} className="mt-3 block font-semibold underline underline-offset-4 disabled:opacity-50">Noch einmal versuchen</button>
            </div>
          )}
          {result === "solved" && (
            <div role="status" className="island-success-pop mt-3 rounded-xl border border-emerald-300/25 bg-emerald-300/[0.07] p-3 text-sm leading-6 text-emerald-50">
              <p><strong>Richtig.</strong> {lesson.explanation}</p>
              <p className="mt-2 text-xs text-emerald-100/70">Lösung: {solution}</p>
            </div>
          )}
          {result === "save-error" && (
            <div role="alert" className="mt-3 rounded-xl border border-rose-300/25 bg-rose-300/[0.07] p-3 text-sm leading-6 text-rose-100">
              {pendingAttemptSolved
                ? "Die Lösung stimmt, aber dein Fortschritt ist noch nicht bestätigt."
                : "Dieser Versuch war nicht richtig und konnte noch nicht gespeichert werden."} {saveError}
              <button type="button" onClick={() => void retrySaving()} disabled={savingAttempt} className="mt-3 block font-semibold underline underline-offset-4 disabled:opacity-50">Versuch speichern</button>
            </div>
          )}
          {saveError && result !== "save-error" && (
            <p role="alert" className="mt-3 rounded-lg border border-rose-300/20 bg-rose-300/[0.06] p-3 text-sm text-rose-100">{saveError}</p>
          )}
          {result === "playing" && (
            <p aria-live="polite" className="mt-3 min-h-6 text-sm text-neutral-400">
              {message || (task.source === "endgame" ? "Finde den präzisen Endspielzug." : "Finde den stärksten Zug in der Stellung.")}
            </p>
          )}
          {completed && result === "playing" && (
            <p className="mt-2 text-xs text-emerald-100/70">Dieses Level ist bereits abgeschlossen. Du kannst es jederzeit erneut lösen.</p>
          )}
          {canContinue && nextLesson && (
            <Link href={`/lernen/inselwelt#${nextLesson.id}`} onClick={() => onSelectLesson(nextLesson.id)} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#d4af37] px-4 py-2.5 text-sm font-bold text-[#101113] transition hover:bg-[#e7c95c]">
              Nächstes Level: {nextLesson.title} <span aria-hidden="true" className="ml-2">→</span>
            </Link>
          )}
        </section>
      </div>
    </article>
  );
}
