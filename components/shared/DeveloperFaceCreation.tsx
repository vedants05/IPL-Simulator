"use client";
import { useEffect, useRef, useState } from "react";
import { Shuffle, Download, LockKeyhole, UnlockKeyhole, Save } from "lucide-react";
import { DEFAULT_FACE, OVERSEAS_FACE_GROUPS, DEFAULT_FACE_GENERATION_AGE, FACE_FEATURES, FACE_OPTIONS, FaceFeature, FacePools, FaceRecipe, HAIR_COLOURS, currentBeard, RETIRED_SHORT_BANTU_KNOTS, SHORT_BANTU_KNOTS_REPLACEMENT, RETIRED_SPORTS_HEADBAND, defaultFacePools, faceSkinTone, isFaceRecipe, randomFace, selectableFaceOptionIndices } from "@/lib/logic/regenFace";
import { FULL_SKIN_TONE_RANGE, skinToneSwatch, type SkinToneRange } from "@/lib/logic/faceSkinTone";
import { INDIAN_REGEN_STATE_DISTRIBUTION } from "@/lib/data/indianStateRegenNames";
import { HEAD_SHAPES } from "@/lib/logic/faceHeadShapes";
import DeveloperFaceReview from "./DeveloperFaceReview";
import RegenFacePortrait from "./RegenFacePortrait";
import FacePhotoImport from "./FacePhotoImport";

const LABELS: Record<FaceFeature, string> = { head: "Head shape", skin: "Skin tone", hairColour: "Hair colour", browColour: "Eyebrow colour", beardColour: "Facial hair colour", eyes: "Eye design", nose: "Nose design", ears: "Ear design", mouth: "Mouth design", brows: "Eyebrows", hair: "Hairstyle", beard: "Facial hair", accessory: "Accessories" };
const NOTES: Record<FaceFeature, string> = { head: "Features follow the contours of the selected head shape.", skin: "Changes skin colour while preserving hair, clothing, accessories and the background.", hairColour: "Choose the top colour and root colour separately. Matching brows and facial hair follow the roots.", browColour: "Match hair keeps eyebrows coordinated automatically. Choose any colour to override it.", beardColour: "Match hair keeps facial hair coordinated automatically. Choose any colour to override it.", eyes: "Swap the painted eye region, keeping natural eyelids and shadows.", nose: "Swap the painted bridge and nose tip.", ears: "Adjust the ears on the selected head without adding another head outline.", mouth: "Choose the shape and fullness of the lips.", brows: "Swap the painted eyebrow region.", hair: "Each hairstyle fits the selected head.", beard: "Preview each beard and moustache on your selected head.", accessory: "Illustrated eyewear and earrings." };
const STORAGE_KEY = "ipl-developer-illustrated-face-v4";
const COUNTRIES = ["India", "Ireland", "England", "South Africa", "Australia", "New Zealand", "Pakistan", "Sri Lanka", "West Indies", "Bangladesh", "Afghanistan", "Zimbabwe"];
const PORTRAIT_ORIGINS = [...COUNTRIES, ...INDIAN_REGEN_STATE_DISTRIBUTION.map(({ name }) => "India: " + name)];
const SAMPLES = [
  { country: "India", head: 0, skin: 6, hair: 0, beard: 2 },
  { country: "India", head: 1, skin: 4, hair: 5, beard: 1 },
  { country: "Sri Lanka", head: 11, skin: 7, hair: 6, beard: 0 },
  { country: "Ireland", head: 4, skin: 11, hair: 9, beard: 1, hairColour: 13 },
  { country: "England", head: 4, skin: 0, hair: 2, beard: 1 },
  { country: "South Africa", head: 6, skin: 8, hair: 1, beard: 0 },
  { country: "Australia", head: 2, skin: 1, hair: 7, beard: 2 },
  { country: "West Indies", head: 7, skin: 9, hair: 4, beard: 1 },
  { country: "Pakistan", head: 5, skin: 5, hair: 3, beard: 3 },
];
function sampleRecipe(sample: typeof SAMPLES[number]): FaceRecipe {
  const donor = HEAD_SHAPES[sample.head].base;
  return { ...DEFAULT_FACE, head: sample.head, skin: sample.skin, eyes: donor, nose: donor, ears: donor, mouth: donor, brows: donor, hair: sample.hair, hairColour: sample.hairColour ?? (sample.country === "India" ? 2 : 0), beard: sample.beard };
}
const CROPS: Partial<Record<FaceFeature, { scale: number; x: number; y: number }>> = {
  eyes: { scale: 1.7, x: -35, y: -86 }, brows: { scale: 1.7, x: -35, y: -66 },
  nose: { scale: 2, x: -50, y: -166 }, mouth: { scale: 2, x: -50, y: -218 },
  ears: { scale: 1.5, x: 9, y: -97 }, hair: { scale: 1, x: 0, y: 0 },
};
function FeatureThumbnail({ feature, index, face, age }: { feature: FaceFeature; index: number; face: FaceRecipe; age: number }) {
  if (feature === "browColour" || feature === "beardColour") return index === 0 ? <div className="flex h-14 items-center justify-center bg-accent/10 text-accent">Match hair</div> : <div className="h-14 w-full" style={{ backgroundColor: HAIR_COLOURS[index - 1] }} />;
  if (feature === "hairColour") return <div className="h-14 w-full" style={{ background: `linear-gradient(135deg, ${HAIR_COLOURS[index]}, ${HAIR_COLOURS[index]}aa, ${HAIR_COLOURS[index]})` }} />;
  const recipe = feature === "head" || feature === "eyes"
    ? { ...face, [feature]: index, hair: FACE_OPTIONS.hair.indexOf("Bald"), beard: 0, accessory: 0 }
    : { ...face, [feature]: index };
  return <FeaturePortrait feature={feature} recipe={recipe} age={age} />;
}

