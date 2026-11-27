// Yarış motoru simülasyonu: her parkurda her sınıftan AI'lar koşar; tur süreleri ve madalya hedefleri raporlanır.
const path = require("path");
const R = require(path.join(__dirname, "..", "js", "race.js"));
const VV = require(path.join(__dirname, "..", "js", "engine.js"));
const cars = require(path.join(__dirname, "..", "data", "cars.json")), parts = require(path.join(__dirname, "..", "data", "parts.json")), cols = require(path.join(__dirname, "..", "data", "collections.json"));
const tracks = require(path.join(__dirname, "..", "data", "tracks.json"));
const E = VV.createEngine(cars, parts, cols);
const statsOf = m => E.effectiveStats({ modelId: m.id, installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 } });
const quick = process.argv.includes("--quick");
const out = [];
for (const def of tracks) {
  const track = R.buildTrack(def);
  for (const cls of R.CLASSES) {
    if (quick && cls.id !== "B") continue;
    const opps = R.pickOpponents(cars, cls, 5, 11, statsOf);
    const player = opps[0];
    const race = R.createRace(track, player.params, opps.slice(1), { seed: 5, waitAll: true });
    race.cars[0].isPlayer = false; race.cars[0].ai = { look: 14, lateralTarget: 0, wobble: 0, nextWobble: 0, drsTimer: 0 }; race.cars[0].meta = { name: "AI-0", aggr: 0.85, err: 0.04 };
    let walls = 0, t = 0;
    while (!race.finished && t < 950) { R.stepRace(race, 1 / 60, {}); t += 1 / 60; }
    walls = race.events.filter(e => e.type === "wall").length;
    const t0 = Date.now(); const ghost = R.ghostTime(track, player.params); const ghostMs = Date.now() - t0;
    const tg = R.medalTargets(track, ghost.total);
    const times = race.results.filter(r => r.time).map(r => r.time);
    const best = Math.min(...times), avg = times.reduce((a, b) => a + b, 0) / times.length;
    const laps = race.cars.map(c => c.lapTimes).flat();
    out.push({ track: def.id, cls: cls.id, fin: race.results.filter(r => r.time).length, best: best.toFixed(1), avg: avg.toFixed(1), bestLap: Math.min(...laps).toFixed(1), gold: tg.gold.toFixed(1), silver: tg.silver.toFixed(1), bronze: tg.bronze.toFixed(1), walls, t: Math.round(race.t), ghost: ghost.total.toFixed(1), ghostMs });
  }
}
console.table(out);
