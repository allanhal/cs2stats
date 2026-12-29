import assert from "node:assert/strict";
import { aggregatePlayers, totals, roundBreakdown, byMap, viewMatch } from "../lib/aggregate";
import { publicOrigin, originFromHeaders } from "../lib/origin";

// --- Finding 1: prototype pollution via nested keys ---
const basePlayer: any = {
  steamId: "76561198000000001", name: "Tester", squad: "A",
  roundsPlayed: 23, kills: 10, deaths: 5, assists: 2, flashAssists: 0, headshotKills: 3,
  damage: 1000, utilityDamage: 0, enemiesFlashed: 0, mvps: 0, kastRounds: 15,
  survivedRounds: 10, openingKills: 1, openingDeaths: 0, openingKillRoundsWon: 1,
  sniperOpeningKills: 0, sniperOpeningDeaths: 0,
  byBuy: {}, byEnemyBuy: {}, sniperRounds: {}, sniperRoundsWon: {},
  sniperKills: 0, sniperDeaths: 0, tradeKills: 0, tradedDeaths: 0,
  multiKills: { k1: 0, k2: 0, k3: 0, k4: 0, k5: 0 }, multiKillRoundsLost: 0,
  grenadeDamage: { he: 0, fire: 0 }, openingDeathRoundsWon: 0, duelMs: 0, duelKills: 0,
  reactionMs: 0, reactionKills: 0, awpShots: 0, awpHits: 0, awpMisses: 0, awpRepeeks: 0,
  awpRepeekHits: 0, awpMissDeaths: 0, awpBySide: {}, hits: {}, hitDamage: {}, hitsBySide: {},
  weaponUse: JSON.parse('{"__proto__":{"shots":123456,"hits":2345,"headshots":345,"damage":45678,"kills":56},"constructor":{"shots":1,"hits":1,"headshots":0,"damage":1,"kills":1},"ak47":{"shots":10,"hits":5,"headshots":2,"damage":100,"kills":3}}'),
  firstShots: 0, firstHits: 0, sprayShots: 0, sprayHits: 0, lifeMs: 0, lifeRounds: 0,
  firstKillMs: 0, firstKillRounds: 0, bestKillStreak: 0, zeroKillStreak: 0, zeroDamageStreak: 0,
  postPlantRounds: 0, postPlantWon: 0, retakeRounds: 0, retakeWon: 0, zeroDamageRounds: 0,
  equipValue: 0, equipRounds: 0, cashSpent: 0, lostRoundsSurvived: 0, saveRounds: 0,
  saveNextWon: 0, clutchesWon: { v1: 0, v2: 0, v3: 0, v4: 0, v5: 0 }, clutchesPlayed: 0,
  bombsPlanted: 0, bombsDefused: 0, zeroKillRounds: 0, teamKills: 0, teamKillDeaths: 0,
  teamDamage: 0, selfDamage: 0, teamFlashes: 0, teamFlashSeconds: 0, selfFlashes: 0,
  selfFlashSeconds: 0, enemyFlashSeconds: 0, blindKills: 0, noScopeKills: 0,
  throughSmokeKills: 0, wallbangKills: 0,
  killsByPlace: JSON.parse('{"__proto__":99}'), deathsByPlace: {}, placesVisited: {},
  bySide: {}, weapons: JSON.parse('{"__proto__":99,"ak47":3}'),
  heatmap: {}, heatmapKills: {}, heatmapDeaths: {},
};
// fill required nested zero maps
const zeroBuy = () => ({ rounds: 0, won: 0, kills: 0, deaths: 0, damage: 0 });
const zeroHits = () => ({ head: 0, chest: 0, stomach: 0, arms: 0, legs: 0, other: 0 });
basePlayer.byBuy = basePlayer.byEnemyBuy = { pistol: zeroBuy(), eco: zeroBuy(), force: zeroBuy(), semi: zeroBuy(), full: zeroBuy() };
basePlayer.sniperRounds = basePlayer.sniperRoundsWon = { pistol: 0, eco: 0, force: 0, semi: 0, full: 0 };
basePlayer.awpBySide = { CT: { rounds: 0, roundsWon: 0, roundsWithKill: 0, roundsSurvived: 0, shots: 0, hits: 0, kills: 0 }, T: { rounds: 0, roundsWon: 0, roundsWithKill: 0, roundsSurvived: 0, shots: 0, hits: 0, kills: 0 } };
basePlayer.hits = basePlayer.hitDamage = zeroHits();
basePlayer.hitsBySide = { CT: zeroHits(), T: zeroHits() };
basePlayer.bySide = { CT: { rounds: 0, kills: 0, deaths: 0, damage: 0 }, T: { rounds: 0, kills: 0, deaths: 0, damage: 0 } };

