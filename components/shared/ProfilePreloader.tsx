"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { loadStaffMember } from "@/lib/logic/staffDirectoryClient";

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
      if (prefetched.size >= 128) prefetched.delete(prefetched.values().next().value!);
      prefetched.add(href);
      router.prefetch(href);
      const staffId = /^\/game\/staff\/([a-z\d_-]+)\/?$/i.exec(link.pathname)?.[1];
      if (staffId) void loadStaffMember(staffId).catch(() => {});
    };
    document.addEventListener("pointerover", prefetch, { passive: true });
    document.addEventListener("focusin", prefetch);
    document.addEventListener("pointerdown", prefetch, { passive: true });
    return () => {
      document.removeEventListener("pointerover", prefetch);
      document.removeEventListener("focusin", prefetch);
      document.removeEventListener("pointerdown", prefetch);
    };
  }, [router]);
  return null;
}
