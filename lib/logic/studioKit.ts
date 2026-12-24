import {jerseyHeight,drawProfileJersey,profileJerseyStyle,profileKits} from "./profileJersey";
import type { FanClub } from "./studioPhoto";

export type StudioOptions={opposition?:FanClub;price?:string;stat?:string;kit?:FanClub;left?:boolean;rear?:boolean;number?:string;wearCap?:boolean;name?:string;playerId?:string;orange?:boolean};
type Context=CanvasRenderingContext2D;
type RGB=number[];
// Shirt, shoulder, trousers/pads, piping. Preserve the source fabric's fold lighting.
const colours:Record<FanClub,string[]> = {
 RCB:["181921","d81930","cc162c","e2b553"], MI:["0754c3","08387e","0848ae","ffd16a"],
 CSK:["ffda15","1863ab","ffcf0e","f79d21"], KKR:["472578","8950be","392063","e9bb60"],
 SRH:["ff6213","171820","20212a","ffad38"], RR:["ff4394","132960","192960","f5bf63"],
 PBKS:["de142f","214598","c3152a","f6e7c8"], DC:["1a50ba","e31b39","1447a8","ebecfc"],
 GT:["10233f","254d6e","102443","ebbc64"], LSG:["184cca","ea1b30","1a39a1","ffe5b6"],
};
const rgb=(hex:string)=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));
const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const palettes=Object.fromEntries(Object.entries(colours).map(([k,v])=>[k,v.map(rgb)])) as Record<FanClub,RGB[]>;

type Torso={x:number;y:number;angle:number;span:number;id?:string;rear?:boolean;pose?:number;zones?:number[];action?:boolean;paceStride?:boolean;ballPath?:string;armPath?:string;metal?:string};
// Cache by textile variant, never by player. Limit the decoded bitmap budget.
const textiles = new Map<string, Uint8ClampedArray>();
function chestArt(team:FanClub,id=""){
 const style=profileJerseyStyle(id);
 const key=team+style;
 const cached=textiles.get(key);
 if(cached)return cached;
 const art=document.createElement("canvas");
 art.width=384;art.height=jerseyHeight;
 const g=art.getContext("2d")!;
 drawProfileJersey(g,team,"","",style);
 const pixels=g.getImageData(0,0,384,jerseyHeight).data;
 if(textiles.size>=12)textiles.delete(textiles.keys().next().value!);
 textiles.set(key,pixels);
 return pixels;
}

// Wrist boundaries in the same 700-unit atlas space as the body. Deep
// finger shadows and ball seams can have the same RGB as the shirt.
const hands:Record<number,string>={
 5:"M550 60H600V129L551 141Z M658 368L690 370V447H653Z",
 6:"M15 288L36 265L49 269V303H15Z M140 291L161 264H185V307H145Z",
 7:"M150 42H211V96L173 110Z M312 39H380L355 110L329 101Z",
 8:"M379 55H433L404 121L381 115Z M499 353L532 348V419H496Z",
 9:"M561 320L572 303L589 309L603 333L588 340L573 338Z M619 333L637 309L651 303L662 320L648 339H632Z",
 11:"M211 3H232L227 31L213 28Z M176 144L200 146L194 174H176Z",
 14:"M587 126H602V152H587Z M644 127H661V149H644Z",
 15:"M89 0H118L105 33L92 30Z M47 207L62 211L52 250H20V220Z",
 16:"M147 110H167L165 142H147Z M221 15H246L257 41L245 46L221 33Z",
 17:"M267 0H306L297 31L282 37Z M390 0H435L414 37L400 31Z",
 18:"M519 0H548L538 51L521 48Z M434 193L452 195L454 233H432Z",
 19:"M582 175L597 165H610L605 176L594 184Z M644 165H658L670 175L659 184Z"
};
// Trace the near and far sleeves on the original 1254px batting plate.
// Their outlines cross the printed chest and cannot follow the torso UVs.
const battingSleeves:Record<number,string>={
 2:"M35 353L84 293L170 373Q197 407 228 413Q281 416 290 459L276 504L255 532L235 517L233 486Q185 461 148 419Q125 438 107 473L47 427Z",
 3:"M320 478L377 386Q419 391 402 451L429 459L428 489Q378 498 352 490Z M470 518L516 466Q523 435 551 433L570 488L535 561Q515 563 470 518Z"
};
function regionMask(ctx:Context,path?:string,scale=1){
 if(!path)return;
 const mask=document.createElement("canvas");
 mask.width=ctx.canvas.width;mask.height=ctx.canvas.height;
 const g=mask.getContext("2d")!;
 g.setTransform(ctx.getTransform());
 g.scale(scale,scale);
 g.fill(new Path2D(path));
 return g.getImageData(0,0,mask.width,mask.height).data;
}

