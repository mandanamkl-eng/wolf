# WOLF Trade · trust and correctness work (P0 → P2)

Branch `trust-p0-p2` on top of `main` at `aee0b3e` (14 Dec 2026, 21:41 UTC). Nothing was deployed, pushed, sent to a broker, or sent as a push. All tests use local copies of the data and a fixed clock.

## 1. What changed, in one paragraph

The app now opens with a **Today status** (market state in Oslo time, a plain headline, the deadline or next check, one primary action, and "No order or stop has been placed by WOLF"). Ideas carry their **strategy, version, entry window and expiry**, computed from one **versioned strategy registry** (`strategies.json`) and a tested **trust module** (`trust.js`). Expired ideas are never shown as actions; a next-open setup after hours shows **"Wait for the open"**. Exits of positions you logged come first; a stale or failed feed **suppresses new ideas** and names the last verified quote. Amounts use **decimal arithmetic**, the weak-market reduction is applied **once** and labelled as already included, and "kr" is no longer assumed to be NOK. **Stop wording** is specific per rule (no universal protection claim). **Broker order sending (eToro) is switched off** for the pilot. A new **Evidence** view keeps historical simulations, live journal rows and your own trades apart, shows versions and the conflicting published numbers, keeps losses, and exports an anonymised CSV ledger. One **engine bug** was corrected in its own commit (gap through a stop).

## 2. Module map (brief item A)

| Role in the brief | Where it lives today |
|---|---|
| Strategy definitions | `engine/m4.py` (WOLF Swing, WOLF Crypto, INTENSE BUY), `engine/elcaro.py` `sig()` (Quick 30m, Swing 4h, 4h no filter, Crypto 8h), `elcaro.py` `tps()` (WOLF 90), `engine/gapradar.py` (Gap Radar). **New:** `strategies.json` registry with versions from git history. |
| Scheduler | `.github/workflows/live.yml` (self-restarting ~5h20m job; hourly cron only as a safety net), `trade.yml` (manual), `info.yml`. No guaranteed schedule exists. |
| Alert store | `data/elc.json`, `data/live.json` (line rules), `data/m4.json` (WOLF Swing / Crypto / INTENSE, incl. 310 replay rows), `data/journal.json` (live log of line rules), `data/radar.json`. |
| Selectors / screen logic | `index.html` (single file). **New:** `trustIdeas()`, `trustModel()`, `todayCard()` (index.html:1563–1620) on top of `trust.js` (`signalLife`, `today`, `dataHealth`, `market`). |
| User ledger | `localStorage` on the phone: `wt_pos`, `wt_done`, `wt_skip`, `wt_budget`, `wt_cur`. Local only. |
| Research panels | `phases()` (index.html:740), `levelsCard()`/`firstBar()` (index.html:636), `fcast()`, Gap Radar `radarCard()`. |
| Quote provider | `engine/live.py prices()` (Yahoo every ~5 min, Binance for coins) → `data/px.json`. |
| Notification sender | `engine/notify.py`, `engine/pushlib.py`, `engine/push/worker.js` (web push), ntfy. |
| Help copy | `S.en` strings in `index.html` (the app is English-only; `S.fa` exists but is unused since the language button was removed). |
| Broker connectors | `BRK` shortcuts + `brokerSheet()` (index.html:1048); eToro order bridge `etSetup/etBuy/etSell` + `ETPROXY` (now gated by `ORDER_SUBMIT=false`, index.html:1548). |

## 3. Issue → fix table

