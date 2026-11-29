"use client";

import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Move the existing controls, retaining their handlers and refs, only in Modern. */
export default function ModernLayoutPortal({ targetId, children }: { targetId: string; children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const sync = () => setTarget(document.documentElement.dataset.uiDesign === "modern"
      ? document.getElementById(targetId) : null);
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ui-design"] });
    const navbar = document.querySelector(".app-navbar");
    if (navbar) observer.observe(navbar, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [targetId]);
  return target ? createPortal(children, target) : children;
}
