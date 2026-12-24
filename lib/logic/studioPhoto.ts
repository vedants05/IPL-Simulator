import {pacePhotos,paceBody,paceFrame} from "./studioPace";
import { groundSheet, matchPhoto, isolateDelivery, portraitGround, usesStand as frameUsesStand } from "./studioGround";
import {actions,actionBody} from "./studioActions";
import { awardCap,drawBody, helmet, kitPaint, sheet, willow, type StudioOptions } from "./studioKit";
import { paintedView, type HeadView } from "./studioHead";
import { composeFace } from "./faceCompositor";
import type { FaceRecipe } from "./regenFace";

const features=[
 ["Sold at auction","Auction",24],["Signing announcement","Auction",23],
 ["Cap winner","Awards",9],["Cap interview","Awards",9],
 ["Bowling grip","Spin",31],["Waiting at the mark","Bowling",27],
 ["Dismissal reaction","Batting",4],["Walking to the crease","Batting",35],
 ["Acknowledging the stand","Awards",8],
] as const;
export const studioPoses = ["Century salute", "Fast delivery","Lofted drive","Pull shot","Walking off","Spin delivery","Wicket celebration","Five-wicket haul","Cap presentation",...actions.map(a=>a[1]),...features.map(a=>a[0]),...pacePhotos] as const;

// Coordinates refer to the two 627 x 1254 panels in rcb-studio.png.
// Each neckline follows the inside of the gold piping. The upper edge
// sits behind the jaw, with the neck leaning independently of the face.
export const studioAngles:HeadView[] = [-38,38,-38,38,-38,-38,38,38,-38,...actions.map(a=>a[3]),38,-38,-38,38,-38,-38,38,-38,38,-38,90];
export const studioGroups=["Batting","Bowling","Batting","Batting","Batting","Bowling","Bowling","Awards","Awards",...actions.map(a=>a[2]),...features.map(a=>a[1]),...pacePhotos.map(()=>"Pace")];
const poses = [
  {
    opening: "M333 390 Q336 409 363 435 Q394 417 398 397",
    frontNeck: " C392 391 398 365 398 349 L337 344 Q345 381 333 390Z",
    x: 369, y: 398, angle: -.035, scale: .42,
  },
  {
    opening: "M416 395 Q414 410 423 448 Q459 446 470 432",
    frontNeck: " C471 422 484 406 486 380 L439 360 Q426 390 416 395Z",
    x: 449, y: 420, angle: .23, scale: .422,
  },
];

function portraitPixels(source: HTMLCanvasElement) {
  const pixels = source.getContext("2d")!.getImageData(0,0,source.width,source.height);
  const { data, width } = pixels;
  // Only remove the contiguous neutral studio backdrop. Keep grey eyes,
  // highlights and hair surrounded by foreground pixels.
  const seen = new Uint8Array(width * width);
  const queue = [0];
  while (queue.length) {
    const n = queue.pop()!;
    if (seen[n]) continue;
    seen[n] = 1;
    const k = n * 4;
    const r = data[k], g = data[k+1], b = data[k+2];
    const distance = Math.max(Math.abs(r-128),Math.abs(g-128),Math.abs(b-128),2*(Math.max(r,g,b)-Math.min(r,g,b)));
    if (distance > 47) continue;
    data[k+3] = Math.max(0, (distance-14)*7.7);
    if (distance > 28) continue;
    if (n % width) queue.push(n-1);
    if (n % width < width-1) queue.push(n+1);
    if (n >= width) queue.push(n-width);
    if (n < seen.length-width) queue.push(n+width);
  }
  // Feather only the outside of the jaw where the old shirt meets the neck.
  // The original shirt begins near row 296. Keep it outside the matte.
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const k = (y * width + x) * 4;
      if (!data[k+3]) continue;

      // Floodlighting from upper left and cooler fill on the shadow side.
      const exposure = 1.23 - .28*x/width - .16*y/width;
      data[k] *= exposure*1.025;
      data[k+1] *= exposure;
      data[k+2] = data[k+2]*exposure + 3;
    }
  }
  return pixels;
}