| # | Reproduced? | Root cause (file) | Fix | Test | Still uncertain |
|---|---|---|---|---|---|
| 01 First screen / install banner | Yes. 390×844: assistant began ~460 px down, install banner covered "Next" (screenshot `before/before-fresh-390x844.png`). | Fixed banner `position:fixed;bottom:76px` shown on the first visit (index.html install block); market weather, tiles, AI row and mode selector rendered before the first useful step. | Today card first; market context moved below the page content; ticker hidden in Simple; install tip only from the 3rd visit, inline, never fixed; capital is asked only after a worked example. | `trust_ui_test.js`: first screen at 360×740, 390×844, 1280×713 (status + primary action visible, not covered, no banner). | Market weather is still on the Trade page (below); a separate Markets tab was not built. |
| 02 Six BUY tasks after hours | Yes: EVRG (WOLF Swing, signal 14 Dec close) plus SBUX, ZS, KMI, NEE, DHR, ELF, COTY on **Swing 4h** and **Swing 4h without filter**, bar 09:30 New York. | `myTrades()`/`todayBuys()` showed any BUY younger than 4 days, ignoring the session; engine bar labels are New York time but the app parsed them as UTC (`Date.parse(at+'Z')`). | `signalLife()` with the NYSE calendar: next-open rules are **scheduled** until the open and **expire** at that session's close; 4h ideas are valid until the next bar closes. Bar labels converted from New York time. WOLF Swing caps shown from the registry (1/day, 3/week, v5). | Unit: after-hours, weekend, Christmas early close, Thanksgiving, US/Oslo DST week, crypto 24/7, calendar end → unknown. UI: waiting state, valid state, expired state. | The **expiry rule for 4h/30m ideas** is my conservative assumption (one bar). Owner decision. |
| 03 "Every BUY has a safety stop" vs WOLF 90 "No stop-loss by design" | Yes, both strings in `S.en` (`m4_which2`, `as_q2b`). | Copy written before WOLF 90 / INTENSE existed. Engine: WOLF 90 and INTENSE have no stop; Swing/Crypto/line rules have fixed stop levels that WOLF never places. | Universal claims removed; six distinct stop wordings (unknown, none, suggested, local alert, reported by you, broker-confirmed); no-stop and unknown rules are research-only in the beginner journey (`beginnerEligible`). No stop was added to any rule. | Unit (6 distinct sentences), UI (INTENSE "This rule does not use a stop-loss.", WOLF Swing "Suggested stop level 69.11. Not placed by WOLF."). | "Local alert" and "broker-confirmed" states have wording but no feature behind them yet. |
| 04 EMA 200 / half size / 2 a day vs 3 a week | Yes. | Five WOLF Swing versions in 6 days (git): v1 4/week → v2 2/day → v3 +15% stop → v4 no new buys under SPY EMA 200 → v5 (14 Dec 17:37 UTC) always on, half size under SPY EMA 200, 1/day, 3/week. Copy mixed v2, v4 and v5. "Above EMA 200" in the record is the **stock's** own trend filter (all versions); the half-size rule is about **SPY**. | Registry with versions, dates and sources; copy now names v5 and explains v4; ideas show the version in force at their signal time; an 8 Dec signal is reported as "v2 or v3" because the engine's run minute is not stored. | Unit `versionAt`. | v5 has **two published trade counts** (3,141 in the docstring, 3,296 in the commit). Replay output is not in the repo, so neither can be reproduced. |
| 05 Duplicate SBUX / ZS / KMI cards | Yes. | Not a duplicate delivery: **Swing 4h** and **Swing 4h without filter** fire on the same bar (the filtered rule is a subset), and Pro labelled both "Swing 4h". The journal logs both as separate trades: 11 open and 94 closed (30m + 30m no-filter) pairs. | One row per trigger with both rule names ("same trigger"); ideas grouped by symbol + bar; logical identity (`logicalId`), reconciliation and an idempotent ledger keyed by recipient + signal + transition + channel. Evidence counts economic trades once. | Unit: 6 deliveries → 4 distinct, real second leg kept, replay ×3 → 1 row / 1 alert / 1 observation. Python: `journal_replay_test.py` (3 replays, no new rows). UI: SBUX once in Pro. | Engine and notify.py were not changed to emit IDs; the identity is derived in the app. `notify.py` already keeps a sent-once mark (`sent2.json`) but was not re-audited for multi-variant pushes. |
| 06 349 / 96 / 105 / 310 counts | Yes, all reproduced from the data files. | Different populations: see §5. | Evidence view lists each population with its inclusion rule; never pooled; economic-trade count shown. | UI evidence test. | "105 open" in Pro was not reproduced with today's data (the number moves). |
| 07 Growth/decline dates, first-hit %, Elcaro | Yes. | `phases()` printed exact dates and "≈ price" for stocks; `firstBar()` used a test on 6 coins for every symbol; copy said the dates match "the Elcaro card … to the hour". | Phases are a collapsed **research view** without prices and with the walk-forward result stated; first-hit % only for crypto; Elcaro references removed from user copy. | UI tests on copy. | Rights review of the method (see §6) is not done. |
| 08 SBUX R:R 1:0.1 | Yes. | `optCard()` built a "target" as entry × (1 + historical average) and divided it by the stop distance. | No synthetic target, no R:R for dynamic exits; "Average past result (historical simulation, not a target)"; stars explained as a ranking, not a probability; EMA 20 shown as a **moving reference**. | Copy tests. | — |
| 09 Broker picker, Escape, timings, news | Yes. | Title "Connect your trading account"; dialog close at the bottom; no Escape; timing copy mixed. | "Choose a broker shortcut"; Nordnet "Copy symbol and open Nordnet" with manual fallback; close at the top of every dialog, Escape, focus returns; timing text separates fetch interval, vendor delay, candle close, push delivery; headlines that do not name the symbol/company are labelled as not about it; Gap Radar marked "research list, not a tested signal". | UI: 1280×713 close visible, Escape, focus return. | The "Watchlist says tap the button above" text was not found in this version. |
| 10 ½ MONEY double halving, kr | Yes (badge + "· ½" chip next to an already halved amount). | `sugAmt()` halved once but the UI added "½" labels; amounts were rounded **up** to steps of 5/10/50 (30 → 5). | `TR.sizing` (decimal, once, no rounding up); "Reduced size, already included"; ISO currencies; legacy "kr" asks NOK/SEK/DKK; default stays USD. | Unit + UI: 20,000 × 10% × 0.5 = **1,000.00** once; −150.23 / +37.90 / −60.10 NOK; 1,100.30 NOK per share; zero price and unknown fee fail safely. | FX rates are not fetched; cost check says "Exchange rate unknown" until a source is chosen. |

