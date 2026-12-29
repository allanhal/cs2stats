import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { refreshTeamProfiles } from "@/lib/team-profiles";
import {
  findByFileHash,
  findByFingerprint,
  fingerprintOf,
  replaceMatch,
  saveMatch,
  setFileHash,
} from "@/lib/store";
import type { MatchRecord, PlayerMatchStats, RoundRecord } from "@/lib/types";
import { captureError } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH = /^[0-9a-f]{64}$/;
const MAX_ROUNDS = 200;
const MAX_PLAYERS = 64;
const MAP_RE = /^[a-z0-9_-]{1,64}$/;
// Keys that must never be used as attacker-controlled object indices.
const DANGEROUS = new Set(["__proto__", "constructor", "prototype"]);

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && Number.isFinite(v) && v >= 0;
const isStr = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= max;
const isSide = (v: unknown): v is "CT" | "T" => v === "CT" || v === "T";
const isSquad = (v: unknown): v is "A" | "B" => v === "A" || v === "B";
const isBuy = (v: unknown): v is "pistol" | "eco" | "force" | "semi" | "full" =>
  v === "pistol" || v === "eco" || v === "force" || v === "semi" || v === "full";

const numOr = (v: unknown, fallback = 0): number => (isNum(v) ? v : fallback);
const numMap = (v: unknown): Record<string, number> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    if (!DANGEROUS.has(k) && isInt(n)) out[k] = n;
  }
  return out;
};
const hitGroups = ["head", "chest", "stomach", "arms", "legs", "other"] as const;
const buyTypes = ["pistol", "eco", "force", "semi", "full"] as const;
const sides = ["CT", "T"] as const;

