import { oppositionBatter } from "./studioKit";
import type { FanClub } from "./studioPhoto";

const foreground = "M158 668 Q164 641 182 624 L189 611 Q187 596 210 560 Q250 487 296 438 Q316 415 291 312 L277 209 L279 207 L275 170 Q262 134 283 117 Q289 92 306 95 Q329 95 322 136 L309 169 L314 201 L337 284 Q351 344 384 375 L401 395 L414 395 Q427 390 466 420 L471 432 L469 445 L494 505 Q508 543 475 574 L428 614 Q411 632 394 665 L376 711 L369 747 Q386 755 389 769 L404 787 Q405 799 390 790 L380 782 L397 824 Q399 837 390 832 L384 815 L386 838 Q383 850 377 839 L372 817 L375 841 Q368 849 364 832 L359 807 L361 833 Q355 840 351 818 L349 798 Q330 773 337 713 L344 667 L338 689 Q333 755 352 799 Q371 862 388 970 Q400 1040 429 1099 L449 1120 Q458 1136 481 1144 Q500 1154 494 1172 Q465 1183 416 1171 L358 1163 Q352 1155 358 1113 Q317 1019 294 911 L259 791 Q243 888 217 922 Q187 959 162 976 L159 991 Q206 1067 176 1088 Q139 1103 117 1031 L99 989 Q87 962 113 945 Q133 886 162 868 L155 734 Q149 697 158 668 Z";


// The original delivery includes a baked-in stadium. Clip around the bowler
// only for that plate. All the newer action sheets have transparent surrounds.
type Context = CanvasRenderingContext2D;
const stands = new Map<string,HTMLCanvasElement>();
function stand(image:HTMLImageElement, colours:readonly string[]){
 const key=image.src+colours.join("");
 const cached=stands.get(key);
 if(cached)return cached;
 const canvas=document.createElement("canvas");
 canvas.width=762;canvas.height=506;
 const g=canvas.getContext("2d")!;
 g.drawImage(image,0,0,762,506);
 // Recolour supporter shirts below the lights, above the pitch.
 const block=g.getImageData(0,0,canvas.width,225),d=block.data;
 const inks=colours.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)));
 for(let k=0;k<d.length;k+=4){
  const x=k/4%canvas.width,y=Math.floor(k/(4*canvas.width));

  const red=d[k],base=Math.min(d[k+1],d[k+2]);
  const intensity=Math.max(0,red-Math.max(d[k+1],d[k+2])-5);
  if(!intensity)continue;
  const second=Math.max(0,Math.sin(x*.036)*Math.cos(y*.046))**2;
  const mix=Math.min(1,intensity/28);
  for(let c=0;c<3;c++)d[k+c]+=(base+(inks[0][c]+second*(inks[1][c]-inks[0][c]))*(red-base)/220-d[k+c])*mix;
 }
 g.putImageData(block,0,0);
 // Replace the wide stripe baked into the stadium with distant modules.
 g.drawImage(image,0,589,image.width,image.height-589,0,270,762,236);
 g.fillStyle="#1c2735";g.fillRect(0,268,762,5);
 cushions(g,284,4);
 if(stands.size>=9)stands.delete(stands.keys().next().value!);
 stands.set(key,canvas);
 return canvas;
}

