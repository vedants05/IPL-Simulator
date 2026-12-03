// Run with Electron against a production game server using the bundled roster.
// The in-memory browser partition never opens or changes the user's saves.
const { app, BrowserWindow, session } = require("electron");
const { performance } = require("node:perf_hooks");
const fs = require("node:fs");
const path = require("node:path");
const origin = "http://127.0.0.1:" + Number(process.argv.slice(2).find(arg => /^\d+$/.test(arg)) || 47837);

// Add match summaries and individual batting/bowling logs of the kind kept
// after season rollover. All figures in this stress fixture are synthetic.
function makeLongSave() {
  const state = JSON.parse(JSON.stringify(window.__getGameStoreState()));
  const teams = Object.values(state.teams);
  const start = state.currentSeason;
  state.careerSeasonArchives = Array.from({ length: 12 }, (_, index) => {
    const season = start + index;
    const playerMatchLogs = {};
    const fixtures = Array.from({ length: 74 }, (_, i) => {
      const a = teams[(i + index) % 10], b = teams[(i + index + 1 + Math.floor(i / 10)) % 10];
      const id = "fixture-" + season + "-" + i;
      const date = new Date(Date.UTC(season, 2, 23 + i)).toISOString().slice(0, 10);
      for (const team of [a, b]) {
        team.squad.slice(0, 11).forEach((playerId, n) => {
          (playerMatchLogs[playerId] ??= []).push({ id, date, batting: n < 7 ? "25 (18)" : "DNB", bowling: n > 5 ? "1/32 (4)" : "" });
        });
      }
      return { id, date, matchNumber:i+1, teamA:a.id, teamB:b.id, played:true, winner:a.id, battingFirstTeamId:a.id,
        scoreA:{runs:180,wickets:7,overs:20}, scoreB:{runs:179,wickets:8,overs:20} };
    });
    return {season, fixtures:fixtures.slice(-4), timelineFixtures:fixtures, playerStats:{}, standings:[], playerMatchLogs};
  });
  state.simulatedLeagueHistory = state.careerSeasonArchives.map(archive => {
    const final = archive.fixtures.at(-1);
    const honour = teamId => ({teamId, name:state.players[state.teams[teamId].squad[0]].name});
    return { season:archive.season, championTeamId:final.teamA, runnerUpTeamId:final.teamB,
      orangeCap:honour(final.teamA), purpleCap:honour(final.teamB), source:"career" };
  });
  state.currentSeason = start + 12;
  state.currentDate = state.currentSeason + "-04-25";
  state.auction.season = state.currentSeason;
  state.auction.phase = "completed";
  return JSON.stringify({state,version:0});
}

async function squadOpen(presentation) {
  localStorage.setItem("ipl-player-profile-presentation", presentation);
  window.dispatchEvent(new Event("ipl-player-profile-presentation-changed"));
  const until = Date.now() + 15000;
  const frame = () => new Promise(requestAnimationFrame);
  let row;
  while (!(row = document.querySelector(".squad-overview-row")) && Date.now() < until) await frame();
  if (!row) throw new Error("Squad overview did not open at " + location.pathname + location.search + ": " + document.body.innerText.slice(0, 1000));
  const name = row.querySelector(".truncate").textContent.trim();
  const start = performance.now();
  row.click();
  while (Date.now() < until) {
    await frame();
    if (presentation === "page" && !location.pathname.startsWith("/game/players/")) continue;
    const headings = [...document.querySelectorAll("h3")];
    if (headings.some(el => el.textContent.trim() === name && el.getClientRects().length)) {
      await frame();
      return {name, ms:Math.round(performance.now() - start)};
    }
  }
  throw new Error("Player did not open from squad: " + name);
}

async function measureProfile({ kind, id, name }, click) {
  const url = "/game/" + kind + "/" + encodeURIComponent(id);
  const start = performance.now();
  if (click) {
    const shell = document.querySelector("main.game-main");
    const link = document.createElement("a");
    link.href = url;
    shell.append(link);
    link.click();
    link.remove();
  }
  const selector = { players: "h3", staff: "h2", teams: "h1", stadiums: "h1" }[kind];
  while (performance.now() - start < 8000) {
    await new Promise(requestAnimationFrame);
    const main = document.querySelector("main.game-main");
    if (location.pathname !== url || !main || main.getAttribute("aria-busy") === "true") continue;
    const heading = [...main.querySelectorAll(selector)].find(node => node.textContent.trim() === name && node.getClientRects().length);
    if (heading && main.innerText.length > name.length + 150) {
      await new Promise(requestAnimationFrame);
      return performance.now() - start;
    }
  }
  throw new Error("Profile did not paint: " + url + " " + name + " " + document.body.innerText.slice(0, 500));
}

