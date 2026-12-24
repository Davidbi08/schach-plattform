"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type TouchEvent, type TransitionEvent, type WheelEvent } from "react";
import { HomeProfileFriends } from "@/components/home-profile-friends";
import { LearningPathHomeCard } from "@/components/learning-path-home-card";
import {
  ACCOUNT_PROGRESS_LOCAL_CHANGE_EVENT,
  ACCOUNT_PROGRESS_UPDATED_EVENT,
  readAccountProgress,
} from "@/lib/account-progress";

type ProgressKey = "opening" | "endgame" | "basics" | "mate";
type CourseProgressTotals = Record<ProgressKey, number>;
type CourseProgress = { counts: Record<ProgressKey, number> } | null;

type LearningCard = {
  title: string;
  href?: string;
  icon: "opening" | "endgame" | "middlegame" | "basics" | "mate";
  accent: string;
  progressKey?: ProgressKey;
};

const progressStorageKeys: Record<ProgressKey, string> = {
  opening: "schach-eroeffnungen-gelernt-v1",
  endgame: "schach-endspiel-lernen-v1",
  basics: "schach-regeln-lernen-v1",
  mate: "schach-mattsetzen-kurs-v1",
};

const learningCards: LearningCard[] = [
  { title: "Eröffnung", href: "/repertoire", icon: "opening", accent: "#d4af37", progressKey: "opening" },
  { title: "Endspiele", href: "/lernen/endspiele", icon: "endgame", accent: "#cfcfcf", progressKey: "endgame" },
  { title: "Mittelspiel", icon: "middlegame", accent: "#bda24f" },
  { title: "Basics", href: "/lernen/regeln", icon: "basics", accent: "#e5e5e5", progressKey: "basics" },
  { title: "Mattsetzen", href: "/lernen/mattsetzen", icon: "mate", accent: "#d4af37", progressKey: "mate" },
];