## 4. Brief items and acceptance suite: honest status

**P0:** A done (this file). B partly: registry and identity exist in the app/module; the engine does not yet write strategy/version/event IDs into its JSON. C done in the app (three dimensions, calendar, priority). D partly: wording, shortcut-only, order gate done; "Recorded by you" label added in copy; export/migration/erase tests with disposable fixtures **not done**; local-only storage warning only in existing copy. E partly: decimal maths and the cost check exist and are tested; they are shown in the worked example, but **no live bid/ask, FX feed or verified broker fee schedule** is wired in. F partly: Evidence view with populations, versions, conflicts, losses and CSV; portfolio drawdown, exposure, benchmark and independent-period counts are marked unavailable. Quant validation items were **not** run (they need the pinned historical data that is not in the repo).

**P1:** first screen done; returning-session headline done; "Why this appeared / Costs and downside / What cancels this / History of this rule" strings exist but are **not yet separate panels**; Norwegian strings supplied separately (`docs/strings-nb.md`) because the app is English-only; visual tokens applied to the new elements only (no full restyle); Pro sortable list **not built**.

**P2:** weekly review card done (actual events only, quiet week text). Evidence folder for legal review: checklist in §6 only. Pricing experiment: not started (not code).

| Acceptance | Status |
|---|---|
| 01 example without personal data, no overlay | Pass (UI test) |
| 02 calendars, DST, crypto | Pass (unit) |
| 03 late push / replay ×3 | Replay pass (unit + journal); opening a stale push lands on the current state only through the existing deep link, not separately tested |
| 04 legs / overlapping / variants | Pass (unit), grouping in UI |
| 05 feed interruption | Pass (UI: exits stay, ideas suppressed, last quote named) |
| 06 no signals → next check | Pass (unit) — the "next check" is the planned daily run after the close |
| 07 stop states, gap fill | Pass (unit, UI, engine test) |
| 08 dismissal/journal/skip | Pass (dismiss + undo, no sell for skipped); paper fills not implemented |
| 09 EL fixtures to 0.01 NOK | Pass |
| 10 consistent instructions across surfaces | Partly: Today, folder, assistant and detail use one model; push/email text in `notify.py` not changed |
| 11 totals reconcile | Partly: Evidence recomputes from the ledger; old scoreboard numbers still hard-coded |
| 12 broker fallback, double tap, dialogs | Pass |
| 13 NB/EN text, preservation across upgrade | Strings yes; upgrade/rollback preservation not tested |
| 14 no analytics leakage, no real pushes/orders in tests | Pass (no analytics exist; tests abort all outside hosts) |