function sanitizePlayer(value: unknown): PlayerMatchStats | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const p = value as Record<string, unknown>;
  if (typeof p.steamId !== "string" || !/^\d{5,20}$/.test(p.steamId)) return null;
  if (!isStr(p.name, 60) || !isSquad(p.squad)) return null;
  const scalar = [
    "roundsPlayed", "kills", "deaths", "assists", "flashAssists", "headshotKills",
    "damage", "utilityDamage", "enemiesFlashed", "mvps", "kastRounds", "survivedRounds",
    "openingKills", "openingDeaths", "openingKillRoundsWon", "sniperOpeningKills",
    "sniperOpeningDeaths", "sniperKills", "sniperDeaths", "tradeKills", "tradedDeaths",
    "multiKillRoundsLost", "openingDeathRoundsWon", "duelMs", "duelKills", "reactionMs",
    "reactionKills", "awpShots", "awpHits", "awpMisses", "awpRepeeks", "awpRepeekHits",
    "awpMissDeaths", "firstShots", "firstHits", "sprayShots", "sprayHits", "lifeMs",
    "lifeRounds", "firstKillMs", "firstKillRounds", "bestKillStreak", "zeroKillStreak",
    "zeroDamageStreak", "postPlantRounds", "postPlantWon", "retakeRounds", "retakeWon",
    "zeroDamageRounds", "equipValue", "equipRounds", "cashSpent", "lostRoundsSurvived",
    "saveRounds", "saveNextWon", "clutchesPlayed", "bombsPlanted", "bombsDefused",
    "zeroKillRounds", "teamKills", "teamKillDeaths", "teamDamage", "selfDamage",
    "teamFlashes", "teamFlashSeconds", "selfFlashes", "selfFlashSeconds",
    "enemyFlashSeconds", "blindKills", "noScopeKills", "throughSmokeKills",
    "wallbangKills", "clutchesPlayed",
  ] as const;
  const out: Record<string, unknown> = {
    steamId: p.steamId,
    name: p.name,
    squad: p.squad,
  };
  for (const k of scalar) {
    if (k in p && !isNum(p[k])) return null;
    out[k] = numOr(p[k]);
  }
  const buyMap = (v: unknown, keys: readonly string[]) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const src = v as Record<string, unknown>;
    const res: Record<string, Record<string, number>> = {};
    for (const key of keys) {
      const entry = src[key];
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
      const e = entry as Record<string, unknown>;
      res[key] = { rounds: numOr(e.rounds), won: numOr(e.won), kills: numOr(e.kills), deaths: numOr(e.deaths), damage: numOr(e.damage) };
    }
    return res;
  };
  const numSide = (v: unknown): Record<string, number> | null => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const res: Record<string, number> = {};
    for (const s of sides) {
      if (!isInt((v as Record<string, unknown>)[s])) return null;
      res[s] = (v as Record<string, unknown>)[s] as number;
    }
    return res;
  };
  const hitMap = (v: unknown): Record<string, number> | null => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const res: Record<string, number> = {};
    for (const g of hitGroups) {
      if (!isInt((v as Record<string, unknown>)[g])) return null;
      res[g] = (v as Record<string, unknown>)[g] as number;
    }
    return res;
  };
  const buyStats = buyMap(p.byBuy, buyTypes);
  if (!buyStats) return null;
  out.byBuy = buyStats;
  const enemyStats = buyMap(p.byEnemyBuy, buyTypes);
  if (!enemyStats) return null;
  out.byEnemyBuy = enemyStats;
  const snipers = numSide(p.sniperRounds);
  if (!snipers) return null;
  out.sniperRounds = snipers;
  const snipersWon = numSide(p.sniperRoundsWon);
  if (!snipersWon) return null;
  out.sniperRoundsWon = snipersWon;
  // multiKills
  if (!p.multiKills || typeof p.multiKills !== "object") return null;
  const mk: Record<string, number> = {};
  for (const k of ["k1", "k2", "k3", "k4", "k5"]) {
    if (!isInt((p.multiKills as Record<string, unknown>)[k])) return null;
    mk[k] = (p.multiKills as Record<string, unknown>)[k] as number;
  }
  out.multiKills = mk;
  if (!p.grenadeDamage || typeof p.grenadeDamage !== "object") return null;
  if (!isInt((p.grenadeDamage as Record<string, unknown>).he) || !isInt((p.grenadeDamage as Record<string, unknown>).fire)) return null;
  out.grenadeDamage = { he: (p.grenadeDamage as Record<string, unknown>).he as number, fire: (p.grenadeDamage as Record<string, unknown>).fire as number };
  // clutchesWon
  if (!p.clutchesWon || typeof p.clutchesWon !== "object") return null;
  const cw: Record<string, number> = {};
  for (const k of ["v1", "v2", "v3", "v4", "v5"]) {
    if (!isInt((p.clutchesWon as Record<string, unknown>)[k])) return null;
    cw[k] = (p.clutchesWon as Record<string, unknown>)[k] as number;
  }
  out.clutchesWon = cw;
  if (!p.awpBySide || typeof p.awpBySide !== "object") return null;
  const awp: Record<string, Record<string, number>> = {};
  for (const s of sides) {
    const e = (p.awpBySide as Record<string, unknown>)[s];
    if (!e || typeof e !== "object") return null;
    const ee = e as Record<string, unknown>;
    awp[s] = {
      rounds: numOr(ee.rounds), roundsWon: numOr(ee.roundsWon), roundsWithKill: numOr(ee.roundsWithKill),
      roundsSurvived: numOr(ee.roundsSurvived), shots: numOr(ee.shots), hits: numOr(ee.hits), kills: numOr(ee.kills),
    };
    if (["rounds", "roundsWon", "roundsWithKill", "roundsSurvived", "shots", "hits", "kills"].some((k) => k in ee && !isInt(ee[k]))) return null;
  }
  out.awpBySide = awp;
  const hits = hitMap(p.hits);
  if (!hits) return null;
  out.hits = hits;
  const hitDamage = hitMap(p.hitDamage);
  if (!hitDamage) return null;
  out.hitDamage = hitDamage;
  if (!p.hitsBySide || typeof p.hitsBySide !== "object") return null;
  const hbs: Record<string, Record<string, number>> = {};
  for (const s of sides) {
    const m = hitMap((p.hitsBySide as Record<string, unknown>)[s]);
    if (!m) return null;
    hbs[s] = m;
  }
  out.hitsBySide = hbs;
  // weaponUse: only safe keys, numeric values
  if (p.weaponUse && typeof p.weaponUse === "object" && !Array.isArray(p.weaponUse)) {
    const wu: Record<string, Record<string, number>> = {};
    for (const [weapon, use] of Object.entries(p.weaponUse as Record<string, unknown>)) {
      if (DANGEROUS.has(weapon) || !use || typeof use !== "object") return null;
      const u = use as Record<string, unknown>;
      if (["shots", "hits", "headshots", "damage", "kills"].some((k) => k in u && !isInt(u[k]))) return null;
      wu[weapon] = { shots: numOr(u.shots), hits: numOr(u.hits), headshots: numOr(u.headshots), damage: numOr(u.damage), kills: numOr(u.kills) };
    }
    out.weaponUse = wu;
  } else out.weaponUse = {};
  if (!p.bySide || typeof p.bySide !== "object") return null;
  const bs: Record<string, Record<string, number>> = {};
  for (const s of sides) {
    const e = (p.bySide as Record<string, unknown>)[s];
    if (!e || typeof e !== "object") return null;
    const ee = e as Record<string, unknown>;
    if (["rounds", "kills", "deaths", "damage"].some((k) => k in ee && !isInt(ee[k]))) return null;
    bs[s] = { rounds: numOr(ee.rounds), kills: numOr(ee.kills), deaths: numOr(ee.deaths), damage: numOr(ee.damage) };
  }
  out.bySide = bs;
  out.weapons = numMap(p.weapons);
  out.killsByPlace = numMap(p.killsByPlace);
  out.deathsByPlace = numMap(p.deathsByPlace);
  out.placesVisited = numMap(p.placesVisited);
  out.heatmap = numMap(p.heatmap);
  out.heatmapKills = numMap(p.heatmapKills);
  out.heatmapDeaths = numMap(p.heatmapDeaths);
  return out as unknown as PlayerMatchStats;
}

