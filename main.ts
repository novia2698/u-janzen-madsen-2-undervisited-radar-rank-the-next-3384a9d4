// Undervisited Radar — Roblox breakout forecaster (program/v1 entry).
//
// Reads one snapshot ({"snapshot_date", "games": [...]}) from /input/<id>.in
// and writes {"ranked": [...]} to /output/<id>.out: the eligible games
// (under 25,000 total visits) most likely to pass 100,000 visits within the
// 30 days after the snapshot, likeliest first, at most 10.
//
// How it decides (fitted on the 12 public practice snapshots):
// - One-day spikes are traps: a game whose biggest day is more than 4x the
//   median of its recent nonzero days never broke out in practice, so it is
//   skipped outright.
// - The week itself matters: in weeks where nothing broke out, the whole
//   platform's daily visits are flat or falling. When the platform-wide
//   log-slope over the 14 days is under 0.008, the answer is an empty list —
//   an empty list is the only answer that scores on such a week.
// - Otherwise each game gets a score from its recent level (mean of the last
//   3 nonzero days), its recent growth (log-linear slope over the last 7
//   days), its acceleration (last-3 mean vs the 4 days before), its staying
//   power (favorites share and session length, both capped — extreme values
//   belong to tiny loyal audiences that never scale), and its age. Only
//   games scoring at least 10.5 are listed, so quiet weeks list few picks
//   (extra picks dilute the score) and viral weeks list up to 10.
//
// Deterministic: no randomness, ties broken by game id, so two runs write
// identical bytes. Node 22, standard library only, no network.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, basename } from "node:path";

type Game = {
  id: string;
  visits: number;
  favorites: number;
  avg_session_min?: number;
  days_since_release?: number;
  daily_visits: number[];
};

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function meanNonzero(values: number[]): number {
  const nz = values.filter((v) => v > 0);
  if (nz.length === 0) return 0;
  return nz.reduce((a, b) => a + b, 0) / nz.length;
}

// Log-linear slope of daily visits over the given days (positions are the
// day indices, so gaps from days before release do not fake a slope).
// Returns the slope and how many nonzero days supported it.
function logSlope(days: number[]): { slope: number; n: number } {
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < days.length; i++) {
    if (days[i] > 0) pairs.push([i, Math.log(days[i])]);
  }
  if (pairs.length < 3) return { slope: 0, n: pairs.length };
  const mx = pairs.reduce((a, p) => a + p[0], 0) / pairs.length;
  const my = pairs.reduce((a, p) => a + p[1], 0) / pairs.length;
  let num = 0;
  let den = 0;
  for (const [x, y] of pairs) {
    num += (x - mx) * (y - my);
    den += (x - mx) * (x - mx);
  }
  return { slope: den === 0 ? 0 : num / den, n: pairs.length };
}

// Platform-wide drift: log-linear slope of the total daily visits of every
// game in the snapshot. Quiet/normal/viral weeks all drift up (0.017+ in
// practice); weeks where nothing broke out sit near zero (-0.003..0.003).
function platformSlope(games: Game[]): number {
  const days = games.length > 0 ? games[0].daily_visits.length : 0;
  const totals: number[] = new Array(days).fill(0);
  for (const g of games) {
    for (let i = 0; i < g.daily_visits.length && i < days; i++) totals[i] += g.daily_visits[i];
  }
  return logSlope(totals).slope;
}

const SPIKE_CUTOFF = 4;
const SCORE_CUTOFF = 10.5;
const PLATFORM_GATE = 0.008;
const MAX_PICKS = 10;

// One game's breakout score. Higher means likelier to pass 100k in 30 days.
function gameScore(g: Game): number {
  const d = g.daily_visits;
  const last3 = d.slice(-3);
  const base3 = meanNonzero(last3);
  const prev4 = d.slice(-7, -3);
  const mprev = meanNonzero(prev4);
  const accel = mprev > 0 && base3 > 0 ? Math.log(base3 / mprev) : 0;

  const recent7 = d.slice(-7);
  const nz7 = recent7.filter((v) => v > 0);
  const medNz7 = median(nz7);
  const spike = medNz7 > 0 ? Math.max(...d) / medNz7 : 0;
  if (spike > SPIKE_CUTOFF) return -Infinity;

  let { slope, n } = logSlope(recent7);
  // A new launch has too few nonzero days for a slope to mean anything
  // (its first days usually fall after the launch spike); never let that
  // noise push the score down.
  if (n < 4) slope = Math.max(0, slope);

  const visits = g.visits || 0;
  const fav = visits > 0 ? (g.favorites || 0) / visits : 0;
  const sess = g.avg_session_min ?? 0;
  const age = Math.max(1, g.days_since_release ?? 1);

  // Staying power helps only up to a point: favorites share above ~11%
  // and sessions above ~25 minutes mark a tiny loyal audience, not a
  // breakout, so both terms are capped and then penalised past the cap.
  const favTerm = 30 * Math.min(fav, 0.11) - 20 * Math.max(0, fav - 0.12);
  const sessTerm = 0.05 * Math.min(sess, 25) - 0.03 * Math.max(0, sess - 30);

  return (
    Math.log(Math.max(1, base3)) +
    8 * Math.max(0, slope) +
    3 * accel +
    favTerm +
    sessTerm -
    0.3 * Math.log(age)
  );
}

function rankGames(games: Game[]): string[] {
  if (platformSlope(games) < PLATFORM_GATE) return [];
  const scored: Array<{ id: string; score: number }> = [];
  for (const g of games) {
    if (typeof g.id !== "string" || (g.visits ?? 0) >= 25000) continue;
    const s = gameScore(g);
    if (s >= SCORE_CUTOFF) scored.push({ id: g.id, score: s });
  }
  scored.sort((a, b) => (b.score - a.score) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return scored.slice(0, MAX_PICKS).map((s) => s.id);
}

function runCase(inputPath: string, outputPath: string): void {
  const raw = readFileSync(inputPath, "utf8");
  const snap = JSON.parse(raw) as { games?: Game[] };
  const games = Array.isArray(snap.games) ? snap.games : [];
  const ranked = rankGames(games);
  writeFileSync(outputPath, JSON.stringify({ ranked }) + "\n", "utf8");
}

function main(): void {
  // One explicit case: `node main.ts <input.in> <output.out>`.
  if (process.argv.length >= 4) {
    runCase(process.argv[2], process.argv[3]);
    return;
  }
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const entries = existsSync(inputDir)
    ? readdirSync(inputDir).filter((f) => f.endsWith(".in")).sort()
    : [];
  if (entries.length === 0) {
    // No mounted case directory: fall back to stdin/stdout.
    const raw = readFileSync(0, "utf8");
    const snap = JSON.parse(raw) as { games?: Game[] };
    const games = Array.isArray(snap.games) ? snap.games : [];
    process.stdout.write(JSON.stringify({ ranked: rankGames(games) }) + "\n");
    return;
  }
  mkdirSync(outputDir, { recursive: true });
  for (const file of entries) {
    const id = basename(file, ".in");
    runCase(join(inputDir, file), join(outputDir, `${id}.out`));
  }
}

main();
