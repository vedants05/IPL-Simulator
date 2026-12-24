type Collar = "round" | "polo" | "v" | "stand" | "split";
type Kit = {
  body: string;
  sleeve: string;
  neck: string;
  trim: string;
  cut: Collar;
  shoulder: number;
};

export const profileKits: Record<string, Kit> = {
  MI:   { body: "#0756ab", sleeve: "#123878", neck: "#102f63", trim: "#edbd61", cut: "stand", shoulder: 19 },
  CSK:  { body: "#ffcb22", sleeve: "#ecad19", neck: "#ffda42", trim: "#145896", cut: "polo", shoulder: 24 },
  KKR:  { body: "#44256e", sleeve: "#311d54", neck: "#25183e", trim: "#e6ba70", cut: "v", shoulder: 13 },
  RCB:  { body: "#20212a", sleeve: "#b91e30", neck: "#171820", trim: "#d5a451", cut: "v", shoulder: 19 },
  DC:   { body: "#134389", sleeve: "#ca263c", neck: "#132c5b", trim: "#ed394b", cut: "round", shoulder: 36 },
  SRH:  { body: "#f56b1a", sleeve: "#252029", neck: "#201e26", trim: "#ff9036", cut: "split", shoulder: 26 },
  PBKS: { body: "#b41027", sleeve: "#214589", neck: "#901227", trim: "#f3ce91", cut: "polo", shoulder: 14 },
  RR:   { body: "#142458", sleeve: "#192a61", neck: "#101e48", trim: "#ff76ac", cut: "split", shoulder: 25 },
  GT:   { body: "#15243e", sleeve: "#254561", neck: "#112032", trim: "#d2ad63", cut: "stand", shoulder: 15 },
  LSG:  { body: "#154096", sleeve: "#11357d", neck: "#102b66", trim: "#efbd58", cut: "round", shoulder: 17 },
};

export function profileJerseyStyle(playerId: string) {
  let hash = 0;
  for (const character of playerId) hash = (Math.imul(31, hash) + (character.codePointAt(0) ?? 0)) >>> 0;
  return hash % 10;
}

type Brush = string | CanvasGradient;

// Portraits crop the top of the same continuous textile used by action shots.
export const jerseyHeight = 832;