function sanitizeRound(value: unknown): RoundRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (!isInt(r.number) || !isSquad(r.winnerSquad) || !isSide(r.winnerSide)) return null;
  if (typeof r.reason !== "string" || r.reason.length > 200) return null;
  if (typeof r.bombPlanted !== "boolean") return null;
  if (!(r.openingSquad === null || isSquad(r.openingSquad))) return null;
  if (!r.multiKill || typeof r.multiKill !== "object") return null;
  if (typeof (r.multiKill as Record<string, unknown>).A !== "boolean" || typeof (r.multiKill as Record<string, unknown>).B !== "boolean") return null;
  const pair = (v: unknown): { A: number; B: number } | null => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const src = v as Record<string, unknown>;
    if (!isInt(src.A) || !isInt(src.B)) return null;
    return { A: src.A as number, B: src.B as number };
  };
  const buy = pair(r.buy);
  if (!buy) return null;
  const snipers = pair(r.snipers);
  if (!snipers) return null;
  const awps = pair(r.awps);
  if (!awps) return null;
  const score = pair(r.score);
  if (!score) return null;
  if (!r.buyType || typeof r.buyType !== "object") return null;
  const bt = r.buyType as Record<string, unknown>;
  if (!isBuy(bt.A) || !isBuy(bt.B)) return null;
  return {
    number: r.number as number,
    winnerSquad: r.winnerSquad as "A" | "B",
    winnerSide: r.winnerSide as "CT" | "T",
    reason: r.reason,
    bombPlanted: r.bombPlanted,
    openingSquad: r.openingSquad as "A" | "B" | null,
    multiKill: { A: (r.multiKill as Record<string, unknown>).A as boolean, B: (r.multiKill as Record<string, unknown>).B as boolean },
    buy, snipers, awps, score,
    buyType: { A: bt.A as "pistol" | "eco" | "force" | "semi" | "full", B: bt.B as "pistol" | "eco" | "force" | "semi" | "full" },
  };
}

function pairStrings(v: unknown): { A: string; B: string } | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const src = v as Record<string, unknown>;
  if (typeof src.A !== "string" || typeof src.B !== "string" || src.A.length > 100 || src.B.length > 100) return null;
  return { A: src.A, B: src.B };
}