// Filter sharp fabric transitions and the cutout silhouette in premultiplied
// colour, leaving low-contrast folds and the separate face layer untouched.
function smoothKit(block:ImageData){
 const {width:w,height:h,data:d}=block;
 const src=d.slice(),stride=w*4;
 const offsets=[-stride-4,-stride,-stride+4,-4,0,4,stride-4,stride,stride+4];
 const weights=[1,2,1,2,4,2,1,2,1];
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const k=y*stride+4*x;
  let contrast=0;
  for(let c=3;c>=0;c--){
   const i=k+c,v=src[i];
   contrast=Math.max(contrast,Math.abs(v-src[i-4]),Math.abs(v-src[i+4]),Math.abs(v-src[i-stride]),Math.abs(v-src[i+stride]));
   if(!src[k+3] || contrast>=100)break;
  }
  if(contrast<=25)continue;
  let a=0,r=0,g=0,b=0;
  for(let n=0;n<9;n++){
   const i=k+offsets[n],weight=src[i+3]*weights[n];
   a+=weight;r+=src[i]*weight;g+=src[i+1]*weight;b+=src[i+2]*weight;
  }
  const blend=.75*clamp((contrast-25)/75);
  const keep=16*(1-blend)*src[k+3],alpha=keep+blend*a;
  if(!alpha)continue;
  d[k]=(keep*src[k]+blend*r)/alpha;
  d[k+1]=(keep*src[k+1]+blend*g)/alpha;
  d[k+2]=(keep*src[k+2]+blend*b)/alpha;
  d[k+3]=alpha/16;
 }
}