function FeaturePortrait({ feature, recipe, age }: { feature: FaceFeature; recipe: FaceRecipe; age: number }) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!frame.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const crop = feature === "beard" ? { scale: 1.5, x: -25, y: -143 } : CROPS[feature];
  return <div ref={frame} aria-hidden="true" className={`relative overflow-hidden bg-[#858585] ${crop ? "aspect-[2]" : "aspect-square"}`}>
    {visible && <div className="absolute aspect-square" style={{ width: `${(crop?.scale ?? 1) * 100}%`, left: `${crop?.x ?? 0}%`, top: `${crop?.y ?? 0}%` }}>
      <RegenFacePortrait recipe={recipe} age={age} />
    </div>}
  </div>;
}

export default function DeveloperFaceCreation({ focusPhotoImport = false }: { focusPhotoImport?: boolean }) {
  const [reviewing, setReviewing] = useState(false);
  const [face, setFace] = useState<FaceRecipe>({ ...DEFAULT_FACE });
  const [pools, setPools] = useState<FacePools>(defaultFacePools);
  const [skinRange, setSkinRange] = useState<SkinToneRange>(FULL_SKIN_TONE_RANGE);
  const [feature, setFeature] = useState<FaceFeature>("head");
  const [optionSearch, setOptionSearch] = useState("");
  const [rangeMode, setRangeMode] = useState(false);
  const [locked, setLocked] = useState<FaceFeature[]>([]);
  const [country, setCountry] = useState("India");
  const [generationAge, setGenerationAge] = useState(String(DEFAULT_FACE_GENERATION_AGE));
  const [previewAge, setPreviewAge] = useState(DEFAULT_FACE_GENERATION_AGE);
  const [message, setMessage] = useState("");
  const optionIndices = feature === "skin" ? [] : selectableFaceOptionIndices(feature);
  const currentOptionAvailable = feature === "skin" || optionIndices.includes(face[feature]);
  const tone = faceSkinTone(face);
  const skinGradient = `linear-gradient(to right, ${Array.from({ length: 7 }, (_, index) => skinToneSwatch({ ...tone, depth: index * 100 / 6 })).join(", ")})`;
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      const savedFace = stored?.face && { ...DEFAULT_FACE, ...stored.face };
      if (isFaceRecipe(savedFace)) {
        setFace({ ...savedFace,
          hair: savedFace.hair === RETIRED_SHORT_BANTU_KNOTS ? SHORT_BANTU_KNOTS_REPLACEMENT : savedFace.hair,
          beard: currentBeard(savedFace.beard),
          accessory: savedFace.accessory === RETIRED_SPORTS_HEADBAND ? DEFAULT_FACE.accessory : savedFace.accessory,
        });
      }
      if (Array.isArray(stored?.locked)) {
        setLocked(FACE_FEATURES.filter(key => stored.locked.includes(key)));
      }
      if (stored?.pools) {
        const restored = defaultFacePools();
        for (const key of FACE_FEATURES) {
          const selected = stored.pools[key];
          if (!Array.isArray(selected)) continue;
          // Older drafts stored the entire catalogue even for unrestricted
          // ranges. Keep those ranges open as the catalogue grows.
          if (!stored.catalogueSizes) {
            const legacyLimits: Partial<Record<FaceFeature, number[]>> = {
              head: [36, 48, 56, 60], hair: [114], eyes: [14], nose: [8], mouth: [8], brows: [8],
            };
            if (legacyLimits[key]?.some(limit => selected.every((id: number) => id < limit)
              && restored[key].every(id => id >= limit || selected.includes(id)))) continue;
          }
          if (stored.catalogueSizes?.[key] === selected.length) continue;
          const allowed = selectableFaceOptionIndices(key).filter(index => selected.includes(index));
          if (allowed.length) restored[key] = allowed;
        }
        setPools(restored);
      }
      const bounds = stored?.skinRange;
      if (Array.isArray(bounds) && bounds.length === 2 && bounds.every(Number.isFinite)
        && bounds[0] >= 0 && bounds[1] <= 100 && bounds[0] <= bounds[1]) {
        setSkinRange([bounds[0], bounds[1]]);
      }
      if (PORTRAIT_ORIGINS.includes(stored?.country)) setCountry(stored.country);
      if (Number.isInteger(stored?.generationAge) && stored.generationAge >= 16) setGenerationAge(String(stored.generationAge));
    } catch { /* Start with the illustrated default when no valid draft exists. */ }
  }, []);
  const choose = (index: number) => {
    setFace(old => ({ ...old, [feature]: index })); setMessage("");
    if (rangeMode) setPools(old => ({ ...old, [feature]: old[feature].includes(index) ? old[feature].length > 1 ? old[feature].filter(value => value !== index) : old[feature] : [...old[feature], index] }));
  };
  const age = Math.max(16, generationAge === "" ? DEFAULT_FACE_GENERATION_AGE : Math.round(Number(generationAge)));
  const generate = () => {
    setGenerationAge(String(age));
    setFace(old => {
      const customSkinRange = skinRange[0] > 0 || skinRange[1] < 100 ? skinRange : undefined;
      const lockedSkin = locked.includes("skin") ? faceSkinTone(old) : undefined;
      const next = randomFace(pools, old, Math.random, age, country, customSkinRange, undefined, lockedSkin);
      for (const key of locked) next[key] = old[key];
      if (locked.includes("head")) next.variation = old.variation;
      if (locked.includes("hairColour")) next.rootColour = old.rootColour;
      if (locked.includes("skin")) next.skinTone = old.skinTone;
      return next;
    });
    setMessage("Created a new portrait from your allowed features.");
  };
  const exportRecipe = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 4, country, face, generationAge: age }, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "regen-face-recipe.json"; anchor.click(); URL.revokeObjectURL(url);
  };
  if (reviewing) return <DeveloperFaceReview countries={PORTRAIT_ORIGINS} initialCountry={country} age={age} close={() => setReviewing(false)} edit={(recipe, nation, reviewAge) => {
    setFace({ ...recipe, hair: recipe.hair === RETIRED_SHORT_BANTU_KNOTS ? SHORT_BANTU_KNOTS_REPLACEMENT : recipe.hair }); setCountry(nation); setGenerationAge(String(reviewAge)); setReviewing(false);
  }}/>;
  return <div className="min-h-0 flex-1 overflow-y-auto pr-1">
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <FacePhotoImport face={face} onFace={(recipe) => { setFace(recipe); setMessage(""); }} allowRecipe autoFocus={focusPhotoImport} />
      <button type="button" className="rounded border border-accent px-3 py-2 text-xs font-bold text-accent" onClick={() => setReviewing(true)}>Open portrait review</button>
    </div>
    <p className="mb-3 text-xs leading-relaxed text-text-secondary">A 2D portrait studio using illustrated facial artwork. Choose individual features or define a range for Create face. Features align to the selected head, with softly matched skin seams.</p>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.1fr)]">
      <div className="lg:sticky lg:top-0">
        <section className="overflow-hidden rounded-xl border border-border bg-bg">
          <div className="flex items-center justify-between border-b border-border px-3 py-2"><h3 className="text-sm font-bold">Your portrait</h3><span className="text-[10px] uppercase tracking-wider text-text-secondary">Illustrated · 2D</span></div>
          <RegenFacePortrait recipe={face} age={previewAge} />
          <label className="block border-t border-border px-3 py-2 text-xs font-bold">
            Preview age · {previewAge}
            <input className="mt-1 block w-full accent-accent" type="range" min={16} max={44}
              value={previewAge} onChange={event => setPreviewAge(Number(event.target.value))} />
          </label>
          <div className="flex flex-wrap gap-1.5 border-t border-border p-3">{["head", "eyes", "nose", "hair", "beard"].map(key => <span key={key} className="rounded border border-border px-2 py-1 text-[10px] text-text-secondary">{FACE_OPTIONS[key as FaceFeature][face[key as FaceFeature]]}</span>)}</div>
        </section>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <label className="min-w-0 text-xs font-bold">Portrait origin
            <select id="regen-face-country" value={country} onChange={event => setCountry(event.target.value)} aria-describedby="regen-face-country-help" className="mt-1 block w-full rounded border border-border bg-surface p-2 text-xs">
              {COUNTRIES.map(value => <option key={value}>{value}</option>)}
              <optgroup label="Indian states and territories">{PORTRAIT_ORIGINS.slice(COUNTRIES.length).map(value => <option key={value} value={value}>{value.slice(7)}</option>)}</optgroup>
            </select>
          </label>
          <label className="text-xs font-bold">Age for random faces
            <input type="number" min={16} step={1} value={generationAge} onChange={event => setGenerationAge(event.target.value)} className="mt-1 block w-full rounded border border-border bg-surface p-2 text-xs" />
          </label>
        </div>
        <p id="regen-face-country-help" className="mt-2 text-[11px] leading-relaxed text-text-secondary">Choose a country to use its default portrait mix. Use the custom button to apply your ranges and locks.</p>
        <button type="button" onClick={() => {
          setGenerationAge(String(age));
          setPreviewAge(Math.min(age, 44));
          setFace(randomFace(defaultFacePools(), DEFAULT_FACE, Math.random, age, country));
          setMessage(`Generated a random portrait for ${country} using the default feature pool.`);
        }} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-accent bg-accent px-3 py-2 text-sm font-bold text-white"><Shuffle size={16} /> Random face by country</button>
        <button type="button" onClick={generate} className="mt-2 w-full rounded border border-border p-2 text-xs font-bold hover:border-accent">Randomise with custom ranges and locks</button>
        {OVERSEAS_FACE_GROUPS[country] && <details className="mt-2 text-xs">
          <summary className="cursor-pointer font-bold">Generated squad mix</summary>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
            {OVERSEAS_FACE_GROUPS[country]?.map(([name, share]) => <div className="contents" key={name}><dt>{name}</dt><dd>{share}%</dd></div>)}
          </dl>
          <p className="mt-2 text-text-secondary">Game sampling weights. Each background draws from several overlapping portrait styles.</p>
        </details>}
        <div className="mt-2 grid grid-cols-2 gap-2"><button type="button" onClick={() => {
          try {
            const catalogueSizes = Object.fromEntries(FACE_FEATURES.map(key => [key, selectableFaceOptionIndices(key).length]));
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ face, country, generationAge: age, locked, pools, skinRange, catalogueSizes }));
            setMessage("Portrait draft saved in this browser.");
          } catch { setMessage("Could not save the draft. You can export the recipe instead."); }
        }} className="flex items-center justify-center gap-2 rounded border border-border p-2 text-xs hover:border-accent"><Save size={14} /> Save draft</button><button type="button" onClick={exportRecipe} className="flex items-center justify-center gap-2 rounded border border-border p-2 text-xs hover:border-accent"><Download size={14} /> Export recipe</button></div>
        <p role="status" className="mt-2 min-h-8 text-[11px] text-text-secondary">{message || "Developer preview only. Your career players are unchanged."}</p>
        <section className="mt-2 rounded-xl border border-border bg-bg p-3">
          <h3 className="text-sm font-bold">Sample squad</h3>
          <p className="mb-3 mt-1 text-[11px] text-text-secondary">Choose a starting portrait, then customise any feature. Each country can have many different appearances.</p>
          <div className="grid grid-cols-4 gap-2">{SAMPLES.map((sample, index) => <button key={index} type="button" onClick={() => { setFace(sampleRecipe(sample)); setCountry(sample.country); setMessage("Sample loaded. Every feature is editable."); }} className="overflow-hidden rounded-lg border border-border text-left hover:border-accent"><RegenFacePortrait recipe={sampleRecipe(sample)} /><span className="block px-1 py-1.5 text-[10px] font-bold">{sample.country}</span></button>)}</div>
        </section>
      </div>
      <section className="min-w-0 rounded-xl border border-border bg-bg p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">Portrait components</h3><button type="button" aria-pressed={rangeMode} onClick={() => setRangeMode(old => !old)} className={`rounded border px-3 py-1.5 text-xs font-bold ${rangeMode ? "border-accent bg-accent text-white" : "border-border hover:border-accent"}`}>{rangeMode ? "Choosing allowed range" : "Choose a range"}</button></div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">{FACE_FEATURES.map(key => <button type="button" key={key} aria-pressed={feature === key} onClick={() => { setFeature(key); setOptionSearch(""); }} className={`min-w-0 rounded border px-2 py-2 text-left ${feature === key ? "border-accent bg-accent/10" : "border-border hover:border-accent"}`}><span className="flex items-center justify-between gap-1 text-[11px] font-bold">{LABELS[key]}{locked.includes(key) && <LockKeyhole size={10} />}</span><span className="mt-0.5 block truncate text-[10px] text-text-secondary">{key === "skin" ? `Depth ${Math.round(tone.depth)}` : FACE_OPTIONS[key][face[key]]}</span></button>)}</div>
        <div className="my-3 border-t border-border pt-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold">{LABELS[feature]}</h4>
            <button type="button" disabled={!currentOptionAvailable} aria-pressed={locked.includes(feature)} onClick={() => setLocked(old => old.includes(feature) ? old.filter(key => key !== feature) : [...old, feature])} className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] hover:border-accent disabled:opacity-50">
              {locked.includes(feature) ? <LockKeyhole size={12} /> : <UnlockKeyhole size={12} />}
              {locked.includes(feature) ? "Locked" : "Lock feature"}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-text-secondary">{NOTES[feature]}</p>
        </div>
        {feature === "skin" && (
          <div className="space-y-4 rounded-lg border border-border bg-surface p-3">
            <div aria-hidden="true" className="h-6 rounded" style={{ background: skinGradient }} />
            {rangeMode ? <>
              <label className="block text-xs font-bold">Lightest allowed · {skinRange[0]}
                <input aria-label="Lightest allowed skin depth" className="mt-2 block w-full accent-accent" type="range" min={0} max={100} value={skinRange[0]} onChange={event => setSkinRange([Math.min(event.target.valueAsNumber, skinRange[1]), skinRange[1]])} />
              </label>
              <label className="block text-xs font-bold">Deepest allowed · {skinRange[1]}
                <input aria-label="Deepest allowed skin depth" className="mt-2 block w-full accent-accent" type="range" min={0} max={100} value={skinRange[1]} onChange={event => setSkinRange([skinRange[0], Math.max(event.target.valueAsNumber, skinRange[0])])} />
              </label>
              <button type="button" className="text-xs text-accent" onClick={() => setSkinRange(FULL_SKIN_TONE_RANGE)}>Allow full scale</button>
            </> : <>
              <label className="block text-xs font-bold">Skin depth · {tone.depth}
                <input aria-label="Skin depth" className="mt-2 block w-full accent-accent" type="range" min={0} max={100} step={0.1} value={tone.depth} onChange={event => setFace({ ...face, skinTone: { ...tone, depth: event.target.valueAsNumber } })} />
                <span className="mt-1 flex justify-between text-[10px] font-normal text-text-secondary"><span>Light</span><span>Deep</span></span>
              </label>
              <label className="block text-xs font-bold">Undertone
                <input aria-label="Undertone" className="mt-2 block w-full accent-accent" type="range" min={-100} max={100} value={tone.undertone} onChange={event => setFace({ ...face, skinTone: { ...tone, undertone: event.target.valueAsNumber } })} />
                <span className="mt-1 flex justify-between text-[10px] font-normal text-text-secondary"><span>Cooler</span><span>Warmer</span></span>
              </label>
            </>}
          </div>
        )}
        {feature === "hairColour" && !rangeMode && <label className="mb-2 block text-xs">Root colour
          <select className="ml-2 rounded border border-border bg-surface p-1" value={face.rootColour ?? ""} onChange={event=>setFace({...face,rootColour:event.target.value ? Number(event.target.value) : undefined})}>
            <option value="">Match hair</option>{FACE_OPTIONS.hairColour.slice(1).map((name,i)=><option key={name} value={i+1}>{name}</option>)}
          </select>
        </label>}
        {rangeMode && feature !== "skin" && <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-text-secondary">{pools[feature].length}/{optionIndices.length} allowed</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setPools(old => ({ ...old, [feature]: optionIndices }))} className="text-accent">Allow all</button>
            <button type="button" disabled={!currentOptionAvailable} onClick={() => setPools(old => ({ ...old, [feature]: [face[feature]] }))} className="text-accent disabled:opacity-50">Only current</button>
          </div>
        </div>}
        {(feature === "hair" || feature === "head") && <input
          aria-label={feature === "hair" ? "Search hairstyles" : "Search head shapes"}
          placeholder={feature === "hair" ? "Find a hairstyle…" : "Find a head shape…"}
          value={optionSearch} onChange={event => setOptionSearch(event.target.value)}
          className="mb-3 w-full rounded border border-border bg-surface px-3 py-2 text-xs"
        />}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{optionIndices.map(index => {
          const name = FACE_OPTIONS[feature][index];
          if (!name.toLowerCase().includes(optionSearch.toLowerCase())) return null;
          return <button type="button" key={index} onClick={() => choose(index)} aria-pressed={rangeMode ? pools[feature].includes(index) : face[feature] === index} className={`relative overflow-hidden rounded-lg border-2 text-left text-xs transition-colors ${face[feature] === index ? "border-accent bg-accent/10" : "border-border hover:border-accent"} ${rangeMode && !pools[feature].includes(index) ? "opacity-40" : ""}`}>
            <FeatureThumbnail feature={feature} index={index} face={face} age={previewAge} />
            <span className="block px-2 py-2">{name}</span>
            {rangeMode && <span aria-hidden="true" className="absolute right-1 top-1 rounded bg-black/70 px-1 text-white">{pools[feature].includes(index) ? "✓" : "−"}</span>}
          </button>;
        })}</div>
        {feature !== "skin" && <p className="mt-3 text-[11px] leading-relaxed text-text-secondary">{rangeMode ? "Click options to allow or exclude them. At least one stays allowed per feature. Locked features keep their current design." : "Click a component to see it on your portrait. Create face combines the allowed options from every unlocked category."}</p>}
      </section>
    </div>
  </div>;
}


