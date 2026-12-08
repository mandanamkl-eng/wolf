# WOLF Trade alert tests

Run all before every change to alerts:

    python3 own_test.py <data dir with px.json and c/>   # personal trades: target / stop / WOLF exit, 400 random trades + edge cases, no repeats
    python3 notify_test.py                               # BUY to every phone, SELL only to the phones that bought (500 phone-message pairs x 10)
    python3 notify_pid_test.py                           # BUY and later SELL of the same trade carry the same id (10 symbols + WOLF 90)
    node worker_test.mjs                                 # push server: storage, limits, keys, sent-once marks
    node app_test.js <index.html>                        # the app itself in a real browser: 20 trades, reload, remove, "I bought" question
