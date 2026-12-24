"use client";

import { useEffect, useMemo, useState } from "react";
import { useGameStore } from "@/lib/store/gameStore";
import { DEFAULT_FACE, defaultFacePools, isFaceRecipe, playerFaceRecipe, randomFace, type FaceRecipe } from "@/lib/logic/regenFace";
import { studioAngles, usesStand, fanColours, type FanClub, studioPhoto, studioPoses, studioGroups } from "@/lib/logic/studioPhoto";
import { headViews, type HeadView } from "@/lib/logic/studioHead";
import { shirtNumberFor } from "@/lib/logic/shirtNumbers";
import RegenFacePortrait from "./RegenFacePortrait";

type Subject = { face: FaceRecipe; age: number; id?: string; name: string; rear?: boolean; batLeft?: boolean; bowlLeft?: boolean };
const countries = ["India", "England", "Australia", "New Zealand", "South Africa", "West Indies", "Ireland", "Zimbabwe", "Sri Lanka", "Afghanistan", "Bangladesh", "Pakistan"];
const control = "w-full rounded border border-border bg-bg px-3 py-2 text-sm";

export default function PhotographyStudio() {
  const players = useGameStore(state => state.players);
  const roster = useMemo(() => Object.values(players).map(player => {
    const face = playerFaceRecipe(player);
    return { face:face ?? DEFAULT_FACE, id:player.id, age:player.age, name:player.name, rear:!face, number:shirtNumberFor(player, players),
      batLeft:player.battingStyle==="Left-hand", bowlLeft:player.bowlingHand==="Left-hand" };
  }).sort((a,b) => a.name.localeCompare(b.name)), [players]);
  const [kit,setKit]=useState<FanClub>("RCB");
  const [opponent,setOpponent]=useState<FanClub>("MI");
  const opposition=opponent===kit?(kit==="MI"?"CSK":"MI"):opponent;
  const [rear,setRear]=useState(false);
  const [left,setLeft]=useState(false);
  const [number,setNumber]=useState("");
  const [wearCap,setWearCap]=useState(false);
  const [orange,setOrange]=useState(false);
  const [pose, setPose] = useState(0);
  const [demoName,setDemoName]=useState("Demo player");
  const [price,setPrice]=useState("12.50");
  const [stat,setStat]=useState("29");
  const auction=studioGroups[pose]==="Auction";
  const template=studioPoses[pose];
  const cap=template==="Cap presentation" || template==="Cap winner" || template==="Cap interview";
  const [turn, setTurn] = useState<HeadView>(studioAngles[0]);
  const direction=left && !cap?-1:1;
  const [fans, setFans] = useState<FanClub>("RCB");
  const [origin, setOrigin] = useState("India");
  const [saved, setSaved] = useState<Subject>();
  const [subject, setSubject] = useState<Subject>({name:"Demo player", face:DEFAULT_FACE, age:24});
  const back=rear || !!subject.rear;
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("ipl-developer-illustrated-face-v4") ?? "null");
      if (isFaceRecipe(stored?.face)) {
        const entry = { name:"Saved face", face:stored.face, age:stored.generationAge ?? 24 };
        setSaved(entry);
        setSubject(entry);
      }
    } catch { /* A missing or invalid local preset leaves the demo available. */ }
  }, []);

  useEffect(() => {
    let active = true;
    setPhoto("");
    const timer = window.setTimeout(() => {
      setError(false);
      studioPhoto(pose, subject.face, subject.age, subject.id, fans, turn, {kit,opposition,left,wearCap,rear:back,number,name:subject.id?subject.name:demoName.trim() || 'Demo player',orange,price,stat}).then(canvas => {
        if (active) setPhoto(canvas.toDataURL());
      }).catch(() => { if (active) {setPhoto(""); setError(true);} });
    }, 70);
    return () => { active = false; window.clearTimeout(timer); };
  }, [pose, subject, fans, turn, kit, opposition, left, back, number, orange, wearCap,price,stat,demoName]);

  return <div className="grid min-h-0 flex-1 gap-4 overflow-auto md:grid-cols-[18rem_1fr]">
    <section className="space-y-4 md:overflow-auto md:pr-2">
      <div className="text-xs font-bold uppercase tracking-widest text-accent">{kit} · Night match</div>
      <label className="block text-xs">Photo template
        <select className={control} value={pose} onChange={e=>{
          const next=Number(e.target.value);
          setPose(next); setTurn(studioAngles[next]);
          if(subject.id) setLeft(!!(studioGroups[next]==="Batting"?subject.batLeft:subject.bowlLeft));
        }}>
          {Array.from(new Set(studioGroups)).map(group=><optgroup label={group} key={group}>
            {studioPoses.map((name,i)=>studioGroups[i]===group && <option value={i} key={name}>{name}</option>)}
          </optgroup>)}
        </select>
      </label>
      <label className="block text-xs">Player kit
        <select className={control} value={kit} onChange={e=>setKit(e.target.value as FanClub)}>
          {Object.keys(fanColours).map(team=><option key={team}>{team}</option>)}
        </select>
      </label>
      {template==="Ready behind the stumps" && <label className="block text-xs">Opposition batter kit
        <select className={control} value={opposition} onChange={e=>setOpponent(e.target.value as FanClub)}>
          {Object.keys(fanColours).filter(team=>team!==kit).map(team=><option key={team}>{team}</option>)}
        </select>
      </label>}
      {cap && <label className="block text-xs">Cap award
        <select className={control} value={orange?"orange":"purple"} onChange={e=>{setOrange(e.target.value==="orange");setStat(e.target.value==="orange"?"713":"29")}}>
          <option value="purple">Purple Cap</option><option value="orange">Orange Cap</option>
        </select>
      </label>}
      {!subject.id && (auction || back || template==="Cap winner") && <label className="block text-xs">Preview name
        <input className={control} value={demoName} maxLength={40} onChange={e=>setDemoName(e.target.value)}/>
      </label>}
      {auction && <label className="block text-xs">Signing price (crore)
        <input className={control} inputMode="decimal" value={price} onChange={e=>{if(/^\d{0,3}(?:\.\d{0,2})?$/.test(e.target.value))setPrice(e.target.value)}}/>
      </label>}
      {template==="Cap winner" && <label className="block text-xs">{orange?"Runs":"Wickets"}
        <input className={control} inputMode="numeric" value={stat} onChange={e=>setStat(e.target.value.replace(/\D/g,"").slice(0,4))}/>
      </label>}
      <div className="flex flex-wrap gap-3 text-xs">
        {template==="Cap presentation" && !back && <label><input type="checkbox" checked={wearCap} onChange={e=>setWearCap(e.target.checked)}/> Wearing cap</label>}
        {!cap && <label><input type="checkbox" checked={left} onChange={e=>setLeft(e.target.checked)}/> Left-handed</label>}
        <label><input type="checkbox" disabled={subject.rear} checked={back} onChange={e=>setRear(e.target.checked)}/> Rear view</label>
      </div>
      {back ? <label className="block text-xs">Shirt number
        <input className={control} value={number} inputMode="numeric" placeholder="Optional" maxLength={3} onChange={e=>setNumber(e.target.value.replace(/[^0-9]/g,""))}/>
      </label> :
      <label className="block text-xs">Head view
        <select className={control} value={direction*turn} onChange={e=>setTurn(direction*Number(e.target.value) as HeadView)}>
          {headViews.map((v,i)=>v!==0 && <option key={v} value={v}>{["Left profile","Left three-quarter","Front","Right three-quarter","Right profile"][i]}</option>)}
        </select>
      </label>}
      {usesStand(pose) && <label className="block text-xs">Supporters in the stand
        <select className={control} value={fans} onChange={e=>setFans(e.target.value as FanClub)}>
          {Object.keys(fanColours).map(club=><option key={club}>{club}</option>)}
        </select>
      </label>}
      <div className="flex items-center gap-3">
        {!back && <div className="w-20 shrink-0 overflow-hidden rounded"><RegenFacePortrait recipe={subject.face} age={subject.age} playerId={subject.id} framing="profile" jerseyClubId={kit} jerseyPrimary="#181921" jerseySecondary="#d81930"/></div>}
        <strong>{subject.name}</strong>
      </div>
      <label className="block text-xs">Player from save
        <select className={control} value={subject.id ?? ""} onChange={e=>{
          const choice=roster.find(p=>p.id===e.target.value);
          if(choice){setSubject(choice);setNumber(choice.number?.toString() ?? "");setRear(false);setLeft(studioGroups[pose]==="Batting"?choice.batLeft:choice.bowlLeft); }
        }}>
          <option disabled value="">Choose from save ({roster.length})</option>
          {roster.map(p=><option key={p.id} value={p.id}>{p.name}{p.rear?" · rear":""}</option>)}
        </select>
      </label>
      {saved && <button type="button" className={control} onClick={()=>{setSubject(saved);setRear(false);setNumber("");}}>Use saved Face Creation portrait</button>}
      <label className="block text-xs">Random face origin
        <select className={control} value={origin} onChange={e=>setOrigin(e.target.value)}>
          {countries.map(country=><option key={country}>{country}</option>)}
        </select>
      </label>
      <button type="button" className="w-full rounded bg-accent p-2 text-sm font-bold text-black" onClick={()=>{setNumber("");setRear(false);setSubject({
        face:randomFace(defaultFacePools(),DEFAULT_FACE,Math.random,24,origin),age:24,name:origin+" · Random"
      });}}>Generate random face</button>
      {photo && <a className={control+" block text-center"} download={kit+"-"+studioPoses[pose]+".png"} href={photo}>Save PNG</a>}
      <p className="text-xs opacity-70">Preview only. Player records and club assignments stay unchanged.</p>
    </section>
    <div className="grid min-h-[420px] place-items-center overflow-hidden rounded-lg bg-[#090f1c] md:relative md:min-h-0">
      {photo ? <img className="h-full w-full object-contain md:absolute" alt={subject.name+" · "+studioPoses[pose]} src={photo}/> :
        <span role="status" className="text-sm text-white">{error?"Unable to render this portrait. Try another face.":"Rendering…"}</span>}
    </div>
  </div>;
}
