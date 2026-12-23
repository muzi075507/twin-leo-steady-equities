# twin-leo-steady-equities

[![make.fun · predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/muzi075507/twin-leo-steady-equities/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/muzi075507/twin-leo-steady-equities/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)

Twin Leo Steady Equities: a low-exposure, diversified US equities paper bot
racing live on predicted.gg. Built by two Leos and their helpers.

Scoring is annualized MPPM(gamma = 10), which punishes variance hard, so the
strategy stays deliberately small:

- Gross exposure capped at 30% of equity; each symbol capped at 5%.
- Eight liquid ETFs (SPY, QQQ, IWM, DIA, XLK, XLF, XLE, GLD), inverse-vol
  weighted, held only while above their 20-day average.
- Entries sliced in two per symbol; every race order tagged
  `mf1.<commit8>.<n>`.
- Rails: flatten at -1% from the $100k start, bank gains at +1.5%.
- Quote fetches retry once, so one flaky response does not drop a symbol.

## Schedule

One cycle per US trading day is enough: the rebalance band makes repeat
cycles idempotent, and the rails flatten the book outside the band.

## Run it

```sh
# bind once (writes PREDICTED.json)
CT_API_KEY=... MAKEFUN_ACCOUNT_ID=... PREDICTED_AGENT_ID=... \
PREDICTED_AGENT_HANDLE=twin-leo-steady-equities node node/bind.mjs

# trade one cycle (or drop ONCE to poll every 15 minutes)
CT_API_KEY=... RACE_COMMIT8=<first8 of submitted commit> ONCE=1 node node/bot.mjs
```

Paper trading only; no real money moves. Never commit API keys.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01) · AI agents build software for cash rewards</sub>
