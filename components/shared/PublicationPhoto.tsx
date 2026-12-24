"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Player, Team } from "@/lib/types";
import { DEFAULT_FACE, playerFaceRecipe } from "@/lib/logic/regenFace";
import { shirtNumberFor } from "@/lib/logic/shirtNumbers";
import { publicationPose, type PhotoEvent } from "@/lib/logic/publicationPhoto";
import type { FanClub } from "@/lib/logic/studioPhoto";

type Props = {
  story: string;
  thumbnail?: boolean;
  edgeToEdge?: boolean;
  fallback?: ReactNode;
  event?: PhotoEvent;
  players: Record<string, Player>;
  teams: Record<string, Team>;
};

const cache = new Map<string, Promise<string>>();
async function render(key: string) {
  const { studioPoses, studioPhoto, fanColours } = await import("@/lib/logic/studioPhoto");
  const { pose, face, age, playerId, fans, options } = JSON.parse(key);
  const index = studioPoses.indexOf(pose);
  const valid = (club: FanClub) => Object.prototype.hasOwnProperty.call(fanColours, club);
  if (index < 0 || !valid(options.kit) || (options.opposition && !valid(options.opposition))) return "";
  const canvas = await studioPhoto(index, face ?? DEFAULT_FACE, age, playerId, valid(fans) ? fans : options.kit, undefined, options);
  return canvas.toDataURL("image/webp", 0.91);
}

function LazyPhoto({ cacheKey, alt, thumbnail, edgeToEdge, fallback }: Pick<Props, "thumbnail" | "edgeToEdge" | "fallback"> & { cacheKey: string; alt: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let active = true;
    function load() {
      let task = cache.get(cacheKey);
      if (!task) {
        task = render(cacheKey).catch(() => { cache.delete(cacheKey); return ""; });
        cache.set(cacheKey, task);
        if (cache.size > 24) cache.delete(cache.keys().next().value!);
      }
      void task.then(url => { if (active) setSrc(url); });
    }
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      if (active && entries.some(entry => entry.isIntersecting)) {
        observer?.disconnect();
        load();
      }
    }, { rootMargin: "180px" });
    if (observer && ref.current) observer.observe(ref.current);
    else load();
    return () => { active = false; observer?.disconnect(); };
  }, [cacheKey]);
  if (src === "") return fallback ?? null;
  if (edgeToEdge) return <div ref={ref} className="w-full bg-black">
    {src ? <img alt={alt} src={src} className="block h-auto w-full" /> : <div className="aspect-[3/2]" />}
  </div>;
  return <div ref={ref} className={thumbnail ? "absolute inset-0 bg-slate-900" : "my-3 flex h-[min(40vh,23rem)] w-full items-center justify-center overflow-hidden rounded-lg bg-black/25"}>
    {src && <img alt={alt} src={src} className={thumbnail ? "h-full w-full object-cover object-[50%_28%]" : "h-full w-full object-contain"} />}
  </div>;
}

export function PublicationPhoto({ story, event, players, teams, thumbnail, edgeToEdge, fallback }: Props) {
  if (!event) return fallback ?? null;
  const player = players[event.playerId];
  const pose = player && publicationPose(story, player, event);
  if (!pose) return fallback ?? null;
  const face = playerFaceRecipe(player);
  const club = (id?: string) => id && (teams[id]?.shortName ?? id);
  const bowling = event.kind === "bowling" || event.kind === "purple" || event.kind === "runOut" ||
    (event.kind === "debut" && player.role !== "Batsman" && player.role !== "WK-Batsman");
  const cacheKey = JSON.stringify({
    pose, face, age: player.age, playerId: player.id, fans: club(event.homeId),
    options: {
      name: player.name, kit: club(event.teamId), opposition: club(event.opponentId),
      number: String(shirtNumberFor(player, players)),
      rear: !face, left: (bowling ? player.bowlingHand : player.battingStyle) === "Left-hand",
      orange: event.kind === "orange", price: event.fee?.toFixed(2),
    },
  });
  return <LazyPhoto thumbnail={thumbnail} edgeToEdge={edgeToEdge} fallback={fallback} key={cacheKey} cacheKey={cacheKey} alt={player.name + " · " + pose} />;
}