## 5. Reconciliation of counts (data of 14 Dec 2026, 21:41 UTC)

| Shown in the app | What it really counts |
|---|---|
| Advanced › Live results: **349 finished**, 33% won, −1.10% mean, PF 0.40 | `journal.json` closed rows since 4 Dec 12:06: 239 Quick 30m **no filter** + 109 Quick 30m **with filter** + 1 Swing 4h no filter. Both 30m rules were labelled "Quick 30m". **94 trades are the same trade under both rules**; distinct trades: **255**. Entries are recorded at the signal candle close. |
| **96 open** since Dec 4 | 65 Quick 30m no filter + 19 Swing 4h no filter + 12 Swing 4h; **11** of them are the same trade under both 4h rules → 85 distinct. |
| Signals › Live scoreboard: WOLF Swing **0 + 3** since Dec 8 | `m4.json`: 0 live closed WOLF Swing trades, 3 open (PRU, CRBG, EVRG). |
| Record: **310 closed** incl. dates before Dec 8 | All 310 are **replay rows** (`past: true`) back to 2008, produced by the current code. None are live. The old screen called them "All closed trades". |
| INTC −38.28% vs "worst around −35%" | INTC is a v5 **replay** row (signal 12 Oct 2026), a gap through the 15% stop. "−35%" is the v4 test (2005–2026, paused below the trend) quoted in the v4 commit. Different version, different population. |
| Scoreboard "8,200 trades ≈68%" and "WOLF Crypto 69% / 190" | Hard-coded v4 numbers and an older crypto figure; `RESULTS.md` says 273 crypto trades, 74%. Shown as conflicts in Evidence; the hard-coded scoreboard tiles were left in place (see Unresolved). |
| WOLF 90 "403 trades, 92%" | Hard-coded in `tps()` output (`n=403, win=92, avg=1.2`), not computed. |

## 6. Source rights checklist (not legal advice; needs a qualified review)

- [ ] **Price data:** Yahoo Finance via `yfinance` (unofficial API; Yahoo terms restrict redistribution and commercial use), Binance public API (terms of use apply). Commercial licence needed before a paid product.
- [ ] **News:** headlines and links from Yahoo Finance and syndicated publishers (TIKR, GuruFocus, BeInCrypto, decrypt, TheStreet …) stored in `data/news.json` in a public repo. Redistribution rights unclear.
- [ ] **SEC company names** (`engine/cik.json`): public SEC data, attribution fine.
- [ ] **Method:** the "Mandana line" is described in code comments as matching a third-party indicator (Elcaro / TradingView). Before marketing as proprietary: confirm rights to the method and the name, and remove remaining code comments that point to the third party if needed.
- [ ] **Broker names and logos** (Nordnet, eToro, Robinhood, Coinbase, Firi): shortcut links only; check trademark use.
- [ ] **Author identity, conflicts of interest, marketing claims** ("tested", win rates): must be reviewed together with the evidence folder.

## 7. Unresolved product and legal decisions

1. **Entry windows** of 4h / 30m ideas (I used one bar) and whether a later fill counts.
2. **Live entry price**: the journal assumes a fill at the signal candle close. Keep, or record the first feasible fill after publication?
3. **Which number to publish for WOLF Swing v5** (3,141 or 3,296 trades) — rerun and store the replay output.
4. **Hard-coded scoreboard and trust-strip numbers** (8,200 / 68% / 69% / 9 of 10): replace with computed Evidence or remove. I removed the beginner trust strip only.
5. **eToro order sending**: switched off. Enabling it needs security, broker, regulatory and explicit-confirmation review.
6. **Regulatory classification** in Norway of personalised "idea + amount" output (Finanstilsynet / MiFID II investment advice vs. general information). A disclaimer does not settle it. Keep personalised execution off in a public pilot.
7. **Norwegian UI**: the app is English-only; decide whether to bring back a language switch (strings for the new parts are ready).
8. **Real fee/FX sources** per broker and account type (Nordnet price list link in the brief was not fetched; no rate is hard-coded).