async function main() {
  const privateSession = session.fromPartition("profile-timing");
  privateSession.webRequest.onBeforeRequest((request, done) => done({
    cancel: /^https?:/.test(request.url) && new URL(request.url).origin !== origin,
  }));
  await privateSession.cookies.set({ url: origin, name: "ipl-guest", value: "1" });
  const win = new BrowserWindow({ show: false, width: 1484, height: 822, webPreferences: { session: privateSession, offscreen: true, backgroundThrottling: false, sandbox: true } });
  win.webContents.on("console-message", (_event, level, message) => { if (level >= 3) console.error("Renderer:", message); });
  win.webContents.setFrameRate(60);
  const evaluate = script => win.webContents.executeJavaScript(script);
  await win.loadURL(origin);
  console.log("Creating private career");
  await evaluate(`(async () => {
    const deadline = Date.now() + 15000;
    while (!window.__getGameStoreState || !document.querySelector('a[href="/setup"]')) {
      if (Date.now() > deadline) throw new Error("Career setup unavailable: " + document.body.innerText.slice(0, 250));
      await new Promise(r => setTimeout(r, 20));
    }
    await window.__getGameStoreState().initNewGame("MI");
  })()`);
  const profiles = await evaluate(`(async () => {
    const state = window.__getGameStoreState();
    localStorage.setItem("ipl_continued_to_season_" + state.saveId, "true");
    const staff = await (await fetch("/api/staff")).json();
    return [
      ...Object.values(state.players).map(p => ({ kind: "players", id:p.id, name:p.name })),
      ...Object.values(state.retiredPlayerSnapshots).filter(p => !state.players[p.id]).map(p => ({ kind:"players", id:p.id, name:p.name, retired:true })),
      ...staff.members.map(p => ({ kind:"staff", id:p.id, name:state.careerStaff.contracts[p.id]?.fullName ?? p.full_name })),
      ...Object.values(state.careerStaff.generatedProfiles).filter(p => !staff.members.some(m => m.id === p.id)).map(p => ({ kind:"staff", id:p.id, name:p.full_name })),
      ...Object.values(state.teams).map(t => ({ kind:"teams", id:t.id, name:t.name }))
    ];
  })()`);
  const venues = fs.readFileSync(path.resolve(__dirname, "../lib/data/pitchCurator.ts"), "utf8");
  for (const match of venues.matchAll(/id: "([^"]+)",\s+teamId: "[^"]+",\s+name: "([^"]+)",\s+location:/g)) {
    profiles.push({kind:"stadiums", id:match[1], name:match[2]});
  }
  if (!profiles.some(p => p.kind === "stadiums")) throw new Error("Venue list missing");
  if (process.argv.includes("--long")) {
    const save = await evaluate("(" + makeLongSave.toString() + ")()");
    // Leave the game before writing the fixture so no pending game update
    // can overwrite it. The first direct open also exercises legacy loading.
    await win.loadURL(origin + "/api/teams");
    await evaluate(`new Promise((resolve,reject) => {
      const request = indexedDB.open("ipl-simulator-game-state",1);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("saves","readwrite");
        tx.objectStore("saves").put(${JSON.stringify(save)},"ipl-simulator-save-v5");
        tx.oncomplete = () => {db.close();resolve(true);};
        tx.onabort = () => reject(tx.error);
      };
    })`);
    console.log("Testing with 888 archived fixtures across 12 seasons");
  }
  console.log("Testing",profiles.length,"profiles including",profiles.filter(p=>p.retired).length,"retired players");
  const timings = [];
  const open = (p, click) => evaluate("(" + measureProfile.toString() + ")(" + JSON.stringify(p) + "," + click + ")");
  for (const kind of ["players", "staff", "teams", "stadiums"]) {
    const group = profiles.filter(p => p.kind === kind);
    const first = group.find(p => p.id === "ayush-mhatre") ?? group[0];
    // Include document, scripts and hydration for the direct-open measurement.
    await privateSession.clearCache();
    const trace = process.argv.includes("--trace") && kind === "players";
    if (trace) {
      win.webContents.debugger.attach("1.3");
      await win.webContents.debugger.sendCommand("Profiler.enable");
      await win.webContents.debugger.sendCommand("Profiler.start");
    }
    const start = performance.now();
    await win.loadURL(origin + "/game/" + kind + "/" + first.id);
    await open(first, false);
    const cold = Math.round(performance.now() - start);
    console.log("Direct open", kind, cold);
    if (process.argv.includes("--breakdown")) {
      console.log("Direct timing", await evaluate(`(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const scripts = performance.getEntriesByType("resource").filter(r => r.name.includes("/_next/static/") && r.name.includes(".js"));
        return {documentFirstByte:Math.round(nav.responseStart), documentComplete:Math.round(nav.responseEnd),
          domReady:Math.round(nav.domContentLoadedEventEnd), scripts:scripts.length,
          scriptKB:Math.round(scripts.reduce((n,r) => n + r.encodedBodySize,0)/1024)};
      })()`));
    }
    if (process.argv.includes("--long") && await evaluate("window.__getGameStoreState().careerSeasonArchives.length") !== 12) throw new Error("Stress archive did not load");
    timings.push({ kind, mode:"direct", ms:cold, id:first.id });
    const order = [...group.filter(p => p !== first), first];
    for (const p of process.argv.includes("--quick") ? order.slice(0,3) : order) {
      if (process.argv.includes("--breakdown")) await evaluate("performance.clearResourceTimings()");
      const ms = Math.round(await open(p, true));
      if (ms >= 1000 && process.argv.includes("--breakdown")) {
        const requests = await evaluate(`performance.getEntriesByType("resource")
          .filter(r => r.startTime >= performance.now() - ${ms + 30} && r.duration >= 50)
          .map(r => ({path:new URL(r.name).pathname, ms:Math.round(r.duration)}))`);
        console.log("Slow click", kind, p.id, ms, requests);
      }
      if (trace && p === order[0]) {
        const {profile} = await win.webContents.debugger.sendCommand("Profiler.stop");
        win.webContents.debugger.detach();
        const chunks = path.resolve(__dirname,"../.next-desktop/static/chunks");
        for (const node of profile.nodes.sort((a,b)=>b.hitCount-a.hitCount).slice(0,12)) {
          const {url,functionName,lineNumber,columnNumber} = node.callFrame;
          const file = url.includes("/static/chunks/") ? path.join(chunks,url.split("/static/chunks/")[1]) : "";
          const line = fs.existsSync(file) ? fs.readFileSync(file,"utf8").split("\n")[lineNumber] : "";
          console.log("Sample",node.hitCount,functionName,line?.slice(columnNumber,columnNumber+140));
        }
      }
      timings.push({kind, mode:"click", ms, id:p.id});
      if (timings.length % 100 === 0) console.log("Measured", timings.length);
    }
    const repeat = Math.round(await open(order[0], true));
    const clicks = timings.filter(t => t.kind === kind && t.mode === "click").sort((a,b) => a.ms - b.ms);
    console.log(JSON.stringify({kind, count:clicks.length, direct:cold, median:clicks[Math.floor(clicks.length/2)].ms,
      p95:clicks[Math.ceil(clicks.length*.95)-1].ms, slowest:clicks.at(-1), repeat}));
    timings.push({kind, mode:"repeat", ms:repeat, id:order[0].id});
  }
  for (const presentation of ["page","popup"]) {
    if (!win.webContents.debugger.isAttached()) {
      win.webContents.debugger.attach("1.3");
      await win.webContents.debugger.sendCommand("Page.enable");
      await win.webContents.debugger.sendCommand("Page.addScriptToEvaluateOnNewDocument", {source:
        'window.addEventListener("error",e=>{window.__profileTestError=e.error?.stack||e.message});'});
    }
    await win.loadURL(origin + "/game/overview?tab=squad");
    const result = await evaluate("(" + squadOpen.toString() + ")(" + JSON.stringify(presentation) + ")").catch(async error => {
      console.error(await evaluate("window.__profileTestError"));
      throw error;
    });
    console.log("Squad row", presentation, result);
    timings.push({kind:"players",mode:presentation,ms:result.ms,id:result.name});
  }
  const misses = timings.filter(t => t.ms >= 1000);
  console.log("Over budget", JSON.stringify(misses));
  win.destroy();
  app.exit(misses.length ? 1 : 0);
}
app.whenReady().then(main).catch(error => { console.error(error); app.exit(1); });
