"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type TouchEvent, type TransitionEvent, type WheelEvent } from "react";
import {
  ACCOUNT_PROGRESS_LOCAL_CHANGE_EVENT,
  ACCOUNT_PROGRESS_UPDATED_EVENT,
  readAccountProgress,
} from "@/lib/account-progress";
import { formatLastSeen } from "@/lib/format-last-seen";
import { getProfileAvatarSrc } from "@/lib/profile-avatar";
import { createClient } from "@/lib/supabase/client";

type DashboardFriend = {
  id: string;
  username: string;
  avatar_url: string | null;
  last_seen_at: string | null;
};

type ProgressKey = "opening" | "endgame" | "basics" | "mate";
type CourseProgressTotals = Record<ProgressKey, number>;
type CourseProgress = Record<ProgressKey, number> | null;
type DashboardPanel = "socials" | "news" | null;

const socialProfiles = [
  { platform: "YouTube", href: "https://www.youtube.com/@chesscagecom" },
  { platform: "TikTok", href: "https://www.tiktok.com/@chesscagecom" },
  { platform: "Instagram", href: "https://www.instagram.com/chesscagecom/" },
] as const;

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

function CommunityIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6">
      <circle cx="9" cy="8" r="3" fill="#f5f5f5" fillOpacity=".12" stroke="#f5f5f5" strokeWidth="1.7" />
      <circle cx="17" cy="9" r="2.3" fill="#f5f5f5" fillOpacity=".12" stroke="#f5f5f5" strokeWidth="1.6" />
      <path d="M3.5 19c.4-3 2.2-4.5 5.5-4.5s5.1 1.5 5.5 4.5M14.4 15c3.4-.7 5.4.7 6.1 3.5" stroke="#f5f5f5" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function NewsIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6">
      <path d="M6 17V10a6 6 0 0 1 12 0v7l2 2H4l2-2Z" fill="#d4af37" fillOpacity=".18" stroke="#d4af37" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M10 21h4M12 2V1" stroke="#f5f5f5" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function SocialPlatformIcon({ platform }: { platform: "YouTube" | "TikTok" | "Instagram" }) {
  if (platform === "YouTube") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6">
        <rect x="3" y="5" width="18" height="14" rx="4" stroke="#f5f5f5" strokeWidth="1.7" />
        <path d="m10 9 5 3-5 3V9Z" fill="#f5f5f5" />
      </svg>
    );
  }
  if (platform === "TikTok") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6">
        <path d="M14 4v10.5a3.5 3.5 0 1 1-3-3.46M14 4c.5 2.7 2.2 4.2 5 4.5" stroke="#f5f5f5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M14 4v8.5a3.5 3.5 0 1 1-3-3.46" stroke="#f5f5f5" strokeOpacity=".7" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" stroke="#f5f5f5" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="4" stroke="#f5f5f5" strokeWidth="1.6" />
      <circle cx="17.5" cy="6.8" r="1" fill="#cfcfcf" />
    </svg>
  );
}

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

