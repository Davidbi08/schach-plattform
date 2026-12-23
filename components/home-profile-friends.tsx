"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { formatLastSeen } from "@/lib/format-last-seen";
import { getProfileAvatarSrc } from "@/lib/profile-avatar";
import { createClient } from "@/lib/supabase/client";
import {
  ACCOUNT_PROGRESS_LOCAL_CHANGE_EVENT,
  ACCOUNT_PROGRESS_OWNER_KEY,
  ACCOUNT_PROGRESS_UPDATED_EVENT,
} from "@/lib/account-progress";

type DashboardProfile = {
  username: string;
};

type DashboardFriend = {
  id: string;
  username: string;
  avatar_url?: string | null;
  last_seen_at?: string | null;
};

type LoadState = {
  loading: boolean;
  error: string;
};

function isDashboardFriend(value: unknown): value is DashboardFriend {
  if (!value || typeof value !== "object") return false;
  const friend = value as Partial<DashboardFriend>;
  return typeof friend.id === "string"
    && typeof friend.username === "string";
}

function initials(value: string) {
  return Array.from(value.trim())[0]?.toLocaleUpperCase("de-DE") ?? "?";
}

function AvatarImage({ src, alt, className }: { src: string; alt: string; className: string }) {
  // Avatar sources can be arbitrary HTTPS URLs or the authenticated same-origin proxy.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} width={80} height={80} loading="lazy" decoding="async" className={className} />;
}

export function HomeProfileFriends({
  onAccountProgressReady,
  children,
}: {
  onAccountProgressReady: (ready: boolean) => void;
  children: ReactNode;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<DashboardProfile | null>(null);
  const [profileState, setProfileState] = useState<LoadState>({ loading: true, error: "" });
  const [friends, setFriends] = useState<DashboardFriend[]>([]);
  const [friendsState, setFriendsState] = useState<LoadState>({ loading: true, error: "" });
  const [progressOwner, setProgressOwner] = useState<string | null | undefined>(undefined);
  const progressReady = !authLoading
    && progressOwner !== undefined
    && (progressOwner === null || progressOwner === userId);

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
      const { data, error } = await supabase.from("profiles").select("username").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    }

    async function loadFriends() {
      const { data, error } = await supabase.rpc("get_my_friends");
      if (error) throw error;
      return ((data ?? []) as unknown[]).filter(isDashboardFriend);
    }

    async function loadDashboard() {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!user) {
          if (active) {
            setProfileState({ loading: false, error: "Melde dich an, um dein persönliches Profil zu sehen." });
            setFriendsState({ loading: false, error: "Melde dich an, um deine Freunde zu sehen." });
          }
          return;
        }
        if (active) setUserId(user.id);

        const [profileResult, friendsResult] = await Promise.allSettled([
          loadProfile(user.id),
          loadFriends(),
        ]);
        if (!active) return;

        if (profileResult.status === "fulfilled") {
          const value = profileResult.value;
          setProfile(value && typeof value.username === "string"
            ? { username: value.username }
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
      } catch (error) {
        console.error("Dashboard-Anmeldedaten konnten nicht geladen werden:", error);
        if (active) {
          setProfileState({ loading: false, error: "Profilinformationen sind derzeit nicht verfügbar." });
          setFriendsState({ loading: false, error: "Freundesdaten konnten nicht geladen werden." });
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

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="dashboard-enter min-w-0">
        <h1 className="whitespace-nowrap text-[clamp(0.875rem,5.2vw,1.875rem)] font-bold leading-tight tracking-tight text-white">
          Hallo{profile?.username ? `, ${profile.username}` : ""}!
        </h1>
        {profileState.error
          ? <p className="mt-1 text-xs text-neutral-500" role="status">{profileState.error}</p>
          : !profileState.loading && !profile?.username
            ? <p className="mt-1 text-xs text-neutral-500">Profilname noch nicht hinterlegt · <Link href="/profile/setup" className="underline underline-offset-2 hover:text-white">Profil einrichten</Link></p>
            : null}
      </header>

      {children}

      <section aria-labelledby="friends-heading" className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-neutral-900/85 to-neutral-950 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="friends-heading" className="text-lg font-bold tracking-tight text-white">Freunde</h2>
          <Link href="/freunde" className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-neutral-300 transition hover:bg-white/[0.06] hover:text-white">
            Alle ansehen <span aria-hidden="true">→</span>
          </Link>
        </div>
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
              const image = getProfileAvatarSrc(friend.id, friend.avatar_url ?? null);
              const lastSeen = friend.last_seen_at && Number.isFinite(Date.parse(friend.last_seen_at))
                ? formatLastSeen(friend.last_seen_at)
                : null;
              const isOnline = lastSeen === "Gerade online";
              return (
                <li key={friend.id}>
                  <Link href={`/profile/${encodeURIComponent(friend.username)}`} className="group flex items-center gap-3 py-3">
                    {image
                      ? <AvatarImage src={image} alt="" className="h-10 w-10 shrink-0 rounded-full border border-white/10 bg-neutral-900 object-cover" />
                      : <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-sm font-bold text-neutral-200">{initials(friend.username)}</span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-neutral-100 group-hover:text-white">{friend.username}</span>
                      {lastSeen && (
                        <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-neutral-500">
                          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${isOnline ? "bg-emerald-400" : "bg-neutral-600"}`} />
                          {lastSeen}
                        </span>
                      )}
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
  );
}
