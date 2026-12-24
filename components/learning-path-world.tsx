"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { createClient } from "@/lib/supabase/client";
import { LearningPathExercise } from "@/components/learning-path-exercise";
import {
  getLearningPath,
  LEARNING_SKILL_LEVELS,
  LEARNING_SKILL_LEVEL_LABELS,
  toLearningSkillLevel,
  type LearningSkillLevel,
  type RatingSkillLevel,
} from "@/lib/learning-paths";
import {
  getLearningPathStatus,
  type SavedLearningLevelProgress,
} from "@/lib/learning-path-progress";

const skillLevelDescriptions: Record<LearningSkillLevel, string> = {
  beginner: "Regeln, Figurenentwicklung und erste einfache Endspiele.",
  advanced_beginner: "Aktive Figuren, taktische Muster und Bauernendspiele.",
  intermediate: "Variantenberechnung, strategische Pläne und Endspieltechnik.",
  advanced: "Tiefe Berechnung, Prophylaxe und praktische Verwertung.",
  expert: "Komplexe Varianten, dynamisches Gleichgewicht und Präzision.",
};

const trainingLinks = [
  { label: "Schachregeln", href: "/lernen/regeln" },
  { label: "Eröffnungen", href: "/repertoire" },
  { label: "Taktik", href: "/taktik" },
  { label: "Endspiele", href: "/lernen/endspiele" },
  { label: "Mattsetzen", href: "/lernen/mattsetzen" },
  { label: "Partien analysieren", href: "/analyse" },
];

const firstLevelBySkill: Record<LearningSkillLevel, string> = {
  beginner: "beginner-center",
  advanced_beginner: "advanced-beginner-opening-mate",
  intermediate: "intermediate-opening-candidate",
  advanced: "advanced-opening-sacrifice",
  expert: "expert-opening-preparation",
};

function isLearningSkillLevel(value: string): value is LearningSkillLevel {
  return LEARNING_SKILL_LEVELS.some((level) => level === value);
}

function isRatingSkillLevel(value: string): value is RatingSkillLevel {
  return ["beginner", "casual", "intermediate", "advanced", "expert"].includes(value);
}

function readLockedAt(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const lockedAt = "skillLevelLockedAt" in value
    ? value.skillLevelLockedAt
    : "lockedAt" in value
      ? value.lockedAt
      : null;
  return typeof lockedAt === "string" ? lockedAt : null;
}