export function kitPaint(ctx:Context,team:FanClub,waist:number,cx:number,unit:number,original=-1,cap=false,skin?:RGB, hairMask?:[number,number,number],fit?:Torso){
 const {width:w,height:h}=ctx.canvas;
 const block=ctx.getImageData(0,0,w,h), d=block.data;
 const pose=fit?.pose??-1;
 let protection=hands[pose+(fit?.rear?10:0)];
 if(fit?.action){
  protection="";
  const boxes=fit.zones??[];
  for(let i=0;i<boxes.length;i+=4)protection+="M"+boxes[i]+" "+boxes[i+1]+"h"+boxes[i+2]+"v"+boxes[i+3]+"h-"+boxes[i+2]+"Z";
 }
 const grille=fit?.metal?regionMask(ctx,fit.metal):undefined;
 const protectedHands=regionMask(ctx,protection);
 const ball=regionMask(ctx,fit?.ballPath);
 const sleeves=fit?.action?regionMask(ctx,fit.armPath):regionMask(ctx,fit?.rear?undefined:battingSleeves[pose],700/1254);
 const [,,legs]=palettes[team];
 const kit=profileKits[team],body=rgb(kit.body.slice(1)),shoulder=rgb(kit.sleeve.slice(1)),gold=rgb(kit.trim.slice(1));
 const sleeve=team==="RCB"?body:shoulder;
 const chest=fit && !fit.rear?chestArt(team,fit.id):null;
 const cos=Math.cos(fit?.angle??0),sin=Math.sin(fit?.angle??0);
 const pink=rgb("ec438d");
 const orange=[255,107,12];
 const back=team==="RR"?pink:body;
 for(let y=0;y<h;y++) for(let x=0;x<w;x++){
  const k=4*(y*w+x);
  if(!d[k+3]) continue;
  const r=d[k],g=d[k+1],b=d[k+2];
  if(ball?.[k+3])continue;
  const strideRed=fit?.paceStride && y>waist-20 && r>g*1.5 && r>b*1.35;
  const red=strideRed || r>g*1.42 && r>b*1.23 && r-g>15 && g<b*1.25+4;
  const neutral=Math.max(r,g,b)-Math.min(r,g,b)<Math.max(16,r*.32) && r<113;
  const trim=r>g*1.08 && g>b*1.55 && r>78;
  const u=(x-cx)/unit,v=(y-waist)/unit;
  const purple=b>g*1.55 && b>r*1.2 && r>g*1.25;
  let colour:RGB, light:number, weight=1;
  if(hairMask && (x-hairMask[0])**2+(y-hairMask[1])**2<hairMask[2]**2 && !purple) continue;
  if(fit?.paceStride && y>waist+unit && neutral && !red)continue;
  const hand=protectedHands?.[k+3] && (!fit?.action || (r>b+7 && r>g && g>b && g>r*.37));
  if(grille?.[k+3] && neutral && !hand)continue;
  if(fit?.action && !strideRed && !hand && !neutral && !(r>g*1.9 && r>b*1.55))continue;
  if(cap && purple) {colour=orange;light=b/155;}
  else if(hand){
   // Leave the white ball and its stitching intact. Fade skin shading
   // through warm midtones instead of switching pigment at a threshold.
   if(!skin || purple)continue;
   weight=clamp((r-b-6)/26)*clamp((r-g)/12);
   colour=skin;light=fit?.paceStride ? Math.pow(r/191,.9) : r/210;
  } else {
   if(purple || (team==="RCB" && (red || !fit || fit.rear || y>waist))) continue;
   if(original===0 && !(y>270 && y<1160 && x>89 && x<562 && (y<665 || x<450 || (x>455 && y<900)))) continue;
   if(original===1 && (y<204 || y>1115 || x<95 || x>504 || (x>331 && y>700 && y<855 && !red))) continue;
   if(red){
    colour=fit?.action || v>-.05 ? legs : shoulder;light=r/197;
   } else if(neutral){
    colour=v>0 && Math.abs(u)<.44?shoulder:sleeve;
    light=Math.pow(Math.max(0,(r+g+b)/3-5)/36,.69);
    weight=clamp((115-r)/36);
   } else if(trim && v<.02 && v> -1.1 && Math.abs(u)<.52) {colour=gold;light=r/212;}
   else continue;
  }
  // Project the portrait textile into shoulder-local coordinates. The
  // upper placket, seams and graphics rotate with the bowler's torso.
  let sample=-1,clothMix=1;
  if(fit && !(fit.action && red) && (neutral || red || trim) && !purple && y<waist && !(skin && colour===skin)){
   const dx=x-fit.x,dy=y-fit.y;
   const across=(dx*cos+dy*sin)/fit.span;
   const down=(dy*cos-dx*sin)/fit.span;
   const col=Math.round(192+across*382);
   // Keep the collar at portrait scale and fit the lower print to the belt.
   const length=(waist-fit.y)/Math.max(.25,cos);
   const bib=fit.span*.26;
   const row=Math.round(down<=.26 ? 354+down*384 :
     454+(down*fit.span-bib)*(jerseyHeight-455)/Math.max(.4*fit.span,length-bib));
   // Curved armholes, with the sleeve inset following the deltoid.
   const armhole=.49-.125*Math.sin(Math.PI*.5*clamp(down*2.3))+.04*clamp(down-.52);
   const backWidth=fit.action && fit.rear ? .66-.1*clamp(down) : .365+.05*Math.sin(Math.PI*clamp((down+.12)*2.1));
   const onShirt=fit.rear
     ? Math.abs(across)<backWidth && down>(fit.action?-.58+.65*across*across:-.14+.46*across*across)
     : Math.abs(across)<armhole && down>-.12;
   if(fit.action && !fit.rear){
    // Feather at the armhole where the camera sees a sleeve crossing
    // the chest. Keep the upper arms in the sleeve colour above it.
    clothMix=clamp((armhole-Math.abs(across))*9)*clamp((down+.12)*12);
   }
   if(onShirt){
    colour=team==="RR" && down>.16?pink:body;

    if(chest && row>=325 && col>=0 && col<384){
     const j=(Math.min(jerseyHeight-1,row)*384+col)*4;
     if(chest[j+3]>130) sample=j;
    }
    if(fit.rear){
      colour=back;
      if(!fit.action)light=.8+.2*Math.min(light,1.25);
    } else if(trim && sample<0) colour=gold;
    if(red && sample<0 && !fit.rear && (down<.21 || Math.abs(across)>.32)) colour=shoulder;
   }
  }
  for(let c=0;c<3;c++){
   const textile=sample>=0 && chest?chest[sample+c]:colour[c];
   const coverage=neutral && !hand?Math.max(1-clothMix,(sleeves?.[k+3]??0)/255):0;
   const pigment=textile+(sleeve[c]-textile)*coverage;
   const lit=pigment*Math.min(1.18,light)+Math.max(0,light-1)*46;
   d[k+c]+=weight*(lit-d[k+c]);
  }
 }
 smoothKit(block);
 ctx.putImageData(block,0,0);
}

