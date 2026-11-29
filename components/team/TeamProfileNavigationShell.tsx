"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import TeamProfileLoading from "./TeamProfileLoading";
import StadiumProfileLoading from "./StadiumProfileLoading";
import ProfileLoading from "@/components/shared/ProfileLoading";

type ProfileKind = "team" | "staff" | "player" | "stadium";
const profileKind = (pathname: string): ProfileKind | null => {
  if (/^\/game\/players\/[^/]+\/?$/.test(pathname)) return "player";
  if (/^\/game\/staff\/[^/]+\/?$/.test(pathname)) return "staff";
  if (/^\/game\/teams\/[^/]+\/?$/.test(pathname)) return "team";
  if (/^\/game\/stadiums\/[^/]+\/?$/.test(pathname)) return "stadium";
  return null;
};

const TeamProfileNavigation = createContext<(href: string, replace?: boolean) => void>(() => {});
export const useTeamProfileNavigation = () => useContext(TeamProfileNavigation);

export default function TeamProfileNavigationShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [destination, setDestination] = useState<ProfileKind | null>(null);
  const [queued, setQueued] = useState(false);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const openProfile = useCallback((href: string, replace = false) => {
    const kind = profileKind(new URL(href, window.location.href).pathname);
    if (!kind) {
      if (replace) router.replace(href);
      else router.push(href);
      return;
    }
    setDestination(kind);
    setQueued(true);
    cancelAnimationFrame(frame.current);
    // Give the skeleton a paint before starting any route or profile work.
    frame.current = requestAnimationFrame(() => {
      frame.current = requestAnimationFrame(() => {
        startTransition(() => replace ? router.replace(href) : router.push(href));
        setQueued(false);
      });
    });
  }, [router]);

  return (
    <TeamProfileNavigation.Provider value={openProfile}>
      <div
        className="app-theme-shell min-h-screen bg-bg text-text-primary flex flex-col"
        style={{ minWidth: 1280 }}
        onClickCapture={(event) => {
          if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
          const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
          if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
          const url = new URL(link.href);
          if (url.origin !== window.location.origin || !profileKind(url.pathname) || url.pathname === pathname) return;
          event.preventDefault();
          openProfile(url.pathname + url.search + url.hash);
        }}
      >
        <TeamProfilePending.Provider value={queued || pending ? destination : null}>{children}</TeamProfilePending.Provider>
      </div>
    </TeamProfileNavigation.Provider>
  );
}

export function TeamProfileNavigationMain({ children }: { children: ReactNode }) {
  const pending = useContext(TeamProfilePending);
  return (
    <main
      aria-busy={Boolean(pending) || undefined}
      className={`game-main min-h-0 flex-1 overflow-auto ${pending ? "[&>:not([data-team-profile-skeleton])]:hidden" : ""}`}
    >
      {children}
      {pending && <div data-team-profile-skeleton>{
        pending === "team" ? <TeamProfileLoading /> : pending === "stadium" ? <StadiumProfileLoading /> : <ProfileLoading kind={pending} />
      }</div>}
    </main>
  );
}

const TeamProfilePending = createContext<ProfileKind | null>(null);