export function wicket(g:Context,x:number,y:number,height:number,slope=0,sideOn=false){
 g.save();g.translate(x,y);g.scale(height/360,height/360);
 // Project the 228.6 mm width across the camera plane. Only square-leg
 // shots see foreshortening. A tilted end-on view retains the full spacing.
 const spread=sideOn?3:Math.abs(slope)>.19?38:49;
 // Square leg sees the stumps almost directly behind each other.

 if(!sideOn)g.transform(1,slope,0,1,0,0);
 g.lineCap="round";
 for(const i of [-1,0,1]){
  g.beginPath();g.moveTo(i*spread,sideOn?i*10:0);g.lineTo(i*spread+130,sideOn?12+i*10:12-slope*130);
  g.strokeStyle="#2b1b154d";g.lineWidth=6;g.stroke();
 }
 for(const i of [-1,0,1]){
  g.save();g.translate(i*spread,sideOn?i*10:0);
  const paint=g.createLinearGradient(-9,0,9,0);
  for(const [t,c] of [[0,"#301542"],[.18,"#8644a4"],[.36,"#c068b3"],[.63,"#7e2984"],[1,"#310f44"]] as const)paint.addColorStop(t,c);
  g.fillStyle=paint;g.beginPath();g.roundRect(-8,-359,16,360,3);g.fill();
  for(const h of [0,97,194,291]){
   g.fillStyle="#eee6efcf";g.fillRect(-8,-338+h,16,3);
   g.fillStyle="#ef79b2";g.fillRect(-8,-332+h,16,2);
  }
  g.fillStyle="#f5bdbf";g.fillRect(-8,-360,16,5);
  g.fillStyle="#2a1b40";g.fillRect(-8,-355,16,5);
  g.restore();
 }
 if(sideOn){
  g.fillStyle="#ffc47b";g.beginPath();g.roundRect(-9,-368,19,11,3);g.fill();
  g.restore();return;
 }
 for(const a of [-spread,0]){
  g.fillStyle="#a87850";g.fillRect(a,-365,spread,6);
  g.fillStyle="#ffcb75";g.fillRect(a+6,-367,spread-12,10);
  g.fillStyle="#fff2ce";g.fillRect(a+6,-367,spread-12,3);
 }
 g.restore();
}

export function isolateDelivery(g:Context){
 g.save();
 g.globalCompositeOperation="destination-in";
 g.fillStyle="#000";
 g.fill(new Path2D(foreground));
 g.restore();
}

export function portraitGround(g:Context,image:HTMLImageElement,pose:number,colours:readonly string[]){
 const source=stand(image,colours);
 g.save();g.filter="blur(4px) brightness(85%)";
 g.drawImage(source,110+pose%4*86,90,190,380,-10,-15,645,1284);
 g.restore();
}

// Camera, horizontal subject anchor, ground level and subject height.
// A foot line below the frame gives a telephoto crop. Use the silhouette
// height so that lifting the bat or crouching changes the framing naturally.
type Frame=[camera:"grass"|"crowd"|"end"|"square",x:number,y:number,height:number];
const frames:Frame[]=[
 ["grass",380,694,460],["end",392,684,508],["end",635,697,600],
 ["crowd",408,1320,1225],["grass",850,712,426],["end",808,678,478],
 ["crowd",350,1130,1030],["end",783,565,405],["grass",352,680,442],
 ["crowd",600,740,700],["square",272,668,349],["crowd",815,1280,1185],
 ["square",411,682,497],["grass",803,697,488],["end",380,589,349],
 ["grass",291,629,397],["grass",808,682,454],["grass",395,668,333],
 ["crowd",738,750,605],["grass",841,660,434],["crowd",364,1160,1060],
 ["grass",306,631,369],["crowd",799,735,558],["crowd",505,947,848],
 ["grass",798,691,487],["grass",370,700,436],["crowd",820,1220,1110],
 ["grass",779,1160,1040],["grass",785,680,485],["end",531,703,504],
 ["end",620,699,479],["end",752,697,492],["end",486,711,528],
 ["end",473,688,461],["grass",429,736,578],["crowd",319,991,890],
 ["grass",1004,717,485],["square",497,685,566],["square",451,675,581],
 ["square",445,686,400],["grass",380,552,248],["grass",402,603,237],
 ["grass",457,552,345],["crowd",535,790,725],["grass",828,653,386],
 ["crowd",789,1125,1010],["grass",881,647,354],["end",703,647,522],
 ["end",612,650,534],["crowd",508,1096,992]
];
export function usesStand(pose:number){
 return pose>=frames.length || frames[pose][0]==="crowd" || frames[pose][0]==="square";
}

export function groundSheet(pose:number){
 if(pose===36)return 26;
 return frames[pose]?.[0]==="grass" && pose!==42?31:32;
}

