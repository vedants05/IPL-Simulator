import {kitPaint, type StudioOptions} from "./studioKit";
import {HAIR_COLOURS,type FaceRecipe} from "./regenFace";
import {wicket} from "./studioGround";

// Each cutout has its own camera and landmarks. Each collar is
// registered separately. Leave headroom above the crop for the live portrait.
export const pacePhotos = ["Pace · Airborne gather", "Pace · Split stride"] as const;

// The supplied stride plates are RGB on black. Key only background
// connected to the frame, before interpolation or applying the team dye.
const strideLayers=new WeakMap<HTMLImageElement, HTMLCanvasElement>();
function strideLayer(image:HTMLImageElement){
 const cached=strideLayers.get(image);
 if(cached)return cached;
 const canvas=document.createElement("canvas");
 const w=canvas.width=image.naturalWidth,h=canvas.height=image.naturalHeight;
 const g=canvas.getContext("2d")!;
 g.drawImage(image,0,0);
 const pixels=g.getImageData(0,0,w,h),d=pixels.data;
 const queue=new Uint32Array(w*h);
 let count=0;
 function visit(i:number){
   const k=i*4;
   if(d[k+3] && Math.max(d[k],d[k+1],d[k+2])<7){
     d[k+3]=0;
     queue[count++]=i;
   }
 }
 visit(0);
 for(let j=0;j<count;j++){
   const i=queue[j];
   if(i%w)visit(i-1);
   if(i%w<w-1)visit(i+1);
   if(i>=w)visit(i-w);
   if(i<w*(h-1))visit(i+w);
 }
 // Discard isolated compression specks before closing gaps.
 const raw=d.slice();
 for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
   const k=4*(y*w+x);
   if(!raw[k+3])continue;
   let covered=0;
   for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
     if(raw[k+4*(j*w+i)+3])covered++;
   }
   if(covered<10)d[k+3]=0;
 }
 // Bridge dark folds connected to the outside by a narrow gap.
 const edge=d.slice();
 for(let y=6;y<h-6;y++)for(let x=6;x<w-6;x++){
   const k=4*(y*w+x);
   if(!edge[k+3]){
     for(const step of [4,4*w,4*w+4,4*w-4]){
       if(edge[k+3-5*step] && edge[k+3+5*step] && edge[k+3-6*step] && edge[k+3+6*step]){
         d[k+3]=255;
         break;
       }
     }
   }
 }
 // Remove the black fringe from antialiased edges of the RGB source.
 const mask=d.slice();
 const stride=4*w;
 for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
   const k=4*(y*w+x);
   if(!mask[k+3])continue;
   let peak=0;
   for(const step of [-4,4,-stride,stride,-stride+4,-stride-4,stride+4,stride-4]){
     if(mask[k+3-step] && mask[k+3-2*step])continue;
     peak=Math.max(peak,mask[k+2*step],mask[k+2*step+1],mask[k+2*step+2]);
   }
   const value=Math.max(d[k],d[k+1],d[k+2]);
   if(peak<=value || peak<20)continue;
   const opacity=Math.max(.01,value/peak);
   d[k+3]=255*opacity;
   for(let channel=0;channel<3;channel++)d[k+channel]/=opacity;
 }
 g.putImageData(pixels,0,0);
 strideLayers.set(image,canvas);
 return canvas;
}

