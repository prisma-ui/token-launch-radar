# Token Launch Radar — radar-2-comps

[![Token Launch Radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/prisma-ui/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/prisma-ui/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Build the best token launch radar (make.fun bounty `token-radar-01`).

Reads the sealed DefiLlama snapshot (`/input/snapshot.json`, as of 2026-11-14,
758 protocols, 40 on the watchlist), ranks pre-token protocols by implied
value, and writes a static, offline dashboard.

## Model (radar-2-comps)

No protocol name is special-cased. Every row is scored by one function of
the snapshot's own figures:

- **Comp multiple** — the category median market cap / TVL among live-token
  protocols in that category, shrunk toward the global median
  (10 pseudo-observations), clamped 0.05x–0.60x. A category with one live
  comp cannot set the multiple on its own.
- **Base** — `tvl_usd × comp_multiple`
- **Growth** — `1 + clamp(change_7d, -50, 100) / 100 × 0.6`
- **Maturity** — `0.7 + min(age_days, 1095) / 1095 × 0.3` (unknown age: 365 days)
- **Diversification** — `1 + 0.05 × min(chains − 1, 3)`, at most 1.15x
- **Risk** — 0.92x if 7-day growth < −20%, 0.92x if age < 90 days, 0.97x if
  single-chain, 0.95x if TVL < $10M; floored at 0.75x
- **Implied value** — `round(base × growth × maturity × diversification × risk)`

The board covers all 40 watchlist protocols plus every other rankable
pre-token protocol below the $50M floor: 226 rows in this snapshot.
Live-token protocols (24 shown) are set aside with their market caps, never
mixed into the ranking.

"Records no token" means DefiLlama records no token for the protocol. It is
not proof the protocol has none, and implied value is an estimate of what a
token would be worth if the protocol's record stayed as it is — not a
prediction that a token will be issued, or when, or at what price.

## Worked example: reading a top value instead of trusting it

Every row in `board.json` now carries an `evidence` list, and the
dashboard's detail view shows it as "Why this value — step by step".
Here is the top row, worked through in full, from the snapshot figures
alone. Any reader can repeat it with a calculator.

Steakhouse Financial, rank 1 in this snapshot:

- TVL is $2,753,981,495, on 11 chains, listed 543 days ago.
- Its category is Risk Curators. The category comp is 0.4648x, built from
  just 1 live-token protocol in Risk Curators, shrunk toward the global
  median 0.17x with 10 pseudo-observations and capped at 0.60x.
  That single comp is the weakest link in this row's value, and the
  evidence trail says so instead of hiding it: if that one live
  protocol's mcap/TVL is an outlier, the multiple — and the rank —
  moves with it.
- Base value: $2,753,981,495 × 0.4648 = $1,280,050,599.
- Growth: −2.19% in 7 days, so the growth multiplier is 0.9868,
  taking the base to $1,263,153,931.
- Maturity: 543 days listed, so the maturity multiplier is 0.8488,
  taking it to $1,072,165,057.
- Diversification: 11 chains, so the multiplier is 1.15x, taking it
  to $1,232,989,815.
- Risk: no discount applies here — growth is above −20%, age is
  above 90 days, it is multi-chain, and TVL is above $10M — so the
  risk multiplier is 1.00x.
- Implied value: $1,232,989,815 after rounding, matching the
  $1.23B shown on the board. The board stores each multiplier to 4 decimals
  and computes from those rounded figures, so the page's recompute
  matches board.json exactly.

Gauntlet, rank 2, is the same category and the same comp, so it is a
useful cross-check rather than a second mystery:

- TVL $1,577,685,462 × 0.4648 = $733,308,203.
- Growth +5.65% gives 1.0339x, taking it to $758,167,351.
- Maturity 0.8488x takes it to $643,532,447.
- Diversification 1.15x takes it to $740,062,314.
- Risk 1.00x leaves it at $740,062,314 after rounding from the
  stored multipliers — the $740M on the board.

A value built on one live comp should be read with that in mind.
The comparables table in the dashboard shows every category's comp,
its live count and its median, so the reader can see which multiples
rest on many protocols and which rest on one.

## Farm plans

Each row carries 7 steps, derived from the protocol's category, chains, TVL
and age: a fresh wallet, a category-specific position, weekly qualifying
actions, a hold period, a farm log, and a check of the protocol's own points
page. Nothing promises a token, a points program, or a payout, and no step
ever asks for payment to claim.

## Dashboard

`dashboard/` is a static page with no network: board, search, category /
chain / scope filters, sorting, a detail view for every protocol (full
workings, farm plan, live comparables in its category), a Top 5 spotlight,
and the comparables table the model is built from. It reads `data.js`,
written by `main.ts` from the same board.

## Run it

Node 22.18+ required, standard library only, no install:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

This writes `out/board.json`, `out/data.js`, `out/dashboard/`,
`out/screenshots/` and `out/dossier.json` (via `vendor/makefun-board.ts`,
the kit's dossier library, byte for byte).

## Screenshots

`screenshots/` holds 3 images, each 1440x900: the board, a protocol
detail view (Steakhouse Financial), and a filtered view (Lending
category). They were taken in headless Chromium (Playwright) from this
dashboard at a 1440x900 viewport.

## License

MIT — see `LICENSE`.