// Crop in scene coordinates before drawing the athlete, so a small player
// never makes a round trip through the resolution of the wide preview.
function framing(pose:number,camera:Frame[0],x:number,y:number,height:number,rear:boolean){
 const solo=![17,28,36,40,41,42].includes(pose);
 const tight=solo && camera==="grass" && y<=850;
 const full=y>850;
 const w=tight?Math.round(height*(pose===25?1.32:pose===19?1.23:.91))
  :pose===10?1200:pose===41?935:pose===28?1050:pose===36?714:pose===42?960:
   pose===18 || pose===43?1050:full?970:camera==="end"?982:842;
 const h=tight?Math.round(height*1.21):pose===40 || pose===41?550:
  pose===17 || pose===39 || pose===14?675:pose===10 || pose===12 || pose===22 || pose===37?760:850;
 // Keep space behind the bowler for the official and in front of a dive.
 const center=pose===28?600:pose===30 && !rear?689:pose===48?478:
  pose===41?420:x+(x<600?1:-1)*w*.09;
 const left=Math.max(0,Math.min(1200-w,Math.round(center-w/2)));
 const top=pose===10 || pose===14?82:Math.max(0,Math.min(850-h,Math.round(y-height*.52-h/2)));
 return {left,top,w,h};
}

// Keep grass detail at the feet and gradually lose focus into the distance.
// Only the clean background participates, so no colour bleeds off the player.
function focusGround(g:Context,focus:number){
 const {width:w,height:h}=g.canvas;
 const layer=document.createElement("canvas");layer.width=w;layer.height=h;
 const b=layer.getContext("2d")!;
 b.filter="blur(5px)";b.drawImage(g.canvas,0,0);
 b.filter="none";b.globalCompositeOperation="destination-in";
 const grad=b.createLinearGradient(0,0,0,h);
 grad.addColorStop(0,"#000");grad.addColorStop(focus*.58,"#0009");
 grad.addColorStop(focus,"#0000");grad.addColorStop(1,"#0003");
 b.fillStyle=grad;b.fillRect(0,0,w,h);
 g.save();g.resetTransform();g.drawImage(layer,0,0);g.restore();
}

function projectedShadow(g:Context,actor:HTMLCanvasElement,scale:number,x:number,y:number,high:boolean,foot:number,contactShadow:boolean,pointing:boolean){
 const shadow=document.createElement("canvas");
 shadow.width=actor.width;shadow.height=actor.height;
 const s=shadow.getContext("2d")!;
 s.drawImage(actor,0,0);s.globalCompositeOperation="source-in";
 s.fillStyle="#101020";s.fillRect(0,0,625,1254);
 g.save();g.translate(x,y);g.scale(scale,scale);
 for(const contact of [false,true]){
  if(contact && (!contactShadow || scale>1))continue;
  if(contact && pointing){
   // Locate each sole independently, including when the pose is mirrored.
   const soles=s.getImageData(0,foot-48,actor.width,49).data;
   g.save();g.fillStyle="#10102077";g.filter="blur(4px)";
   let start=-1,base=0;
   for(let col=0;col<=actor.width;col++){
    let row=48;
    while(row>=0 && (col===actor.width || soles[(row*actor.width+col)*4+3]<90))row--;
    if(row>=0){
     if(start<0)start=col;
     base=Math.max(base,row);
    }else if(start>=0){
     g.beginPath();g.ellipse((start+col-actor.width)/2,base-49,(col-start)*.53,10,0,0,Math.PI*2);g.fill();
     start=-1;base=0;
    }
   }
   g.restore();continue;
  }
  g.save();
  g.globalAlpha=contact ? .43 : pointing?.34:.47;
  g.filter=contact?"blur(2px)":pointing?"blur(7px)":high?"blur(2.3px)":"blur(4px)";
  if(contact){
   g.beginPath();g.rect(-350,-35,700,63);g.clip();
   g.transform(1,0,-.08,-.11,0,0);
  }else if(pointing){
   // Soften the long arm projection while preserving both shoe contacts.
   g.transform(1,0,-.18,.22,0,0);
  }else g.transform(1,0,-.32,high?.14:.062,0,0);
  g.drawImage(shadow,-312.5,-foot);g.restore();
 }
 g.restore();
}

