import { EYE_DESIGNS } from "./faceEyeDesigns";
import { HEAD_SHAPES } from "./faceHeadShapes";
import { HAIR_COLOURS, currentBeard, facialHairColour, type FaceRecipe } from "./regenFace";

export const headViews = [-90,-38,0,38,90] as const;
export type HeadView = typeof headViews[number];
// Sheet 6 follows the original option order for alternate head shapes.
const variants = HEAD_SHAPES.map((_,i)=>i).filter(i=>!HEAD_SHAPES[i].retired &&
  HEAD_SHAPES.findIndex(shape=>shape.base===HEAD_SHAPES[i].base)!==i);
const sheets = new Map<string, Promise<HTMLImageElement>>();
const size = 384;
const clamp = (n:number) => Math.min(1,Math.max(0,n));
const colour = (index:number) => (HAIR_COLOURS[index] ?? HAIR_COLOURS[0]).slice(1).match(/../g)!.map(v=>parseInt(v,16));

function load(view:number, index:number) {
  const url = "/images/regen-faces/view-"+view+"-"+index+".png";
  let promise = sheets.get(url);
  if (!promise) {
    const image = new Image();
    image.src = url;
    promise = image.decode().then(()=>image).catch(error=>{sheets.delete(url);throw error;});
    sheets.set(url,promise);
  }
  return promise;
}

// The sheets are drawn in left-facing orientation. Each cell is an
// independent drawing, with no perspective transform of the front asset.
function cell(image:HTMLImageElement,index:number,cols=6,rows=6) {
  const c=document.createElement("canvas");
  c.width=c.height=size;
  const ctx=c.getContext("2d")!;
  const w=image.width/cols,h=image.height/rows;
  ctx.drawImage(image,(index%cols)*w+1,Math.floor(index/cols)*h+1,w-2,h-2,0,0,size,size);
  return ctx.getImageData(0,0,size,size);
}

function donor(n:number) { return n<8?n:n+8; }

// Find the lip seam before tinting. Mouth donors and jaw variants place
// it at different heights even within the same camera angle.
function lipHair(data:Uint8ClampedArray, profile:boolean, style:number) {
  const cx=profile?88:127;
  let seam=240, best=-Infinity;
  for(let y=231;y<=251;y++){
    let score=0;
    for(let x=cx-4;x<=cx+12;x++){
      const k=4*(y*size+x);
      score+=data[k-24*size]+data[k+24*size]-2*data[k];
    }
    if(score>best){best=score;seam=y;}
  }
  // Keep the full wing. On a broad visible cheek, lift only the
  // outer tip away from the lip crease without thinning the hair.
  const cheek=4*((seam-7)*size+93);
  const clearance=profile ? 0 : clamp((data[cheek]-data[cheek+2]-10)/24);
  // Find the exposed edge of the upper lip on the profile drawing.
  let start=61;
  while(start<87 && data[4*((seam-9)*size+start)]-data[4*((seam-9)*size+start)+2]<14) start++;
  const mid=profile?start:126;
  const near=profile?Math.max(26,109-mid):36;
  const full=style===3 || style===9;
  const connected=full || style===2;
  const solo=style===4 || style===11 || style===12;
  const thickness=style===12?3.1:style===11?9:full?9:style===4?8:6;
  return (x:number,y:number,atlas:number)=>{
    const dy=y-seam;
    const dx=x-mid;
    const span=dx<0?(profile?9:23):near;
    const t=Math.abs(dx)/span;
    const lift=2.5*clearance*clamp((-dx-12)/10)**2;
    const centre=-14+(style===12?4:10)*Math.min(1,t*t)-lift+(profile?0:2*clamp(1-Math.abs(dx)/5));
    const wing=clamp((1.12-t)*6)*clamp((thickness+1-2*t*t-Math.abs(dy-centre))/2.5);
    if(solo) return wing;
    const v=(dy-(profile?11:13))/15;
    const distance=Math.abs(x-(profile?mid+7:mid)-v*2);
    const patch=clamp(v*5)*clamp((1-v)*3)*clamp(((profile?9:12)-6*v-distance)/3);
    if(style===7) return patch;
    if(style===1 || style===8) return Math.max(wing,patch)*(style===1 ? .24 : .48);
    if(!connected) return Math.max(wing,patch,atlas*clamp((dy-23)/6));
    // Join each tip to the jaw outside the lip corners. The far corner
    // is occluded in profile. Reserve clear space for both lips.
    const hidden=profile && dx<0;
    const radial=Math.hypot(dx/(span+2),(dy-3)/20);
    const rim=clamp((radial-.77)*5);
    const curve=span+2+Math.min(6,Math.sin(clamp((dy+6)/43)*Math.PI)*5);
    const side=Math.abs(dx)-curve;
    const bridge=hidden ? 0 : clamp((dy+12)/10)*clamp((54-dy)/15)*
      clamp(((full?16:10)-Math.abs(side))/7)*rim;
    const cheek=hidden ? 0 : clamp((side+5)/10)*clamp((dy+3)/12+(side-7)/15);
    const chin=clamp((dy-(full?14:23)+8*Math.min(1,t*t))/7);
    const jaw=atlas*Math.max(cheek,chin);
    const fill=clamp((dy-23+8*t*t)/15)*clamp((59-dy)/10)*clamp((1.43-t)*4);
    if(full) return Math.max(wing,patch*.7,bridge,jaw,fill);
    return Math.max(wing*.78,patch*.72,bridge*.58,jaw,fill*.5);
  };
}
function mix(d:Uint8ClampedArray, k:number, src:Uint8ClampedArray, j:number, t:number) {
  for(let c=0;c<3;c++) d[k+c]+=(src[j+c]-d[k+c])*t;
}