function validate(value: unknown): MatchRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!isStr(record.map, 64) || !MAP_RE.test(record.map)) return null;
  if (!isInt(record.version) || record.version < 1) return null;
  if (!isInt(record.totalRounds) || record.totalRounds > MAX_ROUNDS) return null;
  if (!record.score || typeof record.score !== "object") return null;
  if (!isInt((record.score as Record<string, unknown>).A) || !isInt((record.score as Record<string, unknown>).B)) return null;
  if (typeof record.playedAt !== "string" || Number.isNaN(Date.parse(record.playedAt))) return null;
  if (!Array.isArray(record.players) || record.players.length === 0 || record.players.length > MAX_PLAYERS) return null;
  if (!Array.isArray(record.rounds) || record.rounds.length > MAX_ROUNDS) return null;
  if (typeof record.fileSizeBytes !== "undefined" && !isInt(record.fileSizeBytes)) return null;
  if (typeof record.tickRate !== "undefined" && !isNum(record.tickRate)) return null;
  if (typeof record.durationSeconds !== "undefined" && !isInt(record.durationSeconds)) return null;
  if (typeof record.playedAtKnown !== "undefined" && typeof record.playedAtKnown !== "boolean") return null;
  if (typeof record.serverName !== "undefined" && (typeof record.serverName !== "string" || record.serverName.length > 200)) return null;
  if (typeof record.demoType !== "undefined" && (typeof record.demoType !== "string" || record.demoType.length > 200)) return null;
  if (!record.startingSide || typeof record.startingSide !== "object" ||
      !isSide((record.startingSide as Record<string, unknown>).A) || !isSide((record.startingSide as Record<string, unknown>).B)) return null;
  const clanName = pairStrings(record.clanName);
  const teamLabel = pairStrings(record.teamLabel);
  if (!clanName || !teamLabel) return null;

  const players: PlayerMatchStats[] = [];
  const seen = new Set<string>();
  for (const raw of record.players) {
    const p = sanitizePlayer(raw);
    if (!p || seen.has(p.steamId)) return null;
    seen.add(p.steamId);
    players.push(p);
  }
  const rounds: RoundRecord[] = [];
  for (const raw of record.rounds) {
    const r = sanitizeRound(raw);
    if (!r) return null;
    rounds.push(r);
  }

  return {
    id: typeof record.id === "string" && UUID.test(record.id) ? record.id : randomUUID(),
    version: record.version as number,
    playedAt: record.playedAt as string,
    playedAtKnown: record.playedAtKnown === true,
    uploadedAt: new Date().toISOString(),
    uploadedBy: typeof record.uploadedBy === "string" ? String(record.uploadedBy).slice(0, 60).trim() || "anônimo" : "anônimo",
    fileName: typeof record.fileName === "string" ? String(record.fileName).slice(0, 200) : "demo.dem",
    fileSizeBytes: numOr(record.fileSizeBytes),
    map: record.map as string,
    serverName: typeof record.serverName === "string" ? record.serverName : "",
    demoType: typeof record.demoType === "string" ? record.demoType : "",
    tickRate: isNum(record.tickRate) ? record.tickRate : 64,
    durationSeconds: numOr(record.durationSeconds),
    totalRounds: record.totalRounds as number,
    score: { A: (record.score as Record<string, unknown>).A as number, B: (record.score as Record<string, unknown>).B as number },
    startingSide: { A: (record.startingSide as Record<string, unknown>).A as "CT" | "T", B: (record.startingSide as Record<string, unknown>).B as "CT" | "T" },
    clanName, teamLabel,
    players, rounds,
  };
}

export async function POST(request: Request) {
  try {
    return await handlePOST(request);
  } catch (error) {
    captureError(error, "api.matches.post");
    return NextResponse.json({ error: "Erro interno ao salvar a partida" }, { status: 500 });
  }
}

async function handlePOST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    record?: unknown;
    hash?: string;
  } | null;

  const match = validate(body?.record);
  if (!match) {
    return NextResponse.json({ error: "Partida em formato inválido" }, { status: 400 });
  }

  const hash = typeof body?.hash === "string" && HASH.test(body.hash) ? body.hash : null;

  // Replacement (re-upload of the same demo file) is only possible when the
  // client proves possession of the file hash. A fingerprint-only match is
  // publicly computable from rendered data, so it must never authorize an
  // overwrite of another uploader's record.
  const byHash = hash ? await findByFileHash(hash) : null;
  const stored = byHash ?? (await findByFingerprint(fingerprintOf(match)));

  if (stored && !byHash) {
    return NextResponse.json(
      { error: "Essa partida já foi enviada", matchId: stored.id, duplicate: true },
      { status: 409 },
    );
  }

  if (stored) {
    if (match.version <= stored.version) {
      return NextResponse.json(
        { error: "Essa partida já foi enviada", matchId: stored.id, duplicate: true },
        { status: 409 },
      );
    }
    if (hash) await setFileHash(stored.id, hash);
    await replaceMatch(stored.id, {
      ...match,
      id: stored.id,
      uploadedAt: stored.uploadedAt,
      uploadedBy: stored.uploadedBy,
      fileName: stored.fileName,
    });
    await refreshTeamProfiles().catch(() => {});
    return NextResponse.json({
      matchId: stored.id,
      map: match.map,
      rounds: match.totalRounds,
      score: match.score,
      players: match.players.length,
      playedAt: match.playedAt,
      updated: true,
    });
  }

  await saveMatch(match, hash);
  await refreshTeamProfiles().catch(() => {});

  return NextResponse.json({
    matchId: match.id,
    map: match.map,
    rounds: match.totalRounds,
    score: match.score,
    players: match.players.length,
    playedAt: match.playedAt,
  });
}
