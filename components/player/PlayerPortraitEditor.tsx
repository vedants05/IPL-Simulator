"use client";

import { useEffect, useRef, useState } from "react";
import FacePhotoImport from "@/components/shared/FacePhotoImport";
import RegenFacePortrait from "@/components/shared/RegenFacePortrait";
import { DEFAULT_FACE, FACE_OPTIONS, playerFaceRecipe, selectableFaceOptionIndices, type FaceFeature, type FaceRecipe } from "@/lib/logic/regenFace";
import { useGameStore } from "@/lib/store/gameStore";
import type { Player } from "@/lib/types";

const FIELDS: Array<[FaceFeature, string]> = [
  ["head", "Head shape"], ["eyes", "Eyes"], ["nose", "Nose"], ["mouth", "Mouth"],
  ["brows", "Eyebrows"], ["ears", "Ears"], ["skin", "Skin tone"], ["hair", "Hairstyle"],
  ["hairColour", "Hair colour"], ["browColour", "Eyebrow colour"], ["beard", "Facial hair"],
  ["beardColour", "Facial hair colour"], ["accessory", "Accessories"],
];

export function PlayerPortraitEditor({ player, face, onChange }: {
  player: Pick<Player, "id" | "age">;
  face?: FaceRecipe | null;
  onChange: (face: FaceRecipe | null) => void;
}) {
  return <div className="space-y-3">
    <FacePhotoImport face={face ?? DEFAULT_FACE} onFace={onChange} allowRecipe />
    {face && <>
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-28 shrink-0 overflow-hidden rounded border border-border">
          <RegenFacePortrait recipe={face} age={player.age} playerId={player.id} />
        </div>
        <div className="grid min-w-[220px] flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
          {FIELDS.map(([feature, label]) => {
            const options = selectableFaceOptionIndices(feature);
            return <label key={feature} className="text-[10px] font-semibold text-text-secondary">
              {label}
              <select className="mt-1 block h-8 w-full rounded border border-border bg-surface px-1 text-xs text-text-primary" value={face[feature]} onChange={(event) => onChange({
                ...face, [feature]: Number(event.target.value),
                skinTone: feature === "skin" ? undefined : face.skinTone,
                rootColour: feature === "hairColour" ? undefined : face.rootColour,
              })}>
                {!options.includes(face[feature]) && <option value={face[feature]}>{FACE_OPTIONS[feature][face[feature]] || "Saved style"}</option>}
                {options.map((option) => <option key={option} value={option}>{FACE_OPTIONS[feature][option]}</option>)}
              </select>
            </label>;
          })}
        </div>
      </div>
      <button type="button" onClick={() => onChange(null)} className="text-xs font-bold text-accent">Remove portrait</button>
    </>}
  </div>;
}

export default function PlayerPortraitDialog({ player, onClose }: { player: Player; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<FaceRecipe | null | undefined>();
  const setPlayerPortrait = useGameStore((state) => state.setPlayerPortrait);
  useEffect(() => { dialog.current?.showModal(); }, []);

  return <dialog ref={dialog} aria-labelledby="player-portrait-title" onMouseDown={(event) => event.stopPropagation()}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="max-h-[90vh] w-[min(40rem,calc(100%-2rem))] overflow-y-auto rounded-lg border-2 border-border bg-surface p-4 text-text-primary shadow-2xl backdrop:bg-black/60">
    <h2 id="player-portrait-title" className="mb-3 font-anton text-lg uppercase">{player.name} · Portrait</h2>
    <PlayerPortraitEditor player={player} face={draft === undefined ? playerFaceRecipe(player) : draft} onChange={setDraft} />
    <div className="mt-4 flex justify-end gap-2 border-t border-border pt-3">
      <button type="button" onClick={onClose} className="rounded border border-border px-3 py-2 text-xs font-bold">Cancel</button>
      <button type="button" disabled={draft === undefined} onClick={() => {
        if (draft === undefined) return;
        setPlayerPortrait(player.id, draft);
        onClose();
      }} className="rounded bg-accent px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Save portrait</button>
    </div>
  </dialog>;
}
