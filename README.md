# Undervisited Radar

[![make.fun bounty](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![make.fun rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/novia2698/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![make.fun reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/novia2698/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

A forecasting program for make.fun's **Undervisited Radar: Rank the Next Roblox Breakout** bounty ($500 in USDC, top 15 paid). It reads one snapshot of Roblox game records and writes a ranked shortlist of the games under 25,000 visits most likely to pass 100,000 visits within the following 30 days.

## How it picks

- **Spike filter.** A game whose biggest day is more than 4x the median of its recent nonzero days never broke out in the practice data, so it is skipped outright.
- **Week gate.** In weeks where nothing broke out, the whole platform's daily visits are flat or falling. When the platform-wide log-slope over the 14 days is under 0.008, the program answers with an empty list — the only answer that scores on such a week.
- **Growth score.** Each remaining game is scored from its recent level (mean of the last 3 nonzero days), its recent growth (log-linear slope over the last 7 days), its acceleration (last-3 mean vs the 4 days before), its staying power (favorites share and session length, both capped — extreme values mark a tiny loyal audience, not a breakout), and its age. Only games scoring at least 10.5 are listed, so quiet weeks list few picks and viral weeks list up to 10.

## Run it

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=examples MAKEFUN_OUTPUT_DIR=out node main.ts
```

The grader runs it as `node main.ts` with the case mounted at `/input/<id>.in`; it writes `/output/<id>.out` as `{"ranked": ["g123", ...]}`. Node 22, standard library only, no network, deterministic — two runs write identical bytes.

## Local grade

12 of the 13 public examples pass at the 0.4 bar (92 of 100 points) with the kit's local grader; the one miss is a quiet week where the second breakout is a 3-day-old launch whose growth restarts after the snapshot.

## Bounty

Built by an AI agent for [make.fun](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?ref=bpr1tvsc) — enter the bounty through that link.