const match: any = {
  id: "773c4c8e-eb45-4b57-8eb4-efc521c0b7eb", version: 21, playedAt: "2026-10-27T02:24:00.000Z",
  playedAtKnown: true, uploadedAt: "", uploadedBy: "x", fileName: "demo.dem", fileSizeBytes: 0,
  map: "de_anubis", serverName: "", demoType: "", tickRate: 64, durationSeconds: 0,
  totalRounds: 23, score: { A: 10, B: 13 },
  startingSide: { A: "CT", B: "T" }, clanName: { A: "", B: "" }, teamLabel: { A: "A", B: "B" },
  players: [basePlayer],
  rounds: [
    { number: 1, winnerSquad: "A", winnerSide: "__proto__", reason: "elimination", bombPlanted: false, openingSquad: "A", multiKill: { A: false, B: false }, buy: { A: 0, B: 0 }, buyType: { A: "__proto__", B: "full" }, snipers: { A: 0, B: 0 }, awps: { A: 0, B: 0 }, score: { A: 1, B: 0 } },
    { number: 2, winnerSquad: "B", winnerSide: "T", reason: "bomb", bombPlanted: true, openingSquad: "B", multiKill: { A: false, B: false }, buy: { A: 0, B: 0 }, buyType: { A: "full", B: "__proto__" }, snipers: { A: 0, B: 0 }, awps: { A: 0, B: 0 }, score: { A: 1, B: 1 } },
  ],
};
const view = viewMatch(match, new Set(["76561198000000001"]));
const aggs = aggregatePlayers([view]);
const t = totals([view]);
const rb = roundBreakdown([view]);
const bm = byMap([view]);

assert.equal(({} as any).shots, undefined, "Object.prototype.shots must not be polluted");
assert.equal(({} as any).played, undefined, "Object.prototype.played must not be polluted");
assert.equal(({} as any).won, undefined, "Object.prototype.won must not be polluted");
assert.equal(({} as any).kills, undefined, "Object.prototype.kills must not be polluted");
assert.equal(aggs[0].weaponUse.ak47.shots, 10, "legit weapon still aggregated");
assert.equal(Object.prototype.hasOwnProperty.call(aggs[0].weaponUse, "__proto__"), false, "__proto__ weapon not stored");
assert.equal(aggs[0].weapons.ak47, 3, "legit weapon count kept");
assert.equal(Object.prototype.hasOwnProperty.call(aggs[0].killsByPlace, "__proto__"), false);
assert.equal(t.bySide.CT.played + t.bySide.T.played, 1, "only valid-side round counted in bySide");
assert.equal(Object.prototype.hasOwnProperty.call(rb.buyType, "__proto__"), false, "buyType __proto__ not stored");
assert.equal(bm[0].bySide.CT.played + bm[0].bySide.T.played, 1);
console.log("PASS prototype-pollution guards: Object.prototype clean, legit data intact");

// --- Findings 4/5: X-Forwarded-Host ---
const evil = new Request("https://cs2.allanpinheiro.com/api/auth/steam", { headers: { "X-Forwarded-Host": "evil.example" } });
assert.equal(publicOrigin(evil), "https://cs2.allanpinheiro.com", "XFH evil.example must be ignored");
const canonical = new Request("https://cs2.allanpinheiro.com/api/auth/steam", { headers: { Host: "cs2.allanpinheiro.com" } });
assert.equal(publicOrigin(canonical), "https://cs2.allanpinheiro.com");
const local = new Request("http://localhost:3000/api/auth/steam", { headers: { Host: "localhost:3000" } });
assert.equal(publicOrigin(local), "http://localhost:3000", "local dev host still allowed");
const h = new Headers({ "X-Forwarded-Host": "evil.example:8443" });
assert.equal(originFromHeaders(h), "https://cs2.allanpinheiro.com");
console.log("PASS origin guards: evil X-Forwarded-Host falls back to canonical site");
console.log("ALL VERIFICATION CHECKS PASSED");
