"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  getLearningPath,
  LEARNING_SKILL_LEVEL_LABELS,
  type LearningSkillLevel,
} from "@/lib/learning-paths";
import { getLearningPathStatus, type SavedLearningLevelProgress } from "@/lib/learning-path-progress";

function isLearningSkillLevel(value: string): value is LearningSkillLevel {
  return ["beginner", "advanced_beginner", "intermediate", "advanced", "expert"].includes(value);
}

export function LearningPathHomeCard() {
  const [loading, setLoading] = useState(true);
  const [skillLevel, setSkillLevel] = useState<LearningSkillLevel | null>(null);
  const [progress, setProgress] = useState<SavedLearningLevelProgress[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) {
          if (active) setSignedIn(false);
          return;
        }
        if (active) setSignedIn(true);
        const { data: preference, error: preferenceError } = await supabase
          .from("account_learning_paths")
          .select("skill_level")
          .eq("user_id", user.id)
          .maybeSingle();
        if (preferenceError) throw preferenceError;
        if (!active) return;
        if (!preference || !isLearningSkillLevel(preference.skill_level)) return;
        const { data: records, error: progressError } = await supabase
          .from("account_learning_path_progress")
          .select("level_id, attempts, completed_at")
          .eq("user_id", user.id)
          .eq("skill_level", preference.skill_level);
        if (progressError) throw progressError;
        if (!active) return;
        setSkillLevel(preference.skill_level);
        setProgress((records ?? []) as SavedLearningLevelProgress[]);
      } catch (loadError) {
        console.error("Der Lernpfad für das Dashboard konnte nicht geladen werden:", loadError);
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const status = skillLevel ? getLearningPathStatus(getLearningPath(skillLevel), progress) : null;
  const nextLesson = status?.currentLesson;
  const href = signedIn ? "/lernen/inselwelt" : "/login";

  return (
    <Link href={href} className="dashboard-enter island-hover-lift group relative mb-7 block overflow-hidden rounded-3xl border border-[#d4af37]/30 bg-[linear-gradient(115deg,#171714_0%,#111315_58%,#17130b_100%)] p-5 shadow-[0_20px_60px_rgba(0,0,0,0.28)] sm:p-6">
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 h-52 w-52 rounded-full border border-[#d4af37]/10 transition-transform duration-700 group-hover:scale-125" />
      <span aria-hidden="true" className="pointer-events-none absolute right-8 top-8 h-24 w-24 rounded-full bg-[#d4af37]/[0.06] blur-2xl transition-opacity duration-500 group-hover:opacity-90" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="island-world-glint mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#d4af37]/30 bg-black/30 text-[#e7c95c]">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6">
              <path d="M12 2.8 14.6 9.4 21.7 12l-7.1 2.6L12 21.2l-2.6-6.6L2.3 12l7.1-2.6L12 2.8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              <circle cx="12" cy="12" r="2" fill="currentColor" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#e7c95c]">Dein Lernpfad</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
              {loading ? "Dein Weg zum besseren Schach" : status?.currentIsland.title ?? "Deine persönliche Inselwelt"}
            </h2>
            <p className="mt-1 text-sm leading-5 text-neutral-300">
              {loading
                ? "Lernwelt wird geladen …"
                : error
                  ? "Öffne deine Lernwelt und lade deinen Fortschritt."
                  : !signedIn
                    ? "Melde dich an und starte einen Lernpfad passend zu deiner Spielstärke."
                    : !skillLevel
                      ? "Wähle deine Spielstärke und entdecke drei individuelle Hauptinseln."
                      : status
                        ? `Hauptinsel ${status.islands.findIndex((island) => island.island.id === status.currentIsland.id) + 1} · ${LEARNING_SKILL_LEVEL_LABELS[skillLevel]}${nextLesson ? ` · Nächstes Ziel: ${nextLesson.title}` : " · Alle Inseln abgeschlossen"}`
                        : "Deine persönliche Inselwelt wird vorbereitet."}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4 pl-16 sm:pl-0">
          {status && (
            <div className="min-w-24">
              <p className="text-right text-xs text-neutral-400">{status.completedLessons}/{status.totalLessons} Level</p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-to-r from-[#9b791f] to-[#f3df83] transition-[width] duration-700" style={{ width: `${status.progressPercent}%` }} />
              </div>
            </div>
          )}
          <span className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#d4af37] px-4 py-2.5 text-sm font-bold text-[#101113] transition group-hover:bg-[#e7c95c]">
            {signedIn ? "Lernpfad öffnen" : "Jetzt anmelden"} <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">→</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
