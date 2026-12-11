"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Crosshair, Minus, Plus } from "lucide-react";
import { stadiumCoordinates } from "@/lib/data/stadiumCoordinates";
import { cityPoint, geographicPoint, worldShapes, worldView, type Bounds, type Point } from "./geography";
import type { IndexedEntry } from "./searchIndex";

type Shape = (typeof worldShapes)[number];
const indiaView: Bounds = [0, 0, 612, 696];
const maximumZoom = 120;

function MapTarget({ label, selected, onSelect, children }: {
  label: string; selected?: boolean; onSelect: () => void; children: ReactNode;
}) {
  function onKeyDown(event: KeyboardEvent<SVGGElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
    }
  }
  return (
    <g role="button" tabIndex={0} aria-label={label} aria-pressed={selected} onClick={onSelect} onKeyDown={onKeyDown}
      className="cursor-pointer text-text-primary outline-none hover:text-accent focus-visible:text-accent">
      <title>{label}</title>{children}
    </g>
  );
}

function fit(box: DOMRect): Bounds {
  const width = Math.max(0.7, box.width * 1.15);
  const height = Math.max(0.7, box.height * 1.15);
  return [box.x + (box.width - width) / 2, box.y + (box.height - height) / 2, width, height];
}

function projectedCityBounds(point: Point, india: boolean): Bounds {
  const radius = india ? 6 : 0.9;
  return [point[0] - radius, point[1] - radius, radius * 2, radius * 2];
}

const shapeClass = "cursor-pointer outline-none hover:text-accent hover:[fill-opacity:0.9] focus-visible:text-accent focus-visible:[fill-opacity:0.9]";