// Short handle dimensions in mm. The grip cap is the origin, including
// the portion hidden inside the hands. Axis is a direction, not a length.
// Roll around the handle, in degrees. 0 shows the flat striking surface,
// 90 the edge and 180 the raised spine. Rear poses have separate artwork.
const batRoll:Record<number,number>={0:58,2:-32,3:49,4:-149,10:-128,12:145,13:-128,14:26};
const batSize={handle:298,blade:559,width:108,grip:36};
type BatFit={
 cap:[number,number];axis:[number,number];unitsPerMm:number;
 // Distance from the cap to the blade-side edge of the last glove, in atlas units.
 covered:number;cut:string;roll?:number;
};
export function willow(g:Context,key:number | BatFit){
 const {cap:[x,y],axis:[dx,dy],unitsPerMm,covered}=typeof key==='number'?bats[key]:key;
 const roll=(typeof key==="number"?batRoll[key]:key.roll??0)*Math.PI/180;
 const {handle,blade:bladeLength,width,grip}=batSize;
 g.save();g.translate(x,y);g.rotate(-Math.atan2(dx,dy));
 g.scale(unitsPerMm,unitsPerMm);
 const start=covered/unitsPerMm;
 const radius=grip/2;
 const rubber=g.createLinearGradient(-radius,0,radius,0);
 rubber.addColorStop(0,"#555149");rubber.addColorStop(.38,"#f6f4e8");rubber.addColorStop(1,"#8e877b");
 g.fillStyle=rubber;g.fillRect(-radius,start,grip,handle-start+6);
 g.lineWidth=1.7;g.strokeStyle="#453d3399";
 for(let i=start;i<handle-6;i+=6){
  g.beginPath();g.moveTo(-radius,i);g.lineTo(radius,i+5);g.stroke();
 }
 g.fillStyle="#282934";g.fillRect(-radius,handle-10,grip,7);
 // Map the drawn willow shoulder (17) and toe (142) to the physical blade.
 g.translate(0,handle);
 g.scale(width/24,bladeLength/125);
 g.translate(0,-17);
 // Project the edge thickness and broad surface separately. The handle
 // stays round and the shoulder stays centred on the wrist at every roll.
 const broad=12*Math.abs(Math.cos(roll)),edge=4.1*Math.abs(Math.sin(roll));
 if(roll<0)g.scale(-1,1);
 const left=edge-broad,right=edge+broad,back=-edge-broad;
 const side=g.createLinearGradient(back,0,left+.01,0);
 side.addColorStop(0,"#74502d");side.addColorStop(.28,"#c89460");side.addColorStop(1,"#eac18c");
 g.fillStyle=side;
 g.beginPath();g.moveTo(-3,17);g.quadraticCurveTo(back,22,back,28);
 g.lineTo(back,138);g.quadraticCurveTo(back,141,left+.2,141);
 g.lineTo(left+.2,26);g.lineTo(0,17);g.fill();
 const outline=new Path2D();
 outline.moveTo(-2.8,17);outline.quadraticCurveTo(left,22,left,27);
 outline.lineTo(left,138);outline.quadraticCurveTo(left,142,edge,142);
 outline.quadraticCurveTo(right,142,right,138);outline.lineTo(right,27);
 outline.quadraticCurveTo(right,22,2.8,17);outline.closePath();
 const wood=g.createLinearGradient(left,0,right+.01,0);
 if(Math.cos(roll)<0){
  wood.addColorStop(0,"#b57d49");wood.addColorStop(.46,"#ffe5b9");
  wood.addColorStop(.51,"#fff0d2");wood.addColorStop(.55,"#c1915d");wood.addColorStop(1,"#95613a");
 }else{
  wood.addColorStop(0,"#f9ddb4");wood.addColorStop(.08,"#ffebc5");
  wood.addColorStop(.88,"#e9c893");wood.addColorStop(1,"#b78658");
 }
 g.fillStyle=wood;g.fill(outline);g.clip(outline);
 g.strokeStyle="#955e3142";g.lineWidth=.19;
 for(let j=0;j<14;j++){
  const i=left+broad*(j+.4)/7;
  g.beginPath();g.moveTo(i,17);g.bezierCurveTo(i+.7,48,i-.4,102,i+.4,142);g.stroke();
 }
 g.fillStyle="#ae743f66";g.beginPath();g.moveTo(-2.8,17);
 g.lineTo(edge,55);g.lineTo(2.8,17);g.fill();
 g.restore();
}

