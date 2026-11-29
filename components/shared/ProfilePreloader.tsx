"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ProfilePreloader() {
  const router = useRouter();
  useEffect(() => {
    const prefetched = new Set<string>();
    const prefetch = (event: Event) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin) return;
      if (!/^\/game\/(players|staff|teams|stadiums)\//.test(link.pathname)) return;
      const href = link.pathname + link.search;
      if (prefetched.has(href)) return;
      prefetched.add(href);
      router.prefetch(href);
    };
    document.addEventListener("pointerover", prefetch, { passive: true });
    document.addEventListener("focusin", prefetch);
    return () => {
      document.removeEventListener("pointerover", prefetch);
      document.removeEventListener("focusin", prefetch);
    };
  }, [router]);
  return null;
}