// Trace the light-to-shadow transition on the jaw before adding the beard.
// The anatomical guide limits the search to the lower face, away from lips
// and the shirt. Smooth adjacent samples to reject stray texture edges.
function traceJaw(data:Uint8ClampedArray, view:HeadView) {
  const raw=new Float32Array(size);
  const profile=Math.abs(view)===90;
  for(let x=0;x<size;x++){
    const t=view ? clamp((x-(profile?106:130))/(profile?155:133)) : clamp(Math.abs(x-192)/96);
    const guide=(view?305:310)-78*t*t;
    let best=-Infinity;
    for(let y=Math.round(guide)-27;y<=guide+22;y++){
      const k=4*(y*size+x);
      // Front portraits already contain facial hair. At the lower beard
      // edge the colour transition can run from dark hair to lighter skin.
      const diff=data[k-6*size*4]-data[k+6*size*4];
      const drop=view ? diff : Math.abs(diff);
      const score=drop-.065*(y-guide)**2;
      if(score>best){best=score;raw[x]=y;}
    }
  }
  return raw.map((_,x)=>{
    let sum=0;
    for(let i=-8;i<=8;i++) sum+=raw[Math.max(0,Math.min(size-1,x+i))]*(9-Math.abs(i));
    return sum/81;
  });
}

// Each atlas tile contains a whole face. Register the two eye bands
// independently so an eyebrow selection cannot import a second eyelid.
// Row between brow and upper eyelid in each 384px tile, in atlas order.
// Fixed landmarks avoid mistaking a dark eyebrow for the pupil.
const eyeSeams = {
  threeQuarter: [
    146,147,142,139,146,145,142,140,
    145,144,140,139,138,143,140,142,
    137,137,144,140,139,138,139,138,
    144,141,141,142,144,144,146,145,
  ],
  profile: [
    143,140,142,141,145,142,141,141,
    140,140,141,138,136,142,140,139,
    139,141,142,140,140,139,139,141,
    139,141,139,139,141,139,139,142,
  ],
};
function paintEyes(target:Uint8ClampedArray, heads:HTMLImageElement, eye:number, brow:number, profile:boolean) {
  const eyes=cell(heads,eye).data;
  const brows=cell(heads,brow).data;
  const seams=profile?eyeSeams.profile:eyeSeams.threeQuarter;
  const eyeOffset=seams[eye]-142;
  const browOffset=seams[brow]-142;
  const right=profile?170:220;
  for(let y=100;y<180;y++){
    // Feather only in the strip of skin separating the two features.
    const vertical=clamp((y-100)/13)*clamp((180-y)/14);
    for(let x=0;x<right;x++){
      const k=4*(y*size+x);
      // Keep the head's own outline at the bridge of the nose. The
      // profile's single eye lies farther inside than the far eye at 38°.
      const inner=profile?clamp((x-85)/14):clamp((x-72)/16);
      const eyeWeight=clamp(.5+(y-142)/(4+12*(1-inner)));
      const opacity=vertical*clamp((right-x)/21)*inner;
      const a=k+4*size*browOffset, b=k+4*size*eyeOffset;
      for(let c=0;c<3;c++){
        const value=brows[a+c]*(1-eyeWeight)+eyes[b+c]*eyeWeight;
        target[k+c]+=opacity*(value-target[k+c]);
      }
    }
  }
}

