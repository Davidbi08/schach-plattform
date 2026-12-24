"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAdminCenter } from "@/components/admin-center-provider";
import { HomeHeaderActionButton, HomeHeaderPanelView, type HomeHeaderPanel } from "@/components/home-header-actions";
import { InstallAppLink } from "@/components/install-app-link";

type MenuItem = { label: string; href: string };
type MobileIconKind = "start" | "analysis" | "tactics" | "training" | "more";

const learningItems: MenuItem[] = [
  { label: "Eröffnungen", href: "/repertoire" },
  { label: "Mattsetzen", href: "/lernen/mattsetzen" },
  { label: "Endspiele", href: "/lernen/endspiele" },
  { label: "Schachregeln", href: "/lernen/regeln" },
  { label: "Lernpfad", href: "/lernen" },
];

const clubItems: MenuItem[] = [
  { label: "Vereine", href: "/verein" },
  { label: "Vereinstraining", href: "/verein/training" },
  { label: "Vereinschat", href: "/verein/chat" },
];

function MobileNavIcon({ kind, compact = false }: { kind: MobileIconKind; compact?: boolean }) {
  const iconSize = compact ? "h-5 w-5" : "h-7 w-7";
  if (kind === "start") {
    return (
      <svg aria-hidden="true" viewBox="0 0 28 28" fill="none" className={iconSize}>
        <path d="M4 14h17M15 7l7 7-7 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 8v12" stroke="currentColor" strokeOpacity=".55" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "analysis") {
    return (
      <svg aria-hidden="true" viewBox="0 0 28 28" fill="none" className={iconSize}>
        <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="2.6" />
        <path d="m17.5 17.5 6 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <circle cx="12" cy="12" r="2" fill="currentColor" fillOpacity=".55" />
      </svg>
    );
  }
  if (kind === "tactics") {
    return (
      <svg aria-hidden="true" viewBox="0 0 28 28" fill="none" className={iconSize}>
        <g transform="rotate(-12 14 14)">
          <rect x="4" y="4" width="20" height="20" rx="2" stroke="currentColor" strokeWidth="1.7" />
          <path d="M9 4v20M14 4v20M19 4v20M4 9h20M4 14h20M4 19h20" stroke="currentColor" strokeOpacity=".8" strokeWidth="1" />
          <path d="M4 4h5v5H4zM14 4h5v5h-5zM9 9h5v5H9zM19 9h5v5h-5zM4 14h5v5H4zM14 14h5v5h-5zM9 19h5v5H9zM19 19h5v5h-5z" fill="currentColor" fillOpacity=".35" />
        </g>
      </svg>
    );
  }
  if (kind === "training") {
    return (
      <svg aria-hidden="true" viewBox="0 0 32 28" fill="none" className={compact ? "h-5 w-5" : "h-7 w-8"}>
        <path d="M18 3h9a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3h-3l-3 3v-3h-3a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M22.5 7a1.5 1.5 0 1 1 2.5 1.1c-.8.6-1.2.9-1.2 1.7M23.8 12h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="10" cy="10" r="4" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.7" />
        <path d="M3 25c.5-5 2.8-7.5 7-7.5s6.5 2.5 7 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 28 28" fill="none" className={iconSize}>
      <path d="M5 7h18M5 14h18M5 21h18" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="5" cy="7" r="1.6" fill="currentColor" fillOpacity=".7" />
      <circle cx="5" cy="14" r="1.6" fill="currentColor" />
      <circle cx="5" cy="21" r="1.6" fill="currentColor" fillOpacity=".4" />
    </svg>
  );
}

function MobileNavLink({ href, label, kind, active }: { href: string; label: string; kind: MobileIconKind; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition duration-200 ${active ? "bg-white/[0.05] text-[#e7c95c]" : "text-neutral-300 hover:bg-white/[0.04] hover:text-white"}`}
    >
      {active && <span aria-hidden="true" className="absolute top-1 h-0.5 w-5 rounded-full bg-[#d4af37]/70" />}
      <span className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110"><MobileNavIcon kind={kind} /></span>
      <span className={`text-[9px] font-bold tracking-[0.12em] ${active ? "text-[#e7c95c]" : "text-neutral-500"}`}>{label}</span>
    </Link>
  );
}

function DesktopNavLink({ href, label, kind, active }: { href: string; label: string; kind: MobileIconKind; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group flex items-center gap-3 rounded-lg px-4 py-3 text-sm transition-all duration-200 hover:translate-x-1 ${active ? "bg-white/[0.05] font-bold text-[#e7c95c]" : "font-medium text-neutral-300 hover:bg-white/[0.04] hover:text-white"}`}
    >
      <span className="shrink-0 transition-transform duration-200 group-hover:scale-110">
        <MobileNavIcon kind={kind} compact />
      </span>
      <span className="tracking-[0.12em]">{label}</span>
      {active && <span aria-hidden="true" className="ml-auto h-2 w-2 rounded-full bg-[#d4af37]/70" />}
    </Link>
  );
}

export default function AppNavigation() {
  const pathname = usePathname();
  const analysisActive = pathname === "/analyse" || pathname.startsWith("/analyse/");
  const tacticsActive = pathname === "/taktik" || pathname.startsWith("/taktik/");
  const trainingActive = pathname === "/lernen" || pathname.startsWith("/lernen/") || pathname === "/repertoire";
  const supplementalPathActive = pathname === "/bot"
    || pathname === "/repertoire"
    || pathname.startsWith("/lernen/")
    || pathname.startsWith("/verein")
    || pathname === "/freunde"
    || pathname.startsWith("/profile")
    || pathname.startsWith("/einstellungen")
    || pathname.startsWith("/support")
    || pathname.startsWith("/admin")
    || pathname === "/impressum";
  const [open, setOpen] = useState(false);
  const [desktopMoreState, setDesktopMoreState] = useState<{ pathname: string; expanded: boolean } | null>(null);
  const [homePanel, setHomePanel] = useState<HomeHeaderPanel>(null);
  const [learningExpanded, setLearningExpanded] = useState(() =>
    pathname === "/lernen" || pathname.startsWith("/lernen/") || pathname === "/repertoire",
  );
  const [clubExpanded, setClubExpanded] = useState(() => pathname.startsWith("/verein"));
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const { role } = useAdminCenter();

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  if (pathname.startsWith("/login") || pathname.startsWith("/auth") || pathname.startsWith("/forgot-password") || pathname.startsWith("/update-password")) return null;

  function isActive(item: MenuItem) {
    const [route] = item.href.split(/[?#]/);
    if (route === "/verein") return pathname === route;
    return route === "/"
      ? pathname === "/"
      : pathname === route || pathname.startsWith(`${route}/`);
  }

  function navLink(item: MenuItem, nested = false) {
    const active = isActive(item);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => {
          setOpen(false);
        }}
        aria-current={active ? "page" : undefined}
        className={`group flex items-center justify-between rounded-lg px-4 py-2.5 text-sm transition-all duration-200 hover:translate-x-1 ${nested ? "ml-3 border-l border-white/10 pl-4" : ""} ${active ? "font-bold text-[#e7c95c]" : "font-medium text-neutral-300 hover:bg-white/[0.04] hover:text-white"}`}
      >
        {item.label}
        {active && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#d4af37]/70" />}
      </Link>
    );
  }

  function sectionButton(label: string, expanded: boolean, onClick: () => void, active: boolean, controls: string) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-expanded={expanded}
        aria-controls={controls}
        className={`flex w-full items-center justify-between rounded-lg px-4 py-2.5 text-left text-sm transition-all duration-200 hover:translate-x-1 hover:bg-white/[0.04] hover:text-white ${active ? "font-bold text-[#e7c95c]" : "font-medium text-neutral-300"}`}
      >
        {label}
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={`h-4 w-4 transition-transform duration-200 ${expanded ? "rotate-90" : ""}`}>
          <path d="m7.5 4.5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    );
  }

  const supplementalNavigation = (
    <>
      {navLink({ label: "Gegen Bot spielen", href: "/bot?elo=1500&custom=true" })}

      <div className="pt-2">
        {sectionButton("Lernen", learningExpanded, () => setLearningExpanded((value) => !value), learningItems.some(isActive), "learning-navigation")}
        <div id="learning-navigation" className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${learningExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
          <div className="overflow-hidden">{learningItems.map((item) => navLink(item, true))}</div>
        </div>
      </div>

      <div className="mt-2 border-t border-white/10 pt-2">
        {sectionButton("Verein", clubExpanded, () => setClubExpanded((value) => !value), pathname.startsWith("/verein"), "club-navigation")}
        <div id="club-navigation" className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${clubExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
          <div className="overflow-hidden">{clubItems.map((item) => navLink(item, true))}</div>
        </div>
      </div>

      {navLink({ label: "Freunde", href: "/freunde" })}
      {navLink({ label: "Profil", href: "/profile" })}
      {navLink({ label: "Einstellungen", href: "/einstellungen" })}
      {navLink({ label: "Support", href: "/support" })}
      <div className="mt-2 border-t border-white/10 pt-2">
        {navLink({ label: "Impressum", href: "/impressum" })}
      </div>
      <div className="mt-2 border-t border-white/10 pt-2">
        <InstallAppLink className="flex items-center justify-between rounded-lg px-4 py-2.5 text-sm font-medium text-neutral-300 transition-colors hover:bg-white/[0.04] hover:text-white">App installieren</InstallAppLink>
        {role && navLink({ label: "Adminbereich", href: "/admin" })}
      </div>
    </>
  );
  const moreActive = open || !(pathname === "/" || analysisActive || tacticsActive || trainingActive);
  const desktopMoreExpanded = desktopMoreState?.pathname === pathname
    ? desktopMoreState.expanded
    : supplementalPathActive;

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-30 grid h-14 grid-cols-[1fr_auto_1fr] items-center border-b border-white/[0.08] bg-[#08090b]/95 px-3 backdrop-blur md:hidden">
        <HomeHeaderActionButton panel="socials" onClick={() => setHomePanel("socials")} className="justify-self-start" />
        <Link href="/" aria-label="CHESSCAGE Startseite" className="flex items-center gap-2 font-semibold tracking-tight text-white"><img src="/logo.png" alt="" className="h-8 w-8 rounded-lg object-cover" /><span className="text-sm tracking-[0.12em]"><span>CHESS</span><span className="text-[#d4af37]">CAGE</span></span></Link>
        <HomeHeaderActionButton panel="news" onClick={() => setHomePanel("news")} className="justify-self-end" />
      </div>

      {open && <button type="button" aria-label="Menü schließen" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/60 md:hidden" />}
      <aside className={`${open ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-white/[0.08] bg-[#0c0e11] px-4 py-5 shadow-2xl shadow-black/30 transition-transform duration-300 ease-out md:w-72 md:translate-x-0`}>
        <div className="mb-5 flex items-center gap-1 border-b border-white/10 px-2 pb-5 pt-1">
          <HomeHeaderActionButton panel="socials" compact onClick={() => setHomePanel("socials")} className="hidden md:flex" />
          <Link href="/" onClick={() => setOpen(false)} aria-label="CHESSCAGE Startseite" className="flex min-w-0 items-center gap-3 text-sm font-semibold tracking-[0.12em] text-white">
            <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
            <span className="truncate">CHESS<span className="text-[#d4af37]">CAGE</span></span>
          </Link>
          <HomeHeaderActionButton panel="news" compact onClick={() => setHomePanel("news")} className="hidden md:flex" />
          <button type="button" onClick={() => setOpen(false)} aria-label="Menü schließen" className="ml-auto rounded-lg px-2 py-1 text-xl text-neutral-500 transition-colors hover:bg-white/10 hover:text-white md:hidden">×</button>
        </div>

        <nav aria-label="Hauptnavigation" className="flex-1 space-y-1 overflow-y-auto">
          <div className="hidden space-y-1 md:block">
            <DesktopNavLink href="/" label="START" kind="start" active={pathname === "/"} />
            <DesktopNavLink href="/analyse" label="ANALYSE" kind="analysis" active={analysisActive} />
            <DesktopNavLink href="/taktik" label="TAKTIK" kind="tactics" active={tacticsActive} />
            <DesktopNavLink href="/lernen" label="TRAINING" kind="training" active={trainingActive} />
          </div>
          <button
            type="button"
            onClick={() => setDesktopMoreState({ pathname, expanded: !desktopMoreExpanded })}
            aria-expanded={desktopMoreExpanded}
            aria-controls="desktop-more-navigation"
            className={`group hidden w-full items-center gap-3 rounded-lg px-4 py-3 text-sm transition-all duration-200 hover:translate-x-1 md:flex ${desktopMoreExpanded ? "bg-white/[0.05] font-bold text-[#e7c95c]" : "font-medium text-neutral-300 hover:bg-white/[0.04] hover:text-white"}`}
          >
            <span className="shrink-0 transition-transform duration-200 group-hover:scale-110">
              <MobileNavIcon kind="more" compact />
            </span>
            <span className="tracking-[0.12em]">MEHR</span>
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={`ml-auto h-4 w-4 transition-transform duration-200 ${desktopMoreExpanded ? "rotate-90" : ""}`}>
              <path d="m7.5 4.5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div id="desktop-more-navigation" className={`space-y-1 ${open || desktopMoreExpanded ? "mt-2" : "hidden"}`}>
            {supplementalNavigation}
          </div>
        </nav>
      </aside>

      <nav aria-label="Mobile-Hauptnavigation" className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around gap-1 border-t border-[#d4af37]/15 bg-[#090b0e]/95 px-2 pt-2 shadow-[0_-8px_24px_rgba(0,0,0,0.35)] backdrop-blur-xl md:hidden">
        <MobileNavLink href="/" label="START" kind="start" active={pathname === "/"} />
        <MobileNavLink href="/analyse" label="ANALYSE" kind="analysis" active={analysisActive} />
        <MobileNavLink href="/taktik" label="TAKTIK" kind="tactics" active={tacticsActive} />
        <MobileNavLink href="/lernen" label="TRAINING" kind="training" active={trainingActive} />
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? "Mehr-Menü schließen" : "Weitere Bereiche öffnen"}
          aria-expanded={open}
          className={`group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition duration-200 ${moreActive ? "bg-white/[0.05] text-[#e7c95c]" : "text-neutral-300 hover:bg-white/[0.04] hover:text-white"}`}
        >
          {moreActive && <span aria-hidden="true" className="absolute top-1 h-0.5 w-5 rounded-full bg-[#d4af37]/70" />}
          <span className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110"><MobileNavIcon kind="more" /></span>
          <span className={`text-[9px] font-bold tracking-[0.12em] ${moreActive ? "text-[#e7c95c]" : "text-neutral-500"}`}>MEHR</span>
        </button>
      </nav>
      <HomeHeaderPanelView panel={homePanel} onClose={() => setHomePanel(null)} />
    </>
  );
}