// Atlas coordinates are in a 700-unit wide reference frame. Polygon
// boundaries run through the gutters, including around extended arms.
const fronts=[
 [121,218,340,641,135,1.69,-.10], [258,226,343,625,298,1.85,.065],
 [470,228,343,635,463,1.88,.085], [641,228,352,627,616,1.85,.12],
 [88,182,299,548,92,1.98,.05], [263,196,328,612,264,1.89,-.04],
 [444,197,324,622,447,1.83,-.04], [611,193,327,612,610,1.86,0],
];
// Inside edges of the collar and its low point, then the base of the
// skull and portrait scale. Keep these independent of the shirt artwork.
const necklines=[
 [106,211,118,229,136,215,122,212,.216],
 [244,218,257,237,274,222,258,220,.216],
 [455,218,471,243,485,220,470,223,.217],
 [625,218,640,245,658,227,642,224,.217],
 [71,175,89,195,104,175,88,179,.212],
 [247,188,263,208,279,188,263,192,.216],
 [427,189,444,210,461,189,444,193,.222],
 [594,184,611,205,628,184,611,188,.222],
];
const gutters=[
 "M0 0H164V700H0Z","M164 0H352V227H390V293H358V700H164Z",
 "M355 0H548V480H540V700H358V293H391V227H355Z","M548 0H700V700H540V480H548Z",
 "M0 0H145V208L187 290L157 317V700H0Z","M150 0H383L359 124L326 210V406L365 640H150L199 333L150 217Z",
 "M380 0H527V700H370V320L350 165Z","M527 0H700V700H527Z"
];
// Rear atlas landmarks: print centre, waist height, feet, framing centre,
// scale, print width, left/right shoulder seams and waist centre X.
// The shoulder slope and the direction down the spine are independent:
// the raised bowling arm twists the upper back more than the waistband.
const backs=[
 [82,81,118,232,78,4.5,31, 63,68,104,75,82],
 [210,90,120,231,207,4.75,29, 188,92,218,68,225],
 [347,83,118,229,354,4.6,30, 330,65,367,74,338],
 [470,81,118,229,508,4.54,30, 449,75,485,67,482],
 [623,73,115,230,624,4.87,35, 600,67,646,66,623],
 [86,122,178,346,78,3.2,42, 54,128,97,96,102],
 [214,93,149,290,205,3.78,45, 177,91,234,66,220],
 [349,109,170,344,350,3.23,46, 323,99,375,99,348],
 [490,111,172,346,490,3.27,46, 456,109,512,93,492],
 [627,106,169,346,627,3.23,52, 594,96,661,97,627]
];
function backFit(pose:number){
 const [hx,hy,waist,feet,cx,scale,width,lx,ly,rx,ry,waistX]=backs[pose];
 const shoulder=Math.atan2(ry-ly,rx-lx);
 const spine=Math.atan2(hx-waistX,waist-hy);
 const angle=shoulder*.72+spine*.28;
 return [hx,hy,waist,feet,cx,scale,angle,width,spine];
}
const rearCuts=[0,144,266,412,563,700,0,141,263,436,557,700];
// Pose-specific camera scales follow the standing height on each plate.
// The salute and drive preserve the painted grip below the fingers.
const bats:Record<number,BatFit>={
 0:{cap:[83,372],axis:[6,-100],unitsPerMm:.495,covered:132,cut:""},
 2:{cap:[11,199],axis:[23,-100],unitsPerMm:.262,covered:65,cut:"M8 0H80V116L33 139L16 131Z"},
 3:{cap:[227,280],axis:[100,-13],unitsPerMm:.274,covered:64,cut:"M294 265L389 246V281L294 281Z"},
 4:{cap:[384,390],axis:[1,100],unitsPerMm:.268,covered:35,cut:"M366 430H401V580H366Z"},
 10:{cap:[31,70],axis:[19,-100],unitsPerMm:.111,covered:30,cut:"M26 34L29 -1H60L44 44L32 38Z"},
 12:{cap:[322,49],axis:[100,-72],unitsPerMm:.104,covered:26,cut:"M341 30L383 0H403V21L348 37L345 36Z"},
 13:{cap:[481,60.3],axis:[100,9],unitsPerMm:.106,covered:22,cut:"M503 55H556V76H503Z"},
 14:{cap:[649,129],axis:[16,100],unitsPerMm:.1,covered:17,cut:"M644 149L660 145L680 223H652Z"}
};
const assets=new Map<number,Promise<HTMLImageElement>>();
export function sheet(id:number){
 let promise=assets.get(id);
 if(!promise){
  const img=new Image();
  img.src="/images/regen-faces/"+(id?"studio-"+id:"rcb-studio")+".png";
  promise=img.decode().then(()=>img).catch(e=>{assets.delete(id);throw e;});
  assets.set(id,promise);
 }
 return promise;
}
export function drawBody(ctx:Context,img:HTMLImageElement,pose:number,opts:StudioOptions,portrait:HTMLCanvasElement){
 const rear=!!opts.rear,team=opts.kit??"RCB",key=pose+(rear?10:0);
 const [hx,hy,waist,feet,cx,scale,angle,width,spine]=rear?backFit(pose):fronts[pose-2];
 const floor=pose===6?1080:1170;
 const layer=document.createElement("canvas"); layer.width=625;layer.height=1254;
 const g=layer.getContext("2d")!;
 const X=(x:number)=>312+(x-cx)*scale,Y=(y:number)=>floor+(y-feet)*scale;
 g.setTransform(scale,0,0,scale,X(0),Y(0));
 g.save();
 const index=pose+(pose>=5?1:0);
 if(rear){g.beginPath();g.rect(rearCuts[index],0,rearCuts[index+1]-rearCuts[index],700);g.clip();}
 else g.clip(new Path2D(gutters[pose-2]));
 g.drawImage(img,0,0,700,700*img.height/img.width);
 g.restore();
 // Remove detached fragments in atlas gutters, preserving only the
 // component connected to the middle of the player's shirt.
 const pixels=g.getImageData(0,0,625,1254);
 const alpha=pixels.data;
 const seen=new Uint8Array(625*1254);
 const queue=new Int32Array(seen.length);
 let end=1;
 queue[0]=Math.round(Y((hy+waist)/2))*625+Math.round(X((hx+cx)/2));
 seen[queue[0]]=1;
 function visit(i:number){
   if(!seen[i] && alpha[i*4+3]>18){seen[i]=1;queue[end++]=i;}
 }
 for(let n=0;n<end;n++){
   const i=queue[n];
   if(i%625) visit(i-1);
   if(i%625<624) visit(i+1);
   visit(i-625);visit(i+625);
 }
 if(end>10000){
   for(let i=0;i<seen.length;i++) if(!seen[i]) alpha[4*i+3]=0;
   g.putImageData(pixels,0,0);
 }
 const bat=bats[key];
 if(bat){g.globalCompositeOperation="destination-out";g.fill(new Path2D(bat.cut));g.globalCompositeOperation="source-over";}
 if(key===3){
  // The original blade hid part of the far forearm behind the grip.
  g.save();
  g.globalCompositeOperation="destination-over";
  const fold=g.createLinearGradient(294,261,304,286);
  fold.addColorStop(0,"#26262c");fold.addColorStop(.48,"#121217");fold.addColorStop(1,"#23232a");
  g.fillStyle=fold;
  g.fill(new Path2D("M290 260L312 259Q312 277 307 286H290Z"));
  g.restore();
 }
 const sample=portrait.getContext("2d")!.getImageData(187,177,8,8).data;
 const skin=[0,1,2].map(c=>{let s=0;for(let i=c;i<sample.length;i+=4)s+=sample[i];return s/64;});
 kitPaint(g,team,Y(waist),X(cx),scale*(rear?width*1.27:102),-1,pose===9 && opts.orange,skin,
   rear && ![0,2,3].includes(pose)?[X([0,195,0,0,627,64,200,349,485,627][pose]),Y([0,64,0,0,54,94,54,70,73,66][pose]),scale*(pose<5?14:23)]:undefined,
   {x:X(hx),y:Y(hy),angle:rear?angle:[0,0,.19,.02,.05,.19,.11,0,.06,0][pose],span:scale*(rear?width*1.5:91),id:opts.playerId,rear,pose});
 if(bat)willow(g,key);
 if(key===13){
  // The handle is visible through the small opening between the thumbs.
  g.save();
  g.beginPath();g.ellipse(494.4,61.5,2.1,1.55,.1,0,2*Math.PI);g.clip();
  g.translate(494.4,61.5);g.rotate(.11);
  g.fillStyle="#aba79e";g.fillRect(-3,-2,6,4);
  g.fillStyle="#625e58";
  for(let x=-2;x<=2;x+=.65)g.fillRect(x,-2,.2,4);
  g.restore();
 }
 if(rear){
  // Follow the spine to the number, easing the shoulder tilt towards
  // the waist. Mirror only the lettering within this local frame.
  const printLine=(text:string,offset:number,size:number,limit:number)=>{
   const slope=angle+(spine-angle)*offset/(waist-hy);
   g.save();
   g.transform(Math.cos(slope),Math.sin(slope),-Math.sin(spine),Math.cos(spine),
     hx-offset*Math.sin(spine),hy+offset*Math.cos(spine));
   if(opts.left && pose!==9)g.scale(-1,1);
   g.font="900 "+size+"px Arial";
   g.fillText(text,0,0,limit);
   g.restore();
  };
  g.save();
  g.textAlign="center";g.textBaseline="middle";
  g.shadowColor="#090c16";g.shadowBlur=4;
  g.fillStyle=team==="CSK"?"#123377":team==="SRH"||team==="RR"?"#0e1732":team==="KKR"||team==="RCB"?"#ffda84":"#ffffff";
  printLine((opts.name??"").trim().split(/\s+/).pop()!.toUpperCase(),0,width*.185,width);
  printLine(opts.number??"",width*.44,width*.70,width*.91);
  g.restore();
 }
 ctx.drawImage(layer,0,0);
 if(rear)return;
 const [lx,ly,vx,vy,rx,ry,px,py,size]=necklines[pose-2];
 const l=[X(lx),Y(ly)],r=[X(rx),Y(ry)];
 const opening=`M${l} Q${X(lx)} ${Y((ly+vy)/2)} ${X(vx)} ${Y(vy)} Q${X(rx)} ${Y((ry+vy)/2)} ${r}`;
 return {x:X(px),y:Y(py),scale:scale*size,angle,opening,
   frontNeck:` L${X(px+13)} ${Y(py-24)} H${X(px-13)}Z`,l,r};
}
export function helmet(g:Context,team:FanClub,view:number){
 const profile=Math.abs(view)===90, angled=!!view;
 const colour=team==="RCB"?"#bc9139":profileKits[team].body;
 const centre=profile?183:192;
 g.save();
 const paint=g.createRadialGradient(centre-53,48,2,centre,116,150);
 paint.addColorStop(0,"#a8b8cf");paint.addColorStop(.36,colour);paint.addColorStop(1,"#101524");
 g.fillStyle=paint;
 g.beginPath();g.ellipse(centre,119,127,112,0,Math.PI,Math.PI*2);g.fill();
 const peak=profile?23:angled?42:64;
 g.fillStyle=colour;g.strokeStyle="#121722";g.lineWidth=4;
 const rim=new Path2D("M"+(centre-126)+" 113 Q"+peak+" 120 "+peak+" 132 Q130 120 316 131 L310 112Z");
 g.fill(rim);g.stroke(rim);
 g.fillStyle=team==="CSK"?"#172550":"#"+colours[team][3];g.fillRect(centre-110,111,219,4);
 const ear=profile?240:286;
 for(const x of angled?[ear]:[91,293]){
  g.fillStyle=paint;g.beginPath();g.roundRect(x-24,111,48,90,14);g.fill();g.stroke();
  g.fillStyle="#151925";
  for(const y of [133,145,157]){
    g.beginPath();g.roundRect(x-10,y,20,6,3);g.fill();
  }
  g.fillStyle="#b7bdc5";g.beginPath();g.arc(x,179,5,0,Math.PI*2);g.fill();
 }
 g.strokeStyle="#242931";g.lineWidth=5;g.lineCap="round";
 for(const y of [181,212,264]){
  g.beginPath();g.moveTo(angled?peak+16:89,y-9);g.quadraticCurveTo(163,y+18,ear,y-10);g.stroke();
  g.save();g.strokeStyle="#adb3bc";g.lineWidth=1.6;g.stroke();g.restore();
 }
 for(const x of [angled?peak+16:89,ear]){
  g.beginPath();g.moveTo(x,166);g.lineTo(x,255);g.stroke();
 }
 g.restore();
}

