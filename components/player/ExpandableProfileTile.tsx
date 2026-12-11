"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minimize2 } from "lucide-react";

export default function ExpandableProfileTile({ label, className = "h-full min-h-0 w-full", style, children, expandedWidthMultiplier = 1, expandedHeightMultiplier = 1, expandedHeight, expansionScale = 1.7, fitExpandedContent = false, fitExpandedHeight = false, fillViewport = false, contentKey }: {
  label: string;
  className?: string;
  style?: React.CSSProperties;
  children: ReactNode | ((expanded: boolean, collapse: () => void) => ReactNode);
  expandedWidthMultiplier?: number;
  expandedHeightMultiplier?: number;
  expandedHeight?: number;
  expansionScale?: number;
  fitExpandedContent?: boolean;
  fitExpandedHeight?: boolean;
  fillViewport?: boolean;
  contentKey?: string;
}) {
  const tileRef = useRef<HTMLDivElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [overlay, setOverlay] = useState<{ left: number; top: number; width: number; height: number; baseScale: number; scale: number; x: number; y: number } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const hasOverlay = Boolean(overlay);
  useLayoutEffect(() => {
    if (!hasOverlay || (!fitExpandedContent && !fitExpandedHeight) || !overlayRef.current) return;
    const rows = fitExpandedContent ? overlayRef.current.querySelectorAll<HTMLElement>("[data-expanded-width]") : [];
    let width = 0;
    rows.forEach((row) => {
      const previousWidth = row.style.width;
      row.style.width = "max-content";
      width = Math.max(width, row.scrollWidth);
      row.style.width = previousWidth;
    });
    if (!width && !fitExpandedHeight) return;
    const panelWidth = width ? Math.ceil(width + 28) : overlayRef.current.offsetWidth;
    let measuredHeight: number | undefined;
    if (fitExpandedHeight) {
      const panel = overlayRef.current.querySelector<HTMLElement>("[data-expanded-height]");
      if (panel) {
        const originalWidth = overlayRef.current.style.width;
        const originalHeight = panel.style.height;
        overlayRef.current.style.width = `${panelWidth}px`;
        panel.style.height = "max-content";
        measuredHeight = Math.ceil(panel.scrollHeight + 2);
        panel.style.height = originalHeight;
        overlayRef.current.style.width = originalWidth;
      }
    }
    setOverlay((current) => {
      if (!current) return current;
      const height = measuredHeight ?? expandedHeight ?? current.height;
      const scale = Math.min(expansionScale, (window.innerWidth - 24) / (panelWidth * current.baseScale), (window.innerHeight - 24) / (height * current.baseScale)) * current.baseScale;
      const left = Math.max(12, Math.min(current.left, window.innerWidth - panelWidth * scale - 12));
      const top = Math.max(12, Math.min(current.top, window.innerHeight - height * scale - 12));
      return { ...current, width: panelWidth, height, scale, x: left - current.left, y: top - current.top };
    });
  }, [hasOverlay, fitExpandedContent, fitExpandedHeight, expansionScale, expandedHeight, contentKey]);
  const closeOverlay = () => {
    setExpanded(false);
    expandButtonRef.current?.focus();
  };
  useEffect(() => {
    if (!overlay) return;
    const frame = requestAnimationFrame(() => setExpanded(true));
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeOverlay();
    };
    window.addEventListener("keydown", closeOnEscape, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [overlay]);
  useEffect(() => {
    if (!overlay || expanded) return;
    const timeout = window.setTimeout(() => setOverlay(null), 350);
    return () => window.clearTimeout(timeout);
  }, [overlay, expanded]);
  const openOverlay = () => {
    const bounds = tileRef.current?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    const width = tileRef.current!.clientWidth;
    const height = tileRef.current!.clientHeight;
    const baseScale = bounds.width / width;
    if (fillViewport) {
      setExpanded(false);
      setOverlay({
        left: bounds.left, top: bounds.top,
        width: window.innerWidth - 24, height: window.innerHeight - 24,
        baseScale, scale: 1, x: 12 - bounds.left, y: 12 - bounds.top,
      });
      return;
    }
    const panelHeight = expandedHeight ?? height * expandedHeightMultiplier;
    const scale = Math.min(expansionScale, (window.innerWidth - 24) / (bounds.width * expandedWidthMultiplier), (window.innerHeight - 24) / (panelHeight * baseScale));
    const left = Math.max(12, Math.min(bounds.left, window.innerWidth - bounds.width * expandedWidthMultiplier * scale - 12));
    const top = Math.max(12, Math.min(bounds.top, window.innerHeight - panelHeight * baseScale * scale - 12));
    setExpanded(false);
    setOverlay({ left: bounds.left, top: bounds.top, width: width * expandedWidthMultiplier, height: panelHeight, baseScale, scale: scale * baseScale, x: left - bounds.left, y: top - bounds.top });
  };
  const content = (isOverlay: boolean) => (
    <div className="relative h-full min-h-0 w-full">
      {typeof children === "function" ? children(isOverlay, closeOverlay) : children}
      <button
        ref={isOverlay ? undefined : expandButtonRef}
        type="button"
        aria-label={isOverlay ? `Collapse ${label}` : `Expand ${label}`}
        aria-expanded={isOverlay}
        onClick={isOverlay ? closeOverlay : openOverlay}
        className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded bg-bg text-text-secondary hover:bg-accent/10 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      >
        {isOverlay ? <Minimize2 size={12} aria-hidden="true" /> : <Maximize2 size={12} aria-hidden="true" />}
      </button>
    </div>
  );
  return <>
    <div ref={tileRef} className={className} style={style}>{content(false)}</div>
    {overlay && createPortal(
      <div
        ref={overlayRef}
        className="fixed z-[150] origin-top-left text-text-primary shadow-2xl transition-[transform,opacity] duration-300 ease-in-out motion-reduce:duration-0"
        style={{
          left: overlay.left, top: overlay.top,
          width: fillViewport ? "calc(100vw - 24px)" : overlay.width,
          height: fillViewport ? "calc(100dvh - 24px)" : overlay.height,
          transform: expanded ? `translate(${overlay.x}px, ${overlay.y}px) scale(${overlay.scale})` : `translate(0, 0) scale(${overlay.baseScale})`,
          opacity: expanded || (!fillViewport && !fitExpandedContent && !fitExpandedHeight && expandedWidthMultiplier === 1 && expandedHeightMultiplier === 1 && expandedHeight === undefined) ? 1 : 0,
          pointerEvents: expanded ? "auto" : "none",
        }}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && event.propertyName === "transform" && !expanded) setOverlay(null);
        }}
      >
        {content(true)}
      </div>, document.body,
    )}
  </>;
}
