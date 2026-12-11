import type { StadiumDefinition } from './definitions';
import type { ViewerModule } from './types';
import { createEdenPlan } from './edenPlan';
import { STAND_DESIGNS } from '../stadiumVisualDesigns';
import { footprintPoint, moduleAngle, sectionDefinitions, stadiumExtent, templateRear, venueVisualModule, TAU } from './siteGeometry';

/** Same immutable slots as the 3D renderer; south-up matches the legacy plan. */
export function createStadiumPlan(def:StadiumDefinition, modules:readonly ViewerModule[]) {
  if(def.teamId==='KKR') return createEdenPlan(modules);
  const scale=176/stadiumExtent(def,modules),count=Math.max(1,modules.length),step=TAU/count;
  const frames=sectionDefinitions(def,modules.map(entry=>venueVisualModule(def,entry)));
  const tiers=(i:number)=>(STAND_DESIGNS[venueVisualModule(def,modules[i]).templateId]??STAND_DESIGNS['standard-two']).tiers;
  const rear=(i:number)=>templateRear(frames[i],modules[i].empty?1:tiers(i))+3;
  const point=(frame:StadiumDefinition,r:number,a:number):[number,number]=>{
    const [x,,z]=footprintPoint(frame,r,a);return [200-x*scale,200-z*scale];
  };
  const path=(points:readonly (readonly number[])[],close=false)=>points.map((p,i)=>`${i?'L':'M'} ${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' ')+(close?' Z':'');
  const arc=(frame:StadiumDefinition,r:number,start:number,sweep:number,cuts=12)=>Array.from({length:cuts+1},(_,i)=>point(frame,r,start+sweep*i/cuts));
  const sectionAngles=(index:number)=>{
    const prev=modules[(index-1+count)%count],next=modules[(index+1)%count],cur=modules[index];
    const startGap=cur&&prev&&cur.standName===prev.standName&&Boolean(cur.empty)===Boolean(prev.empty)?.0025:.014;
    const endGap=cur&&next&&cur.standName===next.standName&&Boolean(cur.empty)===Boolean(next.empty)?.0025:.014;
    const angle=moduleAngle(index,count),start=angle-step/2+endGap,sweep=Math.max(.01,step-startGap-endGap);
    return {start,sweep};
  };
  const radiusAt=(index:number,fraction:number)=>47+(rear(index)-47)*fraction;
  const section=(index:number)=>{
    const frame=frames[index],{start,sweep}=sectionAngles(index);
    return path([...arc(frame,rear(index),start,sweep),...arc(frame,47,start+sweep,-sweep)],true);
  };
  const band=(index:number,innerFraction:number,outerFraction:number)=>{
    const frame=frames[index],{start,sweep}=sectionAngles(index);
    const r0=radiusAt(index,innerFraction),r1=radiusAt(index,outerFraction);
    return path([...arc(frame,r1,start,sweep),...arc(frame,r0,start+sweep,-sweep)],true);
  };
  const arcAt=(index:number,fraction:number)=>{
    const frame=frames[index],{start,sweep}=sectionAngles(index);
    return path(arc(frame,radiusAt(index,fraction),start,sweep));
  };
  const rib=(index:number,u:number,innerFraction:number,outerFraction:number)=>{
    const frame=frames[index],{start,sweep}=sectionAngles(index),a=start+sweep*u;
    return path([point(frame,radiusAt(index,innerFraction),a),point(frame,radiusAt(index,outerFraction),a)]);
  };
  const detail=(index:number,radius:number)=>{
    // Compatibility with existing SVG tier/roof decoration inputs.
    const fraction=radius>=170?1:Math.max(0,Math.min(1,(radius-116)/56));
    return arcAt(index,fraction);
  };
  const connector=(index:number)=>{
    const next=(index+1)%count,angle=-(index+1)*step;
    return path([point(frames[index],47,angle+.012),point(frames[index],rear(index),angle+.012),point(frames[next],rear(next),angle-.012),point(frames[next],47,angle-.012)],true);
  };
  const masts=def.lights==='mast'&&def.mastCount>0
    ? Array.from({length:def.mastCount},(_,m)=>{
        const angle=(m+.5)/def.mastCount*TAU;
        const slot=Math.min(count-1,Math.max(0,Math.floor(((-angle%TAU+TAU)%TAU)/TAU*count)));
        const [x,y]=point(frames[slot],rear(slot)+5.5,angle);
        return {x,y,angle};
      })
    : [];
  return {
    scale,section,band,arcAt,rib,detail,connector,masts,
    field:path(arc(def,44,0,TAU,180),true),boundary:path(arc(def,40.2,0,TAU,180),true),
    label:(indices:readonly number[])=>{
      const middle=indices[Math.floor(indices.length/2)]??0,angle=moduleAngle((indices[0]+indices[indices.length-1])/2,count);
      const [x,y]=point(frames[middle],47+(rear(middle)-47)*.64,angle);return {x,y};
    },
  };
}
