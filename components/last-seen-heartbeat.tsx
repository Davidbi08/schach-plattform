"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

const HEARTBEAT_INTERVAL_MS = 60_000;
const CLIENT_THROTTLE_MS = 50_000;

export function LastSeenHeartbeat() {
  useEffect(() => {
    const supabase = createClient();
    let active = true;
    let userId: string | null = null;
    let lastSentAt = 0;
    let inFlight = false;
    let pendingUserId: string | null = null;
    let unavailable = false;

    async function touchLastSeen(forUserId: string) {
      if (!active || unavailable || document.visibilityState !== "visible") return;
      if (Date.now() - lastSentAt < CLIENT_THROTTLE_MS) return;
      if (inFlight) {
        pendingUserId = forUserId;
        return;
      }

      inFlight = true;
      try {
        const { error } = await supabase.rpc("touch_my_last_seen");
        if (error) {
          if (error.code === "PGRST202") unavailable = true;
          throw error;
        }
        if (userId === forUserId) lastSentAt = Date.now();
      } catch (error) {
        console.error("Der Zuletzt-online-Zeitpunkt konnte nicht gespeichert werden:", error);
      } finally {
        inFlight = false;
        const nextUserId = pendingUserId;
        pendingUserId = null;
        if (nextUserId && active && userId === nextUserId) void touchLastSeen(nextUserId);
      }
    }

    const authSubscription = supabase.auth.onAuthStateChange((_event, session) => {
      queueMicrotask(() => {
        if (!active) return;
        const nextUserId = session?.user.id ?? null;
        if (nextUserId === userId) return;
        userId = nextUserId;
        lastSentAt = 0;
        if (userId) void touchLastSeen(userId);
      });
    });

    function refreshWhenVisible() {
      if (document.visibilityState === "visible" && userId) {
        lastSentAt = 0;
        void touchLastSeen(userId);
      }
    }

    const interval = window.setInterval(() => {
      if (userId) void touchLastSeen(userId);
    }, HEARTBEAT_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("online", refreshWhenVisible);

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (!active) return;
      const sessionUserId = data.session?.user.id ?? null;
      if (sessionUserId && sessionUserId !== userId) {
        userId = sessionUserId;
        lastSentAt = 0;
        void touchLastSeen(sessionUserId);
      }
    }).catch((error: unknown) => {
      console.error("Der Anmeldestatus für die Online-Erfassung konnte nicht gelesen werden:", error);
    });

    return () => {
      active = false;
      authSubscription.data.subscription.unsubscribe();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("online", refreshWhenVisible);
    };
  }, []);

  return null;
}
