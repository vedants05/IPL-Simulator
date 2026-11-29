type Point = { x: number; y: number };

type AccessoryFit = {
  eye: number;
  faceWidth: number;
  ears: readonly [Point, Point];
};

function paintGlasses(ctx: CanvasRenderingContext2D, id: number, eye: number, faceWidth: number) {
  const wire = id === 6;
  const lensOffset = .111 * faceWidth;
  const lensWidth = .083 * faceWidth;
  const lensHeight = id === 1 ? .069 : .056;
  const rim = wire ? "#aba5a0" : "#292827";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = rim;
  ctx.lineWidth = wire ? .004 : .010;

  for (const side of [-1, 1]) {
    const centre = .5 + side * lensOffset;
    ctx.beginPath();
    ctx.moveTo(centre + side * lensWidth, eye - .019);
    ctx.lineTo(.5 + side * .255 * faceWidth, eye - .014);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(.5 - lensOffset + lensWidth, eye);
  ctx.quadraticCurveTo(.5, eye - .027, .5 + lensOffset - lensWidth, eye);
  ctx.stroke();

  const lensColour = ctx.createLinearGradient(0, eye - lensHeight, 0, eye + lensHeight);
  lensColour.addColorStop(0, "rgba(219,234,243,.15)");
  lensColour.addColorStop(.45, "rgba(207,223,232,.03)");
  lensColour.addColorStop(1, "rgba(128,165,183,.08)");

  for (const side of [-1, 1]) {
    const x = .5 + side * lensOffset;
    ctx.beginPath();
    if (id === 1) {
      ctx.ellipse(x, eye + .007, lensWidth, lensHeight, 0, 0, Math.PI * 2);
    } else {
      ctx.roundRect(x - lensWidth, eye - lensHeight, lensWidth * 2, lensHeight * 2, .021);
    }
    ctx.fillStyle = lensColour;
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = wire ? .0035 : .0065;
    ctx.stroke();
    ctx.strokeStyle = wire ? "#ddd6ce" : "#68605a";
    ctx.lineWidth = .0022;
    ctx.beginPath();
    ctx.moveTo(x - lensWidth * .52, eye - lensHeight + .004);
    ctx.quadraticCurveTo(x, eye - lensHeight - .001, x + lensWidth * .51, eye - lensHeight + .004);
    if (id !== 1) ctx.stroke();
  }
}

function paintSportSunglasses(ctx: CanvasRenderingContext2D, eye: number, faceWidth: number) {
  ctx.translate(.5, eye);
  ctx.scale(faceWidth, 1);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#1b2025";
  ctx.lineWidth = .016;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * .214, -.037);
    ctx.quadraticCurveTo(side * .24, -.035, side * .264, -.011);
    ctx.stroke();
  }

  const shield = new Path2D();
  shield.moveTo(-.226, -.041);
  shield.bezierCurveTo(-.145, -.075, .145, -.075, .226, -.041);
  shield.quadraticCurveTo(.225, .011, .196, .047);
  shield.quadraticCurveTo(.161, .085, .070, .077);
  shield.bezierCurveTo(.038, .074, .033, .033, 0, .031);
  shield.bezierCurveTo(-.033, .033, -.038, .074, -.070, .077);
  shield.quadraticCurveTo(-.161, .085, -.196, .047);
  shield.quadraticCurveTo(-.225, .011, -.226, -.041);
  shield.closePath();

  const mirror = ctx.createLinearGradient(-.13, -.066, .11, .085);
  mirror.addColorStop(0, "#243858");
  mirror.addColorStop(.32, "#4d7593");
  mirror.addColorStop(.47, "#3e657d");
  mirror.addColorStop(.71, "#233449");
  mirror.addColorStop(1, "#171e2b");
  ctx.fillStyle = mirror;
  ctx.fill(shield);
  ctx.lineWidth = .0035;
  ctx.stroke(shield);

  ctx.beginPath();
  ctx.moveTo(-.226, -.041);
  ctx.bezierCurveTo(-.145, -.075, .145, -.075, .226, -.041);
  ctx.lineWidth = .011;
  ctx.stroke();
  ctx.strokeStyle = "#495764";
  ctx.lineWidth = .0025;
  ctx.beginPath();
  ctx.moveTo(-.204, -.045);
  ctx.bezierCurveTo(-.124, -.069, .124, -.069, .204, -.045);
  ctx.stroke();
}

function paintStud(ctx: CanvasRenderingContext2D, { x, y }: Point) {
  const silver = ctx.createRadialGradient(x - .003, y - .004, 0, x, y, .013);
  silver.addColorStop(0, "#faf9ee");
  silver.addColorStop(.55, "#c1c8cf");
  silver.addColorStop(1, "#777d85");
  ctx.beginPath();
  ctx.arc(x, y, .012, 0, Math.PI * 2);
  ctx.fillStyle = silver;
  ctx.fill();
  ctx.strokeStyle = "#79787a";
  ctx.lineWidth = .0025;
  ctx.stroke();
}

export function paintFaceAccessory(ctx: CanvasRenderingContext2D, size: number, accessory: number, fit: AccessoryFit) {
  ctx.save();
  ctx.scale(size, size);
  if (accessory === 4 || accessory === 5) {
    if (accessory === 5) paintStud(ctx, fit.ears[0]);
    paintStud(ctx, fit.ears[1]);
  } else if (accessory === 7) paintSportSunglasses(ctx, fit.eye, fit.faceWidth);
  else paintGlasses(ctx, accessory, fit.eye, fit.faceWidth);
  ctx.restore();
}