export async function paintedView(recipe:FaceRecipe, view:HeadView, front:HTMLCanvasElement) {
  if (!view) return {image:front,jaw:traceJaw(front.getContext("2d")!.getImageData(0,0,size,size).data,view)};
  const profile=Math.abs(view)===90;
  const hair=recipe.accessory===8 ? 122 : recipe.hair;
  const group=Math.min(2,Math.floor(hair/36));
  const beard=currentBeard(recipe.beard);
  const [heads,styles,beards]=await Promise.all([
    load(Math.abs(view),0),load(Math.abs(view),1+group),beard?load(Math.abs(view),4):undefined,
  ]);
  const alternate = variants.indexOf(recipe.head);
  const base = alternate >= 0
    ? cell(await load(Math.abs(view),6),alternate)
    : cell(heads,HEAD_SHAPES[recipe.head].base);
  const d=base.data;
  const jaw=traceJaw(d,view);
  const top=hair>=114?cell(await load(Math.abs(view),5),hair-114,4,4).data:cell(styles,hair-group*36,6,group===2?7:6).data;
  const lower=beards && cell(beards,beard,4,4).data;
  // Sample the painted hair separately from the donor's skin and shadows.
  function coverage(k:number) {
    if(!lower) return 0;
    return clamp((105-lower[k])/55)*clamp((47-lower[k]+lower[k+2])/34);
  }
  const hairRGB=colour(recipe.hairColour);
  const beardColour=facialHairColour(recipe,"beardColour");
  const beardRGB=colour(beardColour);
  const browRGB=colour(facialHairColour(recipe,"browColour"));
  const face=front.getContext("2d")!.getImageData(141,181,12,12).data;
  const tone=[0,1,2].map(c=>{
    let sum=0;
    for(let k=c;k<face.length;k+=4)sum+=face[k];
    return sum/144;
  });

  // Blend aligned donor detail inside each feature. Leave the outline
  // intact except where the silhouette itself forms the nose or ear.
  function feature(index:number,cx:number,cy:number,rx:number,ry:number,weight:number) {
    const src=cell(heads,index).data;
    for(let y=cy-ry;y<cy+ry;y++) for(let x=cx-rx;x<cx+rx;x++) {
      const k=4*(y*size+x);
      const t=clamp(2.4*(1-((x-cx)/rx)**2-((y-cy)/ry)**2));
      if(t && (d[k]>d[k+2]+8 || d[k]<90) && (src[k]>src[k+2]+8 || src[k]<90)) mix(d,k,src,k,t*weight);
    }
  }
  const eye=EYE_DESIGNS[recipe.eyes].donor;
  paintEyes(d,heads,eye,donor(recipe.brows),profile);
  feature(donor(recipe.nose),profile?86:124,199,34,32,.65);
  feature(donor(recipe.mouth),profile?98:131,241,39,21,.76);
  const earX=profile?232:279;
  feature(recipe.ears,earX,179,24,36,.82);
  const detail=beard && beard!==6 ? lipHair(d,profile,beard) : null;
  const short=beard===2;
  const full=beard===3 || beard===9;

  const ink=(k:number,src:Uint8ClampedArray,rgb:number[],amount:number)=>{
    const level=(src[k]+src[k+1]+src[k+2])/3;
    for(let c=0;c<3;c++){
      const strand=rgb[c]*(.60+Math.min(level,40)/65)+Math.min(24,Math.max(0,level-22)*.53);
      d[k+c]+=amount*(strand-d[k+c]);
    }
  };
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const k=(y*size+x)*4;
    const temple=profile?172:216;
    const cap=clamp((123-y)/18);
    const side=clamp((x-temple)/32)*clamp((239-y)/36);
    const long=hair>=105 && hair<113 && x>earX+12 && y<300;
    const hairZone=Math.max(cap,side,long?1:0,hair===122?clamp((188-y)/20):0);
    const dark=clamp((116-top[k])/50)*clamp((51-(top[k]-top[k+2]))/27);
    if(hair!==8 && hairZone) {
      // Use the new hair drawing's complete crown outline even for
      // cropped styles, so the bald skull cannot protrude through it.
      mix(d,k,top,k,Math.max(cap,dark*hairZone));
    }
    const skin=clamp((d[k]-d[k+2]-4)/24);
    for(let c=0;c<3;c++) {
      const delta=tone[c]-[199,146,128][c];
      d[k+c]+=delta*skin*clamp(d[k]/135);
    }
    if(hair!==113 && hair!==8 && hair!==122 && dark && hairZone) ink(k,top,hairRGB,dark*hairZone);
    if(y>112 && y<141 && x<temple && d[k]<70 && d[k]-d[k+2]<27)
      ink(k,d,browRGB,clamp((70-d[k])/35));
    if(lower && y>176 && y<317 && x<earX-20) {
      const row=size*4;
      const chinStyle=beard===5 || beard===13 || beard===14;
      const edge=clamp(skin*(chinStyle ? 1.6 : 2));
      let density=coverage(k);
      // The short beard atlas has a broken moustache and ends above
      // the chin. Carry its jaw texture down and replace the lip area.
      if(short){
        const jawBand=clamp((y-259)/12+(x-(profile?118:155))/32);
        density=jawBand*Math.max(.55*coverage(k),coverage(k-4*row),.85*coverage(k-9*row),.55*coverage(k-13*row));
      } else if(full){
        const cheek=clamp((x-(profile?112:158))/34);
        const shift=Math.round(cheek*13*clamp((288-y)/55));
        density=coverage(k-shift*row);
      }
      if(chinStyle) {
        // Soften the cheek ends and wrap the lower tuft under the chin.
        const neighbours=coverage(k-8)+coverage(k+8)+coverage(k-row*2)+coverage(k+row*2);
        density=.48*density+.13*neighbours;
        if(y>263) {
          const centre=profile?112:141;
          const taper=clamp(1-Math.abs(x-centre)/(profile?39:54));
          density=Math.max(density, taper*(.78*coverage(k-row*5)+.48*coverage(k-row*10)));
        }
      }
      // A single mask owns the mouth region so no donor lip or duplicate
      // moustache shows through. Preserve the painted cheek texture.
      if(detail) density=detail(x,y,density);
      // Follow this jaw's underside rather than the donor's chin.
      const inset=jaw[x]-y;
      const end=clamp((earX-33-x)/25);
      if(beard===6) density=clamp((inset+1)/3)*clamp((8-inset)/5)*end*(.55+.35*clamp(inset/6));
      if(short) {
        const fringe=clamp((inset+4)/7)*clamp((20-inset)/13)*end;
        density=Math.max(density,.78*fringe);
      }
      if(full || short || chinStyle) density*=clamp((inset+8)/8);
      const noise=Math.sin(x*12.9898+y*78.233)*43758.5453;
      const grain=noise-Math.floor(noise);
      density*=edge*(short ? .59+.41*grain : .86+.14*grain);
      if(density){
        const roots=beardColour>=9 ? .68+.27*grain : 1;
        const shade=((full ? .65 : .82)+.18*clamp(d[k]/150))*roots;
        for(let c=0;c<3;c++) d[k+c]+=density*(beardRGB[c]*shade-d[k+c]);
      }
      if((beard===1||beard===8) && y>217 && skin) {
        const cheek=clamp((x-(profile?105:160))/35);
        const stubble=clamp((y-255+38*cheek)/20)*clamp((inset+3)/7)*end*edge;
        const weight=stubble*(beard===1 ? .14 : .32)*(.35+grain);
        for(let c=0;c<3;c++) d[k+c]+=weight*(beardRGB[c]-d[k+c]);
      }
    }
  }
  const result=document.createElement("canvas");
  result.width=result.height=size;
  const ctx=result.getContext("2d")!;
  ctx.putImageData(base,0,0);
  const a=recipe.accessory;
  if(a===4||a===5) {
    ctx.fillStyle="#deddd8";
    ctx.beginPath();ctx.arc(earX-7,208,4,0,Math.PI*2);ctx.fill();
  }
  if([1,2,6,7].includes(a)) {
    ctx.lineWidth=a===6?2:4;
    ctx.strokeStyle="#222129";
    ctx.beginPath();ctx.moveTo(profile?143:190,151);ctx.lineTo(earX-6,146);ctx.stroke();
    for(const x of profile?[109]:[100,161]){
      ctx.beginPath();
      ctx.roundRect(x-24,138,48,34,a===1?16:7);
      if(a===7){ctx.fillStyle="#162337";ctx.fill();}
      ctx.stroke();
    }
    if(!profile){ctx.beginPath();ctx.moveTo(124,150);ctx.lineTo(137,150);ctx.stroke();}
  }
  return {image:result,jaw};
}
