"use client";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { FaceRecipe } from "@/lib/logic/regenFace";
import { composeFace, FACE_ATLASES } from "@/lib/logic/faceCompositor";
import { drawProfileJersey, profileJerseyStyle } from "@/lib/logic/profileJersey";
export { FACE_ATLASES } from "@/lib/logic/faceCompositor";

export function faceAtlasStyle(cell: number, atlas = FACE_ATLASES.heads): CSSProperties {
  return { backgroundImage: `url('/images/regen-faces/${atlas}')`, backgroundSize: "400% 200%", backgroundPosition: `${(cell % 4) / 3 * 100}% ${Math.floor(cell / 4) * 100}%` };
}
const PORTRAIT_SIZE = 384;
const PROFILE_HEADROOM = 28;
const PROFILE_HEIGHT = Math.round(PORTRAIT_SIZE * 6 / 5);

export default function RegenFacePortrait({ recipe, age, playerId, framing = "square", jerseyPrimary, jerseySecondary, jerseyClubId }: {
  recipe: FaceRecipe;
  age?: number;
  playerId?: string;
  framing?: "square" | "profile";
  jerseyPrimary?: string;
  jerseySecondary?: string;
  jerseyClubId?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);
  const key = JSON.stringify(recipe);
  const profile = framing === "profile";
  const width = PORTRAIT_SIZE;
  const height = profile ? PROFILE_HEIGHT : PORTRAIT_SIZE;
  useEffect(() => {
    let active = true;
    setError(false);
    composeFace(JSON.parse(key) as FaceRecipe, age, playerId).then(portrait => {
      if (active && canvas.current) {
        const ctx = canvas.current.getContext("2d")!;
        ctx.clearRect(0, 0, width, height);
        if (profile) {
          ctx.drawImage(portrait, 0, 0, width, 1, 0, 0, width, PROFILE_HEADROOM);
          ctx.drawImage(portrait, 0, PROFILE_HEADROOM);
          const chestTop = PROFILE_HEADROOM + PORTRAIT_SIZE;
          const neckline = ctx.getImageData(0, chestTop - 1, width, 1).data;
          let openingLeft = width;
          let openingRight = 0;
          // Paint the chest below the original portrait. Sample the jersey
          // at the join and ease into soft fabric shading down the chest.
          for (let x = 0; x < width; x++) {
            const offset = x * 4;
            const r = neckline[offset], g = neckline[offset + 1], b = neckline[offset + 2];
            const exposedSkin = x > width * .33 && x < width * .67 && r - b > 25 && r > 90;
            if (exposedSkin) {
              openingLeft = Math.min(openingLeft, x);
              openingRight = Math.max(openingRight, x);
            }
            const light = 1 - Math.abs(x / (width - 1) * 2 - 1);
            const gradient = ctx.createLinearGradient(0, chestTop, 0, height);
            gradient.addColorStop(0, exposedSkin ? "#343235" : `rgb(${r} ${g} ${b})`);
            gradient.addColorStop(1, `rgb(${31 + 14 * light} ${30 + 14 * light} ${31 + 15 * light})`);
            ctx.fillStyle = gradient;
            ctx.fillRect(x, chestTop, 1, height - chestTop);
          }
          // Close a collar opening that reaches the edge of the source art.
          if (openingLeft < openingRight) {
            const middle = (openingLeft + openingRight) / 2;
            const offset = Math.round(middle) * 4;
            const r = neckline[offset], g = neckline[offset + 1], b = neckline[offset + 2];
            ctx.fillStyle = `rgb(${r} ${g} ${b})`;
            ctx.beginPath();
            ctx.moveTo(openingLeft, chestTop - 1);
            ctx.lineTo(openingRight + 1, chestTop - 1);
            ctx.quadraticCurveTo(middle + 5, chestTop + 11, middle, chestTop + 11);
            ctx.quadraticCurveTo(middle - 5, chestTop + 11, openingLeft, chestTop - 1);
            ctx.fill();
          }
          if (jerseyPrimary && jerseySecondary) {
            drawProfileJersey(ctx, jerseyClubId ?? "", jerseyPrimary, jerseySecondary, profileJerseyStyle(playerId ?? ""));
          }
        } else {
          ctx.drawImage(portrait, 0, 0);
        }
      }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [key, age, playerId, profile, width, height, jerseyPrimary, jerseySecondary, jerseyClubId]);
  return <div role="img" aria-label="Custom realistic 2D player portrait" className={`relative mx-auto w-full overflow-hidden bg-[#858585] ${profile ? "h-full" : "aspect-square max-w-[500px]"}`}>
    <canvas ref={canvas} width={width} height={height} className="block h-full w-full object-cover" />
    {error && <p role="status" className="absolute inset-0 flex items-center justify-center bg-bg p-4 text-xs">Portrait artwork could not load. Choose a feature to retry.</p>}
  </div>;
}
