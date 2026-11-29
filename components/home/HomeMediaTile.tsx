"use client";

import Link from "next/link";
import { internationalFlagArtwork } from "@/components/shared/NationalTeamFlag";
import IndiaMap from "@svg-maps/india";
import { SMAT_TEAMS, type SmatSeasonArchive } from "@/lib/logic/smat";
import { useLayoutEffect, useRef, useState } from "react";

const DESTINATIONS = [
  { id: "social", label: "Socials" },
  { id: "news", label: "News" },
  { id: "smat", label: "SMAT" },
  { id: "international", label: "International" },
] as const;

function SocialStickers() {
  const sticker = "h-full max-h-7 aspect-square rounded-[28%] border-2 border-white p-[2px] shadow-sm";
  return (
    <div aria-hidden="true" className="flex min-h-0 items-center justify-center gap-1 pt-0.5">
      <svg viewBox="0 0 24 24" className={`${sticker} -rotate-12 bg-black fill-white`}>
        <path d="M3 3h5.3l4.8 6.5L18.8 3H21l-6.9 8.1L21.5 21h-5.3l-5.3-7.2L4.7 21H2.4l7.5-8.8L3 3Zm3 1.6 11 14.8h1.6L7.6 4.6H6Z" />
      </svg>
      <svg viewBox="0 0 24 24" className={`${sticker} rotate-3 bg-[#ff4500] fill-white`}>
        <path d="m12 10 1.6-6.3 5 1" fill="none" stroke="white" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="19" cy="5" r="2" /><circle cx="4.3" cy="12" r="2.6" /><circle cx="19.7" cy="12" r="2.6" />
        <ellipse cx="12" cy="14.2" rx="8.7" ry="5.8" />
        <g fill="#ff4500"><circle cx="8.7" cy="13.5" r="1.4" /><circle cx="15.3" cy="13.5" r="1.4" /></g>
        <path d="M8.5 16.4q3.5 2.6 7 0" fill="none" stroke="#ff4500" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
      <svg viewBox="0 0 24 24" className={`${sticker} rotate-12 bg-gradient-to-tr from-amber-400 via-pink-600 to-violet-700`} fill="none" stroke="white" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.4" /><circle cx="17.4" cy="6.8" r="1.2" fill="white" stroke="none" />
      </svg>
    </div>
  );
}

function NewsStickers() {
  const sticker = "inline-flex min-w-0 items-center rounded border-2 border-white px-1 font-barlow text-[clamp(8px,10cqh,12px)] font-extrabold leading-tight text-white shadow-sm";
  return (
    <div aria-hidden="true" className="flex min-h-0 items-center justify-center gap-0.5 pt-0.5">
      <span className={`${sticker} -rotate-6 bg-[#087bb5]`}>cricinfo</span>
      <span className={`${sticker} rotate-3 bg-[#007a56]`}>cricbuzz</span>
      <span className={`${sticker} rotate-6 whitespace-nowrap bg-[#ad491d]`}>IPL Daily</span>
    </div>
  );
}

function InternationalStickers() {
  const stickers = internationalFlagArtwork();
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {stickers.map(({ country, field, detail }, index) => (
        <svg key={country} viewBox="0 0 30 18" className="absolute h-[20%] max-w-[16%] overflow-hidden rounded-[2px] border border-white shadow-sm"
          style={{ left: `${[4, 29, 57, 82, 9, 34, 60, 79][index]}%`, [index < 4 ? "top" : "bottom"]: "2%", transform: `rotate(${[-9, 6, -5, 9, 7, -7, 5, -6][index]}deg)` }}>
          <rect width="30" height="18" fill={field} />{detail}
        </svg>
      ))}
    </div>
  );
}