export default function WorldSearchMap({
  country, region, city, venueEntries, countriesWithResults, selectedVenue, onCountry, onRegion, onVenue,
}: {
  country: string; region: string; city: string; venueEntries: IndexedEntry[];
  countriesWithResults: ReadonlySet<string>; selectedVenue?: string;
  onCountry: (id: string) => void; onRegion: (id: string) => void;
  onVenue: (entry: IndexedEntry) => void;
}) {
  const india = country === "in";
  const [indiaShapes, setIndiaShapes] = useState<Shape[]>([]);
  useEffect(() => {
    if (india && !indiaShapes.length) void import("@svg-maps/india").then(module => setIndiaShapes(module.default.locations));
  }, [india, indiaShapes.length]);

  const useIndia = india && indiaShapes.length > 0;
  const shapes = useIndia ? indiaShapes : worldShapes;
  // The bundled India outline includes Ladakh in the older Jammu and Kashmir geometry.
  const selection = useIndia ? (region === "la" ? "jk" : region) : country;
  const selectedPath = useRef<SVGPathElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [focus, setFocus] = useState({ key: "", india: false, bounds: worldView });
  const { bounds } = focus;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>([0, 0]);
  const drag = useRef<{ pointer: number; start: Point; origin: Point; moved: boolean } | null>(null);
  const blockClick = useRef(false);
  useLayoutEffect(() => {
    const path = selectedPath.current;
    const nextBounds = city && (!india || useIndia)
      ? projectedCityBounds(cityPoint(city, useIndia), useIndia)
      // Fit mainland Russia where the world projection wraps.
      : country === "ru" ? [492, 10, 516, 328] as Bounds
      : path ? fit(path.getBBox()) : useIndia ? indiaView : worldView;
    setFocus({ key: [country, region, city].join("/"), india: useIndia, bounds: nextBounds });
    setZoom(1);
    setPan([0, 0]);
  }, [city, country, india, region, useIndia]);

  // Match the view box to the panel so panning moves by the visible scale on both axes.
  const [aspect, setAspect] = useState(1.4);
  useEffect(() => {
    if (!svg.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setAspect(width / height);
    });
    observer.observe(svg.current);
    return () => observer.disconnect();
  }, []);
  const width = Math.max(bounds[2], bounds[3] * aspect) / zoom;
  const height = width / aspect;
  const view: Bounds = [
    bounds[0] + (bounds[2] - width) / 2 + pan[0],
    bounds[1] + (bounds[3] - height) / 2 + pan[1],
    width, height,
  ];
  const viewBox = view.join(" ");
  const shownView = useRef(view);
  const previousFocus = useRef(focus);
  useLayoutEffect(() => {
    const element = svg.current;
    if (!element) return;
    const from = shownView.current;
    const previous = previousFocus.current;
    previousFocus.current = focus;
    const target = viewBox.split(" ").map(Number);
    const animate = previous.key !== focus.key && previous.india === focus.india &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate) {
      shownView.current = target as Bounds;
      element.setAttribute("viewBox", viewBox);
      return;
    }

    const start = performance.now();
    let frame: number;
    element.setAttribute("viewBox", from.join(" "));
    function update(now: number) {
      const elapsed = Math.min(1, (now - start) / 320);
      const progress = 1 - (1 - elapsed) ** 3;
      shownView.current = from.map((value, index) => value + (target[index] - value) * progress) as Bounds;
      element!.setAttribute("viewBox", shownView.current.join(" "));
      if (elapsed < 1) frame = requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [focus, viewBox]);

  const unit = width / 820;
  const pins = country ? venueEntries.flatMap(venue => {
    const coordinates = stadiumCoordinates[venue.id];
    if (!coordinates || (useIndia && !venue.origin?.countries.includes("in"))) return [];
    const [x, y] = geographicPoint(...coordinates, useIndia);
    return x >= view[0] && x <= view[0] + width && y >= view[1] && y <= view[1] + height
      ? [{ venue, x, y }] : [];
  }) : [];
  pins.sort((a, b) => Number(a.venue.id === selectedVenue) - Number(b.venue.id === selectedVenue));
  function activateShape(id: string) {
    if (useIndia) onRegion(id);
    else onCountry(id);
  }

  return (
    <div className="relative min-h-[360px] flex-1 overflow-hidden bg-bg">
      <svg ref={svg} viewBox={viewBox} role="group" aria-label={useIndia ? "Map of India" : "World map"}
        className="absolute inset-0 h-full w-full touch-none select-none"
        onPointerDown={event => {
          if (event.button !== 0) return;
          blockClick.current = false;
          drag.current = { pointer: event.pointerId, start: [event.clientX, event.clientY], origin: pan, moved: false };
        }}
        onPointerMove={event => {
          const active = drag.current;
          if (!active || active.pointer !== event.pointerId) return;
          const dx = event.clientX - active.start[0];
          const dy = event.clientY - active.start[1];
          if (!active.moved && Math.hypot(dx, dy) < 5) return;
          if (!active.moved) event.currentTarget.setPointerCapture(event.pointerId);
          active.moved = true;
          const scale = width / event.currentTarget.clientWidth;
          setPan([active.origin[0] - dx * scale, active.origin[1] - dy * scale]);
        }}
        onPointerUp={() => {
          blockClick.current = !!drag.current?.moved;
          drag.current = null;
        }}
        onPointerCancel={() => { drag.current = null; }}
        onPointerLeave={() => { if (!drag.current?.moved) drag.current = null; }}
        onClickCapture={event => {
          if (!blockClick.current || event.detail === 0) return;
          blockClick.current = false;
          event.stopPropagation();
        }}
      >
        {shapes.map(shape => {
          const selected = shape.id === selection;
          const hasResults = !useIndia && countriesWithResults.has(shape.id);
          return (
            <path key={shape.id} ref={selected ? selectedPath : undefined} d={shape.path}
              role="button" aria-label={shape.name} aria-pressed={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => activateShape(shape.id)}
              onKeyDown={event => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); activateShape(shape.id); }
              }}
              fill="currentColor" fillOpacity={hasResults ? 0.75 : useIndia ? 0.39 : 0.28}
              stroke="var(--hairline)" strokeWidth={0.75} vectorEffect="non-scaling-stroke"
              className={shapeClass + (hasResults ? " text-text-primary" : " text-text-secondary")}>
              <title>{shape.name}</title>
            </path>
          );
        })}
        {pins.map(({ venue, x, y }) => {
          const selected = selectedVenue === venue.id;
          return (
            <MapTarget key={venue.id} label={venue.name} selected={selected} onSelect={() => onVenue(venue)}>
              <circle cx={x} cy={y} r={unit * 8} fill="transparent" />
              <circle cx={x} cy={y} r={unit * (selected ? 6 : 4.5)} fill="currentColor" stroke="var(--surface)" strokeWidth={1.5}
                vectorEffect="non-scaling-stroke" className={selected ? "text-accent" : "text-text-primary"} />
            </MapTarget>
          );
        })}
      </svg>
      <div className="absolute right-3 top-3 flex flex-col gap-1" aria-label="Map zoom controls">
        <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= maximumZoom}
          onClick={() => setZoom(value => Math.min(value * 1.5, maximumZoom))} className="grid size-8 place-items-center rounded border border-border bg-surface hover:border-accent disabled:opacity-40"><Plus size={15} /></button>
        <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 0.6}
          onClick={() => setZoom(value => Math.max(value / 1.5, 0.6))} className="grid size-8 place-items-center rounded border border-border bg-surface hover:border-accent disabled:opacity-40"><Minus size={15} /></button>
        <button type="button" aria-label="Recenter map" title="Recenter map" onClick={() => { setZoom(1); setPan([0, 0]); }}
          className="grid size-8 place-items-center rounded border border-border bg-surface hover:border-accent"><Crosshair size={15} /></button>
      </div>
      <a href="https://creativecommons.org/licenses/by/4.0/" className="absolute bottom-3 right-3 text-right font-space-mono text-[9px] text-text-secondary hover:underline">Geography · SVG Maps / MapSVG · CC BY 4.0</a>
    </div>
  );
}