function CourseArtwork({ kind }: { kind: LearningCard["icon"] }) {
  if (kind === "opening") {
    return (
      <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-28 w-28">
        <g transform="rotate(-8 32 32)">
          <rect x="7" y="7" width="50" height="50" rx="4" stroke="currentColor" strokeWidth="2.5" />
          <path d="M19.5 7v50M32 7v50M44.5 7v50M7 19.5h50M7 32h50M7 44.5h50" stroke="currentColor" strokeOpacity=".7" strokeWidth="1.5" />
          <path d="M8 8h11v11H8zM33 8h11v11H33zM20 20h12v12H20zM45 20h11v12H45zM8 33h11v11H8zM33 33h11v11H33zM20 45h12v11H20zM45 45h11v11H45z" fill="currentColor" fillOpacity=".45" />
        </g>
      </svg>
    );
  }

  if (kind === "endgame") {
    return (
      <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-28 w-28">
        <path d="M32 5v13M24 11h16" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path d="M15 23h34l-5 27H20l-5-27Z" fill="currentColor" fillOpacity=".2" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M17 57h30M23 50l-4 7M41 50l4 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="16" cy="21" r="3.5" fill="currentColor" />
        <circle cx="48" cy="21" r="3.5" fill="currentColor" />
      </svg>
    );
  }

  if (kind === "middlegame") {
    return (
      <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-28 w-28">
        <circle cx="32" cy="32" r="23" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="13" stroke="currentColor" strokeOpacity=".75" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="4" fill="currentColor" />
        <path d="M32 3v10M61 32H51M32 61V51M3 32h10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === "basics") {
    return (
      <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-28 w-28">
        <path d="M6 10c9-3 18-2 26 4v40c-8-6-17-7-26-4V10Z" fill="currentColor" fillOpacity=".16" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M58 10c-9-3-18-2-26 4v40c8-6 17-7 26-4V10Z" fill="currentColor" fillOpacity=".28" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M13 21c5-1 10 0 14 2M13 31c5-1 10 0 14 2M51 21c-5-1-10 0-14 2M51 31c-5-1-10 0-14 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-28 w-28">
      <path d="m9 23 12 6 11-17 11 17 12-6-5 27H14L9 23Z" fill="currentColor" fillOpacity=".24" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="9" cy="20" r="4" fill="currentColor" />
      <circle cx="32" cy="10" r="4" fill="currentColor" />
      <circle cx="55" cy="20" r="4" fill="currentColor" />
      <path d="M17 57h30" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function LearningCardView({
  card,
  progress,
  total,
  index,
  interactive,
  active,
}: {
  card: LearningCard;
  progress: number | null;
  total: number;
  index: number;
  interactive: boolean;
  active: boolean;
}) {
  const planned = !card.href;
  const contents = (
    <div className="flex h-full items-center justify-between gap-2">
      <div className="min-w-0">
        <h3 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{card.title}</h3>
        <p className={`mt-2 text-sm font-medium ${planned ? "text-neutral-500" : "text-[#e7c95c]/80"}`}>
          {planned
            ? "Geplant"
            : `${progress === null ? "–" : progress.toLocaleString("de-DE")}/${total.toLocaleString("de-DE")}`}
        </p>
      </div>
      <span
        aria-hidden="true"
        className="dashboard-card-art flex h-32 w-32 shrink-0 items-center justify-center rounded-xl border border-[#d4af37]/15 bg-[#d4af37]/[0.025]"
        style={{ color: card.accent }}
      >
        <CourseArtwork kind={card.icon} />
      </span>
    </div>
  );
  const className = `dashboard-enter dashboard-card flex h-44 w-full items-center rounded-lg border border-[#d4af37]/15 bg-gradient-to-br from-neutral-900 to-neutral-950 p-4 text-left shadow-lg shadow-black/20 transition duration-300 hover:border-[#d4af37]/35 hover:shadow-xl sm:h-48 sm:px-6 ${planned ? "cursor-default" : "cursor-pointer hover:-translate-y-0.5"}`;
  const style = { animationDelay: `${index * 70}ms` };

  if (card.href && interactive) {
    return (
      <Link
        href={card.href}
        aria-label={`${card.title}: ${progress === null ? "Fortschritt nicht verfügbar" : `${progress} von ${total}`}`}
        aria-hidden={!active}
        tabIndex={active ? undefined : -1}
        className={className}
        style={style}
      >
        {contents}
      </Link>
    );
  }

  return (
    <div aria-hidden={!active} aria-disabled={planned || undefined} className={`${className} ${planned ? "opacity-90" : ""}`} style={style}>
      {contents}
    </div>
  );
}

export function HomeDashboard({
  progressTotals,
  openingVariantIds,
}: {
  progressTotals: CourseProgressTotals;
  openingVariantIds: string[];
}) {
  const [progress, setProgress] = useState<CourseProgress>(null);
  const [accountProgressReady, setAccountProgressReady] = useState(false);
  const [carouselIndex, setCarouselIndex] = useState(1);
  const [carouselTransition, setCarouselTransition] = useState(true);
  const touchStartX = useRef<number | null>(null);
  const wheelLockedUntil = useRef(0);

  const slides = [
    { card: learningCards[learningCards.length - 1], clone: true },
    ...learningCards.map((card) => ({ card, clone: false })),
    { card: learningCards[0], clone: true },
  ];

  useEffect(() => {
    function refreshProgress() {
      if (!accountProgressReady) {
        setProgress(null);
        return;
      }
      try {
        const saved = readAccountProgress();
        const openingKeys = Array.isArray(saved[progressStorageKeys.opening])
          ? saved[progressStorageKeys.opening] as string[]
          : [];
        const validOpeningKeys = new Set(openingVariantIds.flatMap((id) => [`${id}:w`, `${id}:b`]));
        const completedOpeningKeys = Array.from(new Set(openingKeys.filter((key) => validOpeningKeys.has(key))));
        setProgress({
          counts: {
            opening: completedOpeningKeys.length,
            endgame: Array.isArray(saved[progressStorageKeys.endgame]) ? new Set(saved[progressStorageKeys.endgame] as string[]).size : 0,
            basics: Array.isArray(saved[progressStorageKeys.basics]) ? new Set(saved[progressStorageKeys.basics] as string[]).size : 0,
            mate: Array.isArray(saved[progressStorageKeys.mate]) ? new Set(saved[progressStorageKeys.mate] as string[]).size : 0,
          },
        });
      } catch (error) {
        console.error("Lernfortschritt konnte nicht geladen werden:", error);
        setProgress(null);
      }
    }

    refreshProgress();
    window.addEventListener(ACCOUNT_PROGRESS_UPDATED_EVENT, refreshProgress);
    window.addEventListener(ACCOUNT_PROGRESS_LOCAL_CHANGE_EVENT, refreshProgress);
    window.addEventListener("storage", refreshProgress);
    return () => {
      window.removeEventListener(ACCOUNT_PROGRESS_UPDATED_EVENT, refreshProgress);
      window.removeEventListener(ACCOUNT_PROGRESS_LOCAL_CHANGE_EVENT, refreshProgress);
      window.removeEventListener("storage", refreshProgress);
    };
  }, [accountProgressReady, openingVariantIds]);

  useEffect(() => {
    if (carouselTransition) return;
    const frame = window.requestAnimationFrame(() => setCarouselTransition(true));
    return () => window.cancelAnimationFrame(frame);
  }, [carouselTransition]);

  function finishCarouselTransition(event: TransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== "transform") return;
    if (carouselIndex === 0) {
      setCarouselTransition(false);
      setCarouselIndex(learningCards.length);
    } else if (carouselIndex === slides.length - 1) {
      setCarouselTransition(false);
      setCarouselIndex(1);
    }
  }

  function moveCarousel(direction: -1 | 1) {
    const lastIndex = slides.length - 1;
    setCarouselIndex((index) => {
      if (index === 0 || index === lastIndex) return index;
      return index + direction;
    });
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (touchStartX.current === null) return;
    const endX = event.changedTouches[0]?.clientX;
    const distance = endX === undefined ? 0 : touchStartX.current - endX;
    touchStartX.current = null;
    if (Math.abs(distance) < 40) return;
    moveCarousel(distance > 0 ? 1 : -1);
  }

  function handleCarouselWheel(event: WheelEvent<HTMLDivElement>) {
    if (Math.abs(event.deltaX) < 30 || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    const now = performance.now();
    if (now < wheelLockedUntil.current) return;
    wheelLockedUntil.current = now + 500;
    moveCarousel(event.deltaX > 0 ? 1 : -1);
  }

  const activeSlide = slides[carouselIndex];

  return (
    <main className="min-h-screen bg-transparent px-4 pb-8 pt-5 text-white sm:px-7 md:px-8 md:pt-8">
      <HomeProfileFriends onAccountProgressReady={setAccountProgressReady}>
        <LearningPathHomeCard />
        <section aria-labelledby="learning-heading" className="dashboard-enter" style={{ animationDelay: "90ms" }}>
          <div className="mb-3 flex items-end justify-between gap-3 border-b border-[#d4af37]/20 pb-3">
            <h2 id="learning-heading" className="text-xl font-bold tracking-tight sm:text-2xl">Was möchtest du lernen?</h2>
          </div>

          <div className="relative">
            <div
              className="overflow-hidden px-8 py-2"
              onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
              onTouchEnd={handleTouchEnd}
              onWheel={handleCarouselWheel}
              style={{ touchAction: "pan-y" }}
            >
              <div
                onTransitionEnd={finishCarouselTransition}
                className={`flex ${carouselTransition ? "transition-transform duration-500 ease-[cubic-bezier(.22,.61,.36,1)]" : "transition-none"}`}
                style={{
                  width: `${slides.length * 100}%`,
                  transform: `translateX(-${(carouselIndex / slides.length) * 100}%)`,
                }}
              >
                {slides.map(({ card, clone }, index) => (
                  <div key={`${card.title}-${index}`} style={{ flex: `0 0 ${100 / slides.length}%` }}>
                    <LearningCardView
                      card={card}
                      index={index}
                      progress={card.progressKey && progress ? progress.counts[card.progressKey] : null}
                      total={card.progressKey ? progressTotals[card.progressKey] : 0}
                      interactive={!clone}
                      active={index === carouselIndex}
                    />
                  </div>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => moveCarousel(-1)} aria-label="Vorheriges Lernthema" className="absolute left-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-neutral-950/95 text-xl text-white shadow-lg transition hover:scale-110 hover:border-white/40">
              ‹
            </button>
            <button type="button" onClick={() => moveCarousel(1)} aria-label="Nächstes Lernthema" className="absolute right-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-neutral-950/95 text-xl text-white shadow-lg transition hover:scale-110 hover:border-white/40">
              ›
            </button>
          </div>
          <span className="sr-only" aria-live="polite">
            Lernthema {activeSlide?.card.title ?? ""}
          </span>
        </section>
      </HomeProfileFriends>
    </main>
  );
}
