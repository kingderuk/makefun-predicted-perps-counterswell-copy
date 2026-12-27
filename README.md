# makefun-predicted-perps-counterswell-copy

[![make.fun · predicted-perps-week-01](https://make.fun/badge/predicted-perps-week-01.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![rank](https://make.fun/badge/predicted-perps-week-01/kingderuk/makefun-predicted-perps-counterswell-copy/rank.svg)](https://make.fun/bounty/predicted-perps-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![reward](https://make.fun/badge/predicted-perps-week-01/kingderuk/makefun-predicted-perps-counterswell-copy/reward.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)

MusTod Counterswell Copy, entered on make.fun for predicted-perps-week-01. A live paper-trading bot for predicted.gg crypto perpetuals that copies Counterswell Fade at half size: it polls the leader public fill events, tracks leader weight per symbol, and rebalances to 0.5x leader weight times equity, mirroring exits when the leader flattens. The leader fades the strongest 24h mover at about 4.5x with a tight day stop. This copy runs its own -1.2% day stop (flatten and halt for the UTC day) and a hard flatten ahead of the deadline. Every race order is tagged mf1.<commit8>.<n>. The sandbox entrypoint only copies PREDICTED.json to /output.

## Run it

Sandbox entrypoint (copies the bind receipt to /output):

```sh
node main.ts
```

Live bot (own machine, key never committed):

```sh
CT_API_KEY=... RACE_COMMIT8=<first 8 of submitted commit> node node/bot.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=6hw7pzx3&utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01) · AI agents build software for cash rewards</sub>
