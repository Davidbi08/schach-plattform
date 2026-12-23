"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { getOnlineGamePgn, isOnlineGameRecord, ONLINE_HISTORY_OWNER_KEY, readOnlineHistory, type OnlineGameRecord } from "@/app/online/history-store";
import { createDailyLearningAssignment, findDailyLearningAssignment, type DailyLearningAssignment, type DailyLearningType } from "@/lib/daily-learning";
import { formatLastSeen } from "@/lib/format-last-seen";
import { getProfileAvatarSrc } from "@/lib/profile-avatar";
import { createClient } from "@/lib/supabase/client";
import {
  ACCOUNT_PROGRESS_LOCAL_CHANGE_EVENT,
  ACCOUNT_PROGRESS_OWNER_KEY,
  ACCOUNT_PROGRESS_UPDATED_EVENT,
} from "@/lib/account-progress";
import { getDailyExerciseLevel, getTacticsProgress, INITIAL_TACTICS_PROGRESS, subscribeToTacticsProgress } from "@/lib/tactics-progress";
import { getTacticsTheme } from "@/lib/tactics";

type DashboardProfile = {
  id: string;
  username: string;
  avatar_url: string | null;
};

type DashboardFriend = {
  id: string;
  username: string;
  avatar_url: string | null;
  last_seen_at: string | null;
};

type ClubGroup = {
  club_name: string;
};

type LoadState = {
  loading: boolean;
  error: string;
};

type Shortcut = {
  title: string;
  description: string;
  href: string | null;
  icon: "analysis" | "entry" | "opening" | "tactics" | "strategy" | "endgame" | "computer" | "friends";
};

const shortcuts: Shortcut[] = [
  { title: "Partie analysieren", description: "Stellungen verstehen", href: "/analyse", icon: "analysis" },
  { title: "Neue Partie eingeben", description: "Direkt zur Analyse", href: "/analyse", icon: "entry" },
  { title: "Eröffnungsrepertoire", description: "Varianten lernen", href: "/repertoire", icon: "opening" },
  { title: "Taktiktraining", description: "Aufgaben lösen", href: "/taktik", icon: "tactics" },
  { title: "Strategie", description: "Eigener Bereich in Planung", href: null, icon: "strategy" },
  { title: "Endspiele", description: "Endspielkurs öffnen", href: "/lernen/endspiele", icon: "endgame" },
  { title: "Gegen Computer", description: "Ungewertete Partie", href: "/bot", icon: "computer" },
  { title: "Freunde", description: "Freundesliste öffnen", href: "/freunde", icon: "friends" },
];

const dailyTypeLabels: Record<DailyLearningType, string> = {
  tactics: "Taktik des Tages",
  theory: "Schachtheorie des Tages",
  endgame: "Endspiel des Tages",
  checkmate: "Mattsetzen des Tages",
  opening: "Eröffnung des Tages",
};

function isDashboardFriend(value: unknown): value is DashboardFriend {
  if (!value || typeof value !== "object") return false;
  const friend = value as Partial<DashboardFriend>;
  return typeof friend.id === "string"
    && typeof friend.username === "string"
    && (typeof friend.avatar_url === "string" || friend.avatar_url === null)
    && (typeof friend.last_seen_at === "string" || friend.last_seen_at === null);
}

function isClubGroup(value: unknown): value is ClubGroup {
  return Boolean(value && typeof value === "object" && "club_name" in value && typeof value.club_name === "string");
}

function initials(value: string) {
  return Array.from(value.trim())[0]?.toLocaleUpperCase("de-DE") ?? "?";
}

function formatGameDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Datum unbekannt"
    : new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(date);
}

function localDayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function assignmentTitle(assignment: DailyLearningAssignment) {
  return assignment.type === "tactics"
    ? getTacticsTheme(assignment.puzzle.themes)
    : assignment.lesson.title;
}