export function LearningPathWorld() {
  const [userId, setUserId] = useState<string | null>(null);
  const [skillLevel, setSkillLevel] = useState<LearningSkillLevel | null>(null);
  const [pendingSkillLevel, setPendingSkillLevel] = useState<LearningSkillLevel | null>(null);
  const [lockedAt, setLockedAt] = useState<string | null>(null);
  const [progress, setProgress] = useState<SavedLearningLevelProgress[]>([]);
  const [activeLessonId, setActiveLessonId] = useState("");
  const [newlyUnlockedId, setNewlyUnlockedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingLevel, setSavingLevel] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [retry, setRetry] = useState(0);

  const loadProgress = useCallback(async (level: LearningSkillLevel) => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("account_learning_path_progress")
      .select("level_id, attempts, completed_at")
      .eq("user_id", userId)
      .eq("skill_level", level)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    const records = (data ?? []) as SavedLearningLevelProgress[];
    setProgress(records);
    if (records.some((record) => record.level_id === firstLevelBySkill[level] && record.completed_at)) {
      setLockedAt((current) => current ?? new Date().toISOString());
    }
    return records;
  }, [userId]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setErrorMessage("");
      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!active) return;
        if (!user) {
          setUserId(null);
          setLoading(false);
          return;
        }
        setUserId(user.id);
        const { data: preference, error: preferenceError } = await supabase
          .from("account_learning_paths")
          .select("skill_level, skill_level_locked_at")
          .eq("user_id", user.id)
          .maybeSingle();
        if (preferenceError) throw preferenceError;
        if (!active) return;

        if (preference && isLearningSkillLevel(preference.skill_level)) {
          setSkillLevel(preference.skill_level);
          setPendingSkillLevel(preference.skill_level);
          setLockedAt(preference.skill_level_locked_at);
          const { data: records, error: progressError } = await supabase
            .from("account_learning_path_progress")
            .select("level_id, attempts, completed_at")
            .eq("user_id", user.id)
            .eq("skill_level", preference.skill_level)
            .order("updated_at", { ascending: false });
          if (progressError) throw progressError;
          if (!active) return;
          setProgress((records ?? []) as SavedLearningLevelProgress[]);
        } else {
          const { data: placement, error: placementError } = await supabase
            .from("player_rating_placements")
            .select("skill_level")
            .eq("user_id", user.id)
            .maybeSingle();
          if (placementError) throw placementError;
          if (placement && isRatingSkillLevel(placement.skill_level)) {
            const suggested = toLearningSkillLevel(placement.skill_level);
            setPendingSkillLevel(suggested);
          }
          setSkillLevel(null);
          setLockedAt(null);
          setProgress([]);
        }
      } catch (error) {
        console.error("Der Lernpfad konnte nicht geladen werden:", error);
        if (active) setErrorMessage("Dein Lernpfad konnte nicht geladen werden. Bitte versuche es erneut.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [retry]);

  useEffect(() => {
    if (!skillLevel) return;
    const hashId = window.location.hash.slice(1);
    const lessonExists = getLearningPath(skillLevel).islands.some((island) =>
      island.lessons.some((lesson) => lesson.id === hashId),
    );
    if (!lessonExists) return;
    const frame = window.requestAnimationFrame(() => setActiveLessonId(hashId));
    return () => window.cancelAnimationFrame(frame);
  }, [skillLevel]);

  useEffect(() => {
    if (!newlyUnlockedId) return;
    const timer = window.setTimeout(() => setNewlyUnlockedId(""), 1700);
    return () => window.clearTimeout(timer);
  }, [newlyUnlockedId]);

  const path = skillLevel ? getLearningPath(skillLevel) : null;
  const status = path ? getLearningPathStatus(path, progress) : null;
  const flatLessonStatuses = status?.islands.flatMap((island) => island.lessons) ?? [];
  const activeLessonStatus = flatLessonStatuses.find((item) => item.lesson.id === activeLessonId)
    ?? flatLessonStatuses.find((item) => item.lesson.id === status?.currentLesson?.id)
    ?? flatLessonStatuses.find((item) => item.unlocked)
    ?? null;
  const activeLesson = activeLessonStatus?.lesson ?? null;
  const activeLessonIndex = activeLesson
    ? flatLessonStatuses.findIndex((item) => item.lesson.id === activeLesson.id)
    : -1;
  const nextLesson = flatLessonStatuses
    .slice(activeLessonIndex + 1)
    .find((item) => item.unlocked && !item.completed)?.lesson ?? null;
  const attempts = activeLesson
    ? progress.find((record) => record.level_id === activeLesson.id)?.attempts ?? 0
    : 0;
  const isLocked = Boolean(lockedAt) || Boolean(
    skillLevel && progress.some((record) => (
      record.level_id === firstLevelBySkill[skillLevel] && record.completed_at
    )),
  );

  async function saveSkillLevel() {
    if (!pendingSkillLevel || savingLevel || !userId) return;
    setSavingLevel(true);
    setErrorMessage("");
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("set_my_learning_path_level", {
        p_skill_level: pendingSkillLevel,
      });
      if (error) throw error;
      const nextLockedAt = readLockedAt(data);
      setSkillLevel(pendingSkillLevel);
      setLockedAt(nextLockedAt);
      await loadProgress(pendingSkillLevel);
      setActiveLessonId("");
    } catch (error) {
      console.error("Die Lernstufe konnte nicht gespeichert werden:", error);
      setErrorMessage("Deine Lernstufe konnte nicht gespeichert werden. Bitte versuche es erneut.");
    } finally {
      setSavingLevel(false);
    }
  }

  async function recordAttempt(level: LearningSkillLevel, lessonId: string, solved: boolean, attemptId: string) {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("record_my_learning_path_attempt", {
      p_skill_level: level,
      p_level_id: lessonId,
      p_completed: solved,
      p_attempt_id: attemptId,
    });
    if (error) {
      console.error("Der Lernpfad-Versuch konnte nicht gespeichert werden:", error);
      return "Dein Versuch konnte nicht gespeichert werden. Prüfe deine Verbindung und versuche es erneut.";
    }

    try {
      const records = await loadProgress(level);
      const completed = records.some((record) => record.level_id === lessonId && record.completed_at);
      if (solved && completed) {
        const lessonIndex = flatLessonStatuses.findIndex((item) => item.lesson.id === lessonId);
        const next = flatLessonStatuses.slice(lessonIndex + 1).find((item) => !item.completed);
        if (next) setNewlyUnlockedId(next.lesson.id);
      }
      const nextLockedAt = readLockedAt(data);
      if (nextLockedAt) setLockedAt(nextLockedAt);
    } catch (loadError) {
      console.error("Gespeicherter Lernfortschritt konnte nicht aktualisiert werden:", loadError);
      return "Dein Ergebnis wurde gespeichert, aber die Anzeige konnte nicht aktualisiert werden. Lade den Lernpfad neu.";
    }
    return null;
  }

  function selectLesson(lessonId: string) {
    setActiveLessonId(lessonId);
    window.history.replaceState(null, "", `#${lessonId}`);
    window.requestAnimationFrame(() => {
      document.getElementById(lessonId)?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    });
  }

  if (loading) {
    return <p role="status" className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-sm text-neutral-300">Deine Lernwelt wird geladen …</p>;
  }

  if (!userId) {
    return (
      <section className="rounded-3xl border border-[#d4af37]/25 bg-[#111315] p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e7c95c]">Deine Lernwelt</p>
        <h2 className="mt-2 text-2xl font-bold text-white">Dein eigener Weg durch ChessCage</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-300">Melde dich an, damit wir deine Spielstärke, freigeschalteten Level und Ergebnisse dauerhaft deinem Account zuordnen können.</p>
        <Link href="/login" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#d4af37] px-4 py-2.5 text-sm font-bold text-[#101113] transition hover:bg-[#e7c95c]">Anmelden und starten →</Link>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300/25 bg-rose-300/[0.06] p-4 text-sm text-rose-100">
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setRetry((value) => value + 1)} className="font-semibold underline underline-offset-4">Erneut laden</button>
        </div>
      )}

      {!skillLevel ? (
        <section className="rounded-3xl border border-[#d4af37]/25 bg-[#111315] p-5 shadow-xl shadow-black/20 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e7c95c]">Dein Lernpfad beginnt hier</p>
          <h2 className="mt-2 text-2xl font-bold text-white">Welche Stufe passt zu dir?</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">Die drei Inseln und ihre Aufgaben richten sich nach deiner Wahl. Du kannst sie bis zum Abschluss des ersten Levels noch ändern.</p>
          <fieldset className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <legend className="sr-only">Lernstufe auswählen</legend>
            {LEARNING_SKILL_LEVELS.map((level) => (
              <label key={level} className={`island-hover-lift flex min-h-20 cursor-pointer items-start gap-3 rounded-2xl border p-3 ${pendingSkillLevel === level ? "border-[#d4af37]/60 bg-[#d4af37]/[0.08]" : "border-white/10 bg-black/20 hover:border-white/20"}`}>
                <input type="radio" name="learning-skill-level" value={level} checked={pendingSkillLevel === level} onChange={() => setPendingSkillLevel(level)} className="mt-1 accent-[#d4af37]" />
                <span><strong className="text-sm text-white">{LEARNING_SKILL_LEVEL_LABELS[level]}</strong><span className="mt-1 block text-xs leading-5 text-neutral-400">{skillLevelDescriptions[level]}</span></span>
              </label>
            ))}
          </fieldset>
          <button type="button" onClick={() => void saveSkillLevel()} disabled={!pendingSkillLevel || savingLevel} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#d4af37] px-5 py-2.5 text-sm font-bold text-[#101113] transition hover:bg-[#e7c95c] disabled:cursor-not-allowed disabled:opacity-50">
            {savingLevel ? "Lernpfad wird vorbereitet …" : "Meine Inselwelt öffnen →"}
          </button>
        </section>
      ) : (
        <>
          {!isLocked && (
            <section className="rounded-2xl border border-white/[0.08] bg-[#111315] p-4 sm:flex sm:items-end sm:justify-between sm:gap-6">
              <div className="min-w-0 flex-1">
                <label htmlFor="learning-level" className="text-xs font-semibold uppercase tracking-[0.15em] text-[#e7c95c]">Deine Spielstärke</label>
                <select id="learning-level" value={pendingSkillLevel ?? skillLevel} onChange={(event) => {
                  if (isLearningSkillLevel(event.target.value)) setPendingSkillLevel(event.target.value);
                }} className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white sm:max-w-sm">
                  {LEARNING_SKILL_LEVELS.map((level) => <option key={level} value={level}>{LEARNING_SKILL_LEVEL_LABELS[level]}</option>)}
                </select>
                <p className="mt-2 text-xs text-neutral-500">Bis zum Abschluss deines ersten Levels änderbar. Fortschritt pro Stufe bleibt erhalten.</p>
              </div>
              {pendingSkillLevel !== skillLevel && (
                <button type="button" onClick={() => void saveSkillLevel()} disabled={savingLevel} className="mt-3 min-h-11 shrink-0 rounded-xl border border-[#d4af37]/40 px-4 py-2 text-sm font-semibold text-[#f1d978] transition hover:bg-[#d4af37]/10 disabled:opacity-50 sm:mt-0">
                  {savingLevel ? "Wird gespeichert …" : "Stufe übernehmen"}
                </button>
              )}
            </section>
          )}
          {isLocked && (
            <p className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.05] px-4 py-3 text-sm text-emerald-100/80">
              Deine Stufe ist nach dem ersten Levelabschluss festgelegt. Alle Trainingsbereiche bleiben unabhängig davon erreichbar.
            </p>
          )}

          <section aria-label="Alle Trainingsbereiche" className="flex flex-wrap gap-2">
            {trainingLinks.map((item) => (
              <Link key={item.href} href={item.href} className="island-hover-lift rounded-full border border-white/10 bg-white/[0.025] px-3 py-2 text-xs font-medium text-neutral-300 hover:border-[#d4af37]/30 hover:text-white">
                {item.label} <span aria-hidden="true" className="ml-1 text-[#d4af37]">↗</span>
              </Link>
            ))}
          </section>

          {path && status && (
            <section aria-label="Interaktive Inselwelt" className="island-world-scene rounded-[2rem] border border-[#d4af37]/20 p-4 shadow-[0_26px_90px_rgba(0,0,0,0.42)] sm:p-7">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <span className="island-world-glint absolute left-[14%] top-[12%] h-1 w-1 rounded-full bg-[#f7e7a1]" />
                <span className="island-world-glint absolute right-[17%] top-[28%] h-1.5 w-1.5 rounded-full bg-[#e7c95c]" style={{ animationDelay: "1.2s" }} />
                <span className="island-world-glint absolute bottom-[18%] left-[28%] h-1 w-1 rounded-full bg-white" style={{ animationDelay: "2.1s" }} />
              </div>

              <header className="relative z-10 grid gap-5 border-b border-white/[0.08] pb-5 sm:grid-cols-[1fr_auto] sm:items-end">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#e7c95c]">Dein Lernpfad · {LEARNING_SKILL_LEVEL_LABELS[skillLevel]}</p>
                  <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">{path.title}</h2>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-neutral-300">{path.tagline}</p>
                </div>
                <div className="sm:min-w-48 sm:text-right">
                  <p className="text-sm font-semibold text-white">{status.completedLessons} von {status.totalLessons} Leveln</p>
                  <p className="mt-1 text-xs text-neutral-400">{status.progressPercent}% deiner Inselwelt erkundet</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#9b791f] via-[#d4af37] to-[#f3df83] transition-[width] duration-700 ease-out" style={{ width: `${status.progressPercent}%` }} />
                  </div>
                </div>
              </header>

              <p className="relative z-10 mt-4 text-sm text-neutral-300">
                {status.currentLesson
                  ? <>Als Nächstes: <strong className="text-[#f1d978]">{status.currentLesson.title}</strong></>
                  : "Alle drei Hauptinseln dieser Stufe sind abgeschlossen."}
              </p>

              <div className="relative z-10 mt-6 space-y-5">
                {status.islands.map((islandStatus, islandIndex) => {
                  const isCurrentIsland = islandStatus.island.id === status.currentIsland.id;
                  return (
                    <div key={islandStatus.island.id}>
                      {islandIndex > 0 && (
                        <div aria-hidden="true" className="island-route-trail island-route-trail-vertical mx-auto mb-4 h-7 w-0.5 opacity-70" />
                      )}
                      <section id={`island-${islandStatus.island.id}`} className={`island-card-arrive rounded-3xl border p-4 sm:p-5 ${isCurrentIsland ? "border-[#d4af37]/30 bg-[#d4af37]/[0.035]" : islandStatus.unlocked ? "border-white/[0.1] bg-black/20" : "border-white/[0.06] bg-black/15 opacity-75"}`} style={{ "--island-stagger": `${islandIndex * 130}ms` } as CSSProperties}>
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-4">
                            <div className={`island-landmass-float relative flex h-16 w-16 shrink-0 items-center justify-center rounded-[42%_58%_61%_39%/48%_44%_56%_52%] border bg-gradient-to-br from-[#4a3912]/80 via-[#1c1b18] to-[#141618] shadow-[inset_0_0_18px_rgba(212,175,55,0.12),0_10px_28px_rgba(0,0,0,0.4)] ${isCurrentIsland ? "border-[#e7c95c]/55 island-current-pulse" : "border-[#d4af37]/20"}`}>
                              <span aria-hidden="true" className="absolute inset-2 rounded-[inherit] border border-[#d4af37]/20" />
                              <span className="relative text-2xl font-bold text-[#f1d978]">{String(islandIndex + 1).padStart(2, "0")}</span>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#c5aa50]">Hauptinsel {islandIndex + 1}{islandStatus.completed ? " · abgeschlossen" : ""}</p>
                              <h3 className="mt-1 text-lg font-bold leading-tight text-white sm:text-xl">{islandStatus.island.title}</h3>
                              <p className="mt-1 text-xs text-neutral-400">{islandStatus.island.subtitle}</p>
                            </div>
                          </div>
                          <p className="max-w-sm text-xs leading-5 text-neutral-400 sm:text-right">{islandStatus.island.description}</p>
                        </div>

                        <div className="relative mt-5 grid grid-cols-3 gap-2 sm:gap-4">
                          <div aria-hidden="true" className="island-route-trail absolute left-[16%] right-[16%] top-5 h-px opacity-55" />
                          {islandStatus.lessons.map((lessonStatus, lessonIndex) => {
                            const isCurrent = status.currentLesson?.id === lessonStatus.lesson.id;
                            const isActive = activeLesson?.id === lessonStatus.lesson.id;
                            const justUnlocked = newlyUnlockedId === lessonStatus.lesson.id;
                            return (
                              <button
                                key={lessonStatus.lesson.id}
                                type="button"
                                disabled={!lessonStatus.unlocked}
                                aria-current={isCurrent ? "step" : undefined}
                                aria-label={`${lessonStatus.lesson.title}${lessonStatus.completed ? ", abgeschlossen" : lessonStatus.unlocked ? ", offen" : ", gesperrt"}`}
                                onClick={() => selectLesson(lessonStatus.lesson.id)}
                                className={`island-level-arrive island-hover-lift relative z-[1] flex min-w-0 flex-col items-center rounded-2xl border px-1.5 py-2 text-center transition-colors disabled:cursor-not-allowed ${lessonStatus.completed ? "border-emerald-300/25 bg-[#10201a] hover:border-emerald-200/45" : isCurrent ? "island-current-pulse border-[#d4af37]/55 bg-[#211d10] text-white" : isActive ? "border-[#d4af37]/45 bg-[#1a1811]" : lessonStatus.unlocked ? "border-white/10 bg-[#151719] hover:border-[#d4af37]/35" : "border-white/[0.06] bg-[#101214] text-neutral-600"}`}
                                style={{ "--island-stagger": `${islandIndex * 130 + lessonIndex * 110}ms` } as CSSProperties}
                              >
                                <span className={`flex h-9 w-9 items-center justify-center rounded-full border text-xs font-bold ${lessonStatus.completed ? "border-emerald-300/35 bg-emerald-300/10 text-emerald-100" : lessonStatus.unlocked ? "border-[#d4af37]/30 bg-[#d4af37]/[0.08] text-[#f1d978]" : "border-white/[0.08] bg-white/[0.025] text-neutral-600"} ${justUnlocked ? "island-success-pop" : ""}`}>
                                  {lessonStatus.completed ? "✓" : lessonStatus.unlocked ? String(lessonIndex + 1) : "·"}
                                </span>
                                <span className="mt-2 line-clamp-2 min-h-8 max-w-full text-[10px] font-semibold leading-4 text-neutral-200 sm:text-xs">{lessonStatus.lesson.title}</span>
                                <span className="mt-1 text-[9px] uppercase tracking-[0.11em] text-neutral-500">
                                  {lessonStatus.completed ? "Erledigt" : lessonStatus.unlocked ? lessonStatus.lesson.kind === "checkpoint" ? "Prüfung" : lessonStatus.lesson.kind === "exercise" ? "Übung" : "Lektion" : "Gesperrt"}
                                </span>
                                {isCurrent && <span className="sr-only">Aktuelles Level</span>}
                              </button>
                            );
                          })}
                        </div>
                        {islandStatus.island.relatedTraining && (
                          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-white/[0.06] pt-3">
                            {islandStatus.island.relatedTraining.map((item) => (
                              <Link key={item.href} href={item.href} className="text-[11px] font-medium text-neutral-500 underline decoration-white/15 underline-offset-4 transition hover:text-[#f1d978]">{item.label} ↗</Link>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {path && activeLessonStatus && activeLesson && (
            <div id={activeLesson.id} className="scroll-mt-24">
              <LearningPathExercise
                key={`${skillLevel}-${activeLesson.id}`}
                lesson={activeLesson}
                skillLevel={skillLevel}
                completed={activeLessonStatus.completed}
                attempts={attempts}
                nextLesson={nextLesson}
                onRecordAttempt={(solved, attemptId) => recordAttempt(skillLevel, activeLesson.id, solved, attemptId)}
                onSelectLesson={selectLesson}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