function DashboardPanelView({ panel, onClose }: { panel: Exclude<DashboardPanel, null>; onClose: () => void }) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const heading = panel === "socials" ? "ChessCage auf Social Media" : "Neues bei ChessCage";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center">
      <button type="button" aria-label="Menü schließen" onClick={onClose} className="absolute inset-0 cursor-default" />
      <section role="dialog" aria-modal="true" aria-labelledby="dashboard-panel-heading" className="dashboard-enter relative z-10 w-full max-w-md rounded-2xl border border-white/15 bg-neutral-950 p-5 shadow-2xl shadow-black/50">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id="dashboard-panel-heading" className="text-lg font-bold text-white">{heading}</h2>
          <button type="button" onClick={onClose} aria-label="Menü schließen" className="rounded-lg px-2 py-1 text-xl leading-none text-neutral-400 transition hover:bg-white/10 hover:text-white">×</button>
        </div>
        {panel === "socials" ? (
          <ul className="divide-y divide-white/[0.08]">
            {socialProfiles.map(({ platform, href }) => (
              <li key={platform}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-white/[0.04]"
                >
                  <SocialPlatformIcon platform={platform} />
                  <span className="flex-1 font-semibold text-neutral-100">{platform}</span>
                  <span className="text-xs text-[#e7c95c]/80 transition-colors group-hover:text-[#e7c95c]">Profil öffnen <span aria-hidden="true">↗</span></span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-sm leading-6 text-neutral-300">Hier erscheinen künftig Neuigkeiten und Updates zur Plattform.</p>
            <span className="mt-3 inline-flex rounded-full border border-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-300">In Planung</span>
          </div>
        )}
      </section>
    </div>
  );
}

export function HomeDashboard({ progressTotals }: { progressTotals: CourseProgressTotals }) {
  const [username, setUsername] = useState("Schachfreund");
  const [friends, setFriends] = useState<DashboardFriend[]>([]);
  const [loading, setLoading] = useState(true);
  const [friendsError, setFriendsError] = useState("");
  const [progress, setProgress] = useState<CourseProgress>(null);
  const [panel, setPanel] = useState<DashboardPanel>(null);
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
    let active = true;

    async function loadDashboard() {
      try {
        const supabase = createClient();
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user) {
          if (active) setFriendsError("Melde dich an, um deine Freunde zu sehen.");
          return;
        }

        const [{ data: profile, error: profileError }, { data: friendData, error: friendError }] = await Promise.all([
          supabase.from("profiles").select("username").eq("id", user.id).maybeSingle(),
          supabase.rpc("get_my_friends"),
        ]);
        if (profileError) {
          console.error("Der Dashboard-Name konnte nicht geladen werden:", profileError);
        }
        if (active && profile?.username) setUsername(profile.username);
        if (friendError) throw friendError;
        if (active) setFriends((friendData ?? []) as DashboardFriend[]);
      } catch (error) {
        console.error("Dashboard- und Freundesdaten konnten nicht vollständig geladen werden:", error);
        if (active) setFriendsError("Freundesdaten konnten nicht geladen werden.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function refreshFriends() {
      if (document.visibilityState !== "visible") return;
      try {
        const { data, error } = await supabase.rpc("get_my_friends");
        if (error) throw error;
        if (active) {
          setFriends((data ?? []) as DashboardFriend[]);
          setFriendsError("");
        }
      } catch (error) {
        console.error("Freundesstatus konnte nicht aktualisiert werden:", error);
      }
    }

    const interval = window.setInterval(() => void refreshFriends(), 60_000);
    document.addEventListener("visibilitychange", refreshFriends);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshFriends);
    };
  }, []);

  useEffect(() => {
    function refreshProgress() {
      try {
        const saved = readAccountProgress();
        setProgress({
          opening: Array.isArray(saved[progressStorageKeys.opening]) ? new Set(saved[progressStorageKeys.opening] as string[]).size : 0,
          endgame: Array.isArray(saved[progressStorageKeys.endgame]) ? new Set(saved[progressStorageKeys.endgame] as string[]).size : 0,
          basics: Array.isArray(saved[progressStorageKeys.basics]) ? new Set(saved[progressStorageKeys.basics] as string[]).size : 0,
          mate: Array.isArray(saved[progressStorageKeys.mate]) ? new Set(saved[progressStorageKeys.mate] as string[]).size : 0,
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
  }, []);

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

  const openSocials = () => setPanel("socials");
  const openNews = () => setPanel("news");
  const activeSlide = slides[carouselIndex];

  return (
    <main className="min-h-screen bg-transparent px-4 pb-8 pt-5 text-white sm:px-7 md:px-8 md:pt-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="dashboard-enter grid grid-cols-3 items-center gap-2 rounded-3xl border border-[#d4af37]/15 bg-gradient-to-br from-neutral-900 via-neutral-950 to-black px-2 py-5 shadow-[0_18px_48px_rgba(0,0,0,0.24)] sm:px-5">
          <button type="button" onClick={openSocials} aria-haspopup="dialog" className="group flex min-w-0 flex-col items-center gap-1 rounded-2xl py-2 transition hover:bg-white/[0.04]">
            <span className="transition-transform duration-300 group-hover:-translate-y-1"><CommunityIcon /></span>
            <span className="text-[10px] font-bold tracking-[0.14em] text-neutral-200">SOZIALS</span>
            <span className="truncate text-[10px] text-neutral-500">Menü öffnen</span>
          </button>

          <div className="min-w-0 text-center">
            <p className="text-sm font-medium tracking-wide text-neutral-400">Hallo</p>
            <h1 className="mt-1 break-words text-xl font-bold leading-tight tracking-tight text-white [overflow-wrap:anywhere] sm:text-2xl">{username}!</h1>
          </div>

          <button type="button" onClick={openNews} aria-haspopup="dialog" className="group flex min-w-0 flex-col items-center gap-1 rounded-2xl py-2 transition hover:bg-white/[0.04]">
            <span className="transition-transform duration-300 group-hover:-translate-y-1"><NewsIcon /></span>
            <span className="text-[10px] font-bold tracking-[0.14em] text-neutral-200">NEUES</span>
            <span className="truncate text-[10px] text-neutral-500">Menü öffnen</span>
          </button>
        </header>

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
                      progress={card.progressKey && progress ? progress[card.progressKey] : null}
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

        <section aria-labelledby="friends-heading" className="dashboard-enter" style={{ animationDelay: "180ms" }}>
          <div className="flex items-end justify-between gap-3 border-b border-[#d4af37]/20 pb-3">
            <h2 id="friends-heading" className="text-xl font-bold tracking-tight">Freunde</h2>
            <Link href="/freunde" className="rounded-lg px-2 py-1 text-xs font-semibold text-neutral-300 transition hover:bg-white/[0.06] hover:text-white">Alle ansehen <span aria-hidden="true">→</span></Link>
          </div>

          <div className="mt-3 overflow-hidden rounded-2xl border border-white/10 bg-neutral-950/80">
            {loading ? (
              <p className="p-5 text-sm text-neutral-400" role="status">Freunde werden geladen …</p>
            ) : friendsError ? (
              <p className="p-5 text-sm text-amber-200" role="status">{friendsError}</p>
            ) : friends.length === 0 ? (
              <div className="p-5">
                <p className="text-sm text-neutral-300">Noch keine Freunde in deiner Liste.</p>
                <Link href="/freunde" className="mt-2 inline-flex text-xs font-semibold text-neutral-200 underline underline-offset-4">Freunde finden</Link>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {friends.slice(0, 5).map((friend) => {
                  const avatarSrc = getProfileAvatarSrc(friend.id, friend.avatar_url);
                  return (
                    <li key={friend.id}>
                      <Link href={`/profile/${encodeURIComponent(friend.username)}`} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.04]">
                        {avatarSrc
                          ? <img src={avatarSrc} alt="" className="h-11 w-11 shrink-0 rounded-full border border-white/15 bg-neutral-900 object-cover" />
                          : <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] font-bold text-neutral-200">{friend.username.slice(0, 1).toUpperCase()}</span>}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-white group-hover:text-neutral-200">{friend.username}</span>
                          <span className="mt-0.5 block text-[11px] text-neutral-500">{formatLastSeen(friend.last_seen_at)}</span>
                        </span>
                        <span aria-hidden="true" className="text-lg text-neutral-600 transition-transform group-hover:translate-x-1 group-hover:text-neutral-200">›</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
      {panel && <DashboardPanelView panel={panel} onClose={() => setPanel(null)} />}
    </main>
  );
}
