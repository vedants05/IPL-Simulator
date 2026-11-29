"use client";
import { useEffect, useMemo, useState } from "react";
import { composeFace } from "@/lib/logic/faceCompositor";
import { FACE_OPTIONS, faceSkinTone, facialHairColour, selectableFaceOptionIndices, type FaceRecipe } from "@/lib/logic/regenFace";
import { originalSheet, reviewEntries, thumbnailDistance, type ReviewSnapshot, type ReviewEntry } from "@/lib/logic/faceReview";
import RegenFacePortrait from "./RegenFacePortrait";

const control = "rounded border border-border bg-surface px-2 py-1.5 text-xs";
const tabs = ["Squad sheet", "Frequencies", "Fit checks", "References"] as const;
const references = [
  ["Senior · 2026", "ICC men's T20 teams", "https://www.icc-cricket.com/tournaments/mens-t20-world-cup-2026/teams"],
  ["Senior · 2024", "ICC men's T20 teams", "https://www.icc-cricket.com/tournaments/t20cricketworldcup/teams"],
  ["Domestic", "SA20 franchise squads", "https://www.sa20.co.za/teams"],
  ["Under-19 · 2026", "ICC youth teams", "https://www.icc-cricket.com/tournaments/u19-cricket-worldcup-2026/teams"],
  ["Under-19 · 2024", "ICC youth squads", "https://www.icc-cricket.com/news/every-icc-u19-mens-cricket-world-cup-2024-squad"],
];
function Frequencies({ entries }: { entries: ReviewEntry[] }) {
  const [group, setGroup] = useState("All"), [band, setBand] = useState("All");
  const [metric, setMetric] = useState<"hair" | "hairColour" | "beard" | "accessory">("accessory");
  const groups = Array.from(new Set(entries.map(e => e.group))).sort();
  const subset = entries.filter(e => (group === "All" || e.group === group) &&
    (band === "All" || Math.min(4, Math.floor(faceSkinTone(e.face).depth / 20)) === Number(band)));
  const counts = new Map<string, number>();
  for (const {face} of subset) {
    const label = FACE_OPTIONS[metric][face[metric]];
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return <section><div className="my-3 flex flex-wrap items-center gap-2">
    <select aria-label="Background group" className={control} value={group} onChange={e=>setGroup(e.target.value)}><option value="All">All backgrounds</option>{groups.map(g=><option key={g}>{g}</option>)}</select>
    <select aria-label="Skin depth" className={control} value={band} onChange={e=>setBand(e.target.value)}><option value="All">All skin depths</option>{[0,1,2,3,4].map(i=><option key={i} value={i}>{i*20}–{i===4?"100": "<"+((i+1)*20)}</option>)}</select>
    <select aria-label="Frequency measure" className={control} value={metric} onChange={e=>setMetric(e.target.value as typeof metric)}>{Object.entries({accessory:"Accessories",hair:"Hairstyles",hairColour:"Hair colours",beard:"Facial hair"}).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>
    <strong>{subset.length} / {entries.length} players</strong></div>
    <div className="grid gap-x-5 sm:grid-cols-2">{Array.from(counts).sort((a,b)=>b[1]-a[1]).map(([label,n])=><div key={label} className="border-b border-border py-1"><div className="flex justify-between"><span>{label}</span><b>{n} · {(100*n/subset.length).toFixed(1)}%</b></div><progress aria-label={label} className="h-1 w-full accent-accent" value={n} max={subset.length}/></div>)}</div></section>;
}

function FitChecks({ face }: {face:FaceRecipe}) {
  const [feature,setFeature]=useState<"hair"|"beard"|"brows">("hair");
  const [style,setStyle]=useState(face.hair), [view,setView]=useState("Full portrait");
  return <section><div className="my-3 flex flex-wrap gap-2">
    <select aria-label="Fit feature" className={control} value={feature} onChange={e=>{const v=e.target.value as typeof feature;setFeature(v);setStyle(face[v]);}}>{["hair","beard","brows"].map((v,i)=><option value={v} key={v}>{["Hairstyle","Beard or moustache","Eyebrows"][i]}</option>)}</select>
    <select aria-label="Style to inspect" className={control} value={style} onChange={e=>setStyle(Number(e.target.value))}>{selectableFaceOptionIndices(feature).map(i=><option value={i} key={i}>{FACE_OPTIONS[feature][i]}</option>)}</select>
    <select aria-label="Inspection crop" className={control} value={view} onChange={e=>setView(e.target.value)}>{["Full portrait","Left temple","Right temple","Brow line","Mouth and jaw"].map(v=><option key={v}>{v}</option>)}</select></div>
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{selectableFaceOptionIndices("head").map(head=><figure key={head}><div className="aspect-square overflow-hidden"><div style={{transform:view==="Full portrait"?"none":"scale(2.5)",transformOrigin:({"Left temple":"24% 31%","Right temple":"76% 31%","Brow line":"50% 36%","Mouth and jaw":"50% 68%"} as Record<string,string>)[view]}}><RegenFacePortrait recipe={{...face,head,[feature]:style}}/></div></div><figcaption>{FACE_OPTIONS.head[head]}</figcaption></figure>)}</div></section>;
}

export default function DeveloperFaceReview({ countries, initialCountry, age, edit, close }: {countries:string[];initialCountry:string;age:number;edit:(face:FaceRecipe,country:string,age:number)=>void;close:()=>void}) {
  const [country,setCountry]=useState(initialCountry), [seed,setSeed]=useState(1), [years,setYears]=useState(age);
  const [tab,setTab]=useState<typeof tabs[number]>("Squad sheet"), [index,setIndex]=useState(0), [lookup,setLookup]=useState("");
  const [error,setError]=useState(""),[refImage,setRefImage]=useState<File>();
  const [refUrl,setRefUrl]=useState("");
  useEffect(()=>{if(!refImage)return;const url=URL.createObjectURL(refImage);setRefUrl(url);return ()=>URL.revokeObjectURL(url);},[refImage]);
  const entries=useMemo(()=>reviewEntries(country,seed,years,24),[country,seed,years]);
  const report=useMemo(()=>tab==="Frequencies"?reviewEntries(country,seed,years,1000):[],[country,seed,years,tab]);
  const [sheet,setSheet]=useState<{key:string;now:ReviewSnapshot[];before:ReviewSnapshot[];pairs:{a:number;b:number;distance:number}[];saved:boolean}>();
  const key=entries[0].id;
  useEffect(()=>{
    let active=true;
    async function render(){
      const now:ReviewSnapshot[]=[],prints:Uint8ClampedArray[]=[];
      const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d")!;
      for(const entry of entries){
        await new Promise(resolve=>setTimeout(resolve,0)); if(!active)return;
        const portrait=await composeFace(entry.face); if(!active)return;
        canvas.width=canvas.height=160;ctx.drawImage(portrait,0,0,160,160);
        now.push({entry,image:canvas.toDataURL("image/png")});
        canvas.width=canvas.height=32;ctx.drawImage(portrait,65,0,254,318,0,0,32,32);prints.push(ctx.getImageData(0,0,32,32).data);
      }
      const pairs=[];
      for(let a=0;a<prints.length;a++)for(let b=a+1;b<prints.length;b++)pairs.push({a,b,distance:thumbnailDistance(prints[a],prints[b])});
      let before=now,saved=true;
      try{before=await originalSheet(key,now);}catch{saved=false;}
      if(active)setSheet({key,now,before,pairs:pairs.sort((a,b)=>a.distance-b.distance),saved});
    }
    render().catch(()=>{if(active)setError("Portrait artwork could not be rendered.");});
    return ()=>{active=false;};
  },[entries,key]);
  const ready=sheet?.key===key?sheet:undefined,selected=entries[index];
  function openId(){
    const [nation,number,agePart,slot,...extra]=lookup.trim().split("/");
    const c=countries.find(v=>v.replaceAll(" ","-").toLowerCase()===nation?.toLowerCase());
    if(!c||extra.length||![number,agePart,slot].every(v=>/^\d+$/.test(v??""))||!Number.isSafeInteger(+number)||+number<1||+agePart<16||+agePart>120||+slot<1||+slot>24){setError("Enter a review ID such as England/1/24/003.");return;}
    setError("");setCountry(c);setSeed(+number);setYears(+agePart);setIndex(+slot-1);setTab("Squad sheet");
  }
  const photo=(src:string,label:string)=><img src={src} alt={label} className="aspect-square w-full rounded"/>;
  return <div className="min-h-0 flex-1 overflow-y-auto pr-2 text-xs">
    <header className="mb-3 flex flex-wrap items-center gap-2"><button className={control} onClick={close}>← Face editor</button><h3 className="mr-auto text-lg font-bold">Portrait review</h3>
    <select aria-label="Review country" className={control} value={country} onChange={e=>{setCountry(e.target.value);setIndex(0);}}>{countries.map(c=><option key={c}>{c}</option>)}</select>
    <span>Sheet {seed} · age {years}</span><button className={control} onClick={()=>{setSeed(s=>s+1);setIndex(0);}}>Next sheet →</button></header>
    <nav className="flex flex-wrap gap-2">{tabs.map(t=><button key={t} className={control+(tab===t?" border-accent font-bold text-accent":"")} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav>
    <p role="status" className="text-accent">{error}</p>
    {tab==="Squad sheet"&&<><form className="my-3 flex gap-2" onSubmit={e=>{e.preventDefault();openId();}}><input className={control} aria-label="Review ID" placeholder="England/1/24/003" value={lookup} onChange={e=>setLookup(e.target.value)}/><button className={control}>Open ID</button></form>
    <div className="grid items-start gap-4 md:grid-cols-[3fr_2fr]"><div className="grid grid-cols-4 gap-1.5">{entries.map((e,i)=><button key={e.id} aria-label={e.id} aria-pressed={i===index} className={"rounded border p-1 "+(i===index?"border-accent text-accent":"border-border")} onClick={()=>setIndex(i)}>{ready?photo(ready.now[i].image,e.id):<div className="aspect-square bg-surface"/>}{e.id.slice(-3)}</button>)}</div>
    <section className="rounded border border-border p-3"><h4 className="text-sm font-bold">Why this face?</h4><p className="my-1 select-all font-mono">{selected.id}</p>
    {ready&&<div className="my-2 grid grid-cols-2 gap-2">{[["First review",ready.before[index].image],["Current",ready.now[index].image]].map(([title,img])=><figure key={title}>{photo(img,title)}<figcaption>{title}</figcaption></figure>)}</div>}
    {!ready&&<p role="status">Rendering squad…</p>}{ready&&!ready.saved&&<p>Browser storage is unavailable. This comparison is temporary.</p>}
    <dl className="space-y-1">{Object.entries({"Background":selected.group,"Texture preset":selected.texture.replace(/([A-Z])/g," $1").toLowerCase(),"Hairstyle":FACE_OPTIONS.hair[selected.face.hair],"Chance of this cut":(100*selected.hairChance).toFixed(2)+"%","Hair":FACE_OPTIONS.hairColour[selected.face.hairColour],"Roots":FACE_OPTIONS.hairColour[selected.face.rootColour??selected.face.hairColour],"Brows":FACE_OPTIONS.hairColour[facialHairColour(selected.face,"browColour")],"Beard":FACE_OPTIONS.beard[selected.face.beard]+" · "+FACE_OPTIONS.hairColour[facialHairColour(selected.face,"beardColour")],"Skin depth":faceSkinTone(selected.face).depth}).map(([k,v])=><div className="flex justify-between gap-2 border-b border-border" key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <button className={control+" mt-2"} onClick={()=>edit(selected.face,country,years)}>Edit current</button> {ready&&<button className={control} onClick={()=>edit(ready.before[index].entry.face,country,years)}>Open original recipe</button>}</section></div>
    {ready&&<details className="mt-3 rounded border border-border p-2" open><summary className="font-bold">Squad resemblance</summary><p className="my-1">Closest pairs at thumbnail size. Visually check flagged pairs.</p><div className="flex flex-wrap gap-2">{ready.pairs.filter((p,i)=>p.distance<15 || i<3).map(p=><div key={p.a+"-"+p.b} className={control}>{[p.a,p.b].map(n=><button className="mx-1 inline-block w-16 text-accent underline" key={n} onClick={()=>setIndex(n)}>{photo(ready.now[n].image,entries[n].id)}{entries[n].id.slice(-3)}</button>)} · {p.distance<15?"Review similarity":"Closest pair"}</div>)}</div></details>}</>}
    {tab==="Frequencies"&&<Frequencies key={key} entries={report}/>}
    {tab==="Fit checks"&&<FitChecks key={selected.id} face={selected.face}/>}
    {tab==="References"&&<section className="mt-3"><div className="grid gap-2 sm:grid-cols-3">{references.map(([level,label,url])=><a className={control} key={url} href={url} target="_blank" rel="noreferrer"><small>{level}</small><strong className="block">{label} ↗</strong></a>)}</div><p className="my-2">Compare visible haircuts, colours and grooming across seasons. Background weights are game design estimates.</p><label className="block">Load a squad image for side-by-side review <input type="file" accept="image/*" onChange={e=>setRefImage(e.target.files?.[0])}/></label><div className="mt-2 grid grid-cols-2 items-start gap-2">{refUrl&&<img alt="Squad reference" src={refUrl} className="w-full"/>}<div className="grid grid-cols-4">{ready?.now.map(s=><div key={s.entry.id}>{photo(s.image,s.entry.id)}</div>)}</div></div></section>}
  </div>;
}
