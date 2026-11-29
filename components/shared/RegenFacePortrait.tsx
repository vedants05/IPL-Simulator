"use client";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { FaceRecipe } from "@/lib/logic/regenFace";
import { composeFace, FACE_ATLASES } from "@/lib/logic/faceCompositor";
export { FACE_ATLASES } from "@/lib/logic/faceCompositor";

export function faceAtlasStyle(cell: number, atlas = FACE_ATLASES.heads): CSSProperties {
  return { backgroundImage: `url('/images/regen-faces/${atlas}')`, backgroundSize: "400% 200%", backgroundPosition: `${(cell % 4) / 3 * 100}% ${Math.floor(cell / 4) * 100}%` };
}
export default function RegenFacePortrait({ recipe, age, playerId }: { recipe: FaceRecipe; age?: number; playerId?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);
  const key = JSON.stringify(recipe);
  useEffect(() => {
    let active = true;
    setError(false);
    composeFace(JSON.parse(key) as FaceRecipe, age, playerId).then(portrait => {
      if (active && canvas.current) {
        const ctx = canvas.current.getContext("2d")!;
        ctx.clearRect(0, 0, 384, 384);
        ctx.drawImage(portrait, 0, 0);
      }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [key, age, playerId]);
  return <div role="img" aria-label="Custom realistic 2D player portrait" className="relative mx-auto aspect-square w-full max-w-[500px] overflow-hidden bg-[#858585]">
    <canvas ref={canvas} width={384} height={384} className="block h-full w-full" />
    {error && <p role="status" className="absolute inset-0 flex items-center justify-center bg-bg p-4 text-xs">Portrait artwork could not load. Choose a feature to retry.</p>}
  </div>;
}
