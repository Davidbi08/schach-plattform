"use client";

import { useEffect } from "react";

export type HomeHeaderPanel = "socials" | "news" | null;

const socialProfiles = [
  { platform: "YouTube", href: "https://www.youtube.com/@chesscagecom" },
  { platform: "TikTok", href: "https://www.tiktok.com/@chesscagecom" },
  { platform: "Instagram", href: "https://www.instagram.com/chesscagecom/" },
] as const;

function CommunityIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5">
      <circle cx="9" cy="8" r="3" fill="#f5f5f5" fillOpacity=".12" stroke="#f5f5f5" strokeWidth="1.7" />
      <circle cx="17" cy="9" r="2.3" fill="#f5f5f5" fillOpacity=".12" stroke="#f5f5f5" strokeWidth="1.6" />
      <path d="M3.5 19c.4-3 2.2-4.5 5.5-4.5s5.1 1.5 5.5 4.5M14.4 15c3.4-.7 5.4.7 6.1 3.5" stroke="#f5f5f5" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function NewsIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5">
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

export function HomeHeaderActionButton({
  panel,
  onClick,
  compact = false,
  className = "",
}: {
  panel: Exclude<HomeHeaderPanel, null>;
  onClick: () => void;
  compact?: boolean;
  className?: string;
}) {
  const label = panel === "socials" ? "SOZIALS" : "NEUES";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label} öffnen`}
      aria-haspopup="dialog"
      className={`group flex shrink-0 items-center justify-center gap-1 rounded-lg text-neutral-200 transition hover:bg-white/[0.06] hover:text-white ${compact ? "h-8 w-8" : "min-w-0 flex-col px-1 py-1"} ${className}`}
    >
      <span className="transition-transform duration-200 group-hover:-translate-y-0.5">
        {panel === "socials" ? <CommunityIcon /> : <NewsIcon />}
      </span>
      {!compact && <span className="text-[8px] font-bold tracking-[0.1em]">{label}</span>}
    </button>
  );
}

export function HomeHeaderPanelView({
  panel,
  onClose,
}: {
  panel: HomeHeaderPanel;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!panel) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [panel, onClose]);

  if (!panel) return null;
  const heading = panel === "socials" ? "ChessCage auf Social Media" : "Neues bei ChessCage";

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center">
      <button type="button" aria-label="Menü schließen" onClick={onClose} className="absolute inset-0 cursor-default" />
      <section role="dialog" aria-modal="true" aria-labelledby="home-header-panel-heading" className="dashboard-enter relative z-10 w-full max-w-md rounded-2xl border border-white/15 bg-neutral-950 p-5 shadow-2xl shadow-black/50">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id="home-header-panel-heading" className="text-lg font-bold text-white">{heading}</h2>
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
