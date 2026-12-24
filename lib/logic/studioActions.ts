import type { HeadView } from "./studioHead";
import { kitPaint, willow, type StudioOptions } from "./studioKit";
import type { FanClub } from "./studioPhoto";

// Landmarks on a 600-unit-wide sheet. Each collar is independent of the
// surrounding cell, so a crouch doesn't change the proportions of the head.
type Front=[sheet:number,name:string,group:string,view:HeadView,x:number,y:number,width:number,depth:number,lean:number,waist:number,head:number,hands?:number[]];
const keeper="Wicketkeeping",field="Fielding",reaction="Reactions",pace="Pace",spin="Spin",bat="Batting";
export const actions:Front[]=[
 [21,"Ready behind the stumps",keeper,90,133,88,20,24,.24,147,45],
 [21,"Chest-height take",keeper,-38,293,34,26,23,-.18,121,42],
 [21,"Glove raised",keeper,38,488,36,22,18,.02,115,38],
 [21,"Keeper appeal",keeper,-38,92,354,21,16,-.04,432,36],
 [24,"Low take",keeper,38,508,168,24,25,.23,235,48],
 [21,"Leaping take",keeper,38,501,353,22,13,.2,427,36],
 [6,"High catch",field,-38,101,75,19,15,0,148,34,[80,0,50,36]],
 [6,"Boundary pickup",field,38,297,124,22,21,.28,188,39,[344,183,31,48,273,244,35,49]],
 [6,"Boundary balance",field,38,526,79,17,14,-.32,146,32,[541,4,48,43]],
 [6,"Wind up to throw",field,38,90,343,21,18,-.22,429,38,[33,316,42,38,161,379,37,28]],
 [6,"Throw follow-through",field,38,298,336,21,15,.38,418,36,[346,367,34,45,326,411,24,39]],
 [6,"Directing the field",field,90,475,336,22,17,0,420,38,[555,331,44,31,432,405,40,32]],
 [7,"Quiet celebration",reaction,-38,100,31,23,15,.1,118,38,[86,40,26,35,135,131,24,40]],
 [7,"Arms spread",reaction,38,299,53,21,15,0,134,35,[188,26,41,40,371,26,39,40]],
 [7,"Jumping fist pump",reaction,-38,509,47,22,14,.22,124,36,[463,3,35,35,539,96,34,30]],
 [7,"Kneeling appeal",reaction,38,97,406,25,18,0,498,41,[12,331,50,53,138,331,47,53]],
 [7,"Hands on hips",reaction,-38,299,325,22,18,.08,415,40,[245,395,105,30]],
 [7,"Inspecting the ball",reaction,-38,500,321,23,16,-.15,407,39,[453,365,35,38,525,419,31,40]],
 [25,"Chasing the ball",field,-90,74,49,23,19,-.29,123,42,[15,66,38,55,144,86,51,55]],
 [25,"Delivery bound",pace,38,301,16,24,20,.06,98,43,[278,37,64,50]],
 [25,"Slinging delivery",pace,-38,544,63,24,23,.27,140,45,[378,50,54,33,510,128,43,32]],
 [8,"Wrist spin gather",spin,-38,102,364,21,15,-.04,441,35,[50,345,40,36,125,296,40,44]],
 [8,"High finger spin release",spin,38,303,363,21,15,.13,441,36,[255,292,31,44,331,440,36,44]],
 [8,"Bowling follow-through",pace,38,522,361,22,20,.27,432,39,[525,459,43,55,542,403,25,36]],
 [9,"Bat and helmet salute",bat,38,105,97,20,14,0,166,32],
 [9,"Acknowledging the crowd",bat,38,302,82,21,13,0,153,34],
 [9,"Running between wickets",bat,-38,502,85,21,16,.06,159,34],
 [9,"Cover drive",bat,38,70,364,21,12,.21,444,36,[116,362,17,22]],
 [9,"Slog sweep",bat,38,252,394,23,14,.2,475,36,[291,376,28,43]],
 [9,"Reverse sweep",bat,38,469,402,24,20,.1,481,40,[474,469,36,26]],
 [15,"Diving catch",field,90,196,108,19,19,.34,152,37,[236,94,52,45]],
 [15,"Diving stop",field,38,480,143,20,21,.36,174,39,[417,187,43,28,544,173,53,35]],
 [15,"Keeper dive",keeper,90,212,403,17,20,.34,451,37],
 [15,"One-handed reach",keeper,38,484,374,20,15,.36,443,37],
 [17,"Leaving the field",bat,-38,105,29,22,15,-.12,110,37,[42,115,25,45,132,114,28,43]],
 [17,"Missed chance",reaction,-38,298,37,20,14,0,117,34,[274,4,50,28]],
 [17,"Setting the field",field,-90,494,35,22,14,.06,116,38,[405,26,41,30,532,107,34,49]],
 [17,"Spin delivery stride",spin,-38,109,325,22,17,-.23,404,36,[60,340,40,60]],
 [17,"Fast release",pace,38,302,371,19,13,.47,450,34,[235,298,31,31,325,434,49,32]],
 [17,"Cross-bat practice",bat,38,442,337,21,17,.24,420,37,[481,372,40,32]],
];
// Keep the connected figure only, even when a neighbouring arm crosses
// the nominal cell boundary. Cache the native-resolution crop, not the kit.
const figures=new WeakMap<HTMLImageElement,Map<number,{canvas:HTMLCanvasElement,x:number,y:number,w:number,h:number}>>();
function isolate(img:HTMLImageElement,index:number,x:number,y:number){
 const cache=figures.get(img)??new Map();
 figures.set(img,cache);
 if(cache.has(index))return cache.get(index)!;
 const s=img.width/600,w=img.width,h=img.height;
 const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
 const g=canvas.getContext("2d")!;
 g.drawImage(img,0,0);
 const block=g.getImageData(0,0,w,h),d=block.data;
 const seen=new Uint8Array(w*h),q=new Int32Array(w*h);
 let count=0,l=w,r=0,t=h,b=0;
 const visit=(i:number)=>{
  if(!seen[i] && d[i*4+3]>32){seen[i]=1;q[count++]=i;}
 };
 for(let radius=0;radius<40 && !count;radius++){
   for(let j=-radius;j<=radius && !count;j++)visit((Math.round(y*s)+radius)*w+Math.round(x*s)+j);
 }
 for(let j=0;j<count;j++){
  const i=q[j],cx=i%w,cy=Math.floor(i/w);
  l=Math.min(l,cx);r=Math.max(r,cx);t=Math.min(t,cy);b=Math.max(b,cy);
  if(cx)visit(i-1);if(cx<w-1)visit(i+1);visit(i-w);visit(i+w);
 }
 if(count<1000)throw Error("Missing figure "+index);
 for(let i=0;i<seen.length;i++)if(!seen[i])d[i*4+3]=0;
 canvas.width=r-l+1;canvas.height=b-t+1;
 g.putImageData(block,-l,-t);
 const result={canvas,x:l/s,y:t/s,w:canvas.width/s,h:canvas.height/s};
 cache.set(index,result);
 return result;
}
type Back=[x:number,y:number,width:number,tilt:number,waist:number,hands?:number[]];
const rearFits:Back[]=[
 [240,171,137,.65,311],[299,69,44,0,124],[497,72,43,-.12,127],
 [101,387,42,0,441],[307,451,36,.32,491],[504,390,36,-.29,437],
 [95,105,40,0,149,[73,0,42,33]],[298,150,39,.21,186,[214,193,26,39,291,252,29,40]],
 [493,97,36,-.46,143,[442,5,40,35]],[109,375,43,.04,431,[0,398,37,28,129,319,36,34]],
 [303,369,42,-.14,419,[230,374,29,41,231,432,29,41]],[474,371,43,-.06,430,[557,338,43,34,430,417,34,28]],
 [99,68,44,.03,128,[44,141,29,36,108,40,19,22]],[299,75,43,0,128,[189,25,42,43,365,23,42,44]],
 [504,75,43,-.23,132,[515,2,36,32,439,97,29,33]],[99,432,44,0,496,[13,324,53,52,134,324,49,52]],
 [298,356,46,0,418,[248,400,101,27]],[484,354,46,.13,419,[439,430,23,41,523,370,30,35]],
 [108,363,44,-.21,413,[25,342,36,45,168,378,42,65]],[279,340,42,-.1,397,[302,316,32,45]],
 [433,373,45,.1,419,[530,323,66,42]],[110,393,42,.07,450,[68,300,32,41,123,349,39,34]],
 [297,401,39,-.24,454,[299,297,32,44,224,457,37,41]],[470,380,37,-.4,417,[411,423,30,54,439,477,28,45]],
 [112,116,40,0,164],[300,104,39,0,154],[491,105,39,.04,151],
 [130,389,39,-.14,446],[323,422,39,.24,480],[480,431,40,.23,486],
 [203,142,33,1.09,161,[254,91,38,40]],[468,164,34,1.36,181,[542,167,42,27,461,183,33,19]],
 [198,440,33,1.17,462],[475,402,38,.73,447],
 [103,65,45,0,120,[36,130,30,41,137,125,27,45]],[297,74,44,0,124,[269,2,58,32]],
 [507,72,46,.08,127,[393,36,42,32,544,131,30,47]],[103,373,38,-.23,420,[49,360,24,35,114,317,33,29]],
 [291,392,38,-.45,442,[312,300,30,49,210,449,45,51]],[443,381,39,-.2,431,[462,353,28,23,487,369,25,21]],
];
// Sleeve boundaries that cross the torso in front of the jersey print.
const arms:Record<number,string>={
 0:"M100 117Q99 98 114 99Q131 99 132 126L134 148L157 185L145 200L112 158Z",
 1:"M290 87Q297 92 311 92Q310 68 318 52Q331 36 341 62Q341 77 331 107Q326 129 283 106Z",
 4:"M466 200Q467 178 488 186Q502 194 508 217L540 257L527 273Q482 234 466 200Z M513 219C516 189 530 183 536 200L566 250L540 261Z",
 10:"M265 349L283 340Q311 359 354 371L350 386L270 371Z",
 12:"M54 52L77 42L75 82L91 67L105 77Q53 145 54 83Z",
 17:"M448 356L470 342L465 381L481 389L478 404H446Z",
 27:"M48 376L67 380Q93 387 124 370L130 383Q98 407 48 401Z",
 28:"M227 408L249 407Q272 415 298 392L310 408Q281 440 230 432Z",
 29:"M427 428L449 414L487 476L477 489Z M489 420L508 429L509 485H492Z",
 30:"M152 119L176 111L207 127L239 112L252 139L169 157Z",
 32:"M174 414L194 404L215 422L240 417L248 435L178 446Z",
 39:"M409 350L429 347L486 375L481 393L408 379Z",
};
// Rear hair must stay outside both the sleeve and trouser dye passes.
const hairCentres=[
 [408,86],[299,27],[496,33],[101,349],[314,422],[505,359],
 [95,69],[303,123],[478,67],[109,337],[300,332],[473,333],
 [101,30],[299,41],[499,39],[99,392],[299,326],[498,325],
 [105,23],[297,21],[505,61],[110,357],[293,364],[455,359],
 [112,80],[298,69],[493,75],[131,353],[329,383],[483,395],
 [222,114],[490,142],[218,412],[485,371],
 [102,28],[297,34],[507,30],[97,335],[281,359],[435,342]
];
// Blade-side glove contact, bat axis, mm scale and amount of grip hidden.
// Source blade silhouettes are cleared only beyond the gloved hand.
const bladeRoll:Record<number,number>={
 24:-19,25:51,26:-144,27:29,28:-55,29:12,34:137,39:-22,
 64:160,65:-130,67:-149,68:126,69:-165,74:-38,79:116
};
const replacements:Record<number,number[]>={
 24:[41,64, .39,-1,.132,35],25:[271,90,.085,-1,.135,35],
 26:[478,157,1,-.827,.138,34],27:[149,359,.86,-1,.143,38],28:[329,370,.51,-1,.153,40],
 29:[518,506,1,.38,.16,40],34:[53,153,-.1,1,.148,20],39:[517,388,1,-.10,.168,36],
 64:[179,60,-.32,-1,.13,34],65:[327,87,0,-1,.13,33],
 67:[69,356,-1,-1,.14,37],68:[266,371,-.65,-1,.146,37],
 69:[518,509,1,.36,.146,37],74:[150,162,.11,1,.15,22],79:[525,367,1,-.06,.165,36]
};
export function actionBody(ctx:CanvasRenderingContext2D,img:HTMLImageElement,index:number,opts:StudioOptions,portrait:HTMLCanvasElement,rearHeads?:HTMLImageElement,gloves?:HTMLImageElement){
 const [,,,,cx,cy,width,depth,lean,waist,head,hands]=actions[index];
 const rear=!!opts.rear;
 const [x,y,span,angle,belt,zones]=rear?rearFits[index]:[cx,cy,width*3.3,lean,waist,hands] as Back;
 // The dive plates have a nearly horizontal torso. Head tilt remains
 // independent of the direction from the shoulders to the waistband.
 const printAngle=rear?angle:({30:1.02,31:1.24,32:1.01,33:.71} as Record<number,number>)[index]??angle;
 const batKey=index+(rear?40:0);
 const sprite=isolate(img,batKey,x,y+(rear?0:depth/2));
 const bat=replacements[batKey];
 const [gx,gy,dx,dy,mm,covered]=bat??[0,0,0,1,0,0];
 const length=Math.hypot(dx,dy),ux=dx/length,uy=dy/length;
 const reach=857*mm-covered;
 const top=Math.min(sprite.y,rearHeads?y-81:Infinity,y-(rear?0:head*1.18),bat?gy+uy*reach-10:Infinity);
 // Include the separately drawn head and helmet when centring narrow poses.
 const left=Math.min(sprite.x,bat?gx+ux*reach-10:Infinity,rear?Infinity:cx-head*.68);
 const right=Math.max(sprite.x+sprite.w,bat?gx+ux*reach+10:-Infinity,rear?-Infinity:cx+head*.68);
 const airborne=[5,14,19,30,32,33,37].includes(index);
 const floor=airborne?1080:1170;
 const scale=Math.min(550/(right-left),(floor-62)/(sprite.y+sprite.h-top),rear?5.2:159/head);
 const X=(v:number)=>312.5+(v-(left+right)/2)*scale;
 const Y=(v:number)=>floor+(v-sprite.y-sprite.h)*scale;
 const layer=document.createElement("canvas");layer.width=625;layer.height=1254;
 const g=layer.getContext("2d")!;
 g.setTransform(scale,0,0,scale,X(0),Y(0));
 g.drawImage(sprite.canvas,sprite.x,sprite.y,sprite.w,sprite.h);
 if(bat && index===26){
  // Here the original blade crosses the shirt. Preserve fabric beneath
  // the replacement rather than punching a hole through the chest.
  const wood=g.getImageData(0,0,625,1254);
  for(let j=0;j<wood.data.length;j+=4){
   const u=((j/4)%625-X(gx))/scale,v=(Math.floor(j/2500)-Y(gy))/scale;
   const along=u*ux+v*uy;
   if(along>1 && along<71 && Math.abs(u*uy-v*ux)<10 && wood.data[j+1]>47 && wood.data[j]>wood.data[j+2]+12){
    const shade=32+4*Math.sin(v*.45);
    wood.data[j]=shade;wood.data[j+1]=shade+1;wood.data[j+2]=shade+5;
   }
  }
  g.putImageData(wood,0,0);
 }else if(bat){
  g.save();g.translate(gx,gy);g.rotate(-Math.atan2(dx,dy));
  g.globalCompositeOperation="destination-out";
  if(index===34){g.fillRect(-6,0,12,18);g.fillRect(-14,12,28,116);}
  else {
   g.fillRect(-11,0,22,130);
   // Clear the far edge of the original angled wood as well, keeping
   // the narrower mask right at the glove.
   if(index===39)g.fillRect(-17,12,34,115);
   if(rear && [27,28,29].includes(index))g.fillRect(-19,7,38,120);
  }
  g.restore();
 }
 const skin=Array.from(portrait.getContext("2d")!.getImageData(192,180,1,1).data.slice(0,3));
 const team=opts.kit??"RCB";
 const [hairX,hairY]=hairCentres[index];
 kitPaint(g,team,Y(belt),X(x),scale*span,-1,false,skin,rear?[X(hairX),Y(hairY),scale*(index===0?91:index===28||index===29?20:19)]:undefined,
  {x:X(x),y:Y(y),angle:printAngle,span:scale*span,id:opts.playerId,rear,zones,action:true,armPath:rear?undefined:arms[index],metal:rear && index===34?'M32 166H70V188H32Z':undefined});
 if(bat)willow(g,{cap:[gx-ux*covered,gy-uy*covered],axis:[dx,dy],unitsPerMm:mm,covered:covered-2,cut:"",roll:bladeRoll[batKey]});
 if(gloves){
  // Reuse the pull-shot grip. Register the blade-side glove at the
  // handle exit, keeping the painted timber outside the clip.
  const u=gloves.width/700;
  g.save();g.translate(gx+3,gy);g.scale(.64,.64);g.translate(-292,-273);
  g.clip(new Path2D("M229 268 Q229 251 245 255 L265 257 L270 262 Q289 248 291 265 Q298 277 285 289 L272 294 L265 290 Q245 296 241 285 L239 276 Z"));
  g.drawImage(gloves,224*u,249*u,76*u,50*u,224,249,76,50);
  g.restore();
 }
 if(rear){
  if(rearHeads){
   // Sheet 25 shares a rear head with the keeper atlas.
   const [hx,hy,roll]=[[106,337,-.21],[289,312,-.1],[437,347,.12]][index-18];
   const u=rearHeads.width/600;
   g.save();g.translate(hx,hy);g.rotate(roll);
   g.drawImage(rearHeads,279*u,6*u,40*u,42*u,-21,-42,42,44);g.restore();
  }
  if(index===4){
   // The low take uses the original keeper atlas without a helmet.
   g.save();g.translate(hairX,hairY);g.rotate(.27);
   const shell=g.createRadialGradient(-6,-11,0,0,0,20);
   shell.addColorStop(0,"#e0e4ed");
   shell.addColorStop(.37,team==="RCB"?"#bc9139":team==="CSK"?"#ffd129":"#223253");
   shell.addColorStop(1,"#101522");
   g.fillStyle=shell;g.beginPath();g.roundRect(-17,-19,34,32,[17,17,6,6]);g.fill();
   g.fillStyle="#0a0d15";g.fillRect(-16,7,32,3);g.restore();
  }
  g.save();g.translate(x,y);g.rotate(angle);
  if(opts.left)g.scale(-1,1);
  g.fillStyle=["CSK","RR","SRH"].includes(team)?"#131b32":"#fff";
  g.textAlign="center";g.textBaseline="middle";g.shadowBlur=3;g.shadowColor="#111a";
  g.font="900 "+span*.18+"px Arial";g.fillText((opts.name??"").trim().split(/\s+/).pop()!.toUpperCase(),0,0,span);
  g.font="900 "+span*.65+"px Arial";g.fillText(opts.number??"",0,span*.45,span);
  g.restore();
 }
 ctx.drawImage(layer,0,0);
 const l=[X(cx-width*.45),Y(cy+1)],r=[X(cx+width*.45),Y(cy+1)];
 const opening=`M${l} Q${l[0]} ${Y(cy+depth*.56)} ${X(cx)} ${Y(cy+depth)} Q${r[0]} ${Y(cy+depth*.56)} ${r}`;
 return {x:X(cx),y:Y(cy+depth*.32),scale:scale*head/270,angle:lean,l,r,opening,frontNeck:"Z"};
}