// Fit the award cap to the local head view before composing the portrait.
export function awardCap(g:Context,view:number,orange:boolean){
 const profile=Math.abs(view)===90;
 const [light,mid,dark,edge]=orange?["#ff9f43","#eb6211","#a93408","#52200f"]:["#a26adc","#7430b7","#401871","#1c112e"];
 g.save();
 // The face is still in its left-facing local coordinates. The entire
 // head is mirrored later, keeping the bill aligned with the nose.
 const crown=new Path2D(profile
  ?"M65 102 Q65 54 91 37 C117 16 165 8 200 10 C280 14 331 56 330 134 Q266 116 225 116 Q131 94 65 102Z"
  :"M65 102 Q65 54 91 37 C117 16 165 8 200 10 C274 14 318 51 318 128 Q275 115 242 117 Q131 94 65 102Z");
 const cloth=g.createRadialGradient(134,24,6,180,6,155);
 cloth.addColorStop(0,light);cloth.addColorStop(.5,mid);cloth.addColorStop(.91,dark);cloth.addColorStop(1,edge);
 // Trim hair above the band only. Leave the temples visible.
 g.save();g.globalCompositeOperation="destination-out";
 g.fill(new Path2D("M0 0H384V194H342Q319 159 316 123L273 109L60 93H0Z"));g.restore();
 g.fillStyle=cloth;g.fill(crown);
 g.save();g.clip(crown);
 const panel=profile?145:197;
 for(const path of ["M193 11 Q"+panel+" 27 "+panel+" 114","M193 11 Q270 42 272 125","M193 11 Q93 25 88 106","M60 96 Q165 87 325 122"]){
  g.lineWidth=2;g.strokeStyle="#170d3155";g.stroke(new Path2D(path));
  g.save();g.translate(2,0);g.lineWidth=1;g.strokeStyle="#ffefe847";g.setLineDash([2,2]);g.stroke(new Path2D(path));g.restore();
 }
 for(const [x,y] of [[panel+36,57],[285,77],[108,52]]){
  g.beginPath();g.arc(x,y,3,0,Math.PI*2);g.fillStyle=edge;g.fill();g.strokeStyle=mid;g.stroke();
 }
 for(let y=11;y<130;y+=2){
  g.fillStyle=y%4===1?"#ffffff0b":"#1007230e";g.fillRect(54,y,270,1);
 }
 g.restore();
 g.fillStyle=mid;g.beginPath();g.ellipse(193,11,9,4,0,0,Math.PI*2);g.fill();
 g.save();g.globalCompositeOperation="source-atop";
 const shade=g.createLinearGradient(0,101,0,158);
 shade.addColorStop(0,"#170d24c4");shade.addColorStop(1,"#180d1f00");
 g.fillStyle=shade;g.fill(new Path2D("M53 101H241L213 159H55Z"));g.restore();
 const bill=new Path2D(profile?"M160 104 Q107 90 66 97 Q-5 108 7 117 Q60 130 160 104Z":"M230 114 Q145 89 68 97 C33 103 5 114 10 121 Q18 128 65 120 Q130 112 159 124 Q196 128 230 114Z");
 g.save();g.translate(0,5);g.fillStyle=edge;g.fill(bill);g.restore();
 const peak=g.createLinearGradient(0,95,0,126);
 peak.addColorStop(0,dark);peak.addColorStop(.55,mid);peak.addColorStop(1,light);
 g.fillStyle=peak;g.fill(bill);g.strokeStyle=dark;g.lineWidth=1.2;g.stroke(bill);
 g.restore();
}