## 8. Release recommendation

**Do not release this branch to the public as a paid product yet.** It is suitable for a **private pilot** (Mandana and family) after review on a phone, because it removes the most serious trust problems (wrong protection claims, after-hours BUY prompts, double halving, mislabelled duplicates, pooled statistics, live order sending). Before a paid launch: decisions 1–6 above, a data and news licence, a re-run and archive of the replay tests, and the legal review.

## 9. How to run the tests

```
cd trade/engine/tests
node trust_unit_test.js                                   # 191 checks: money, calendar, identity, states, copy
node -r ./_offline.js trust_ui_test.js ../../index.html out/   # 66 checks in the real page + screenshots
python3 stop_gap_test.py                                  # engine correction #1 (fails on the old code)
python3 journal_replay_test.py                            # replay x3 adds no rows
sh run_browser_tests.sh ../../index.html results.txt      # every older browser test, offline
```

### Results on the final build (14 Dec 2026)

New tests: trust unit 191/0, trust UI 66/0, stop gap 7/0, journal replay 2/0.
Engine tests (Python): notify 4469/0, notify_pid 63/0, notify_np 12660/0, own 413/0, gapradar 6/0, movers 22/0, m4rule 10/0. `notify_pause_test` fails with an IndexError on the **original** code too (pre-existing).
Older browser tests (run one at a time; several time out when run 6 in parallel): airow 16/0, app 46/0, asst 18/0, broker 38/0, chart 261/0, fold 22/0, forecast_end 17/0, live_layer 38/0, livepx 3/0, mkt 40/0, pause30 4/0, pro 21/0, radar 18/0, res 13/0, safety 11/0, touch 38/0, tradecard 11/0.
- `leave_test` 11/1: same failure on the original page (pre-existing).
- `etoro_app_test`: fails **by design** – it tests the eToro one-tap order flow, which is switched off for the pilot (`ORDER_SUBMIT=false`).
- `alert_tap`, `bell`, `btc`, `ladder`, `update`: need other arguments or the real network; they error the same way on the original page.

Test expectations that were changed, and why (intended behaviour change, not hiding a regression): `tradecard`/`asst` ("Target" → "Reference (EMA 20, moves)"; sizing rounds down, $3,333 × 5% = $167 not $170; "Wait for the open" / "Idea to review" instead of "Today: buy"; "No new idea to review" instead of "Nothing to do today"; legacy "kr" shows "(NOK, SEK or DKK?)"); `broker`/`asst` (one-tap order not offered); `fold`/`radar` (Gap Radar is not on the Simple view, tests use Advanced; card is taller because it shows the rule version and entry window; headline must name the ticker to count as news about it); `asst` (an empty price file now counts as a data failure, so the fixture has one quote); `live_layer` (8,200 strip removed); `safety`, `pro`, `movers` (copy).

`_offline.js` serves the GitHub Pages paths from this checkout and blocks every other host, so no test can reach a broker, Yahoo or a push server.

## 10. Rollback

All work is in branch `trust-p0-p2` (3 commits: trust module + registry, engine correction #1, app + docs). `trade/index.html` is built by `trade/tools/apply_trust_patch.py` (copy fixes) and `trade/tools/build_trust.sh` (stages 2–3), so every UI change is a counted, reviewable replacement. To roll back after a merge: `git revert <merge commit>`; or restore single files with `git checkout aee0b3e -- trade/index.html trade/sw.js`. The engine correction is its own commit and can be reverted alone. New local-storage keys (`wt_vis`, `wt_practice`) are harmless if the old version runs again; `wt_cur` values `USD/EUR` are read by the old code as a symbol prefix (cosmetic only).
