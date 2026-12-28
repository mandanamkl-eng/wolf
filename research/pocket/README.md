# WOLF Pocket: what can my money do? (28 Dec 2026)
Code: `trade/pocket.js`, `trade/pocket-data.js`, sample page `trade/pocket.html`. Test: `trade/engine/tests/pocket_test.js`. Not in the app yet.

Money + goal + time + what may be lost -> bank, goal pot and "leave it" side by side. Nothing must be chosen.

**The rule.** Fund part = loss limit / 60% of the money, in one world index fund; the rest stays in the bank. Sell all when both together show the goal + 2% of the fund part; otherwise on the date. Never sell because of a fall.

**Test** (PREREG.md written first; goals 1 to 100%, 1 to 10 years, limits 5 to 50%; sale at the next price, 0.1% cost each way, bank rates of the time; "reached" = the sale itself gave the goal):

| Average over the grid | pot reached | bank alone |
|---|---|---|
| 1972-2006 | 66% | 61% |
| 2007-2026 | 52% | 19% |
| 2007-2026 in kroner | 56% | 19% |
| US 1927-79 / Japan 1985- | 55% / 42% | 21% / 0% |

Selling at a floor made more sales at a loss and broke the limit in up to 17 to 22 of 100 starts in some cases, so there is no floor sale.
1972-2026 the pot was never further down than the limit, at the date or on the way (a start every third day). In the US of 1929 it was: up to 84% down for the fund itself.

**Changed after an independent check** (first version failed it): sales just under the goal no longer count; the sale line got its 2% margin (picked on 1972-2006: goal in hand 47 -> 57%, confirmed 45 -> 56% and in kroner 38 -> 59%); size 60% instead of 50%; kroner added; two broken prices removed; worst end shown.

**Limits.** All years had been looked at before. Few separate periods: 18 of 3 years, 5 of 10. The kroner row uses US bank rates. The limit broke in the older US (up to 71% down for a 50% limit) and Japan (54%). The app shows results with one bank rate for all years. A goal costs money: on average selling at the goal ended below leaving the money alone. "+1% each month, again and again" won 97% of tries, gave 6.9% a year against 9.1% for keeping the fund, and could stand 51% down after a year. Before tax. Fee check only for share trades, no profit claim.
An answer from a person's money and goal can be personal investment advice that needs a licence. No fund is named, nothing is marked as the right choice, and `mount(el,{trades:false})` cuts the link to the share trades. A lawyer must check before others use it.