function matchHands(ctx: CanvasRenderingContext2D, face: HTMLCanvasElement) {
  const skin = face.getContext("2d")!.getImageData(188, 179, 8, 8).data;
  const rgb = [0,1,2].map(c => {
    let total = 0;
    for (let i=c;i<skin.length;i+=4) total += skin[i];
    return total/64;
  });
  for (const [x,y,w,h] of [[267,94,59,118],[334,706,71,142]]) {
    const block = ctx.getImageData(x,y,w,h);
    const d = block.data;
    for (let i=0;i<d.length;i+=4) {
      if (d[i+1] < d[i+2]+4 || d[i+1] < d[i]*.4) continue;
      const weight = Math.min(1,Math.max(0,(d[i]-d[i+2]-9)/25));
      if (y === 94 && d[i]-d[i+1] < 26) continue;
      const shade = d[i]/221;
      for (let c=0;c<3;c++) d[i+c] += weight*(rgb[c]*shade-d[i+c]);
    }
    ctx.putImageData(block,x,y);
  }
}

export const fanColours = {
  RCB: ["#f72d41","#23202b"], MI: ["#007bff","#ffca54"],
  CSK: ["#ffdf21","#ffd300"], KKR: ["#8148bd","#ffc364"],
  SRH: ["#ff6716","#ff932f"], RR: ["#ff52aa","#324bdb"],
  DC: ["#2856e7","#eb3445"], PBKS: ["#ef1730","#faf5ef"],
  GT: ["#132d50","#53d9ed"], LSG: ["#f33432","#1857d9"],
} as const;
export type FanClub = keyof typeof fanColours;

function cropPhoto(source:HTMLCanvasElement,x:number,y:number,w:number,h:number){
 const result=document.createElement("canvas");
 result.width=625;result.height=Math.round(625*h/w);
 const g=result.getContext("2d")!;
 g.imageSmoothingQuality="high";
 g.drawImage(source,x,y,w,h,0,0,result.width,result.height);
 return result;
}
function poster(photo:HTMLCanvasElement,opts:StudioOptions,kind:number){
 const team=opts.kit??"RCB",award=kind===2;
 const accent=award?(opts.orange?"#ff8016":"#9849ea"):fanColours[team][0];
 const c=document.createElement("canvas");c.width=800;c.height=1000;
 const g=c.getContext("2d")!;
 const bg=g.createLinearGradient(0,0,760,870);
 bg.addColorStop(0,accent);bg.addColorStop(1,"#0a1022");g.fillStyle=bg;g.fillRect(0,0,800,1000);
 g.save();
 const inset=kind===0?34:0;
 g.beginPath();g.roundRect(inset,inset,800-inset*2,759-inset,kind===0?26:0);g.clip();
 const w=kind===0?456:kind===1?625:600,h=w*759/800;
 g.drawImage(photo,(625-w)/2,award?(opts.rear?144:290):0,w,h,0,0,800,759);
 const fade=g.createLinearGradient(0,470,0,759);
 fade.addColorStop(0,"#070d1c00");fade.addColorStop(1,"#070d1c");g.fillStyle=fade;g.fillRect(0,470,800,289);g.restore();
 const label=(str:string,x:number,y:number,size:number,max:number,color="#fff")=>{
  g.fillStyle=color;g.font="900 "+size+"px Arial";g.fillText(str.toUpperCase(),x,y,max);
 };
 g.fillStyle="#070d1c";g.fillRect(0,758,800,242);
 g.fillStyle=accent;g.fillRect(48,746,700,6);
 label(award?(opts.orange?"Orange cap":"Purple cap"):kind===0?"IPL   /   Player auction":"IPL   /   New signing",50,653,27,690,"#f8d69d");
 label(opts.name??"Player",46,725,66,702);
 label(team,46,897,106,255);
 label(award?"Winner":kind===0?"Sold":"Signed",50,952,27,240,"#f8d69d");
 g.textAlign="right";
 label(award?(opts.stat||""):(opts.price?"\u20b9"+opts.price:""),744,897,99,400);
 if (!award || opts.stat) label(award?(opts.orange?"Runs":"Wickets"):"Crore",744,952,27,300,"#f8d69d");
 return c;
}

// Retain only the current subject while the user adjusts the angle.
let lastSubject: {key: string; portrait: Promise<HTMLCanvasElement>} | undefined;