// Blue is the material key on the striker plate. Keep the face, white
// gloves, shoes, grille and willow intact when switching opponents.
const strikers=new Map<FanClub,HTMLCanvasElement>();
export function oppositionBatter(image:HTMLImageElement,team:FanClub){
 const cached=strikers.get(team);
 if(cached)return cached;
 const c=document.createElement("canvas");
 c.width=720;c.height=1080;
 const g=c.getContext("2d")!;
 g.drawImage(image,0,0,c.width,c.height);
 g.scale(2,2);
 const pixels=g.getImageData(0,0,c.width,c.height),d=pixels.data;
 const [,,legs,trim]=palettes[team];
 const shirt=rgb(profileKits[team].body.slice(1));
 const textile=chestArt(team);
 const sleeve=rgb(profileKits[team].sleeve.slice(1));
 const armMask=new Path2D("M94 123 L124 115 L147 167 L151 289 L124 303Z M237 117 L278 138 L222 225 L175 299 L151 285 L205 187Z");
 const shoulder=new Path2D("M93 128 Q103 95 166 81 L160 96 Q125 102 93 128Z M215 91 Q265 105 271 145 Q256 124 215 104Z");
 for(let i=0;i<d.length;i+=4){
  const r=d[i],green=d[i+1],b=d[i+2];
  const chroma=b-Math.max(r,green);
  if(!d[i+3] || chroma<10)continue;
  const x=i/4%c.width,y=Math.floor(i/4/c.width);
  const arm=g.isPointInPath(armMask,x,y);
  const colour=y<156?(team==="RCB"||team==="KKR"?trim:shirt)
    :g.isPointInPath(shoulder,x,y)?(team==="RCB"?sleeve:trim)
    :arm?(team==="RCB"?shirt:sleeve):y>474?legs:shirt;
  // The supporting batter uses a separate 2x plate with crossed arms.
  const col=Math.round(192+(x-370+(y-182)*.13)*1.18);
  const row=Math.round(350+(y-182)*1.64);
  const sample=colour===shirt && !arm && col>=0 && col<384 && row>=325 && row<jerseyHeight
    ? (row*384+col)*4 : -1;
  const t=clamp((chroma-10)/36);
  const brightness=(b*.72+green*.28)/137;
  for(let k=0;k<3;k++){
   const pigment=sample>=0 && textile[sample+3]>130?textile[sample+k]:colour[k];
   const target=pigment*Math.min(1.14,brightness)+Math.max(0,brightness-1)*88;
   d[i+k]+=t*(target-d[i+k]);
  }
 }
 g.putImageData(pixels,0,0);strikers.set(team,c);
 return c;
}