export function paceBody(ctx:CanvasRenderingContext2D,atlas:HTMLImageElement,wide:boolean,
 options:StudioOptions,face:FaceRecipe,portrait:HTMLCanvasElement,rearHeads?:HTMLImageElement){
 const rear=!!options.rear,team=options.kit??"RCB";
 const layer=document.createElement("canvas");
 layer.width=ctx.canvas.width;layer.height=ctx.canvas.height;
 const g=layer.getContext("2d")!;
 const x=rear?(wide?486:272):(wide?568:303);
 const y=rear?(wide?112:155):(wide?110:151);
 const scale=wide ? (rear ? .624 : .635) : rear ? 1 : .425;
 const ax=rear?(wide?750:248):(wide?825:585);
 const ay=rear?(wide?80:670):(wide?90:140);
 const dx=x-ax*scale,dy=y-ay*scale;
 const X=(u:number)=>dx+u*scale,Y=(v:number)=>dy+v*scale;
 g.setTransform(scale,0,0,scale,dx,dy);
 if(rear && !wide)g.drawImage(atlas,0,646,453,608,0,646,453,608);
 else if(wide)g.drawImage(strideLayer(atlas),0,0,1536,1024);
 else g.drawImage(atlas,0,0);
 const skin=Array.from(portrait.getContext("2d")!.getImageData(192,180,1,1).data.slice(0,3));
 const angle=rear?(wide?-.065:.095):(wide?.12:-.035);
 const waist=Y(rear?(wide?420:884):wide?443:646);
 const zones=rear?(wide?[300,217,309,267,927,90,449,213]:[280,648,147,181])
   :wide?[160,144,460,156,947,226,295,230]:[127,42,541,342];
 kitPaint(g,team,waist,x,210,-1,false,skin,undefined,{
   action:true,paceStride:wide,zones,angle,span:rear?(wide?145:125):wide?245:203,x,y:rear?y+70:y-14,id:options.playerId,rear,
   // Follow the exposed leather between the fingers so the seam stays
   // white when a player with a different skin tone is selected.
   ballPath:!wide?undefined:rear
     ?"M1265 122C1274 93 1323 101 1321 141Q1312 137 1304 147L1274 156Q1262 151 1265 122Z"
     :"M183 211C175 163 224 144 246 175Q238 180 253 203L251 213Q244 204 231 226L224 229Q227 200 210 214L208 229Q192 223 183 211Z",
   armPath:rear?undefined:wide?"M681 105Q726 161 667 240L574 188Z M919 116L1038 227L963 280Q943 183 919 116Z"
     :"M550 226Q672 220 642 337L751 319L766 154L659 123Z"
 });
 g.resetTransform();
 if(rear && rearHeads){
   const u=rearHeads.width/600;
   g.save();g.translate(x,y);g.rotate(angle);
   // Blend the nape into the shirt opening and tint the rear hair asset
   // from the same recipe as the face. Preserve the source hair highlights.
   const head=document.createElement("canvas");
   head.width=98;head.height=104;
   const h=head.getContext("2d")!;
   h.drawImage(rearHeads,279*u,6*u,40*u,41*u,0,0,98,104);
   const pixels=h.getImageData(0,0,98,104),d=pixels.data;
   const hair=HAIR_COLOURS[face.hairColour]??HAIR_COLOURS[0];
   const tint=[1,3,5].map(i=>parseInt(hair.slice(i,i+2),16));
   for(let i=0;i<d.length;i+=4){
     if(!d[i+3])continue;
     const exposed=d[i]>d[i+2]+18 && d[i]>d[i+1]+10;
     const brightness=d[i]/200;
     for(let k=0;k<3;k++)d[i+k]=exposed?skin[k]*brightness:tint[k]*.82+(d[i+k]-32)*.86;
   }
   h.putImageData(pixels,0,0);
   const neck=g.createLinearGradient(0,-25,0,8);
   neck.addColorStop(0,"rgb("+skin.map(v=>v*.55).join(",")+")");
   neck.addColorStop(1,"rgb("+skin.map(v=>v*.86).join(",")+")");
   g.fillStyle=neck;
   g.fill(new Path2D("M-28 -30H28L30 0Q0 12 -30 0Z"));
   g.drawImage(head,-49,-103);
   if(options.left)g.scale(-1,1);
   g.textAlign="center";g.fillStyle=["SRH","RR","CSK"].includes(team)?"#11182c":"white";
   g.font="bold 22px Arial";g.fillText((options.name??"").trim().split(/\s+/).pop()!.toUpperCase(),0,62,119);
   g.font="900 81px Arial";g.fillText(options.number??"",0,137,112);
   g.restore();
 }
 ctx.drawImage(layer,0,0);
 const l=wide?[X(780),Y(93)]:[X(525),Y(151)];
 const r=wide?[X(870),Y(91)]:[X(648),Y(122)];
 const opening=wide?`M${l} Q${X(787)} ${Y(115)} ${X(838)} ${Y(146)} Q${X(873)} ${Y(118)} ${r}`
   :`M${l} Q${X(521)} ${Y(175)} ${X(542)} ${Y(203)} L${r}`;
 return {x,y,l,r,opening,frontNeck:"Z",angle:wide?-.36:.18,scale:wide?.35:.4};
}

export function paceFrame(actor:HTMLCanvasElement,ground:HTMLImageElement,wide:boolean,flip:boolean,rear:boolean){
 const c=document.createElement("canvas");
 c.width=actor.width;c.height=actor.height;
 const g=c.getContext("2d")!;
 g.imageSmoothingQuality="high";
 const h=wide?625:605,w=h*c.width/c.height;
 g.drawImage(ground,(ground.width-w)/2,wide?628:0,w,h,0,0,c.width,c.height);
 g.save();
 if(flip){g.translate(c.width,0);g.scale(-1,1);}
 const base=c.height-(wide?39:12);
 wicket(g,wide && rear?590:470,base,wide?257:272,0,wide);
 const shadow=g.createRadialGradient(0,0,0,0,0,1);
 shadow.addColorStop(0,"#26190070");shadow.addColorStop(1,"#26190000");
 if(wide){
   for(const foot of [rear?224:244,rear?793:814]){
    g.save();g.translate(foot,base-1);g.scale(rear?96:58,8);
    g.fillStyle=shadow;g.fillRect(-1,-1,2,2);g.restore();
   }
 }
 g.translate(wide?530:276,base-2);g.scale(wide?407:153,wide?11:8);
 g.fillStyle=shadow;g.fillRect(-1,-1,2,2);
 g.restore();
 g.drawImage(actor,0,0);
 return c;
}