// Keep the artwork and feature source indices stable after retiring slot 7.
const frameId=(index:number)=>index<7?index:index+1;
export const usesStand=(index:number)=>index<studioPoses.length-pacePhotos.length && frameUsesStand(frameId(index));
export async function studioPhoto(index: number, face: FaceRecipe, age: number, id?: string, fans: FanClub = "RCB", degrees?: HeadView, options:StudioOptions={},detail=false):Promise<HTMLCanvasElement> {
  const pose=frameId(index);
  const kind=pose-10-actions.length;
  const pace=kind>=features.length, stride=kind===features.length+1;
  if(kind>=0 && !pace){
    const source=features[kind][2];
    const src=await studioPhoto(source<7?source:source-1,face,age,id,fans,degrees||studioAngles[index],
      {...options,wearCap:(kind===3 || kind===2) && !options.rear},true);
    if(kind<3)return poster(src,options,kind);
    if(kind===3)return options.rear?cropPhoto(src,94,187,437,460):cropPhoto(src,0,298,625,807);
    if(kind===4)return cropPhoto(src,62,37,501,497);
    if(kind===5)return cropPhoto(src,74,25,477,670);
    if(kind===6)return cropPhoto(src,126,179,373,441);
    if(kind===7)return cropPhoto(src,40,0,545,769);
    return cropPhoto(src,65,0,495,647);
  }
  const team=options.kit??"RCB";
  const rear=!!options.rear, extra=rear||pose>=2;
  const actionIndex=pose-10;
  const action=actions[actionIndex];
  const flip=options.left && pose!==9;
  const key = JSON.stringify([face, age, id]);
  if (lastSubject?.key !== key) {
    lastSubject = { key, portrait: composeFace(face, age, id) };
  }
  const wide=!detail && pose!==9 && (pose!==0 || rear);
  const bodySheet=pace?(stride?(rear?37:35):rear?33:36):action
    ? rear && pose===10 ? 29 : action[0]===25 ? 25 : rear && action[2]==="Wicketkeeping" && pose<=15 ? 10 : action[0]+(rear?(action[0]>=15?1:5):0)
    : rear?(pose<5?3:4):(pose<6?1:2);
  const [portrait,kit,ground,atlas,stadium,support,rearHeads,gloves] = await Promise.all([
    lastSubject.portrait,extra?null:sheet(0),pace?sheet(34):wide?sheet(groundSheet(pose)):null,extra?sheet(bodySheet):null,
    !wide || frameUsesStand(pose)?sheet(23):null,
    pose===10?sheet(27):[1,5,29,30,31,32,33,47,48].includes(pose)?sheet(30):null,
    rear && (pace || bodySheet===25)?sheet(10):undefined,
    pose===49 && !rear?sheet(1):undefined
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = pace?(stride?1060:570):625;
  canvas.height = pace?(stride?730:840):1254;
  const ctx = canvas.getContext("2d")!;
  if(flip){ctx.translate(canvas.width,0);ctx.scale(-1,1);}
  let fit;
  if(pace){
    fit=paceBody(ctx,atlas!,stride,{...options,playerId:id},face,portrait,rearHeads);
  }else if(atlas){
    if(!wide)portraitGround(ctx,stadium!,pose,fanColours[fans]);
    fit=action?actionBody(ctx,atlas,actionIndex,{...options,playerId:id},portrait,rearHeads,gloves):drawBody(ctx,atlas,pose,{...options,playerId:id},portrait);
  }else{
    ctx.drawImage(kit!,pose*627+1,0,625,1254,0,0,625,1254);
    if(pose) matchHands(ctx,portrait);
    if(!pose){
      ctx.drawImage(kit!,132,0,53,237,57,0,53,237);

    }
    {
      // Restrict the club dye to fabric. The original two plates also
      // contain grass, stumps, hands, a painted shadow and the crowd.
      const layer=document.createElement("canvas");
      layer.width=625;layer.height=1254;
      const dye=layer.getContext("2d")!;
      if(flip){dye.translate(625,0);dye.scale(-1,1);}
      dye.drawImage(canvas,0,0);
      dye.resetTransform();
      kitPaint(dye,team,pose?640:644,pose?290:350,185,pose,false,undefined,undefined,
        {x:poses[pose].x,y:poses[pose].y,span:170,angle:pose ? .51 : .22,id});
      ctx.save();
      ctx.resetTransform();
      if(flip){ctx.translate(625,0);ctx.scale(-1,1);}
      ctx.scale(1254/700,1254/700);
      if(pose)ctx.translate(-350,0);
      const fabric=pose
        ? "M512 114L531 110L558 204L610 222L639 253L624 309L593 339L556 398L541 396L537 423L559 472L591 616L548 624L497 463L478 518L435 566L407 550L438 481L432 375L466 320L511 246Z"
        : "M31 148L57 139L106 190L169 219L228 224L264 243L296 391L277 393L241 303L237 342L248 380L236 480L243 587L220 612L197 610L194 619L150 634L142 478L140 360L152 339L141 261L70 201L48 171L31 174Z M271 396L310 395L317 477L286 506L249 487L255 444Z";
      ctx.clip(new Path2D(fabric));
      ctx.resetTransform();
      if(flip){ctx.translate(625,0);ctx.scale(-1,1);}
      ctx.drawImage(layer,0,0);
      ctx.restore();
    }
    if(pose)isolateDelivery(ctx);
  }

  if(!pace){
  // Cool, dim surroundings with a pool of light over the pitch.
  ctx.save();
  if(wide){ctx.globalCompositeOperation="source-atop";ctx.globalAlpha=.55;}
  const night = ctx.createRadialGradient(pose ? 412 : 354,510,105,323,599,735);
  night.addColorStop(0,"rgba(7,15,35,.06)");
  night.addColorStop(.48,"rgba(5,14,34,.23)");
  night.addColorStop(1,"rgba(3,10,29,.58)");
  ctx.fillStyle = night;
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.restore();
  }
  const finish=()=>pace?paceFrame(canvas,ground!,stride,!!flip,rear):wide?matchPhoto(canvas,ground!,pose,rear,!!flip,fanColours[fans],stadium,support,options.opposition===team || !options.opposition?(team==="MI"?"CSK":"MI"):options.opposition)
    :pose===23?cropPhoto(canvas,0,426,625,789):canvas;
  if(rear) return finish();
  const head = document.createElement("canvas");
  head.width = 384;
  // Allow the neck to reach deep V collars even when the head tilts.
  head.height = 448;
  const source = portraitPixels(portrait);
  // The canvas mirrors the complete action, including the gaze. Keep the
  // head relative to the throwing arm or bat when changing handedness.
  const view = degrees || studioAngles[index];
  const {image,jaw}=await paintedView(face,view,portrait);
  const pixels=head.getContext("2d")!.createImageData(384,head.height);
  pixels.data.set(portraitPixels(image).data);
  const pivot = Math.abs(view)===90 ? 219 : view ? 214 : 192;
  const mirror = view>0 ? -1 : 1;
  const { opening, frontNeck, x, angle, scale,y } = fit??poses[pose];
  ctx.imageSmoothingQuality = "high";
  // Sample one continuous portrait. Above the jaw use the original projection.
  // Below it map the same skin texture into the V, narrowing the sampled
  // region towards the bottom so the portrait shirt never enters the kit.

  const { data } = pixels;
  const mask = document.createElement("canvas");
  mask.width = 384;
  mask.height = head.height;
  const matte = mask.getContext("2d")!;
  matte.scale(mirror/scale,1/scale);
  matte.translate(mirror*pivot*scale,292*scale);
  matte.rotate(-angle);
  matte.translate(-x,-y);

  if (view) {
    // Locate both edges on the unmirrored portrait before removing its neck.
    const edge=(row:number,start:number,step:number,end:number)=>{
      for(let col=start;col!==end;col+=step){
        const k=4*(row*384+col);
        if(data[k+3]>200 && data[k]>data[k+2]+10) return col;
      }
      return end;
    };
    const throat=edge(318,108,1,166);
    const nape=edge(242,300,-1,251);
    const profile=Math.abs(view)===90;
    const back=new DOMPoint(nape-5,profile?208:216);
    const front=new DOMPoint(throat+14,271);
    const left=mirror===1?front:back, right=mirror===1?back:front;
    // Anchor the opening in kit space and join it to the rotating jaw
    // in head space. Only the collar seam stays fixed between views.
    const transform=matte.getTransform();
    const l=transform.transformPoint(fit?new DOMPoint(...fit.l):pose?new DOMPoint(416,395):new DOMPoint(333,390));
    const r=transform.transformPoint(fit?new DOMPoint(...fit.r):pose?new DOMPoint(470,432):new DOMPoint(398,397));
    const outline=new Path2D();
    outline.addPath(new Path2D(opening),transform);
    matte.resetTransform();
    outline.quadraticCurveTo(r.x,(r.y+right.y)/2,right.x,right.y);
    outline.quadraticCurveTo((left.x+right.x)/2,156,left.x,left.y);
    outline.quadraticCurveTo(l.x,(l.y+left.y)/2,l.x,l.y);
    outline.closePath();
    matte.fill(outline);
  } else matte.fill(new Path2D(opening+frontNeck));
  const neck = matte.getImageData(0,0,384,head.height).data;
  const original = view ? data.slice() : source.data;
  for (let row=208; row<head.height; row++) {
    const depth = Math.min(1,Math.max(0,(row-292)/92));
    for (let col=0; col<384; col++) {
      const k = (row*384+col)*4;
      // Keep every pixel above the traced edge. Only fade the original
      // neck below it, with a wider transition under the ear.
      const below=row-jaw[col];
      const feather=view ? 5+8*Math.min(1,Math.max(0,(col-180)/70)) : 9;
      const side=Math.abs(col-pivot);
      const excess=view ? col-249 : side-41;
      // Discard the portrait's flared neck outside the traced mandible.
      const outside=view
        ? Math.max(0,(row-233)/12)*Math.min(1,Math.max(0,excess/20))
        : Math.max(0,(row-291+excess*1.32)/7);
      const fade=Math.min(1,Math.max(0,1-Math.max((below-2)/feather,outside)));
      const inside = neck[k+3]/255;
      const blend = inside*Math.min(1,Math.max(0,(row-201)/20));
      const neckX = ((col-pivot)*mirror + (pose ? 23 : 10)*depth) * (1-.59*depth);
      const sx = Math.round((view ? 227 : 192) + Math.max(-48,Math.min(48,neckX))*(view ? .59 : 1));
      const sy = view ? Math.round(298+24*depth) : Math.round(327+16*depth);
      const src = 4*(sy*384+sx);
      const alpha = Math.max(fade*data[k+3]/255,blend);
      if (alpha && blend) {
        // Inside the collar, retain the original sub-jaw shadow until
        // it blends into the neck. The outer silhouette stays sharp.
        const shadow=Math.min(1,Math.max(0,(below-1)/(view?32:16)));
        const amount = blend/alpha * (1-(1-shadow)*data[k+3]/255);
        const light=view ? .86+.16*Math.min(1,Math.max(0,(row-270)/68)) : .83+.17*Math.min(1,Math.max(0,below/39));
        for (let c=0;c<3;c++) {
          // Average neighbouring neck samples so a single hair or
          // shadow pixel cannot leave a stripe down to the collar.
          let skin=0;
          for(let offset=-6;offset<=6;offset+=2) skin+=original[src+c+4*offset];
          data[k+c]+=amount*(light*skin/7-data[k+c]);
        }
      }
      data[k+3] = 255*alpha;
    }
  }
  head.getContext("2d")!.putImageData(pixels,0,0);
  if(pose===9 && options.wearCap)awardCap(head.getContext("2d")!,view,!!options.orange);
  if(pose===10 || pose===14 || (pose>=2 && pose<=4) || (action?.[2]==="Batting" && pose!==34 && pose!==35 && pose!==44)) helmet(head.getContext("2d")!,team,view);
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.scale(mirror*scale,scale);
  ctx.drawImage(head,-pivot,-292);
  if(pose===9 && options.wearCap){
    // Presentation portrait crops above the hands holding the spare cap.
    const crop=document.createElement("canvas");crop.width=625;crop.height=1254;
    crop.getContext("2d")!.drawImage(canvas,x-97,y-231,194,389,0,0,625,1254);
    return crop;
  }
  if(pose===0){
    // Reframe the entire photo to accommodate the raised toe. Continue
    // the surrounding turf at the edges without changing player proportions.
    const framed=document.createElement("canvas");
    framed.width=625;framed.height=1254;
    const f=framed.getContext("2d")!;
    const zoom=.94,top=1254*(1-zoom);
    f.translate(312.5*(1-zoom),top);f.scale(zoom,zoom);
    for(const sx of [-1,0,1]){
      f.save();
      if(sx){if(sx>0)f.translate(1250,0);f.scale(-1,1);}
      f.drawImage(canvas,0,0);
      f.scale(1,-1);f.drawImage(canvas,0,0);
      f.restore();
    }
    if(flip){f.translate(625,0);f.scale(-1,1);}
    willow(f,0);
    return framed;
  }
  return finish();
}
