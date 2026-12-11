"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { copyFaceRecipe, isFaceRecipe, type FaceRecipe } from "@/lib/logic/regenFace";

export default function FacePhotoImport({ face, onFace, allowRecipe = false, autoFocus = false }: {
  face: FaceRecipe;
  onFace: (recipe: FaceRecipe) => void;
  allowRecipe?: boolean;
  autoFocus?: boolean;
}) {
  const photoInput = useRef<HTMLInputElement>(null);
  const recipeInput = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function choosePhoto(file: File) {
    const { createFaceFromPhoto } = await import("@/lib/logic/facePhotoImport");
    return createFaceFromPhoto(file, face);
  }

  async function readRecipe(file: File): Promise<FaceRecipe> {
    if (file.size > 32_768) throw new Error("Choose a recipe exported by Face Creation.");
    const data: unknown = JSON.parse(await file.text());
    const recipe = data && typeof data === "object" && "face" in data ? data.face : data;
    if (!isFaceRecipe(recipe)) throw new Error("This file does not contain a valid face recipe.");
    return copyFaceRecipe(recipe);
  }

  async function importFile(input: HTMLInputElement, recipe: boolean) {
    const file = input.files?.[0];
    input.value = "";
    if (!file || busy) return;
    setBusy(true);
    setStatus(recipe ? "Reading recipe…" : "Analysing photo on this device…");
    try {
      const match = await (recipe ? readRecipe(file) : choosePhoto(file));
      if (!active.current) return;
      onFace(match);
      setStatus(recipe ? "Recipe loaded. You can adjust the portrait." : "Portrait created. You can adjust the matched features.");
    } catch (error) {
      if (!active.current) return;
      setStatus(error instanceof Error && !(error instanceof SyntaxError) ? error.message : "Could not read this file.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  return <div className="space-y-1.5">
    <div className="flex flex-wrap gap-2">
      <input ref={photoInput} className="hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void importFile(event.currentTarget, false)} />
      <button type="button" autoFocus={autoFocus} disabled={busy} onClick={() => photoInput.current?.click()} className="flex items-center gap-1.5 rounded border border-accent px-2 py-1.5 text-xs font-bold text-accent disabled:opacity-50">
        <ImagePlus size={14} aria-hidden="true" /> Create from photo
      </button>
      {allowRecipe && <>
        <input ref={recipeInput} className="hidden" type="file" accept=".json,application/json" onChange={(event) => void importFile(event.currentTarget, true)} />
        <button type="button" disabled={busy} onClick={() => recipeInput.current?.click()} className="rounded border border-border px-2 py-1.5 text-xs disabled:opacity-50">Import recipe</button>
      </>}
    </div>
    <p className="text-[10px] text-text-secondary">Use a clear photo with one face looking forward. The photo stays on this device.</p>
    {status && <p role="status" className="text-xs text-text-primary">{status}</p>}
  </div>;
}