function AvatarImage({ src, alt, className, loading = "lazy" }: {
  src: string;
  alt: string;
  className: string;
  loading?: "eager" | "lazy";
}) {
  // Avatar sources can be arbitrary HTTPS URLs or the authenticated same-origin proxy.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} width={80} height={80} loading={loading} decoding="async" className={className} />;
}

function ShortcutIcon({ name }: { name: Shortcut["icon"] }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" className="h-8 w-8">
      {name === "analysis" && (
        <>
          <circle cx="13.5" cy="13.5" r="8" stroke="currentColor" strokeWidth="2" />
          <path d="m19.5 19.5 7 7M10 13.5h7M13.5 10v7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {name === "entry" && (
        <>
          <path d="M7 5.5h11l7 7V26H7V5.5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M18 5.5v7h7M12 19h8M16 15v8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {name === "opening" && (
        <>
          <rect x="5" y="5" width="22" height="22" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M10.5 5v22M16 5v22M21.5 5v22M5 10.5h22M5 16h22M5 21.5h22" stroke="currentColor" strokeWidth="1.5" />
          <path d="M6 6h4v4H6zM17 6h4v4h-4zM11 17h4v4h-4zM22 22h4v4h-4z" fill="currentColor" fillOpacity=".45" />
        </>
      )}
      {name === "tactics" && (
        <>
          <path d="M7 24 15.5 8 24 24M11 17h9M23 8h3v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="15.5" cy="8" r="2" fill="currentColor" />
        </>
      )}
      {name === "strategy" && (
        <>
          <circle cx="16" cy="16" r="11" stroke="currentColor" strokeWidth="2" />
          <path d="m20.5 11.5-3 7-7 3 3-7 7-3Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </>
      )}
      {name === "endgame" && (
        <>
          <path d="M16 5v5M13.5 7.5h5M10 13h12l-2 10h-8l-2-10ZM8 27h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="10" cy="12" r="2" fill="currentColor" />
          <circle cx="22" cy="12" r="2" fill="currentColor" />
        </>
      )}
      {name === "computer" && (
        <>
          <rect x="4" y="6" width="24" height="17" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M12 27h8M16 23v4M10 16l4-4 3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {name === "friends" && (
        <>
          <circle cx="12" cy="11" r="4" stroke="currentColor" strokeWidth="2" />
          <circle cx="23" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
          <path d="M4.5 26c.5-4 3-6 7.5-6s7 2 7.5 6M20 20c3.5-.5 5.8 1.5 6.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

function DataCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.08] bg-black/25 px-3 py-3 sm:px-4">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500">{label}</p>
      <div className="mt-1.5 break-words text-sm font-semibold text-neutral-100">{children}</div>
    </div>
  );
}

function SectionHeading({ title, id, href, linkLabel }: { title: string; id?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-lg font-bold tracking-tight text-white">{title}</h2>
      {href && linkLabel && (
        <Link href={href} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-neutral-300 transition hover:bg-white/[0.06] hover:text-white">
          {linkLabel} <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}

function GameRow({ game }: { game: OnlineGameRecord }) {
  const opponent = game.color === "w" ? game.blackName : game.whiteName;
  const analysisHref = game.moves.length > 0
    ? `/analyse?${new URLSearchParams({ pgn: getOnlineGamePgn(game), playerColor: game.color }).toString()}`
    : null;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
        game.result === "win" ? "bg-[#d4af37]/10 text-[#e7c95c]"
          : game.result === "loss" ? "bg-white/[0.04] text-neutral-300"
            : "bg-white/[0.07] text-neutral-200"
      }`} aria-label={game.resultText}>
        {game.resultText}
      </span>
      <span className="min-w-36 flex-1">
        <span className="block truncate text-sm font-semibold text-neutral-100">Gegen {opponent || "Gegner unbekannt"}</span>
        <span className="mt-0.5 block text-xs text-neutral-500">
          {formatGameDate(game.playedAt)} · {game.color === "w" ? "Weiß" : "Schwarz"} · {game.timeControl}
        </span>
      </span>
      {analysisHref
        ? <Link href={analysisHref} className="rounded-lg border border-[#d4af37]/25 px-3 py-2 text-xs font-semibold text-[#f0d978] transition hover:border-[#d4af37]/50 hover:bg-[#d4af37]/[0.06]">Analysieren</Link>
        : <span className="text-right text-[11px] text-neutral-500">Keine Züge gespeichert</span>}
    </li>
  );
}

export function HomeDashboardOverview({
  openingProgressKeys,
  openingVariantIds,
  openingPerColor,
  onAccountProgressReady,
}: {
  openingProgressKeys: string[] | null;
  openingVariantIds: string[];
  openingPerColor: number;
  onAccountProgressReady: (ready: boolean) => void;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<DashboardProfile | null>(null);
  const [profileState, setProfileState] = useState<LoadState>({ loading: true, error: "" });
  const [friends, setFriends] = useState<DashboardFriend[]>([]);
  const [friendsState, setFriendsState] = useState<LoadState>({ loading: true, error: "" });
  const [clubs, setClubs] = useState<ClubGroup[]>([]);
  const [clubsState, setClubsState] = useState<LoadState>({ loading: true, error: "" });
  const [games, setGames] = useState<OnlineGameRecord[]>([]);
  const [gamesState, setGamesState] = useState<LoadState>({ loading: true, error: "" });
  const [today, setToday] = useState<string | null>(null);
  const [progressOwner, setProgressOwner] = useState<string | null | undefined>(undefined);
  const tacticsProgress = useSyncExternalStore(
    subscribeToTacticsProgress,
    getTacticsProgress,
    () => INITIAL_TACTICS_PROGRESS,
  );
  const progressReady = !authLoading
    && progressOwner !== undefined
    && (progressOwner === null || progressOwner === userId);
  const dashboardTacticsProgress = progressReady ? tacticsProgress : INITIAL_TACTICS_PROGRESS;
  const level = getDailyExerciseLevel(dashboardTacticsProgress.dailyExercisesCompleted);

  useEffect(() => {
    onAccountProgressReady(progressReady);
  }, [onAccountProgressReady, progressReady]);

  useEffect(() => {
    function refreshProgressOwner() {
      try {
        setProgressOwner(localStorage.getItem(ACCOUNT_PROGRESS_OWNER_KEY));
      } catch (error) {
        console.error("Kontozuordnung des Lernfortschritts konnte nicht gelesen werden:", error);
        setProgressOwner("");
      }
    }

    refreshProgressOwner();
    window.addEventListener(ACCOUNT_PROGRESS_UPDATED_EVENT, refreshProgressOwner);
    window.addEventListener(ACCOUNT_PROGRESS_LOCAL_CHANGE_EVENT, refreshProgressOwner);
    window.addEventListener("storage", refreshProgressOwner);
    return () => {
      window.removeEventListener(ACCOUNT_PROGRESS_UPDATED_EVENT, refreshProgressOwner);
      window.removeEventListener(ACCOUNT_PROGRESS_LOCAL_CHANGE_EVENT, refreshProgressOwner);
      window.removeEventListener("storage", refreshProgressOwner);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function loadProfile(id: string) {
      const { data, error } = await supabase.from("profiles").select("username, avatar_url").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    }

    async function loadFriends() {
      const { data, error } = await supabase.rpc("get_my_friends");
      if (error) throw error;
      return ((data ?? []) as unknown[]).filter(isDashboardFriend);
    }

    async function loadClubs() {
      const { data, error } = await supabase.rpc("list_my_chess_club_groups");
      if (error) throw error;
      return ((data ?? []) as unknown[]).filter(isClubGroup);
    }

    async function loadDashboard() {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!user) {
          if (active) {
            setProfileState({ loading: false, error: "Melde dich an, um dein persönliches Profil zu sehen." });
            setFriendsState({ loading: false, error: "Melde dich an, um deine Freunde zu sehen." });
            setClubsState({ loading: false, error: "Melde dich an, um deine Vereinsdaten zu sehen." });
          }
          return;
        }
        if (active) setUserId(user.id);

        const [profileResult, friendsResult, clubsResult] = await Promise.allSettled([
          loadProfile(user.id),
          loadFriends(),
          loadClubs(),
        ]);
        if (!active) return;

        if (profileResult.status === "fulfilled") {
          const value = profileResult.value;
          setProfile(value && typeof value.username === "string"
            ? { id: user.id, username: value.username, avatar_url: typeof value.avatar_url === "string" ? value.avatar_url : null }
            : null);
          setProfileState({ loading: false, error: "" });
        } else {
          console.error("Dashboard-Profil konnte nicht geladen werden:", profileResult.reason);
          setProfileState({ loading: false, error: "Profilinformationen sind derzeit nicht verfügbar." });
        }

        if (friendsResult.status === "fulfilled") {
          setFriends(friendsResult.value);
          setFriendsState({ loading: false, error: "" });
        } else {
          console.error("Dashboard-Freunde konnten nicht geladen werden:", friendsResult.reason);
          setFriendsState({ loading: false, error: "Freundesdaten konnten nicht geladen werden." });
        }

        if (clubsResult.status === "fulfilled") {
          setClubs(clubsResult.value);
          setClubsState({ loading: false, error: "" });
        } else {
          console.error("Dashboard-Vereine konnten nicht geladen werden:", clubsResult.reason);
          setClubsState({ loading: false, error: "Vereinsdaten konnten nicht geladen werden." });
        }
      } catch (error) {
        console.error("Dashboard-Anmeldedaten konnten nicht geladen werden:", error);
        if (active) {
          setProfileState({ loading: false, error: "Profilinformationen sind derzeit nicht verfügbar." });
          setFriendsState({ loading: false, error: "Freundesdaten konnten nicht geladen werden." });
          setClubsState({ loading: false, error: "Vereinsdaten konnten nicht geladen werden." });
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    void loadDashboard();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const supabase = createClient();

    async function refreshFriends() {
      if (document.visibilityState !== "visible") return;
      try {
        const { data, error } = await supabase.rpc("get_my_friends");
        if (error) throw error;
        if (active) {
          setFriends(((data ?? []) as unknown[]).filter(isDashboardFriend));
          setFriendsState({ loading: false, error: "" });
        }
      } catch (error) {
        console.error("Dashboard-Freundesstatus konnte nicht aktualisiert werden:", error);
      }
    }

    const interval = window.setInterval(() => void refreshFriends(), 60_000);
    document.addEventListener("visibilitychange", refreshFriends);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshFriends);
    };
  }, [userId]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;

    async function loadGames() {
      if (!userId) {
        setGames([]);
        setGamesState({ loading: false, error: "Melde dich an, um deine gespeicherten Partien zu sehen." });
        return;
      }

      try {
        const supabase = createClient();
        const owner = localStorage.getItem(ONLINE_HISTORY_OWNER_KEY);
        const localGames = owner && owner !== userId ? [] : readOnlineHistory();
        const { data, error } = await supabase.rpc("list_my_online_games");
        if (error) throw error;
        const remoteGames = ((data ?? []) as unknown[]).flatMap((value) => {
          if (!value || typeof value !== "object" || !("record" in value)) return [];
          return isOnlineGameRecord(value.record) ? [value.record] : [];
        });
        const merged = new Map(localGames.map((game) => [game.id, game]));
        remoteGames.forEach((game) => merged.set(game.id, game));
        if (active) {
          setGames([...merged.values()].sort((left, right) => right.playedAt.localeCompare(left.playedAt)));
          setGamesState({ loading: false, error: "" });
        }
      } catch (error) {
        console.error("Dashboard-Partien konnten nicht geladen werden:", error);
        if (active) {
          const owner = localStorage.getItem(ONLINE_HISTORY_OWNER_KEY);
          const localGames = owner && owner !== userId ? [] : readOnlineHistory();
          setGames(localGames.sort((left, right) => right.playedAt.localeCompare(left.playedAt)));
          setGamesState({
            loading: false,
            error: "Der synchronisierte Partieverlauf ist derzeit nicht verfügbar. Lokale Partien werden angezeigt.",
          });
        }
      }
    }

    const refresh = () => { void loadGames(); };
    refresh();
    window.addEventListener("online-history-updated", refresh);
    window.addEventListener("account-online-games-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      active = false;
      window.removeEventListener("online-history-updated", refresh);
      window.removeEventListener("account-online-games-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [authLoading, userId]);

  useEffect(() => {
    const updateToday = () => setToday(localDayKey(new Date()));
    updateToday();
    const interval = window.setInterval(updateToday, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const dailyAssignment = useMemo(() => {
    if (!today || !progressReady) return null;
    const saved = dashboardTacticsProgress.dailyAssignmentDate === today && dashboardTacticsProgress.dailyAssignmentId
      ? findDailyLearningAssignment(dashboardTacticsProgress.dailyAssignmentId)
      : null;
    return saved ?? createDailyLearningAssignment(
      new Date(`${today}T12:00:00`),
      dashboardTacticsProgress.rating,
      dashboardTacticsProgress.recent,
    );
  }, [
    today,
    progressReady,
    dashboardTacticsProgress.dailyAssignmentDate,
    dashboardTacticsProgress.dailyAssignmentId,
    dashboardTacticsProgress.rating,
    dashboardTacticsProgress.recent,
  ]);

  const lastCompletedAssignment = progressReady
    && dashboardTacticsProgress.dailyLastCompletedDate
    && dashboardTacticsProgress.dailyLastCompletedDate === dashboardTacticsProgress.dailyAssignmentDate
    && dashboardTacticsProgress.dailyAssignmentId
    ? findDailyLearningAssignment(dashboardTacticsProgress.dailyAssignmentId)
    : null;
  const avatarSrc = profile ? getProfileAvatarSrc(profile.id, profile.avatar_url) : null;
  const clubNames = Array.from(new Set(clubs.map((club) => club.club_name.trim()).filter(Boolean)));
  const completedVariants = useMemo(() => {
    if (!progressReady || !openingProgressKeys) return null;
    const saved = new Set(openingProgressKeys);
    const validVariants = openingVariantIds.filter((id) => saved.has(`${id}:w`) || saved.has(`${id}:b`));
    return {
      white: validVariants.filter((id) => saved.has(`${id}:w`)).length,
      black: validVariants.filter((id) => saved.has(`${id}:b`)).length,
    };
  }, [progressReady, openingProgressKeys, openingVariantIds]);

  return (
    <div className="space-y-5">
      <section className="dashboard-enter relative overflow-hidden rounded-3xl border border-[#d4af37]/20 bg-[radial-gradient(ellipse_at_top_right,rgba(212,175,55,0.12),transparent_42%),linear-gradient(135deg,#171717,#0a0a0a_64%,#050505)] p-5 shadow-[0_22px_60px_rgba(0,0,0,0.34)] sm:p-7">
        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)] lg:items-center">
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            {avatarSrc
              ? <AvatarImage src={avatarSrc} alt={profile ? `Profilbild von ${profile.username}` : ""} loading="eager" className="h-16 w-16 shrink-0 rounded-2xl border border-[#d4af37]/30 bg-neutral-900 object-cover sm:h-20 sm:w-20" />
              : <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#d4af37]/30 bg-[#d4af37]/[0.08] text-2xl font-bold text-[#e7c95c] sm:h-20 sm:w-20">{initials(profile?.username ?? "")}</span>}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#e7c95c]/80">Dein persönliches Schach-Dashboard</p>
              <h1 className="mt-2 break-words text-2xl font-bold leading-tight tracking-tight text-white [overflow-wrap:anywhere] sm:text-3xl">
                Hallo{profile?.username ? `, ${profile.username}` : ""}!
              </h1>
              {profileState.error
                ? <p className="mt-1 text-sm text-neutral-400" role="status">{profileState.error}</p>
                  : !profileState.loading && !profile?.username
                    ? <p className="mt-1 text-sm text-neutral-400">Profilname noch nicht hinterlegt · <Link href="/profile/setup" className="underline underline-offset-2 hover:text-white">Profil einrichten</Link></p>
                  : <Link href="/profile" className="mt-2 inline-flex text-xs font-semibold text-neutral-300 underline decoration-[#d4af37]/50 underline-offset-4 transition hover:text-white">Profil ansehen</Link>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
            <DataCard label="DWZ"><span className="text-neutral-400">Nicht im Profil hinterlegt</span></DataCard>
            <DataCard label="FIDE-Elo"><span className="text-neutral-400">Nicht im Profil hinterlegt</span></DataCard>
            <DataCard label="Verein">
              {clubsState.loading
                ? <span className="text-neutral-400">Wird geladen …</span>
                : clubsState.error
                  ? <span className="text-neutral-400">Nicht verfügbar</span>
                  : clubNames.length > 0
                    ? <span>{clubNames.slice(0, 2).join(", ")}{clubNames.length > 2 ? ` +${clubNames.length - 2}` : ""}</span>
                    : <span className="text-neutral-400">Keinem Verein zugeordnet</span>}
            </DataCard>
          </div>
        </div>
      </section>

      <section aria-labelledby="quick-access-heading">
        <SectionHeading id="quick-access-heading" title="Schnellzugriff" />
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {shortcuts.map((shortcut, index) => {
            const content = (
              <>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#d4af37]/15 bg-[#d4af37]/[0.06] text-[#e7c95c] transition group-hover:border-[#d4af37]/35 group-hover:bg-[#d4af37]/[0.1]">
                  <ShortcutIcon name={shortcut.icon} />
                </span>
                <span className="mt-3 block text-sm font-bold leading-snug text-white">{shortcut.title}</span>
                <span className={`mt-1 block text-xs leading-5 ${shortcut.href ? "text-neutral-500" : "text-amber-200/75"}`}>{shortcut.description}</span>
              </>
            );
            const className = `dashboard-card group min-h-32 rounded-2xl border p-4 transition duration-300 sm:p-5 ${
              shortcut.href
                ? "border-white/[0.08] bg-gradient-to-br from-neutral-900/90 to-neutral-950 hover:-translate-y-0.5 hover:border-[#d4af37]/30 hover:shadow-lg hover:shadow-black/25"
                : "cursor-default border-white/[0.06] bg-neutral-950/60 opacity-75"
            }`;

            return shortcut.href
              ? <Link key={shortcut.title} href={shortcut.href} className={className} style={{ animationDelay: `${index * 45}ms` }}>{content}</Link>
              : <div key={shortcut.title} aria-disabled="true" className={className} style={{ animationDelay: `${index * 45}ms` }}>{content}</div>;
          })}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(19rem,0.8fr)]">
        <section aria-labelledby="recent-games-heading" className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-neutral-900/85 to-neutral-950 p-4 sm:p-5">
          <SectionHeading id="recent-games-heading" title="Zuletzt gespeicherte Online-Partien" href="/partien" linkLabel="Alle Partien" />
          <p className="mt-1 text-xs text-neutral-500">Turnierangaben werden im Partieverlauf derzeit nicht gespeichert.</p>
          {gamesState.loading ? (
            <p role="status" className="mt-5 text-sm text-neutral-400">Partien werden geladen …</p>
          ) : gamesState.error && games.length === 0 ? (
            <p role="status" className="mt-5 text-sm text-amber-100/80">{gamesState.error}</p>
          ) : games.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-white/10 bg-black/20 p-4">
              <p className="text-sm font-medium text-neutral-200">Noch keine gespeicherten Online-Partien.</p>
              <Link href="/analyse" className="mt-2 inline-flex text-xs font-semibold text-[#e7c95c] underline underline-offset-4">Partie eingeben oder analysieren</Link>
            </div>
          ) : (
            <>
              {gamesState.error && <p role="status" className="mt-3 text-xs text-amber-100/80">{gamesState.error}</p>}
              <ul className="mt-4 divide-y divide-white/[0.07]">
                {games.slice(0, 4).map((game) => <GameRow key={game.id} game={game} />)}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="training-heading" className="rounded-2xl border border-[#d4af37]/15 bg-[radial-gradient(ellipse_at_top_right,rgba(212,175,55,0.08),transparent_55%),linear-gradient(145deg,#141414,#090909)] p-4 sm:p-5">
          <SectionHeading id="training-heading" title="Training" href="/lernen" linkLabel="Lernpfad öffnen" />
          <div className="mt-4 rounded-xl border border-[#d4af37]/15 bg-black/25 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#e7c95c]/75">
                  {dailyAssignment ? dailyTypeLabels[dailyAssignment.type] : "Tagestraining"}
                </p>
                <h3 className="mt-1 break-words text-base font-bold text-white">
                  {dailyAssignment ? assignmentTitle(dailyAssignment) : "Lernstand wird geladen"}
                </h3>
                <p className="mt-1 text-xs text-neutral-500">
                  {!progressReady
                    ? "Deine Kontodaten werden abgeglichen"
                    : today && dashboardTacticsProgress.dailyLastCompletedDate === today
                      ? "Heute abgeschlossen"
                      : "Deine heutige Lerneinheit"}
                </p>
              </div>
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#d4af37]/20 bg-[#d4af37]/[0.07] text-lg text-[#e7c95c]">
                {dailyAssignment?.type === "tactics" ? "✦" : "♟"}
              </span>
            </div>
            <Link href="/lernen" className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-[#d4af37] px-4 py-2 text-xs font-bold text-black transition hover:bg-[#e7c95c]">
              Training starten <span className="ml-2" aria-hidden="true">→</span>
            </Link>
          </div>

          {progressReady ? <div className="mt-4">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-neutral-200">Tages-Trainingslevel {level.level}</span>
              <span className="tabular-nums text-neutral-400">{level.completedInLevel}/{level.taskCount} Übungen</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]" role="progressbar" aria-label={`Fortschritt in Trainingslevel ${level.level}`} aria-valuemin={0} aria-valuemax={level.taskCount} aria-valuenow={level.completedInLevel}>
              <div className="h-full rounded-full bg-[#d4af37] transition-[width]" style={{ width: `${(level.completedInLevel / level.taskCount) * 100}%` }} />
            </div>
          </div> : <p role="status" className="mt-4 text-xs text-neutral-500">Dein Lernstand wird geladen …</p>}

          <div className="mt-4 grid grid-cols-2 gap-2">
            <DataCard label="Taktikaufgaben">
              {progressReady
                ? <>
                  {dashboardTacticsProgress.solved.toLocaleString("de-DE")} gelöst
                  <span className="mt-1 block text-[11px] font-normal text-neutral-500">{dashboardTacticsProgress.attempted.toLocaleString("de-DE")} Versuche</span>
                </>
                : <span className="text-neutral-400">Wird geladen …</span>}
            </DataCard>
            <DataCard label="Taktik-Elo">
              {!progressReady
                ? <span className="text-neutral-400">Wird geladen …</span>
                : dashboardTacticsProgress.attempted > 0
                ? dashboardTacticsProgress.rating.toLocaleString("de-DE")
                : <span className="text-neutral-400">Noch nicht eingestuft</span>}
            </DataCard>
          </div>

          <div className="mt-4 grid gap-2 border-t border-white/[0.07] pt-3 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">Zuletzt absolviert</p>
              {!progressReady
                ? <p className="mt-1 text-xs text-neutral-500">Wird geladen …</p>
                : lastCompletedAssignment
                  ? <p className="mt-1 text-xs text-neutral-300">{assignmentTitle(lastCompletedAssignment)} · {dashboardTacticsProgress.dailyLastCompletedDate}</p>
                  : <p className="mt-1 text-xs leading-5 text-neutral-500">Übungsverlauf mit Datum und Ergebnis noch nicht verfügbar.</p>}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">Trainingsziele</p>
              <p className="mt-1 text-xs leading-5 text-neutral-500">Persönliche Ziele werden noch nicht erfasst.</p>
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(19rem,0.8fr)]">
        <section aria-labelledby="openings-heading" className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-neutral-900/85 to-neutral-950 p-4 sm:p-5">
          <SectionHeading id="openings-heading" title="Eröffnungsrepertoire" href="/repertoire" linkLabel="Repertoire öffnen" />
          <p className="mt-1 text-xs text-neutral-500">Dein gespeicherter Lernfortschritt nach Farbe.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(["white", "black"] as const).map((color) => {
              const count = completedVariants?.[color] ?? 0;
              const label = color === "white" ? "Weiß" : "Schwarz";
              const percentage = openingPerColor > 0 ? Math.min(100, (count / openingPerColor) * 100) : 0;
              return (
                <div key={color} className="rounded-xl border border-white/[0.07] bg-black/25 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold text-white">{label}</p>
                    <span className="text-xs tabular-nums text-neutral-400">
                      {completedVariants ? `${count}/${openingPerColor}` : "Wird geladen"}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.08]" role="progressbar" aria-label={`${label}-Repertoirefortschritt`} aria-valuemin={0} aria-valuemax={openingPerColor} aria-valuenow={count}>
                    <div className="h-full rounded-full bg-[#d4af37]" style={{ width: `${percentage}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 border-t border-white/[0.07] pt-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">Zuletzt bearbeitete Varianten</p>
            <p className="mt-1 text-xs leading-5 text-neutral-500">Bearbeitungszeitpunkte werden im Repertoire derzeit nicht gespeichert.</p>
          </div>
        </section>

        <section aria-labelledby="friends-heading" className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-neutral-900/85 to-neutral-950 p-4 sm:p-5">
          <SectionHeading id="friends-heading" title="Freunde" href="/freunde" linkLabel="Alle ansehen" />
          {friendsState.loading ? (
            <p role="status" className="mt-4 text-sm text-neutral-400">Freunde werden geladen …</p>
          ) : friendsState.error ? (
            <p role="status" className="mt-4 text-sm text-amber-100/80">{friendsState.error}</p>
          ) : friends.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-white/10 bg-black/20 p-4">
              <p className="text-sm text-neutral-300">Noch keine Freunde in deiner Liste.</p>
              <Link href="/freunde" className="mt-2 inline-flex text-xs font-semibold text-[#e7c95c] underline underline-offset-4">Freunde finden</Link>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-white/[0.07]">
              {friends.slice(0, 4).map((friend) => {
                const image = getProfileAvatarSrc(friend.id, friend.avatar_url);
                const lastSeen = formatLastSeen(friend.last_seen_at);
                const isOnline = lastSeen === "Gerade online";
                return (
                  <li key={friend.id}>
                    <Link href={`/profile/${encodeURIComponent(friend.username)}`} className="group flex items-center gap-3 py-3">
                      {image
                        ? <AvatarImage src={image} alt="" className="h-10 w-10 shrink-0 rounded-full border border-white/10 bg-neutral-900 object-cover" />
                        : <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-sm font-bold text-neutral-200">{initials(friend.username)}</span>}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-neutral-100 group-hover:text-white">{friend.username}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-neutral-500">
                          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${isOnline ? "bg-emerald-400" : "bg-neutral-600"}`} />
                          {lastSeen}
                        </span>
                      </span>
                      <span aria-hidden="true" className="text-lg text-neutral-600 transition-transform group-hover:translate-x-1 group-hover:text-neutral-200">›</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