function ShortcutLabel({ label, sizeLike = label }: { label: string; sizeLike?: string }) {
  const text = useRef<SVGTextElement>(null);
  const [box, setBox] = useState({ y: -100, width: 300, height: 120 });

  useLayoutEffect(() => {
    function measure() {
      const bounds = text.current?.getBBox();
      if (bounds && bounds.width && bounds.height) {
        setBox({ y: bounds.y, width: bounds.width, height: bounds.height });
      }
    }
    measure();
    void document.fonts.ready.then(measure);
  }, [sizeLike]);

  return (
    <svg aria-hidden="true" className="block h-full w-full" viewBox={`0 ${box.y} ${box.width} ${box.height}`} preserveAspectRatio="xMidYMid meet">
      <text ref={text} x={box.width / 2} textAnchor="middle" fontSize="100" fill="currentColor" visibility={sizeLike === label ? "visible" : "hidden"}>{sizeLike}</text>
      {sizeLike !== label && <text x={box.width / 2} textAnchor="middle" fontSize="100" fill="currentColor">{label}</text>}
    </svg>
  );
}

function SmatShortcut({ season }: { season?: SmatSeasonArchive }) {
  const champion = SMAT_TEAMS.find(team => team.id === season?.champion);
  const honours = [
    { label: "Winner", name: champion?.name ?? season?.champion },
    { label: "Runs", ...season?.leadingRunScorer },
    { label: "Wickets", ...season?.leadingWicketTaker },
  ];
  return (
    <div className="grid h-full grid-cols-[30%_minmax(0,1fr)] items-center gap-1">
      <svg aria-hidden="true" viewBox={IndiaMap.viewBox} className="h-full max-h-24 w-full text-accent">
        <g fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round">
          {IndiaMap.locations.map((region: { id: string; path: string }) => <path key={region.id} d={region.path} />)}
        </g>
      </svg>
      <div className="flex h-full min-h-0 flex-col">
        <div className="min-h-0 max-h-[68%] flex-1"><ShortcutLabel label="SMAT" sizeLike="Socials" /></div>
        {season ? (
          <dl className="font-barlow text-[10px] leading-none">
            {honours.map(entry => (
              <div key={entry.label} className="flex items-baseline justify-between gap-1 py-px">
                <dt className="text-text-secondary">{entry.label}</dt>
                <dd className="flex min-w-0 items-baseline gap-1 font-semibold" title={entry.name}>
                  <span className="truncate">{(entry.label === "Winner" ? entry.name : entry.name?.trim().split(/\s+/).at(-1)) ?? "—"}</span>
                  {"value" in entry && <span className="shrink-0 tabular-nums">{entry.value}</span>}
                </dd>
              </div>
            ))}
          </dl>
        ) : <span className="text-center font-barlow text-[10px] leading-tight">Awaiting first winner</span>}
      </div>
    </div>
  );
}

export default function HomeMediaTile({ latestSmatSeason }: { latestSmatSeason?: SmatSeasonArchive }) {
  return (
    <nav
      aria-label="Home shortcuts"
      className="grid h-full min-h-0 min-w-0 grid-cols-2 grid-rows-2 gap-2 rounded-lg border-2 border-border bg-surface p-2.5 transition-colors hover:border-accent focus-within:border-accent"
    >
      {DESTINATIONS.map(({ id, label }) => (
        <Link
          key={id}
          aria-label={label}
          href={`/game/overview?tab=home&subtab=${id}`}
          scroll={false}
          className="block h-full w-full min-h-0 min-w-0 overflow-hidden rounded-md border border-border/60 bg-background/35 px-1.5 py-0.5 font-anton text-text-primary transition-colors hover:border-accent hover:bg-accent/10 focus-visible:border-accent focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent"
        >
          {id === "social" || id === "news" ? (
            <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[32%_minmax(0,1fr)] [container-type:size]">
              {id === "social" ? <SocialStickers /> : <NewsStickers />}
              <ShortcutLabel label={label} />
            </div>
          ) : id === "international" ? (
            <div className="relative isolate h-full">
              <InternationalStickers />
              <div className="relative h-full"><ShortcutLabel label={label} /></div>
            </div>
          ) : (
            <SmatShortcut season={latestSmatSeason} />
          )}
        </Link>
      ))}
    </nav>
  );
}