// Cushions sit on the playing side of the run-off, separate from the
// fence. Draw in world order with sloped faces and a narrow base shadow.
function cushions(g:Context,base:number,h:number){
 g.save();
 g.translate(600,base);
 // The pickup camera is offset and rolled. Cover the entire diagonal
 // even when the anchor is near a corner.
 const reach=Math.hypot(g.canvas.width,g.canvas.height);
 const step=h*5.6;
 for(let i=-Math.ceil(reach/step);i*step<reach;i++){
  const x=i*step;
  g.save();g.translate(x,0);
  g.fillStyle="#13181380";g.fillRect(0,-h*.07,step,h*.19);
  g.fillStyle=i%3===1?"#d6d7d0":i%3===2?"#223969":"#284781";
  g.fill(new Path2D(`M0 0 L${h*.3} ${-h} h${step-1} L${step-1} 0Z`));
  g.fillStyle="#ffffff66";g.fillRect(h*.3,-h,step-1,h*.085);
  g.fillStyle="#131a2e99";
  g.fill(new Path2D(`M${step-1} 0 l${h*.3} ${-h} l${h*.28} ${h}Z`));
  g.fillStyle=i%3===1?"#274778":"#ffffff9c";
  for(let j=0;j<3;j++){
   g.save();g.translate(h*(2.1+j*.37),-h*.74);g.transform(1,0,-.55,1,0,0);
   g.fillRect(0,0,h*.21,h*.47);g.restore();
  }
  g.restore();
 }
 g.restore();
}

function boundaryPhoto(g:Context,source:HTMLCanvasElement){
 g.save();
 g.filter="brightness(84%) blur(1px)";
 g.drawImage(source,0,289,762,215,-6,414,1212,445);
 g.filter="brightness(80%) blur(3px)";
 g.drawImage(source,128,49,501,220,-6,-7,1212,537);
 g.translate(0,102);
 // Low perimeter hoarding with joints and a padded top rail.
 const wall=g.createLinearGradient(0,421,0,501);
 wall.addColorStop(0,"#566780");wall.addColorStop(.1,"#253651");wall.addColorStop(1,"#111b30");
 g.fillStyle=wall;g.fillRect(-8,420,1216,81);
 for(let x=-90;x<1200;x+=231){
  g.fillStyle="#070d16";g.fillRect(x,421,4,79);
  g.fillStyle="#b4c5e62e";g.fillRect(x+4,422,3,76);
 }
 g.fillStyle="#090e1799";g.fillRect(-6,498,1212,10);
 g.filter="brightness(90%) blur(.9px)";
 cushions(g,581,29);
 g.restore();
}

