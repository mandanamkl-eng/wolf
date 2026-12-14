# WOLF Trade engine corrections

Rule: the trading algorithms are not changed. A correction is made only for a verified bug, in its own commit, with a failing test first.

## #1 · 14 Dec 2026 · Gap through a stop was filled at the stop level (`engine/elcaro.py` `sig()`)

**What was wrong.** For the line rules (Quick 30m, Swing 4h, Swing 4h without filter, Crypto 8h) the simulation and the live record closed a stopped trade at exactly `entry × (1 − stop)` even when the bar opened below that level. A real stop order is filled at the next available price, so a gap down gives a worse fill. WOLF Swing (`m4.py`) already did this correctly (`min(open, stop)`).

**Effect.** Recorded returns of stopped trades were too good whenever the price gapped through the stop. Signals, entry bars, exit bars and exit reasons are unchanged; only the fill price and the return of the stopped trade change. Past rows in `data/journal.json` are not rewritten (they stay as published); new rows use the corrected fill.

**Change.** `sig()` takes an optional `op` (open series). When given, a stop fill is `min(open of the stop bar, stop level)`. All callers in `elcaro.py` and `live.py` now pass the open. Calls without `op` keep the old behaviour.

**Test.** `engine/tests/stop_gap_test.py` (fails on the old code, 7 checks pass on the new code): gap 30% below entry -> fill at the open (-30.2% after costs), no gap -> fill at the stop level, entry bar unchanged.

**Not changed.** Stop percentages, z thresholds, holding limits, market filters.

**Still open.** The live journal records the entry at the signal candle's close. A person can only act after publication, so the recorded entry is optimistic. This is a measurement question for the owner, not a bug fix, and it is not changed here (see TRUST_REPORT.md, "Unresolved").
