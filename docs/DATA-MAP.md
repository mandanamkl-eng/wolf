# WOLF Trade: what data exists, where it is, how long, who can open it

Written 22 Dec 2026 from the code (trade/, server/). Update it in the same commit as any change that stores or sends something new.

| Data | Where | Why | How long | Who can open it | How it is deleted |
|---|---|---|---|---|---|
| Trades, decision files, costs, lessons, watchlist, budget, settings | The browser of the phone (`localStorage`, list `BKK` in account.js) | The app itself | Until the user deletes it or clears the browser | Anyone who can unlock the phone | Privacy and my data, Delete |
| Phone key and session token | The browser of the phone | Access and sign-in | Session: 30 days, or 14 days without use | Anyone who can unlock the phone, or a script running in the page | Log out, or access taken back by the owner |
| Account: e-mail, scrypt password hash, sessions, audit lines | Server, accounts file (mode 600) | Sign-in | Until the account is deleted | Whoever administers the server | Delete my account |
| Backup copy | Server, one file per account, AES-256-GCM | New phone | Until replaced or the account is deleted | Whoever administers the server: the key is on the same server. This is **not** end-to-end encryption | Delete my account |
| Phones, access codes | Server, gate file | Only approved phones get in | Until the owner removes the phone; used codes 30 days | Server administrator, app owner | Phones and access |
| Rooms posts, public name, reactions, reports | Server, rooms file (last 3,000 posts) | Rooms | Until deleted | Posts: every approved phone. Reports: app owner | Delete the post or the account |
| Push address, alert choices | Push worker | Alerts | Until alerts are turned off | Administrator of the worker | Turn alerts off |
| Broker keys (only if used) | The phone, then through the bridge to the broker | Broker link | Until removed on the phone | See the security notes | Remove the broker link |

There is no advertising or analytics code in the app. News links, TradingView and price sources are other companies and see the internet address of the phone when they load.

## Backup key
- The key is made on the server on first use (or given as `ACCT_KEY`). It is never in this repository.
- **Losing the key means losing every backup copy.** The data on the phones is not affected.
- To do by the owner: keep one offline copy of the key in a password manager, and test one restore after it.
- A new key needs the old backups opened with the old key first. There is no tool for that yet, so do not replace the key file.
- Unreadable backup files are never overwritten and never reported as deleted.

## Not solved here
- The session token is in `localStorage`. Moving it to a cookie that scripts cannot read needs a change on the live server and new sign-ins.
- A visible "deletion pending" state: today a failed deletion keeps the account, says so, and asks the user to try again.
- A person with access rules, a retention decision for server logs, and an authorised penetration test.