export function matchPhoto(actor:HTMLCanvasElement,image:HTMLImageElement,pose:number,rear:boolean,flip:boolean,colours:readonly string[],
 stadium:HTMLImageElement|null,support:HTMLImageElement|null,opposition:FanClub){
 const [camera,x,anchorY,preferred]:Frame=frames[pose];
 // Leave foreground room behind the wicket for the nearer umpire.
 const rearDelivery=rear && !!support && camera==="end" && (pose===1 || pose===5 || pose>=29);
 const y=rearDelivery?anchorY-53:anchorY;
 // Keep high blades and raised hands in frame for both atlases. A small
 // alpha scan also anchors the shadow to the actual sole of the planted foot.
 const mask=actor.getContext("2d")!.getImageData(0,0,625,1254).data;
 let top=3,bottom=mask.length-1;
 while(top<bottom && mask[top]<45)top+=4;
 while(bottom>top && mask[bottom]<45)bottom-=4;
 const airborne=[6,15,24,29,40,42,43,47].includes(pose);
 const foot=airborne?1170:Math.floor(bottom/2500);
 const high=camera==="grass" || camera==="end";
 const scale=Math.min(preferred/Math.max(1,foot-Math.floor(top/2500)),(Math.min(x,1200-x)-22)/281);
 const size=scale*1100;
 const result=document.createElement("canvas");
 const crop=framing(pose,camera,x,y,preferred,rear);
 const outputScale=Math.min(1254/crop.h,1880/crop.w);
 result.width=Math.round(crop.w*outputScale);result.height=Math.round(crop.h*outputScale);
 const g=result.getContext("2d")!;
 g.imageSmoothingQuality="high";
 g.scale(outputScale,outputScale);
 g.translate(flip?crop.left+crop.w-1200:-crop.left,-crop.top);
 const screen=g.getTransform();
 if(flip){g.translate(1200,0);g.scale(-1,1);}

 const dive=pose>=40 && pose<=43;
 const keeper=pose>=10 && pose<=15;
 const batting=(camera==="square" && !keeper && pose!==36) || pose===37;
 const end=camera==="end" || batting || pose===10;
 const rightWicket=[2,5,10,14,31,47].includes(pose) || (pose===30 && !rear) || ((pose===37 || pose===38) && rear);
 const sign=rightWicket?1:-1;
 const square=camera==="square";
 const delivery=(pose>=29 && pose<=33) || pose===47 || pose===48;
 // Looking over the umpire's shoulder, the strip continues away from
 // the camera. Only reverse the ground for the nine bowling-end shots.
 const offset=pose===37?.325:pose===38?.33:batting?.38:delivery?(pose===30?(rear?.29:.34):pose===48?.31:pose===47?.295:.245):.295;
 // The drive is seen from near the bowler's end. Rotate the strip and
 // both creases together. The rear camera looks along the reverse axis.
 const drive=pose===2;
 const heading=20*Math.PI/180;
 const depth=.34;
 const driveCross=-Math.tan(heading)/depth;
 const wx=drive?x+(rear?-1:1)*119:x+sign*(keeper?(pose===10?285:rear?190:294):size*offset);
 const wy=rearDelivery?y+(pose===47 || pose===29?-12:pose===33?46:27):drive?y+(rear?81:-104):keeper?y+(rear && pose!==10?-24:pose===14?118:8):square?y:pose===37?y-17:pose===47?y+(rear?-49:38):pose===48?y-11:delivery?y-36:y-66;
 const reverseEnd=rear && !square;
 // A side-on stride travels across the frame. Project both crease axes
 // and the edge of the strip in the same direction as the front foot.
 const cross=drive?driveCross:!support || keeper?0:rearDelivery?sign*.67:rear?sign*1.48:pose===48?1.65:pose===30?-.98:pose===47?-.95:pose===31?-.85:delivery?.6:-sign*.27;
 const slope=drive?depth*Math.tan(heading):square?-sign*.205:cross?-.063*cross:sign*.034;
 g.save();
 if(cross && support && !keeper){g.translate(wx,wy);g.transform(1,slope,0,1,0,0);g.translate(-wx,-wy);}
 if(!rearDelivery && pose%3===1){g.translate(1200,0);g.scale(-1,1);}
 if(drive){
  g.translate(wx,wy);g.transform(1,slope,cross,1+cross*slope,0,0);
  g.filter="brightness(87%) saturate(70%)";
  if(rear)g.scale(-1,-1);
  g.drawImage(image,-1830,-1220,3660,rear?2220:2000);
 }else if(rearDelivery){
  // The turf image has outfield at its top and pitch at its bottom.
  // Anchor the reversed grass transition just beyond the official.
  const h=1900;
  g.translate(600,wy+113);
  g.scale(-1,-1);
  g.filter="brightness(85%) saturate(68%)";
  g.drawImage(image,-.75*h,-.50*h,1.5*h,h);
  // Recede along the same axis as the return creases, with a narrow
  // feather at the edge where the cut strip meets the longer grass.
  g.translate(600-wx,113);
  for(const side of [-1,1]){
   g.save();
   const edge=(v:number)=>side*size*.97+v*(cross-side*.15);
   g.beginPath();g.moveTo(edge(-300),-300);g.lineTo(edge(1000),1000);
   g.lineTo(side*2200,1000);g.lineTo(side*2200,-300);g.closePath();
   g.strokeStyle="#61634375";g.lineWidth=14;g.filter="blur(5px)";g.stroke();
   g.clip();
   g.filter="brightness(87%) saturate(60%)";
   g.drawImage(image,0,0,image.width,image.height*.38,-1200,-300,2400,1300);
   g.restore();
  }
 }else if(pose===18 && !rear){
  boundaryPhoto(g,stand(stadium!,colours));
 }else if(pose===36){
  g.filter="brightness(90%)";
  g.drawImage(image,0,0,1200,850);
 }else if(camera==="crowd"){
  const source=stand(stadium!,colours);
  const zoom=pose===43?1.56:y>850?1.12+.055*(pose%4):1.24;
  g.filter=y>850?"blur(3.8px) brightness(89%)":"blur(3px) brightness(78%)";
  g.drawImage(source,(1200-1300*zoom)*(.22+.24*(pose%3)),pose===43?-306:y>850?-87:-172,1300*zoom,860*zoom);
 }else{
  const turf=groundSheet(pose)===31;
  const zoom=pose===42?1.36:cross?1.4:high?1.03+(pose%5)*.047:1.05+.04*(pose%4);
  const w=1290*zoom,h=860*zoom;
  const dy=pose===42?585-h*.518:square?y-h*.66:camera==="end"?wy-h*.72:(850-h)*.48;
  g.filter=y>850?"blur(6px) brightness(72%) saturate(72%)":turf?"brightness(82%) saturate(68%)":"brightness(85%) saturate(68%)";
  g.drawImage(image,(1200-w)*(.28+.17*(pose%4)),pose===42 || cross?Math.max(855-h+Math.abs(slope)*Math.max(wx,1200-wx),dy):Math.min(0,Math.max(850-h,dy)),w,h);
  if(square){
   // Feather the outfield into the far boundary well above the strip.
   const far=document.createElement("canvas");far.width=1200;far.height=570;
   const f=far.getContext("2d")!;
   f.filter="blur(2px) brightness(87%)";
   const source=stand(stadium!,colours);
   if(pose===10){
    f.drawImage(source,0,289,762,210,-5,276,1210,305);
    f.drawImage(source,0,65,762,204,-5,-5,1210,290);
    f.fillStyle="#162133";f.fillRect(-4,282,1208,16);
    f.filter="blur(1px) brightness(83%)";
    cushions(f,322,6);
   }else f.drawImage(source,-49,-(pose%4)*34-104,1300,863);
   f.filter="none";f.globalCompositeOperation="destination-in";
   const blend=f.createLinearGradient(0,402,0,565);
   blend.addColorStop(0,"white");blend.addColorStop(1,"transparent");
   f.fillStyle=blend;f.fillRect(0,0,1200,570);
   g.filter="none";g.drawImage(far,0,0);
  }
 }
 g.restore();
 if(y<=850 && camera!=="crowd")focusGround(g,Math.min(.98,(y-crop.top)/crop.h));
 if(pose===42){
  // The camera looks back past the striker's end at the keeper.
  g.save();g.filter="blur(2px)";
  g.strokeStyle="#fffee2b0";g.lineWidth=5;
  g.beginPath();g.moveTo(0,766);g.lineTo(1199,817);g.stroke();
  g.beginPath();g.moveTo(692,704);g.lineTo(568,850);g.stroke();
  wicket(g,149,772,277,.043);g.restore();
 }
 if(pose===10){
  // The pitch runs horizontally to the right. The popping crease is
  // 1.22 m in front of the stumps and runs through the batter's stance.
  g.save();g.filter="blur(.75px)";
  g.strokeStyle="#fffde4ce";g.lineWidth=4;
  for(const line of [wx,wx+316]){
   const half=line===wx?95:130;
   g.beginPath();g.moveTo(line,wy-half);g.lineTo(line,wy+half);g.stroke();
  }
  for(const side of [-1,1]){
   g.beginPath();g.moveTo(wx-157,wy+side*95);g.lineTo(wx+316,wy+side*95);g.stroke();
  }
  g.restore();
 }else if(end){
  g.save();
  // At square leg the crease recedes along the same line as the stumps.
  // A keeper stands behind the striker, with space to take the delivery.
  const half=square?294:Math.min(556,size*.86);
  const distance=drive?101:keeper?(square?316:93):size*(square?.56:.19);
  const forward=(reverseEnd?-distance:distance)/Math.sqrt(1+.35*cross*cross);
  const across=forward*cross;
  g.filter="blur(1px)";g.strokeStyle="#fffde4ba";g.lineWidth=high?4:3;
  for(const d of [0,1]){
   const cx=wx+(square?(keeper?1:-1)*sign*distance*d:across*d);
   const cy=wy+(square?0:(forward+across*slope)*d);
   g.beginPath();g.moveTo(cx-half,cy-half*slope);g.lineTo(cx+half,cy+half*slope);g.stroke();
  }
  if(!square){
   for(const dir of [-1,1]){
    const u=wx+dir*half*.8,v=wy+(u-wx)*slope;
    g.beginPath();g.moveTo(u-dir*12-.68*across,v-(forward+across*slope)*.68);
    g.lineTo(u+dir*19+across,v+forward+across*slope);g.stroke();
   }
  }
  g.restore();
 }
 if(pose===28){
  g.save();g.translate(205,716);g.scale(1.25,1.25);
  g.filter="blur(3px)";g.fillStyle="#1713298c";
  g.beginPath();g.ellipse(6,9,16,4,0,0,Math.PI*2);g.fill();
  g.filter="blur(.65px)";
  const leather=g.createRadialGradient(-4,-5,1,0,0,11);
  leather.addColorStop(0,"#fff");leather.addColorStop(.65,"#e3e1d5");leather.addColorStop(1,"#878678");
  g.fillStyle=leather;g.beginPath();g.arc(0,0,10,0,Math.PI*2);g.fill();g.restore();
 }
 if(pose===18 && rear){
  // From the stands the boundary is between the camera and the catch.
  g.save();g.filter="blur(1px)";cushions(g,835,33);g.restore();
 }
 if(pose===17){
  g.save();g.translate(x,y+63);g.rotate(-.095);
  g.filter="blur(1px)";
  cushions(g,0,24);
  g.restore();
 }
 // The actor canvas is already mirrored. Undo just that transform when
 // compositing so the camera, lettering and bowling hand stay consistent.
 const sx=flip?1200-x:x;
 g.save();g.setTransform(screen);
 projectedShadow(g,actor,scale,sx,y,high,foot,!airborne && pose!==22 && pose!==18,pose===21);
 g.restore();
 if(pose===22 && !rear){
  g.save();g.filter="blur(4px)";g.fillStyle="#10132566";
  for(const side of [-1,1]){
   g.beginPath();g.ellipse(x+side*41,y+(side<0?-16:-2),30,5,0,0,Math.PI*2);g.fill();
  }
  g.restore();
 }
 if(pose===12 && !rear){
  // The stride lands on the leading heel while the trailing toe lifts off.
  g.save();g.fillStyle="#17112166";g.filter="blur(3px)";
  g.beginPath();g.ellipse(x+size*.119,y-2,size*.051,5,-.07,0,Math.PI*2);g.fill();
  g.fillStyle="#1711213d";
  g.beginPath();g.ellipse(x-size*.124,y-7,size*.07,6,-.05,0,Math.PI*2);g.fill();g.restore();
 }
 const sticks=()=>wicket(g,wx,wy,keeper?(pose===10?197:rear?159:189):size*(batting?.34:.355),slope,pose===10);
 const official=()=>{
  if(!support)return;
  const back=reverseEnd;
  const base=rearDelivery?Math.min(835,wy+177):Math.min(813,wy+(back?95:-108));
  const height=Math.min(rearDelivery?635:base-35,size*(rear?1.05:.85));
  // Stand on the extension of the pitch through middle stump.
  const center=wx+cross*(base-wy);
  g.save();
  g.fillStyle="#14132068";g.filter="blur(5px)";
  g.beginPath();g.ellipse(center+48,base-3,height*.26,8,-.06,0,Math.PI*2);g.fill();
  g.filter="blur(1.2px) brightness(86%)";
  // Face down the pitch from behind middle stump. Keep the official
  // upright even when the projected crease is oblique.
  const half=support.naturalWidth/2;
  const width=height*half/(support.naturalHeight-20);
  g.translate(center,base);
  if(back?center>wx:cross<0)g.scale(-1,1);
  g.drawImage(support,back?half:0,0,half,support.naturalHeight,-width/2,-height,width,height);
  g.restore();
 };
 if(support && !keeper && !reverseEnd)official();
 if(end && (!keeper || rear) && !(drive && rear))sticks();
 g.save();g.setTransform(screen);
 g.drawImage(actor,sx-312.5*scale,y-foot*scale,625*scale,1254*scale);
 g.restore();
 if((end && keeper && !rear) || (drive && rear))sticks();
 if(support && !keeper && reverseEnd)official();
 if(support && pose===10){
  const batter=oppositionBatter(support,opposition);
  const bx=wx+316,by=wy+3,bh=526,bw=bh*batter.width/batter.height;
  g.save();g.fillStyle="#19172970";g.filter="blur(5px)";
  g.beginPath();g.ellipse(bx+56,by-6,bw*.75,10,-.055,0,Math.PI*2);g.fill();
  g.filter="brightness(89%)";g.drawImage(batter,bx-bw/2,by-bh,bw,bh);g.restore();
 }
 const radius=Math.max(crop.h,crop.w);
 const shade=g.createRadialGradient(x,y-preferred*(dive?.35:.48),radius*.12,crop.left+crop.w/2,crop.top+crop.h/2,radius*.72);
 shade.addColorStop(0,"#12203200");shade.addColorStop(1,"#07152d75");
 g.fillStyle=shade;g.fillRect(0,0,1200,850);
 return result;
}
