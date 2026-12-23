"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getProfileAvatarSrc } from "@/lib/profile-avatar";
import { createClient } from "@/lib/supabase/client";

type DashboardFriend = {
  id: string;
  username: string;
  avatar_url: string | null;
};

type LearningCard = {
  title: string;
  description: string;
  href?: string;
  icon: "opening" | "endgame" | "middlegame" | "basics" | "mate";
  accent: string;
};

const learningCards: LearningCard[] = [
  {
    title: "Eröffnung",
    description: "Starte deine Partien mit klaren Ideen und einem eigenen Repertoire.",
    href: "/repertoire",
    icon: "opening",
    accent: "#38bdf8",
  },
  {
    title: "Endspiele",
    description: "Übe Technik, Königsmarsch und die wichtigsten Endspielmotive.",
    href: "/lernen/endspiele",
    icon: "endgame",
    accent: "#fbbf24",
  },
  {
    title: "Mittelspiel",
    description: "Strategische Pläne und Figurenkoordination sind in Planung.",
    icon: "middlegame",
    accent: "#c084fc",
  },
  {
    title: "Basics",
    description: "Festige Regeln und Grundlagen für deine nächsten Partien.",
    href: "/lernen/regeln",
    icon: "basics",
    accent: "#34d399",
  },
  {
    title: "Mattsetzen",
    description: "Erkenne Mattbilder und bringe gewonnene Stellungen sicher zu Ende.",
    href: "/lernen/mattsetzen",
    icon: "mate",
    accent: "#fb7185",
  },
];

function CommunityIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6">
      <circle cx="9" cy="8" r="3" fill="#38bdf8" fillOpacity=".25" stroke="#38bdf8" strokeWidth="1.7" />
      <circle cx="17" cy="9" r="2.3" fill="#a78bfa" fillOpacity=".25" stroke="#a78bfa" strokeWidth="1.6" />
      <path d="M3.5 19c.4-3 2.2-4.5 5.5-4.5s5.1 1.5 5.5 4.5M14.4 15c3.4-.7 5.4.7 6.1 3.5" stroke="#38bdf8" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function NewsIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6">
      <path d="M6 17V10a6 6 0 0 1 12 0v7l2 2H4l2-2Z" fill="#c084fc" fillOpacity=".22" stroke="#c084fc" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M10 21h4" stroke="#f0abfc" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 2V1" stroke="#f0abfc" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function CourseArtwork({ kind }: { kind: LearningCard["icon"] }) {
  if (kind === "opening") {
    return (
      <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-16 w-16">
        <g transform="rotate(-8 32 32)">
          <rect x="10" y="10" width="44" height="44" rx="5" stroke="currentColor" strokeWidth="2.5" />
          <path d="M21 10v44M32 10v44M43 10v44M10 21h44M10 32h44M10 43h44" stroke="currentColor" strokeOpacity=".7" strokeWidth="1.5" />
          <path d="M11 11h10v10H11zM33 11h10v10H33zM22 22h10v10H22zM44 22h9v10h-9zM11 33h10v10H11zM33 33h10v10H33zM22 44h10v9H22zM44 44h9v9h-9z" fill="currentColor" fillOpacity=".5" />
        </g>
      </svg>
    );
  }

  if (kind === "endgame") {
    return (
      <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-16 w-16">
        <path d="M32 8v12M25 14h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path d="M19 26h26l-4 23H23l-4-23Z" fill="currentColor" fillOpacity=".25" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M20 55h24M25 49l-3 6M39 49l3 6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="20" cy="24" r="3" fill="currentColor" />
        <circle cx="44" cy="24" r="3" fill="currentColor" />
      </svg>
    );
  }

  if (kind === "middlegame") {
    return (
      <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-16 w-16">
        <circle cx="32" cy="32" r="21" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="12" stroke="currentColor" strokeOpacity=".75" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="4" fill="currentColor" />
        <path d="M32 5v9M59 32h-9M32 59v-9M5 32h9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === "basics") {
    return (
      <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-16 w-16">
        <path d="M9 14c8-3 16-2 23 3v34c-7-5-15-6-23-3V14Z" fill="currentColor" fillOpacity=".2" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M55 14c-8-3-16-2-23 3v34c7-5 15-6 23-3V14Z" fill="currentColor" fillOpacity=".32" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M15 23c4-1 8 0 12 2M15 31c4-1 8 0 12 2M49 23c-4-1-8 0-12 2M49 31c-4-1-8 0-12 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-16 w-16">
      <path d="m13 24 10 5 9-15 9 15 10-5-4 25H17l-4-25Z" fill="currentColor" fillOpacity=".28" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="13" cy="21" r="4" fill="currentColor" />
      <circle cx="32" cy="12" r="4" fill="currentColor" />
      <circle cx="51" cy="21" r="4" fill="currentColor" />
      <path d="M20 55h24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function LearningCardView({ card, index }: { card: LearningCard; index: number }) {
  const planned = !card.href;
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-500">
            {planned ? "Geplant" : "Lernbereich"}
          </span>
          <h3 className="mt-2 text-xl font-bold tracking-tight text-white">{card.title}</h3>
          <p className="mt-2 max-w-[15rem] text-sm leading-5 text-neutral-300">{card.description}</p>
        </div>
        <span
          aria-hidden="true"
          className="dashboard-card-art flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-2xl border"
          style={{ color: card.accent, backgroundColor: `${card.accent}18`, borderColor: `${card.accent}48` }}
        >
          <CourseArtwork kind={card.icon} />
        </span>
      </div>
      <div className={`mt-5 flex items-center justify-between border-t border-white/10 pt-3 text-xs font-semibold ${planned ? "text-neutral-500" : "text-white"}`}>
        <span>{planned ? "In Planung" : "Bereich öffnen"}</span>
        {!planned && <span aria-hidden="true" className="text-lg text-[#e7c95c]">→</span>}
      </div>
    </>
  );

  const className = "dashboard-enter dashboard-card group flex min-h-48 flex-[0_0_86%] snap-start flex-col justify-between rounded-2xl border border-white/10 bg-gradient-to-br from-neutral-900 to-neutral-950 p-4 text-left shadow-lg shadow-black/20 transition duration-300 hover:-translate-y-1 hover:border-white/25 hover:shadow-xl sm:flex-[0_0_48%] lg:flex-[0_0_36%]";
  const style = { animationDelay: `${index * 70}ms` };

  return card.href
    ? <Link data-course-card href={card.href} aria-label={`${card.title}: ${card.description}`} className={className} style={style}>{content}</Link>
    : <div data-course-card aria-disabled="true" className={`${className} cursor-not-allowed opacity-75`} style={style}>{content}</div>;
}

export function HomeDashboard() {
  const [username, setUsername] = useState("Schachfreund");
  const [friends, setFriends] = useState<DashboardFriend[]>([]);
  const [loading, setLoading] = useState(true);
  const [friendsError, setFriendsError] = useState("");
  const carouselRef = useRef<HTMLDivElement>(null);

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

  function scrollCourses(direction: -1 | 1) {
    const carousel = carouselRef.current;
    if (!carousel) return;
    const card = carousel.querySelector<HTMLElement>("[data-course-card]");
    carousel.scrollBy({ left: direction * ((card?.offsetWidth ?? carousel.clientWidth) + 16), behavior: "smooth" });
  }

  return (
    <main className="min-h-screen bg-black px-4 pb-8 pt-5 text-white sm:px-7 md:px-8 md:pt-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="dashboard-enter grid grid-cols-3 items-center gap-2 rounded-3xl border border-white/10 bg-gradient-to-b from-neutral-950 to-black px-2 py-5 sm:px-5">
          <Link href="/freunde" className="group flex min-w-0 flex-col items-center gap-1 rounded-2xl py-2 transition hover:bg-white/[0.04]">
            <span className="transition-transform duration-300 group-hover:-translate-y-1"><CommunityIcon /></span>
            <span className="text-[10px] font-bold tracking-[0.14em] text-sky-300">SOZIALS</span>
            <span className="truncate text-[10px] text-neutral-500">{loading ? "…" : friendsError ? "Freunde" : `${friends.length} Freunde`}</span>
          </Link>

          <div className="min-w-0 text-center">
            <p className="text-sm font-medium tracking-wide text-neutral-400">Hallo</p>
            <h1 className="mt-1 truncate text-xl font-bold tracking-tight text-white sm:text-2xl">{username}!</h1>
          </div>

          <div aria-label="Neuigkeiten und Updates: geplant" className="flex min-w-0 flex-col items-center gap-1 rounded-2xl py-2">
            <span className="transition-transform duration-300"><NewsIcon /></span>
            <span className="text-[10px] font-bold tracking-[0.14em] text-fuchsia-300">NEUES</span>
            <span className="truncate text-[10px] text-neutral-500">Updates geplant</span>
          </div>
        </header>

        <section aria-labelledby="learning-heading" className="dashboard-enter" style={{ animationDelay: "90ms" }}>
          <div className="mb-4 flex items-end justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#d4af37]">Dein nächster Zug</p>
              <h2 id="learning-heading" className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Was möchtest du lernen?</h2>
            </div>
            <span className="hidden text-xs text-neutral-500 sm:block">Wische für mehr Themen</span>
          </div>

          <div className="relative">
            <div ref={carouselRef} className="dashboard-carousel flex snap-x snap-mandatory gap-3 overflow-x-auto px-8 py-2 sm:gap-4">
              {learningCards.map((card, index) => (
                <LearningCardView key={card.title} card={card} index={index} />
              ))}
            </div>
            <button type="button" onClick={() => scrollCourses(-1)} aria-label="Vorheriges Lernthema" className="absolute left-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-neutral-950/95 text-xl text-[#e7c95c] shadow-lg transition hover:scale-110 hover:border-[#d4af37]">
              ‹
            </button>
            <button type="button" onClick={() => scrollCourses(1)} aria-label="Nächstes Lernthema" className="absolute right-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-neutral-950/95 text-xl text-[#e7c95c] shadow-lg transition hover:scale-110 hover:border-[#d4af37]">
              ›
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-neutral-600 sm:hidden">Wische nach links oder rechts für weitere Themen</p>
        </section>

        <section aria-labelledby="friends-heading" className="dashboard-enter" style={{ animationDelay: "180ms" }}>
          <div className="flex items-end justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-sky-300">Gemeinsam spielen</p>
              <h2 id="friends-heading" className="mt-1 text-xl font-bold tracking-tight">Freunde</h2>
            </div>
            <Link href="/freunde" className="rounded-lg px-2 py-1 text-xs font-semibold text-neutral-300 transition hover:bg-white/[0.06] hover:text-white">Alle ansehen <span aria-hidden="true">→</span></Link>
          </div>

          <p className="mt-3 text-xs text-neutral-500">Zuletzt-online-Zeitpunkte werden derzeit noch nicht erfasst.</p>
          <div className="mt-3 overflow-hidden rounded-2xl border border-white/10 bg-neutral-950/80">
            {loading ? (
              <p className="p-5 text-sm text-neutral-400" role="status">Freunde werden geladen …</p>
            ) : friendsError ? (
              <p className="p-5 text-sm text-amber-200" role="status">{friendsError}</p>
            ) : friends.length === 0 ? (
              <div className="p-5">
                <p className="text-sm text-neutral-300">Noch keine Freunde in deiner Liste.</p>
                <Link href="/freunde" className="mt-2 inline-flex text-xs font-semibold text-sky-300 underline underline-offset-4">Freunde finden</Link>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {friends.slice(0, 5).map((friend) => {
                  const avatarSrc = getProfileAvatarSrc(friend.id, friend.avatar_url);
                  return (
                    <li key={friend.id}>
                      <Link href={`/profile/${encodeURIComponent(friend.username)}`} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.04]">
                        {avatarSrc
                          ? <img src={avatarSrc} alt="" className="h-11 w-11 shrink-0 rounded-full border border-sky-400/30 bg-neutral-900 object-cover" />
                          : <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-violet-400/30 bg-violet-400/10 font-bold text-violet-300">{friend.username.slice(0, 1).toUpperCase()}</span>}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-white group-hover:text-sky-200">{friend.username}</span>
                          <span className="mt-0.5 block text-xs text-neutral-500">Zuletzt online: nicht erfasst</span>
                        </span>
                        <span aria-hidden="true" className="text-lg text-neutral-600 transition-transform group-hover:translate-x-1 group-hover:text-sky-300">›</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