export function drawProfileJersey(ctx: CanvasRenderingContext2D, club: string, primary: string, secondary: string, style: number) {
  const kit = profileKits[club] ?? { body: primary, sleeve: secondary, neck: primary, trim: secondary, cut: "round", shoulder: 18 };
  const { body, sleeve, neck, trim } = kit;
  const cut = style === 8 ? "round" : style === 9 ? "stand" : kit.cut;
  const fill = (path: string, colour: Brush) => {
    ctx.fillStyle = colour;
    ctx.fill(new Path2D(path));
  };
  const stroke = (path: string, colour: Brush, width: number) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.stroke(new Path2D(path));
  };
  const mirror = (paint: () => void) => {
    paint();
    ctx.save();
    ctx.translate(384, 0);
    ctx.scale(-1, 1);
    paint();
    ctx.restore();
  };
  ctx.save();
  ctx.lineJoin = "round";
  const opening = cut === "v" ? "Q260 365 192 409 Q124 365 117 327"
    : "C265 416 119 416 117 327";
  const silhouette = new Path2D("M117 327 Q104 322 96 339 Q62 357 -5 387 V832 H389 V387 Q322 357 288 339 Q280 322 267 327 " + opening + " Z");
  ctx.clip(silhouette);
  if (club === "RR") {
    const fade = ctx.createLinearGradient(0, 373, 0, 508);
    fade.addColorStop(0, body);
    fade.addColorStop(.36, "#453379");
    fade.addColorStop(.8, "#e43786");
    fade.addColorStop(1, "#ec438d");
    ctx.fillStyle = fade;
  } else {
    ctx.fillStyle = body;
  }
  ctx.fillRect(0, 320, 384, jerseyHeight - 320);

  // Knit graphics sit underneath seams, sleeve inserts and collar ribbing.
  switch (club) {
    case "SRH":
      // Staggered charcoal and ember bolts, with a clear band at the collar.
      for (let y = 380; y < jerseyHeight; y += 93) {
        for (let x = -40 + (y % 2) * 26; x < 430; x += 52) {
          fill(`M${x} ${y} l-22 57 17 -8 -22 55 46 -77 -18 8 15 -35 Z`, "#49172b99");
          stroke(`M${x+15} ${y+5} l-8 21 14 -7 -28 53`, "#ffca585e", 5);
        }
      }
      break;
    case "RR":
      for (let y = 384; y < jerseyHeight; y += 44) {
        for (let x = (y % 88 ? 16 : -16); x < 420; x += 64) {
          stroke(`M${x} ${y} q32 -42 64 0 q-32 42 -64 0 Z m16 0 q16 -25 32 0 q-16 25 -32 0 Z`, "#ffcee45c", 3);
          fill(`M${x+32} ${y-6} l5 6 -5 6 -5 -6 Z`, "#77185577");
        }
      }
      break;
    case "DC":
      for (let y = 374; y < jerseyHeight; y += 49) {
        fill(`M0 ${y} l192 71 192 -71 v24 l-192 65 -192 -65 Z`, "#041e508a");
        stroke(`M0 ${y} l192 71 192 -71`, "#54aaff66", 4);
      }
      break;
    case "MI":
      for (let i = 0; i < 17; i++) {
        stroke(`M-20 ${391+i*37} C115 ${270+i*37} 173 ${650+i*21} 410 ${323+i*29}`, i%5===0?"#ffce716b":"#65c8ff62", i%5===0?4:9);
      }
      break;
    case "CSK":
      for (let i = 0; i < 20; i++) {
        fill(`M65 820 Q${18*i} 574 ${i*35-220} 328 Q${18*i+20} 565 65 820`, "#de690054");
      }
      break;
    case "KKR":
      for (let y = 378; y < jerseyHeight; y += 84) {
        for (let x = -18; x < 405; x += 60) {
          fill(`M${x} ${y} l30 42 -30 42 Z`, "#ac72e358");
          stroke(`M${x} ${y} l30 42 -30 42 -30 -42 Z`, "#d4a5ff4f", 3);
        }
      }
      break;
    case "PBKS":
      for (let x = 0; x <= 384; x += 48) {
        for (let y = 362; y < jerseyHeight; y += 108) {
          fill(`M${x} ${y} l22 32 -22 72 -22 -72 Z`, "#ff52616e");
          fill(`M${x} ${y} v104 l-22 -72 Z`, "#74051786");
        }
      }
      break;
    case "GT":
      for (let y = 360; y < jerseyHeight; y += 80) {
        for (let x = -48; x < 420; x += 92) {
          stroke(`M${x} ${y} h46 l23 40 -23 40 h-46 l-23 -40 Z m69 40 h23`, "#64acda55", 4);
        }
      }
      mirror(() => fill("M5 419 L131 577 85 557 174 746 40 520 88 537 Z", "#d2ad6399"));
      break;
    case "RCB": {
      const flare = ctx.createLinearGradient(0, 430, 0, 830);
      flare.addColorStop(0, "#b91e3000");
      flare.addColorStop(1, "#b91e30db");
      ctx.fillStyle = flare;
      ctx.fillRect(0, 430, 384, 402);
      for (let y = 400; y < jerseyHeight; y += 42) {
        stroke(`M0 ${y} L192 ${y+104} L384 ${y}`, "#080a1955", 16);
      }
      break;
    }
    case "LSG":
      for (let x = 72; x < 384; x += 80) {
        fill(`M${x-20} 320 h40 v512 h-40 Z`, "#cf1e39");
        stroke(`M${x-20} 320 v512 m40 0 v-512`, "#efbd58aa", 2);
      }
      break;
  }
  mirror(() => {
    const depth = kit.shoulder + (style % 5 - 2) * 2;
    const seam = `M-5 ${387 + depth} Q52 ${365 + depth} 111 ${331 + depth}`;
    fill(seam + " L119 312 H-5 Z", sleeve);
    if (club === "CSK") {
      fill(seam + " L119 312 H-5 Z", "#515943");
      fill("M0 389 l39 -18 10 8 -18 9 -8 -3 -17 15 Z M62 360 l23 -10 12 6 -14 9 -13 -1 Z", "#889060");
    }
    if (club === "DC" || club === "RR") {
      fill("M-5 375 L60 359 C36 405 24 483 0 539 H-5 Z", sleeve);
      stroke("M60 359 C36 405 24 483 0 539", trim, 3);
    }
    if (club === "SRH") {
      fill("M0 403 L96 352 54 387 76 381 0 439 Z", sleeve);
    }
    stroke(seam, trim, 3.5);
    if (club === "MI" || club === "GT" || style >= 5) {
      ctx.save();
      ctx.translate(0, 7);
      stroke(seam, trim, 1.6);
      ctx.restore();
    }
    if (club === "RCB" || club === "KKR") {
      stroke("M15 466 Q38 410 97 373", "#ffffff12", 9);
      stroke("M18 466 Q41 410 100 373", "#07081044", 3);
    }
  });

  const rim = "M267 327 " + opening;
  stroke(rim, "#080d1999", 39);
  stroke(rim, neck, 34);
  stroke(rim, trim, cut === "v" ? 6 : 4);
  if (cut === "split") {
    fill("M177 389 L192 427 207 389 Z", neck);
    stroke("M178 393 L192 426 206 393", trim, 3);
  }
  if (cut === "polo" || cut === "stand") {
    fill("M178 394 H206 V454 H178 Z", "#0e0e222e");
    fill("M181 395 H203 V451 H181 Z", neck);
    stroke("M201 399 V451 H182", "#ffffff42", 1.5);
    for (const y of [410, 435]) {
      ctx.beginPath();
      ctx.arc(192, y, 4.8, 0, 2 * Math.PI);
      ctx.fillStyle = "#11142299";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(192, y - 1, 3.4, 0, 2 * Math.PI);
      ctx.fillStyle = cut === "polo" ? "#fff3d7" : trim;
      ctx.fill();
    }
    if (cut === "polo") mirror(() => {
      fill("M114 324 Q115 365 174 395 L128 416 88 350 Z", "#0b122b66");
      fill("M114 324 Q115 365 174 395 L130 409 90 346 Z", neck);
      stroke("M94 347 L132 404 168 394", trim, 3);
    });
  }
  const shade = ctx.createLinearGradient(0, 0, 384, 0);
  for (const [position, colour] of [
    [0, "#05082055"], [.12, "#ffffff0b"], [.22, "#09112730"], [.31, "#ffffff09"],
    [.5, "#10152c19"], [.69, "#ffffff09"], [.78, "#09112730"], [.88, "#ffffff0b"], [1, "#05082055"],
  ] as const) shade.addColorStop(position, colour);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 320, 384, jerseyHeight - 320);
  ctx.restore();
}
