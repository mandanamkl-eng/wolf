# WOLF Pocket: written before any result was seen (28 Dec 2026)
Question: a person has A kr, wants G kr more, by a date (T years), and can stand to lose L kr. What to buy today, when to sell?
Data: world index fund 1972-2026 (2% dividends, 0.25% cost, dollars), US 1927-79, Japan 1985-. Savings: US 3-month rate minus 0.5, never under 0.
CHOICE 1972-2006, JUDGE 2007-2026 (window starts and ends inside the period). STRESS US, Japan. One start each month. Seen at each close, sold at the next close, 0.1% cost each way.
All years were already looked at in earlier work, so JUDGE is a check, not proof.

One buy, one sale. Share w of the money goes in the fund, the rest in savings. Sale of everything, whichever comes first: pot >= A+G; pot <= A-L (floor); the date.
| Name | w | goal sale | floor sale |
|---|---|---|---|
| BANK | 0 | - | - |
| HOLD | 1 | no | no |
| R1 | 1 | yes | no |
| R2 | 1 | yes | yes |
| R3 | min(1, L/25%) | yes | yes |
| R4 | min(1, L/50%) | yes | no |
| R5 | min(1, L/50%) | yes | yes |
Grid: T 1,2,3,5,10 years; G 1,3,5,10,20,50,100%; L 5,10,20,30,50%.
Pass (a rule): in CHOICE and in JUDGE, at most 2% of starts end more than 1% of A under A-L; and its goal rate, averaged over the grid, is above BANK's in both. Pick on CHOICE: highest average goal rate among those that keep the floor there. JUDGE then only confirms or rejects.
Also reported: average end money against HOLD (the price of a goal), goal rate promised by CHOICE against what JUDGE gave, sale two days later, all four histories.
"1% again and again": each month buy with everything, sell at +1%, wait in savings until next month, buy again; not reached = keep holding. Same periods, against HOLD.
Trading rules (big dip + dip, already tested): only the fee sum for each amount, no new test.
